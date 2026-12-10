# Shabiki: Super Fan Portal

Interactive landing page for **Shabiki**, the gamified home for proving you're a real super fan.

Fans claim baseball-card style **artifacts**, collect and trade them, and cash them in against
real **cash prize pools** and **brand rewards** (jerseys, match tickets, hotel stays). Packs start at **TZS 500**.

## What's on the page

| Section | What you can do (demo) |
| --- | --- |
| Hero | Animated phone mockup and holographic cards; claim a free pack |
| Packs | Free daily, Starter (TZS 500), Pro (TZS 2,000) and Legend (TZS 5,000) packs with drop odds, plus a rip-open animation |
| Collection | Binder with rarity filters, 3D tilt, flip-to-stats cards and listing for trade |
| Trade floor | Accept swap offers from other fans; listed cards get offers |
| Win | Weekly cash pool with countdown (stake artifacts for entries) and brand rewards that unlock as you collect |
| Play | Timed daily quiz, word scramble and memory match, all earning points |
| Fan clubs | Join clubs, follow players, vote on forum threads and chat live |
| Leaderboard | Super Fan of the Week podium that updates with your points |
| Waitlist | Phone-number signup |

All state (wallet, points, cards, clubs) is kept in `localStorage`. There is no backend yet, and
payments, the chat and other fans are simulated. Team and player names are fictional placeholders.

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
- `app.js`: game logic: packs, cards, trades, rewards, games, community and leaderboard

## Next steps

- Backend for accounts, inventory and an anti-fraud ledger for artifacts
- Mobile-money checkout (M-Pesa, Tigo Pesa, Airtel Money)
- Real-time chat and forums (e.g. WebSockets)
- Partner brand dashboard for reward pools
