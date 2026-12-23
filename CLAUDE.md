# PreGames - standing requirements from the owner (ALWAYS follow)

The owner's words, summarised. These apply to every session working in this repo.

## Mission
- This repo must become a library of **~200 quality games**. **Quality has priority over quantity.**
- **Only games** - no game website, no portals. The simple root `index.html` launcher exists ONLY so the owner can test games.
- The owner is also building a separate **"Gaming Hub"** site (goal: 1000 games). Every game made here will be integrated
  into that hub later, so each game must be **self-contained** (`games/<id>/`) + shared `engine/`, and must run inside an iframe.
  Games report to the parent via `game.report('start' | 'gameover', {score,best})` (already built into the engine).

## Quality bar
- Must feel like it was developed **inside a real game engine**: professional, polished, with real game **logic** (rules, win/lose,
  progression, difficulty curve, upgrades etc. where it fits). No toy demos.
- **Funny** games (funny premise, characters, lines, rank titles). 2D or 3D both allowed (2D canvas is the default; 3D only if it can be done at high quality).
- Game feel: juice (shake, hit-stop, particles, floating text), sound effects + music (WebAudio synth, no files), animated title screen, HUD,
  game over with score/best/rank, keyboard + mouse/touch.
- Everything drawn in code. No external assets / CDNs.
- Full checklist: see `CONTRIBUTING.md`.

## Visual style (owner feedback, ALWAYS follow)
- Owner liked Turbo Raccoon: games are 2D canvas but **must give a 3D feel**. All future games: stay 2D code-drawn, but add depth:
  pseudo-3D / perspective projection (road, lanes, tunnels), parallax layers, scaling sprites by distance, soft drop shadows, rim/gradient
  lighting, camera tilt/zoom/shake, fog/haze, 2.5D isometric or angled-top-down views, thick outlines + highlights on objects.
  Avoid flat, purely-2D looking screens.

## Workflow rules
- Build **one game at a time**, then verify, then push. The owner says "next" for the next game.
- **Write games directly yourself.** Do NOT delegate games to sub-agents: they exhaust the usage limit and leave half-written
  stubs (this happened repeatedly). Only list games that have `game.js` (build-index already enforces this).
- Before pushing every game: `node --check`, `node tools/smoke.js <id> 9000`, a Playwright screenshot of title + gameplay that you
  actually LOOK at, and play-test with a bot when difficulty is in doubt (fix unfair generation / tuning, not only crashes).
- Add `games/<id>/meta.json`, run `node tools/build-index.js` (updates launcher + README), commit, push to `main`.
- Commit messages end with the attribution lines the session gives (Co-Authored-By / Claude-Session).
- Reply to the owner in short **Hinglish**, honest about weaknesses (what was not tested by hand), no long recaps.

## Existing games (keep variety - next ideas must differ in genre)
turbo-raccoon (pseudo-3D racer), reel-pelican (fishing), fridge-fight (card battler), meatball-mania (pinball), pigeon-bombardier (arcade bomber), burger-babel (stacker), llama-blaster (twin-stick), sushi-sprint (rhythm),
cat-heist (stealth), jelly-jump (vertical platformer), penguin-rocket (launch + upgrades).
Backlog: grandma-drift (top-down drifting), wobbly-chef (physics), plus new genres: tower defense, match-3 with chaos,
fishing, boss-rush, bullet hell, racing, golf, card battler, farming, whack-a-mole, pinball, koala-cannon, etc.
