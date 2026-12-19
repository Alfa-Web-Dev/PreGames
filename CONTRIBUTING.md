# Building a PreGames game (read this fully before writing code)

Goal of the repo: a big library of **polished, funny, proper 2D games**. Quality beats quantity.
Every game must feel like it came out of a real engine, not a code demo.

## Files you create (ONLY inside `games/<id>/`)
```
games/<id>/index.html   copy games/burger-babel/index.html, change <title>
games/<id>/game.js      the game (one IIFE, uses window.PG from ../../engine/engine.js)
games/<id>/meta.json    {"id","title","genre","blurb"}   (blurb = one funny sentence)
```
Do NOT edit engine/, tools/, index.html, README.md or other games. Do NOT run git. If you believe the
engine needs a change, say so in your final message instead.

## Reference implementations (read them first)
- `engine/engine.js` - the API: `PG.createGame`, `game.setScene`, `input` (keys, pointer, `confirm()`),
  `audio.sfx(name,pitch)` + `audio.music.start(song)`, `fx.burst/text/shake/flash`, `game.hitstop`,
  `PG.ui.text/panel/button/heart/star`, `PG.offscreen` (cache static art), `PG.save`, `PG.ease`, `PG.damp`.
- `games/pigeon-bombardier/game.js` (action, large) and `games/burger-babel/game.js` (puzzle/stacker).
  Match their level of polish and code structure.

## Quality bar (non-negotiable)
1. **Real game loop with real logic**: win/lose or scoring, escalating difficulty, a reason to retry. No toy demos.
2. **Game feel**: screen shake, hit-stop, particles, floating score text, squash/stretch or easing on key
   actions, sound effect on every meaningful event, looping music (`audio.music.start`).
3. **Visuals**: all art drawn in code (vector shapes, gradients) - no external image/audio files, no CDN.
   Cache heavy static backgrounds with `PG.offscreen`. Consistent palette, outlined text (`PG.ui.text` with stroke),
   a parallax or layered background, character/enemy designs with personality (faces, expressions, animation).
4. **Funny**: funny premise, funny enemy/NPC lines, funny game-over rank titles. Humour is part of the spec.
5. **Screens**: title screen (animated, PLAY button, short controls panel), HUD, game over panel with score,
   best (use `PG.save` with a unique key), stats and a funny rank, retry by Space / click / tap.
6. **Controls**: keyboard AND mouse/touch both work. Logical size 960x540 (engine scales it).
7. **Robust**: pause with P works automatically; never crash on rapid input; no NaN. Call
   `game.report('start')` when a run starts and `game.report('gameover',{score,best})` when it ends.
8. **Fair & fun**: telegraph hazards, forgiving hitboxes, first 10 seconds must teach by doing.
9. Frame-rate independent (use `dt` from `update(dt)`; the engine gives a fixed 1/60 step). Target < 8 ms/frame:
   avoid allocating in hot loops, cap particle counts.

## Verify before you finish (you MUST do all of these)
```
node --check games/<id>/game.js
node tools/smoke.js <id> 9000        # must print "ok", reach gameover at least once if the game can end
```
Then take screenshots with Playwright (already installed; `require('playwright')`, chromium, viewport 960x540,
`file:///home/claude/pregames/games/<id>/index.html`), at least: title screen, mid-gameplay (after sending real
key/mouse input for several seconds), and game-over. LOOK at them (Read the png) and fix visual bugs: overlapping
text, clipped art, unreadable HUD, empty-looking backgrounds. Write screenshots to your scratchpad, not the repo.
Google Fonts will 403 in the sandbox - ignore that, fonts fall back.

## Final message format (short)
`<id> | title | one-line description | controls | any known weaknesses`
