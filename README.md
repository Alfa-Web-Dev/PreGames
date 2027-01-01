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
<!--GAMES_START-->
| id | game | genre |
|----|------|-------|
| `burger-babel` | Burger Babel - Stack the wobbliest burger for very strange customers. Do not lean. | stacker |
| `cat-heist` | Cat Heist - A ninja cat burgles a mansion for one legendary tuna, past sleepy dogs, a murderous vacuum and a parrot with no loyalty. | stealth |
| `cheese-chase` | Cheese Chase - Pac-Man style chase in a tilted 3D cheese factory. A mouse eats every crumb while four cats with different AI hunt it. Grab Mega Cheese to turn the tables, hit the tunnels, and survive a new procedural maze every level. | maze chase |
| `cow-snatchers` | Cow Snatchers - Fly a saucer over a moonlit farm and tractor-beam the herd before time runs out. Dodge shotgun farmers, dogs and army missiles, beat the Combine Harvester boss, and upgrade your UFO between nights. | UFO abduction action |
| `fridge-fight` | Fridge Fight - Sir Cheddar climbs the fridge, fighting angry leftovers with a deck of cheese puns. Build your deck, upgrade at rest stops, beat the Freezer Beast. | card battler |
| `fruit-fiasco` | Fruit Fiasco - Match-3 with chaos: swap panicky fruit on a tilted table, build striped, blast and rainbow specials, crack ice, smash crates, stop spreading goo, and survive the Gremlin. 20 goal-based levels with stars. | match-3 |
| `gnome-defense` | Gnome Defense - Garden gnomes, a flamingo sniper and angry beehives defend the Prize Tomato from snails, raccoons in trenchcoats and one extremely rude goose. | tower-defense |
| `gnome-sweet-gnome` | Gnome Sweet Gnome - Garden gnomes, a sniper flamingo and one exploding gnome defend the Prize Tomato from squirrels, snails, crows and a very rude raccoon king. | tower defense |
| `grandma-drift` | Grandma Drift - Grandma delivers hot pies across town in a wood-panel wagon. Handbrake-drift the corners, flatten cones, outrun the Neighborhood Watch golf carts. | racing |
| `gutterball-gang` | Gutterball Gang - Real 10-frame bowling with physics pins, hook spin, oil slicks, rubber-duck bumpers and a flaming ball after strikes. Beat Granny Gertrude, Tony the Tortoise and Count Spareula in a 3-match tournament. | bowling |
| `hamster-hell` | Hamster Hell - A hamster in a space-ball fights the household: Roomba Prime, the Toaster Overlord and one extremely fluffy cat. Weave through crumbs, graze, bomb, survive. | bullet-hell |
| `hamster-putt` | Hamster Putt-Putt - Crazy mini-golf where the ball is a hamster. 9 holes with windmills, sliding blocks, bumpers, sand, ice and moats, pseudo-3D walls, par, aces and silly rank titles. | mini golf |
| `jelly-jump` | Jelly Jump - A wobbly jelly with a huge ego bounces up the candy-kitchen tower to escape a very clean, very angry sponge. | platformer |
| `koala-cannon` | Koala Cannon - Fire koalas from a cannon to smash the wooden, stone, glass and TNT fortresses of the Rude Possums. Real block physics, four koala abilities, 12 levels with stars, and a pseudo-3D outback. | physics destruction |
| `llama-blaster` | Llama Blaster - One heroic llama, one barn, and a truly unreasonable number of angry garden gnomes. Spit happens. | arena shooter |
| `meatball-mania` | Meatball Mania - Italian-restaurant pinball with a meatball that has googly eyes. Pepperoni bumpers, mushroom targets, a pizza oven multiball and Nonna's jackpot. | pinball |
| `mole-mayhem` | Mole Mayhem - Defend your garden from helmet moles, bomb moles and the Mole King with a giant mallet. Don't whack Granny. Perspective lawn, combos, power-ups and boss waves. | whack-a-mole |
| `mop-knight` | Mop Knight - Turn-based roguelike in an angled 3D dungeon. A janitor with a mop descends ten floors of procedural rooms, fights rats, slimes, archers and ogres, finds plungers, bombs and bucket helmets, and mops up the Dust Bunny King. | roguelike dungeon crawler |
| `nugget-run` | Nugget Run - A chicken nugget flees a hangry giant chef down a pseudo-3D kitchen counter. Switch lanes, jump butter, slide under pans, grab fries, unlock upgrades. | endless runner |
| `penguin-rocket` | Penguin Rocket - A penguin with a pathetic homemade launcher and a very big dream: the Moon. Upgrade, bounce off whales, avoid seagulls. | launcher |
| `pigeon-bombardier` | Pigeon Bombardier - Fly over the city and rain justice on the public. Combos, karma, flying shoes. | arcade |
| `pillow-fight` | Pillow Fight Club - Punch-Out style pillow fighting. Read each opponent's tells, dodge or block, counter, and build stars for a super smash. Six absurd champions from Pete the Pigeon to the Golden Goose. | boxing boss-rush |
| `pinata-party` | Pinata Party - Perspective brick-breaker at a fiesta: bounce candy balls off a sombrero to smash piñatas, catch falling power-ups (multiball, fireball, confetti lasers) and beat Don Piñata, the boss every 5th level. | breakout |
| `reel-pelican` | Reel Pelican - A grumpy pelican fishes to pay rent to a landlord seagull. Dive, dodge jellyfish and sharks, fill the net, sell, upgrade. Miss the rent and you're evicted. | fishing |
| `saloon-showdown` | Saloon Showdown - Sheriff Cluck defends a pseudo-3D Wild West street from raccoon outlaws. Shoot the bandits before they draw, spare the mayor and granny, blow up TNT barrels, use Dead Eye slow-mo and beat the Big Bad Rooster. | western gallery shooter |
| `sheep-golf` | Sheep Golf - Mini-golf where the ball is a very reluctant sheep. 9 holes of windmills, bumpers, teleporters, sliding doors and water. Baa-dies and Bogbaas. | golf |
| `slippery-seal` | Slippery Seal - Sheldon the Seal can't stop sliding. Plan your slides across an angled ice slab, eat every fish, dodge water holes and reach the igloo. 30 solver-verified levels, undo, hints and a penguin who is no help. | ice-sliding puzzle |
| `sushi-sprint` | Sushi Sprint - Serve the right sushi to a penguin, a samurai and a katana grandma on the beat. Do NOT serve the wasabi bomb. | rhythm |
| `taco-truck` | Taco Truck Tuesday - Run a taco truck for a crowd of dinosaurs, pigeons, ghosts and one very picky granny. Grill the meat (don't burn it), build exact orders, shoo the raccoon, pay rent and upgrade your truck. | time-management cooking |
| `turbo-raccoon` | Turbo Raccoon - Outrun-style pseudo-3D racer: a raccoon on a scooter delivers a stolen pizza across 5 stages. Beat the clock, dodge traffic, grab pepperoni, keep the slices alive. | racing |

**30 games**
<!--GAMES_END-->
