/* AssetCues opener: a short film shown over the whole page, with two small icon buttons: one
   for the sound, one to skip the film. Made from the opener of the AssetCues website.

   It knows nothing about the page behind it. The page says when to play the film and is told
   when the film is gone. Here it is played by js/lock.js, after every unlock.

   var film = AssetCuesOpener.create({ laptopSrc: '…mp4', laptop4kSrc: '…mp4', mobileSrc: '…mp4' });
   film.preload();           // start loading the film early (optional)
   film.prime();             // inside a click or key press: lets the film start with sound later
   film.play(function () {   // play it; the function is called when the film is gone
     …
   });
*/
(function (root) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';

  /* Timings, in milliseconds. */
  var START_WAIT_MS = 4000;     // a film that has not started, or has stopped to load, is given up after this
  var START_WAIT_4K_MS = 2500;  // the 4K film gets this long to start; then the full HD film is played in its place
  var WIPE_END_MS = 850;        // the film is taken away this long after the wipe began (the wipe is 750 in opener.css)
  var SOUND_FADE_MS = 400;      // the sound fading out as the film closes

  /* Places in the film, in seconds. */
  var WHITE_FROM_SEC = 8.455; // here the film's background starts to turn white, for the logo: the margin turns white with it
  var WHITE_BY_SEC = 8.715;   // and here it is fully white (measured from the film's own pictures)
  var RESTART_UNTIL_SEC = 8;  // turning the sound on starts the film again, unless it is already this far

  /* The 4K film is about twice the size of the full HD one, so it goes only where its detail can
     be seen and where it can load in time. */
  var SHARP_FROM_PX = 1920;  // the film must be drawn on more screen pixels across than this (the width of the full HD film)
  var LARGE_FROM_PX = 1024;  // and the window must be at least this wide: a phone held sideways is sharp, but small
  var FAST_FROM_MBIT = 8;    // a connection the browser reports as slower than this gets the full HD film
  var LAPTOP_RATIO = 16 / 9; // the shape of the two laptop films, width divided by height

  function make(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function makeSvg(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    return node;
  }

  function reducedMotion() {
    return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /** A play() that was refused or interrupted must not show up as an error in the console. */
  function quiet(promise, onRefused) {
    if (promise && typeof promise.then === 'function') {
      promise.then(null, onRefused || function () { /* ignore */ });
    }
  }

  /**
   * @param {{laptopSrc: string, laptop4kSrc?: string, mobileSrc?: string, label?: string}} opts
   *   laptopSrc: the film for wide screens, in full HD. laptop4kSrc: the same film in 4K, for
   *   sharp, large screens (laptopSrc when left out, and when the 4K film does not get going).
   *   mobileSrc: the film for tall screens (a laptop film when left out). label: what a screen
   *   reader calls the film.
   */
  function create(opts) {
    opts = opts || {};

    /* ——— Elements ——— */
    var box = make('div', 'acx');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', opts.label || 'AssetCues introduction');
    box.tabIndex = -1;
    box.hidden = true;

    var video = make('video', 'acx__video');
    video.setAttribute('playsinline', '');
    video.setAttribute('disablepictureinpicture', '');
    video.setAttribute('aria-hidden', 'true');
    video.playsInline = true;
    video.preload = 'auto';
    box.appendChild(video);

    var ui = make('div', 'acx__ui');

    /* The two buttons are icons only. Each has a name for screen readers, which is also the
       small label a mouse shows when it rests on the button. */

    // The loudspeaker: waves while the sound is on, a cross while it is off.
    var sound = make('button', 'acx__btn acx__sound');
    sound.type = 'button';
    var icon = makeSvg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
    icon.appendChild(makeSvg('path', { d: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z' }));
    icon.appendChild(makeSvg('path', { 'class': 'acx__waves', d: 'M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11' }));
    icon.appendChild(makeSvg('path', { 'class': 'acx__cross', d: 'M16 9.5l5 5M21 9.5l-5 5' }));
    sound.appendChild(icon);
    ui.appendChild(sound);

    // The skip arrow: a triangle running into a bar.
    var skip = make('button', 'acx__btn acx__skip');
    skip.type = 'button';
    skip.setAttribute('aria-label', 'Skip intro');
    skip.title = 'Skip intro';
    var skipIcon = makeSvg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
    skipIcon.appendChild(makeSvg('path', { d: 'M6 5.5l10 6.5-10 6.5z' }));
    skipIcon.appendChild(makeSvg('path', { d: 'M19 5.5v13' }));
    skip.appendChild(skipIcon);
    ui.appendChild(skip);

    box.appendChild(ui);

    /* ——— State ——— */
    var attached = false;
    var current = '';      // the film file the video element holds now
    var active = false;    // the film is up (playing or closing)
    var closing = false;
    var started = false;   // the film has begun to play in this showing
    var laptopPick = '';   // the laptop film chosen for this lock screen: full HD or 4K
    var no4k = false;      // the 4K film did not get going on this page: full HD from now on
    var onGone = null;
    var startTimer = 0;
    var endTimer = 0;
    var fadeFrame = 0;
    var marginFrame = 0;
    var marginShown = -1;  // how much of the margin's colour shows now (1 = all of it, 0 = white), as last set

    function attach() {
      if (attached) return;
      attached = true;
      document.body.appendChild(box);
    }

    /** How many screen pixels across a laptop film is drawn on in this window (the sizing rule of opener.css). */
    function filmPixels() {
      var w = root.innerWidth;
      var h = root.innerHeight;
      var zoom = parseFloat(root.getComputedStyle(box).getPropertyValue('--acx-zoom')) || 1;
      var shown = Math.min(w, h * LAPTOP_RATIO, zoom * Math.max(w, h * LAPTOP_RATIO));
      return shown * (root.devicePixelRatio || 1);
    }

    /** True where the 4K film is worth its size: a sharp, large screen, and no sign of a slow or data-saving connection. */
    function wants4k() {
      if (!opts.laptop4kSrc || no4k) return false;
      var net = root.navigator.connection || {}; // not every browser tells; one that does not gets the 2.5-second rule only
      if (net.saveData) return false;
      if (net.downlink && net.downlink < FAST_FROM_MBIT) return false;
      return root.innerWidth >= LARGE_FROM_PX && filmPixels() > SHARP_FROM_PX;
    }

    /** The laptop film for this lock screen. Chosen once, so a film that is already loading is not thrown away. */
    function laptopSrc() {
      if (!laptopPick) laptopPick = wants4k() ? opts.laptop4kSrc : (opts.laptopSrc || '');
      return laptopPick;
    }

    /** The film that fits the screen now: tall screens get the mobile one. */
    function wantedSrc() {
      var tall = root.innerHeight > root.innerWidth;
      return (tall && opts.mobileSrc) || laptopSrc();
    }

    /** True while the video element holds the 4K film. */
    function is4k() {
      return !!opts.laptop4kSrc && current === opts.laptop4kSrc;
    }

    function setSource() {
      var src = wantedSrc();
      if (!src || src === current) return;
      current = src;
      // Which film it is, for opener.css: the films' whites differ by a hair.
      box.setAttribute('data-film', src === opts.mobileSrc ? 'mobile' : (src === opts.laptop4kSrc ? 'laptop-4k' : 'laptop'));
      video.src = src;
    }

    /** The loudspeaker shows how the sound is now; the button's name says what a press does. */
    function showSound() {
      box.classList.toggle('acx--muted', video.muted);
      var name = video.muted ? 'Turn sound on' : 'Turn sound off';
      sound.setAttribute('aria-label', name);
      sound.title = name;
    }
    showSound();

    /** The margin around the film turns white together with the film's own background: it
        follows the place in the film, so the two stay alike all through the change. */
    function showMargin() {
      var k = (video.currentTime - WHITE_FROM_SEC) / (WHITE_BY_SEC - WHITE_FROM_SEC);
      var show = Math.round((1 - Math.min(1, Math.max(0, k))) * 100) / 100;
      if (show === marginShown) return;
      marginShown = show;
      box.style.setProperty('--acx-margin-show', String(show));
    }

    /** Looked at on every screen frame while the film is up, so the margin changes together with the film. */
    function watchMargin() {
      marginFrame = 0;
      if (!active) return;
      showMargin();
      marginFrame = root.requestAnimationFrame(watchMargin);
    }

    /** The page is never held up: a film that does not get going is closed. The 4K film gets
        less time to start, and the full HD film then takes its place. */
    function armStartTimer() {
      root.clearTimeout(startTimer);
      if (is4k() && !started) startTimer = root.setTimeout(fullHd, START_WAIT_4K_MS);
      else startTimer = root.setTimeout(function () { close(); }, START_WAIT_MS);
    }

    /** The 4K film did not get going: the full HD film takes its place, now and for the rest of this page's life. */
    function fullHd() {
      no4k = true;
      laptopPick = '';
      if (!active) { setSource(); return; } // not on show: only loaded, ready for the unlock
      if (closing) return;
      setSource();
      if (!current || is4k()) { close(true); return; } // there is no full HD film to fall back on
      armStartTimer();
      start();
    }

    function fadeSound() {
      if (video.muted) return;
      var from = video.volume;
      var t0 = root.performance.now();
      (function step() {
        fadeFrame = 0;
        if (!closing) return;
        var k = Math.min(1, (root.performance.now() - t0) / SOUND_FADE_MS);
        try { video.volume = from * (1 - k); } catch (e) { /* ignore */ }
        if (k < 1) fadeFrame = root.requestAnimationFrame(step);
      })();
    }

    /** The film is gone: tidy up, ready to be played again, and tell the page. */
    function end() {
      root.clearTimeout(startTimer);
      root.clearTimeout(endTimer);
      if (fadeFrame) { root.cancelAnimationFrame(fadeFrame); fadeFrame = 0; }
      if (marginFrame) { root.cancelAnimationFrame(marginFrame); marginFrame = 0; }
      try { video.pause(); } catch (e) { /* ignore */ }
      if (box.contains(document.activeElement)) {
        try { document.activeElement.blur(); } catch (e2) { /* ignore */ }
      }
      box.hidden = true;
      box.classList.remove('acx--on', 'acx--play', 'acx--bye');
      active = false;
      closing = false;
      started = false;
      var done = onGone;
      onGone = null;
      if (typeof done === 'function') {
        try { done(); } catch (e3) { if (root.console) root.console.error(e3); }
      }
    }

    /**
     * Closes the film: wiped away upwards, the sound fading out.
     * @param {boolean} [now] true takes it away at once (the film could not be shown at all)
     */
    function close(now) {
      if (!active || closing) return;
      closing = true;
      root.clearTimeout(startTimer);
      document.removeEventListener('keydown', onKey, true);
      // The page gets its scroll bar back before it shows, so it does not jump at the end.
      document.documentElement.classList.remove('acx-lock');
      if (now) { end(); return; }
      fadeSound();
      box.classList.add('acx--bye');
      endTimer = root.setTimeout(end, WIPE_END_MS);
    }

    function onKey(e) {
      if (e.key === 'Escape') { close(); return; }
      if (e.key !== 'Tab') return;
      // The Tab key stays on the film's two buttons: it must not reach the page behind the film.
      var stops = [sound, skip];
      var at = stops.indexOf(document.activeElement);
      e.preventDefault();
      var next;
      if (at === -1) next = e.shiftKey ? stops.length - 1 : 0;
      else next = (at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length;
      try { stops[next].focus(); } catch (err) { /* ignore */ }
    }

    /** Starts the film with sound. A browser that refuses sound gets a silent start: the loudspeaker shows a cross. */
    function start() {
      var at = current; // an answer that comes after the film file was changed is about the old file: ignored
      var attempt;
      try {
        attempt = video.play();
      } catch (e) {
        close(true);
        return;
      }
      quiet(attempt, function (err) {
        if (!active || closing || current !== at) return;
        if (!err || err.name !== 'NotAllowedError' || video.muted) return;
        video.muted = true;
        showSound();
        var silent;
        try { silent = video.play(); } catch (e2) { close(true); return; }
        quiet(silent, function (err2) {
          if (!active || closing || current !== at) return;
          if (err2 && err2.name === 'AbortError') return; // only interrupted: the start timer still watches over it
          if (is4k() && !started) fullHd();
          else close(true);
        });
      });
    }

    /* ——— Wiring ——— */
    sound.addEventListener('click', function () {
      if (!active || closing) return;
      if (video.muted) {
        video.muted = false;
        video.volume = 1;
        // Heard from its start, unless the film is nearly over.
        try { if (video.currentTime < RESTART_UNTIL_SEC) video.currentTime = 0; } catch (e) { /* ignore */ }
        showMargin();
        var withSound;
        try { withSound = video.play(); } catch (e2) { withSound = null; }
        quiet(withSound, function () {
          if (!active || closing) return;
          video.muted = true;
          showSound();
          try { quiet(video.play()); } catch (e3) { /* ignore */ }
        });
      } else {
        video.muted = true;
      }
      showSound();
    });

    skip.addEventListener('click', function () { close(); });

    // The film's shape (wide laptop film or tall mobile film) goes to opener.css, which sizes the film by it.
    video.addEventListener('loadedmetadata', function () {
      if (video.videoWidth && video.videoHeight) {
        box.style.setProperty('--acx-ratio', (video.videoWidth / video.videoHeight).toFixed(4));
      }
    });
    video.addEventListener('playing', function () {
      if (!active || closing || video.paused) return;
      started = true;
      root.clearTimeout(startTimer);
      box.classList.add('acx--play');
    });
    // Also here, for a browser tab that draws no screen frames (a tab in the background).
    video.addEventListener('timeupdate', function () {
      if (active) showMargin();
    });
    // A film that has stopped to load. One that has not started yet keeps the time it was given.
    video.addEventListener('waiting', function () {
      if (active && !closing && started) armStartTimer();
    });
    video.addEventListener('ended', function () {
      if (active) close();
    });
    video.addEventListener('error', function () {
      if (!video.error) return; // a late report about a film file that was already replaced
      var was4k = is4k();
      if (was4k && !started) { fullHd(); return; } // the 4K film cannot be loaded or shown: full HD in its place
      if (was4k) { no4k = true; laptopPick = ''; }
      current = ''; // the next play tries the file again
      if (active) close(true);
    });

    return {
      /** Starts loading the film, so it is ready when it is played. */
      preload: function () {
        if (active || reducedMotion()) return;
        attach();
        laptopPick = ''; // chosen afresh each time: the window may have changed since the last film
        setSource();
      },

      /**
       * Call this inside a click or a key press that leads to play() a moment later. Some
       * browsers (Safari) let a film start with sound only when the video was first started
       * by the user's own action; this is that first start, silent and unseen.
       */
      prime: function () {
        if (active || reducedMotion()) return;
        attach();
        setSource();
        if (!current) return;
        try {
          video.muted = true;
          quiet(video.play());
          video.pause();
        } catch (e) { /* ignore */ }
      },

      /**
       * Plays the film from its start, with sound. Does nothing while it is already playing.
       * @param {Function} [onDone] called when the film is gone: it ended, was skipped, or could
       *   not be shown (also when animations are turned off on the device: then it is not played)
       */
      play: function (onDone) {
        if (active) return;
        if (!reducedMotion()) {
          attach();
          setSource();
        }
        if (!current || reducedMotion()) {
          if (typeof onDone === 'function') onDone();
          return;
        }
        active = true;
        closing = false;
        started = false;
        onGone = onDone;

        box.classList.remove('acx--on', 'acx--play', 'acx--bye');
        box.hidden = false;
        document.documentElement.classList.add('acx-lock');
        // Heard before the page's own key handlers, wherever the page has put the typing cursor.
        document.addEventListener('keydown', onKey, true);
        void box.offsetWidth; // so the fade-in is animated
        box.classList.add('acx--on');
        try { box.focus({ preventScroll: true }); } catch (e) { /* ignore */ }

        armStartTimer();
        try { if (video.currentTime) video.currentTime = 0; } catch (e2) { /* ignore */ }
        showMargin();
        video.muted = false;
        video.volume = 1;
        showSound();
        start();
        if (!marginFrame) marginFrame = root.requestAnimationFrame(watchMargin);
      },

      isPlaying: function () { return active; },

      /** The film's outer element, for a page that wants to style or inspect it. */
      element: box
    };
  }

  root.AssetCuesOpener = { create: create };
})(window);
