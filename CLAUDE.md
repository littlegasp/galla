# Galla (गल्ला) — project memory

This file is the complete hand-over memory for Galla. It was written on 15 Dec 2026 when the
Claude account the project was built on (Aniket's company account) was being closed. Everything
needed to continue is here or in this repo. Read it fully before changing anything.

Owner: **Aniket Gurav** (Mumbai). Builds it himself with Claude, about 10–15 h/week, as a side
product to sell to ride-hailing captains. Repo: `littlegasp/galla` (on the Little Gasp GitHub
account, by his choice). Live web app: https://littlegasp.com/galla/ (GitHub Pages; the Little Gasp
account's custom domain applies to all its Pages repos).

---

## 1. What Galla is

An earnings app for **bike, auto and cab captains** (Rapido, Uber, Ola, Namma Yatri, inDrive) —
"हर राइड का पक्का हिसाब" — plus **Galla Kavach**, a ride-safety recorder.

- **Earnings:** today's net (fares − expenses), ₹ per online hour, per-app ₹/hour, daily goal,
  week-by-week report (Mon–Sun, any earlier week), day-by-day list, best-hours heatmap,
  versus-last-week, share week summary on WhatsApp.
- **Data capture:** (a) manual trip/expense keypad, (b) **screenshot import** of the ride app's
  "All Orders → Day" list (AI reads date/time/fare/pickup area; checked against the app's summary
  total), (c) **Share → Galla** from the screenshot toast/gallery (Android app),
  (d) **automatic earnings — test mode** reading ride-app notifications (Android app; see §7).
- **Kavach:** one tap records audio + front or back camera video, time and GPS stamped, every
  minute sealed (SHA-256 + encryption) on the phone. Audio uploads every minute; video stays on
  the phone 2 h and uploads only for a safety report/SOS. Nobody can watch recordings — not the
  captain, not Galla staff — until a safety report is reviewed with the offline private key.
  SOS: call 112, SMS location to 2 emergency contacts, auto-report.

### Owner's decisions (do not change without asking him)
- Target bike + auto + cab from day one. **Mumbai pilot.** Firebase backend.
- Pro plan via **monthly UPI Autopay** (pricing not set yet).
- Languages: **Hindi (default), Marathi, Gujarati, English** — every UI string must exist in all 4.
- Brand "Galla", style **"bold & road-ready"**: road black `#121212`, auto yellow `#FFC629`,
  cream `#F6F2E7`, recording red `#E53935`. Logo = **friendly cash box** (black galla with a yellow
  ₹ coin dropping in). Fonts: Anek Devanagari / Anek Gujarati (display), Hind / Hind Vadodara (body).
- Phase 0: he interviews captains himself at Mumbai stands on weekends; captains get a personal
  link `https://littlegasp.com/galla/?c=CODE` (no Google Forms).
- Screenshot import uses only the day's order-list screens (captains won't screenshot every
  trip). Keep the pickup area. Rapido does **not** show login hours.
- Kavach: video on bikes too (front camera sees captain + part of pillion "from sitting to drop").
  Recordings stored by Galla on the server, shared **only via a safety report**.
  Front/back camera switch. Live preview so captains can set the phone in the holder.
- **Not going live with captains until** Kavach records alongside other ride apps (done in the
  Android app) **and** recordings reach the server (needs Firebase — not done yet).

---

## 2. Why it is built this way (compliance research, Oct 2026)

The original idea was an auto-accept bot for Rapido. Dropped because:
- **Rapido Captain Terms** (rapido.bike/CaptainTerms): IX.7.2/IX.7.4 ban bots/automated means and
  derivative works; XIII allows termination and prosecution; III.1 penalises rejections. IX.5: the
  captain owns their own data — the basis for importing their own screenshots.
- **Google Play** forbids using AccessibilityService to act autonomously in other apps.
- So Galla **never opens, taps or automates ride apps**. It only uses the captain's own data
  (manual entry, their screenshots, notifications already shown on their phone).
- **DPDP Act/Rules 2025** (substantive duties from 14 May 2027): Galla is the data fiduciary for
  passengers' recordings → notice (sticker + kavach.html), purpose limit, 7-day retention,
  security, grievance contact.
