# Clash Royale → LinkedIn Connector — Project Blueprint

> **Goal:** A low-overhead, open-source mobile app + Node.js API proxy that automatically detects when **Clash Royale** closes on your phone, checks your latest **Trophies**, **Rank/League**, and **Clan**, and gives you a **1-Tap LinkedIn Experience Updater**—with **zero third-party automation apps** (no MacroDroid, no Tasker) and **no continuous manual opening of our app**.

---

## 1. Scope & Design Boundaries

### What This Project Does
1. **Zero-Touch Background Detection (Android):** Built directly into our standalone React Native (Expo) app via a native **Kotlin** module using Android's `UsageStatsManager`. You grant *Usage Access* once during setup and never need to open the app again.
2. **Zero-Extra-App Support (iOS):** Supports Apple's pre-installed **Shortcuts** app via a native deep link (`clashconnector://sync`) so iOS users do not need to install any separate automation tool either.
3. **Smart Stat Diffing:** Compares newly fetched stats against the last saved snapshot. If you only opened Clash Royale to open a chest or donate cards (no stat change), **no notification is shown**.
4. **1-Tap Experience Sync:** When stats *do* change after closing Clash Royale, a notification appears. Tapping it once automatically copies your formatted Experience text to the clipboard and opens your LinkedIn Profile/Experience page so you only **Paste → Save**.
5. **Protected API Proxy:** A lightweight **Node.js + TypeScript** server holds your secret, IP-locked Supercell Clash Royale API key and normalizes player data cleanly for mobile devices on changing cellular/Wi-Fi IPs.
6. **Persistent 1-Row-Per-User Database & Admin View:** Your hosted server permanently stores **exactly 1 row per user** (upserted in-place on `tag`) containing `id`, `name`, `tag`, `platform`, `joinedAt`, `lastPlayedAt`, `lastActiveAt`, `initialTrophies`, `currentTrophies`, `lastTrophyDelta`, `totalTrophyGain`, `currentRank`, `currentClan`, and `syncCount`. Viewable anytime via an `ADMIN_KEY`-protected `/admin/users` API & `/admin` HTML table, backed by free cloud PostgreSQL (`DATABASE_URL`, e.g. Neon/Supabase) or local JSON fallback.

### What Is Explicitly Out of Scope (and Why)
- **No LinkedIn Feed Auto-Poster:** Excluded by choice—this project focuses strictly on the **1-Tap Experience Updater**, which also spares GitHub users from having to register and maintain a LinkedIn Developer OAuth app.
- **No Direct Background Writes to LinkedIn Experience:** LinkedIn does not provide any public API endpoint to edit a user's Profile/Experience section. Unofficial browser/cookie automation violates LinkedIn's Terms of Service and risks account bans, so the 1-Tap Clipboard + Deep-Link flow is the safest, fastest sanctioned approach.
- **No External Helper Apps:** Users install **only this app** (no MacroDroid, Tasker, or Automate).

---

## 2. End-to-End Architecture & Data Flow

```mermaid
flowchart TD
    A["User plays & closes Clash Royale"] --> B{"Platform"}
    B -- "Android (Background Service)" --> C["Kotlin UsageStatsManager detects com.supercell.clashroyale exit"]
    B -- "iOS (Built-in Shortcuts)" --> D["Shortcut opens clashconnector://sync"]
    C --> E["GET /api/player/:tag (Node.js Proxy)"]
    D --> E
    E --> F["Supercell Clash Royale API (or Demo Mode)"]
    F --> G{"Did Trophies, Rank, or Clan change?"}
    G -- "No" --> H["Stay silent (no interruption)"]
    G -- "Yes" --> I["Post notification: +30 Trophies • Tap to Copy & Update"]
    I -- "User taps once" --> J["SyncTrampolineActivity (Foreground Focus)"]
    J --> K["Copies formatted text to Clipboard + Toast"]
    K --> L["Opens LinkedIn Experience / Profile URL"]
    L --> M["User taps Paste → Save"]
```

---

## 3. Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Mobile App** | **React Native (Expo) + TypeScript** | Cross-platform setup UI, template editor, LinkedIn card preview, iOS deep-link handler |
| **Android Native Bridge** | **Kotlin (Local Expo Module + Config Plugin)** | `UsageStatsManager` foreground service, stat diff worker, boot receiver, Android 10+ clipboard trampoline |
| **API Proxy Server** | **Node.js + TypeScript + Express** | Protects IP-locked `CR_API_KEY`, caches responses, normalizes Path of Legend / Trophy Road / Clan data |
| **Persistence** | **AsyncStorage + Android SharedPreferences** | Stores player tag, proxy URL, template, LinkedIn target URL, and last stats snapshot |
| **Testing** | **Node built-in test runner (`node:test`) + `tsc`** | Zero-bloat TypeScript verification, unit tests, and HTTP route tests |

