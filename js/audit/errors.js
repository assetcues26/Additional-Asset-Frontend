(function (AA) {
  'use strict';

  /** The service's own sentence when it sent one, otherwise ours. */
  function sentence(body, fallback) {
    var msg = body && typeof body.msg === 'string' ? body.msg.trim() : '';
    return msg || fallback;
  }

  function mapped(kind, title, message, hint, showSettings) {
    return {
      kind: kind,
      title: title,
      message: message,
      hint: hint || '',
      canRetry: true,
      showSettings: !!showSettings
    };
  }

  AA.errors = {
    /**
     * An answer that is not a result: HTTP 400, 413, 500, 504 or anything else unexpected.
     * The service sends {"error": "...", "msg": "a plain sentence"}; the sentence is shown as it is.
     * @param {number} status
     * @param {object|null} body
     */
    fromResponse: function (status, body) {
      if (status === 400) {
        return mapped('request', 'Check your photos',
          sentence(body, 'Please check the photos and try again.'));
      }
      if (status === 413) {
        return mapped('too_large', 'Photos too large',
          sentence(body, 'The photos together are too large. Upload fewer or smaller photos.'));
      }
      if (status === 504) {
        return mapped('timeout', 'That took too long',
          sentence(body, 'The audit did not finish in time.'));
      }
      return mapped('server', 'Something went wrong',
        sentence(body, 'An unexpected error occurred. Please try again.'));
    },

    /** @param {'network'|'timeout'|'aborted'} kind */
    fromFailure: function (kind) {
      if (kind === 'network') {
        return mapped('network', "Can't reach the service",
          "We couldn't connect to the audit service.",
          'Check the API address in settings and that the service is running.',
          true);
      }
      if (kind === 'timeout') {
        return mapped('timeout', 'That took too long', 'The audit did not finish in time.');
      }
      if (kind === 'aborted') {
        return {
          kind: 'aborted',
          title: 'Cancelled',
          message: 'Audit cancelled.',
          hint: '',
          canRetry: false,
          showSettings: false
        };
      }
      return mapped('server', 'Something went wrong', 'An unexpected error occurred. Please try again.');
    }
  };
})(window.AA = window.AA || {});
