# Stadium Rush · realistic assets to download

Everything here is free. Mixamo needs a free Adobe account (https://www.mixamo.com).
Mixamo's terms allow its characters and animations in commercial games.

## 1. The players (character)

Mixamo has no footballer in a kit, so we pick an athletic character and I recolour its clothes
into each nation's kit in code. Choose a character whose **top and shorts are separate from
the skin** (short sleeves, bare arms and legs look best).

1. Open **Characters**, search `athlete`, `sport` or `soccer`, and pick a realistic (not cartoon)
   male character with a T-shirt and shorts. If you find two you like, download both, and I'll
   use one for the player and one for defenders.
2. Also download one realistic character to use as the **goalkeeper** (long sleeves are fine).
3. Export settings for each character:
   - Format: **FBX Binary (.fbx)**
   - Pose: **T-pose**
4. Name the files: `player.fbx`, `defender.fbx` (optional), `keeper.fbx`.

## 2. The moves (animations)

Select your **player** character first, so every move is fitted to it. For each move below:
search the term, open the clip that best matches the description, then **Download** with:

- Format: **FBX Binary (.fbx)**
- Skin: **Without Skin**
- Frames per second: **30**
- Keyframe reduction: **none**
- For anything that runs or moves forward, tick **In Place** (the game moves the player itself).

Mixamo's clip names change over time, so if a search term finds nothing, use the
"or try" term, and pick whatever looks closest. Save each file with the name in the first column.

| Save as | Search for (or try) | What it should look like | In Place |
|---|---|---|---|
| `run.fbx` | `running` (or `fast run`) | Steady, fast running loop | ✓ |
| `sprint.fbx` | `sprint` | Faster, leaning sprint loop (used with speed boosts) | ✓ |
| `dribble.fbx` | `soccer dribble` (or `dribble`) | Jogging with small ball touches | ✓ |
| `jump.fbx` | `running jump` (or `jump`) | Jump while running, landing back into a run | ✓ |
| `slide.fbx` | `running slide` (or `baseball slide`) | Feet-first slide along the ground | ✓ |
| `stumble.fbx` | `stumble` (or `trip`) | Losing balance after a tackle, recovering | ✓ |
| `skill.fbx` | `soccer trick` (or `spin`, `juke`) | A quick move to get past a defender | ✓ |
| `kick.fbx` | `soccer penalty kick` (or `soccer kick`) | Striking the ball hard | |
| `celebrate.fbx` | `victory` (or `cheering`, `celebration`) | Arms-up celebration at full time | |
| `idle.fbx` | `soccer idle` (or `idle`) | Standing, ready, light bounce (tunnel / menu) | |

Then select the **goalkeeper** character (or keep the player selected if you have only one) and download:

| Save as | Search for (or try) | What it should look like | In Place |
|---|---|---|---|
| `keeper_idle.fbx` | `goalkeeper idle` | Crouched, ready, arms out | |
| `keeper_dive.fbx` | `goalkeeper diving save` | Full-stretch dive to one side | |

And with the player character, for the **defenders**:

| Save as | Search for (or try) | What it should look like | In Place |
|---|---|---|---|
| `tackle.fbx` | `soccer tackle` (or `slide tackle`) | Sliding tackle from the side | |
| `defend.fbx` | `defensive idle` (or `boxing idle`) | Low, wide, ready-to-block stance | |

**18 files at most** (3 characters + 15 moves). If a move can't be found, skip it and tell me;
I'll keep my current animation for that one.

## 3. Send them to me

Easiest: on GitHub, open the repo `mxsafiri/shabiki`, switch to the branch
`claude/nifty-knuth-3la4h6`, go to `assets/rush/source/`, choose **Add file → Upload files**,
drop all the `.fbx` files in, and commit. (Each file must be under 25 MB, which Mixamo files are.)
Then tell me they're there.

I'll convert them into compressed web files (GLB), fit the kit colours, and keep the originals
out of the published site.

## What I'm fetching myself (Poly Haven, CC0)

- Grass textures with real blade detail (colour, roughness and bump maps)
- A night-sky light map so the players and ball reflect a real stadium-at-night light
- Concrete and metal for the stands


## Status (converted and in the game)

- `player.glb` (Bryce) and `defender.glb` (Shannon) and `anims.glb` (16 clips) are in `assets/rush/`.
  Shannon plays both the defenders and the keeper (in the keeper kit); David (`keeper.fbx`) is no longer used.
- Every player has a shirt number on the upper back (a decal on the upper-spine bone).
- `games/stadium-rush/src/render/characters.mjs` loads them, recolours the kit per nation (flat flag colours replace
  the shirt and shorts textures) and maps game moves to clips. If loading fails, the built-in figures are used.
- Budget phones (quality tier 0) use the realistic runner only; defenders, keepers and opponents stay lightweight.
- The source FBX files and their extracted texture folders are git-ignored and never deployed.
- Re-run `node scripts/convert-rush-assets.mjs` after replacing any file in `assets/rush/source/`.