---

## 4. Planned Repository Structure

```text
Clash_Royale-LinkedIn_Connector/
├── BLUEPRINT.md                           # Architecture & step-by-step build plan (this file)
├── README.md                              # Public GitHub setup, deployment, Android/iOS user guide
├── LICENSE                                # MIT License
├── .gitignore
├── package.json                           # Root workspace helper scripts
│
├── server/                                # Node.js + TypeScript Clash Royale API Proxy
│   ├── package.json
│   ├── tsconfig.json
│   ├── render.yaml                        # Optional 1-click Render free-tier deployment config
│   ├── vercel.json                        # Optional Vercel serverless deployment config
│   ├── api/
│   │   └── index.ts                       # Vercel serverless handler exporting Express app
│   ├── .env.example                       # PORT, CR_API_KEY, CR_API_BASE_URL, DATABASE_URL, ADMIN_KEY, DEMO_MODE
│   ├── src/
│   │   ├── index.ts                       # Standard Node server entrypoint (Render / local)
│   │   ├── app.ts                         # Express app, CORS, /health, /api, /admin guards
│   │   ├── config.ts                      # Typed environment loader
│   │   ├── routes/
│   │   │   ├── player.ts                  # GET /api/player/:tag (also records user in registry)
│   │   │   └── admin.ts                   # GET /admin/users & GET /admin (ADMIN_KEY protected)
│   │   ├── services/
│   │   │   ├── clashRoyale.ts             # Supercell API client, TTL cache, normalization, Demo Mode
│   │   │   └── userRegistry.ts            # Stores name, tag, platform, joinedAt, lastSeenAt (Postgres or JSON)
│   │   └── utils/
│   │       └── format.ts                  # Tag normalization (#TAG -> %23TAG), league & role labels
│   └── tests/
│       └── player.test.ts                 # Unit + Express HTTP tests (live-shape, errors, cache, demo, registry)
│
└── mobile/                                # React Native (Expo) App + Kotlin Native Module
    ├── package.json
    ├── tsconfig.json
    ├── app.config.ts                      # Expo config (scheme: clashconnector://, registers withClashWatcher)
    ├── plugins/
    │   └── withClashWatcher.js            # Expo Config Plugin injecting Android permissions/services/activity
    ├── modules/
    │   └── clash-watcher/                 # Local Expo Native Module
    │       ├── expo-module.config.json
    │       ├── index.ts                   # TypeScript JS-to-Kotlin bridge API
    │       └── android/
    │           ├── build.gradle
    │           └── src/main/java/com/clashlinkedin/watcher/
    │               ├── ClashWatcherModule.kt       # Start/stop watcher, permissions, syncConfig, 1-tap trigger
    │               ├── ClashWatcherService.kt      # Foreground Service polling UsageStatsManager
    │               ├── StatsSyncWorker.kt          # Background HTTP call, snapshot diff, notification builder
    │               ├── SyncTrampolineActivity.kt   # Foreground clipboard copy + LinkedIn deep-link launch
    │               ├── BootCompletedReceiver.kt    # Auto-resumes watcher after device reboot
    │               └── TemplateFormatter.kt        # Shared template substitution + SharedPreferences store
    ├── src/
    │   ├── types.ts                       # PlayerStats, SyncConfig, TemplatePreset types
    │   ├── services/
    │   │   ├── api.ts                     # Proxy API client
    │   │   ├── storage.ts                 # Config & snapshot persistence + native config sync
    │   │   └── template.ts                # Presets + variable formatting ({trophies}, {rank}, {clan}, etc.)
    │   ├── components/
    │   │   ├── LinkedInPreviewCard.tsx    # Live preview mimicking a LinkedIn Experience entry
    │   │   └── SetupChecklist.tsx         # Guided Android Usage Access / Notification / iOS Shortcut steps
    │   └── App.tsx                        # Main dashboard, template editor, "Test 1-Tap Sync" button
    └── tests/
        └── template.test.ts               # Unit tests for template formatting & change detection
```

---

## 5. API Proxy Contract (`server/`)

### `GET /health`
Returns server status and whether it is running in `live` or `demo` mode:
```json
{
  "ok": true,
  "mode": "demo",
  "baseUrl": "https://api.clashroyale.com/v1"
}
```

### `GET /api/player/:tag`
Query params:
- `fresh=true` *(optional, bypasses TTL cache)*
- `platform=android|ios` *(optional, sent by mobile app so the 1-row user record captures platform)*

