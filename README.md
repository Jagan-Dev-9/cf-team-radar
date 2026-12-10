# ICPC Regional Radar & Team Trainer

A Vite + React + TypeScript app for Codeforces team radar, mashups, contest timing, topic practice, and coaching. Synced team data and progress stay in browser `localStorage`; Vercel serverless functions provide the shared Gemini integration and public problem catalogs.

The app's `package.json`, `index.html`, and `vercel.json` are at the repository root.

## Run locally

```bash
npm install
npm run dev
npm test
npm run build
```

The Vite dev server runs the client only. To exercise `/api/coach` and `/api/catalog` locally, use `npx vercel dev` after linking a Vercel project and configuring the environment variables below.

## Deploy to Vercel

Import this repository and set **Root Directory** to `./`, **Framework Preset** to **Vite**, **Build Command** to `npm run build`, and **Output Directory** to `dist`. The `vercel.json` rewrite supports client-side routes; Vercel serves `/api/*` serverless functions before applying the SPA fallback.

Add these in **Project Settings → Environment Variables** for Preview and Production:

- `GEMINI_API_KEY`: the server-side Gemini API key. Never put this in the client or commit it.
- `TEAM_ACCESS_CODE`: a random team-shared passphrase of at least 16 characters. Share it with teammates through a private channel, then enter it in app Settings. It is stored only in each browser's localStorage and is not included in exported team data.

After adding or changing environment variables, redeploy for them to take effect. The app's **Test shared AI** button checks the configured service.

## Problem sources and privacy

- **Codeforces**: official API metadata and problem links.
- **CP31**: public rating-list data from [codewithsathya/vscode-codeforces](https://github.com/codewithsathya/vscode-codeforces), distributed under its MIT license; tasks link to Codeforces.
- **CSES**: public problemset sections and task links from [cses.fi/problemset](https://cses.fi/problemset/).
- **AtCoder**: problem metadata and approximate difficulty from the public [AtCoder Problems data API](https://kenkoooo.com/atcoder/); the source does not provide dependable topic tags, so AtCoder items are presented as mixed practice rather than assigned guessed topics.

The catalog function caches public catalogs for six hours and accepts only fixed source identifiers. Team sync and submissions remain in the browser. When using the AI Coach, compact teammate summaries are sent to Gemini through the protected Vercel function using the Interactions API; practice planning sends the selected public candidate problems. The Gemini key is read from the Vercel environment and is never sent to or stored in the browser.

## App behavior

- Sync fetches `user.info`, then each teammate's complete submission history in pages of up to 10,000. Requests are spaced by at least 2.1 seconds to respect Codeforces rate limits.
- Radar counts unique OK problems rated ≥1200 (1200-1399: 0.5; 1400+: 1/2/3.5/5/7), ÷60 points → 0–100. Sync Team Data again after solving to refresh the chart.
- Mashup excludes every problem in the fetched submission histories, including non-OK attempts. Problemset data is cached in localStorage, with a trimmed fallback if storage is tight.
- Practice plans use the team's current median Codeforces rating (or 1200 when unrated) as a starting point, with candidate steps near that level and roughly +100/+200 rating. They use Codeforces tags, CP31 rating lists, CSES section categories, and AtCoder mixed-difficulty candidates. Gemini can order and explain supplied candidate problems but cannot introduce unverified problem IDs.
- Exported team JSON does not contain the team AI access code.
