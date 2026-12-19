# PreGames

Polished, funny, self-contained 2D games. Quality over quantity. Each game is built on a shared
mini-engine (`engine/engine.js`) so they all have the same game feel: fixed-timestep loop, HiDPI
canvas, unified keyboard/mouse/touch input, WebAudio synth sound + music, particles, screen shake,
hit-stop, pause (P), mute (M), fullscreen (F).

## Run / test
Open `index.html` (launcher) or any `games/<id>/index.html` in a browser. No build step.

```
node tools/smoke.js            # headless crash test for every game
node tools/smoke.js <game-id>  # one game
```

## Layout
```
engine/engine.js        shared mini-engine (window.PG)
games/<id>/index.html   entry point of a game
games/<id>/game.js      the game
tools/smoke.js          headless smoke test
```

## Gaming Hub integration
Every game can be embedded with an `<iframe src="games/<id>/index.html">`. Games send
`window.parent.postMessage({source:'pregames', game:<id>, event:'ready'|'start'|'gameover', ...})`,
`gameover` includes `score` and `best`.

## Games
| id | game |
|----|------|
| `pigeon-bombardier` | Fly over the city and rain justice on the public |
| `burger-babel` | Stack a wobbly burger tower for very strange customers |
