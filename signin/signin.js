/* AssetCues sign-in screen.

   A self-contained piece: this file and signin.css, nothing else. It draws a full-page card
   with a blue panel on one side and a password box on the other. When the password is right,
   the blue panel sweeps across the card with a curved edge and the screen fades away.

   It knows nothing about the page it sits on and it holds no password. The page gives it the
   words to show and a `verify` function that says whether a typed password is right.

   Use:
     var screen = AssetCuesSignin.create({
       appName: 'Audit AI',                        // used in the default sub-title
       logoSrc: 'assetcues-logo.png',              // optional
       heading: 'Welcome back',                    // on the blue panel
       tagline: 'AssetCues AI Modules',            // on the blue panel, under the heading
       title: 'Sign in',                           // above the password box
       subtitle: 'Enter the access password...',   // optional, under the title
       buttonLabel: 'Unlock',
       verify: function (password) { return Promise.resolve(true or false); },
       onUnlock: function () {},                   // right password: show the page now
       onClosed: function () {}                    // the screen is gone
     });
     screen.open();     // show it (also used to lock again)
     screen.close();    // hide it at once, without the animation
     screen.isOpen();
*/
(function (root) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var uid = 0;

  /* Timings of the opening animation, in milliseconds. */
  var INTRO_DELAY_MS = 180;  // the card appears first
  var INTRO_MS = 950;        // the blue panel sweeping in from the edge
  var INTRO_REVEAL = 0.55;   // how far the sweep has come when the words and the form fade in

  /* Timings of the unlock animation, in milliseconds. */
  var SWEEP_DELAY_MS = 90;   // the form fades a little before the panel starts to move
  var SWEEP_MS = 720;        // the blue panel crossing the card
  var HOLD_MS = 260;         // the card stays blue, with the tick, for a moment
  var FADE_MS = 320;         // the whole screen fading away (same value as in signin.css)

  /* The edge of the panel is drawn from this many points. */
  var POINTS = 56;
  /* How far apart the first and the last part of the edge start to move (0 = a straight edge). */
  var SPREAD = 0.38;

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

  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

  function easeOut(v) {
    return 1 - Math.pow(1 - v, 3);
  }

  function easeInOut(v) {
    return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
  }

  function reducedMotion() {
    return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* The resting shape of the blue panel.
     Wide card: how far the edge reaches across the card (a part of its width) at height t.
     Tall card: how far the edge reaches down the blue band (a part of the band) at position s. */
  function restWide(t) {
    var k = (t - 0.28) / 0.82;
    return 0.47 * Math.sqrt(Math.max(0, 1 - k * k));
  }

  function restTall(s) {
    var k = (s - 0.3) / 0.9;
    return Math.sqrt(Math.max(0, 1 - k * k));
  }

  /* When each part of the edge starts to move (0 = first, 1 = last): one gentle bow along the
     edge, so the edge bends as it travels. `phase` moves the bow, so no two sweeps look alike. */
  function makeOffsets(phase) {
    var raw = [];
    var lo = Infinity;
    var hi = -Infinity;
    var i;
    for (i = 0; i <= POINTS; i++) {
      var v = Math.sin(phase + (i / POINTS) * 2.6);
      raw.push(v);
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    return raw.map(function (v2) { return hi === lo ? 0.5 : (v2 - lo) / (hi - lo); });
  }

  var EYE_PATH = 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z';

  function eyeIcon(cls, crossed) {
    var svg = makeSvg('svg', { 'class': cls, width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' });
    svg.appendChild(makeSvg('path', {
      d: EYE_PATH, stroke: 'currentColor', 'stroke-width': 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
    }));
    svg.appendChild(makeSvg('circle', { cx: 12, cy: 12, r: 3, stroke: 'currentColor', 'stroke-width': 1.75 }));
    if (crossed) {
      svg.appendChild(makeSvg('path', { d: 'M4 4l16 16', stroke: 'currentColor', 'stroke-width': 1.75, 'stroke-linecap': 'round' }));
    }
    return svg;
  }

  function create(options) {
    var opts = options || {};
    var id = 'acs-' + (++uid);
    var appName = opts.appName || 'this app';

    /* ——— Build the screen ——— */
    var screen = make('div', 'acs');
    screen.hidden = true;
    screen.setAttribute('role', 'dialog');
    screen.setAttribute('aria-modal', 'true');
    screen.setAttribute('aria-labelledby', id + '-title');

    var card = make('div', 'acs__card');
    screen.appendChild(card);

    // The white side: logo, title and the password box.
    var formSide = make('div', 'acs__form-side');
    var form = make('form', 'acs__form');
    form.setAttribute('autocomplete', 'off');
    form.noValidate = true;

    if (opts.logoSrc) {
      var logo = make('img', 'acs__logo');
      logo.src = opts.logoSrc;
      logo.alt = opts.logoAlt || '';
      form.appendChild(logo);
    }

    var title = make('h1', 'acs__title', opts.title || 'Sign in');
    title.id = id + '-title';
    form.appendChild(title);
    form.appendChild(make('p', 'acs__sub',
      opts.subtitle != null ? opts.subtitle : 'Enter the access password to use ' + appName + '.'));

    var label = make('label', 'acs__label', opts.passwordLabel || 'Password');
    label.htmlFor = id + '-password';
    form.appendChild(label);

    var wrap = make('div', 'acs__input-wrap');
    var input = make('input', 'acs__input');
    input.id = id + '-password';
    input.type = 'password';
    input.name = 'password';
    input.setAttribute('autocomplete', 'current-password');
    input.setAttribute('aria-describedby', id + '-error');
    wrap.appendChild(input);

    // The eye button. type="button": it must never send the form.
    var eye = make('button', 'acs__eye');
    eye.type = 'button';
    eye.setAttribute('aria-label', 'Show password');
    eye.setAttribute('aria-pressed', 'false');
    eye.title = 'Show password';
    eye.appendChild(eyeIcon('acs__eye-on', false));
    eye.appendChild(eyeIcon('acs__eye-off', true));
    wrap.appendChild(eye);
    form.appendChild(wrap);

    var error = make('div', 'acs__error');
    error.id = id + '-error';
    error.setAttribute('role', 'alert');
    form.appendChild(error);

    var submit = make('button', 'acs__submit');
    submit.type = 'submit';
    var submitLabel = make('span', 'acs__submit-label', opts.buttonLabel || 'Unlock');
    submit.appendChild(submitLabel);
    form.appendChild(submit);

    formSide.appendChild(form);
    card.appendChild(formSide);

    // The blue panel: one shape whose edge is redrawn while it sweeps.
    var wave = makeSvg('svg', { 'class': 'acs__wave', 'aria-hidden': 'true', focusable: 'false', preserveAspectRatio: 'none' });
    var defs = makeSvg('defs');
    var grad = makeSvg('linearGradient', { id: id + '-blue', x1: '0', y1: '0', x2: '1', y2: '1' });
    var stopA = makeSvg('stop', { offset: '0', 'class': 'acs__stop-a' });
    var stopB = makeSvg('stop', { offset: '0.55', 'class': 'acs__stop-b' });
    var stopC = makeSvg('stop', { offset: '1', 'class': 'acs__stop-c' });
    grad.appendChild(stopA); grad.appendChild(stopB); grad.appendChild(stopC);
    defs.appendChild(grad);
    wave.appendChild(defs);
    var wavePath = makeSvg('path', { fill: 'url(#' + id + '-blue)' });
    wave.appendChild(wavePath);
    card.appendChild(wave);

    // Decoration on the panel: three glossy balls.
    var balls = make('div', 'acs__balls');
    balls.setAttribute('aria-hidden', 'true');
    ['a', 'b', 'c'].forEach(function (name) {
      balls.appendChild(make('span', 'acs__ball acs__ball--' + name));
    });
    card.appendChild(balls);

    // The words on the panel.
    var panel = make('div', 'acs__panel');
    panel.appendChild(make('div', 'acs__heading', opts.heading || 'Welcome back'));
    if (opts.tagline) panel.appendChild(make('div', 'acs__tagline', opts.tagline));
    card.appendChild(panel);

    // The tick shown when the card has turned blue.
    var done = make('div', 'acs__done');
    done.setAttribute('aria-hidden', 'true');
    var tick = makeSvg('svg', { width: 34, height: 34, viewBox: '0 0 24 24', fill: 'none' });
    tick.appendChild(makeSvg('path', {
      d: 'M5 12.5l4.5 4.5L19 7.5', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
    }));
    var ring = make('span', 'acs__done-ring');
    ring.appendChild(tick);
    done.appendChild(ring);
    card.appendChild(done);

    /* ——— State ——— */
    var open = false;
    var busy = false;        // checking the password, or playing the unlock animation
    var progress = 0;        // 0 = panel at rest, 1 = the whole card is blue
    var intro = 1;           // 0 = panel not in yet, 1 = panel at rest (the opening sweep)
    var offsets = makeOffsets(0);
    var frame = 0;
    var timers = [];
    var finished = true;
    var attached = false;
    var observer = null;

    function later(fn, ms) {
      var t = root.setTimeout(fn, ms);
      timers.push(t);
      return t;
    }

    function clearTimers() {
      timers.forEach(function (t) { root.clearTimeout(t); });
      timers = [];
      if (frame) { root.cancelAnimationFrame(frame); frame = 0; }
    }

    function layout() {
      var cs = root.getComputedStyle(card);
      return {
        tall: cs.getPropertyValue('--acs-layout').trim() === 'tall',
        band: parseFloat(cs.getPropertyValue('--acs-band')) || 160
      };
    }

    /** Draws the blue panel for the current `progress`. */
    function draw() {
      var W = card.clientWidth;
      var H = card.clientHeight;
      if (!W || !H) return;
      var lay = layout();
      var pts = [];
      var i;
      for (i = 0; i <= POINTS; i++) {
        var t = i / POINTS;
        var rest = lay.tall ? restTall(t) * lay.band : restWide(t) * W;
        if (intro < 1) {
          // Opening: each part of the edge grows from the card's side to its resting place.
          rest *= easeOut(clamp01(intro * (1 + SPREAD) - offsets[i] * SPREAD));
        }
        var full = (lay.tall ? H : W) * 1.03;
        var e = progress <= 0 ? 0 : easeInOut(clamp01(progress * (1 + SPREAD) - offsets[i] * SPREAD));
        var v = rest + (full - rest) * e;
        pts.push(lay.tall ? [t * W, v] : [v, t * H]);
      }
      var d;
      if (lay.tall) {
        // Along the top, then back along the edge from right to left.
        d = 'M0 0L' + W + ' 0';
        for (i = POINTS; i >= 0; i--) d += 'L' + pts[i][0].toFixed(1) + ' ' + pts[i][1].toFixed(1);
      } else {
        // Down the edge from top to bottom, then back along the left side.
        d = 'M0 0';
        for (i = 0; i <= POINTS; i++) d += 'L' + pts[i][0].toFixed(1) + ' ' + pts[i][1].toFixed(1);
        d += 'L0 ' + H;
      }
      wave.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      wavePath.setAttribute('d', d + 'Z');
    }

    function setPasswordShown(shown) {
      input.type = shown ? 'text' : 'password';
      eye.setAttribute('aria-pressed', shown ? 'true' : 'false');
      eye.setAttribute('aria-label', shown ? 'Hide password' : 'Show password');
      eye.title = shown ? 'Hide password' : 'Show password';
    }

    function setBusy(on, text) {
      busy = on;
      submit.setAttribute('aria-disabled', on ? 'true' : 'false');
      submitLabel.textContent = text || opts.buttonLabel || 'Unlock';
    }

    function shake() {
      screen.classList.remove('acs--shake');
      void card.offsetWidth; // restart the animation
      screen.classList.add('acs--shake');
      later(function () { screen.classList.remove('acs--shake'); }, 340);
    }

    function fail(message) {
      setBusy(false);
      error.textContent = message;
      shake();
      try { input.focus(); input.select(); } catch (e) { /* ignore */ }
    }

    /** The screen is gone: tidy up, ready to be opened again. */
    function hideNow() {
      clearTimers();
      open = false;
      finished = true;
      document.documentElement.classList.remove('acs-open');
      screen.hidden = true;
      screen.classList.remove('acs--in', 'acs--intro', 'acs--unlocking', 'acs--done', 'acs--closing', 'acs--shake');
      setPasswordShown(false); // a shown password is not left readable behind the page
      input.value = '';
      progress = 0;
      intro = 1;
      setBusy(false);
    }

    /** Right password, animation over (or skipped): hand over to the page and fade away. */
    function finish() {
      if (finished) return;
      finished = true;
      clearTimers();
      // The page gets its scroll bar back before it shows, so it does not jump at the end.
      document.documentElement.classList.remove('acs-open');
      if (typeof opts.onUnlock === 'function') {
        try { opts.onUnlock(); } catch (e) { if (root.console) root.console.error(e); }
      }
      screen.classList.add('acs--closing');
      later(function () {
        hideNow();
        if (typeof opts.onClosed === 'function') {
          try { opts.onClosed(); } catch (e2) { if (root.console) root.console.error(e2); }
        }
      }, reducedMotion() ? 0 : FADE_MS);
    }

    /** The words, the balls and the form come in once the panel has swept part of the way. */
    function revealContent() {
      screen.classList.remove('acs--intro');
    }

    /** The panel at rest, the opening sweep over (or skipped). */
    function endIntro() {
      intro = 1;
      revealContent();
      draw();
    }

    /** Opening: the blue panel sweeps in from the card's side with a bending edge. */
    function playIntro() {
      if (reducedMotion()) { endIntro(); return; }
      intro = 0;
      offsets = makeOffsets(Math.random() * Math.PI * 2);
      screen.classList.add('acs--intro');
      draw();
      var started = 0;

      function step(now) {
        if (!open || intro >= 1) return;
        if (!started) started = now;
        intro = clamp01((now - started - INTRO_DELAY_MS) / INTRO_MS);
        draw();
        if (intro >= INTRO_REVEAL) revealContent();
        if (intro >= 1) { frame = 0; endIntro(); return; }
        frame = root.requestAnimationFrame(step);
      }
      frame = root.requestAnimationFrame(step);

      // A hidden browser tab pauses the drawing: the screen must still be usable.
      later(function () { if (intro < 1) endIntro(); }, INTRO_DELAY_MS + INTRO_MS + 500);
    }

    /* ——— The balls follow the mouse a little ——— */
    var pointerFrame = 0;
    var pointerX = 0;
    var pointerY = 0;

    function applyPointer() {
      pointerFrame = 0;
      card.style.setProperty('--acs-px', pointerX.toFixed(3));
      card.style.setProperty('--acs-py', pointerY.toFixed(3));
    }

    function onPointerMove(e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      if (reducedMotion() || busy) return;
      var r = card.getBoundingClientRect();
      if (!r.width || !r.height) return;
      pointerX = clamp01((e.clientX - r.left) / r.width) * 2 - 1;
      pointerY = clamp01((e.clientY - r.top) / r.height) * 2 - 1;
      if (!pointerFrame) pointerFrame = root.requestAnimationFrame(applyPointer);
    }

    function resetPointer() {
      pointerX = 0;
      pointerY = 0;
      if (!pointerFrame) pointerFrame = root.requestAnimationFrame(applyPointer);
    }

    /** Right password: fade the form, sweep the panel across, show the tick, then finish. */
    function playUnlock() {
      // A very quick password can arrive during the opening sweep: end it first.
      if (frame) { root.cancelAnimationFrame(frame); frame = 0; }
      if (intro < 1) endIntro();
      resetPointer();
      finished = false;
      setPasswordShown(false);
      screen.classList.add('acs--unlocking');
      try { input.blur(); } catch (e) { /* ignore */ }

      if (reducedMotion()) { finish(); return; }

      offsets = makeOffsets(Math.random() * Math.PI * 2);
      var started = 0;
      var tickShown = false;

      function step(now) {
        if (finished) return;
        if (!started) started = now;
        progress = clamp01((now - started - SWEEP_DELAY_MS) / SWEEP_MS);
        draw();
        if (progress >= 0.5 && !tickShown) {
          tickShown = true;
          screen.classList.add('acs--done');
        }
        if (progress >= 1) {
          frame = 0;
          later(finish, HOLD_MS);
          return;
        }
        frame = root.requestAnimationFrame(step);
      }
      frame = root.requestAnimationFrame(step);

      // A hidden browser tab pauses the drawing: the unlock must still end.
      later(finish, SWEEP_DELAY_MS + SWEEP_MS + HOLD_MS + 600);
    }

    function attempt() {
      if (busy) return;
      var password = input.value;
      if (!password) {
        fail('Enter the access password.');
        return;
      }
      error.textContent = '';
      setBusy(true, 'Checking…');

      var result;
      try {
        result = typeof opts.verify === 'function' ? opts.verify(password) : false;
      } catch (e) {
        result = Promise.reject(e);
      }
      Promise.resolve(result).then(function (ok) {
        if (!open) return;
        if (!ok) {
          fail('Incorrect password.');
          return;
        }
        submitLabel.textContent = opts.buttonLabel || 'Unlock';
        playUnlock(); // stays busy until the screen is gone
      }, function () {
        if (!open) return;
        fail('The password could not be checked. Try again.');
      });
    }

    /* ——— Wiring ——— */
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      attempt();
    });

    // A mouse click on the eye must not take the typing cursor out of the password box.
    eye.addEventListener('mousedown', function (e) { e.preventDefault(); });
    eye.addEventListener('click', function () {
      if (busy) return;
      setPasswordShown(eye.getAttribute('aria-pressed') !== 'true');
    });

    // Keep the Tab key inside the screen while it is open.
    screen.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var stops = [input, eye, submit];
      var at = stops.indexOf(document.activeElement);
      e.preventDefault();
      if (busy) return;
      var next = at === -1 ? 0 : (at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length;
      stops[next].focus();
    });

    function onResize() { if (open) draw(); }

    function attach() {
      if (attached) return;
      attached = true;
      document.body.appendChild(screen);
      if (root.ResizeObserver) {
        observer = new root.ResizeObserver(onResize);
        observer.observe(card);
      }
      root.addEventListener('resize', onResize);
      screen.addEventListener('pointermove', onPointerMove);
      screen.addEventListener('pointerleave', resetPointer);
    }

    return {
      /** Shows the screen with an empty, hidden password box. Also used to lock again. */
      open: function () {
        attach();
        clearTimers();
        open = true;
        finished = true;
        progress = 0;
        intro = 1;
        offsets = makeOffsets(0);
        screen.classList.remove('acs--in', 'acs--intro', 'acs--unlocking', 'acs--done', 'acs--closing', 'acs--shake');
        if (!reducedMotion()) {
          // Panel, words and form wait for the opening sweep.
          intro = 0;
          screen.classList.add('acs--intro');
        }
        resetPointer();
        // The page behind must not scroll while the screen is up.
        document.documentElement.classList.add('acs-open');
        screen.hidden = false;
        setPasswordShown(false);
        setBusy(false);
        input.value = '';
        error.textContent = '';
        draw();
        // Next frame, so the card's entrance is animated; then the panel sweeps in.
        root.requestAnimationFrame(function () {
          if (!open) return;
          screen.classList.add('acs--in');
          playIntro();
        });
        later(function () { try { input.focus(); } catch (e) { /* ignore */ } }, 60);
      },

      /** Hides the screen at once, without the animation and without calling onUnlock. */
      close: function () {
        if (attached) hideNow();
      },

      isOpen: function () { return open; },

      /** The screen's outer element, for a page that wants to style or inspect it. */
      element: screen
    };
  }

  root.AssetCuesSignin = { create: create };
})(window);
