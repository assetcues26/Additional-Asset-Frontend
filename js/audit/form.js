(function (AA) {
  'use strict';

  var submitting = false;

  /* The optional fields under "Advanced": the box on the page, and where its text is kept. */
  var FIELDS = [
    { id: '#input-tagnumber', key: 'tagNumber' },
    { id: '#input-assetname', key: 'assetName' },
    { id: '#input-assetdescription', key: 'assetDescription' },
    { id: '#input-customerid', key: 'customerId' }
  ];

  function megabytes(bytes) {
    return (bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '') + ' MB';
  }

  function validate() {
    var taggingOk = AA.upload.count('tagging') >= 1;
    var auditOk = AA.upload.count('audit') >= 1;
    var total = AA.upload.totalBytes();
    // While the photos are being made smaller, their final size is not known yet.
    var preparing = AA.compress.isBusy();
    var sizeOk = preparing || total.sent <= AA.config.MAX_TOTAL_BYTES;
    return {
      ok: taggingOk && auditOk && sizeOk,
      taggingOk: taggingOk,
      auditOk: auditOk,
      sizeOk: sizeOk,
      preparing: preparing,
      total: total.sent,
      picked: total.picked
    };
  }

  function setBadge(id, done, number) {
    var badge = AA.$(id);
    if (!badge) return;
    badge.classList.toggle('is-done', done);
    while (badge.firstChild) badge.removeChild(badge.firstChild);
    if (done) badge.appendChild(AA.icon('check', { size: 14 }));
    else badge.textContent = number;
  }

  function updateSubmitState() {
    var v = validate();
    AA.$$('[data-action="analyze"]').forEach(function (btn) {
      btn.setAttribute('aria-disabled', v.ok ? 'false' : 'true');
    });

    setBadge('#step-tagging-badge', v.taggingOk, '1');
    setBadge('#step-audit-badge', v.auditOk, '2');

    var limit = megabytes(AA.config.MAX_TOTAL_BYTES);
    var line = AA.$('#size-line');
    if (line) {
      line.classList.toggle('is-over', !v.sizeOk);
      if (v.preparing) {
        line.removeAttribute('role');
        line.textContent = 'Making the photos smaller…';
      } else if (v.sizeOk) {
        line.removeAttribute('role');
        line.textContent = 'Photos: ' + megabytes(v.total) + ' of ' + limit +
          (v.total < v.picked ? ' (made smaller from ' + megabytes(v.picked) + ')' : '');
      } else {
        line.setAttribute('role', 'alert');
        line.textContent = 'The photos together are ' + megabytes(v.total) + '. The limit is ' + limit +
          '. Remove or replace a photo.';
      }
    }

    if (v.ok) {
      var summary = AA.$('#validation-summary');
      if (summary) summary.textContent = '';
    }
  }

  function isBusy() {
    return submitting || (AA.processing && AA.processing.isRunning());
  }

  function doSubmit() {
    if (isBusy() || AA.state.view !== 'idle') return;
    var v = validate();
    var summary = AA.$('#validation-summary');
    if (!v.ok) {
      if (summary) {
        summary.textContent = (!v.taggingOk || !v.auditOk)
          ? 'Add at least one tagging photo and one audit photo to continue.'
          : '';
        summary.setAttribute('role', 'alert');
      }
      AA.$$('[data-action="analyze"]').forEach(function (b) { AA.fx.shake(b); });
      if (!v.taggingOk) AA.upload.focusAdd('tagging');
      else if (!v.auditOk) AA.upload.focusAdd('audit');
      else AA.fx.shake(AA.$('#size-line'));
      return;
    }
    if (summary) summary.textContent = '';

    submitting = true;
    AA.$$('[data-action="analyze"]').forEach(function (b) {
      b.setAttribute('aria-disabled', 'true');
      var label = AA.$('.btn-label', b);
      if (label) label.textContent = 'Starting…';
    });

    window.setTimeout(function () {
      // Usually ready at once; a click right after adding big photos waits for them here.
      AA.compress.ready().then(function () {
        AA.$$('[data-action="analyze"]').forEach(function (b) {
          var label = AA.$('.btn-label', b);
          if (label) label.textContent = AA.config.SUBMIT_LABEL;
        });
        // Start first, then clear the flag, so nothing can slip in between.
        if (AA.processing && validate().ok) AA.processing.start();
        submitting = false;
        updateSubmitState();
      });
    }, 180);
  }

  /** A fresh start: no photos, the optional fields empty. Not while an audit is starting or running. */
  function resetForm() {
    if (isBusy()) return;
    AA.upload.clearPhotos();
    FIELDS.forEach(function (f) {
      AA.state.inputs[f.key] = '';
      var input = AA.$(f.id);
      if (input) input.value = '';
    });
    var summary = AA.$('#validation-summary');
    if (summary) summary.textContent = '';
    updateSubmitState();
  }

  AA.form = {
    init: function () {
      FIELDS.forEach(function (f) {
        var input = AA.$(f.id);
        if (!input) return;
        input.addEventListener('input', function () {
          AA.state.inputs[f.key] = input.value;
        });
      });

      document.addEventListener('aa:files-changed', updateSubmitState);
      document.addEventListener('aa:photos-ready', updateSubmitState);
      updateSubmitState();

      AA.$$('[data-action="analyze"]').forEach(function (btn) {
        btn.addEventListener('click', doSubmit); // a switched-off button still explains what is missing
      });

      AA.$$('[data-action="reset"]').forEach(function (btn) {
        btn.addEventListener('click', resetForm);
      });

      document.addEventListener('keydown', function (e) {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && AA.state.view === 'idle') {
          e.preventDefault();
          doSubmit();
        }
      });
    },

    validate: validate,
    updateSubmitState: updateSubmitState,
    resetForm: resetForm,
    submit: doSubmit
  };
})(window.AA = window.AA || {});
