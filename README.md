# UoG Informatics Movie Night

A responsive movie night site for University of Gondar Informatics students. It uses Cloudflare Pages for the site and a Pages Function backed by Cloudflare D1 for shared attendance totals and movie votes.

## Run locally

1. Install Node.js 20.19+ or 22.12+.
2. Run `npm install`.
3. Run `npm run dev` and open the local URL Vite prints.

Local Vite preview stores demo sign-ups and votes in that browser. Production uses the Pages Function and D1 database.

## Cloudflare setup

- Pages project: `movie-night` (connected to GitHub `main`; a push to `main` deploys the live site)
- D1 database: `uog-movie-night-db`
- Pages Function binding: `DB`
- D1 schema: `cloudflare/d1/schema.sql`
- Function source: `cloudflare/pages-worker.js`

The build copies the Pages Function to `dist/_worker.js`. Project settings live in the Cloudflare dashboard, not in a `wrangler.toml` file: build command `npm run build`, output directory `dist`, the `DB` binding, and the `ADMIN_USERNAME` / `ADMIN_PASSWORD` variables. Do not add a `wrangler.toml` to the repo, because Cloudflare would then ignore the dashboard variables.

## Data and one-time limits

The D1 database stores names, departments, and optional Telegram usernames for attendance planning. The public API returns only the aggregate attendance total and per-film vote totals; it never returns attendee names or Telegram usernames. Each browser gets one registration key and one vote key, with database uniqueness checks as well as a browser-side lock. A student can change their vote: picking another film moves the vote from the old film to the new one. A student can bypass a browser-only limit by clearing site storage or using another device. Enforcing one entry per student across devices requires verified student sign-in.
