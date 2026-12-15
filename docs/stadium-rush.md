# Stadium Rush: architecture and plan

*Run the pitch. Beat the fans. Represent your nation.*

## 1. What already exists (discovery, 15 Dec 2026)

The live site at shabiki-lilac.vercel.app serves exactly what is in this repo: `index.html`, `app.js` and
`styles.css` are byte-identical to `npm run build` output, and `/api/health` reports a working database.

| Area | What is there | What Stadium Rush reuses |
|---|---|---|
| Front end | Static, no framework, no bundler. `index.html` + one `app.js` IIFE + `styles.css`. Sections open as screens through hash routes (`#packs`, `#leaderboard`…). Bottom tab bar on mobile. | Add a game entry to the Play section and the nav; the game is its own page because it needs a full-screen WebGL canvas. |
| Build / deploy | Vercel. `npm run build` syntax-checks every JS file, checks every API route loads, then copies root pages + `assets/` into `public/`. | Extend the build to copy `games/` and `vendor/`. |
| API | Vercel Node functions in `api/` (CommonJS), shared code in `api/_lib/`. `route()` wrapper with same-origin checks, JSON errors. | All game endpoints live under `api/rush/` with the same helpers. |
| Accounts | Username + password (scrypt) and phone codes; HttpOnly `msb_session` cookie; `users` + `fans` tables. `GET /api/me`. | Same session cookie. No new auth system. |
| Fan Credit | `fans.credit_fc` (a level, never spent) and `fans.pending_fc` (earned, waiting for "Collect"). Packs add to `pending_fc`. | Game rewards are added server-side to `pending_fc`, so they flow through the existing Collect button. |
| Leaderboard | The "Ranks" screen is still simulated in the browser (fake fans). | Stadium Rush gets real server leaderboards; the Ranks screen can switch to them later. |
| Existing games | Quiz, word scramble, memory match: client-side only. | Untouched. |
| Database | Neon Postgres (eu-central-1), `db/schema.sql` (idempotent), `db/seed.sql`. | New `rush_*` tables in the same schema file. |
| Teams | Fans pick a team from 3 clubs + 9 nations. | Stadium Rush has its own nation choice (a Yanga fan still plays for Tanzania), stored per fan. |

Notes:
- The visual reference image mentioned in the brief was not attached to the message; the direction below
  follows the written brief (cinematic floodlit stadium, navy + gold UI, national colours).
- Real-time servers cannot run on Vercel functions (no long-lived connections).

## 2. Game architecture

```
games/stadium-rush/            the game page (/games/stadium-rush/)
  index.html, game.css         menus, HUD, overlays (DOM)
  src/config.mjs               tuning, nations catalogue, reward display
  src/shared/rng.mjs           seeded PRNG            ┐ also loaded by the server,
  src/shared/course.mjs        deterministic course   │ so client and server build
  src/shared/scoring.mjs       scoring + validation   ┘ the exact same match
  src/engine/…                 renderer, quality tiers, loop
  src/world/…                  stadium, pitch, crowd, lights, boards
  src/actors/…                 footballer rig + animations, ball, obstacles, pickups
  src/game.mjs                 run state machine: countdown → run → results
  src/input.mjs                swipe + keyboard
  src/audio.mjs                Web Audio, all procedural
  src/net.mjs                  API + live match transport
vendor/three.module.min.js     Three.js r1xx, vendored (no CDN at runtime)
api/rush/*                     game API (Vercel functions)
realtime/                      WebSocket match server (Neon Functions), optional transport
```

Gameplay, rendering, networking, UI, scoring and rewards are separate modules. The course and scoring
modules are pure functions shared by browser and server.

## 3. Visual direction

- **Scene:** night match under floodlights. Deep green striped pitch, warm white light cones, navy sky,
  stands on both sides filled with an instanced crowd in the two nations' colours that bounces and
  waves; LED ad boards scroll Shabiki messages; goal frames and tunnel arches mark sections.
- **Camera:** third person, low and behind, slight lead, FOV kick on boost, short shake on hits.
- **Footballer:** original procedural character (no real players, no official kits): rounded limbs,
  kit in the nation's colours with a number, socks, boots, hair. Run, jump, slide, stumble, skill
  (rainbow flick) and celebration are procedural animations on a joint hierarchy. The ball is dribbled
  ahead of the feet with a touch every few strides and rolls with real rotation.
- **UI:** deep navy surfaces (`#0b1530`), gold/yellow accents (`#ffd400`, the Shabiki yellow), white
  text, Unbounded for numbers and headings (Shabiki's display font), Inter for body. Nation colours only
  for nation identity (flags, team bars). Minimal top bar, score cluster bottom-left, controls bottom.

## 4. Player experience

Shabiki home → Play → **Stadium Rush** → pick nation → Solo run or National Battle → (battle) queue →
lobby with both squads → 3-2-1 → 90-second run → results (winning nation, team totals, rankings,
personal best, game points, Fan Credit) → play again / leaderboard / back to Shabiki.

First run shows a 3-step interactive tutorial (move, jump, slide) that plays inside the stadium.

## 5. Multiplayer

- **Matchmaking (authoritative, Postgres):** fans join a queue with their nation. A match forms when two
  nations each have 4 fans waiting, or after a 20-second wait with equal numbers (1v1 to 4v4). Forming
  runs in one transaction under an advisory lock, so a fan can never land in two matches. Every match
  gets a server seed, start time and end time.
- **Live sync:** each client sends its state ~5 times a second (distance, lane, height, score, combo,
  action); the server stores the latest state per player and returns everyone's. Clients interpolate
  opponents between snapshots, so nothing is sent per rendered frame.
  - Transport A (works today on Vercel): short HTTP requests to `/api/rush/live`.
  - Transport B (lower latency): a WebSocket server on Neon Functions in the same region as the
    database, sharing the same table. Needs the Neon API key to deploy.
- **Disconnects:** a player silent for 6 seconds is shown as disconnected; their validated score so far
  still counts if they submitted, otherwise 0.
- **Official result:** each client submits its event log at the end; the server rebuilds the course from
  the seed, validates every event and computes the score. Team score = sum of validated scores. The
  browser never decides a score or a reward.

## 6. Database and backend

New tables: `rush_profiles` (fan's nation), `rush_runs` (every run, solo or match, with seed, events,
validated score, status), `rush_queue`, `rush_matches`, `rush_match_players`, `rush_live`,
`rush_rewards` (Fan Credit audit, unique per policy per day). Leaderboards are queries over validated
runs (day / week / all time, players and nations). Reward policies are configuration in
`api/_lib/rush.js`; awards go to `fans.pending_fc` with an audit row.

## 7. Roadmap

1. Discovery and plan (this file)
2. Design system, camera, character, environment, HUD
3. Playable runner: movement, ball, obstacles, collisions, pickups, scoring, restart, touch + keys
4. Polish: stadium, lighting, animation, audio, particles, transitions, quality tiers
5. National battles: queue, lobby, countdown, live positions, results
6. Shabiki integration: accounts, nation profile, leaderboards, Fan Credit rewards, nation page
7. Testing: desktop + mobile, multiple independent browser sessions
8. Release: build, deploy notes
