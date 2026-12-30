# Social media session: brief

Paste this as the first message of a new Claude session on the repo `mxsafiri/shabiki`.

---

You're making Mashabiki's social media content: Instagram feed posts, stories and reels. Mashabiki (mashabiki.app) is a football fan app for Tanzania: fans pick a Ligi Kuu club or a nation, play skill games (Stadium Rush, Spot Kick, Match Day), collect cards and climb the fan table.

**Start by reading the design system:** https://claude.ai/artifact/Q25LsHiQzJHfwHiV3bSPU7 (its README first). It holds the colours, fonts, logo rules, voice, legal rules, the six templates (story poster, feed post, result card, card drop, motion kit, button) and 20 post ideas. Follow it exactly.

**What's in the repo for you:**
- `brand-kit/`: logos (SVG and PNG), fonts (Unbounded, Inter), card art, brand sheet.
- `brand-kit/social/`: high-res game stills and the first Match Day story video.
- `scripts/social/capture.js`: captures game footage or stills frame by frame (`match`, `rush`, `penalty`). Needs `node scripts/dev.js` running on port 3000.
- `scripts/social/story.mjs`: turns a scene script (`scripts/social/stories/*.json`) plus footage into a story video in the landing-page intro style. `--still <t> out.png` renders one frame as a poster.

**The job:** make the first 20 posts from the design system's list. For each: the image or video file (1080 × 1920 stories, 1080 × 1350 feed, 1080 × 1080 square), plus a caption in Swahili and English with 3–5 hashtags. Put the finished files in `social/` with a short index of what each one is for, and show me drafts in batches of five.

**Hard rules:** no real players, faces or names; no club crests, official kits or CAF/AFCON/TFF/league logos (clubs appear by name with the neutral stripe flags); no betting words; Fan Credit is never money.
