(function (AA) {
  'use strict';

  function parseBody(text) {
    if (!text) return null;
    try { return JSON.parse(text); }
    catch (e) { return null; }
  }

  function simulateUpload(onProgress, done) {
    var pct = 0;
    var id = window.setInterval(function () {
      pct += 12 + Math.random() * 18;
      if (pct >= 100) {
        pct = 100;
        window.clearInterval(id);
        if (onProgress) onProgress(100);
        if (done) done();
      } else if (onProgress) {
        onProgress(Math.floor(pct));
      }
    }, 80);
    return function abort() { window.clearInterval(id); };
  }

  AA.api = {
    /**
     * Send one audit: the photos as form-data files, in upload order.
     * @param {{tagging:File[], audit:File[], tagNumber?:string, assetName?:string,
     *   assetDescription?:string, customerId?:string}} payload
     * @param {{onUploadProgress?:Function, onUploadDone?:Function}} [hooks]
     * @returns {Promise<{status:number, body:object}> & {abort:Function}}
     */
    analyze: function (payload, hooks) {
      hooks = hooks || {};
      var aborted = false;
      var xhr = null;
      var abortSim = null;
      var timer = null;
      var settle = null;

      var promise = new Promise(function (resolve, reject) {
        settle = { resolve: resolve, reject: reject };

        if (AA.state.mock) {
          var mock = AA.mocks.resolve(AA.state.mock, {
            tagNumber: payload.tagNumber,
            assetName: payload.assetName,
            customerId: payload.customerId,
            taggingCount: payload.tagging.length,
            auditCount: payload.audit.length
          });
          if (!mock) {
            reject({ kind: 'server' });
            return;
          }

          abortSim = simulateUpload(hooks.onUploadProgress, function () {
            if (aborted) return;
            if (hooks.onUploadDone) hooks.onUploadDone();
          });

          timer = window.setTimeout(function () {
            if (aborted) return;
            if (mock.kind === 'network') {
              reject({ kind: 'network' });
              return;
            }
            resolve({ status: mock.status, body: mock.body });
          }, mock.latency || 6000);

          return;
        }

        var fd = new FormData();
        payload.tagging.forEach(function (file) {
          fd.append(AA.config.SLOTS.tagging.field, file);
        });
        payload.audit.forEach(function (file) {
          fd.append(AA.config.SLOTS.audit.field, file);
        });
        if (payload.tagNumber) fd.append('TagNumber', String(payload.tagNumber));
        if (payload.assetName) fd.append('AssetName', String(payload.assetName));
        if (payload.assetDescription) fd.append('AssetDescription', String(payload.assetDescription));
        if (payload.customerId) fd.append('CustomerId', String(payload.customerId));

        xhr = new XMLHttpRequest();
        xhr.open('POST', AA.stripTrailingSlash(AA.state.apiBase) + AA.config.ENDPOINTS.analyze);
        xhr.timeout = AA.config.REQUEST_TIMEOUT_MS;
        xhr.responseType = 'text';

        xhr.upload.onprogress = function (ev) {
          if (!ev.lengthComputable) return;
          var pct = Math.round((ev.loaded / ev.total) * 100);
          if (hooks.onUploadProgress) hooks.onUploadProgress(pct);
        };
        xhr.upload.onload = function () {
          if (hooks.onUploadDone) hooks.onUploadDone();
        };

        xhr.onload = function () {
          resolve({ status: xhr.status, body: parseBody(xhr.responseText) });
        };
        xhr.onerror = function () { reject({ kind: 'network' }); };
        xhr.ontimeout = function () { reject({ kind: 'timeout' }); };
        xhr.onabort = function () { reject({ kind: 'aborted' }); };

        xhr.send(fd);
      });

      promise.abort = function () {
        if (aborted) return;
        aborted = true;
        if (abortSim) abortSim();
        if (timer) {
          window.clearTimeout(timer);
          timer = null;
        }
        if (xhr) {
          xhr.abort();
        } else if (settle) {
          settle.reject({ kind: 'aborted' });
        }
      };

      return promise;
    },

    /** @returns {Promise<{ok:boolean, info?:object}>} */
    health: function () {
      if (AA.state.mock) {
        return Promise.resolve({ ok: true, info: { status: 'healthy', mock: true } });
      }
      return new Promise(function (resolve) {
        var xhr = new XMLHttpRequest();
        xhr.open('GET', AA.stripTrailingSlash(AA.state.apiBase) + AA.config.ENDPOINTS.health);
        xhr.timeout = AA.config.HEALTH_TIMEOUT_MS;
        xhr.responseType = 'text';
        xhr.onload = function () {
          var body = parseBody(xhr.responseText);
          resolve({ ok: xhr.status === 200 && !!body && body.status === 'healthy', info: body });
        };
        xhr.onerror = function () { resolve({ ok: false }); };
        xhr.ontimeout = function () { resolve({ ok: false }); };
        xhr.send();
      });
    }
  };
})(window.AA = window.AA || {});