Optional header (if `PROXY_ACCESS_KEY` is set): `x-proxy-key: <secret>`.

**Normalized `200 OK` Response:**
```json
{
  "tag": "#2PP",
  "name": "RoyaleMaster",
  "trophies": 8450,
  "bestTrophies": 9000,
  "rank": "Ultimate Champion #420",
  "league": "Ultimate Champion",
  "leaderboardRank": 420,
  "pathOfLegendMedals": 1850,
  "arena": "Legendary Arena",
  "clan": "ClashLegends",
  "clanTag": "#GHI789",
  "clanRole": "Co-Leader",
  "isDemo": false,
  "fetchedAt": "2026-12-14T06:30:00.000Z"
}
```

**Error Codes:**
- `400` — Invalid player tag format
- `401` — Missing/invalid `x-proxy-key` (when configured)
- `403` — Supercell API key invalid or proxy server IP not whitelisted
- `404` — Clash Royale player tag not found
- `429` — Supercell API rate limit hit
- `502` / `503` — Upstream error or missing `CR_API_KEY` with `DEMO_MODE=false`

### `POST /api/register` *(Optional opt-in for self-hosters)*
Body: `{ "tag": "#2PP", "name": "RoyaleMaster", "platform": "android", "trophies": 8450, "rank": "Ultimate Champion #420", "clan": "ClashLegends" }`  
Upserts the opted-in user's single row in the creator's database.

### `GET /admin/users` & `GET /admin` *(Creator Only)*
Protected by header `x-admin-key: <ADMIN_KEY>` (or `?key=<ADMIN_KEY>` for browser dashboard viewing).  
Returns JSON (or a clean HTML table on `/admin`) listing every user's single persistent row sorted by most recently active:
```json
{
  "totalUsers": 12,
  "users": [
    {
      "id": "usr_a1b2c3d4",
      "tag": "#2PP",
      "name": "RoyaleMaster",
      "platform": "android",
      "joinedAt": "2026-12-14T08:15:32.000Z",
      "lastPlayedAt": "2026-12-14T09:20:10.000Z",
      "lastActiveAt": "2026-12-14T09:20:10.000Z",
      "initialTrophies": 8390,
      "currentTrophies": 8450,
      "lastTrophyDelta": 30,
      "totalTrophyGain": 60,
      "bestTrophies": 9000,
      "currentRank": "Ultimate Champion #420",
      "currentClan": "ClashLegends",
      "syncCount": 4
    }
  ]
}
```

### Database Schema (`users` Table — 1 Row Per User, Upserted Forever)
- **Constraint:** `tag` is `UNIQUE`, so each user always occupies **exactly 1 row** (`INSERT ... ON CONFLICT (tag) DO UPDATE`).
- **Preserved forever (never overwritten):** `id`, `tag`, `joined_at`, `initial_trophies`.
- **Updated in-place on every check:** `name`, `platform`, `last_active_at`, `current_trophies`, `best_trophies`, `current_rank`, `current_clan`, `sync_count`.
- **Updated when trophies/stats change:** `last_trophy_delta` (`newTrophies - previousTrophies`), `total_trophy_gain` (`newTrophies - initialTrophies`), and `last_played_at`.

---

## 6. Android & iOS Technical Details

### Android Watcher (`com.supercell.clashroyale`)
- **Detection mechanism:** `ClashWatcherService` runs as a lightweight low-importance Foreground Service (`FOREGROUND_SERVICE_DATA_SYNC`) and inspects `UsageStatsManager.queryEvents()` on a short interval (e.g., every 4–5 seconds while screen is interactive, paused when screen is off to save battery).
- **Exit trigger:** Fires only when `com.supercell.clashroyale` transitions from foreground (`ACTIVITY_RESUMED`) to background/closed (`ACTIVITY_PAUSED` / `MOVE_TO_BACKGROUND`) **and** another package (launcher or different app) takes foreground—preventing false triggers from brief in-game overlays or screen rotations.
- **Debounce / Cooldown Guard:** Enforces a configurable minimum cooldown (default **20 seconds**) between exit triggers (and ignores ultra-short `< 5s` accidental app opens) so rapid app-switching never spams the proxy or Clash Royale API.
- **Android 10+ Clipboard Compliance:** Android 10+ blocks background services from writing to the system clipboard silently. Therefore:
  1. `StatsSyncWorker` posts a clickable notification (*"Clash Royale closed (+30 Trophies) — Tap to Copy & Update LinkedIn"*).
  2. Tapping the notification opens `SyncTrampolineActivity` (a transparent, zero-history activity that holds foreground focus for ~50ms).
  3. `SyncTrampolineActivity` writes the rendered Experience text to `ClipboardManager`, shows a brief Toast (*"Stats copied! Paste into LinkedIn Experience"*), opens the user's configured LinkedIn Experience/Profile URL via `Intent.ACTION_VIEW`, and calls `finish()`.
