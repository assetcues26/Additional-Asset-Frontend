/* Validation & Catalogue — optional "registered record" fields (name, description, tag) and cost fields. */
(function (AA) {
  'use strict';

  var RECORD_FIELDS = [
    { name: 'assetname', key: 'assetName' },
    { name: 'description', key: 'description' },
    { name: 'tagnumber', key: 'tagNumber' }
  ];

  var COST_FIELDS = [
    { name: 'cost', key: 'cost', clean: cleanCost },
    { name: 'currency', key: 'currency', clean: cleanCurrency },
    { name: 'acquisitiondate', key: 'acquisitionDate' }
  ];

  var FIELDS = RECORD_FIELDS.concat(COST_FIELDS);

  /** Digits and a single decimal point (backend expects a non-negative number). */
  function cleanCost(v) {
    var s = String(v).replace(/[^\d.]/g, '');
    var dot = s.indexOf('.');
    if (dot !== -1) s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '');
    return s;
  }

  function cleanCurrency(v) {
    return String(v).replace(/[^a-z]/gi, '').toUpperCase().slice(0, 3);
  }

  function updateCounter() {
    var counter = AA.$('#counter-description');
    var input = AA.$('#input-description');
    if (!counter || !input) return;
    var max = (AA.config.TEXT_LIMITS && AA.config.TEXT_LIMITS.description) || 2000;
    counter.textContent = input.value.length + ' / ' + max;
  }

  function setBadge(id, fields, num) {
    var badge = AA.$(id);
    if (!badge) return;
    var any = fields.some(function (f) {
      return String(AA.state.inputs[f.key] || '').trim() !== '';
    });
    badge.classList.toggle('is-done', any);
    while (badge.firstChild) badge.removeChild(badge.firstChild);
    if (any) badge.appendChild(AA.icon('check', { size: 14 }));
    else badge.textContent = num;
  }

  function updateBadge() {
    setBadge('#step-record-badge', RECORD_FIELDS, '3');
    setBadge('#step-cost-badge', COST_FIELDS, '4');
  }

  function sync(f) {
    var input = AA.$('#input-' + f.name);
    var wrap = AA.$('#field-' + f.name);
    if (!input) return;
    if (f.clean) {
      var cleaned = f.clean(input.value);
      if (cleaned !== input.value) input.value = cleaned;
    }
    var value = f.key === 'cost' && !/\d/.test(input.value) ? '' : input.value;
    AA.state.inputs[f.key] = value;
    if (wrap) wrap.classList.toggle('is-valid', value.trim() !== '');
  }

  function syncAll() {
    FIELDS.forEach(sync);
    updateCounter();
    updateBadge();
  }

  function clearRecord() {
    FIELDS.forEach(function (f) {
      var input = AA.$('#input-' + f.name);
      if (input) input.value = '';
    });
    syncAll();
  }

  function todayIso() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function init() {
    FIELDS.forEach(function (f) {
      var input = AA.$('#input-' + f.name);
      if (!input) return;
      var max = AA.config.TEXT_LIMITS && AA.config.TEXT_LIMITS[f.key];
      if (max) input.setAttribute('maxlength', String(max));
      var evt = input.type === 'date' ? 'change' : 'input';
      input.addEventListener(evt, function () {
        sync(f);
        if (f.key === 'description') updateCounter();
        updateBadge();
      });
      if (evt === 'change') input.addEventListener('input', function () { sync(f); updateBadge(); });
    });

    var date = AA.$('#input-acquisitiondate');
    if (date) date.setAttribute('max', todayIso());

    AA.$$('[data-action="reset"]').forEach(function (btn) {
      btn.addEventListener('click', clearRecord);
    });

    syncAll();
  }

  AA.vcForm = {
    init: init,
    clearRecord: clearRecord
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window.AA = window.AA || {});
