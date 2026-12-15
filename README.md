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
| `POST /api/auth/password` `{ mode: "signup", handle, password, team }` | Fans sign up with a unique username and a password (8+ characters, scrypt-hashed). Creates the account and Fan ID, +50 pts, and signs in. 20 new accounts per network per hour |
| `POST /api/auth/password` `{ mode: "login", handle, password }` | Signs in. 10 wrong passwords lock that username for 15 minutes; 30 wrong passwords from one network block it for 15 minutes |
| `GET /api/auth/countries` | Countries fans can sign up from (with dialling codes) and which code channels are working |
| `POST /api/auth/start` `{ country, phone, channel? }` | Sends a 6-digit code by WhatsApp, or by SMS if asked, if WhatsApp isn't set up, or if the WhatsApp send fails. 3 per 10 minutes per phone, 20 per hour per network, 5-minute expiry |
| `POST /api/auth/verify` `{ country, phone, code }` | Signs in with an HttpOnly session cookie; creates the user on first login. Any code sent in the last few minutes works; 5 wrong tries locks them |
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
   - WhatsApp codes (see below): `WHATSAPP_PROVIDER=meta`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE`
   - SMS fallback: `SMS_PROVIDER=africastalking`, plus `AT_USERNAME`, `AT_API_KEY` and `AT_SENDER_ID` from Africa's Talking
4. Redeploy and open `/api/health`.

### Fan sign-in today: username and password

Fans currently sign up with a username and password, so no SMS or WhatsApp setup is needed to launch.
Passwords can't be reset yet; adding a phone or email to an account for recovery is the next step.
The phone-code endpoints below stay in place for when WhatsApp or SMS codes are switched on.

### Set up WhatsApp sign-in codes (Meta)

Fans get their sign-in code on WhatsApp; SMS is the fallback ("Send by SMS instead" appears after 30 seconds, and the server switches to SMS on its own if the WhatsApp send fails).

1. Create a Meta Business account at business.facebook.com and start **Business verification** (Settings → Security Center). It can take a few days to two weeks, so start early.
2. At developers.facebook.com, create an app of type **Business** and add the **WhatsApp** product. Add a phone number for Mashabiki. It must not be in use on the normal WhatsApp app. Copy its **Phone number ID** into `WHATSAPP_PHONE_NUMBER_ID`.
3. In Business Settings → Users → **System users**, add one, give it the app and the WhatsApp account with full control, and generate a token with `whatsapp_business_messaging` and `whatsapp_business_management`. Put it in `WHATSAPP_TOKEN`. Tokens from the API Setup page expire after 24 hours, so don't use those in production.
4. In WhatsApp Manager → **Message templates**, create a template in the **Authentication** category, named e.g. `mashabiki_login`, language English, with the **Copy code** button and "Add expiry time" set to 5 minutes. Put its name in `WHATSAPP_TEMPLATE`. Approval is usually quick.
5. Add a payment method in WhatsApp Manager. Meta charges per authentication message by the fan's country (about $0.004–0.007 in most of Africa; check Meta's rate card). Some countries, such as Nigeria, Egypt and South Africa, charge a higher "authentication-international" rate when the business is registered in another country.
6. Set `WHATSAPP_PROVIDER=meta` and redeploy.

Fans can sign up from the countries in `PHONE_COUNTRIES` (default list in `api/_lib/phone.js`). Numbers are stored in international format (`+254712345678`).

### Run locally

```bash
cp .env.example .env    # point DATABASE_URL at a local Postgres or a Neon dev branch
npm install
npm run db:migrate
npm run dev             # http://localhost:3000
npm test
```

`npm test` signs up test phones (`+25571998…`, `+25571999…`) and deletes everything they created afterwards, then rewinds each claim counter to just after the highest number a remaining card holds, so tests don't use up real claim numbers. Still, prefer a Neon dev branch for testing.

Locally, `WHATSAPP_PROVIDER=dev` and `SMS_PROVIDER=dev` print the code in the terminal, and `OTP_DEV_ECHO=1` also returns it in the response, so no message is needed. All three are refused in production.

## Stadium Rush (3D game)

A Three.js football runner at `/games/stadium-rush/`, linked from the Play section.

- **Code:** `games/stadium-rush/src/` (bundled by `scripts/bundle-game.js` into `public/games/stadium-rush/game.js` at build time; `npm run dev` bundles on request).
- **Fair scores:** `src/shared/sim.mjs` is a deterministic 60 Hz simulation. The browser records only the player's inputs; the server replays them (`api/_lib/rush.js`) and stores the official score. A run can't be submitted sooner than 90 seconds after it started.
- **National battles:** `POST /api/rush/queue` matches two nations (4 v 4, or equal sides after 20 s), every player gets the same course seed and kick-off time, and positions are shared through `POST /api/rush/live` about 4 times a second. Team score = sum of verified scores.
- **Fan Credit:** policies live in `POLICIES` in `api/_lib/rush.js` (daily limits, one audit row per award in `rush_rewards`). FC goes to `fans.pending_fc` and is collected as before.
- **Nations:** `src/shared/nations.mjs` (used by the game and the server).
- **Database:** the `rush_*` tables in `db/schema.sql` — run `npm run db:migrate` once on each database.
- **Tests:** `tests/rush.test.js`.

## Postcards (shareable packs)

Every artifact card's QR code is real: it encodes `https://<site>/p/<artifact-id>` and opens the
postcard page for that artifact's country. Tapping the QR on a card opens it too, and the pack reveal
has a "Postcard from …" button.

- `postcards/` — the page (`/p/:id` is rewritten to `/postcards/` in `vercel.json`).
  `places.js` holds the places, facts and travel tips for each artifact.
- `postcards/story.js` — draws a 1080×1920 PNG story (pack-style sunburst, rosette lining, perforated
  stamp, postmark and QR) that fans share with the phone's share sheet, or save.
- `assets/places/` — free-licence photos from Wikimedia Commons, resized to 1280 px, with
  `credits.json` (author, licence, source page). Credits show on each postcard and on the page.
- `vendor/qrcode.js` — qrcode-generator (MIT).
