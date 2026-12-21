(function (AA) {
  'use strict';

  var VERDICT_OF = { PASS: 'pass', REVIEW: 'review', FAIL: 'fail' };

  /** A plain value as text; null for nothing, or for anything that is not text or a number. */
  function plain(v) {
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
    if (typeof v !== 'string') return null;
    var s = v.trim();
    return s || null;
  }

  function statusOf(v) {
    return VERDICT_OF[String(v == null ? '' : v).trim().toUpperCase()] || 'none';
  }

  function words(v) {
    var s = plain(v);
    return s ? s.replace(/_/g, ' ') : '';
  }

  function sourceWord(v) {
    var s = plain(v);
    return s ? (AA.config.SOURCE_WORDS[s.toLowerCase()] || '') : '';
  }

  function conditionSide(v) {
    if (!v || typeof v !== 'object') return null;
    var grade = plain(v.grade);
    var score = v.condition_score == null || v.condition_score === '' ? null : Number(v.condition_score);
    if (!Number.isFinite(score)) score = null;
    var summary = plain(v.summary);
    if (!grade && score == null && !summary) return null;
    var tone = grade ? grade.toLowerCase() : 'unknown';
    return {
      grade: grade,
      tone: AA.config.GRADES[tone] ? tone : 'unknown',
      score: score,
      summary: summary
    };
  }

  function damageItems(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (it) { return it && typeof it === 'object'; }).map(function (it) {
      return {
        // The service's own phrase for the damage ("a dent about the size of a coin on ...").
        // An answer without it is shown by its place and type.
        description: (plain(it.description) || '').replace(/\.+$/, ''),
        location: plain(it.location) || '',
        type: words(it.type),
        severity: (plain(it.severity) || '').toLowerCase(),
        change: words(it.change)
      };
    });
  }

  /**
   * The pass banner line, built from the checks that passed, for example
   * "Same asset, same tag number (10001882), tag in the same place, no tampering, no new damage."
   * The brand is left out on purpose. So is the asset name: that check also passes when the
   * name could not be compared with the photos.
   */
  function passSummary(checks) {
    var by = {};
    checks.forEach(function (c) { by[c.key] = c; });
    function passed(key) { return !!by[key] && by[key].status === 'pass'; }

    var parts = [];
    if (passed('assetmatch')) parts.push('same asset');
    if (passed('tagnumber')) {
      var number = by.tagnumber.audit.text;
      // A number that was scanned or read has a source note. Without one, the tagging value is
      // empty or words such as "Not readable": the audit tag was matched with the registered number.
      var phrase = by.tagnumber.tagging.note ? 'same tag number' : 'tag number matches the registered number';
      parts.push(phrase + (number ? ' (' + number + ')' : ''));
    }
    if (passed('tagposition')) parts.push('tag in the same place');
    if (passed('tagtamper')) parts.push('no tampering');
    if (passed('assetcondition')) {
      var newWear = by.assetcondition.damage.some(function (d) {
        return d.change === 'new' || d.change === 'worsened';
      });
      parts.push(newWear ? 'only minor new wear' : 'no new damage');
    }
    if (!parts.length) return '';
    var line = parts.join(', ') + '.';
    return line.charAt(0).toUpperCase() + line.slice(1);
  }

  /**
   * True when the answer is an audit result: it has the checks and a final verdict.
   * Anything else (a wrong service behind the API address, a broken body) is shown as an error.
   */
  AA.isValidResult = function (raw) {
    return !!raw && typeof raw === 'object' &&
      !!raw.checks && typeof raw.checks === 'object' &&
      statusOf(raw.finalverdict) !== 'none';
  };

  /**
   * The service's answer, as the result screen needs it.
   * @param {object} raw
   */
  AA.normalize = function (raw) {
    raw = raw || {};
    var rawChecks = raw.checks && typeof raw.checks === 'object' ? raw.checks : {};
    var reasons = Array.isArray(raw.finalverdict_reason) ? raw.finalverdict_reason : [];

    // A check that could not run is not a verdict, whatever finalverdict says.
    var verdict = reasons.indexOf('checks_incomplete') !== -1 ? 'incomplete' : statusOf(raw.finalverdict);
    var meta = AA.config.VERDICTS[verdict] || AA.config.VERDICTS.fail;

    var checks = [];
    AA.config.CHECKS.forEach(function (def) {
      var c = rawChecks[def.key];
      if (!c || typeof c !== 'object') {
        if (def.optional) return;
        c = {};
      }
      var item = {
        key: def.key,
        title: def.title,
        status: statusOf(c.status),
        reason: plain(c.reason) || ''
      };
      if (def.key === 'assetcondition') {
        item.kind = 'condition';
        item.tagging = conditionSide(c.tagging);
        item.audit = conditionSide(c.audit);
        item.damage = damageItems(c.damage_items);
      } else {
        item.kind = 'value';
        item.tagging = { text: plain(c.tagging), note: sourceWord(c.tagging_source) };
        item.audit = { text: plain(c.audit), note: sourceWord(c.audit_source) };
        // The registered tag number or asset name, when one was sent with the audit.
        item.registered = (def.key === 'tagnumber' || def.key === 'assetname') ? plain(c.registered) : null;
      }
      checks.push(item);
    });

    var issues = Array.isArray(raw.upload_issues)
      ? raw.upload_issues.map(plain).filter(Boolean)
      : [];

    // A pass shows a summary line built from the checks. The lines below are used only when
    // no line can be built. With photo problems, "No problems found." would contradict the
    // problems box.
    var fallback = verdict === 'pass' && issues.length ? 'No problems found in the checks.' : meta.fallback;
    if (verdict === 'pass') fallback = passSummary(checks) || fallback;

    return {
      verdict: verdict,
      title: meta.title,
      icon: meta.icon,
      message: plain(raw.msg) || fallback,
      // The Customer ID as the service received it; null when none was sent.
      customerId: plain(raw.CustomerId),
      checks: checks,
      issues: issues,
      // Copy JSON: only what the screen shows.
      copyPayload: {
        CustomerId: raw.CustomerId != null ? raw.CustomerId : null,
        checks: rawChecks,
        upload_issues: Array.isArray(raw.upload_issues) ? raw.upload_issues : [],
        finalverdict: raw.finalverdict != null ? raw.finalverdict : null,
        msg: raw.msg != null ? raw.msg : null
      }
    };
  };
})(window.AA = window.AA || {});