- **Permissions declared via `withClashWatcher.js`:**
  - `android.permission.INTERNET`
  - `android.permission.PACKAGE_USAGE_STATS` (user grants once via Settings screen opened from app)
  - `android.permission.POST_NOTIFICATIONS` (Android 13+)
  - `android.permission.FOREGROUND_SERVICE` & `android.permission.FOREGROUND_SERVICE_DATA_SYNC`
  - `android.permission.RECEIVE_BOOT_COMPLETED`
- **OEM Battery Optimization Note:** Some Android OEMs (Xiaomi/MIUI, Samsung, OnePlus, Vivo) aggressively kill background services. Onboarding will include a button to open Battery Optimization settings so users can set the app to *Unrestricted*.

### iOS Strategy (Zero Extra Installs)
- Apple does not expose a public API to detect when another third-party app closes.
- Our Expo app registers the URL scheme `clashconnector://sync`.
- Inside the app, iOS users get a 3-step guided setup for Apple's **built-in Shortcuts** app:
  1. Open **Shortcuts → Automation → + → App**.
  2. Select **Clash Royale** → **Is Closed** → **Run Immediately**.
  3. Action: **Open URL** → `clashconnector://sync`.
- When triggered, the app opens directly into sync mode, fetches stats, copies to clipboard in the foreground, and opens LinkedIn—still requiring zero third-party app installs.

---

## 7. Rate Limits, Cooldowns & Keeping It 100% Free

Supercell's official Clash Royale API (`developer.clashroyale.com`) is **100% free** with **no published daily request quota**, so checking stats after every game session is effectively unlimited for personal usage. However, Supercell enforces short-term burst / per-minute rate limits (`HTTP 429`) per API key/IP.

To keep the app reliable and completely free for everyone on GitHub:
1. **Mobile Watcher Cooldown (`mobile/`):** `ClashWatcherService` enforces a minimum **20-second cooldown** between sync requests so quick app-switch flickers do not trigger redundant calls.
2. **Proxy TTL Cache (`server/`):** Responses are cached per player tag (default `CACHE_TTL_SECONDS=20`) so repeated triggers within seconds reuse the cached snapshot without hitting Supercell.
3. **Graceful `429` Backoff (`server/`):** If Supercell returns `429 Too Many Requests`, the proxy backs off cleanly instead of retrying aggressively.
4. **BYO-Key / Self-Hostable Architecture:** Rather than bottlenecking all GitHub users behind one shared developer token, every user can run their own free Node.js proxy with their own free `CR_API_KEY` (using `https://proxy.royaleapi.dev/v1` if hosted on a dynamic IP).

---

## 8. Template Variables & Presets

Users can customize their LinkedIn Experience description (or title) using placeholders:

| Placeholder | Example Value |
| :--- | :--- |
| `{trophies}` | `8450` (or formatted `8,450`) |
| `{best_trophies}` | `9,000` |
| `{delta}` | `+30` / `-28` / `0` |
| `{rank}` | `Ultimate Champion #420` |
| `{league}` | `Ultimate Champion` |
| `{arena}` | `Legendary Arena` |
| `{clan}` | `ClashLegends` |
| `{role}` | `Co-Leader` |
| `{tag}` | `#2PP` |
| `{updated_at}` | `Dec 14, 12:15 PM` |

**Built-in Presets:**
- **Corporate Grind:** `Clash Royale Strategist | {trophies} Trophies ({delta}) • {rank} • {role} at {clan}`
- **Minimalist:** `{trophies} Trophies | {rank} | Clan: {clan}`
- **Founder Parody:** `Scaling Elixir ROI at {clan} ({role}). Currently managing {trophies} Trophies ({delta} WoW) in {rank}.`

---

## 9. End-to-End Runtime Flow (Pointwise App Lifecycle)

