/* Makes big photos smaller before the upload (the "Compress photos" switch in the settings).

   1. A photo whose longer side is over MAX_EDGE pixels is made smaller. This is what makes the
      service faster: it has to open and scan every pixel.
   2. When all photos together are still over MAX_TOTAL_BYTES, the biggest ones are compressed until
      they fit.
   Every other photo is sent as it is. The original file is always kept (`photo.file`): the page
   shows it, and it is what is sent when the switch is off or when a photo cannot be made smaller.

   On a photo of AA.state.photos this file adds:
     small  - the file after step 1 (the original when nothing had to be done)
     fitted - { cap, file } after step 2, or null when step 2 was not needed */
(function (AA) {
  'use strict';

  var SLOTS = ['tagging', 'audit'];
  var running = null; // the promise of the work that is going on, or null
  var again = false;  // the photos changed while it was going on

  function cfg() { return AA.config.COMPRESS; }

  function allPhotos() {
    return SLOTS.reduce(function (all, slot) { return all.concat(AA.state.photos[slot]); }, []);
  }

  /** Do `work` for each photo, one after the other, so only one big photo is open at a time. */
  function inTurn(photos, work) {
    return photos.reduce(function (before, photo) {
      return before.then(function () { return work(photo); });
    }, Promise.resolve());
  }

  function open(photo) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('The photo could not be opened.')); };
      img.src = photo.url;
    });
  }

  /** The photo on a canvas, its longer side at most `edge` pixels. Never larger than it was. */
  function draw(img, edge) {
    var scale = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight));
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    // willReadFrequently: drawn by the processor, not the graphics card. With the graphics card,
    // Chrome and Edge now and then gave back a completely black picture.
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; // a JPEG has no see-through parts: they become white, not black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  /** Rejects when a new file is all black, white or grey: the original is sent then. */
  function checkNotEmpty(file) {
    var url = URL.createObjectURL(file);
    return open({ url: url }).then(function (img) {
      var side = 24;
      var canvas = document.createElement('canvas');
      canvas.width = canvas.height = side;
      var ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, side, side);
      var data = ctx.getImageData(0, 0, side, side).data;
      var low = 255;
      var high = 0;
      for (var i = 0; i < data.length; i += 4) {
        low = Math.min(low, data[i], data[i + 1], data[i + 2]);
        high = Math.max(high, data[i], data[i + 1], data[i + 2]);
      }
      if (high - low < 6) throw new Error('The smaller photo is empty.');
      return file;
    }).then(function (ok) {
      URL.revokeObjectURL(url);
      return ok;
    }, function (err) {
      URL.revokeObjectURL(url);
      throw err;
    });
  }

  function toJpeg(canvas, quality, original) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (!blob || blob.type !== 'image/jpeg') {
          reject(new Error('The photo could not be saved as a JPG.'));
          return;
        }
        var name = (original.name || 'photo').replace(/\.[^.]*$/, '') + '.jpg';
        resolve(new File([blob], name, { type: 'image/jpeg', lastModified: original.lastModified }));
      }, 'image/jpeg', quality);
    });
  }

  function warn(err) {
    if (window.console) console.warn('Compress photos: the photo is sent as it is.', err);
  }

  /** Step 1: fewer pixels, for a photo that is too large. */
  function shrink(photo) {
    if (photo.small) return null;
    return open(photo).then(function (img) {
      if (Math.max(img.naturalWidth, img.naturalHeight) <= cfg().MAX_EDGE) return photo.file;
      return toJpeg(draw(img, cfg().MAX_EDGE), cfg().QUALITIES[0], photo.file).then(checkNotEmpty);
    }).then(function (file) {
      photo.small = file;
    }).catch(function (err) {
      warn(err);
      photo.small = photo.file;
    });
  }

  /** The best quality that fits into `cap` bytes, or null when even the lowest does not fit. */
  function bestQuality(canvas, cap, original) {
    var steps = cfg().QUALITIES; // from the best to the lowest
    var best = null;
    function search(from, to) {
      if (from > to) return Promise.resolve(best);
      var middle = Math.floor((from + to) / 2);
      return toJpeg(canvas, steps[middle], original).then(function (file) {
        if (file.size > cap) return search(middle + 1, to);
        best = file;
        return search(from, middle - 1);
      });
    }
    return search(0, steps.length - 1);
  }

  /** Step 2: at most `cap` bytes. A lower quality first; fewer pixels only when that is not enough. */
  function fit(photo, cap) {
    return open(photo).then(function (img) {
      var edges = [cfg().MAX_EDGE].concat(cfg().SMALLER_EDGES);
      function attempt(i) {
        var canvas = draw(img, edges[i]);
        return bestQuality(canvas, cap, photo.file).then(function (file) {
          if (file) return file;
          if (i + 1 < edges.length) return attempt(i + 1);
          return toJpeg(canvas, cfg().QUALITIES[cfg().QUALITIES.length - 1], photo.file);
        });
      }
      return attempt(0).then(checkNotEmpty);
    }).then(function (file) {
      photo.fitted = { cap: cap, file: file.size < photo.small.size ? file : photo.small };
    }).catch(function (err) {
      warn(err);
      photo.fitted = { cap: cap, file: photo.small };
    });
  }

  /** The most bytes one photo may have, so that all of them fit into `limit` together. Small photos
      keep their size, and what they leave over is shared by the big ones. */
  function shareOf(limit, sizes) {
    var left = limit;
    var sorted = sizes.slice().sort(function (a, b) { return a - b; });
    for (var i = 0; i < sorted.length; i++) {
      var share = Math.floor(left / (sorted.length - i));
      if (sorted[i] > share) return share;
      left -= sorted[i];
    }
    return Infinity;
  }

  function pass() {
    again = false;
    return inTurn(allPhotos(), shrink).then(function () {
      if (again) return pass();
      var photos = allPhotos().filter(function (p) { return p.small; });
      var cap = shareOf(cfg().MAX_TOTAL_BYTES, photos.map(function (p) { return p.small.size; }));
      return inTurn(photos, function (photo) {
        if (photo.small.size <= cap) {
          photo.fitted = null;
          return null;
        }
        if (photo.fitted && photo.fitted.cap === cap) return null;
        return fit(photo, cap);
      }).then(function () {
        return again ? pass() : null;
      });
    });
  }

  function prepare() {
    if (!AA.state.compress) return;
    if (running) {
      again = true;
      return;
    }
    running = pass().catch(warn).then(function () {
      running = null;
      document.dispatchEvent(new CustomEvent('aa:photos-ready'));
    });
  }

  function readSwitch() {
    try {
      var saved = localStorage.getItem(AA.config.STORAGE.compress);
      if (saved === '1' || saved === '0') return saved === '1';
    } catch (e) { /* ignore */ }
    return cfg().ON;
  }

  AA.compress = {
    init: function () {
      AA.state.compress = readSwitch();
      document.addEventListener('aa:files-changed', prepare);
    },

    /** The switch in the settings. The choice is kept in this browser. */
    setOn: function (on) {
      AA.state.compress = on;
      try { localStorage.setItem(AA.config.STORAGE.compress, on ? '1' : '0'); } catch (e) { /* ignore */ }
      prepare();
      document.dispatchEvent(new CustomEvent('aa:photos-ready'));
    },

    isBusy: function () { return AA.state.compress && !!running; },

    /** Resolves when the photos are ready to be sent. Never rejects. */
    ready: function () {
      return AA.compress.isBusy() ? running : Promise.resolve();
    },

    /** The file that is sent for a photo. */
    fileOf: function (photo) {
      if (!AA.state.compress) return photo.file;
      return (photo.fitted && photo.fitted.file) || photo.small || photo.file;
    }
  };
})(window.AA = window.AA || {});
