# Mashabiki: Super Fan Portal

Interactive landing page for **Mashabiki**, the gamified home for proving you're a real super fan.

Fans claim baseball-card style **artifacts**, collect and trade them, and cash them in against
**Fan Credit** that super fans spend at local partners (matchdays, pitches, gyms, restaurants, cruises, hotels). Packs start at **TZS 500**.

## What's on the page

| Section | What you can do (demo) |
| --- | --- |
| Hero | Animated phone mockup and holographic cards; claim a free pack |
| Packs | Free daily, Starter (TZS 500), Pro (TZS 2,000) and Legend (TZS 5,000) packs with drop odds, plus a rip-open animation |
| Collection | Binder with rarity filters, 3D tilt, flip-to-stats cards and listing for trade |
| Trade floor | Accept swap offers from other fans; listed cards get offers |
| Spend | Every TZS spent on packs earns the same Fan Credit (TZS 500 = 500 FC); rarity and claim number add status only. Spend it on partner offers by category; each redemption gives a voucher code. No draws or chance. |
| Play | Timed daily quiz, word scramble and memory match, all earning points |
| Fan clubs | Join clubs, follow players, vote on forum threads and chat live |
| Leaderboard | Super Fan of the Week podium that updates with your points |
| Waitlist | Phone-number signup |

Fan accounts, points, cards, claim numbers and Fan Credit are stored in Neon Postgres through the API
below. Payments, trades, offers, clubs, chat and the other fans on the leaderboard are still simulated
in the browser and are moving to the API one by one.

## Two kinds of cards

### Artifacts (tradeable): `artifacts.js`
**Road to 2027 · Pamoja Series**: original artwork, drawn in SVG, of national symbols building up to
the 2027 tournament in Kenya, Tanzania and Uganda. Examples: Kenya's lion, Tanzania's giraffe under
Kilimanjaro, Uganda's crested crane, Nigeria's eagle and Ghana's black star. They are styled as
perforated stamps sealed in graded slabs. These are what packs drop and what fans trade and claim
rewards with. They use no club, federation, CAF or tournament logos.

### Player Watch (samples, not for sale): `roster.js`
Real players shown on sample cards: real club and international stats plus honours. They are
**not in packs and not for sale**. They become collectible only after the player, club or league
licenses them.

- **Stats** come from each player's English Wikipedia infobox, read on 10 Dec 2026, and each card
  shows the "as of" date. Before launch, switch to an official feed (the league, or a licensed data
  provider).
- **Photos** are CC BY, CC BY-SA or public-domain images from Wikimedia Commons, credited under
  each card. Players without a free photo show a silhouette.

Note: a free licence covers the *photo's* copyright, not the *player's* personality rights. That
is fine for an informational stats showcase. Don't use these photos in ads or in anything that is
sold.

## Run locally

It is a static site with no build step: open `index.html` or serve the folder:

```bash
npx serve .
```

## Deploy

Drop the repo into Vercel, Netlify or GitHub Pages as a static site.

## Files

- `index.html`: page structure
- `styles.css`: design system (mint, teal, cream and bubble chips) and all components
- `roster.js`: teams, and Player Watch stats, honours and photo credits
- `artifacts.js`: Road to 2027 artifact artwork (SVG)
- `app.js`: game logic: packs, cards, trades, rewards, games, community and leaderboard

## Next steps

- Backend for accounts, inventory and an anti-fraud ledger for artifacts
- Mobile-money checkout (M-Pesa, Tigo Pesa, Airtel Money)
- Real-time chat and forums (e.g. WebSockets)
- Partner dashboard: list offers, scan voucher codes, get paid out to mobile money
- PSP integration (collections for packs, disbursements to partners on redemption)

## Partner portal

