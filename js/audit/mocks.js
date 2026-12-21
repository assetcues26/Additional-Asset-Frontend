/* Demo mode: sample answers in the same shape as the audit service, with its own sentences. */
(function (AA) {
  'use strict';

  var INCOMPLETE = 'The audit could not be completed. ' +
    'This is a processing issue, not a problem with the uploaded photos.';

  var TAG_PLACE = 'On the front of the left door, in the top-left corner';

  var SAMPLE = {
    CustomerId: null,
    checks: {
      tagnumber: {
        status: 'PASS',
        tagging: '1000856200',
        audit: '1000856200',
        tagging_source: 'decoded',
        audit_source: 'decoded',
        reason: 'The tag number is the same in the tagging photos and the audit photos.'
      },
      tagposition: {
        status: 'PASS',
        tagging: TAG_PLACE,
        audit: TAG_PLACE,
        reason: 'The tag is in the same place at tagging and at audit, on the front of the left door, ' +
          'in the top-left corner.'
      },
      tagtamper: {
        status: 'PASS',
        tagging: 'Intact',
        audit: 'Intact',
        reason: 'The tag label is the same as at tagging and shows no signs of tampering.'
      },
      assetmatch: {
        status: 'PASS',
        tagging: 'Grey steel 2-door cupboard',
        audit: 'Grey steel 2-door cupboard',
        reason: 'The same asset is shown at tagging and at audit.'
      },
      brandmodel: {
        status: 'PASS',
        tagging: 'GODREJ',
        audit: 'GODREJ',
        reason: 'The brand is the same at tagging and at audit.'
      },
      assetcondition: {
        status: 'PASS',
        tagging: { grade: 'Good', condition_score: 8, summary: 'Clean paint with light surface wear.' },
        audit: { grade: 'Good', condition_score: 8, summary: 'Clean paint with light surface wear.' },
        damage_items: [],
        reason: 'No new damage since tagging.'
      },
      recapture: null
    },
    upload_issues: [],
    finalverdict: 'PASS',
    finalverdict_reason: [],
    msg: null,
    error: null,
    request_id: 'audit-demo0001',
    timings_ms: { prep: 299, gemini: 5700, zxing_wait: 0, verdict: 1, total: 6000 },
    llm_usage: {
      llm_calls: 1,
      input_tokens: 5400,
      output_tokens: 820,
      calls: [{ label: 'audit', input_tokens: 5400, output_tokens: 820, ms: 5700 }]
    }
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  /** An optional field as typed, or '' when it is empty. */
  function text(value) {
    return value ? String(value).trim() : '';
  }

  /** The check with `registered` right after `status`, where the service puts it. */
  function withRegistered(check, value) {
    var out = { status: check.status, registered: value };
    Object.keys(check).forEach(function (key) {
      if (key !== 'status' && key !== 'registered') out[key] = check[key];
    });
    return out;
  }

  /** The asset name check goes after the condition check and before `recapture`, as in the service. */
  function setNameCheck(body, check) {
    var recapture = body.checks.recapture;
    delete body.checks.recapture;
    body.checks.assetname = check;
    body.checks.recapture = recapture;
  }

  /**
   * A sample result, with what the service adds for the optional fields that were filled in:
   * the Customer ID as sent, the registered tag number, and the asset name check (a pass,
   * unless the sample has set its own).
   */
  function result(body, inputs) {
    var tag = text(inputs.tagNumber);
    var name = text(inputs.assetName);
    var customer = text(inputs.customerId);
    if (customer) body.CustomerId = customer;
    if (tag) body.checks.tagnumber = withRegistered(body.checks.tagnumber, tag);
    if (name && !body.checks.assetname) {
      setNameCheck(body, {
        status: 'PASS',
        registered: name,
        tagging: body.checks.assetmatch.tagging,
        audit: body.checks.assetmatch.audit,
        reason: 'The asset in the photos matches the registered asset name (' + name + ').'
      });
    }
    return { status: 200, body: body, latency: 6000 };
  }

  AA.mocks = {
    SAMPLE: SAMPLE,

    /**
     * @param {string} kind the sample name from the link (?mock=...)
     * @param {{tagNumber?:string, assetName?:string, customerId?:string, taggingCount?:number,
     *   auditCount?:number}} inputs
     */
    resolve: function (kind, inputs) {
      inputs = inputs || {};
      var body;
      var sentence;
      var tag;
      var name;
      switch (kind) {
        case '1':
        case 'pass':
          return result(clone(SAMPLE), inputs);

        case 'different':
          body = clone(SAMPLE);
          sentence = 'The audit photos show a different asset from the tagging photos. The tagging photos ' +
            'show a grey steel 2-door cupboard, while the audit photos show a black office chair.';
          body.checks.tagnumber.status = 'FAIL';
          body.checks.tagnumber.audit = '1000856417';
          body.checks.tagnumber.reason = 'The tag number does not match: the tagging photos show 1000856200, ' +
            'but the audit photos show 1000856417.';
          body.checks.tagposition = {
            status: 'FAIL',
            tagging: TAG_PLACE,
            audit: 'On the back of the seat, near the upper edge',
            reason: sentence
          };
          body.checks.tagtamper.status = 'FAIL';
          body.checks.tagtamper.reason = sentence;
          body.checks.assetmatch = {
            status: 'FAIL',
            tagging: 'Grey steel 2-door cupboard',
            audit: 'Black office chair',
            reason: sentence
          };
          body.checks.brandmodel = {
            status: 'FAIL',
            tagging: 'GODREJ',
            audit: 'Not visible',
            reason: sentence
          };
          body.checks.assetcondition.status = 'FAIL';
          body.checks.assetcondition.audit = {
            grade: 'Good',
            condition_score: 8,
            summary: 'Fabric and frame in good order.'
          };
          body.checks.assetcondition.reason = sentence;
          body.finalverdict = 'FAIL';
          body.finalverdict_reason = ['assetmatch', 'tagnumber', 'tagposition', 'tagtamper', 'brandmodel', 'assetcondition'];
          body.msg = sentence + ' ' + body.checks.tagnumber.reason;
          return result(body, inputs);

        case 'tagoff':
          body = clone(SAMPLE);
          body.checks.tagnumber.status = 'REVIEW';
          body.checks.tagnumber.audit = '1000856208';
          body.checks.tagnumber.audit_source = 'vision';
          body.checks.tagnumber.reason = 'The tag numbers differ by one character: 1000856200 in the tagging ' +
            'photos and 1000856208 in the audit photos. Please check the tag.';
          body.finalverdict = 'REVIEW';
          body.finalverdict_reason = ['tagnumber'];
          body.msg = body.checks.tagnumber.reason;
          return result(body, inputs);

        case 'notag':
          body = clone(SAMPLE);
          body.checks.tagnumber.status = 'FAIL';
          body.checks.tagnumber.audit = 'Not readable';
          body.checks.tagnumber.audit_source = null;
          body.checks.tagnumber.reason = 'The tag in the audit photos could not be read. ' +
            'Upload a clear close-up of the tag.';
          body.checks.tagtamper.audit = 'Worn, print faded';
          body.finalverdict = 'FAIL';
          body.finalverdict_reason = ['tagnumber'];
          body.msg = body.checks.tagnumber.reason;
          return result(body, inputs);

        case 'tagunread':
          // The tag in the tagging photos is visible but cannot be read.
          body = clone(SAMPLE);
          tag = text(inputs.tagNumber);
          body.checks.tagnumber.tagging = 'Not readable';
          body.checks.tagnumber.tagging_source = null;
          if (tag) {
            // With a registered tag number, the audit tag is compared with it: a pass.
            body.checks.tagnumber.audit = tag;
            body.checks.tagnumber.reason = 'The tag number in the audit photos matches the registered tag ' +
              'number. The tag in the tagging photos could not be read.';
          } else {
            body.checks.tagnumber.status = 'REVIEW';
            body.checks.tagnumber.reason = 'The tag number in the tagging photos could not be read, ' +
              'so it could not be compared with the tag at audit.';
            body.finalverdict = 'REVIEW';
            body.finalverdict_reason = ['tagnumber'];
            body.msg = body.checks.tagnumber.reason;
          }
          return result(body, inputs);

        case 'moved':
          body = clone(SAMPLE);
          body.checks.tagposition = {
            status: 'FAIL',
            tagging: TAG_PLACE,
            audit: 'On the left side panel, near the bottom edge',
            reason: 'The tag has moved since tagging. At tagging it was on the front of the left door, ' +
              'in the top-left corner, and at audit it is on the left side panel, near the bottom edge.'
          };
          body.finalverdict = 'FAIL';
          body.finalverdict_reason = ['tagposition'];
          body.msg = body.checks.tagposition.reason;
          return result(body, inputs);

        case 'damage':
          body = clone(SAMPLE);
          body.checks.assetcondition = {
            status: 'FAIL',
            tagging: { grade: 'Good', condition_score: 8, summary: 'Clean paint with light surface wear.' },
            audit: { grade: 'Fair', condition_score: 6, summary: 'Dent on the front door, paint otherwise sound.' },
            damage_items: [
              {
                location: 'front door, lower half',
                type: 'dent',
                severity: 'moderate',
                change: 'new',
                description: 'a dent about the size of a coin on the lower half of the front door'
              },
              {
                location: 'left side panel',
                type: 'scratch',
                severity: 'minor',
                change: 'unchanged',
                description: 'a thin scratch about 10 cm long on the left side panel'
              }
            ],
            reason: 'The asset has new damage since tagging: a dent about the size of a coin on the lower ' +
              'half of the front door.'
          };
          // One photo problem, so the "Photo problems" box can be seen in demo mode.
          body.upload_issues = [
            'Audit photo ' + Math.max(2, Number(inputs.auditCount) || 0) +
              ' is too dark or blurred, or does not show the asset or its tag.'
          ];
          body.finalverdict = 'FAIL';
          body.finalverdict_reason = ['assetcondition'];
          body.msg = body.checks.assetcondition.reason;
          return result(body, inputs);

        case 'assetname':
          // The photos do not fit the registered asset name: the name typed under "Advanced",
          // or a sample name when none was typed.
          body = clone(SAMPLE);
          name = text(inputs.assetName) || 'Office chair';
          setNameCheck(body, {
            status: 'FAIL',
            registered: name,
            tagging: body.checks.assetmatch.tagging,
            audit: body.checks.assetmatch.audit,
            reason: 'The asset in the tagging photos and in the audit photos does not match the registered ' +
              'asset name (' + name + '). The photos show a grey steel 2-door cupboard.'
          });
          body.finalverdict = 'FAIL';
          body.finalverdict_reason = ['assetname'];
          body.msg = body.checks.assetname.reason;
          return result(body, inputs);

        case 'incomplete':
          // The audit call failed: no check ran.
          body = clone(SAMPLE);
          name = text(inputs.assetName);
          body.checks.tagnumber = {
            status: null,
            tagging: null,
            audit: null,
            tagging_source: null,
            audit_source: null,
            reason: INCOMPLETE
          };
          ['tagposition', 'tagtamper', 'assetmatch', 'brandmodel'].forEach(function (key) {
            body.checks[key] = { status: null, tagging: null, audit: null, reason: INCOMPLETE };
          });
          body.checks.assetcondition = {
            status: null,
            tagging: null,
            audit: null,
            damage_items: [],
            reason: INCOMPLETE
          };
          if (name) {
            setNameCheck(body, { status: null, registered: name, tagging: null, audit: null, reason: INCOMPLETE });
          }
          body.finalverdict = 'FAIL';
          body.finalverdict_reason = ['checks_incomplete'];
          body.msg = INCOMPLETE;
          body.error = 'AUDIT_CALL_FAILED: API_FAILURE';
          return result(body, inputs);

        case 'error400':
          return {
            status: 400,
            body: {
              error: 'BAD_REQUEST',
              msg: 'None of the audit images could be opened. Upload 1 to 3 readable photos taken at audit time.'
            },
            latency: 1200
          };

        case 'error413':
          return {
            status: 413,
            body: {
              error: 'PAYLOAD_TOO_LARGE',
              msg: 'The request is larger than 25 MB. Upload fewer or smaller photos.'
            },
            latency: 800
          };

        case 'error504':
          return {
            status: 504,
            body: {
              error: 'AUDIT_TIMEOUT',
              msg: 'The audit could not be completed in time. ' +
                'This is a processing issue, not a problem with the uploaded photos.'
            },
            latency: 2500
          };

        case 'network':
          return { kind: 'network', latency: 600 };

        default:
          return null;
      }
    }
  };
})(window.AA = window.AA || {});
