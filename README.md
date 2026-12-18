# Clash-In

> *Because your Clash Royale trophies are a serious leadership KPI.*  
> Auto-detects when you close Clash Royale and gives you a **1-Tap LinkedIn Experience Updater** (`Trophies`, `Rank`, and `Clan`)—with **zero third-party automation apps** (no MacroDroid, no Tasker) and **no manual app reopening**.

---

## How It Works

1. **Set it once in Clash-In:** Enter your Clash Royale Player Tag (e.g. `#2PP`), pick or customize your Experience template, and enable **Auto-Watch**.
2. **Play Clash Royale normally:** You never need to open Clash-In again.
3. **Close Clash Royale:**
   - **Android:** Our built-in Kotlin `UsageStatsManager` foreground service detects `com.supercell.clashroyale` closing (ignoring `< 5s` taps and enforcing a `20s` cooldown).
   - **iOS:** Apple's pre-installed **Shortcuts** app triggers `clashconnector://sync` when Clash Royale closes.
4. **Smart diff check:** Clash-In queries your Node.js proxy. If your Trophies, Rank, or Clan didn't change, it stays completely silent.
5. **1-Tap Experience Sync:** When stats change, a notification pops up. Tap it once → Clash-In copies your formatted Experience text to your clipboard (complying with Android 10+ foreground clipboard rules) and opens LinkedIn straight to your Experience page—just tap **Paste → Save**.

> **Why 1-Tap instead of silent background LinkedIn edits?**  
> LinkedIn does not provide any public API endpoint to edit a member's Profile/Experience section, and unofficial scraping/cookie bots violate LinkedIn's Terms of Service and risk account bans. 1-Tap Clipboard + Deep-Link keeps your account 100% safe and requires no LinkedIn Developer OAuth app.

---

## Project Architecture

```text
Clash-In/
├── BLUEPRINT.md               # Detailed architecture & runtime lifecycle
├── server/                    # Node.js + Plain JS (checkJs) Express API Proxy
│   ├── src/services/
│   │   ├── clashRoyale.js     # Supercell API client, 20s TTL cache, 429 backoff, DEMO_MODE
│   │   └── userRegistry.js    # 1 permanent row per user (Neon PostgreSQL + JSON fallback)
│   ├── src/routes/admin.js    # ADMIN_KEY-protected /admin table & /admin/users JSON
│   ├── api/index.js           # Vercel serverless handler
│   └── render.yaml            # Render free-tier web service config
└── mobile/                    # React Native (Expo SDK 58) + Native Kotlin Watcher
    ├── src/                   # Dashboard, presets, live LinkedIn card preview, checklist
    ├── plugins/               # Expo Config Plugin (withClashWatcher.js)
    ├── modules/clash-watcher/ # Native Kotlin UsageStatsManager service + clipboard trampoline
    └── eas.json               # Cloud Android APK build profile
```

---

## 1. Free Cloud Server Setup ($0, Zero Laptop Memory)

### Step A: Get a Free Neon PostgreSQL Database (`DATABASE_URL`)
1. Create a free project at **[Neon](https://neon.tech/)** (never expires, never permanently pauses).
2. Copy your PostgreSQL connection string (`postgres://...?sslmode=require`).
3. On startup, `server/` automatically creates the `users` table (`UNIQUE` on `tag`) and updates **exactly 1 row per player** in-place (`id`, `name`, `tag`, `platform`, `joinedAt`, `lastPlayedAt`, `lastActiveAt`, `initialTrophies`, `currentTrophies`, `lastTrophyDelta`, `totalTrophyGain`, `currentRank`, `currentClan`, `syncCount`).

### Step B: Get a Free Clash Royale API Key (`CR_API_KEY`)
1. Sign up at **[developer.clashroyale.com](https://developer.clashroyale.com/)**.
2. Because free cloud hosts have dynamic outbound IPs, whitelist RoyaleAPI's proxy IP **`45.79.218.79`** on your key and set:
   - `CR_API_BASE_URL=https://proxy.royaleapi.dev/v1`
   - `CR_API_KEY=<your-supercell-token>`

### Step C: Deploy `server/` Free on Render or Vercel
- **Render (Free Web Service):** Connect your GitHub repo using `server/render.yaml` (or Root Directory `server`, Build `npm install`, Start `npm start`), and paste `CR_API_KEY`, `DATABASE_URL`, and `ADMIN_KEY`.
- **Vercel (Hobby Serverless):** Import your GitHub repo with Root Directory set to `server` (uses `server/vercel.json` + `server/api/index.js`) and set the same environment variables.

### View Your Tracked Users Anytime
Open in any browser:
```text
https://<your-deployed-server>/admin?key=<YOUR_ADMIN_KEY>
```
Or fetch JSON via header `x-admin-key: <YOUR_ADMIN_KEY>` at `/admin/users`.

---

## 2. Local Development & Testing

### Run the Server Locally (Demo Mode Works Without Keys!)
```powershell
cd server
npm install
npm test        # TypeScript checkJs + unit/HTTP tests
npm run dev     # Starts http://localhost:3001 in Demo Mode (test tag: #DEMO123)
```

### Run Mobile Checks & Build Android APK
```powershell
cd mobile
npm install
npm test        # TypeScript checkJs + template/plugin tests
```

To build a downloadable Android **`.apk`** without installing Android Studio locally:
```powershell
cd mobile
npx eas login
npx eas build -p android --profile preview
```
*(Set `EXPO_PUBLIC_PROXY_URL=https://<your-deployed-server>` in EAS environment variables or update `Proxy Server URL` inside the app.)*

---

## 3. Template Variables

| Placeholder | Example |
| :--- | :--- |
| `{trophies}` | `8,450` |
| `{best_trophies}` | `9,000` |
| `{delta}` | `+30` / `-28` / `0` |
| `{rank}` | `Ultimate Champion #420` |
| `{league}` | `Ultimate Champion` |
| `{arena}` | `Legendary Arena` |
| `{clan}` | `Founders VC` |
| `{role}` | `Co-Leader` |
| `{tag}` | `#2PP` |
| `{updated_at}` | `Dec 16, 8:00 PM` |

---

## License

MIT — see [LICENSE](./LICENSE).
