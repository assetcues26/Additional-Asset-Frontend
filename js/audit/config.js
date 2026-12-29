/* Audit AI page: its own settings.
   Loaded after js/config.js. Two things are taken from that file, so each is written in one
   place only: the Audit AI entry of the module list (name, service address, saved-address key)
   and the access lock (so one password, and one unlock, covers every page). */
(function (AA) {
  'use strict';

  var shared = AA.config;
  var mod = shared.MODULES.audit;

  AA.config = {
    APP_NAME: mod.name,
    SUBMIT_LABEL: 'Run audit',
    ASSETS: {
      logo: 'assetcues-logo.png'
    },
    DEFAULT_API_BASE: mod.defaultApiBase,
    ENDPOINTS: {
      analyze: '/api/audit-ai',
      health: '/api/health'
    },
    /* The service stops an audit after 120 s. The page waits a little longer, so the
       service's own "took too long" answer arrives first. */
    REQUEST_TIMEOUT_MS: 150000,
    HEALTH_TIMEOUT_MS: 4000,
    /* The same limits as the service: 10 MB a photo, 25 MB for all photos, and the most photos
       an area takes (`max` in SLOTS below: 2 tagging, 3 audit). */
    MAX_IMAGE_BYTES: 10 * 1024 * 1024,
    MAX_TOTAL_BYTES: 25 * 1024 * 1024,
    /* Making big photos smaller before the upload (js/audit/compress.js). ON is the default of the
       "Compress photos" switch in the settings. At 2560 pixels every tag barcode of the test photos
       could still be scanned; at 2048 two could not, so SMALLER_EDGES is only the last way out. */
    COMPRESS: {
      ON: true,
      MAX_EDGE: 2560,
      MAX_TOTAL_BYTES: 1.5 * 1024 * 1024,
      QUALITIES: [0.85, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5, 0.45, 0.4, 0.35, 0.3],
      SMALLER_EDGES: [2048, 1600, 1280]
    },
    ACCEPT_MIME: ['image/jpeg', 'image/png', 'image/webp'],
    ACCEPT_EXT: ['.jpg', '.jpeg', '.png', '.webp'],
    MAX_ID_DIGITS: 12,
    /* The two photo areas. `field` is the form-data key the service reads, `max` the most
       photos the service takes in that area. */
    SLOTS: {
      tagging: {
        field: 'TaggingImages',
        title: 'Tagging photos',
        word: 'tagging',
        max: 2,
        addLabel: 'Add tagging photos',
        addHint: 'Photos taken when the asset was tagged'
      },
      audit: {
        field: 'AuditImages',
        title: 'Audit photos',
        word: 'audit',
        max: 3,
        addLabel: 'Add audit photos',
        addHint: 'Photos taken now, at audit'
      }
    },
    /* The service sends no progress, so the waiting screen shows these lines in turn. */
    ROTATOR: [
      'Checking what each photo shows…',
      'Comparing the tags…',
      'Comparing the asset…',
      'Checking the condition…'
    ],
    ROTATOR_MS: 4000,
    PAIR_SWAP_MS: 3500,
    LONG_WAIT_MS: 60000,
    LONG_WAIT: 'This is taking longer than usual. Still working.',
    /* The checks, in the order they are shown. `assetname` and `recapture` are shown only when
       the service sends them. */
    CHECKS: [
      { key: 'tagnumber',      title: 'Tag number' },
      { key: 'tagposition',    title: 'Tag position' },
      { key: 'tagtamper',      title: 'Tag tampering' },
      { key: 'assetmatch',     title: 'Same asset' },
      { key: 'brandmodel',     title: 'Brand' },
      { key: 'assetcondition', title: 'Condition' },
      { key: 'assetname',      title: 'Asset name', optional: true },
      { key: 'recapture',      title: 'Screen photo check', optional: true }
    ],
    STATUS: {
      pass:   { label: 'Pass',        chip: 'chip--ok' },
      fail:   { label: 'Fail',        chip: 'chip--bad' },
      review: { label: 'Review',      chip: 'chip--warn' },
      none:   { label: 'Not checked', chip: 'chip--neutral' }
    },
    VERDICTS: {
      pass:       { title: 'Audit passed',                 icon: 'check', fallback: 'No problems found.' },
      review:     { title: 'Needs review',                 icon: 'info',  fallback: '' },
      fail:       { title: 'Audit failed',                 icon: 'x',     fallback: '' },
      incomplete: { title: 'Audit could not be completed', icon: 'alert',
                    fallback: 'This is a processing issue, not a problem with the uploaded photos.' }
    },
    /* Where a tag number came from, in plain words. */
    SOURCE_WORDS: {
      decoded: 'scanned',
      vision: 'read from the photo'
    },
    GRADES: {
      excellent: { color: 'var(--g-excellent)', bg: 'var(--g-excellent-bg)' },
      good:      { color: 'var(--g-good)',      bg: 'var(--g-good-bg)' },
      fair:      { color: 'var(--g-fair)',      bg: 'var(--g-fair-bg)' },
      poor:      { color: 'var(--g-poor)',      bg: 'var(--g-poor-bg)' },
      bad:       { color: 'var(--g-bad)',       bg: 'var(--g-bad-bg)' },
      unknown:   { color: 'var(--g-unknown)',   bg: 'var(--g-unknown-bg)' }
    },
    STORAGE: {
      /* This module's own saved service address. */
      apiBase: mod.storageKey,
      /* The "Compress photos" switch: '1' or '0' once it was used, else COMPRESS.ON counts. */
      compress: 'audit.compress',
      /* The same key as the hub and the other modules: unlocking any page unlocks them all. */
      unlocked: shared.STORAGE.unlocked,
      /* The hub's Demo switch (DEMO_KEY in js/hub.js): one switch for the hub and this page. */
      demoMode: 'aa.demoMode'
    },
    /* The access lock of js/config.js. To change the password, change it there. */
    LOCK_ENABLED: shared.LOCK_ENABLED,
    LOCK_SALT: shared.LOCK_SALT,
    LOCK_HASH: shared.LOCK_HASH
  };

  AA.state = {
    view: 'idle',
    /* Each photo: { id, file, url }, plus what js/audit/compress.js adds. The order is the upload
       order: photo 1 is the first item. */
    photos: { tagging: [], audit: [] },
    /* Are big photos made smaller before the upload? Set from the saved switch at the start. */
    compress: AA.config.COMPRESS.ON,
    /* The optional fields under "Advanced". Each is sent only when it is filled in. */
    inputs: { tagNumber: '', assetName: '', assetDescription: '', customerId: '' },
    request: { startedAt: 0, uploadPct: 0 },
    result: null,
    rawResult: null,
    error: null,
    apiBase: AA.config.DEFAULT_API_BASE,
    health: 'checking',
    /* Demo mode: the name of the sample in use ('1' = all pass), or null for the real service. */
    mock: null,
    /* The sample named in the link (?mock=...), kept so the Demo switch can turn it back on. */
    mockParam: null
  };
})(window.AA = window.AA || {});
