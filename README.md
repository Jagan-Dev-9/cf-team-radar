# ICPC Regional Radar & Team Trainer
100% client-side (Vite + React + TS + Tailwind). Data lives in `localStorage`.
The app's `package.json`, `index.html`, and `vercel.json` are at the repository root.

## Run locally (VS Code terminal)
```bash
npm install
npm run dev
npm test
npm run build
```
## Deploy to Vercel

Import this repository in Vercel and set **Root Directory** to `./`, **Framework Preset** to **Vite**, **Build Command** to `npm run build`, and **Output Directory** to `dist`. `vercel.json` rewrites SPA paths to `index.html`.

## Notes
- Sync fetches `user.info`, then each teammate's complete submission history in pages of up to 10,000. Requests are spaced by at least 2.1 seconds to respect Codeforces rate limits.
- Radar counts unique OK problems rated ≥1400, weighted 1/2/3.5/5/7, ÷60 pts → 0-100.
- Mashup excludes every problem in the fetched submission histories, including non-OK attempts. Problemset data is cached in localStorage, with a trimmed fallback if storage is tight.
- Gemini key (optional) is stored only in localStorage; without it the offline heuristic runs.
- Exported team JSON does not contain the Gemini key.
