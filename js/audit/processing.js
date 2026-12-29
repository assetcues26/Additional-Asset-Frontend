/* The waiting screen: one tagging photo and one audit photo side by side, one message line,
   a running clock and Cancel. The service sends no progress, so only the upload is a real number. */
(function (AA) {
  'use strict';

  var SLOTS = ['tagging', 'audit'];
  var elapsedTimer = null;
  var rotatorTimer = null;
  var longWaitTimer = null;
  var pairTimer = null;
  var activeHandle = null;
  var runId = 0;
  var longWait = false;
  var pairIndex = { tagging: 0, audit: 0 };

  function setLine(text) {
    var el = AA.$('#proc-rotator');
    if (el) el.textContent = text;
  }

  /** The bar shows the real upload percentage, then a moving stripe while the audit runs. */
  function setBar(pct) {
    var bar = AA.$('#progress-bar');
    var fill = AA.$('#progress-fill');
    if (!bar || !fill) return;
    if (pct == null) {
      bar.classList.add('is-waiting');
      bar.removeAttribute('aria-valuenow');
      bar.setAttribute('aria-valuetext', 'Audit in progress');
      fill.style.width = '';
      return;
    }
    bar.classList.remove('is-waiting');
    bar.setAttribute('aria-valuenow', String(pct));
    bar.setAttribute('aria-valuetext', 'Uploading photos, ' + pct + ' percent');
    fill.style.width = pct + '%';
  }

  function showPair(slot) {
    var photos = AA.state.photos[slot];
    var img = AA.$('#pair-' + slot + '-img');
    var count = AA.$('#pair-' + slot + '-count');
    if (!img || !photos.length) return;
    var i = pairIndex[slot] % photos.length;
    img.src = photos[i].url;
    if (count) count.textContent = photos.length > 1 ? (i + 1) + ' of ' + photos.length : '';
  }

  /** With several photos in an area, they change slowly. */
  function startPairSwap() {
    pairTimer = window.setInterval(function () {
      SLOTS.forEach(function (slot) {
        if (AA.state.photos[slot].length < 2) return;
        var img = AA.$('#pair-' + slot + '-img');
        pairIndex[slot] += 1;
        if (!img || AA.prefersReducedMotion()) {
          showPair(slot);
          return;
        }
        img.classList.add('is-swap');
        window.setTimeout(function () {
          showPair(slot);
          img.classList.remove('is-swap');
        }, 220);
      });
    }, AA.config.PAIR_SWAP_MS);
  }

  function startRotator() {
    var el = AA.$('#proc-rotator');
    var msgs = AA.config.ROTATOR;
    var i = 0;
    setLine(msgs[0]);
    rotatorTimer = window.setInterval(function () {
      var tick = rotatorTimer;
      i = (i + 1) % msgs.length;
      if (!el || AA.prefersReducedMotion()) {
        setLine(msgs[i]);
        return;
      }
      el.classList.add('is-swap');
      window.setTimeout(function () {
        el.classList.remove('is-swap');
        // The rotator was stopped meanwhile (long wait, or a new run): keep the line that is there.
        if (rotatorTimer !== tick) return;
        setLine(msgs[i]);
      }, 220);
    }, AA.config.ROTATOR_MS);
  }

  function stopRotator() {
    if (rotatorTimer) window.clearInterval(rotatorTimer);
    rotatorTimer = null;
  }

  function startElapsed() {
    var el = AA.$('#proc-timer');
    var start = AA.state.request.startedAt;
    elapsedTimer = window.setInterval(function () {
      if (el) el.textContent = AA.format.mmss(Date.now() - start);
    }, 250);
  }

  function clearTimers() {
    if (elapsedTimer) window.clearInterval(elapsedTimer);
    if (pairTimer) window.clearInterval(pairTimer);
    if (longWaitTimer) window.clearTimeout(longWaitTimer);
    stopRotator();
    elapsedTimer = pairTimer = longWaitTimer = null;
  }

  function resetUI() {
    clearTimers();
    longWait = false;
    pairIndex.tagging = 0;
    pairIndex.audit = 0;
    SLOTS.forEach(showPair);
    setBar(0);
    setLine('Uploading photos…');
    var timer = AA.$('#proc-timer');
    if (timer) timer.textContent = '00:00';
  }

  function onSuccess(body) {
    if (!AA.isValidResult(body)) {
      // HTTP 200, but not an audit result (for example another service behind the API address).
      onFail({ status: 500, body: null });
      return;
    }
    clearTimers();
    AA.state.rawResult = body;
    AA.state.result = AA.normalize(body);
    AA.setView('result');
    if (AA.resultView) AA.resultView.render();
  }

  function onFail(err) {
    clearTimers();
    if (err && err.kind === 'aborted') {
      AA.setView('idle');
      AA.toast('Audit cancelled. Your photos are still here.', { type: 'info' });
      return;
    }
    AA.state.error = err && err.kind
      ? AA.errors.fromFailure(err.kind)
      : AA.errors.fromResponse((err && err.status) || 500, err && err.body);
    AA.setView('error');
    if (AA.errorView) AA.errorView.render();
  }

  AA.processing = {
    /** Send the photos that are on the upload screen. "Try again" calls this too: a new request. */
    start: function () {
      // One audit at a time: a second tap or Ctrl+Enter while one runs does nothing.
      if (activeHandle) return;
      var mine = ++runId;
      resetUI();
      AA.state.request.startedAt = Date.now();
      AA.state.request.uploadPct = 0;
      AA.setView('processing');

      startElapsed();
      startPairSwap();
      longWaitTimer = window.setTimeout(function () {
        longWait = true;
        stopRotator();
        setLine(AA.config.LONG_WAIT);
      }, AA.config.LONG_WAIT_MS);

      // An optional field as typed, or undefined when it is empty: an empty field is not sent.
      function typed(key) {
        return String(AA.state.inputs[key] || '').trim() || undefined;
      }
      var handle = AA.api.analyze({
        tagging: AA.upload.files('tagging'),
        audit: AA.upload.files('audit'),
        tagNumber: typed('tagNumber'),
        assetName: typed('assetName'),
        assetDescription: typed('assetDescription'),
        customerId: typed('customerId')
      }, {
        onUploadProgress: function (pct) {
          if (mine !== runId) return;
          AA.state.request.uploadPct = pct;
          setBar(pct);
          setLine('Uploading photos… ' + pct + '%');
        },
        onUploadDone: function () {
          if (mine !== runId) return;
          setBar(null);
          AA.announce('Photos uploaded. The audit is running.');
          if (longWait) setLine(AA.config.LONG_WAIT);
          else startRotator();
        }
      });
      activeHandle = handle;

      handle.then(function (res) {
        if (mine !== runId) return;
        activeHandle = null;
        if (res.status >= 200 && res.status < 300) onSuccess(res.body);
        else onFail({ status: res.status, body: res.body });
      }).catch(function (err) {
        if (err instanceof Error && window.console) console.error(err);
        if (mine !== runId) return;
        activeHandle = null;
        onFail(err);
      });
    },

    /** True while an audit request is on its way. */
    isRunning: function () {
      return !!activeHandle;
    },

    cancel: function () {
      if (activeHandle && activeHandle.abort) activeHandle.abort();
    },

    retry: function () {
      // The "Compress photos" switch may have been changed on this screen: wait until the photos are
      // ready, and check their size again. The upload screen says what is wrong with them.
      var screen = AA.state.view;
      AA.compress.ready().then(function () {
        if (AA.state.view !== screen) return; // the user has left meanwhile
        if (AA.form.validate().ok) AA.processing.start();
        else AA.setView('idle');
      });
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    var btn = AA.$('#btn-cancel');
    if (btn) {
      btn.addEventListener('click', function () {
        AA.processing.cancel();
      });
    }
  });
})(window.AA = window.AA || {});