- **BSA Section 63(4)** certificate (hash value requirement upheld by the Supreme Court,
  22 May 2026) → per-minute SHA-256 at capture + hash registry + evidence log from the admin tool.
- Maharashtra bike-taxi licences were revoked Mar 2026; Pune resumed 7 Oct 2026 — check status
  before the Mumbai bike pilot. Precedent for in-ride recording: Uber's audio recording
  (encrypted on device, shared only via safety report).
- **Lawyer check still pending** for: sticker wording, 7-day policy, police-request handling,
  recording women passengers, notification reading vs ride-app terms.

---

## 3. Repo map

| Path | What |
| --- | --- |
| `index.html` | The whole web app (~205 KB, one file, ES module). All screens, styles, translations `T`, logic. |
| `sw.js` | Service worker (offline shell). **Bump `VERSION` (now `galla-v6`) on every web change.** |
| `manifest.webmanifest` | PWA manifest. |
| `assets/` | icon-96/192/512, logo, hero.jpg, bike/auto/cab.webp, `kavach-qr.png` (QR → kavach.html). |
| `kavach.html` | Rider notice page the sticker QR opens (4 languages). **`CONTACT` phone/email still empty.** |
| `firestore.rules`, `storage.rules`, `lifecycle.json` | Firebase rules + 7-day bucket lifecycle (prefix `kavach/`). |
| `SETUP.md` | Step-by-step owner guide (Firebase, Kavach keys, Pages, Android, data model). Keep in sync. |
| `android/` | Kotlin Android app (WebView shell + native recorder). |
| `.github/workflows/android.yml` | Builds the APK on every push touching `android/**`. |
| `tools/kavach-admin.mjs` | Admin tool (keys, reports, hold, open/decrypt, status). Runs on owner's computer only. |
| `CLAUDE.md` | This file. |

Never commit: `captain-codes.csv` (pilot codes, private), `service-account.json`,
`kavach-private.jwk.json`, `evidence/`. They are gitignored. The 20 pilot captain codes exist
only in the owner's private `galla.zip` copy (file `captain-codes.csv`, links
`https://littlegasp.com/galla/?c=CODE`); first code used for testing: `U5UZALG4`.

---

## 4. Web app (`index.html`) internals

