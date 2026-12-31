# AssetCues AI Modules — Frontend

Plain **HTML + CSS + vanilla JS** UI for three backends. No bundler, no npm, no frameworks.

| Page | Role | Backend API |
|------|------|-------------|
| `index.html` | Hub: lock → choose a module | — |
| `additional-asset.html` | Additional Asset | `POST /api/additional_asset` |
| `validation.html` | Validation & Catalogue | `POST /api/validation_catalogue` |
| `audit.html` | Audit AI | `POST /api/audit-ai` |

Works by double-clicking `index.html` (`file://`) or from any static host (Vercel, Netlify, `python -m http.server`). Scripts are classic `<script defer>` on `window.AA` so `file://` works in Chrome.

The Additional Asset and Validation pages share the same CSS and core JS (upload, form, processing, result, shell, lock, views). Validation adds small `js/vc-*.js` overlays; the Additional Asset analysis flow is unchanged.

Audit AI is kept apart: its page has its own scripts (`js/audit/`) and its own stylesheet (`css/audit.css`). It shares only the base styles, the access lock, toasts and small helpers (`util.js`, `fx.js`, `toast.js`, `lock.js`), plus its entry in the module list in `js/config.js`.

---

## Quick start

```bash
# from this folder
python -m http.server 5510
# open http://127.0.0.1:5510/
```