### Phase A — First-Time App Setup (Done Once)
1. **Software opens:** User opens the app for the first time.
2. **Profile configuration:** User enters their Clash Royale Player Tag (e.g. `#ABC123`), chooses or edits their Experience text template, and optionally pastes their direct LinkedIn Experience edit URL.
3. **Initial snapshot & registration:** App calls `GET /api/player/:tag?platform=android` on your cloud-hosted proxy; the server creates **1 permanent database row** for that user (`id`, `name`, `tag`, `platform`, `joinedAt`, `initialTrophies`, `currentTrophies`), and the app saves the baseline stats (`trophies`, `rank`, `clan`).
4. **One-time permission checks:**
   - **Android:** User taps to grant **Usage Access** (`PACKAGE_USAGE_STATS`), **Notifications** (`POST_NOTIFICATIONS`), and optionally sets **Battery Optimization → Unrestricted**.
   - **iOS:** User follows the 3-step guide to link Apple's built-in **Shortcuts** automation (`When Clash Royale closes -> Open URL clashconnector://sync`).
5. **Watcher armed:** User toggles **Auto-Watch ON** and closes our app. They never need to open our app again.

### Phase B — Every Clash Royale Session (Fully Automatic Background Loop)
6. **User opens & plays Clash Royale:** Android `ClashWatcherService` (only active while screen is on) sees `com.supercell.clashroyale` enter the foreground.
7. **User closes Clash Royale:** User finishes a match and exits Clash Royale to home screen or another app.
8. **Exit detected + cooldown check:** Kotlin `UsageStatsManager` detects Clash Royale moved to background; checks that the session lasted > 5s and the 20s cooldown has elapsed.
9. **Background stats fetch:** `StatsSyncWorker` calls `GET /api/player/:tag?platform=android` on the cloud proxy (which checks TTL cache -> Supercell API via RoyaleAPI proxy -> **updates that user's 1 row in-place** with `lastActiveAt`, `currentTrophies`, `lastTrophyDelta`, `totalTrophyGain`, and `lastPlayedAt` if trophies changed).
10. **Smart diff check:** Worker compares the fresh `trophies`, `rank`, and `clan` against the last saved snapshot:
    - **Unchanged:** Saves nothing, stays completely silent.
    - **Changed:** Saves the new snapshot, computes trophy `{delta}` (e.g. `+30`), and formats the Experience text.
11. **Notification posted:** App posts a notification: *"Clash Royale closed (+30 Trophies • 8,450) — Tap to Copy & Update LinkedIn"*.
12. **1-Tap Experience Sync:** User taps the notification once → `SyncTrampolineActivity` briefly takes foreground focus (satisfying Android 10+ clipboard rules), copies the formatted text to clipboard, shows a *"Copied! Paste in LinkedIn"* toast, and launches LinkedIn straight to their Profile/Experience page.
13. **Done:** User taps **Paste → Save** on LinkedIn.

### Phase C — Creator Tracking (Zero Laptop RAM/Disk)
14. **View users anytime:** You open `https://<your-cloud-server>/admin?key=<ADMIN_KEY>` in any browser and see **1 row per user** with their **ID**, **Name**, **Tag**, **Platform**, **Joined Date/Time**, **Last Played**, **Last Active**, **Recent Trophies**, **Trophy Increase (`lastTrophyDelta` / `totalTrophyGain`)**, **Rank**, and **Clan**.

---

## 10. Step-by-Step Build Plan

1. **Step 1 — Node.js + TypeScript API Proxy & User Registry (`server/`)**
   - Implement config loader, tag validation, Path of Legend / Arena / Clan normalization, TTL cache, `429` backoff handling, `DEMO_MODE`, `UserRegistry` (free Postgres `DATABASE_URL` + JSON fallback), `/admin/users` + `/admin` view, and Render/Vercel cloud hosting configs.
   - Add automated unit + HTTP tests (`node:test`) and verify `npm test` + `npm run build`.
2. **Step 2 — React Native (Expo) App Core (`mobile/src/`)**
   - Scaffold Expo TypeScript app, config/snapshot storage, template engine with presets, live LinkedIn Experience preview card, onboarding checklist, and iOS `clashconnector://sync` deep-link handler.
3. **Step 3 — Native Kotlin Watcher & Expo Config Plugin (`mobile/modules/clash-watcher/` & `mobile/plugins/`)**
   - Implement `ClashWatcherModule.kt`, `ClashWatcherService.kt`, `StatsSyncWorker.kt`, `SyncTrampolineActivity.kt`, `BootCompletedReceiver.kt`, `TemplateFormatter.kt`, and `withClashWatcher.js`.
   - Ensure graceful JS fallback when running inside Expo Go vs. custom dev client / APK build.
4. **Step 4 — Verification, Docs & GitHub Polish**
   - Run all server and mobile TypeScript checks + unit tests.
   - Write comprehensive root `README.md` (Render/Vercel \$0 deployment, Neon/Supabase free Postgres setup, Supercell IP whitelist / RoyaleAPI proxy guide, EAS/Android APK build instructions, iOS Shortcuts guide) and `LICENSE`.
