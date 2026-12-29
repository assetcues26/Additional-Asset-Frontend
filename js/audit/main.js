(function (AA) {
  'use strict';

  function readParams() {
    var params = new URLSearchParams(window.location.search);

    // API address: the link (?api=...) wins over the saved one.
    // Only an http:// or https:// address is taken; anything else is ignored.
    var api = (params.get('api') || '').trim();
    if (api && /^https?:\/\//i.test(api)) {
      AA.state.apiBase = AA.stripTrailingSlash(api);
    } else {
      try {
        var stored = localStorage.getItem(AA.config.STORAGE.apiBase);
        if (stored) AA.state.apiBase = AA.stripTrailingSlash(stored);
      } catch (e) { /* ignore */ }
    }

    // Demo mode: a sample named in the link (?mock=damage), else the saved Demo switch.
    // ?mock=0 switches demo mode off.
    var mock = params.get('mock');
    if (mock === '0') {
      AA.shell.writeDemo(false);
    } else if (mock) {
      AA.state.mockParam = mock;
      AA.state.mock = mock;
    } else if (AA.shell.readDemo()) {
      AA.state.mock = '1';
    }
  }

  function startApp() {
    AA.compress.init(); // before the form: it has to hear about new photos first
    AA.shell.init();
    AA.upload.init();
    AA.form.init();

    AA.setView('idle');
    document.documentElement.classList.add('is-entered');
    document.body.classList.add('is-entered');
  }

  function boot() {
    readParams();
    // Soft lock gate: the page starts only after unlocking (or when the lock is off).
    if (AA.lock && AA.lock.require) {
      AA.lock.require(startApp);
    } else {
      startApp();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.AA = window.AA || {});