1. Unlock with the access password (default: `AssetCues#AA`).
2. On the hub, pick a module — or turn **Demo mode** on to try them all without any backend.
3. For live calls, start the matching API (see [Backends](#backends) below) and set the API base in ⚙ settings if needed.

---

## Hub

After unlocking, `index.html` shows one card per module with a live health pill (uses each module’s saved API base).

- **Demo mode** (`sessionStorage` key `aa.demoMode`) opens every module with `?mock=1` — no API calls.
- With three cards, the hub shows them in one row on a wide window (1180 px or more), otherwise two per row.
- Each module header has **All modules** back to the hub (confirms if analysis is in progress).
- Unlock is shared across pages for the tab session (`sessionStorage` `aa.unlocked`).

---

## Additional Asset (`additional-asset.html`)

| View | Purpose |
|------|---------|
| **Idle** | Asset + tag photos, Customer ID (optional Asset Class / Category) |
| **Processing** | Stage timeline while `POST /api/additional_asset` runs (~10–30 s) |
| **Result** | Name, description, master-data chain, condition, tag source, serial number & employee (`SuggestedSerialNo`, `SuggestedUserName`, `msg` as a yellow warning; "not found" text when empty), cost estimate (`CostRecommendation.CostRange`, `ValuationConfidence`, `CostReasoning`; hidden when all null) |
| **Error** | Mapped HTTP / network / timeout failures with retry |

The backend auto-detects which photo is the asset vs the tag if the user swaps them. Partial master-data matches (HTTP 200 with nulls) are result states, not errors.

**Default API base:** `https://additional-asset-backend-fastapi.onrender.com`  
Override via ⚙ settings, `?api=https://host`, or `localStorage` key `aa.apiBase`.

| Call | Path |
|------|------|
| Analyse | `POST {API_BASE}/api/additional_asset` |
| Health | `GET {API_BASE}/api/health` |

Multipart fields: `assetimage`, `barcodeimage`, `customerid` (required); `categoryid`, `assetclassid` omitted when empty. Images are sent unmodified (server resizes). UI accepts JPEG / PNG / WebP, ≤ **10 MB**. Timeout: **120 s**.

---

## Validation & Catalogue (`validation.html`)

Same shell as Additional Asset, plus a “registered record” step and a validation card.

| | Fields |
|--|--|
| **Required** | Asset photo, Tag photo, Customer ID |
| **Optional** | Asset class ID, Category ID, Asset name, Description, Tag number, Acquisition cost, Currency, Acquisition date |

Multipart: `assetimage`, `barcodeimage`, `customerid`, plus `assetclassid`, `categoryid`, `assetname`, `description`, `tagnumber`, `cost`, `currency`, `acquisitiondate` (ISO `YYYY-MM-DD`) only when filled (trimmed; limits 500 / 2000 / 128 chars). Timeout: **180 s**.

**Default API base:** `https://validation-catalogue-recommend.onrender.com`  
Override via ⚙ on the Validation page (`vc.apiBase`) or `validation.html?api=https://host`.

**Result cards**

| Card | Response fields |
|------|-----------------|
| Detected by AI | `DetectedAsset`, `Description`, `CustomerId` |
| Validation against your record | Name/desc match Y/N/%/reasoning, tag match Y/N/%, compared with `UserAssetName` / `UserDescription` / `UserTagNumber`; tag location from `TagNumber.barcodeposition.position` when present; IDs `CustomerId`, `CategoryId`, `AssetClassId` |
| Cost check | `CostCheck` (Pass / Fail / Estimate only), `Cost`, market L–U, `CostRange` (accepted L/1.5–U×1.5), `AcquisitionDate` + `AcquisitionDateValid` + model years, `ManualReview` + reasons. Hidden when the backend returns no cost data |
| Classification | `AssetClassName`, `CategoryName`, `SubCategory*`, `MakeModel*` |
| Condition / Tag | `AssetCondition`, `TagNumber` (same UI as Additional Asset) |
| Serial number & employee | `SuggestedSerialNo` ("Serial number detected"), `SuggestedUserName` ("Employee name detected", shown as sent), `msg` as a yellow warning box (same card as Additional Asset). Empty values, including `"N/A"` (name check failed), show "No serial number found" / "No employee name found" |

Not shown: `MatchingRan`, `ImageAnalysis`, `PineconeMode`, timings, LLM usage. **Copy JSON** copies only the displayed fields. Checks the backend skipped (no name/desc, or no tag) show **Not checked** with a shortcut back to that field.

---

## Audit AI (`audit.html`)

Compares the photos taken when an asset was tagged with the photos taken now, at audit, and shows the audit verdict. The page was copied from the standalone Audit AI frontend (`../audit-ai-frontend/`, which stays as it is); here it only gains the **All modules** button and takes its service address and the access lock from `js/config.js`.

| | Fields |
|--|--|
| **Required** | 1 or 2 tagging photos, 1 to 3 audit photos |
| **Optional** (under **Advanced**) | Tag number, Asset name, Asset description, Customer ID |

Multipart: `TaggingImages`, `AuditImages` (one part per photo), plus `TagNumber`, `AssetName`, `AssetDescription`, `CustomerId` only when filled. UI accepts JPEG / PNG / WebP, ≤ **10 MB** a photo and ≤ **25 MB** for all photos. Timeout: **150 s** (the service stops an audit after 120 s).

**Compress photos** (`js/audit/compress.js`, on by default): big photos are made smaller in the browser before the upload. A photo whose longer side is over **2560 px** is shrunk to 2560 px; when all photos together are still over **1.5 MB**, the biggest ones are compressed until they fit. Other photos are sent as they are. The ⚙ settings have a switch that turns this off, and then the original photos are sent. The default and the limits are in `COMPRESS` in `js/audit/config.js`.

**Default API base:** `https://audit-ai-zn3b.onrender.com` (set in `MODULES.audit` in `js/config.js`)  
Override via ⚙ on the Audit page (`audit.apiBase`) or `audit.html?api=https://host`.

| Call | Path |
|------|------|
| Audit | `POST {API_BASE}/api/audit-ai` |
| Health | `GET {API_BASE}/api/health` |

**Result:** the verdict (Pass / Fail / Review) with its message, then one row per check — tag number, tag position, tag tampering, same asset, brand, condition, and asset name when one was typed — each with what was seen at tagging and at audit. **Copy JSON** copies the service's answer.

---

## Mock mode (no backend)

Mock data lives in:

| File | Module |
|------|--------|
| `js/mocks.js` | Additional Asset |
| `js/vc-mocks.js` | Validation & Catalogue |
| `js/audit/mocks.js` | Audit AI |

`js/api.js` (`js/audit/api.js` on the Audit page) serves those samples when the URL has `?mock=…` (fake upload progress + latency). You still need photos on the form, and a Customer ID on the Additional Asset and Validation pages.

**Hub:** turn on **Demo mode**, then open any card (`?mock=1`).

**Additional Asset** (`additional-asset.html?mock=…`, ~9 s):

| Param | Behaviour |
|-------|-----------|
| `1` / `full` | Full success sample |
| `partial` | No make/model |
| `none` | No master-data match |
| `bad` | Poor condition + damage |
| `vision` / `mismatch` / `notag` | Tag variants |
| `nocost` | `CostRecommendation` all null (cost card hidden) |
| `handwritten` / `extractfail` / `noextract` | Serial number & employee card: handwritten serial + two names + warning / "could not be read" warning / nothing found |
| `error502` / `error400img` / `network` / `timeout` | Error paths |
| `selftest=1` | Console assertions for `AA.normalize` |

**Validation & Catalogue** (`validation.html?mock=…`, ~10 s):

| Param | Behaviour |
|-------|-----------|
| `1` | Reacts to what you type: Apple/MacBook or generic “laptop” → name match; another brand (HP, Dell…) → mismatch; tag `1000013696` → tag match; blank → Not checked |
| `match` | Both checks pass |
| `mismatch` | Postman-style sample (HP Victus vs Apple MacBook) |
| `skipped` | Both checks Not checked, no cost result |
| `costfail` | Outside market ×1.5 → `CostCheck` PASS + Manual review |
| `nocost` | Cost stage disabled (cost card hidden) |
| `partial` / `none` / `bad` / `vision` / `notag` | Catalogue / condition variants |
| `handwritten` / `extractfail` / `noextract` | Serial number & employee card variants (on top of `match`). With `1`, a failed name check returns the serial as `"N/A"`, shown as not found |

Cost in mocks: with a cost entered → always `CostCheck` PASS; Manual review if outside market L/1.5 .. U×1.5 (default mock market ₹95,000–₹1,35,000). Acquisition year before model release / after end → same soft Manual review and an **Acquisition year** tile on the cost card.
| `error400` / `error400img` / `error502` / `network` / `timeout` | Error paths |
| `selftest=1` | Console assertions for the Validation view model |

**Audit AI** (`audit.html?mock=…`, ~6 s):

| Param | Behaviour |
|-------|-----------|
| `1` / `pass` | Audit passed |
| `different` | A different asset in the audit photos (Fail) |
| `tagoff` | Tag number one character off (Review) |
| `notag` | Tag not readable in the audit photos (Fail) |
| `tagunread` | Tag in the tagging photos could not be read (Review) |
| `moved` | Tag moved to another place (Fail) |
| `damage` | New damage since tagging (Fail) |
| `assetname` | Photos do not fit the asset name typed under Advanced (Fail) |
| `incomplete` | The audit call failed, no check ran |
| `error400` / `error413` / `error504` / `network` | Error paths |

Example: `http://127.0.0.1:5510/validation.html?mock=mismatch`

---

## Access lock (soft)

Full-screen gate before the hub / modules. Compares `SHA-256(password + salt)` to a hash in `js/config.js`. Stops casual use only — the hash is public in JS and can be bypassed.

| | |
|--|--|
| **Default password** | `AssetCues#AA` |
| **Re-lock** | Header lock icon |
| **Disable** | `LOCK_ENABLED: false` in `js/config.js` |

Change password: keep or edit `LOCK_SALT`, then set `LOCK_HASH` to hex of `(password + LOCK_SALT)`:

```bash
node -e "const c=require('crypto'); const salt='aa.frontend.lock.v1'; const pw='YOUR_NEW_PASSWORD'; console.log(c.createHash('sha256').update(pw+salt,'utf8').digest('hex'));"
```

Do not put the plaintext password in `config.js`. Change the default before a public deploy if you want stronger gatekeeping.

The lock screen is the sign-in screen in `signin/` (`signin.css`, `signin.js`; see `signin/README.md`), the same on every page (hub and the three modules): a card with a blue panel and a password box. On opening the panel sweeps in and its balls drift and follow the mouse; on the right password the blue panel sweeps across the card and the screen fades onto the page. `signin/` only draws the screen; `js/lock.js` gives it the password check and remembers the unlock. Open `signin/demo.html` to try the screen on its own.

The password box has an eye button: it shows or hides what was typed. The box goes back to hidden each time the lock screen opens or closes.

### Opener film (after every unlock)

After the right password, the blue sweep and the tick play as before, then a 10-second AssetCues film covers the page, and then the page shows. The film is in `opener/` (`opener.css`, `opener.js` and the three video files); `js/lock.js` plays it.

- **When it plays:** every time the password is typed and accepted, on any of the four pages. That is the first unlock in a browser tab, and again after each press of the header lock icon.
- **When it does not play:** moving between the hub and the modules, or reloading a page. No password is asked there.
- **Two small icon buttons** sit in the bottom right corner, without text: a loudspeaker and a skip arrow. Resting the mouse on one shows its name.
- **Sound:** it starts with sound. The loudspeaker button turns the sound off and on: it shows waves while the sound is on and a cross while it is off. A browser that refuses sound (Safari may) gets a silent start, with the cross showing.
- **Skip:** the skip arrow (or the `Esc` key) closes the film at once.
- **Tab key:** while the film is up, Tab moves only between the film's two buttons, never to the page behind it.
- **Which film:** there are three files of the same film.
  - Tall screens (phones held upright) get `assetcues-opener-mobile.mp4`.
  - Wide screens get `assetcues-opener-laptop.mp4` (full HD).
  - Sharp, large screens get `assetcues-opener-laptop-4k.mp4` (4K, twice the size of the full HD file). That is a screen on which the film is drawn on more than 1920 screen pixels across: a 4K or 1440p monitor, or a sharp laptop screen. A normal full HD laptop cannot show more detail than the full HD film, so it gets that one. A phone held sideways (a window under 1024 px wide) also gets full HD.
- **4K and the connection:** the 4K film is not used when data saving is on in the browser, or when the browser reports a connection slower than 8 Mbit/s. That report is the browser's own guess (Chrome and Edge give one; Safari and Firefox do not), and it can be low on a good connection, for example in a freshly started browser. A sharp screen then gets the full HD film. To stop using the guess, set `FAST_FROM_MBIT` at the top of `opener/opener.js` to `0`.
- **Size:** the film sits in the middle of the window at 80% of the size that would fill it, and no part of the film is cut off. The 80% is `--acx-zoom` at the top of `opener/opener.css` (`1` = as large as it takes to fill the window).
- **No box around the film:** the margin around the film has the film's own background (a soft gradient that turns white at the logo ending, in step with the film), and the film's edges fade softly into it. So the film does not show as a rectangle.
- **Loading:** the film loads while the lock screen is up. If it has not started 4 seconds after the unlock, or its file cannot be loaded, the page opens without it.
- **Loading the 4K film:** if it has not started 2.5 seconds after the unlock, or its file cannot be loaded, the full HD film plays in its place (and gets its own 4 seconds). Full HD then stays the film for wide screens until the page is reloaded.
- **Animations turned off** (`prefers-reduced-motion`): the film is not played.
- **"Unlocked"** is shown once the film is gone.

To change the film, replace the three files in `opener/` and keep their names, or change the names in `OPENER` at the top of the film part of `js/lock.js` (leave `laptop4kSrc` out to have no 4K film). A film with other colours or another length also needs its values set:

- in `opener/opener.css`: the three margin colours at the top (`--acx-margin-dark`, `--acx-margin-light`, `--acx-margin-end`), and the full HD film's own `--acx-margin-end` just below them (its white is a hair greyer than that of the other two files);
- in `opener/opener.js`: `WHITE_FROM_SEC` and `WHITE_BY_SEC` (the seconds between which the film's background turns white) and `RESTART_UNTIL_SEC`.

The rules for the 4K film are four values at the top of `opener/opener.js`: `SHARP_FROM_PX`, `LARGE_FROM_PX`, `FAST_FROM_MBIT` and `START_WAIT_4K_MS`.

To take the film out, remove the `opener/opener.js` script line from the four pages: the unlock then goes straight to the page.

---

## Backends

| Module | Local project | Typical local URL | Notes |
|--------|---------------|-------------------|--------|
| Additional Asset | `../Additional Asset FastAPI/` | `http://localhost:8000` (or your FastAPI port) | Default in config points at the Render deploy |
| Validation & Catalogue | `../Validation and Catalogue Recommend/` | `http://localhost:8001` | Default in config is the Render deploy |
| Audit AI | `../audit-ai-singlecall/` | `http://localhost:8001` | Default in config is the Render deploy (`https://audit-ai-zn3b.onrender.com`) |

Each backend must allow the frontend origin in CORS (`CORS_ALLOW_ORIGINS`). Without that you’ll see **Can't reach the service** from `file://` or another host. For local testing, `*` is fine; restrict origins in production.

Settings ⚙ on each module page save **that module’s** API base only (`aa.apiBase`, `vc.apiBase`, `audit.apiBase`).

The Render services sleep when idle. The first request after a pause can take up to a minute, so a hub pill may read **Service offline** at first and turn **Service online** when you come back to the tab.

---

## Deploy (static)

Any static host works. On **Vercel**: import this repo, Framework Preset **Other**, output/root = this folder (no build command). Set production API bases in `js/config.js` (`DEFAULT_API_BASE` / `MODULES.vc.defaultApiBase` / `MODULES.audit.defaultApiBase`) or tell users to use Settings after deploy.

---

## Layout

```
index.html                 # Hub: lock → module cards, demo mode
additional-asset.html      # Additional Asset module
validation.html            # Validation & Catalogue module
audit.html                 # Audit AI module
assetcues-logo.png         # Header + favicon
assetcues-animation.webm   # Ambient idle hero (muted autoplay loop)
IMPLEMENTATION_PLAN.md     # Original Additional Asset UX / design plan
.gitignore

css/
  tokens.css  base.css  layout.css  components.css
  views.css   motion.css  modules.css
  audit.css                # Audit AI page only

js/
  config.js                # Defaults, stages, module registry → window.AA
  hub.js                   # Hub only
  mocks.js                 # Additional Asset offline responses
  vc-config.js             # Validation config overrides
  vc-mocks.js              # Validation offline responses
  vc-normalize.js  vc-form.js  vc-result.js
  util.js  errors.js  normalize.js  api.js  fx.js  toast.js
  lock.js  shell.js  upload.js  form.js
  processing.js  result.js  views.js  main.js
  audit/                   # Audit AI page only
    config.js              # Audit settings; reads MODULES.audit and the lock from ../config.js
    mocks.js  errors.js  normalize.js  api.js
    shell.js  compress.js  upload.js  form.js
    processing.js  result.js  views.js  main.js

signin/                    # The sign-in (lock) screen: a self-contained piece, used by all four pages
  signin.css  signin.js    # The screen and its unlock animation; holds no password
  demo.html                # Try it on its own
  README.md                # How to use it in another project

opener/                    # The film played after every unlock, used by all four pages
  opener.css  opener.js    # The film's screen, its Skip and sound buttons
  assetcues-opener-laptop.mp4      # The film for wide screens, full HD (6.5 MB)
  assetcues-opener-laptop-4k.mp4   # The same in 4K, for sharp, large screens (13.5 MB)
  assetcues-opener-mobile.mp4      # The film for tall screens (7.9 MB)
```

| Asset | Role |
|-------|------|
| `assetcues-logo.png` | Header + favicon; brand blue ≈ `#374EA1` |
| `assetcues-animation.webm` | Idle showcase ambient hero. Processing uses a CSS scan over the user’s photo. Respects `prefers-reduced-motion`. |
| `opener/assetcues-opener-*.mp4` | The film after every unlock (10 seconds, with sound, on a light background), in three files: full HD, 4K and mobile. See "Opener film" under "Access lock". |

---

## Keyboard

- `⌘/Ctrl + Enter` — submit when the form is ready  
- `Esc` — closes settings / lightbox (does **not** cancel analysis)

---

## Browser support

Current Chrome, Edge, Safari 16+, Firefox. View Transitions API when available; classic cross-fade otherwise. Light theme only.

External network: **Google Fonts** (Plus Jakarta Sans + JetBrains Mono). UI remains usable with system fallbacks offline.

---

## Storage keys

| Key | Where | Purpose |
|-----|-------|---------|
| `aa.apiBase` | localStorage | Additional Asset API base |
| `vc.apiBase` | localStorage | Validation & Catalogue API base |
| `audit.apiBase` | localStorage | Audit AI API base |
| `audit.compress` | localStorage | Audit AI "Compress photos" switch (`1` on, `0` off; not set = the default) |
| `aa.customerId` | localStorage | Last Customer ID (shared) |
| `aa.introSeen` | localStorage | Intro / first-run flag |
| `aa.unlocked` | sessionStorage | Soft lock unlocked for this tab |
| `aa.demoMode` | sessionStorage | Hub demo mode on |

---

## Related

- Additional Asset FastAPI: `../Additional Asset FastAPI/`
- Validation & Catalogue: `../Validation and Catalogue Recommend/`
- Audit AI service: `../audit-ai-singlecall/`; standalone Audit AI frontend: `../audit-ai-frontend/`
- Original Additional Asset UX plan: `IMPLEMENTATION_PLAN.md`