`portal.html` is an invite-only sketch for vetted partner businesses (demo invite `KILI-2027`, any 9-digit phone). Partners post offers that go to the Mashabiki team for review before they are pushed to fans, check fan voucher codes at the counter, and see sample results and mobile-money payouts. Everything is sample data kept in the browser; a real version needs the backend (invites, review queue, voucher ledger, payouts).

## Team console

`admin.html` is the Mashabiki staff side (demo staff code `TEAM-2027`, any 6-digit code). The team vets invite requests (including ones sent from the fan site's form) before sending an invite code, reviews partner offers with automatic checks (anything that sounds like luck or a lottery is blocked, since Mashabiki is skill-only), approves and pushes offers to chosen regions and audiences, asks for changes or rejects with a note the partner sees, pauses live offers, approves the Friday payout batch with fraud holds, and keeps an activity log. In the demo it shares browser storage with `portal.html` and `index.html`; a real version needs the backend, staff accounts with two-factor sign-in, and role permissions.

## Backend (Vercel functions + Neon Postgres)

The API lives in `api/` as Vercel Node functions; `api/_lib/` holds shared code and is not routed.

| Endpoint | What it does |
|---|---|
| `GET /api/health` | API is up and can reach the database |
| `POST /api/auth/start` `{ phone }` | Sends a 6-digit SMS code (3 per 10 minutes per phone, 5-minute expiry) |
| `POST /api/auth/verify` `{ phone, code }` | Signs in with an HttpOnly session cookie; creates the user on first login (5 wrong tries locks the code) |
| `GET /api/me` | Who is signed in: fan profile, partner memberships, staff role |
| `POST /api/me` `{ handle, team }` | Creates the fan profile and Fan ID (`MSB-XXXXXX`), +50 pts |
| `GET /api/handles?h=` | Is a username free? |
| `POST /api/auth/logout` | Ends the session |
| `POST /api/packs/open` `{ pack }` | Opens a `free` (one a day, resets at midnight in Tanzania), `starter`, `pro` or `legend` pack. The server rolls the cards, gives each the next claim number, saves them and adds points and Fan Credit |
| `GET /api/cards` | The signed-in fan's binder, and whether today's free pack is still there |
| `POST /api/credit/collect` | Moves Fan Credit earned from packs into the fan's level (+25 pts) |

Paid packs need mobile money, which isn't wired in yet. Until then, outside production a paid pack is recorded as a `test` payment so the flow can be tried; in production (or with `PAYMENTS=off`) paid packs are refused.

The full schema for fans, cards with claim numbers, packs, trades, partners, invites, offers, challenges, vouchers, payouts, clubs and the audit log is in `db/schema.sql`. Reference data (artifact designs, clubs) is in `db/seed.sql`.

### Set up Neon

1. In Vercel: **Storage → Create Database → Neon**, and connect it to this project. That adds `DATABASE_URL` for you. Use the pooled connection string.
2. In the Neon console, open the **SQL Editor** and run `db/schema.sql`, then `db/seed.sql`. Or, from your computer: `DATABASE_URL=... npm run db:migrate`.
3. In Vercel → Settings → Environment Variables, add the rest from `.env.example`:
   - `AUTH_SECRET`: a long random string (`openssl rand -hex 32`)
   - `SMS_PROVIDER=africastalking`, plus `AT_USERNAME`, `AT_API_KEY` and `AT_SENDER_ID` from Africa's Talking
4. Redeploy and open `/api/health`.

### Run locally

```bash
cp .env.example .env    # point DATABASE_URL at a local Postgres or a Neon dev branch
npm install
npm run db:migrate
npm run dev             # http://localhost:3000
npm test
```

`npm test` signs up test phones (`+25571998…`, `+25571999…`) and deletes everything they created afterwards, then rewinds each claim counter to just after the highest number a remaining card holds, so tests don't use up real claim numbers. Still, prefer a Neon dev branch for testing.

Locally, `SMS_PROVIDER=dev` with `OTP_DEV_ECHO=1` prints the code and returns it in the response, so no SMS is needed. Both are refused in production.
