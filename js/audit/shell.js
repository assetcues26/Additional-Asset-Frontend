(function (AA) {
  'use strict';

  var healthTimer = null;
  var settingsOpen = false;

  /* ——— Service status pill ——— */
  function setHealthUI(state, label) {
    AA.state.health = state;
    var pill = AA.$('#health-pill');
    if (!pill) return;
    var text = label;
    if (AA.state.mock) {
      pill.className = 'health health--mock';
      text = 'Demo data';
    } else {
      pill.className = 'health health--' + state;
      if (!text) {
        if (state === 'online') text = 'Service online';
        else if (state === 'offline') text = 'Service offline';
        else text = 'Checking…';
      }
    }
    var lab = AA.$('.health__label', pill);
    if (lab) lab.textContent = text;
    pill.setAttribute('aria-label', text);
  }

  function checkHealth() {
    setHealthUI('checking');
    AA.api.health().then(function (res) {
      setHealthUI(res.ok ? 'online' : 'offline');
    });
  }

  function scheduleHealth() {
    if (healthTimer) window.clearInterval(healthTimer);
    healthTimer = window.setInterval(function () {
      if (AA.state.view === 'idle') checkHealth();
    }, 60000);
  }

  /* ——— Demo mode: sample results, no calls to the service ——— */
  function readDemo() {
    try { return sessionStorage.getItem(AA.config.STORAGE.demoMode) === '1'; } catch (e) { return false; }
  }

  function writeDemo(on) {
    try {
      if (on) sessionStorage.setItem(AA.config.STORAGE.demoMode, '1');
      else sessionStorage.removeItem(AA.config.STORAGE.demoMode);
    } catch (e) { /* ignore */ }
  }

  function applyDemoUI() {
    var on = !!AA.state.mock;
    var pill = AA.$('#mock-pill');
    if (pill) pill.hidden = !on;
    var toggle = AA.$('#settings-demo');
    if (toggle) toggle.checked = on;
  }

  function setDemo(on) {
    AA.state.mock = on ? (AA.state.mockParam || '1') : null;
    writeDemo(on);
    applyDemoUI();
    checkHealth();
    AA.toast(on ? 'Demo mode on. Sample results, no calls to the service.' : 'Demo mode off. The real service is used.', {
      type: on ? 'info' : 'success'
    });
  }

  /* ——— Settings panel ——— */
  function closeSettings() {
    var pop = AA.$('#settings-popover');
    if (pop) pop.hidden = true;
    settingsOpen = false;
    var btn = AA.$('#btn-settings');
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
      btn.focus();
    }
  }

  function openSettings() {
    var pop = AA.$('#settings-popover');
    if (!pop) return;
    pop.hidden = false;
    settingsOpen = true;
    var btn = AA.$('#btn-settings');
    if (btn) btn.setAttribute('aria-expanded', 'true');
    var status = AA.$('#settings-status');
    if (status) {
      status.className = 'popover__status';
      status.textContent = '';
    }
    applyDemoUI();
    var compress = AA.$('#settings-compress');
    if (compress) compress.checked = AA.state.compress;
    var input = AA.$('#settings-api');
    if (input) {
      input.value = AA.state.apiBase;
      input.focus();
      input.select();
    }
  }

  function saveApiBase(url) {
    url = AA.stripTrailingSlash(url.trim());
    if (!/^https?:\/\//i.test(url)) {
      AA.toast('API URL must start with http:// or https://', { type: 'error' });
      return false;
    }
    AA.state.apiBase = url;
    try { localStorage.setItem(AA.config.STORAGE.apiBase, url); } catch (e) { /* ignore */ }
    checkHealth();
    AA.toast('API address saved', { type: 'success' });
    return true;
  }

  /** "Test connection": asks the health route of the typed address, whatever the Demo switch says. */
  function testConnection(url, done) {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', url + AA.config.ENDPOINTS.health);
    xhr.timeout = AA.config.HEALTH_TIMEOUT_MS;
    xhr.responseType = 'text';
    xhr.onload = function () {
      var ok = false;
      try {
        var body = JSON.parse(xhr.responseText || 'null');
        ok = xhr.status === 200 && !!body && body.status === 'healthy';
      } catch (e) { ok = false; }
      done(ok);
    };
    xhr.onerror = xhr.ontimeout = function () { done(false); };
    xhr.send();
  }

  AA.shell = {
    init: function () {
      var header = AA.$('.app-header');
      window.addEventListener('scroll', function () {
        if (!header) return;
        header.classList.toggle('is-scrolled', window.scrollY > 4);
      }, { passive: true });

      // Logo: back to the upload screen
      var brand = AA.$('#brand-home');
      if (brand) {
        brand.addEventListener('click', function (e) {
          e.preventDefault();
          if (AA.state.view === 'processing') {
            if (!window.confirm('The audit is in progress. Cancel it and go back to the upload screen?')) return;
            if (AA.processing && AA.processing.cancel) AA.processing.cancel();
            return; // the cancel itself returns to the upload screen
          }
          AA.setView('idle');
        });
      }

      // "All modules": leaving while an audit runs asks first, as the other modules do.
      var hubBack = AA.$('#hub-back');
      if (hubBack) {
        hubBack.addEventListener('click', function (e) {
          if (AA.state.view !== 'processing') return;
          if (!window.confirm('The audit is in progress. Cancel it and go back to all modules?')) {
            e.preventDefault();
            return;
          }
          if (AA.processing && AA.processing.cancel) AA.processing.cancel();
        });
      }

      // Settings
      var btn = AA.$('#btn-settings');
      if (btn) {
        btn.addEventListener('click', function () {
          if (settingsOpen) closeSettings();
          else openSettings();
        });
      }

      var save = AA.$('#settings-save');
      var reset = AA.$('#settings-reset');
      var test = AA.$('#settings-test');
      var input = AA.$('#settings-api');
      var demo = AA.$('#settings-demo');

      if (save) {
        save.addEventListener('click', function () {
          if (input && saveApiBase(input.value)) closeSettings();
        });
      }
      if (reset) {
        reset.addEventListener('click', function () {
          if (input) input.value = AA.config.DEFAULT_API_BASE;
          saveApiBase(AA.config.DEFAULT_API_BASE);
        });
      }
      if (test) {
        test.addEventListener('click', function () {
          var status = AA.$('#settings-status');
          var url = input ? AA.stripTrailingSlash(input.value.trim()) : AA.state.apiBase;
          if (!/^https?:\/\//i.test(url)) {
            if (status) {
              status.className = 'popover__status is-bad';
              status.textContent = 'URL must start with http:// or https://';
            }
            return;
          }
          if (status) {
            status.className = 'popover__status';
            status.textContent = 'Testing…';
          }
          test.disabled = true;
          testConnection(url, function (ok) {
            test.disabled = false;
            if (!status) return;
            status.className = 'popover__status ' + (ok ? 'is-ok' : 'is-bad');
            status.textContent = ok ? '✓ Connected' : '✗ Could not connect';
          });
        });
      }
      if (demo) {
        demo.addEventListener('change', function () { setDemo(demo.checked); });
      }
      var compress = AA.$('#settings-compress');
      if (compress) {
        compress.addEventListener('change', function () {
          AA.compress.setOn(compress.checked);
          AA.toast(compress.checked ? 'Big photos are made smaller before the upload.' : 'The original photos are sent.', {
            type: 'success'
          });
        });
      }

      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && settingsOpen) {
          e.preventDefault();
          closeSettings();
        }
      });
      document.addEventListener('click', function (e) {
        if (!settingsOpen) return;
        var wrap = AA.$('.settings-wrap');
        if (wrap && !wrap.contains(e.target)) closeSettings();
      });

      window.addEventListener('focus', function () {
        if (AA.state.view === 'idle') checkHealth();
      });

      applyDemoUI();
      checkHealth();
      scheduleHealth();
    },

    checkHealth: checkHealth,
    openSettings: openSettings,
    setHealthUI: setHealthUI,
    readDemo: readDemo,
    writeDemo: writeDemo
  };
})(window.AA = window.AA || {});
