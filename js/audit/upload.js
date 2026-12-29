(function (AA) {
  'use strict';

  var SLOTS = ['tagging', 'audit'];
  var nextId = 1;

  function cfg(slot) { return AA.config.SLOTS[slot]; }
  function list(slot) { return AA.state.photos[slot]; }
  function root(slot) { return AA.$('#pa-' + slot); }

  function cap(text) {
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
  }

  function clear(el) {
    if (!el) return;
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function changed() {
    document.dispatchEvent(new CustomEvent('aa:files-changed'));
  }

  /** @returns {'type'|'size'|null} why a file is refused, or null when it is fine */
  function checkFile(file) {
    var mime = (file.type || '').toLowerCase();
    var name = (file.name || '').toLowerCase();
    var mimeOk = AA.config.ACCEPT_MIME.indexOf(mime) !== -1;
    var extOk = AA.config.ACCEPT_EXT.some(function (ext) { return name.endsWith(ext); });
    if ((!mimeOk && !(mime === '' && extOk)) || file.size === 0) return 'type';
    if (file.size > AA.config.MAX_IMAGE_BYTES) return 'size';
    return null;
  }

  function showMessage(slot, text) {
    var el = AA.$('.pa__error', root(slot));
    if (el) el.textContent = text || '';
  }

  /** The photo viewer: a click on any photo shows it large. */
  AA.openLightbox = function (src, trigger) {
    var returnTo = trigger || document.activeElement;
    var existing = AA.$('#lightbox');
    if (existing) existing.parentNode.removeChild(existing);

    var lb = AA.el('div', {
      id: 'lightbox',
      className: 'lightbox',
      attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Photo preview' }
    });
    var img = AA.el('img', { className: 'lightbox__img', attrs: { src: src, alt: 'Enlarged photo' } });
    var close = AA.el('button', {
      className: 'lightbox__close',
      type: 'button',
      attrs: { 'aria-label': 'Close' }
    }, AA.icon('x'));
    lb.appendChild(img);
    lb.appendChild(close);
    document.body.appendChild(lb);

    function shut() {
      if (lb.parentNode) lb.parentNode.removeChild(lb);
      document.removeEventListener('keydown', onKey);
      if (returnTo && document.body.contains(returnTo)) returnTo.focus();
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); shut(); }
      if (e.key === 'Tab') {
        e.preventDefault();
        close.focus();
      }
    }
    close.addEventListener('click', shut);
    lb.addEventListener('click', function (e) { if (e.target === lb) shut(); });
    document.addEventListener('keydown', onKey);
    close.focus();
  };

  function render(slot) {
    var el = root(slot);
    if (!el) return;
    var grid = AA.$('.pa__grid', el);
    var input = AA.$('.dz__file', el);
    var photos = list(slot);
    var max = cfg(slot).max;
    var word = cfg(slot).word;
    clear(grid);

    photos.forEach(function (p, i) {
      var n = i + 1;
      var tile = AA.el('div', { className: 'pa__tile' });
      var view = AA.el('button', {
        className: 'pa__view',
        type: 'button',
        title: p.file.name + ' · ' + AA.format.bytes(p.file.size),
        attrs: { 'aria-label': 'View ' + word + ' photo ' + n + ' larger' }
      }, AA.el('img', { attrs: { src: p.url, alt: cap(word) + ' photo ' + n + ': ' + p.file.name } }));
      view.addEventListener('click', function () { AA.openLightbox(p.url, view); });
      tile.appendChild(view);
      tile.appendChild(AA.el('span', { className: 'pa__num', text: String(n), attrs: { 'aria-hidden': 'true' } }));
      var remove = AA.el('button', {
        className: 'pa__remove',
        type: 'button',
        attrs: { 'aria-label': 'Remove ' + word + ' photo ' + n }
      }, AA.icon('x', { size: 14 }));
      remove.addEventListener('click', function () { removePhoto(slot, p.id); });
      tile.appendChild(remove);
      grid.appendChild(tile);
    });

    if (photos.length < max) {
      var add = AA.el('button', {
        className: 'pa__add',
        type: 'button',
        attrs: { 'aria-label': cfg(slot).addLabel }
      });
      add.appendChild(AA.el('span', { className: 'pa__add-icon', attrs: { 'aria-hidden': 'true' } },
        AA.icon(photos.length ? 'upload' : 'camera', { size: 22 })));
      if (photos.length) {
        add.appendChild(AA.el('span', { className: 'pa__add-title', text: 'Add' }));
      } else {
        add.appendChild(AA.el('span', { className: 'pa__add-title', text: cfg(slot).addLabel }));
        add.appendChild(AA.el('span', { className: 'pa__add-hint', text: cfg(slot).addHint }));
      }
      add.addEventListener('click', function () { if (input) input.click(); });
      grid.appendChild(add);
    }

    el.classList.toggle('pa--empty', photos.length === 0);
    var count = AA.$('.pa__count', el);
    if (count) count.textContent = photos.length + ' of ' + max;
  }

  /** Add the picked or dropped files to an area; says what was refused and why. */
  function addFiles(slot, files) {
    var max = cfg(slot).max;
    var badType = [];
    var tooBig = [];
    var notAdded = 0;

    Array.prototype.forEach.call(files || [], function (file) {
      var problem = checkFile(file);
      if (problem === 'type') { badType.push(file.name || 'A file'); return; }
      if (problem === 'size') { tooBig.push(file.name || 'A file'); return; }
      if (list(slot).length >= max) { notAdded++; return; }
      list(slot).push({ id: nextId++, file: file, url: URL.createObjectURL(file) });
    });

    var messages = [];
    if (notAdded) {
      messages.push('Only ' + max + ' ' + cfg(slot).word + ' photos are allowed. ' + notAdded +
        (notAdded === 1 ? ' was' : ' were') + ' not added.');
    }
    if (tooBig.length === 1) {
      messages.push(tooBig[0] + ' is over 10 MB. Please use a smaller one.');
    } else if (tooBig.length > 1) {
      messages.push(tooBig.length + ' photos are over 10 MB. Please use smaller ones.');
    }
    if (badType.length === 1) {
      messages.push(badType[0] + ' is not a JPG, PNG or WebP image.');
    } else if (badType.length > 1) {
      messages.push(badType.length + ' files are not JPG, PNG or WebP images.');
    }
    showMessage(slot, messages.join(' '));

    var el = root(slot);
    if (messages.length && el && AA.fx) AA.fx.shake(el);

    render(slot);
    changed();
  }

  function removePhoto(slot, id) {
    var photos = list(slot);
    for (var i = 0; i < photos.length; i++) {
      if (photos[i].id === id) {
        AA.revoke(photos[i].url);
        photos.splice(i, 1);
        break;
      }
    }
    showMessage(slot, '');
    render(slot);
    changed();
  }

  function wireArea(slot) {
    var el = root(slot);
    if (!el) return;
    var input = AA.$('.dz__file', el);

    if (input) {
      input.addEventListener('change', function () {
        addFiles(slot, input.files);
        input.value = ''; // so the same file can be picked again after it was removed
      });
    }

    el.addEventListener('dragenter', function (e) {
      e.preventDefault();
      el.classList.add('pa--drag');
    });
    el.addEventListener('dragover', function (e) {
      e.preventDefault();
      el.classList.add('pa--drag');
    });
    el.addEventListener('dragleave', function (e) {
      if (!el.contains(e.relatedTarget)) el.classList.remove('pa--drag');
    });
    el.addEventListener('drop', function (e) {
      e.preventDefault();
      el.classList.remove('pa--drag');
      if (AA.state.view !== 'idle') return;
      addFiles(slot, e.dataTransfer && e.dataTransfer.files);
    });

    render(slot);
  }

  AA.upload = {
    init: function () {
      SLOTS.forEach(wireArea);

      // A photo dropped outside the two areas must not open in the browser.
      window.addEventListener('dragover', function (e) { e.preventDefault(); });
      window.addEventListener('drop', function (e) { e.preventDefault(); });
    },

    clearPhotos: function () {
      SLOTS.forEach(function (slot) {
        list(slot).forEach(function (p) { AA.revoke(p.url); });
        list(slot).length = 0;
        showMessage(slot, '');
        render(slot);
      });
      changed();
    },

    /** The files that are sent for an area, in upload order. */
    files: function (slot) {
      return list(slot).map(AA.compress.fileOf);
    },

    count: function (slot) {
      return list(slot).length;
    },

    /** The size of all photos: as they are sent, and as they were picked. */
    totalBytes: function () {
      var total = { sent: 0, picked: 0 };
      SLOTS.forEach(function (slot) {
        list(slot).forEach(function (p) {
          total.sent += AA.compress.fileOf(p).size;
          total.picked += p.file.size;
        });
      });
      return total;
    },

    focusAdd: function (slot) {
      var btn = AA.$('.pa__add', root(slot));
      if (btn) btn.focus();
    }
  };
})(window.AA = window.AA || {});
