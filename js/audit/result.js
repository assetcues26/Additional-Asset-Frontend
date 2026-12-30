(function (AA) {
  'use strict';

  var SLOTS = ['tagging', 'audit'];

  function clear(el) {
    if (!el) return;
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function cap(text) {
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
  }

  /* ——— Verdict ——— */
  function renderVerdict(vm) {
    var box = AA.$('#result-verdict');
    if (!box) return;
    box.className = 'verdict-banner verdict-banner--' + vm.verdict;

    var icon = AA.$('#result-verdict-icon');
    if (icon) {
      clear(icon);
      icon.appendChild(AA.icon(vm.icon, { size: 20 }));
    }
    var title = AA.$('#result-title');
    if (title) title.textContent = vm.title;
    var msg = AA.$('#result-msg');
    if (msg) {
      msg.textContent = vm.message || '';
      msg.hidden = !vm.message;
    }
    // "Try again" only when a check could not run: the same photos go as a new request.
    var retry = AA.$('#btn-result-retry');
    if (retry) retry.hidden = vm.verdict !== 'incomplete';
  }

  /* ——— Customer ID: shown only when one was sent with the audit ——— */
  function renderCustomer(vm) {
    var line = AA.$('#result-customer');
    var value = AA.$('#result-customer-value');
    if (!line || !value) return;
    value.textContent = vm.customerId || '';
    line.hidden = !vm.customerId;
  }

  /* ——— Photos (left) ——— */
  function photoGroup(slot) {
    var conf = AA.config.SLOTS[slot];
    var photos = AA.state.photos[slot];
    var group = AA.el('div', { className: 'rphotos__group' });
    group.appendChild(AA.el('div', { className: 'micro', text: conf.title }));
    var grid = AA.el('div', { className: 'rphotos__grid' });
    photos.forEach(function (p, i) {
      var n = i + 1;
      var btn = AA.el('button', {
        className: 'rphotos__item',
        type: 'button',
        attrs: { 'aria-label': 'View ' + conf.word + ' photo ' + n + ' larger' }
      },
        AA.el('img', { attrs: { src: p.url, alt: cap(conf.word) + ' photo ' + n } }),
        AA.el('span', { className: 'pa__num', text: String(n), attrs: { 'aria-hidden': 'true' } })
      );
      btn.addEventListener('click', function () { AA.openLightbox(p.url, btn); });
      grid.appendChild(btn);
    });
    group.appendChild(grid);
    return group;
  }

  function renderPhotos(vm) {
    var root = AA.$('#result-photos');
    if (!root) return;
    clear(root);
    SLOTS.forEach(function (slot) { root.appendChild(photoGroup(slot)); });

    if (vm.issues.length) {
      var box = AA.el('div', { className: 'photo-problems' });
      box.appendChild(AA.el('div', { className: 'photo-problems__title' },
        AA.icon('alert', { size: 16 }), document.createTextNode('Photo problems')));
      var list = AA.el('ul', { className: 'photo-problems__list' });
      vm.issues.forEach(function (sentence) {
        list.appendChild(AA.el('li', { text: sentence }));
      });
      box.appendChild(list);
      root.appendChild(box);
    }
  }

  /* ——— Checks (right) ——— */
  function valueSide(label, side) {
    var col = AA.el('div', { className: 'check__side' });
    col.appendChild(AA.el('div', { className: 'micro', text: label }));
    // Words in place of a tag number, like "Not clearly visible", have no digit: they get the normal font.
    var kind = !side.text ? ' check__value--empty' : /\d/.test(side.text) ? '' : ' check__value--words';
    col.appendChild(AA.el('div', {
      className: 'check__value' + kind,
      text: side.text || '—'
    }));
    if (side.text && side.note) {
      col.appendChild(AA.el('div', { className: 'check__note', text: side.note }));
    }
    return col;
  }

  function conditionSide(label, cond) {
    var col = AA.el('div', { className: 'check__side' });
    col.appendChild(AA.el('div', { className: 'micro', text: label }));
    if (!cond) {
      col.appendChild(AA.el('div', { className: 'check__value check__value--empty', text: '—' }));
      return col;
    }
    var line = AA.el('div', { className: 'check__grade' });
    if (cond.grade) {
      var meta = AA.config.GRADES[cond.tone] || AA.config.GRADES.unknown;
      line.appendChild(AA.el('span', {
        className: 'grade-tag',
        style: { background: meta.bg, color: meta.color },
        text: cond.grade
      }));
    }
    if (cond.score != null) {
      line.appendChild(AA.el('span', { className: 'check__score', text: cond.score + ' / 10' }));
    }
    if (line.childNodes.length) col.appendChild(line);
    if (cond.summary) col.appendChild(AA.el('div', { className: 'check__note', text: cond.summary }));
    return col;
  }

  function damageList(items) {
    var wrap = AA.el('div', { className: 'check__damage' });
    wrap.appendChild(AA.el('div', { className: 'micro', text: 'Damage' }));
    var ul = AA.el('ul', { className: 'damage-rows' });
    items.forEach(function (it) {
      var li = AA.el('li');
      li.appendChild(AA.el('span', {
        className: 'damage-rows__what',
        // The service's own phrase when it sent one, otherwise the place and the type.
        text: cap(it.description) || [cap(it.location), it.type].filter(Boolean).join(' · ') || 'Damage'
      }));
      var tags = AA.el('span', { className: 'damage-rows__tags' });
      if (it.change) tags.appendChild(AA.el('span', { className: 'damage-rows__change', text: it.change }));
      if (it.severity) tags.appendChild(AA.el('span', { className: 'sev sev--' + it.severity, text: it.severity }));
      li.appendChild(tags);
      ul.appendChild(li);
    });
    wrap.appendChild(ul);
    return wrap;
  }

  function renderCheck(check) {
    var status = AA.config.STATUS[check.status] || AA.config.STATUS.none;
    var row = AA.el('section', {
      className: 'check check--' + check.status,
      dataset: { key: check.key },
      attrs: { 'aria-label': check.title + ': ' + status.label }
    });

    row.appendChild(AA.el('div', { className: 'check__head' },
      AA.el('h3', { className: 'check__title', text: check.title }),
      AA.el('span', { className: 'chip ' + status.chip + ' check__status', text: status.label })
    ));

    var sides = AA.el('div', { className: 'check__sides' });
    if (check.kind === 'condition') {
      sides.appendChild(conditionSide('At tagging', check.tagging));
      sides.appendChild(conditionSide('At audit', check.audit));
    } else {
      sides.appendChild(valueSide('At tagging', check.tagging));
      sides.appendChild(valueSide('At audit', check.audit));
    }
    row.appendChild(sides);

    if (check.registered) {
      row.appendChild(AA.el('div', { className: 'check__registered' },
        AA.el('span', { className: 'micro', text: 'Registered' }),
        AA.el('span', { className: 'check__registered-value', text: check.registered })
      ));
    }
    if (check.kind === 'condition' && check.damage.length) {
      row.appendChild(damageList(check.damage));
    }
    if (check.reason) {
      row.appendChild(AA.el('p', { className: 'check__reason', text: check.reason }));
    }
    return row;
  }

  function renderChecks(vm) {
    var root = AA.$('#result-checks');
    if (!root) return;
    clear(root);
    vm.checks.forEach(function (check) { root.appendChild(renderCheck(check)); });
  }

  /* ——— Buttons ——— */
  function wireActions(vm) {
    var another = AA.$('#btn-another');
    var stickyAnother = AA.$('#sticky-another');
    var edit = AA.$('#btn-edit');
    var copyJson = AA.$('#btn-copy-json');

    // A fresh start: the photos and the optional fields are cleared.
    function goAnother() {
      AA.state.result = null;
      AA.state.rawResult = null;
      AA.form.resetForm();
      AA.setView('idle');
    }
    // Back to the upload screen with the same photos still there.
    function goEdit() {
      AA.setView('idle');
    }

    if (another) another.onclick = goAnother;
    if (stickyAnother) stickyAnother.onclick = goAnother;
    if (edit) edit.onclick = goEdit;
    if (copyJson) {
      copyJson.onclick = function () {
        AA.copy(JSON.stringify(vm.copyPayload, null, 2)).then(function () {
          AA.toast('JSON copied', { type: 'success' });
          clear(copyJson);
          copyJson.appendChild(AA.icon('check'));
          copyJson.appendChild(document.createTextNode('Copied'));
          window.setTimeout(function () {
            clear(copyJson);
            copyJson.appendChild(AA.icon('copy'));
            copyJson.appendChild(document.createTextNode('Copy JSON'));
          }, 1400);
        }, function () {
          AA.toast('Could not copy', { type: 'error' });
        });
      };
    }
  }

  AA.resultView = {
    render: function () {
      var vm = AA.state.result;
      if (!vm) return;
      renderVerdict(vm);
      renderCustomer(vm);
      renderPhotos(vm);
      renderChecks(vm);
      wireActions(vm);
      AA.announce(vm.title + '. ' + (vm.message || ''));
    }
  };

  AA.errorView = {
    render: function () {
      var err = AA.state.error;
      if (!err) return;
      var title = AA.$('#error-title');
      var msg = AA.$('#error-msg');
      var hint = AA.$('#error-hint');
      var btnRetry = AA.$('#btn-error-retry');
      var btnSettings = AA.$('#btn-error-settings');

      if (title) title.textContent = err.title;
      if (msg) msg.textContent = err.message;
      if (hint) {
        clear(hint);
        hint.hidden = !err.hint;
        if (err.hint) {
          hint.appendChild(AA.icon('info'));
          hint.appendChild(AA.el('div', { text: err.hint }));
        }
      }
      if (btnRetry) btnRetry.hidden = !err.canRetry;
      if (btnSettings) btnSettings.hidden = !err.showSettings;
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    var retry = AA.$('#btn-error-retry');
    var edit = AA.$('#btn-error-edit');
    var settings = AA.$('#btn-error-settings');
    var resultRetry = AA.$('#btn-result-retry');

    if (retry) retry.addEventListener('click', function () { AA.processing.retry(); });
    if (resultRetry) resultRetry.addEventListener('click', function () { AA.processing.retry(); });
    if (edit) edit.addEventListener('click', function () { AA.setView('idle'); });
    if (settings) {
      settings.addEventListener('click', function () {
        AA.setView('idle');
        window.setTimeout(function () { AA.shell.openSettings(); }, 200);
      });
    }
  });
})(window.AA = window.AA || {});
