# Local setup guide

This guide gets the **Express API** and the **Expo app** running on your machine so you can scan labels end to end.

You will typically have two terminals:

1. API server at `http://localhost:3000`
2. Expo Metro bundler, opened in **Expo Go** on a phone (or an Android emulator)

---

## 1. Prerequisites

### Software

| Tool | Why |
| --- | --- |
| **Node.js 20+** and **npm 10+** | API and Expo app |
| **Git** | Clone / pull the repo |
| **Expo Go** | Required to run the app on a physical phone without a native build |

On Windows, iOS Simulator is not available. Use Expo Go on an iPhone, an Android emulator, or Expo Go on an Android phone.

### Accounts

| Account | Required? | What it is used for |
| --- | --- | --- |
| **[OpenRouter](https://openrouter.ai/)** | **Yes** | Vision AI / OCR for ingredient labels. Create an API key. The default model is `openai/gpt-4o-mini` (vision-capable). |
| **[Supabase](https://supabase.com/)** | **Yes** | Auth, food profiles, scan history, and the knowledge tables. A free hosted project is enough. |
| **[Expo](https://expo.dev/)** | **Yes** | Sign in so Expo Go can load the project (scan the QR code from the terminal). |

No API key is needed for [Open Food Facts](https://world.openfoodfacts.org/) (barcode product lookup).

---

## 2. Supabase setup

Use a **hosted** Supabase project. Apply migrations from `supabase/migrations/`, then load `supabase/seed.sql` — seed is required so knowledge tables and sample data exist.

1. Create a project at [supabase.com](https://supabase.com/dashboard).
2. Wait until the project is ready.
3. Open **Project Settings → API** and copy:
   - **Project URL** — `https://xxxx.supabase.co` (the `xxxx` part is your project ref)
   - **anon public** key — under **Project API keys**, the row labeled `anon` `public`. Click **Reveal** if it is hidden, then copy. You will set this as `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `mobile/.env` and as `SUPABASE_ANON_KEY` in `api/.env` (see [Environment files](#3-environment-files)). Do not copy the `service_role` key.
4. From the repo root, link and push migrations. `YOUR_PROJECT_REF` is the `xxxx` in `https://xxxx.supabase.co` (also shown as **Reference ID** under **Project Settings → General**):

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

5. **Seed the database (required).** `db push` applies schema only. Open the Supabase dashboard → **SQL Editor → New query**, paste the full contents of `supabase/seed.sql`, and run it. This loads sample scans, ingredients, a demo food profile, feedback rows, and the knowledge tables (ingredients, additives, allergens, dietary rules, health conditions, nutrition, scientific refs, country regs, alternatives, evidence links).

---

## 3. Environment files

Create **two** env files. The API loads `api/.env` from the `api` working directory. Expo inlines `EXPO_PUBLIC_*` from `mobile/.env` at bundle time.

Copy the examples:

```powershell
# Windows PowerShell
Copy-Item api\.env.example api\.env
Copy-Item mobile\.env.example mobile\.env
```

```bash
# macOS / Linux
cp api/.env.example api/.env
cp mobile/.env.example mobile/.env
```

### `api/.env`

```env
PORT=3000

SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_ANON_KEY=YOUR_ANON_PUBLIC_KEY

OPENROUTER_API_URL=https://openrouter.ai/api
OPENROUTER_API_KEY=sk-or-v1-YOUR_OPENROUTER_KEY
OPENROUTER_MODEL=openai/gpt-4o-mini
# OPENROUTER_MODEL=minimax/minimax-m2.5:free
OPENROUTER_HTTP_REFERER=http://localhost:3000
OPENROUTER_APP_TITLE=NutriLens

# API scan-image debug (writes JPEGs under api/debug-scans/). Set false to disable.
DEBUG_SAVE_SCANS=true
```

Replace `https://xxxx.supabase.co` with your Project URL and `YOUR_ANON_PUBLIC_KEY` with the **anon public** key from step 3 above.

### Change the OpenRouter model

The pipeline uses `OPENROUTER_MODEL` in `api/.env`. The default is `openai/gpt-4o-mini`.

1. Open [OpenRouter models](https://openrouter.ai/models) and copy the model slug (for example `openai/gpt-4o`, `google/gemini-2.5-flash`, or `minimax/minimax-m2.5:free`).
2. Set it in `api/.env`:

```env
OPENROUTER_MODEL=openai/gpt-4o-mini
# OPENROUTER_MODEL=minimax/minimax-m2.5:free
```

3. Restart the API. The startup log should show `model=` with the slug you set.

The model **must support vision / image input**. A text-only model cannot read label photos and scans will come back as "Unclear Label".

### `mobile/.env`

```env
EXPO_PUBLIC_API_URL=http://localhost:3000
EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_PUBLIC_KEY
```

Use the **same** Project URL and **anon public** key as the API.

Rules:

- No trailing slash on `EXPO_PUBLIC_API_URL` (the app calls `${API_URL}/health`).
- On a **physical phone**, `localhost` is wrong. Use your computer's LAN IP, for example `http://192.168.1.23:3000`. See [Networking](#7-networking-phones-and-emulators).
- After any `EXPO_PUBLIC_*` change, restart Metro with cache clear (`npx expo start --clear`). Expo inlines these at bundle time.

---

## 4. Debug UI in the app

On-screen scan debug (scanner HUD, elapsed times, report **Debug** section, failure extras) is a single flag in `mobile/src/debug/flags.ts`:

```ts
export const SCAN_DEBUG_ENABLED = true;
```

- `true` — show debug overlays while scanning and on the report screen
- `false` — hide every scan debug surface at once

Reload the app after changing it (the flag is not an env var).

### API scan-image debug

Separately, the API can write received scan JPEGs to `api/debug-scans/` (gitignored). Control that from `api/.env`:

```env
DEBUG_SAVE_SCANS=true
```

- `true` (or unset) — save `last-ocr.jpg` plus recent timestamped copies
- `false` — do not write scan JPEGs

Restart the API after changing it. This does not hide the in-app debug UI; that is only `SCAN_DEBUG_ENABLED`.

---

## 5. Run the API server

```bash
cd api
npm install
npm start
```

Watch mode (restarts on file changes):

```bash
npm run dev
```

You should see something like:

```text
[api] NutriLens API running on port 3000 model=openai/gpt-4o-mini
[db] Supabase client initialized
```

The process must be started **from `api/`** so `dotenv` finds `api/.env`.

Check it:

```powershell
# PowerShell
Invoke-RestMethod http://localhost:3000/health
```

```bash
# macOS / Linux
curl http://localhost:3000/health
```

Expected JSON: `{"status":"ok"}`.

### CORS and LAN bind (not in the committed API)

These two changes are **not** in the committed `api/index.js`. Add them locally so Expo web and physical phones can reach the server. You do not need a CORS env var or a `cors` package.

**CORS** — required for Expo web (`w`) and any browser. Native Expo Go on a phone or emulator does not use CORS.

Near the top of `api/index.js`, after `const port = ...` and **before** `app.use(express.json(...))`:

```js
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});
```

**Listen on all interfaces** — required so a physical phone can call `http://YOUR_LAN_IP:3000`. The committed server listens on localhost only.

Change:

```js
app.listen(port, () =>
  console.log("[api] NutriLens API running on port " + port + " model=" + getAiModel())
);
```

to:

```js
app.listen(port, "0.0.0.0", () =>
  console.log("[api] NutriLens API running on port " + port + " model=" + getAiModel())
);
```

Restart the API after editing.

---

## 6. Run the Expo app

Sign in with your Expo account, then in a **second** terminal:

```bash
cd mobile
npm install
npx expo start
```

Then:

| Key / action | What happens |
| --- | --- |
| Scan the QR code with **Expo Go** | Phone on the same Wi-Fi (set `EXPO_PUBLIC_API_URL` to your LAN IP first) |
| `a` | Android emulator (`http://localhost:3000` often fails here — use `http://10.0.2.2:3000`) |
| `w` | Web preview — UI only; camera scanning is limited |
| `i` | iOS Simulator — **macOS only** |

Allow camera permission when the scanner asks. That is required to capture labels.

First run in the app:

1. Complete (or skip) the food profile on the home screen.
2. Open the scanner, grant camera access, point at a label, capture.
3. Wait for the pipeline (OCR → Open Food Facts → recommendation). A typical scan needs a working OpenRouter key.

---

## 7. Networking, phones, and emulators

The API listens on port **3000**. Expo Go on a real device cannot use `http://localhost:3000` — that is the phone. After the LAN bind in section 5, phones on the same Wi-Fi can reach `http://YOUR_LAN_IP:3000`.

| Where the app runs | `EXPO_PUBLIC_API_URL` |
| --- | --- |
| iOS Simulator (Mac) | `http://localhost:3000` |
| Android emulator | `http://10.0.2.2:3000` |
| Physical phone (Expo Go) | `http://YOUR_LAN_IP:3000` |
| Web (`w`) | `http://localhost:3000` |

Find the LAN IP on Windows:

```powershell
ipconfig
```

Use the **IPv4 Address** of the Wi-Fi adapter (for example `192.168.1.23`). Phone and computer must be on the same network (not guest/isolated Wi-Fi).

If the scanner says it cannot reach the analysis server:

1. Confirm `http://localhost:3000/health` works on the computer.
2. On Windows, allow **Node.js** through the firewall for private networks (port 3000).
3. Restart Expo with `--clear` after changing the URL.

The hosted Supabase URL (`https://xxxx.supabase.co`) is reachable from the phone as-is. Do not point `EXPO_PUBLIC_SUPABASE_URL` at localhost.

---

## 8. What else is needed for a successful local run

These are easy to miss:

- **Install both packages.** There is no root `package.json`. Run `npm install` in `api/` and in `mobile/`.
- **OpenRouter credits / a vision model.** Wrong key or a text-only model yields "Unclear Label" / failed scans rather than a crash.
- **Windows + iPhone.** Use Expo Go; you cannot run the iOS Simulator on Windows.
- **Do not commit `.env` files.** Root `.gitignore` ignores `.env`.
- **Seed `supabase/seed.sql` after migrations.** Knowledge tables, sample scans, ingredients, and a demo food profile come from that file. Without it, those tables are empty. The pipeline can still OCR a new photo and look up barcodes on Open Food Facts, but seeded knowledge and sample rows will be missing.
- **Tunnel vs LAN.** Expo tunnel can load the JS bundle off your LAN, but the app still calls `EXPO_PUBLIC_API_URL`. The API URL must be a host the phone can reach.

### Quick verify checklist

1. Health endpoint returns `{"status":"ok"}`
2. API log shows Supabase client initialized (not "not set")
3. Expo starts without a Supabase URL warning in the Metro console
4. Scanner health check succeeds (no "Cannot reach the analysis server")
5. A capture produces a report (or a clear model/key error in the API terminal)

### Common failures

| Symptom | Likely cause |
| --- | --- |
| "API server is not configured" | Missing `EXPO_PUBLIC_API_URL`; restart Metro `--clear` |
| "Cannot reach the analysis server" | API not running, wrong host (`localhost` on a phone), or Windows firewall |
| Scans persist as "Unclear Label" | OpenRouter key/model, or a blurry photo |
| `[db] SUPABASE_URL / SUPABASE_ANON_KEY are not set` | Missing `api/.env` or server not started from `api/` |
| Env changes seem ignored | Expo inlines `EXPO_PUBLIC_*` at bundle time — `--clear` and reload |
| Empty knowledge / missing sample scans | `seed.sql` was not run in the SQL Editor after `db push` |