**Config block** (top of the module script):
```js
const FIREBASE_CONFIG = { apiKey: "PASTE_YOUR_API_KEY", ... };   // still placeholder → DEMO mode
const SUPPORT_PHONE = "";
const FIREBASE_VERSION = "13.0.0";
const AI_MODEL = "gemini-3.8-flash";      // Firebase AI Logic, Gemini Developer API
const RECAPTCHA_SITE_KEY = "";            // App Check (mandatory for AI Logic from 2 Nov 2026)
const KAVACH_PUBLIC_KEY = null;           // paste line printed by `node kavach-admin.mjs keys`
const DEMO = FIREBASE_CONFIG.apiKey.startsWith("PASTE");
```
**DEMO mode** = LocalStore (localStorage key `gl_demo_<cid>`), demo screenshot reading returns a
fixed sample (Aniket's 8 Oct Rapido day: 7 trips, ₹395.04), Kavach seals with a throwaway key and
"uploads" nothing.

**Stores:** `LocalStore` and `FireStore` share one interface: `subscribe`, `addEntry`,
`deleteEntry`, `setOnline`, `setProfile`, `readShot(base64)`, `loadRange(from,to)`,
`kvRegister`, `kvUpload`, `addReport`, `watchReports`, `authInfo()` (FireStore only).
FireStore: anonymous auth, claim-by-code (`captains/{code}.uid`), persistent local cache, live
query from `liveFrom()` = last Monday − 7 days; older weeks via `loadRange` (cached).

**Screens:** `scrLoading, scrMessage, scrSetup, scrMain, scrWeek, scrKavach, scrSettings`.
Sheets: trip, expense, import (pick/reading/review), Kavach intro, report, SOS, contacts, auto
(notification test). Setup and Settings share pickers `langChips / vehCards / appChips`.

**Metric rules:** net = fares − expenses. ₹/hour = net ÷ online time, overlapping app sessions
counted once (union). Per-app ₹/hr = that app's fares ÷ its online time. Weeks Mon–Sun.
Heatmap slots 7–10,10–13,13–16,16–19,19–22; level thresholds 0.75/0.45 of max; ≥15 min online
per cell; best slot needs ≥1 h. Versus-last-week compares to the same weekday+hour last week.
Daily goal = `profile.goal` (₹ net), home progress bar, "goal met n/m days" on week.

**Screenshot import:** resize to 720 px JPEG 0.82 → one Gemini call per image with a JSON schema
`{app, summaryOrders?, summaryEarnings?, missedCount?, trips[{date,time,amount,vehicle?,pickupArea?,status?}]}`
(prompt forbids drop addresses/names/phones) → dedupe by date|time|amount → total check vs the
app's summary (±₹0.5) → skip trips already saved (app|minute|fare) → estimate shifts from trip
times (gap > 60 min = new shift, −15/+10 min padding, stepper 0.5 h) saved as sessions `est:true`.
Images are never stored.

**Kavach (web):** 60 s segments via back-to-back MediaRecorders (audio opus 24 kbps; video
VP8 ~300 kbps 640×480 15 fps), IndexedDB `galla-kavach` (stores `meta` + `blobs`), holds in
`localStorage gl_kv_holds`, 2 h video keep, 7 day max. Web recording stops when another app is
in front — that is why the Android app exists.

**Android bridge:** `window.GallaNative` present ⇒ `NATIVE`; Kavach start/stop/status/hold go to
the native recorder. Web exposes `window.gallaBack`, `gallaNativeSOS`, `gallaPreviewSync`,
`gallaImportShared(dataUrls)`. Preview: web sends `NATIVE.preview(JSON{show,x,y,w,h,facing,rec})`
with the `#kvCam` rect in CSS px (= dp); hidden while sheets/overlays are open or scrolled away.

**localStorage keys:** `gl_lang, gl_cid, gl_kv_ok, gl_kv_on, gl_kv_video, gl_kv_facing,
gl_kv_contacts, gl_kv_holds, gl_kv_stat, gl_remind`.

---

## 5. Kavach sealing format (web, Android and admin tool must all match)

File `GKV1`: 4-byte magic `"GKV1"` + 4-byte big-endian header length + JSON header + ciphertext.
Header: `{v:1, id, cid, kind:"audio"|"video", start, end, mime, lat, lng, acc, [device],
hash (SHA-256 hex of the original recording), size, iv (base64, 12 bytes), key (base64)}`.
Ciphertext: AES-256-GCM (128-bit tag appended). AES key wrapped with Galla's RSA-3072 public key,
**RSA-OAEP with SHA-256 and MGF1-SHA-256** (Java must use an explicit `OAEPParameterSpec`; the
default MGF1 is SHA-1 and would break decryption). Verified Oct 2026: web-sealed and Java-sealed
files decrypt with the admin tool, hashes match, a 1-byte change is rejected.

Ids: `<startMs>-<audio|video>-<4 chars a-z0-9>`; Storage path `kavach/<code>/<id>.gkv`
(storage.rules regex enforces this; phones may only **create**, never read/list/delete).
Firestore `captains/<code>/kavach/<id>` = hash registry written at capture (create-only,
TTL field `expireAt` = start + 8 days). `captains/<code>/reports/<id>` = safety reports
(`cat` pay|abuse|sexual|assault|accident|other|sos, `note` ≤500, `from`, `to`, `ts`,
`status` new→held→shared|closed, `items` after hold). Storage lifecycle deletes `kavach/` after
7 days; held evidence is copied to `evidence/<code>/<reportId>/` (not auto-deleted).

**Admin tool** (`tools/`, Node 20+, `npm install`): `keys` (once ever; refuses to overwrite),
`reports`, `hold <code> <reportId>` (copy window ±10 min to evidence/, write items; safe to repeat),
`open <code> <reportId>` (download, decrypt, check seal + registry hash, write files +
`evidence-log.txt` for the 63(4) certificate), `status … held|shared|closed`, `decrypt <file.gkv>`.
Needs `service-account.json` and `kavach-private.jwk.json` next to it (never in git; private key
backed up offline in two places — losing it makes every recording unopenable).

---

## 6. Android app (`android/`)

Package `app.galla.captain`, minSdk 26, target/compile 35, AGP 8.7.3, Kotlin 2.0.21,
Gradle 8.11.1, CameraX 1.4.1 (core/camera2/lifecycle/video/view), WorkManager 2.10.0.
No Firebase SDK — uploads use Firebase REST as the same signed-in captain (the web app hands the
refresh token over via `setAuth`).

| File | Role |
| --- | --- |
| `MainActivity.kt` | First run: code/link entry screen. Then WebView of `https://littlegasp.com/galla/?c=CODE` + `Bridge` (`GallaNative`): `start(json)`, `stop`, `status`, `hold`, `setAuth`, `setReminder`, `preview`, `notifAccess`, `notifSettings`, `notifLog`, `notifClear`, `shareText`, `version`. Back button → `gallaBack()`. tel:/sms:/WhatsApp open outside. File chooser for import. Share intents (SEND / SEND_MULTIPLE image/*) shrink to 720 px JPEG → `gallaImportShared`. Live preview `PreviewView` overlaid on the web camera frame; "camera check" binds its own Preview when not recording. |
| `KavachService.kt` | Foreground service (camera+microphone+location types, notification with SOS/Stop, partial wake lock). CameraX Recorder SD ~600 kbps, MP4 per minute; audio track remuxed to its own m4a; audio-only mode via MediaRecorder AAC 32 kbps. Seals and stores each minute; also binds a Preview use case shared via `PreviewHub`. |
| `Sealer.kt` | GKV1 sealing (see §5). |
| `KavachStore.kt` | `filesDir/kavach/<id>.gkv` + `.json`; states queued/local; holds; clean (2 h video, 7 days); `status()` JSON for the web. |
| `FirebaseRest.kt` | securetoken refresh → Storage multipart upload (`Authorization: Firebase <idToken>`) and Firestore createDocument (hash registry, 409 = already logged). |
| `Workers.kt` | `UploadWorker` (registers hashes, uploads queued; demo mode drops files) and `ReminderWorker` (10 pm screenshot reminder). |
| `PreviewHub.kt` | Hands the on-screen preview surface to the recorder or the screen's own check. |
| `RideNotifListener.kt` | Notification-listener test mode: logs only ride-app notifications (keywords in package/app name) to `notif-log.jsonl`, 3 days, ≤1500 lines; dedupes ongoing timer updates. |
| `Prefs.kt` | Shared prefs (code, recorder config, auth, id token, bytes today, holds). |

**Build & distribution:** GitHub Actions (`.github/workflows/android.yml`) builds `assembleRelease`
on push to `main` touching `android/**`, publishes a GitHub Release `android-<run>` with
`galla.apk`. Install link: https://github.com/littlegasp/galla/releases/latest/download/galla.apk.
Last successful build: run 4, version 0.1.4, commit 88c1d70 (12 Oct 2026).
The workflow also force-pushes branch **`ci-status`** with `status.txt` + `build.log` — read it
with `git fetch origin +ci-status:refs/remotes/origin/ci-status && git show origin/ci-status:status.txt`
(Claude's cloud workspace cannot call the GitHub Actions API or download Android SDKs, so this is
how build errors are seen).

**Signing:** pilot key committed at `android/keystore/galla-pilot.jks` (passwords `galla-pilot`,
alias `galla`) — public repo, fine only for the pilot. Before Play Store / wide rollout, add repo
secrets `GALLA_KEYSTORE_BASE64`, `GALLA_KEYSTORE_PASSWORD`, `GALLA_KEY_ALIAS`, `GALLA_KEY_PASSWORD`
(workflow switches automatically; phones need one reinstall).

**App Check:** do NOT enforce App Check on Firestore/Storage — the Android REST uploader sends no
App Check token. Enforce it for AI Logic only.

---

## 7. Status and next steps (as of 15 Dec 2026)

Done and live: web app (demo mode) at littlegasp.com/galla; Android APK 0.1.4; Kavach end-to-end
in demo; stickers designed; rider notice page; admin tool.

Not done yet, in order:
1. **Firebase project** (owner): Spark → **Blaze** with budget alert; Auth anonymous; Firestore
   asia-south1 + rules; Storage + rules + lifecycle; Firestore TTL on `kavach.expireAt`;
   AI Logic (Gemini Developer API) + App Check reCAPTCHA Enterprise (domain `littlegasp.com`);
   authorized domain `littlegasp.com`; paste config into `index.html`; run
   `node tools/kavach-admin.mjs keys` and paste `KAVACH_PUBLIC_KEY`. Check the free Gemini
   tier's data-use terms (captains' earnings) — use the paid tier if content may train models.
   SETUP.md §2, §2b, §2c have exact steps.
2. **Automatic earnings:** owner to run one real Rapido shift with notification test mode on and
   send the log ("Galla टीम को भेजें"). Then build: online hours from the ride app's ongoing
   notification (replacing toggles/estimates) and fares from trip/payment notifications, keeping
   only app/time/fare; screenshots become only an end-of-day total check.
3. Fill `CONTACT` (phone/email) in `kavach.html` and `SUPPORT_PHONE` in `index.html`.
4. Test the APK on real phones: preview position/mirroring, recording with Rapido open and screen
   off for 10+ min, SOS from the notification, back camera, battery over 30 min.
5. Lawyer review (see §2). Then print stickers (waterproof vinyl, gloss laminate; A6 vehicle sticker
   and 8–10 cm round helmet/bike sticker; test-print and scan the QR first).
6. Private signing key, then Play Store (foreground-service declaration for camera/microphone,
   notification-access disclosure, privacy policy URL).
7. Own domain for Galla later (add a `CNAME` to this repo only; captains' links change once).
8. Pricing for Pro (UPI Autopay) and the Phase 0 gate (count how many of the 10 pilot codes log
   trips on most days each week).

---

## 8. Working rules for Claude on this project

- Web changes: edit `index.html`, **bump `sw.js` VERSION**, update `SETUP.md` in the same change
  (owner's rule: guide must never drift behind the build). Add every new string to `T` in all
  four languages (hi, mr, gu, en) — produce the translations, don't leave blanks.
- Keep parallel parts of a screen consistent (same chip/card/sheet patterns, `.kvrow`, `.chip`,
  `.card`, `.btn`, band + road stripe) — the owner dislikes inconsistent sections.
- Test web changes headless with Playwright (Chromium at `/opt/pw-browsers/...`) against
  `python3 -m http.server` in the repo, using DEMO mode; fake `window.GallaNative` to test the
  Android bridge. Fake media: `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`.
- Android changes: push, then poll the `ci-status` branch; fix compile errors from `build.log`.
- If the sealing format ever changes, change web, Android and admin tool together and re-test a
  round trip.
- Never commit private keys, service accounts or captain codes. Never add anything that taps,
  reads or automates ride apps' screens.
- Owner prefers: Hindi-first UI, plain explanations, a working thing he can try on his phone.

## 9. Things that lived on the old account (may be lost)

- Claude Doc spec (product plan, architecture, roadmap) and the "Galla — App Screens" design canvas
  and "Galla App Preview" artifact were on the closing Claude account. Everything they contained is
  implemented in this repo; the preview is just the live site.
- Canva designs (on the Canva account connected to that Claude account): logo candidates, vehicle
  images, hero, "Galla Kavach vehicle safety notice sticker" (A6, design DAHXt73olwY) and
  "Round helmet safety sticker" (DAHXt3Biey4). Export them from Canva if that account is closing
  too. Sticker content: REC badge, "Galla कवच", headline "यह राइड आपकी और कैप्टन की सुरक्षा के लिए
  रिकॉर्ड हो रही है" / "This ride is recorded for your safety and the captain's", three points
  (आवाज़ + सामने का कैमरा · Audio + front camera; कोई नहीं देख सकता – लॉक रहती है · Locked, nobody
  watches it; 7 दिन में अपने-आप डिलीट · Auto-deleted in 7 days), QR `assets/kavach-qr.png`.
  Round sticker: "REC · यह राइड रिकॉर्ड हो रही है", QR, "Galla कवच", "RIDE RECORDED FOR SAFETY".
- The owner's private `galla.zip` copy holds `captain-codes.csv` and the full project.
