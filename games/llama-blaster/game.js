/* LLAMA BLASTER  -  PreGames
 * A heroic llama defends the barn from gnomes, lawnmowers, scarecrows, pitchforks and a giant chicken.
 * Controls: WASD / arrows move, mouse aims, click = spit, HOLD = charge a MEGA-LOOGIE (release to fire),
 *           Space / Shift = dash roll.  Keyboard-only: J = spit.  Touch: left half = move (auto-fire), right half = aim + fire.
 * P pause, M mute, F fullscreen.
 */
(function () {
  'use strict';

  const W = 960, H = 540;
  const AX0 = 40, AX1 = 920, AY0 = 138, AY1 = 492; // arena bounds (llama centre)
  const TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'llama-blaster', title: 'Llama Blaster', width: W, height: H, bg: '#4e8a3a' });
  const fx = game.fx, audio = game.audio, input = game.input;
  const PTR = input.pointer;

  /* ------------------------------------------------------------------ */
  /* Static art (rendered once)                                          */
  /* ------------------------------------------------------------------ */
  function circ(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function ell(c, x, y, rx, ry, col, rot) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); c.fill(); }

  const skyArt = PG.offscreen(W, 150, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 150);
    g.addColorStop(0, '#59b8ff'); g.addColorStop(0.7, '#bfe8ff'); g.addColorStop(1, '#fff0c9');
    c.fillStyle = g; c.fillRect(0, 0, W, 150);
    const sg = c.createRadialGradient(170, 74, 4, 170, 74, 130);
    sg.addColorStop(0, 'rgba(255,248,200,1)'); sg.addColorStop(0.3, 'rgba(255,236,160,0.7)'); sg.addColorStop(1, 'rgba(255,236,160,0)');
    c.fillStyle = sg; c.fillRect(0, 0, 400, 150);
    circ(c, 170, 74, 24, '#fff6b8');
  }, 1);

  const hillsArt = PG.offscreen(W + 80, 150, (c, w, h) => {
    const layer = (base, amp, f1, f2, col, ph) => {
      c.fillStyle = col; c.beginPath(); c.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) c.lineTo(x, base - Math.sin(x * f1 + ph) * amp - Math.sin(x * f2 + ph * 2) * amp * 0.45);
      c.lineTo(w, h); c.closePath(); c.fill();
    };
    layer(92, 16, 0.006, 0.017, '#9bd67a', 0.5);
    layer(112, 12, 0.009, 0.021, '#7fc15f', 2.4);
    // distant trees
    const r = PG.seeded(7);
    for (let i = 0; i < 26; i++) { const x = r() * w, y = 104 + r() * 10; circ(c, x, y, 7 + r() * 5, '#5fa148'); circ(c, x - 2, y - 2, 4 + r() * 3, '#74b85a'); }
  }, 1);

  const farmArt = PG.offscreen(W + 40, 150, (c, w, h) => {
    const ox = 20;
    // back fence
    c.fillStyle = '#c9a26b';
    c.fillRect(0, 108, w, 5); c.fillRect(0, 120, w, 5);
    for (let x = 6; x < w; x += 34) { c.fillStyle = '#b48650'; PG.ui.roundRect(c, x, 98, 9, 34, 3); c.fill(); c.fillStyle = '#d4b07a'; c.fillRect(x + 1, 100, 3, 30); }
    // silo
    const sx = ox + 262;
    const sg = c.createLinearGradient(sx, 0, sx + 56, 0); sg.addColorStop(0, '#9fb0bd'); sg.addColorStop(0.45, '#d2dde5'); sg.addColorStop(1, '#8499a8');
    c.fillStyle = sg; c.fillRect(sx, 30, 56, 98);
    c.fillStyle = '#7e91a0'; c.beginPath(); c.ellipse(sx + 28, 30, 28, 18, 0, Math.PI, TAU); c.fill();
    c.fillStyle = 'rgba(60,80,95,0.35)'; for (let y = 48; y < 124; y += 18) c.fillRect(sx, y, 56, 3);
    c.fillStyle = '#5c6f7d'; c.fillRect(sx + 24, 4, 8, 12);
    // barn
    const bx = ox + 340, bw = 280;
    c.fillStyle = '#7a1f1c'; c.beginPath(); c.moveTo(bx - 16, 52); c.lineTo(bx + bw / 2, -2); c.lineTo(bx + bw + 16, 52); c.lineTo(bx + bw + 6, 60); c.lineTo(bx + bw / 2, 12); c.lineTo(bx - 6, 60); c.closePath(); c.fill();
    c.fillStyle = '#b5302a'; c.beginPath(); c.moveTo(bx, 56); c.lineTo(bx + bw / 2, 8); c.lineTo(bx + bw, 56); c.lineTo(bx + bw, 128); c.lineTo(bx, 128); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(70,10,10,0.3)'; c.lineWidth = 2;
    for (let x = bx + 14; x < bx + bw; x += 14) { c.beginPath(); c.moveTo(x, 56 + Math.abs(x - bx - bw / 2) * -0.0 + 4); c.lineTo(x, 128); c.stroke(); }
    c.fillStyle = '#b5302a'; c.beginPath(); c.moveTo(bx + bw / 2 - 40, 32); c.lineTo(bx + bw / 2, 10); c.lineTo(bx + bw / 2 + 40, 32); c.closePath(); c.fill();
    // hayloft door
    c.fillStyle = '#4a1210'; c.fillRect(bx + bw / 2 - 20, 34, 40, 34);
    c.fillStyle = '#e2b94a'; c.fillRect(bx + bw / 2 - 18, 52, 36, 16);
    c.strokeStyle = '#f7efe2'; c.lineWidth = 4; c.strokeRect(bx + bw / 2 - 20, 34, 40, 34);
    c.beginPath(); c.moveTo(bx + bw / 2 - 20, 34); c.lineTo(bx + bw / 2 + 20, 68); c.moveTo(bx + bw / 2 + 20, 34); c.lineTo(bx + bw / 2 - 20, 68); c.stroke();
    // main doors
    c.fillStyle = '#8f2620'; c.fillRect(bx + bw / 2 - 52, 76, 104, 52);
    c.fillStyle = '#6b1a16'; c.fillRect(bx + bw / 2 - 1.5, 76, 3, 52);
    c.strokeStyle = '#f7efe2'; c.lineWidth = 5; c.strokeRect(bx + bw / 2 - 52, 76, 104, 52);
    c.lineWidth = 4; c.beginPath(); c.moveTo(bx + bw / 2 - 52, 76); c.lineTo(bx + bw / 2, 128); c.moveTo(bx + bw / 2, 76); c.lineTo(bx + bw / 2 - 52, 128);
    c.moveTo(bx + bw / 2 + 52, 76); c.lineTo(bx + bw / 2, 128); c.moveTo(bx + bw / 2, 76); c.lineTo(bx + bw / 2 + 52, 128); c.stroke();
    // trim + sign
    c.fillStyle = '#f7efe2'; c.fillRect(bx, 124, bw, 5); c.fillRect(bx, 54, 3, 74); c.fillRect(bx + bw - 3, 54, 3, 74);
    c.save(); c.translate(bx + 40, 94); c.rotate(-0.05);
    c.fillStyle = '#d9b77c'; PG.ui.roundRect(c, -30, -16, 60, 32, 4); c.fill(); c.strokeStyle = '#7b5a2c'; c.lineWidth = 2; c.stroke();
    PG.ui.text(c, 'NO', 0, -6, { size: 11, color: '#5b3a14', weight: 700 }); PG.ui.text(c, 'GNOMES', 0, 7, { size: 11, color: '#5b3a14', weight: 700 });
    c.restore();
    circ(c, bx + bw - 44, 98, 11, '#f7efe2'); circ(c, bx + bw - 44, 98, 8, '#e2b94a');
    // windmill tower
    const wx = ox + 800;
    c.fillStyle = '#e9dcc3'; c.beginPath(); c.moveTo(wx - 24, 128); c.lineTo(wx - 12, 54); c.lineTo(wx + 12, 54); c.lineTo(wx + 24, 128); c.closePath(); c.fill();
    c.fillStyle = '#cdbd9d'; c.beginPath(); c.moveTo(wx + 8, 54); c.lineTo(wx + 12, 54); c.lineTo(wx + 24, 128); c.lineTo(wx + 10, 128); c.closePath(); c.fill();
    c.fillStyle = '#b5302a'; c.beginPath(); c.moveTo(wx - 17, 56); c.lineTo(wx, 36); c.lineTo(wx + 17, 56); c.closePath(); c.fill();
    c.fillStyle = '#5b3a2a'; c.fillRect(wx - 5, 100, 10, 28);
    // tractor tyre pile / hay bale decor in front of fence
    const bale = (x, y) => { c.fillStyle = '#e2c25a'; PG.ui.roundRect(c, x, y, 34, 24, 6); c.fill(); c.strokeStyle = '#b08d2a'; c.lineWidth = 1.5; for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(x + i * 7, y + 3); c.lineTo(x + i * 7 - 2, y + 22); c.stroke(); } c.fillStyle = '#7b5a2c'; c.fillRect(x + 8, y + 9, 18, 2.5); };
    bale(ox + 60, 108); bale(ox + 94, 108); bale(ox + 77, 86); bale(ox + 700, 108); bale(ox + 150, 112);
  }, 1);
  const WINDMILL = { x: 820 - 0, y: 36 }; // hub position in screen space (farm art x offset -20 + 20 + 800)

  const groundArt = PG.offscreen(W, H, (c) => {
    const r = PG.seeded(42);
    const g = c.createLinearGradient(0, 128, 0, H);
    g.addColorStop(0, '#6dae49'); g.addColorStop(1, '#4e8a3a');
    c.fillStyle = g; c.fillRect(0, 126, W, H - 126);
    for (let x = 0; x < W; x += 96) { c.fillStyle = 'rgba(255,255,255,0.045)'; c.fillRect(x, 126, 48, H - 126); }
    // dirt arena
    const dg = c.createRadialGradient(480, 318, 40, 480, 318, 400);
    dg.addColorStop(0, '#c99b63'); dg.addColorStop(0.7, '#b98a54'); dg.addColorStop(1, '#a87a48');
    c.fillStyle = dg; c.beginPath(); c.ellipse(480, 318, 430, 190, 0, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(80,50,20,0.35)'; c.lineWidth = 5; c.beginPath(); c.ellipse(480, 318, 430, 190, 0, 0, TAU); c.stroke();
    c.strokeStyle = 'rgba(255,230,180,0.18)'; c.lineWidth = 2; c.beginPath(); c.ellipse(480, 318, 300, 120, 0, 0, TAU); c.stroke();
    for (let i = 0; i < 260; i++) { const a = r() * TAU, d = Math.sqrt(r()); const x = 480 + Math.cos(a) * 420 * d, y = 318 + Math.sin(a) * 182 * d; circ(c, x, y, 0.8 + r() * 2, r() < 0.5 ? 'rgba(90,60,30,0.28)' : 'rgba(255,225,170,0.22)'); }
    // hoof prints
    c.fillStyle = 'rgba(90,60,30,0.3)';
    for (let i = 0; i < 18; i++) { const x = 160 + r() * 640, y = 190 + r() * 250; c.save(); c.translate(x, y); c.rotate(r() * TAU); c.beginPath(); c.arc(-3, 0, 2.6, 0, TAU); c.arc(3, 0, 2.6, 0, TAU); c.fill(); c.restore(); }
    // mud puddle
    ell(c, 200, 440, 54, 15, 'rgba(70,45,25,0.55)'); ell(c, 198, 437, 46, 11, 'rgba(120,150,170,0.55)'); ell(c, 188, 434, 14, 3, 'rgba(255,255,255,0.35)');
    // grass tufts + flowers outside / inside
    for (let i = 0; i < 90; i++) {
      const x = r() * W, y = 132 + r() * (H - 132);
      const inDirt = Math.pow((x - 480) / 430, 2) + Math.pow((y - 318) / 190, 2) < 1;
      if (inDirt && r() < 0.8) continue;
      c.strokeStyle = inDirt ? '#6aa84a' : '#3f7a2e'; c.lineWidth = 1.6; c.lineCap = 'round';
      for (let k = -1; k <= 1; k++) { c.beginPath(); c.moveTo(x + k * 3, y); c.lineTo(x + k * 5, y - 7 - r() * 3); c.stroke(); }
      if (r() < 0.25) { const col = pick(['#fff', '#ffd166', '#ff8fab', '#b39ddb']); circ(c, x + 6, y - 3, 2.2, col); circ(c, x + 6, y - 3, 0.9, '#f57f17'); }
    }
    // side fence posts (left/right)
    const post = (x, y) => { c.fillStyle = 'rgba(0,0,0,0.2)'; ell(c, x + 4, y + 26, 10, 3.5, 'rgba(0,0,0,0.2)'); c.fillStyle = '#b48650'; PG.ui.roundRect(c, x - 5, y - 4, 11, 32, 3); c.fill(); c.fillStyle = '#d4b07a'; c.fillRect(x - 3, y - 2, 3, 28); };
    for (let y = 140; y < 500; y += 46) { post(18, y); post(942, y); }
    c.fillStyle = '#c9a26b';
    for (let y = 140; y < 500; y += 46) { c.fillRect(14, y + 4, 8, 46 - 6); c.fillRect(938, y + 4, 8, 46 - 6); }
    for (let y = 140; y < 500; y += 46) { post(18, y); post(942, y); }
  }, 1.5);

  const fgArt = PG.offscreen(W, 60, (c) => {
    const r = PG.seeded(9);
    c.fillStyle = '#c9a26b'; c.fillRect(0, 18, W, 6); c.fillRect(0, 32, W, 6);
    for (let x = 6; x < W; x += 40) { c.fillStyle = '#b48650'; PG.ui.roundRect(c, x, 8, 11, 44, 3); c.fill(); c.fillStyle = '#d4b07a'; c.fillRect(x + 2, 10, 3, 40); }
    c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(0, 24, W, 3); c.fillRect(0, 38, W, 3);
    for (let i = 0; i < 40; i++) {
      const x = r() * W, y = 46 + r() * 12;
      c.strokeStyle = '#3d7a2a'; c.lineWidth = 2; c.lineCap = 'round';
      for (let k = -1; k <= 1; k++) { c.beginPath(); c.moveTo(x + k * 3, y + 6); c.lineTo(x + k * 6, y - 8 - r() * 6); c.stroke(); }
    }
  }, 1);

  const vignetteArt = PG.offscreen(W, H, (c) => {
    const g = c.createRadialGradient(W / 2, H / 2, 240, W / 2, H / 2, 620);
    g.addColorStop(0, 'rgba(10,20,10,0)'); g.addColorStop(1, 'rgba(10,20,10,0.42)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }, 1);

  /* ------------------------------------------------------------------ */
  /* Definitions                                                         */
  /* ------------------------------------------------------------------ */
  const DEF = {
    gnome: { name: 'Gnome', r: 15, hp: 2, speed: 78, pts: 100, cost: 1, col: '#e63946' },
    pitch: { name: 'Pitchfork', r: 12, hp: 1, speed: 170, pts: 60, cost: 0.6, col: '#b0bec5' },
    mower: { name: 'Lawnmower', r: 25, hp: 6, speed: 55, pts: 350, cost: 3, col: '#d62828' },
    scare: { name: 'Scarecrow', r: 18, hp: 4, speed: 62, pts: 280, cost: 2.5, col: '#c9923f' },
    boss: { name: 'Giant Chicken', r: 54, hp: 60, speed: 50, pts: 3000, cost: 0, col: '#fff' },
  };
  const LINES = {
    gnome: ['I WILL GARDEN YOUR FACE!', 'Gnome sweet gnome!', 'Nobody gnomes me!', 'Is that a llama? No way!', 'Prepare to be gnomed!', 'My hat is POINTIER than yours', 'Gnoooo mercy!'],
    gnomeDie: ['Gnooo!', 'Tell my mom... she is also a gnome', 'I regret gnothing!', 'Hat... was... pointy...', 'Gnome-body loves me'],
    pitch: ['Fork this!', 'Stab stab stab!', 'Union dues are DUE!', 'Tines up, everybody!', 'Wrong side of the prong!'],
    pitchDie: ['Bent out of shape!', 'Forked!', 'Not my tines!'],
    mower: ['VROOM VROOM!', 'MOW MOW MOW!', 'Lawn and order!', 'Grass has FEELINGS!', 'Out of my lawn!'],
    mowerDie: ['Out of gas...', 'Tell my blades I love them', 'Cut... short...'],
    scare: ['Fear me. Or my crow.', 'Outstanding in my field!', 'Hay, you!', 'I have no brain. Just vibes.', 'Caw! ...sorry, my crow'],
    scareDie: ['Stuffing... everywhere...', 'I am... un-stitched', 'Straw... man... down'],
    boss: ['BAWK BAWK BAWK!', 'FEAR THE COOP!', 'I am NOT chicken!', 'EGG-STERMINATE!', 'You are egg-xactly my type', 'Cluck. You.'],
  };
  const LLAMA_LINES = ['Spit happens.', 'No prob-llama!', 'Hay-llelujah!', 'Llama drama!', 'Spit-tacular!', 'Fleece the day!', 'Alpaca my bags!', 'Llamazing!'];
  const WAVE_SUBS = [
    'Garden gnomes. They have no chill.',
    'Pitchforks have unionized.',
    'Lawnmowers rev up before they charge!',
    'Scarecrows hurl evil vibes. Spit them away!',
    'BOSS: THE GIANT CHICKEN',
  ];
  const WAVE_EXTRA = ['More gnomes. Why are there more gnomes?', 'The mob brought snacks', 'The lawn is angry again', 'Pitchfork flash mob!', 'They are gnome-ing in numbers', 'Scarecrow convention in town', 'Mower mosh pit!'];
  const RANKS = [
    [0, 'Alpaca Lunch Bag'], [1500, 'Mildly Spitty'], [5000, 'Spit Happens'], [12000, 'Certified Loogie Lord'],
    [25000, 'Llama Drama Royalty'], [45000, 'Supreme Archllama of Saliva'], [80000, 'Grand Spitmaster Llamageddon'],
  ];
  const GAMEOVER_TITLES = ['THE BARN HAS FALLEN', 'BARN-RUPTCY!', 'LLAMA DOWN!', 'UTTERLY GNOMED'];

  /* ------------------------------------------------------------------ */
  /* State                                                               */
  /* ------------------------------------------------------------------ */
  let best = PG.save.get('llama-best', 0);
  const S = { mode: 'title', t: 0, time: 0, overT: 0, dieT: 0, newBest: false, over: 0, mouseSeen: false, hintT: 0, overTitle: GAMEOVER_TITLES[0] };
  let P, enemies, shots, ebullets, rings, pickups, markers, bubbles, splats, queue, windT = 0;
  let score, shownScore, scorePop, wave, wstate, wtimer, spawnT, combo, comboT, bestCombo, kills, shotsFired, shotsHit, bossIdx, talkCd, diveLock, bannerT, bannerTitle, bannerSub, clearBonus, megaFired;
  const clouds = [];
  for (let i = 0; i < 6; i++) clouds.push({ x: rand(0, W), y: rand(12, 74), s: rand(0.6, 1.3), v: rand(5, 14) });
  const debugWave = (typeof location !== 'undefined' && location.hash && /wave=(\d+)/.exec(location.hash)) || null;

  function newPlayer() {
    return { kind: 'llama', x: 480, y: 330, vx: 0, vy: 0, r: 14, hp: 5, maxhp: 5, f: 1, aim: 0, walk: 0, moveAmt: 0, sx: 1, sy: 1, mouth: 0, charge: 0, holdT: 0, wasDown: false,
      cd: 0, dashT: 0, dashCd: 0, dashDirX: 1, dashDirY: 0, dashId: 0, inv: 0, shades: 0, tilt: 0, fireLock: true, kx: 0, ky: 0, chargeTick: 0, autoCd: 0, dust: 0, scarfT: 0, hurtT: 0, lastMX: 1, lastMY: 0 };
  }

  function resetRun() {
    P = newPlayer();
    enemies = []; shots = []; ebullets = []; rings = []; pickups = []; markers = []; bubbles = []; splats = []; queue = [];
    score = 0; shownScore = 0; scorePop = 0; combo = 0; comboT = 0; bestCombo = 0; kills = 0; shotsFired = 0; shotsHit = 0; bossIdx = 0; talkCd = 2; diveLock = 0; megaFired = 0;
    bannerT = 0; bannerTitle = ''; bannerSub = ''; clearBonus = 0;
    S.time = 0; S.newBest = false; S.hintT = 0; S.overT = 0; S.dieT = 0;
    wave = debugWave ? Math.max(0, parseInt(debugWave[1], 10) - 1) : 0;
    wstate = 'pause'; wtimer = 0.4;
    fx.clear();
  }

  function startRun() {
    resetRun();
    S.mode = 'play';
    P.fireLock = true;
    game.canvas.style.cursor = 'none';
    setSong(SONG_FARM);
    audio.sfx('win', 1.2);
    game.report('start');
  }

  /* ------------------------------------------------------------------ */
  /* Music                                                               */
  /* ------------------------------------------------------------------ */
  const SONG_FARM = {
    bpm: 132, leadType: 'square',
    bass: [38, 0, 45, 0, 38, 0, 45, 0, 43, 0, 50, 0, 43, 0, 50, 0, 36, 0, 43, 0, 36, 0, 43, 0, 40, 0, 47, 0, 45, 0, 43, 0],
    lead: [74, 0, 0, 78, 0, 81, 0, 78, 79, 0, 0, 83, 0, 86, 0, 83, 76, 0, 0, 79, 0, 83, 0, 79, 78, 0, 81, 0, 78, 0, 74, 0],
    arp: [62, 66, 69, 66, 62, 66, 69, 74, 67, 71, 74, 71, 67, 71, 74, 79],
    drums: 'k.h.s.h.k.hks.h.',
  };
  const SONG_BOSS = {
    bpm: 150, leadType: 'sawtooth',
    bass: [33, 33, 0, 33, 36, 0, 33, 0, 31, 31, 0, 31, 34, 0, 31, 0],
    lead: [69, 0, 72, 0, 76, 0, 72, 0, 67, 0, 71, 0, 74, 0, 71, 0, 69, 72, 76, 81, 79, 76, 72, 69, 67, 71, 74, 79, 77, 74, 71, 67],
    arp: [57, 60, 64, 60, 55, 59, 62, 59],
    drums: 'khsh khsh kkshkhsx'.replace(/ /g, ''),
  };
  function setSong(s) { if (audio.music.song !== s) audio.music.start(s); }

  /* ------------------------------------------------------------------ */
  /* Helpers                                                             */
  /* ------------------------------------------------------------------ */
  function say(owner, text, dur, force) {
    if (!force && (talkCd > 0 || bubbles.length >= 3)) return;
    for (let i = 0; i < bubbles.length; i++) if (bubbles[i].owner === owner) { if (!force) return; bubbles.splice(i, 1); break; }
    bubbles.push({ owner: owner, x: owner.x, y: owner.y, r: owner.r, text: text, t: 0, max: dur || 1.9, llama: owner === P });
    talkCd = 0.9;
  }
  function addSplat(x, y, r, col) {
    if (splats.length > 70) splats.shift();
    splats.push({ x: x, y: y, r: r, t: 0, col: col || '#b5e550', rot: rand(0, TAU) });
  }
  function norm(x, y) { const d = Math.hypot(x, y); return d < 1e-6 ? [1, 0, 0] : [x / d, y / d, d]; }
  function inArena(o, pad) { return o.x > AX0 - pad && o.x < AX1 + pad && o.y > AY0 - pad && o.y < AY1 + pad; }
  function clampArena(o, pad) {
    pad = pad || 0;
    let hit = false;
    if (o.x < AX0 + pad) { o.x = AX0 + pad; hit = true; } else if (o.x > AX1 - pad) { o.x = AX1 - pad; hit = true; }
    if (o.y < AY0 + pad) { o.y = AY0 + pad; hit = true; } else if (o.y > AY1 - pad) { o.y = AY1 - pad; hit = true; }
    return hit;
  }
  function comboMult() { return Math.min(6, 1 + Math.floor(combo / 4)); }
  function nearestEnemy(x, y) {
    let b = null, bd = 1e9;
    for (let i = 0; i < enemies.length; i++) { const e = enemies[i]; if (e.dead) continue; const d = Math.hypot(e.x - x, e.y - y); if (d < bd) { bd = d; b = e; } }
    return b;
  }

  /* ------------------------------------------------------------------ */
  /* Waves                                                               */
  /* ------------------------------------------------------------------ */
  function buildQueue(n) {
    const q = [];
    const boss = n % 5 === 0;
    let budget = n === 1 ? 5.5 : 4 + n * 2.7;
    if (boss) budget *= 0.35;
    const avail = [['gnome', 5]];
    if (n >= 2) avail.push(['pitch', 2.2]);
    if (n >= 3) avail.push(['mower', 1.5]);
    if (n >= 4) avail.push(['scare', 1.6]);
    if (n === 3) budget = 8; // wave 3: mower intro, mostly gnomes
    let guard = 0;
    while (budget > 0 && guard++ < 80) {
      let tot = 0; avail.forEach((a) => { tot += a[1]; });
      let r = Math.random() * tot, t = 'gnome';
      for (let i = 0; i < avail.length; i++) { r -= avail[i][1]; if (r <= 0) { t = avail[i][0]; break; } }
      if (n === 3 && !q.some((x) => x.type === 'mower') && budget < 5) t = 'mower';
      if (n === 4 && !q.some((x) => x.type === 'scare') && budget < 6) t = 'scare';
      if (t === 'pitch') { for (let i = 0; i < 3; i++) q.push({ type: 'pitch' }); budget -= 1.8; }
      else { q.push({ type: t }); budget -= DEF[t].cost; }
    }
    PG.shuffle(q);
    if (boss) q.unshift({ type: 'boss' });
    return q;
  }

  function startWave() {
    wave++;
    queue = buildQueue(wave);
    wstate = 'banner'; wtimer = 2.4; spawnT = 0.4;
    bannerT = 2.4; bannerTitle = wave % 5 === 0 ? 'BOSS WAVE ' + wave : 'WAVE ' + wave;
    bannerSub = wave <= 5 ? WAVE_SUBS[wave - 1] : WAVE_EXTRA[(wave * 7) % WAVE_EXTRA.length];
    audio.sfx(wave % 5 === 0 ? 'blep' : 'chime', wave % 5 === 0 ? 1 : 4);
    if (wave % 5 === 0) setSong(SONG_BOSS); else setSong(SONG_FARM);
  }

  function spawnPoint() {
    for (let k = 0; k < 10; k++) {
      const side = Math.floor(rand(0, 4));
      let x, y;
      if (side === 0) { x = AX0 + 24; y = rand(AY0 + 20, AY1 - 20); }
      else if (side === 1) { x = AX1 - 24; y = rand(AY0 + 20, AY1 - 20); }
      else if (side === 2) { x = rand(AX0 + 40, AX1 - 40); y = AY0 + 24; }
      else { x = rand(AX0 + 40, AX1 - 40); y = AY1 - 24; }
      if (Math.hypot(x - P.x, y - P.y) > 210) return [x, y];
    }
    return [P.x < 480 ? AX1 - 30 : AX0 + 30, rand(AY0 + 30, AY1 - 30)];
  }

  function queueMarker(type, x, y, delay) {
    markers.push({ type: type, x: x, y: y, t: 0, max: delay || (type === 'boss' ? 1.6 : 0.85) });
  }

  function makeEnemy(type, x, y) {
    const d = DEF[type];
    const sc = Math.min(1.5, 1 + wave * 0.028);
    const e = { kind: 'enemy', type: type, x: x, y: y, vx: 0, vy: 0, kx: 0, ky: 0, r: d.r, hp: d.hp, maxhp: d.hp, t: 0, pop: 0, flash: 0, state: 'walk', st: 0, cd: rand(1.5, 3.5), face: 1, wob: rand(0, 10), dead: false,
      speed: d.speed * (type === 'pitch' ? 1 : sc), z: 0, sx: 1, sy: 1, talkT: rand(3, 8), angle: 0, dashId: -1, orbit: rand(0, TAU), orbitDir: Math.random() < 0.5 ? 1 : -1, tx: 0, ty: 0, n: 0 };
    if (wave >= 7 && (type === 'mower' || type === 'scare')) { e.hp++; e.maxhp++; }
    if (type === 'gnome' && wave >= 8) { e.hp++; e.maxhp++; }
    if (type === 'pitch') { e.cd = rand(1.5, 3.5); e.orbitR = rand(150, 210); }
    if (type === 'boss') {
      bossIdx++;
      e.hp = e.maxhp = 40 + 25 * bossIdx;
      e.state = 'enter'; e.st = 1.3; e.rage = false; e.summoned = 0; e.lastPat = '';
      e.cd = 1.2; e.hpShown = e.maxhp;
    }
    return e;
  }

  function spawnEnemyFromMarker(m) {
    const e = makeEnemy(m.type, m.x, m.y);
    enemies.push(e);
    fx.burst(m.x, m.y, { count: 14, color: ['#a8814f', '#c99b63', '#e3c08a'], speed: 140, life: 0.5, size: 5, gravity: 60 });
    if (m.type === 'boss') {
      fx.shake(10); audio.sfx('blep', 0.6); audio.sfx('thud', 0.8);
      say(e, 'BAWK BAWK BAWK! FEAR THE COOP!', 2.6, true);
      fx.flash('#ffffff', 0.35);
      const pn = norm(P.x - m.x, P.y - m.y); if (pn[2] < 130) { P.kx += pn[0] * 500; P.ky += pn[1] * 500; }
    } else {
      audio.sfx('plop', rand(0.8, 1.3));
      if (Math.random() < 0.22) say(e, pick(LINES[m.type]), 1.8);
    }
  }

  function updateWaves(dt) {
    if (wstate === 'pause') { wtimer -= dt; if (wtimer <= 0) startWave(); return; }
    if (wstate === 'banner') { wtimer -= dt; if (wtimer <= 0) wstate = 'fight'; }
    if (wstate === 'fight' || wstate === 'banner') {
      const alive = enemies.length + markers.length;
      const cap = Math.min(16, 5 + wave * 1.2);
      spawnT -= dt;
      if (spawnT <= 0 && queue.length && alive < cap && (wstate === 'fight' || wave === 1)) {
        const it = queue.shift();
        if (it.type === 'boss') queueMarker('boss', 480, 250, 1.7);
        else if (it.type === 'pitch') {
          const p = spawnPoint();
          queueMarker('pitch', p[0], p[1]);
          for (let i = 0; i < 2 && queue.length; i++) { const j = queue.findIndex((q) => q.type === 'pitch'); if (j >= 0) { queue.splice(j, 1); queueMarker('pitch', clamp(p[0] + rand(-45, 45), AX0 + 20, AX1 - 20), clamp(p[1] + rand(-45, 45), AY0 + 20, AY1 - 20)); } }
        } else { const p = spawnPoint(); queueMarker(it.type, p[0], p[1]); }
        spawnT = Math.max(0.35, 1.5 - wave * 0.07) * rand(0.7, 1.2);
        if (it.type === 'boss') spawnT = 2.5;
      }
      if (wstate === 'fight' && !queue.length && !enemies.length && !markers.length) {
        wstate = 'clear'; wtimer = 2.8;
        clearBonus = 200 * wave;
        addScore(clearBonus, P.x, P.y - 50, false, '#ffd166');
        audio.sfx('win', 1);
        bannerT = 2.4; bannerTitle = 'WAVE CLEARED!'; bannerSub = 'Bonus +' + clearBonus;
        // pickup rewards
        if (P.hp < P.maxhp || Math.random() < 0.4) pickups.push({ kind: 'pickup', type: 'hay', x: rand(300, 660), y: rand(AY0 + 60, AY1 - 60), t: 0, life: 14, r: 14 });
        if (Math.random() < 0.55 || wave % 5 === 4) pickups.push({ kind: 'pickup', type: 'shades', x: rand(250, 710), y: rand(AY0 + 60, AY1 - 60), t: 0, life: 14, r: 14 });
        if (wave % 5 === 0) { setSong(SONG_FARM); }
      }
    }
    if (wstate === 'clear') { wtimer -= dt; if (wtimer <= 0) startWave(); }
  }

  /* ------------------------------------------------------------------ */
  /* Scoring / combo                                                     */
  /* ------------------------------------------------------------------ */
  function addScore(pts, x, y, useMult, col) {
    const m = useMult ? comboMult() : 1;
    const v = Math.round(pts * m);
    score += v; scorePop = 0.25;
    fx.text(x, y, '+' + v + (m > 1 ? ' x' + m : ''), { size: m > 1 ? 24 : 20, color: col || (m > 1 ? '#ffe066' : '#ffffff'), life: 0.9 });
  }

  /* ------------------------------------------------------------------ */
  /* Combat                                                              */
  /* ------------------------------------------------------------------ */
  function fireSpit(mega, charge) {
    const gx = P.x, gy = P.y - 10;
    const a = P.aim;
    const spread = P.shades > 0 ? [-0.2, 0, 0.2] : [0];
    for (let i = 0; i < spread.length; i++) {
      const aa = a + spread[i] + (mega ? 0 : rand(-0.025, 0.025));
      const sp = mega ? 470 : 640;
      const r = mega ? 11 + charge * 12 : 6.5;
      shots.push({ x: gx + Math.cos(aa) * 28, y: gy + Math.sin(aa) * 28, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, r: r, dmg: mega ? 4 + Math.round(charge * 5) : 1, life: mega ? 1.5 : 0.95, mega: mega, hit: mega ? [] : null, tr: 0, wob: rand(0, 6), a: aa });
    }
    shotsFired++;
    P.mouth = 1; P.sx = mega ? 0.8 : 0.92; P.sy = mega ? 1.2 : 1.07;
    const rec = mega ? 150 + charge * 120 : 40;
    P.kx -= Math.cos(a) * rec; P.ky -= Math.sin(a) * rec;
    if (mega) {
      megaFired++;
      audio.sfx('boing', 1.4); audio.sfx('splat', 1.2);
      fx.shake(5 + charge * 5); game.hitstop(0.03);
      fx.burst(gx + Math.cos(a) * 30, gy + Math.sin(a) * 30, { count: 16, color: ['#c8f26b', '#eaffa8', '#8bd43c'], speed: 280, angle: a, spread: 0.6, life: 0.4, size: 5, gravity: 80 });
    } else {
      audio.sfx('spit', rand(0.9, 1.25));
      fx.burst(gx + Math.cos(a) * 28, gy + Math.sin(a) * 28, { count: 4, color: ['#c8f26b', '#eaffa8'], speed: 160, angle: a, spread: 0.5, life: 0.25, size: 3, gravity: 60 });
    }
  }

  function hurtEnemy(e, dmg, nx, ny, kb, mega) {
    if (e.dead || e.pop > 0 && e.type === 'boss' && e.state === 'enter') return;
    if (e.type === 'boss' && (e.state === 'dying')) return;
    e.hp -= dmg;
    e.flash = 0.1;
    e.kx += nx * kb; e.ky += ny * kb;
    e.sx = 0.82; e.sy = 1.18;
    shotsHit++;
    audio.sfx('hit', rand(0.9, 1.3));
    fx.burst(e.x, e.y, { count: mega ? 12 : 5, color: hitCols(e.type), speed: mega ? 260 : 170, life: 0.4, size: 4, gravity: 200, shape: 'square' });
    if (mega) { fx.shake(5); game.hitstop(0.035); }
    if (e.hp <= 0) killEnemy(e, mega);
    else if (e.type === 'boss' && e.hp < e.maxhp * 0.5 && !e.rage) {
      e.rage = true; say(e, 'NOW I AM SCRAMBLED!', 2.4, true); fx.shake(12); audio.sfx('blep', 0.7); fx.flash('#ff5252', 0.3);
      for (let k = 0; k < 20; k++) fx.burst(e.x, e.y, { count: 1, color: '#ffffff', speed: 320, life: 1.1, size: 6, gravity: 60, shape: 'square' });
    }
  }
  function hitCols(t) {
    return t === 'gnome' ? ['#e63946', '#f1faee', '#3a86ff'] : t === 'pitch' ? ['#cfd8dc', '#8d6e63'] : t === 'mower' ? ['#d62828', '#455a64', '#ffd166'] : t === 'scare' ? ['#e9c46a', '#a68a4b', '#6d4c41'] : ['#ffffff', '#ffd166', '#ff5252'];
  }

  function killEnemy(e, mega) {
    if (e.dead) return;
    const boss = e.type === 'boss';
    if (boss) { e.state = 'dying'; e.st = 2.0; e.hp = 0; e.vx = e.vy = 0; say(e, 'Egg-gh... I have been... fried...', 2.4, true); audio.sfx('blep', 0.5); game.hitstop(0.12); fx.shake(14); bossKillAdds(); return; }
    e.dead = true;
    kills++;
    combo = comboT > 0 ? combo + 1 : 1; comboT = 2.3;
    if (combo > bestCombo) bestCombo = combo;
    addScore(DEF[e.type].pts, e.x, e.y - e.r, true);
    const big = e.type === 'mower' || e.type === 'scare';
    fx.burst(e.x, e.y, { count: big ? 26 : 14, color: hitCols(e.type), speed: big ? 340 : 250, life: 0.7, size: big ? 6 : 5, gravity: 300, shape: 'square' });
    fx.burst(e.x, e.y, { count: big ? 10 : 6, color: ['#fff3c4', '#ffd166'], speed: 220, life: 0.3, size: 4, shape: 'line' });
    addSplat(e.x, e.y, e.r * 0.9, 'rgba(60,40,20,0.35)');
    if (big) { fx.burst(e.x, e.y, { count: 14, color: ['#555', '#888', '#bbb'], speed: 120, life: 0.8, size: 9, gravity: -40 }); audio.sfx('explode', rand(1.1, 1.5)); fx.shake(8); game.hitstop(0.06); fx.flash('#ffffff', 0.15); }
    else { audio.sfx('pop', rand(0.9, 1.4)); fx.shake(3); game.hitstop(0.025); }
    audio.sfx('chime', Math.min(combo, 14) - 2);
    if (mega) { fx.shake(6); }
    if (Math.random() < (talkCd <= 0 ? 0.3 : 0.08)) say(e, pick(LINES[e.type + 'Die'] || LINES.gnomeDie), 1.4);
    // drops
    const lowHp = P.hp < P.maxhp;
    if (Math.random() < (lowHp ? 0.1 : 0.035) + (big ? 0.08 : 0)) pickups.push({ kind: 'pickup', type: 'hay', x: e.x, y: e.y, t: 0, life: 12, r: 14 });
    else if (Math.random() < 0.035 + (big ? 0.06 : 0)) pickups.push({ kind: 'pickup', type: 'shades', x: e.x, y: e.y, t: 0, life: 12, r: 14 });
    if (combo === 8 || combo === 16 || combo === 24) { say(P, pick(LLAMA_LINES), 1.5, true); fx.text(P.x, P.y - 70, 'COMBO ' + combo + '!', { size: 28, color: '#ff9f1c' }); }
  }

  function bossKillAdds() {
    for (let i = 0; i < enemies.length; i++) { const e = enemies[i]; if (e.type !== 'boss' && !e.dead) { e.dead = true; kills++; addScore(DEF[e.type].pts, e.x, e.y - e.r, false); fx.burst(e.x, e.y, { count: 12, color: hitCols(e.type), speed: 240, life: 0.6, size: 5, gravity: 300, shape: 'square' }); } }
    ebullets.length = 0;
  }

  function hurtPlayer(sx, sy, dmg, kb) {
    if (P.inv > 0 || P.dashT > 0 || S.mode !== 'play') return;
    P.hp -= dmg;
    P.inv = 1.4; P.hurtT = 0.3;
    const n = norm(P.x - sx, P.y - sy);
    P.kx += n[0] * (kb || 320); P.ky += n[1] * (kb || 320);
    P.sx = 1.25; P.sy = 0.78;
    combo = 0; comboT = 0;
    P.charge = 0; P.holdT = 0;
    fx.shake(12); game.hitstop(0.08); fx.flash('#ff3b3b', 0.35);
    fx.burst(P.x, P.y - 6, { count: 16, color: ['#f4e9d2', '#ffffff', '#e2d2b0'], speed: 280, life: 0.7, size: 6, gravity: 100 });
    audio.sfx('hurt', 1);
    fx.text(P.x, P.y - 50, pick(['OUCH!', 'OOF!', 'HOOF-ENING!', 'BAH!']), { size: 24, color: '#ff6b6b' });
    if (P.hp <= 0) killPlayer();
  }

  function killPlayer() {
    S.mode = 'dying'; S.dieT = 0;
    P.hp = 0;
    audio.sfx('lose', 1); audio.sfx('explode', 0.7);
    fx.burst(P.x, P.y - 6, { count: 40, color: ['#f4e9d2', '#ffffff', '#e2d2b0', '#e63946'], speed: 380, life: 1.1, size: 7, gravity: 180 });
    fx.flash('#ffffff', 0.6); fx.shake(18); game.hitstop(0.15);
    audio.music.stop();
    game.canvas.style.cursor = 'default';
  }

  function finishRun() {
    S.mode = 'over'; S.overT = 0;
    S.newBest = score > best;
    if (S.newBest) { best = score; PG.save.set('llama-best', best); }
    S.overTitle = pick(GAMEOVER_TITLES);
    game.report('gameover', { score: score, best: best, wave: wave });
  }

  /* ------------------------------------------------------------------ */
  /* Player update                                                       */
  /* ------------------------------------------------------------------ */
  function updatePlayer(dt) {
    // --- timers
    P.cd -= dt; P.dashCd -= dt; P.inv -= dt; P.hurtT -= dt; P.shades = Math.max(0, P.shades - dt); P.autoCd -= dt;
    P.sx = PG.damp(P.sx, 1, 14, dt); P.sy = PG.damp(P.sy, 1, 14, dt);
    P.mouth = Math.max(0, P.mouth - dt * 5);
    P.scarfT += dt;

    // --- input
    let mx = input.axisX(), my = input.axisY();
    let down = PTR.down || input.down('KeyJ');
    let pressed = PTR.pressed || input.pressed('KeyJ');
    let autoTouch = false;
    if (PTR.moved || PTR.down) S.mouseSeen = true;
    let dashReq = input.pressed('Space', 'ShiftLeft', 'ShiftRight');
    let aimX = null, aimY = null;
    if (PTR.touch && PTR.down) {
      const onDash = Math.hypot(PTR.x - (W - 70), PTR.y - (H - 80)) < 46;
      if (onDash) { if (PTR.pressed) dashReq = true; down = false; pressed = false; }
      else if (PTR.x < W * 0.5) {
        const d = norm(PTR.x - P.x, PTR.y - P.y);
        if (d[2] > 24) { mx = d[0]; my = d[1]; }
        const ne = nearestEnemy(P.x, P.y);
        if (ne) { aimX = ne.x; aimY = ne.y; }
        autoTouch = !!ne; down = false; pressed = false;
      }
    }
    if (PTR.touch && !PTR.down) { down = down || false; }
    if (PTR.touch && PTR.down && PTR.x >= W * 0.5 && !(Math.hypot(PTR.x - (W - 70), PTR.y - (H - 80)) < 46)) { aimX = PTR.x; aimY = PTR.y; }
    else if (!PTR.touch && S.mouseSeen && aimX === null) { aimX = PTR.x; aimY = PTR.y; }
    if (aimX === null && PTR.touch && S.mouseSeen) { aimX = PTR.x; aimY = PTR.y; }
    if (aimX !== null) P.aim = Math.atan2(aimY - (P.y - 10), aimX - P.x);
    else P.aim = Math.atan2(P.lastMY, P.lastMX);
    if (Math.abs(Math.cos(P.aim)) > 0.12) P.f = Math.cos(P.aim) > 0 ? 1 : -1;
    const mv = norm(mx, my);
    const moving = (mx !== 0 || my !== 0);
    if (moving) { P.lastMX = mv[0]; P.lastMY = mv[1]; }

    if (P.fireLock) { if (!down) P.fireLock = false; down = false; pressed = false; }

    // --- dash
    if (dashReq && P.dashCd <= 0 && P.dashT <= 0) {
      const d = moving ? [mv[0], mv[1]] : [Math.cos(P.aim), Math.sin(P.aim)];
      P.dashDirX = d[0]; P.dashDirY = d[1]; P.dashT = 0.22; P.dashCd = 1.0; P.dashId++;
      P.inv = Math.max(P.inv, 0.05);
      P.sx = 1.35; P.sy = 0.72;
      audio.sfx('dash', 1); fx.burst(P.x, P.y + 8, { count: 10, color: ['#d9bf93', '#f4e9d2'], speed: 160, life: 0.4, size: 6, gravity: -20 });
    }

    if (P.dashT > 0) {
      P.dashT -= dt;
      P.vx = P.dashDirX * 640; P.vy = P.dashDirY * 640;
      P.dust -= dt;
      if (P.dust <= 0) { P.dust = 0.03; fx.burst(P.x, P.y + 10, { count: 2, color: ['#d9bf93', '#ffffff'], speed: 60, life: 0.35, size: 6, gravity: -10 }); }
      if (P.dashT <= 0) P.inv = Math.max(P.inv, 0.18);
    } else {
      const spd = P.charge > 0 ? 150 : 225;
      P.vx = PG.damp(P.vx, mv[0] * (moving ? spd : 0), 13, dt);
      P.vy = PG.damp(P.vy, mv[1] * (moving ? spd : 0), 13, dt);
    }
    P.kx = PG.damp(P.kx, 0, 9, dt); P.ky = PG.damp(P.ky, 0, 9, dt);
    P.x += (P.vx + P.kx) * dt; P.y += (P.vy + P.ky) * dt;
    clampArena(P, 14);
    const sp = Math.hypot(P.vx, P.vy);
    P.moveAmt = PG.damp(P.moveAmt, clamp(sp / 220, 0, 1), 12, dt);
    P.walk += dt * (6 + sp * 0.035);
    if (sp > 120 && P.dashT <= 0) { P.dust -= dt; if (P.dust <= 0) { P.dust = 0.12; fx.burst(P.x - P.vx * 0.05, P.y + 14, { count: 1, color: ['#c9a876', '#e0c9a0'], speed: 30, life: 0.45, size: 4, gravity: -12 }); } }

    // --- spit / charge
    if (S.mode === 'play') {
      if (autoTouch) {
        if (P.autoCd <= 0) { fireSpit(false, 0); P.autoCd = 0.2; }
        P.holdT = 0; P.charge = 0;
      } else {
        if (pressed && P.cd <= 0) { fireSpit(false, 0); P.cd = 0.17; P.holdT = 0; }
        else if (pressed) P.holdT = 0;
        if (down) {
          P.holdT += dt;
          if (P.holdT > 0.28) {
            const prev = P.charge;
            P.charge = Math.min(1, (P.holdT - 0.28) / 0.85);
            P.chargeTick -= dt;
            if (P.chargeTick <= 0) { P.chargeTick = 0.1; audio.sfx('tick', 0.8 + P.charge * 1.6); }
            if (prev < 1 && P.charge >= 1) { audio.sfx('coin', 1.5); fx.burst(P.x, P.y - 10, { count: 12, color: ['#eaffa8', '#ffffff'], speed: 200, life: 0.4, size: 4, gravity: 0 }); fx.text(P.x, P.y - 62, 'MEGA!', { size: 22, color: '#c8f26b', life: 0.7 }); }
          }
        } else {
          if (P.wasDown && P.charge >= 0.3 && P.cd <= 0.1) { fireSpit(true, P.charge); P.cd = 0.3; }
          P.charge = 0; P.holdT = 0;
        }
        P.wasDown = down;
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Enemy update                                                        */
  /* ------------------------------------------------------------------ */
  function enemyBullet(x, y, a, sp, kind) {
    ebullets.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: kind === 'egg' ? 10 : 8, kind: kind, t: 0, life: 6 });
  }

  function updateEnemy(e, dt) {
    e.t += dt; e.flash -= dt; e.pop += dt;
    e.sx = PG.damp(e.sx, 1, 12, dt); e.sy = PG.damp(e.sy, 1, 12, dt);
    e.talkT -= dt;
    if (e.talkT <= 0) { e.talkT = rand(5, 10); if (Math.random() < 0.6) say(e, pick(LINES[e.type === 'boss' ? 'boss' : e.type]), 1.9); }
    const toP = norm(P.x - e.x, P.y - e.y);
    e.kx = PG.damp(e.kx, 0, 8, dt); e.ky = PG.damp(e.ky, 0, 8, dt);
    const heavy = e.type === 'boss' ? 0.2 : 1;
    switch (e.type) {
      case 'gnome': updGnome(e, dt, toP); break;
      case 'pitch': updPitch(e, dt, toP); break;
      case 'mower': updMower(e, dt, toP); break;
      case 'scare': updScare(e, dt, toP); break;
      case 'boss': updBoss(e, dt, toP); break;
    }
    e.x += (e.vx + e.kx * heavy) * dt; e.y += (e.vy + e.ky * heavy) * dt;
    if (e.type !== 'mower' || e.state !== 'charge') clampArena(e, Math.min(e.r, 30));
    if (e.type !== 'boss') {
      for (let i = 0; i < enemies.length; i++) {
        const o = enemies[i];
        if (o === e || o.dead || o.type === 'boss') continue;
        const dx = e.x - o.x, dy = e.y - o.y, d = Math.hypot(dx, dy), min = (e.r + o.r) * 0.85;
        if (d < min && d > 0.01) { const push = (min - d) * 0.5; e.x += dx / d * push * 0.5; e.y += dy / d * push * 0.5; }
      }
    }
  }

  function updGnome(e, dt, toP) {
    if (e.state === 'walk') {
      const sp = e.speed;
      e.vx = toP[0] * sp; e.vy = toP[1] * sp;
      e.face = toP[0] >= 0 ? 1 : -1;
      e.cd -= dt;
      if (wave >= 2 && e.cd <= 0 && toP[2] < 360 && toP[2] > 110) { e.state = 'tele'; e.st = 0.5; e.vx = e.vy = 0; e.tx = toP[0]; e.ty = toP[1]; audio.sfx('tick', 2); if (Math.random() < 0.3) say(e, 'GNOME ZOOMIES!', 1.2); }
    } else if (e.state === 'tele') {
      e.st -= dt; e.vx = e.vy = 0;
      if (e.st <= 0) { e.state = 'zoom'; e.st = 0.45; audio.sfx('whoosh', 1.3); }
    } else if (e.state === 'zoom') {
      e.st -= dt;
      e.vx = e.tx * e.speed * 4.2; e.vy = e.ty * e.speed * 4.2;
      if (Math.random() < 0.4) fx.burst(e.x, e.y + 8, { count: 1, color: '#d9bf93', speed: 30, life: 0.3, size: 4, gravity: 0 });
      if (e.st <= 0) { e.state = 'walk'; e.cd = rand(3, 5); }
    }
  }

  function updPitch(e, dt, toP) {
    if (e.state === 'walk') { // orbit the llama
      e.orbit += dt * 1.1 * e.orbitDir;
      const tx = P.x + Math.cos(e.orbit) * e.orbitR, ty = P.y + Math.sin(e.orbit) * e.orbitR * 0.75;
      const d = norm(tx - e.x, ty - e.y);
      const sp = Math.min(e.speed, d[2] * 3 + 40);
      e.vx = d[0] * sp; e.vy = d[1] * sp;
      e.angle = Math.atan2(toP[1], toP[0]);
      e.cd -= dt;
      if (e.cd <= 0 && diveLock <= 0 && toP[2] < 380) { e.state = 'aim'; e.st = 0.62; e.vx = e.vy = 0; diveLock = 0.55; audio.sfx('tick', 1.8); }
      else if (e.cd <= 0) e.cd = 0.3;
    } else if (e.state === 'aim') {
      e.st -= dt; e.vx = e.vy = 0;
      if (e.st > 0.12) e.angle = Math.atan2(toP[1], toP[0]);
      e.tx = Math.cos(e.angle); e.ty = Math.sin(e.angle);
      if (e.st <= 0) { e.state = 'dive'; e.st = 0.5; audio.sfx('whoosh', 1.6); }
    } else if (e.state === 'dive') {
      e.st -= dt;
      e.vx = e.tx * 470; e.vy = e.ty * 470;
      if (e.st <= 0 || clampArena(e, 0)) { e.state = 'recover'; e.st = 0.7; e.vx = e.vy = 0; }
    } else if (e.state === 'recover') {
      e.st -= dt; e.vx = e.vy = 0; e.angle += dt * 4;
      if (e.st <= 0) { e.state = 'walk'; e.cd = rand(2, 4.2); }
    }
  }

  function updMower(e, dt, toP) {
    if (e.state === 'walk') {
      e.vx = toP[0] * e.speed; e.vy = toP[1] * e.speed; e.face = toP[0] >= 0 ? 1 : -1;
      e.cd -= dt;
      if (e.cd <= 0) { e.state = 'rev'; e.st = 1.0; e.vx = e.vy = 0; audio.sfx('blep', 1.5); if (Math.random() < 0.6) say(e, pick(LINES.mower), 1.2, true); }
    } else if (e.state === 'rev') {
      e.st -= dt; e.vx = e.vy = 0;
      if (e.st > 0.3) { e.tx = toP[0]; e.ty = toP[1]; e.face = toP[0] >= 0 ? 1 : -1; }
      if (Math.random() < 0.5) fx.burst(e.x - e.face * 22, e.y - 14, { count: 1, color: ['#777', '#aaa'], speed: 50, life: 0.5, size: 5, gravity: -50 });
      if (e.st <= 0) { e.state = 'charge'; e.st = 1.3; e.n = 0; audio.sfx('whoosh', 0.6); }
    } else if (e.state === 'charge') {
      e.st -= dt; e.n = Math.min(1, e.n + dt * 4);
      const sp = 430 * e.n;
      e.vx = e.tx * sp; e.vy = e.ty * sp;
      if (Math.random() < 0.6) fx.burst(e.x - e.tx * 20, e.y + 8, { count: 1, color: ['#c9a876', '#777'], speed: 40, life: 0.4, size: 6, gravity: -20 });
      let wall = false;
      if (e.x < AX0 + 26) { e.x = AX0 + 26; wall = true; } else if (e.x > AX1 - 26) { e.x = AX1 - 26; wall = true; }
      if (e.y < AY0 + 22) { e.y = AY0 + 22; wall = true; } else if (e.y > AY1 - 22) { e.y = AY1 - 22; wall = true; }
      if (wall || e.st <= 0) {
        if (wall) { fx.shake(8); audio.sfx('thud', 1); fx.burst(e.x, e.y, { count: 14, color: ['#d62828', '#aaa', '#ffd166'], speed: 220, life: 0.5, size: 5, gravity: 300, shape: 'square' }); e.state = 'stun'; e.st = 1.5; say(e, 'Ow. My bumper.', 1.4, true); }
        else { e.state = 'walk'; e.cd = rand(2, 3.2); }
        e.vx = e.vy = 0; e.sx = 1.3; e.sy = 0.75;
      }
    } else if (e.state === 'stun') {
      e.st -= dt; e.vx = e.vy = 0;
      if (e.st <= 0) { e.state = 'walk'; e.cd = rand(1.8, 2.8); }
    }
  }

  function updScare(e, dt, toP) {
    if (e.state === 'walk') {
      const d = toP[2];
      let dir = 0;
      if (d < 210) dir = -1; else if (d > 330) dir = 1;
      const perp = [-toP[1], toP[0]];
      e.orbitDir = e.orbitDir || 1;
      if (Math.random() < 0.004) e.orbitDir *= -1;
      e.vx = toP[0] * e.speed * dir + perp[0] * e.speed * 0.5 * e.orbitDir;
      e.vy = toP[1] * e.speed * dir + perp[1] * e.speed * 0.5 * e.orbitDir;
      e.face = toP[0] >= 0 ? 1 : -1;
      e.cd -= dt;
      if (clampArena(e, 24)) e.orbitDir *= -1;
      if (e.cd <= 0) { e.state = 'cast'; e.st = 0.85; e.vx = e.vy = 0; audio.sfx('coo', 0.6); }
    } else if (e.state === 'cast') {
      e.st -= dt; e.vx = e.vy = 0;
      e.angle = Math.atan2(toP[1], toP[0]); e.face = toP[0] >= 0 ? 1 : -1;
      if (Math.random() < 0.4) fx.burst(e.x + e.face * 14, e.y - 6, { count: 1, color: ['#b388ff', '#80ffb0'], speed: 60, life: 0.4, size: 3, gravity: 0 });
      if (e.st <= 0) {
        const n = wave >= 7 ? 5 : 3;
        for (let i = 0; i < n; i++) enemyBullet(e.x + e.face * 14, e.y - 6, e.angle + (i - (n - 1) / 2) * 0.26, 185, 'bolt');
        audio.sfx('shoot', 0.8); e.state = 'walk'; e.cd = rand(2.2, 3.2); e.sx = 1.2; e.sy = 0.85;
      }
    }
  }

  function updBoss(e, dt, toP) {
    const rage = e.rage ? 1 : 0;
    e.face = toP[0] >= 0 ? 1 : -1;
    e.hpShown = PG.damp(e.hpShown, e.hp, 8, dt);
    if (e.state === 'enter') { e.st -= dt; e.vx = e.vy = 0; if (e.st <= 0) { e.state = 'idle'; e.st = 1.0; } return; }
    if (e.state === 'dying') {
      e.st -= dt; e.vx = e.vy = 0;
      if (Math.random() < 0.5) fx.burst(e.x + rand(-40, 40), e.y + rand(-40, 40), { count: 3, color: ['#ffffff', '#ffd166', '#ff6b6b'], speed: 200, life: 0.6, size: 6, gravity: 150, shape: 'square' });
      if (Math.random() < 0.15) { audio.sfx('explode', rand(0.8, 1.4)); fx.shake(8); }
      if (e.st <= 0) {
        e.dead = true; kills++;
        addScore(DEF.boss.pts * bossIdx, e.x, e.y - 60, false, '#ffd166');
        fx.burst(e.x, e.y, { count: 60, color: ['#ffffff', '#ffd166', '#ff5252', '#f4f4f4'], speed: 480, life: 1.3, size: 8, gravity: 200, shape: 'square' });
        fx.flash('#ffffff', 0.8); fx.shake(20); game.hitstop(0.2); audio.sfx('explode', 0.6); audio.sfx('win', 1);
        pickups.push({ kind: 'pickup', type: 'hay', x: e.x - 30, y: e.y, t: 0, life: 18, r: 14 });
        pickups.push({ kind: 'pickup', type: 'shades', x: e.x + 30, y: e.y, t: 0, life: 18, r: 14 });
        P.inv = Math.max(P.inv, 1);
        say(P, 'Eggs-cellent!', 2, true);
      }
      return;
    }
    // summon reinforcements at 66% / 33%
    const frac = e.hp / e.maxhp;
    if (e.state === 'idle' && ((e.summoned === 0 && frac < 0.66) || (e.summoned === 1 && frac < 0.33))) {
      e.summoned++; e.state = 'roar'; e.st = 1.2; audio.sfx('honk', 0.7); say(e, 'COOP! ASSEMBLE!', 1.8, true);
      for (let i = 0; i < 3 + e.summoned; i++) { const p = spawnPoint(); queueMarker(i % 2 ? 'gnome' : 'pitch', p[0], p[1], 1.0); }
      return;
    }
    switch (e.state) {
      case 'idle': {
        e.vx = toP[0] * e.speed * (1 + rage * 0.5); e.vy = toP[1] * e.speed * (1 + rage * 0.5);
        e.st -= dt;
        if (e.st <= 0) {
          let pats = ['eggs', 'stomp', 'peck'].filter((p) => p !== e.lastPat);
          const p = pick(pats); e.lastPat = p; e.state = p; e.n = 0; e.st = 0; e.sub = 'wind'; e.pt = 0.8;
          if (p === 'eggs') e.rings = 2 + rage;
          if (p === 'stomp') { e.pt = 0.6; e.sub = 'jump'; e.tx = P.x; e.ty = P.y; e.zv = 0; }
          if (p === 'peck') { e.rings = 3 + rage; e.pt = 0.55; e.sub = 'aim'; e.angle = Math.atan2(toP[1], toP[0]); }
          audio.sfx('honk', 0.9);
          if (Math.random() < 0.5) say(e, pick(LINES.boss), 1.6, true);
        }
        break;
      }
      case 'roar': e.vx = e.vy = 0; e.st -= dt; if (e.st <= 0) { e.state = 'idle'; e.st = 0.8; } break;
      case 'eggs': {
        e.vx = e.vy = 0; e.pt -= dt;
        e.sx = 1 + Math.sin(e.t * 30) * 0.03 + (e.sub === 'wind' ? 0.08 : 0);
        if (e.pt <= 0) {
          const n = e.rage ? 13 : 10, off = e.rings % 2 ? 0 : Math.PI / n;
          for (let i = 0; i < n; i++) enemyBullet(e.x, e.y, (i / n) * TAU + off + e.t, 150 + rage * 20, 'egg');
          if (e.rage && e.rings % 2 === 1) for (let i = -1; i <= 1; i++) enemyBullet(e.x, e.y, Math.atan2(toP[1], toP[0]) + i * 0.16, 230, 'egg');
          audio.sfx('pop', 0.5); audio.sfx('thud', 1.4); fx.shake(4); e.sy = 0.88; e.sx = 1.12;
          e.rings--; e.sub = 'fire'; e.pt = 0.6 - rage * 0.12;
          if (e.rings <= 0) { e.state = 'idle'; e.st = 1.5 - rage * 0.5; }
        }
        break;
      }
      case 'stomp': {
        e.vx = e.vy = 0; e.pt -= dt;
        if (e.sub === 'jump') {
          e.zv += 700 * dt; e.z = Math.min(160, e.z + e.zv * dt * 0.5 + 40 * dt);
          const k = norm(P.x - e.x, P.y - e.y);
          if (e.pt > 0.2) { e.tx = P.x; e.ty = P.y; }
          e.x += (e.tx - e.x) * Math.min(1, dt * 3); e.y += (e.ty - e.y) * Math.min(1, dt * 3);
          void k;
          if (e.pt <= 0) { e.sub = 'hang'; e.pt = 0.55 - rage * 0.1; e.z = 160; }
        } else if (e.sub === 'hang') {
          e.z = 160; e.x += (e.tx - e.x) * Math.min(1, dt * 4); e.y += (e.ty - e.y) * Math.min(1, dt * 4);
          if (e.pt <= 0) { e.sub = 'fall'; e.pt = 0.18; }
        } else if (e.sub === 'fall') {
          e.z = Math.max(0, 160 * (e.pt / 0.18));
          if (e.pt <= 0) {
            e.z = 0; e.sub = 'land'; e.pt = 0.9;
            fx.shake(16); game.hitstop(0.07); audio.sfx('thud', 0.7); audio.sfx('explode', 1.2);
            fx.burst(e.x, e.y, { count: 28, color: ['#c9a876', '#e0c9a0', '#8d6e63'], speed: 340, life: 0.8, size: 8, gravity: 80 });
            rings.push({ x: e.x, y: e.y, r: 30, max: 330, sp: 340, hit: false });
            if (Math.hypot(P.x - e.x, P.y - e.y) < e.r + 30) hurtPlayer(e.x, e.y, 1, 360);
            e.sx = 1.3; e.sy = 0.7;
            if (e.rage) { for (let i = 0; i < 6; i++) enemyBullet(e.x, e.y, (i / 6) * TAU, 170, 'egg'); }
          }
        } else if (e.sub === 'land') {
          if (e.pt <= 0) { e.state = 'idle'; e.st = 1.2 - rage * 0.4; }
        }
        break;
      }
      case 'peck': {
        e.pt -= dt;
        if (e.sub === 'aim') {
          e.vx = e.vy = 0;
          if (e.pt > 0.15) e.angle = Math.atan2(toP[1], toP[0]);
          e.sx = 0.94; e.sy = 1.06;
          if (e.pt <= 0) { e.sub = 'rush'; e.pt = 0.42; audio.sfx('whoosh', 0.7); audio.sfx('honk', 1.5); }
        } else if (e.sub === 'rush') {
          e.vx = Math.cos(e.angle) * 600; e.vy = Math.sin(e.angle) * 600;
          if (Math.random() < 0.7) fx.burst(e.x - Math.cos(e.angle) * 40, e.y + 20, { count: 1, color: ['#fff', '#ddd', '#c9a876'], speed: 60, life: 0.4, size: 7, gravity: 0, shape: 'square' });
          const wall = e.x < AX0 + 50 || e.x > AX1 - 50 || e.y < AY0 + 40 || e.y > AY1 - 45;
          if (wall) { e.x = clamp(e.x, AX0 + 50, AX1 - 50); e.y = clamp(e.y, AY0 + 40, AY1 - 45); }
          if (e.pt <= 0 || wall) { if (wall) { fx.shake(10); audio.sfx('thud', 0.9); } e.sub = 'rest'; e.pt = 0.35; e.vx = e.vy = 0; e.rings--; }
        } else if (e.sub === 'rest') {
          e.vx = e.vy = 0;
          if (e.pt <= 0) {
            if (e.rings > 0) { e.sub = 'aim'; e.pt = 0.5 - rage * 0.1; e.angle = Math.atan2(toP[1], toP[0]); }
            else { e.state = 'idle'; e.st = 1.2 - rage * 0.4; }
          }
        }
        break;
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Main update                                                         */
  /* ------------------------------------------------------------------ */
  function updateShots(dt) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.tr -= dt;
      if (s.tr <= 0) { s.tr = s.mega ? 0.025 : 0.05; fx.burst(s.x, s.y, { count: 1, color: ['#c8f26b', '#8bd43c'], speed: 20, life: 0.3, size: s.mega ? 6 : 3, gravity: 120 }); }
      let remove = false;
      if (s.life <= 0 || !inArena(s, 6)) { remove = true; if (inArena(s, 20)) addSplat(clamp(s.x, AX0, AX1), clamp(s.y, AY0, AY1), s.r * 1.4); else addSplat(clamp(s.x, AX0, AX1), clamp(s.y, AY0 + 4, AY1), s.r * 1.2); fx.burst(s.x, s.y, { count: s.mega ? 10 : 4, color: ['#c8f26b', '#eaffa8'], speed: 120, life: 0.3, size: 4, gravity: 100 }); }
      if (!remove) {
        for (let j = 0; j < ebullets.length; j++) {
          const b = ebullets[j];
          if (b.kind === 'bolt' && !b.dead && Math.hypot(b.x - s.x, b.y - s.y) < b.r + s.r) {
            b.dead = true; fx.burst(b.x, b.y, { count: 8, color: ['#b388ff', '#80ffb0'], speed: 160, life: 0.4, size: 4, gravity: 0 }); audio.sfx('plop', 1.6); addScore(10, b.x, b.y, false, '#b388ff');
            if (!s.mega) { remove = true; break; }
          }
        }
      }
      if (!remove) {
        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j];
          if (e.dead || (e.type === 'boss' && e.state === 'dying')) continue;
          if (e.type === 'boss' && e.z > 20) continue;
          if (Math.hypot(e.x - s.x, e.y - s.y) < e.r + s.r) {
            if (s.mega) {
              if (s.hit.indexOf(e) >= 0) continue;
              s.hit.push(e);
              const n = norm(s.vx, s.vy);
              hurtEnemy(e, s.dmg, n[0], n[1], 260, true);
              addSplat(e.x, e.y, 16);
              fx.text(e.x, e.y - e.r - 10, 'SPLOOSH!', { size: 18, color: '#c8f26b', life: 0.6 });
            } else {
              const n = norm(s.vx, s.vy);
              hurtEnemy(e, s.dmg, n[0], n[1], 120, false);
              remove = true;
              fx.burst(s.x, s.y, { count: 5, color: ['#c8f26b', '#eaffa8'], speed: 140, life: 0.3, size: 4, gravity: 100 });
              break;
            }
          }
        }
      }
      if (remove) { shots[i] = shots[shots.length - 1]; shots.pop(); }
    }
  }

  function update(dt) {
    S.t += dt;
    windT += dt;
    for (let i = 0; i < clouds.length; i++) { const c = clouds[i]; c.x += c.v * dt; if (c.x > W + 80) c.x = -80; }
    scorePop = Math.max(0, scorePop - dt);
    if (S.mode === 'title') { updateTitle(dt); return; }
    shownScore += (score - shownScore) * Math.min(1, dt * 9);
    if (Math.abs(score - shownScore) < 1) shownScore = score;

    if (S.mode === 'over') {
      S.overT += dt;
      if (S.overT > 0.8 && input.confirm()) startRun();
      return;
    }
    if (S.mode === 'dying') {
      S.dieT += dt;
      for (let i = splats.length - 1; i >= 0; i--) { splats[i].t += dt; }
      P.sx = 1; P.sy = 1;
      if (S.dieT > 1.5) finishRun();
      return;
    }

    S.time += dt; S.hintT += dt; bannerT -= dt;
    talkCd -= dt;
    comboT -= dt;
    if (comboT <= 0 && combo > 0) { if (combo >= 6) fx.text(P.x, P.y - 60, 'Combo dropped', { size: 18, color: '#cfd8dc', life: 0.8 }); combo = 0; }

    updateWaves(dt);
    updatePlayer(dt);

    // markers
    for (let i = markers.length - 1; i >= 0; i--) {
      const m = markers[i]; m.t += dt;
      if (m.t >= m.max) { markers.splice(i, 1); spawnEnemyFromMarker(m); }
    }
    // enemies
    diveLock -= dt;
    for (let i = 0; i < enemies.length; i++) updateEnemy(enemies[i], dt);
    updateShots(dt);

    // dash bump + contact
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      const bossLifted = e.type === 'boss' && (e.z > 20 || e.state === 'enter' || e.state === 'dying');
      if (bossLifted) continue;
      const d = Math.hypot(e.x - P.x, e.y - P.y);
      if (d < e.r + P.r) {
        if (P.dashT > 0) {
          if (e.dashId !== P.dashId) {
            e.dashId = P.dashId;
            const n = norm(e.x - P.x, e.y - P.y);
            hurtEnemy(e, e.type === 'boss' ? 1 : 2, n[0], n[1], 420, false);
            fx.text(e.x, e.y - e.r - 12, 'BONK!', { size: 20, color: '#ffd166', life: 0.6 });
            fx.shake(4);
          }
        } else if (e.state !== 'stun' || true) {
          if (e.type === 'boss' && e.state === 'stomp' && e.sub === 'land') continue;
          if (P.inv <= 0) hurtPlayer(e.x, e.y, 1, e.type === 'mower' ? 420 : 330);
        }
      }
    }
    for (let i = 0; i < ebullets.length; i++) {
      const b = ebullets[i];
      b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.t > b.life || b.x < AX0 - 40 || b.x > AX1 + 40 || b.y < AY0 - 40 || b.y > AY1 + 30) {
        if (b.kind === 'egg' && !b.dead) { fx.burst(b.x, b.y, { count: 6, color: ['#ffffff', '#ffd166'], speed: 120, life: 0.4, size: 4, gravity: 200 }); addSplat(clamp(b.x, AX0, AX1), clamp(b.y, AY0, AY1), 9, 'rgba(255,214,102,0.7)'); }
        b.dead = true;
      }
      if (!b.dead && Math.hypot(b.x - P.x, b.y - P.y) < b.r + 11 && P.inv <= 0 && P.dashT <= 0) {
        b.dead = true; fx.burst(b.x, b.y, { count: 8, color: b.kind === 'egg' ? ['#fff', '#ffd166'] : ['#b388ff', '#80ffb0'], speed: 180, life: 0.4, size: 4 });
        hurtPlayer(b.x - b.vx * 0.1, b.y - b.vy * 0.1, 1, 280);
      }
    }
    for (let i = ebullets.length - 1; i >= 0; i--) if (ebullets[i].dead) { ebullets[i] = ebullets[ebullets.length - 1]; ebullets.pop(); }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]; r.r += r.sp * dt;
      const d = Math.hypot(P.x - r.x, P.y - r.y);
      if (!r.hit && Math.abs(d - r.r) < 15 + 12 && P.dashT <= 0 && P.inv <= 0) { r.hit = true; hurtPlayer(r.x, r.y, 1, 300); }
      if (r.r > r.max) rings.splice(i, 1);
    }
    for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].dead) { enemies[i] = enemies[enemies.length - 1]; enemies.pop(); }

    // pickups
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i]; p.t += dt;
      const d = Math.hypot(P.x - p.x, P.y - p.y);
      if (d < 90 && p.t > 0.4) { const n = norm(P.x - p.x, P.y - p.y); p.x += n[0] * 260 * dt; p.y += n[1] * 260 * dt; }
      if (d < 28 && p.t > 0.2) {
        if (p.type === 'hay') {
          if (P.hp < P.maxhp) { P.hp++; fx.text(P.x, P.y - 60, '+1 HEART', { size: 22, color: '#ff8fa3' }); } else addScore(250, P.x, P.y - 60, false, '#ffe066');
          say(P, 'Hay-llelujah!', 1.5, true); audio.sfx('coin', 1);
          fx.burst(p.x, p.y, { count: 14, color: ['#e2c25a', '#ffe699', '#ff8fa3'], speed: 200, life: 0.6, size: 5, gravity: 60 });
        } else {
          P.shades = 12; say(P, 'Deal with it.', 1.8, true); audio.sfx('powerup', 1);
          fx.text(P.x, P.y - 60, 'TRIPLE SPIT!', { size: 24, color: '#80d8ff' });
          fx.burst(p.x, p.y, { count: 16, color: ['#80d8ff', '#ffffff', '#222'], speed: 220, life: 0.6, size: 5, gravity: 40 });
        }
        fx.flash('#fff6c4', 0.12);
        pickups.splice(i, 1); continue;
      }
      if (p.t > p.life) pickups.splice(i, 1);
    }
    // bubbles
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i]; b.t += dt;
      if (b.owner && !b.owner.dead) { b.x = b.owner.x; b.y = b.owner.y; }
      if (b.t > b.max) bubbles.splice(i, 1);
    }
    for (let i = splats.length - 1; i >= 0; i--) { splats[i].t += dt; if (splats[i].t > 5) splats.splice(i, 1); }
    if (P.hp === 1 && Math.random() < 0.002) say(P, 'Not the face!', 1.4);
  }

  /* ------------------------------------------------------------------ */
  /* Title scene                                                         */
  /* ------------------------------------------------------------------ */
  const TL = { x: 230, y: 335, f: 1, aim: 0, walk: 0, moveAmt: 0.3, sx: 1, sy: 1, mouth: 0, charge: 0, shades: 0, tilt: 0, scarfT: 0, hurtT: 0, inv: 0 };
  const titleGnomes = [{ x: 960, y: 342, hp: 2 }, { x: 1250, y: 352, hp: 2 }];
  const titleShots = [];
  let titleSpitT = 1;
  function updateTitle(dt) {
    TL.walk += dt * 3; TL.scarfT += dt; TL.sx = PG.damp(TL.sx, 1, 12, dt); TL.sy = PG.damp(TL.sy, 1, 12, dt); TL.mouth = Math.max(0, TL.mouth - dt * 5);
    TL.aim = Math.sin(S.t * 0.8) * 0.1;
    titleSpitT -= dt;
    if (titleSpitT <= 0) { titleSpitT = 0.9; TL.mouth = 1; TL.sx = 0.9; TL.sy = 1.08; titleShots.push({ x: TL.x + 48, y: TL.y - 20, vx: 560, life: 1.5 }); audio.sfx('spit', rand(0.9, 1.2)); }
    for (let i = titleShots.length - 1; i >= 0; i--) {
      const s = titleShots[i]; s.x += s.vx * dt; s.life -= dt;
      for (let j = 0; j < titleGnomes.length; j++) { const g = titleGnomes[j]; if (Math.abs(g.x - s.x) < 22 && Math.abs(g.y - 20 - s.y) < 40 + 0) { g.hp--; g.flash = 0.12; s.life = 0; fx.burst(s.x, s.y, { count: 6, color: ['#c8f26b', '#e63946', '#fff'], speed: 160, life: 0.4, size: 4 }); audio.sfx('hit', 1); if (g.hp <= 0) { fx.burst(g.x, g.y, { count: 16, color: ['#e63946', '#f1faee', '#3a86ff'], speed: 240, life: 0.7, size: 5, gravity: 300, shape: 'square' }); audio.sfx('pop', 1.2); g.x += 700; g.hp = 2; } break; } }
      if (s.life <= 0 || s.x > W + 40) { titleShots.splice(i, 1); }
    }
    for (let j = 0; j < titleGnomes.length; j++) { const g = titleGnomes[j]; g.x -= 52 * dt; g.flash = (g.flash || 0) - dt; if (g.x < 420) g.x = 1000 + rand(0, 200); }
    if (input.confirm() || PG.ui.clicked(game, PLAY_BTN)) startRun();
  }
  const PLAY_BTN = { x: W / 2 - 120, y: 300, w: 240, h: 68, label: 'PLAY', color: '#ff7a59', size: 38 };

  /* ------------------------------------------------------------------ */
  /* Drawing: world                                                      */
  /* ------------------------------------------------------------------ */
  function drawBackground(c) {
    const px = ((S.mode === 'title' ? TL.x : P ? P.x : 480) - 480);
    PG.blit(c, skyArt, 0, 0);
    // clouds
    for (let i = 0; i < clouds.length; i++) {
      const k = clouds[i];
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.beginPath(); c.ellipse(k.x, k.y, 38 * k.s, 13 * k.s, 0, 0, TAU); c.ellipse(k.x - 22 * k.s, k.y + 4, 24 * k.s, 10 * k.s, 0, 0, TAU); c.ellipse(k.x + 24 * k.s, k.y + 3, 26 * k.s, 11 * k.s, 0, 0, TAU); c.ellipse(k.x + 4 * k.s, k.y - 8 * k.s, 22 * k.s, 11 * k.s, 0, 0, TAU); c.fill();
    }
    PG.blit(c, hillsArt, -40 - px * 0.03, 0);
    PG.blit(c, farmArt, -20 - px * 0.012, 0);
    // windmill blades
    const hx = WINDMILL.x - px * 0.012, hy = WINDMILL.y + 18;
    c.save(); c.translate(hx, hy); c.rotate(windT * 0.7);
    for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.fillStyle = '#f7efe2'; c.strokeStyle = '#8a6a3c'; c.lineWidth = 2; c.beginPath(); c.rect(2, -4, 46, 8); c.fill(); c.stroke(); c.fillStyle = '#8a6a3c'; c.fillRect(8, -2, 36, 1.5); }
    c.restore(); circ(c, hx, hy, 5, '#5b3a2a');
    PG.blit(c, groundArt, 0, 0);
  }

  function drawShadow(c, x, y, rx, ry, a) { c.fillStyle = 'rgba(20,35,10,' + (a || 0.28) + ')'; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); }

  const drawList = [];
  function drawWorld(c) {
    drawBackground(c);
    // ground splats
    for (let i = 0; i < splats.length; i++) {
      const s = splats[i]; const al = clamp(1 - (s.t - 2.5) / 2.5, 0, 1) * 0.7;
      if (al <= 0) continue;
      c.save(); c.translate(s.x, s.y); c.rotate(s.rot); c.globalAlpha = al; c.fillStyle = s.col;
      c.beginPath(); c.ellipse(0, 0, s.r * 1.3, s.r * 0.75, 0, 0, TAU); c.fill();
      c.beginPath(); c.arc(s.r * 1.1, s.r * 0.3, s.r * 0.35, 0, TAU); c.arc(-s.r * 0.9, -s.r * 0.5, s.r * 0.28, 0, TAU); c.fill();
      c.restore();
    }
    c.globalAlpha = 1;
    // markers
    for (let i = 0; i < markers.length; i++) drawMarker(c, markers[i]);
    // shadows + telegraphs
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const sc = e.type === 'boss' ? 1 - Math.min(1, e.z / 260) * 0.35 : 1;
      drawShadow(c, e.x, e.y + e.r * 0.82, e.r * 1.05 * sc, e.r * 0.36 * sc);
      drawTelegraph(c, e);
    }
    if (S.mode !== 'dying' || S.dieT < 0.1) drawShadow(c, P.x, P.y + 17, 24, 7.5);
    for (let i = 0; i < pickups.length; i++) drawShadow(c, pickups[i].x, pickups[i].y + 14, 12, 4, 0.2);
    // rings (shockwaves)
    for (let i = 0; i < rings.length; i++) drawRing(c, rings[i]);
    // sorted sprites
    drawList.length = 0;
    for (let i = 0; i < enemies.length; i++) drawList.push(enemies[i]);
    for (let i = 0; i < pickups.length; i++) drawList.push(pickups[i]);
    if (!(S.mode === 'dying' || S.mode === 'over') && P) drawList.push(P);
    drawList.sort((a, b) => a.y - b.y);
    for (let i = 0; i < drawList.length; i++) {
      const o = drawList[i];
      if (o.kind === 'llama') drawLlama(c, o);
      else if (o.kind === 'pickup') drawPickup(c, o);
      else drawEnemy(c, o);
    }
    for (let i = 0; i < ebullets.length; i++) drawEBullet(c, ebullets[i]);
    for (let i = 0; i < shots.length; i++) drawShot(c, shots[i]);
    PG.blit(c, fgArt, 0, 490);
    // bubbles
    for (let i = 0; i < bubbles.length; i++) drawBubble(c, bubbles[i]);
  }

  function drawMarker(c, m) {
    const k = m.t / m.max;
    const boss = m.type === 'boss';
    const R = boss ? 70 : 24;
    c.save(); c.translate(m.x, m.y);
    c.globalAlpha = 0.35 + 0.4 * Math.sin(m.t * 18) * 0 + 0.4 * k;
    c.fillStyle = 'rgba(70,40,15,0.55)'; c.beginPath(); c.ellipse(0, 4, R * (0.5 + k * 0.5), R * 0.38 * (0.5 + k * 0.5), 0, 0, TAU); c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = boss ? '#ff5252' : '#ffd166'; c.lineWidth = boss ? 5 : 3; c.setLineDash([8, 6]); c.lineDashOffset = -m.t * 60;
    c.beginPath(); c.ellipse(0, 2, R * (1.3 - k * 0.5), R * 0.45 * (1.3 - k * 0.5), 0, 0, TAU); c.stroke();
    c.setLineDash([]);
    PG.ui.text(c, '!', 0, -R * 0.5 - 6 - Math.sin(m.t * 12) * 2, { size: boss ? 44 : 26, color: boss ? '#ff5252' : '#ffd166', stroke: '#2b1b0e' });
    c.restore();
  }

  function drawTelegraph(c, e) {
    if (e.type === 'mower' && e.state === 'rev') {
      const k = 1 - e.st;
      const len = 520;
      c.save(); c.translate(e.x, e.y + 6); c.rotate(Math.atan2(e.ty, e.tx));
      c.globalAlpha = 0.25 + 0.2 * Math.sin(e.t * 30);
      c.fillStyle = '#ff3b3b'; c.fillRect(0, -26, len, 52);
      c.globalAlpha = 0.5; c.strokeStyle = '#ff6b6b'; c.lineWidth = 3; c.setLineDash([14, 10]); c.strokeRect(0, -26, len, 52); c.setLineDash([]);
      c.restore(); void k;
    } else if (e.type === 'pitch' && e.state === 'aim') {
      c.save(); c.translate(e.x, e.y); c.rotate(e.angle);
      c.globalAlpha = 0.35 + 0.5 * (1 - e.st / 0.62);
      c.strokeStyle = '#ff5252'; c.lineWidth = 3; c.setLineDash([10, 8]); c.beginPath(); c.moveTo(14, 0); c.lineTo(300, 0); c.stroke(); c.setLineDash([]);
      c.restore();
    } else if (e.type === 'scare' && e.state === 'cast') {
      c.save(); c.translate(e.x, e.y - 6); c.rotate(e.angle);
      c.globalAlpha = 0.18 + 0.2 * (1 - e.st / 0.85);
      c.fillStyle = '#b388ff'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 420, -0.4, 0.4); c.closePath(); c.fill();
      c.restore();
    } else if (e.type === 'boss') {
      if (e.state === 'stomp' && (e.sub === 'jump' || e.sub === 'hang' || e.sub === 'fall')) {
        const k = e.sub === 'jump' ? 0.4 : e.sub === 'hang' ? 0.7 + 0.3 * (1 - e.pt / 0.55) : 1;
        c.save(); c.translate(e.tx, e.ty + 10);
        c.globalAlpha = 0.25 + 0.15 * Math.sin(e.t * 25);
        c.fillStyle = '#ff3b3b'; c.beginPath(); c.ellipse(0, 0, 86 * k, 36 * k, 0, 0, TAU); c.fill();
        c.globalAlpha = 0.9; c.strokeStyle = '#ff5252'; c.lineWidth = 4; c.beginPath(); c.ellipse(0, 0, 86, 36, 0, 0, TAU); c.stroke();
        c.restore();
      } else if (e.state === 'peck' && e.sub === 'aim') {
        c.save(); c.translate(e.x, e.y + 10); c.rotate(e.angle);
        c.globalAlpha = 0.22 + 0.2 * Math.sin(e.t * 30);
        c.fillStyle = '#ff3b3b'; c.fillRect(0, -50, 520, 100);
        c.globalAlpha = 0.7; c.strokeStyle = '#ff5252'; c.lineWidth = 3; c.setLineDash([14, 10]); c.strokeRect(0, -50, 520, 100); c.setLineDash([]);
        c.restore();
      }
    }
  }

  function drawRing(c, r) {
    const a = clamp(1 - r.r / r.max, 0, 1);
    c.save(); c.translate(r.x, r.y);
    c.scale(1, 0.62);
    c.globalAlpha = 0.25 + 0.6 * a;
    c.strokeStyle = '#fff5c8'; c.lineWidth = 18 * a + 5;
    c.beginPath(); c.arc(0, 0, r.r, 0, TAU); c.stroke();
    c.strokeStyle = '#ffb703'; c.lineWidth = 5;
    c.beginPath(); c.arc(0, 0, r.r, 0, TAU); c.stroke();
    c.restore();
  }

  function drawShot(c, s) {
    const a = Math.atan2(s.vy, s.vx);
    c.save(); c.translate(s.x, s.y); c.rotate(a);
    const L = s.r * (s.mega ? 2.6 : 2.2);
    if (s.mega) { const g = c.createRadialGradient(0, 0, 2, 0, 0, s.r * 2.6); g.addColorStop(0, 'rgba(200,242,107,0.55)'); g.addColorStop(1, 'rgba(200,242,107,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, s.r * 2.6, 0, TAU); c.fill(); }
    c.fillStyle = '#8bd43c'; c.beginPath(); c.moveTo(-L, 0); c.quadraticCurveTo(-s.r * 0.6, -s.r * 0.9, 0, -s.r); c.arc(0, 0, s.r, -Math.PI / 2, Math.PI / 2); c.quadraticCurveTo(-s.r * 0.6, s.r * 0.9, -L, 0); c.fill();
    c.fillStyle = '#c8f26b'; c.beginPath(); c.arc(0, 0, s.r * 0.82, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(s.r * 0.25, -s.r * 0.3, s.r * 0.3, 0, TAU); c.fill();
    c.restore();
  }

  function drawEBullet(c, b) {
    c.save(); c.translate(b.x, b.y);
    if (b.kind === 'egg') {
      c.rotate(Math.atan2(b.vy, b.vx) + Math.PI / 2 + Math.sin(b.t * 14) * 0.2);
      c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.ellipse(0, 12, 8, 3, 0, 0, TAU); c.fill();
      c.fillStyle = '#fffaf0'; c.beginPath(); c.ellipse(0, 0, 8.5, 11, 0, 0, TAU); c.fill();
      c.strokeStyle = '#c9a26b'; c.lineWidth = 2; c.stroke();
      c.fillStyle = 'rgba(200,170,120,0.5)'; c.beginPath(); c.arc(-2, 2, 2, 0, TAU); c.arc(2.5, -3, 1.5, 0, TAU); c.fill();
    } else {
      const g = c.createRadialGradient(0, 0, 1, 0, 0, 13); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(179,136,255,0.95)'); g.addColorStop(1, 'rgba(120,255,176,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 13, 0, TAU); c.fill();
      c.strokeStyle = '#7c4dff'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 7 + Math.sin(b.t * 20), 0, TAU); c.stroke();
    }
    c.restore();
  }

  function drawPickup(c, p) {
    const bob = Math.sin(p.t * 4) * 4 - 8;
    const pop = PG.ease.outBack(clamp(p.t / 0.3, 0, 1));
    const blink = p.life - p.t < 3 && Math.floor(p.t * 8) % 2 === 0;
    if (blink) return;
    c.save(); c.translate(p.x, p.y + bob); c.scale(pop, pop);
    const g = c.createRadialGradient(0, 0, 4, 0, 0, 34); g.addColorStop(0, p.type === 'hay' ? 'rgba(255,230,120,0.55)' : 'rgba(128,216,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 34, 0, TAU); c.fill();
    if (p.type === 'hay') {
      c.fillStyle = '#e8c545'; PG.ui.roundRect(c, -15, -11, 30, 22, 6); c.fill();
      c.strokeStyle = '#a67c1a'; c.lineWidth = 2; c.stroke();
      c.strokeStyle = '#b08d2a'; c.lineWidth = 1.5; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 5, -9); c.lineTo(i * 5 - 1.5, 9); c.stroke(); }
      c.fillStyle = '#8d5524'; c.fillRect(-15, -2, 30, 3.5);
      PG.ui.heart(c, 0, -17, 7, '#ff4d6d', '#7a1030');
    } else {
      c.rotate(Math.sin(p.t * 3) * 0.12);
      c.fillStyle = '#111'; PG.ui.roundRect(c, -17, -7, 15, 12, 4); c.fill(); PG.ui.roundRect(c, 2, -7, 15, 12, 4); c.fill();
      c.fillRect(-4, -5, 8, 3);
      c.strokeStyle = '#111'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-17, -4); c.lineTo(-23, -8); c.moveTo(17, -4); c.lineTo(23, -8); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillRect(-14, -5, 5, 2); c.fillRect(5, -5, 5, 2);
      PG.ui.text(c, '3x', 0, 15, { size: 12, color: '#80d8ff', stroke: '#0b2a3a' });
    }
    c.restore();
  }

  function drawBubble(c, b) {
    const k = clamp(b.t / 0.18, 0, 1), fade = clamp((b.max - b.t) / 0.25, 0, 1);
    c.save();
    c.globalAlpha = fade;
    c.font = '700 15px ' + PG.FONT;
    const w = c.measureText(b.text).width + 20;
    const ty = b.y - b.r - (b.owner && b.owner.type === 'boss' ? 50 : 30) - (b.owner && b.owner.z ? b.owner.z * 0.7 : 0);
    const bx = clamp(b.x - w / 2, 6, W - w - 6), by = clamp(ty - 30, 8, H - 60);
    const sc = PG.ease.outBack(k);
    c.translate(bx + w / 2, by + 30); c.scale(sc, sc); c.translate(-(bx + w / 2), -(by + 30));
    const fillC = b.llama ? '#f4ffd8' : '#ffffff', edge = b.llama ? '#3f6b1a' : '#37474f';
    PG.ui.panel(c, bx, by, w, 28, { color: fillC, radius: 11, shadow: false, stroke: edge, lineWidth: 2.4 });
    const tx = clamp(b.x, bx + 12, bx + w - 12);
    c.fillStyle = fillC; c.strokeStyle = edge; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(tx - 5, by + 27); c.lineTo(tx, by + 37); c.lineTo(tx + 5, by + 27); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = fillC; c.fillRect(tx - 4, by + 25, 8, 4);
    PG.ui.text(c, b.text, bx + w / 2, by + 15, { size: 15, color: '#1f2a30', weight: 700 });
    c.restore();
  }

  /* ---------------- Llama ---------------- */
  function drawLlama(c, L) {
    c.save();
    c.translate(L.x, L.y);
    if (L.inv > 0 && L.hurtT !== undefined && Math.floor(L.inv * 16) % 2 === 0 && L.dashT <= 0) c.globalAlpha = 0.4;
    // dash afterimage glow
    if (L.dashT > 0) { c.globalAlpha *= 0.9; }
    c.scale(L.f * L.sx, L.sy);
    const w = L.walk, mv = L.moveAmt;
    const bob = Math.sin(w * 2) * 1.6 * mv;
    // legs
    c.lineCap = 'round';
    const leg = (x, ph, col) => {
      const sw = Math.sin(ph) * 6 * mv, lift = Math.max(0, Math.cos(ph)) * 4 * mv;
      c.strokeStyle = col; c.lineWidth = 6;
      c.beginPath(); c.moveTo(x, 8 + bob); c.lineTo(x + sw, 18 - lift); c.stroke();
      c.fillStyle = '#6b5039'; c.beginPath(); c.ellipse(x + sw, 19.5 - lift, 4.2, 2.6, 0, 0, TAU); c.fill();
    };
    leg(-15, w + Math.PI, '#d8c7a4'); leg(10, w, '#d8c7a4');
    // tail
    c.fillStyle = '#efe3c8'; c.beginPath(); c.arc(-24, -4 + bob + Math.sin(w * 2) * 1.2, 5.5, 0, TAU); c.fill();
    // body fluff
    c.fillStyle = '#f4e9d2';
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; c.beginPath(); c.arc(Math.cos(a) * 21, bob + Math.sin(a) * 12.5, 6.4, 0, TAU); c.fill(); }
    c.strokeStyle = '#6b5039'; c.lineWidth = 2;
    c.fillStyle = '#f7eed9'; c.beginPath(); c.ellipse(0, bob, 23, 14.5, 0, 0, TAU); c.fill();
    c.fillStyle = '#e8dbbd'; c.beginPath(); c.ellipse(-2, bob + 7, 18, 6, 0, 0, TAU); c.fill();
    // saddle blanket
    c.fillStyle = '#e63946'; PG.ui.roundRect(c, -12, bob - 14, 22, 12, 3); c.fill();
    c.fillStyle = '#ffd166'; c.fillRect(-12, bob - 10, 22, 2.5); c.fillStyle = '#2a9d8f'; c.fillRect(-12, bob - 6, 22, 2);
    // far ear and neck
    c.strokeStyle = '#f4e9d2'; c.lineWidth = 12; c.beginPath(); c.moveTo(12, -4 + bob); c.lineTo(17, -30 + bob * 0.5); c.stroke();
    c.lineWidth = 8; c.strokeStyle = '#fbf3e0'; c.beginPath(); c.moveTo(14, -6 + bob); c.lineTo(18, -30 + bob * 0.5); c.stroke();
    // scarf
    c.strokeStyle = '#e63946'; c.lineWidth = 7; c.beginPath(); c.moveTo(11, -15 + bob); c.lineTo(20, -15 + bob); c.stroke();
    c.lineWidth = 5;
    const fl = Math.sin(L.scarfT * 9) * 3 + mv * 3;
    c.beginPath(); c.moveTo(11, -14 + bob); c.quadraticCurveTo(0, -12 + bob + fl, -12 - mv * 6, -10 + bob + fl * 1.6); c.stroke();
    c.strokeStyle = '#ffd166'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(8, -13 + bob); c.quadraticCurveTo(-2, -11 + bob + fl, -10 - mv * 6, -9 + bob + fl * 1.5); c.stroke();
    // head
    c.save();
    c.translate(18, -33 + bob * 0.5);
    const tilt = Math.atan2(Math.sin(L.aim), Math.abs(Math.cos(L.aim))) * 0.5 + (L.charge ? -0.1 : 0);
    c.rotate(tilt);
    const puff = 1 + (L.charge || 0) * 0.18;
    // ears
    c.fillStyle = '#f4e9d2'; c.strokeStyle = '#6b5039'; c.lineWidth = 1.8;
    c.beginPath(); c.moveTo(-7, -6); c.quadraticCurveTo(-14, -24, -3, -22); c.quadraticCurveTo(1, -14, 0, -6); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-1, -7); c.quadraticCurveTo(-5, -26, 6, -23); c.quadraticCurveTo(7, -14, 5, -6); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#f2a0a8'; c.beginPath(); c.ellipse(1, -14, 1.6, 5, 0.15, 0, TAU); c.fill();
    // head shape
    c.fillStyle = '#f7eed9'; c.beginPath(); c.ellipse(0, 0, 12 * puff, 10 * puff, 0, 0, TAU); c.fill(); c.stroke();
    // forelock
    c.fillStyle = '#f4e9d2'; c.beginPath(); c.arc(-3, -9, 4, 0, TAU); c.arc(2, -10, 4, 0, TAU); c.arc(7, -8, 3.4, 0, TAU); c.fill();
    // snout
    c.fillStyle = '#efe0bf'; c.beginPath(); c.ellipse(10, 4, 9 * (1 + L.mouth * 0.1), 7, 0.1, 0, TAU); c.fill(); c.stroke();
    // mouth
    const mo = Math.max(L.mouth, L.charge ? 0.35 + L.charge * 0.5 : 0);
    if (mo > 0.05) { c.fillStyle = '#5b1d28'; c.beginPath(); c.ellipse(14, 7, 5, 1.5 + mo * 4.5, 0, 0, TAU); c.fill(); if (mo > 0.5) { c.fillStyle = '#e57373'; c.beginPath(); c.ellipse(14, 9, 3, 2, 0, 0, TAU); c.fill(); } }
    else { c.strokeStyle = '#6b5039'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(11, 8); c.quadraticCurveTo(15, 10, 17, 7); c.stroke(); }
    c.fillStyle = '#6b5039'; c.beginPath(); c.arc(17, 2, 1.4, 0, TAU); c.fill();
    // eye + brow
    if (L.shades > 0) {
      c.fillStyle = '#111'; PG.ui.roundRect(c, -3, -6, 16, 9, 3.5); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(0, -4.5, 5, 1.8); c.fillRect(7, -4.5, 2, 1.8);
      c.strokeStyle = '#111'; c.lineWidth = 2; c.beginPath(); c.moveTo(-3, -3); c.lineTo(-10, -4); c.stroke();
    } else {
      circ(c, 6, -2, 3.8, '#fff'); circ(c, 7.4, -1.8, 2.2, '#2b1b0e'); circ(c, 8, -2.6, 0.8, '#fff');
      c.strokeStyle = '#6b5039'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(1, -8); c.lineTo(10, -4.6); c.stroke();
    }
    // mega glow
    if (L.charge > 0) {
      const gr = 5 + L.charge * 11;
      const gg = c.createRadialGradient(17, 6, 1, 17, 6, gr * 1.8); gg.addColorStop(0, 'rgba(234,255,168,0.95)'); gg.addColorStop(0.5, 'rgba(160,230,80,0.6)'); gg.addColorStop(1, 'rgba(160,230,80,0)');
      c.fillStyle = gg; c.beginPath(); c.arc(17, 6, gr * 1.8, 0, TAU); c.fill();
    }
    c.restore();
    c.restore();
  }

  /* ---------------- Enemies ---------------- */
  function drawEnemy(c, e) {
    const pop = e.type === 'boss' ? 1 : PG.ease.outBack(clamp(e.pop / 0.3, 0, 1));
    c.save();
    c.translate(e.x, e.y - (e.z || 0));
    if (e.type === 'boss' && e.state === 'enter') { const k = clamp(1 - e.st / 1.3, 0, 1); c.scale(0.4 + 0.6 * PG.ease.outBack(k), 0.4 + 0.6 * PG.ease.outBack(k)); }
    c.scale(pop * e.sx, pop * e.sy);
    switch (e.type) {
      case 'gnome': drawGnome(c, e); break;
      case 'pitch': drawPitch(c, e); break;
      case 'mower': drawMower(c, e); break;
      case 'scare': drawScare(c, e); break;
      case 'boss': drawChicken(c, e); break;
    }
    if (e.flash > 0) { c.globalAlpha = 0.7; c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(0, 0, e.r * 0.95, e.r * 1.05, 0, 0, TAU); c.fill(); }
    c.restore();
    // small hp pips for tough enemies (not boss)
    if (e.type !== 'boss' && e.maxhp > 2 && e.hp < e.maxhp && e.hp > 0) {
      const w = 30; c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(e.x - w / 2 - 1, e.y - e.r - 14, w + 2, 6);
      c.fillStyle = '#ff5252'; c.fillRect(e.x - w / 2, e.y - e.r - 13, w * (e.hp / e.maxhp), 4);
    }
    if (e.state === 'tele' || (e.type === 'scare' && e.state === 'cast') || (e.type === 'mower' && e.state === 'rev') || (e.type === 'pitch' && e.state === 'aim')) {
      PG.ui.text(c, '!', e.x, e.y - e.r - 22 - Math.sin(e.t * 20) * 2, { size: 28, color: '#ff5252', stroke: '#fff' });
    }
    if (e.state === 'stun') { for (let i = 0; i < 3; i++) { const a = e.t * 5 + i * 2.1; PG.ui.star(c, e.x + Math.cos(a) * 18, e.y - e.r - 8 + Math.sin(a) * 5, 5, '#ffd166', 5); } }
  }

  function drawGnome(c, e) {
    const w = Math.sin(e.t * 12 + e.wob) * (e.state === 'zoom' ? 0 : 1);
    c.scale(e.face, 1);
    if (e.state === 'zoom') c.rotate(0.25);
    // boots/legs
    c.fillStyle = '#4a3226'; c.beginPath(); c.ellipse(-5 + w * 3, 13, 5.5, 3.4, 0, 0, TAU); c.ellipse(5 - w * 3, 13, 5.5, 3.4, 0, 0, TAU); c.fill();
    // body
    c.fillStyle = '#2f6fdd'; c.beginPath(); c.ellipse(0, 3, 11, 11, 0, 0, TAU); c.fill();
    c.fillStyle = '#5a3a22'; c.fillRect(-11, 4, 22, 3.2); c.fillStyle = '#ffd166'; c.fillRect(-2, 3.6, 4, 4);
    // arms
    c.strokeStyle = '#2f6fdd'; c.lineWidth = 4.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(9, 0); c.lineTo(15, 5 - w * 3); c.moveTo(-9, 0); c.lineTo(-15, 5 + w * 3); c.stroke();
    circ(c, 15, 5 - w * 3, 2.8, '#f2c9a0'); circ(c, -15, 5 + w * 3, 2.8, '#f2c9a0');
    // beard
    c.fillStyle = '#f5f5f5'; c.beginPath(); c.moveTo(-9, -4); c.quadraticCurveTo(0, 22, 9, -4); c.quadraticCurveTo(0, -1, -9, -4); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.15)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-3, 2); c.lineTo(-2, 9); c.moveTo(3, 2); c.lineTo(2, 9); c.stroke();
    // face
    circ(c, 0, -6, 7.2, '#f2c9a0');
    circ(c, 1.5, -4, 3.2, '#ec8f8f');
    const wide = e.state === 'tele';
    circ(c, -3, -8, wide ? 2.6 : 2, '#fff'); circ(c, 3.4, -8, wide ? 2.6 : 2, '#fff');
    circ(c, -2.4, -8, 1.1, '#111'); circ(c, 4, -8, 1.1, '#111');
    c.strokeStyle = '#4a3226'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-6, -12); c.lineTo(-1, -10); c.moveTo(7, -12); c.lineTo(2, -10); c.stroke();
    // hat
    c.fillStyle = e.state === 'tele' ? '#ff3b3b' : '#e63946';
    c.beginPath(); c.moveTo(-9, -11); c.quadraticCurveTo(-2, -20, 4 + Math.sin(e.t * 6) * 1.5, -33); c.quadraticCurveTo(8, -20, 9, -11); c.closePath(); c.fill();
    c.fillStyle = '#b3262f'; c.beginPath(); c.ellipse(0, -11, 10, 3, 0, 0, TAU); c.fill();
    if (e.state === 'tele') { c.strokeStyle = '#ff5252'; c.lineWidth = 2; c.beginPath(); c.moveTo(-14, -14); c.lineTo(-18, -18); c.moveTo(14, -14); c.lineTo(18, -18); c.stroke(); }
  }

  function drawPitch(c, e) {
    c.rotate(e.angle + (e.state === 'walk' ? Math.sin(e.t * 8) * 0.12 : 0));
    // shaft
    c.strokeStyle = '#8d5a2b'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(-22, 0); c.lineTo(2, 0); c.stroke();
    c.strokeStyle = '#a9743a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-22, -1.2); c.lineTo(2, -1.2); c.stroke();
    // tines
    c.strokeStyle = '#cfd8dc'; c.lineWidth = 3.2;
    c.beginPath(); c.moveTo(2, -8); c.lineTo(22, -8); c.moveTo(2, 0); c.lineTo(25, 0); c.moveTo(2, 8); c.lineTo(22, 8); c.moveTo(2, -8); c.lineTo(2, 8); c.stroke();
    c.fillStyle = '#eceff1'; c.beginPath(); c.moveTo(22, -10.5); c.lineTo(28, -8); c.lineTo(22, -5.5); c.fill(); c.beginPath(); c.moveTo(25, -2.5); c.lineTo(31, 0); c.lineTo(25, 2.5); c.fill(); c.beginPath(); c.moveTo(22, 5.5); c.lineTo(28, 8); c.lineTo(22, 10.5); c.fill();
    // face on the head joint
    circ(c, 2, 0, 5.5, '#90a4ae');
    const ang = e.state === 'aim' ? 2.4 : 1.8;
    circ(c, 1, -2, ang * 0.9, '#fff'); circ(c, 1, 2.6, ang * 0.9, '#fff'); circ(c, 1.8, -2, 0.9, '#111'); circ(c, 1.8, 2.6, 0.9, '#111');
    c.strokeStyle = '#263238'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-1, -4.6); c.lineTo(3.8, -2.8); c.moveTo(-1, 5.2); c.lineTo(3.8, 3.6); c.stroke();
  }

  function drawMower(c, e) {
    const shake = e.state === 'rev' ? Math.sin(e.t * 70) * 1.6 : 0;
    c.translate(shake, 0);
    c.scale(e.face, 1);
    const rolling = e.state === 'charge' ? e.t * 30 : e.t * (e.state === 'walk' ? 6 : 0);
    // handle
    c.strokeStyle = '#37474f'; c.lineWidth = 4; c.beginPath(); c.moveTo(-14, -4); c.lineTo(-30, -18); c.lineTo(-33, -8); c.stroke();
    c.lineWidth = 3; c.beginPath(); c.moveTo(-36, -12); c.lineTo(-28, -22); c.stroke();
    // blade guard shadow + body
    c.fillStyle = '#9e1c1c'; PG.ui.roundRect(c, -24, -8, 46, 24, 8); c.fill();
    c.fillStyle = '#e63946'; PG.ui.roundRect(c, -22, -17, 42, 24, 9); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.28)'; PG.ui.roundRect(c, -18, -15, 28, 6, 3); c.fill();
    // bag
    c.fillStyle = '#6a994e'; PG.ui.roundRect(c, -28, -14, 12, 20, 4); c.fill();
    // wheels
    const wheel = (x, y, r) => { circ(c, x, y, r, '#212121'); circ(c, x, y, r * 0.55, '#9e9e9e'); c.strokeStyle = '#424242'; c.lineWidth = 2; for (let i = 0; i < 4; i++) { const a = rolling + i * Math.PI / 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55); c.stroke(); } };
    wheel(-14, 14, 7.5); wheel(14, 14, 8.5);
    // face: angry headlight eyes + grille
    const gl = e.state === 'rev' || e.state === 'charge';
    circ(c, 10, -7, 6, '#fff'); circ(c, 11.5, -6.5, 3.4, gl ? '#ff1744' : '#111');
    c.strokeStyle = '#212121'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(3, -15); c.lineTo(15, -11); c.stroke();
    c.fillStyle = '#fafafa'; PG.ui.roundRect(c, 5, 1, 17, 7, 2); c.fill();
    c.strokeStyle = '#37474f'; c.lineWidth = 1.2; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(7 + i * 3.4, 1); c.lineTo(7 + i * 3.4, 8); c.stroke(); }
    // whirling blade
    c.strokeStyle = gl ? '#ff8a80' : '#cfd8dc'; c.lineWidth = 3; c.globalAlpha = 0.85;
    c.beginPath(); c.moveTo(22 - 6 * Math.cos(e.t * 40), 18); c.lineTo(22 + 6 * Math.cos(e.t * 40), 18); c.stroke();
    c.globalAlpha = 1;
    if (e.state === 'charge') { c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 2; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(-40 - i * 8, -10 + i * 9); c.lineTo(-64 - i * 8, -10 + i * 9); c.stroke(); } }
  }

  function drawScare(c, e) {
    const hop = Math.abs(Math.sin(e.t * 5 + e.wob)) * (e.state === 'walk' ? 5 : 0);
    c.translate(0, -hop);
    // post
    c.strokeStyle = '#6d4c2a'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, -4); c.lineTo(0, 24); c.stroke();
    // arms
    const cast = e.state === 'cast';
    const lift = cast ? -8 - Math.sin(e.t * 30) * 1.5 : 0;
    c.strokeStyle = '#6d4c2a'; c.lineWidth = 5; c.beginPath(); c.moveTo(-24, -2 + lift); c.lineTo(24, -2 + lift); c.stroke();
    // straw hands
    c.strokeStyle = '#f2c94c'; c.lineWidth = 1.8;
    for (let k = -1; k <= 1; k += 2) for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(k * 24, -2 + lift); c.lineTo(k * (28 + i), -8 + i * 3.4 + lift); c.stroke(); }
    // shirt
    c.fillStyle = '#b5532b'; c.beginPath(); c.moveTo(-12, -4); c.lineTo(12, -4); c.lineTo(10, 16); c.lineTo(-10, 16); c.closePath(); c.fill();
    c.fillStyle = '#e9c46a'; c.fillRect(-5, 2, 8, 7); c.strokeStyle = '#6d4c2a'; c.lineWidth = 1; c.strokeRect(-5, 2, 8, 7);
    c.fillStyle = '#b5532b'; c.beginPath(); c.moveTo(-12, -2); c.lineTo(-24, -1 + lift); c.lineTo(-24, 3 + lift); c.lineTo(-11, 4); c.fill(); c.beginPath(); c.moveTo(12, -2); c.lineTo(24, -1 + lift); c.lineTo(24, 3 + lift); c.lineTo(11, 4); c.fill();
    // head (sack)
    c.fillStyle = '#d8b878'; c.beginPath(); c.arc(0, -15, 11, 0, TAU); c.fill();
    c.strokeStyle = '#8d6e3f'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-7, -8); c.lineTo(-4, -6); c.moveTo(7, -8); c.lineTo(4, -6); c.stroke();
    const glow = cast ? '#b2ff59' : '#ffee58';
    circ(c, -4, -16, 2.6, '#1b1b1b'); circ(c, 4, -16, 2.6, '#1b1b1b'); circ(c, -4, -16, 1.4, glow); circ(c, 4, -16, 1.4, glow);
    c.strokeStyle = '#4e342e'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-7, -20); c.lineTo(-2, -18); c.moveTo(7, -20); c.lineTo(2, -18); c.stroke();
    c.lineWidth = 1.6; c.beginPath(); c.moveTo(-6, -10); c.lineTo(6, -10); c.stroke(); for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 2.5, -12); c.lineTo(i * 2.5, -8); c.stroke(); }
    // hat
    c.fillStyle = '#8d6e3f'; c.beginPath(); c.ellipse(0, -24, 17, 4.5, 0, 0, TAU); c.fill(); c.fillStyle = '#a58552'; c.beginPath(); c.moveTo(-9, -24); c.quadraticCurveTo(-8, -37, 0, -37); c.quadraticCurveTo(8, -37, 9, -24); c.fill();
    c.fillStyle = '#c0392b'; c.fillRect(-9, -28, 18, 3);
    // crow
    c.save(); c.translate(-14, -22 + Math.sin(e.t * 7) * 1.2); c.fillStyle = '#212121'; c.beginPath(); c.ellipse(0, 0, 5.5, 4, 0, 0, TAU); c.fill(); c.beginPath(); c.arc(-4, -3, 3, 0, TAU); c.fill(); c.fillStyle = '#ffb703'; c.beginPath(); c.moveTo(-6.5, -3.5); c.lineTo(-10, -2.5); c.lineTo(-6.5, -1.5); c.fill(); c.restore();
    if (cast) { const g = c.createRadialGradient(0, -2 + lift, 1, 0, -2 + lift, 26); g.addColorStop(0, 'rgba(210,255,170,0.8)'); g.addColorStop(1, 'rgba(179,136,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, -2 + lift, 26 + Math.sin(e.t * 30) * 2, 0, TAU); c.fill(); }
  }

  function drawChicken(c, e) {
    const f = e.face;
    const rage = e.rage;
    const flap = e.state === 'stomp' && e.z > 5 ? Math.sin(e.t * 30) * 0.7 : Math.sin(e.t * 4) * 0.08;
    c.scale(f, 1);
    const bounce = Math.abs(Math.sin(e.t * 6)) * (e.state === 'idle' ? 3 : 0);
    c.translate(0, -bounce);
    if (rage) { const g = c.createRadialGradient(0, 0, 30, 0, 0, 90); g.addColorStop(0, 'rgba(255,60,40,0)'); g.addColorStop(1, 'rgba(255,60,40,' + (0.28 + Math.sin(e.t * 12) * 0.1) + ')'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 90, 0, TAU); c.fill(); }
    // legs
    c.strokeStyle = '#f59f00'; c.lineWidth = 7; c.lineCap = 'round';
    const lw = e.state === 'idle' || e.sub === 'rush' ? Math.sin(e.t * 10) * 6 : 0;
    c.beginPath(); c.moveTo(-14, 34); c.lineTo(-16 + lw, 56); c.moveTo(14, 34); c.lineTo(16 - lw, 56); c.stroke();
    c.lineWidth = 4; for (const x of [-16 + lw, 16 - lw]) { c.beginPath(); c.moveTo(x, 56); c.lineTo(x - 9, 60); c.moveTo(x, 56); c.lineTo(x, 62); c.moveTo(x, 56); c.lineTo(x + 9, 60); c.stroke(); }
    // tail
    c.fillStyle = '#e8e8ee'; for (let i = 0; i < 4; i++) { c.save(); c.translate(-38, -6); c.rotate(-0.9 + i * 0.38); c.beginPath(); c.ellipse(-16, 0, 22, 8, 0, 0, TAU); c.fill(); c.restore(); }
    // body
    const bg = c.createRadialGradient(-10, -14, 8, 0, 0, 62); bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, '#dedee8');
    c.fillStyle = bg; c.beginPath(); c.ellipse(0, 4, 50, 46, 0, 0, TAU); c.fill();
    c.strokeStyle = '#b4b4c4'; c.lineWidth = 3; c.stroke();
    // wing
    c.save(); c.translate(-6, 6); c.rotate(flap);
    c.fillStyle = '#f2f2f8'; c.beginPath(); c.moveTo(0, -16); c.quadraticCurveTo(-34, -6, -30, 28); c.quadraticCurveTo(-8, 30, 12, 6); c.closePath(); c.fill(); c.strokeStyle = '#b4b4c4'; c.lineWidth = 2.5; c.stroke();
    c.strokeStyle = '#d0d0de'; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(-2 - i * 7, 6 + i * 5); c.quadraticCurveTo(-16 - i * 5, 12 + i * 4, -22 - i * 3, 24); c.stroke(); }
    c.restore();
    // head parts: comb, wattle
    c.fillStyle = '#e63946'; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(16 + i * 9 - 8, -42 - (i === 1 ? 6 : 0), 9, 0, TAU); c.fill(); }
    c.beginPath(); c.arc(28, -22, 5, 0, TAU); c.fill();
    c.fillStyle = '#e63946'; c.beginPath(); c.ellipse(46, 8, 5, 10 + Math.sin(e.t * 8) * 1, 0, 0, TAU); c.fill();
    // beak
    const open = e.state === 'eggs' || e.state === 'roar' || e.sub === 'rush' ? 7 : 2;
    c.fillStyle = '#ffb703'; c.beginPath(); c.moveTo(40, -8 - open * 0.4); c.lineTo(66, -2 - open * 0.3); c.lineTo(40, 0); c.closePath(); c.fill();
    c.fillStyle = '#f08c00'; c.beginPath(); c.moveTo(40, 1); c.lineTo(64, 0 + open * 0.2); c.lineTo(40, 6 + open); c.closePath(); c.fill();
    if (open > 3) { c.fillStyle = '#7a1f1c'; c.beginPath(); c.moveTo(41, 0); c.lineTo(60, -1); c.lineTo(41, 5 + open * 0.6); c.fill(); }
    // eye
    circ(c, 28, -14, 9, '#fff'); c.strokeStyle = '#222'; c.lineWidth = 2; c.beginPath(); c.arc(28, -14, 9, 0, TAU); c.stroke();
    const look = e.state === 'peck' || e.state === 'eggs' ? 0 : 0;
    circ(c, 31 + look, -13, rage ? 4.5 : 4, rage ? '#d00000' : '#111'); circ(c, 32.5, -14.5, 1.3, '#fff');
    c.strokeStyle = '#222'; c.lineWidth = 4; c.beginPath(); c.moveTo(16, -27); c.lineTo(38, -19); c.stroke();
    if (rage) { for (let i = 0; i < 2; i++) { const a = e.t * 3 + i * 3; c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 3; c.beginPath(); c.arc(22, -48 + i * 4, 6 + (a % 1) * 8, -2.4, -0.8); c.stroke(); } }
    if (e.state === 'dying') { c.strokeStyle = '#222'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(22, -20); c.lineTo(34, -8); c.moveTo(34, -20); c.lineTo(22, -8); c.stroke(); circ(c, 30, 6, 0, '#fff'); }
  }

  /* ------------------------------------------------------------------ */
  /* UI                                                                  */
  /* ------------------------------------------------------------------ */
  function drawHUD(c) {
    // hearts
    for (let i = 0; i < P.maxhp; i++) {
      const full = i < P.hp;
      const beat = full && P.hp <= 1 ? 1 + Math.sin(S.t * 10) * 0.08 : 1;
      PG.ui.heart(c, 32 + i * 34, 30, 12.5 * beat, full ? '#ff4d6d' : 'rgba(30,30,50,0.55)', '#2b1020');
    }
    // dash bar
    const dk = clamp(1 - P.dashCd / 1.0, 0, 1);
    c.fillStyle = 'rgba(20,24,40,0.6)'; PG.ui.roundRect(c, 18, 52, 94, 12, 6); c.fill();
    c.fillStyle = dk >= 1 ? '#80d8ff' : '#4a90b8'; PG.ui.roundRect(c, 20, 54, 90 * dk, 8, 4); c.fill();
    PG.ui.text(c, 'DASH', 120, 59, { size: 12, align: 'left', color: dk >= 1 ? '#bfeaff' : '#9fb4c4', stroke: '#14202b', strokeWidth: 3 });
    if (P.shades > 0) {
      c.fillStyle = 'rgba(20,24,40,0.6)'; PG.ui.roundRect(c, 18, 70, 94, 12, 6); c.fill();
      c.fillStyle = '#ffd166'; PG.ui.roundRect(c, 20, 72, 90 * clamp(P.shades / 12, 0, 1), 8, 4); c.fill();
      PG.ui.text(c, 'SHADES', 120, 77, { size: 12, align: 'left', color: '#ffe9a8', stroke: '#14202b', strokeWidth: 3 });
    }
    // score
    const pop = scorePop > 0 ? 1 + scorePop * 0.6 : 1;
    PG.ui.text(c, String(Math.round(shownScore)), W / 2, 30, { size: 40, color: '#fff', stroke: '#1d2a14', scale: pop, shadow: 'rgba(0,0,0,0.25)' });
    if (combo >= 2) {
      const m = comboMult();
      PG.ui.text(c, combo + ' HIT COMBO  x' + m, W / 2, 62, { size: 18, color: m >= 4 ? '#ff9f1c' : '#ffe066', stroke: '#1d2a14', scale: 1 + (comboT > 2.1 ? (comboT - 2.1) * 1.2 : 0) });
      c.fillStyle = 'rgba(20,24,40,0.55)'; PG.ui.roundRect(c, W / 2 - 60, 74, 120, 8, 4); c.fill();
      c.fillStyle = m >= 4 ? '#ff9f1c' : '#ffe066'; PG.ui.roundRect(c, W / 2 - 59, 75, 118 * clamp(comboT / 2.3, 0, 1), 6, 3); c.fill();
    }
    // wave + best
    PG.ui.text(c, 'WAVE ' + Math.max(1, wave), W - 24, 28, { size: 26, align: 'right', color: '#fff', stroke: '#1d2a14' });
    PG.ui.text(c, 'BEST ' + best, W - 24, 54, { size: 16, align: 'right', color: '#e6f4d0', stroke: '#1d2a14' });
    // boss bar
    const boss = enemies.find((e) => e.type === 'boss');
    if (boss) {
      const bw = 420, bx = W / 2 - bw / 2, by = 96;
      c.fillStyle = 'rgba(20,24,40,0.75)'; PG.ui.roundRect(c, bx - 4, by - 4, bw + 8, 22, 10); c.fill();
      c.fillStyle = '#5c1a1a'; PG.ui.roundRect(c, bx, by, bw, 14, 7); c.fill();
      c.fillStyle = '#ff7043'; PG.ui.roundRect(c, bx, by, Math.max(8, bw * clamp(boss.hpShown / boss.maxhp, 0, 1)), 14, 7); c.fill();
      c.fillStyle = '#ffd166'; PG.ui.roundRect(c, bx, by, Math.max(8, bw * clamp(boss.hp / boss.maxhp, 0, 1)), 14, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.3)'; PG.ui.roundRect(c, bx + 4, by + 2, Math.max(0, bw * clamp(boss.hp / boss.maxhp, 0, 1) - 8), 4, 2); c.fill();
      PG.ui.text(c, 'THE GIANT CHICKEN', W / 2, by + 36, { size: 15, color: '#fff', stroke: '#1d2a14' });
    }
    // charge ring around the llama
    if (P.charge > 0 && S.mode === 'play') {
      c.save(); c.translate(P.x, P.y + 4); c.scale(1, 0.65);
      c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(0, 0, 34, 0, TAU); c.stroke();
      c.strokeStyle = P.charge >= 1 ? '#eaffa8' : '#8bd43c'; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 34, -Math.PI / 2, -Math.PI / 2 + TAU * P.charge); c.stroke();
      c.restore();
    }
    // dash ready ring hint
    // wave banner
    if (bannerT > 0) {
      const t = 2.4 - bannerT, k = clamp(t / 0.35, 0, 1), out = clamp(bannerT / 0.4, 0, 1);
      const boss2 = wave % 5 === 0 && wstate !== 'clear';
      c.save(); c.globalAlpha = out;
      PG.ui.text(c, bannerTitle, W / 2, 218, { size: boss2 ? 70 : 62, color: boss2 ? '#ff6b6b' : '#ffd166', stroke: '#1d2a14', shadow: 'rgba(0,0,0,0.3)', scale: PG.ease.outBack(k), rotate: -0.03 });
      PG.ui.text(c, bannerSub, W / 2, 268, { size: 24, color: '#ffffff', stroke: '#1d2a14', scale: PG.ease.outBack(clamp((t - 0.15) / 0.3, 0, 1)) });
      c.restore();
    }
    // hints
    if (S.hintT < 16 && wave <= 1) {
      let h = '';
      if (S.hintT < 5.5) h = 'WASD / arrows to move   -   mouse to aim   -   CLICK to spit';
      else if (S.hintT < 10.5) h = 'HOLD the button to charge a MEGA-LOOGIE, release to splat';
      else h = 'SPACE / SHIFT to dash (you are invincible mid-roll!)';
      const al = clamp(Math.min(S.hintT % 5.5 < 0.4 ? (S.hintT % 5.5) / 0.4 : 1, 1), 0, 1);
      PG.ui.text(c, h, W / 2, H - 22, { size: 20, color: '#ffffff', stroke: '#1d2a14', alpha: al });
    }
    // touch dash button
    if (PTR.touch) {
      const rdy = P.dashCd <= 0;
      c.globalAlpha = 0.75; circ(c, W - 70, H - 80, 40, rdy ? 'rgba(128,216,255,0.55)' : 'rgba(60,80,100,0.5)'); c.globalAlpha = 1;
      c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(W - 70, H - 80, 40, 0, TAU); c.stroke();
      PG.ui.text(c, 'DASH', W - 70, H - 80, { size: 18, color: '#fff', stroke: '#14202b' });
    }
  }

  function drawCrosshair(c) {
    if (PTR.touch || !S.mouseSeen) return;
    const x = PTR.x, y = PTR.y, ch = P.charge;
    const r = 13 - ch * 4 + (P.cd > 0 ? 2 : 0);
    c.save(); c.translate(x, y); c.rotate(ch * 3);
    c.strokeStyle = '#1d2a14'; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
    c.strokeStyle = ch >= 1 ? '#eaffa8' : '#c8f26b'; c.lineWidth = 2.6; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
    for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.strokeStyle = '#1d2a14'; c.lineWidth = 5; c.beginPath(); c.moveTo(r + 2, 0); c.lineTo(r + 8, 0); c.stroke(); c.strokeStyle = '#c8f26b'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(r + 2, 0); c.lineTo(r + 8, 0); c.stroke(); }
    c.restore();
  }

  function drawTitle(c) {
    const t = S.t;
    // title llama scene
    c.save(); c.translate(TL.x, TL.y); c.scale(1.5, 1.5); c.translate(-TL.x, -TL.y);
    drawShadow(c, TL.x, TL.y + 17, 24, 7.5);
    drawLlama(c, TL);
    c.restore();
    for (let j = 0; j < titleGnomes.length; j++) {
      const g = titleGnomes[j];
      if (g.x > W + 40) continue;
      drawShadow(c, g.x, g.y + 12, 16, 5);
      c.save(); c.translate(g.x, g.y - 6); c.scale(1.5, 1.5);
      drawGnome(c, { t: t + j, face: -1, wob: j, state: 'walk', x: 0, y: 0 });
      if (g.flash > 0) { c.globalAlpha = 0.7; circ(c, 0, 0, 14, '#fff'); }
      c.restore();
    }
    for (const s of titleShots) drawShot(c, { x: s.x, y: s.y, vx: s.vx, vy: 0, r: 6.5, mega: false });
    const wob = Math.sin(t * 1.6) * 0.012;
    PG.ui.text(c, 'LLAMA', W / 2, 98, { size: 100, color: '#ffffff', stroke: '#1d2a14', strokeWidth: 16, shadow: 'rgba(0,0,0,0.35)', rotate: -0.04 + wob, scale: 1 + Math.sin(t * 3) * 0.015 });
    PG.ui.text(c, 'BLASTER', W / 2, 182, { size: 78, color: '#c8f26b', stroke: '#1d2a14', strokeWidth: 14, shadow: 'rgba(0,0,0,0.35)', rotate: 0.03 - wob });
    PG.ui.text(c, 'Defend the barn. Spit on everything.', W / 2, 250, { size: 26, color: '#fff', stroke: '#1d2a14' });
    const b = { x: PLAY_BTN.x, y: PLAY_BTN.y + Math.sin(t * 5) * 2, w: PLAY_BTN.w, h: PLAY_BTN.h, label: 'PLAY', color: '#ff7a59', size: 38 };
    PG.ui.button(game, c, b);
    PG.ui.panel(c, W / 2 - 340, 392, 680, 118, { color: 'rgba(20,32,18,0.82)', radius: 16 });
    PG.ui.text(c, 'Move: WASD / arrows      Aim: mouse      Spit: click', W / 2, 416, { size: 19, color: '#fff' });
    PG.ui.text(c, 'HOLD to charge a MEGA-LOOGIE      Dash roll: Space / Shift', W / 2, 444, { size: 19, color: '#c8f26b' });
    PG.ui.text(c, 'Chain kills for combos. Grab hay to heal, shades for triple spit.', W / 2, 472, { size: 17, color: '#d9e8c8' });
    PG.ui.text(c, 'Touch: left half moves + auto-fires, right half aims + fires', W / 2, 495, { size: 14, color: '#aac195', weight: 500 });
    if (best > 0) PG.ui.text(c, 'BEST ' + best, W - 28, 30, { size: 24, align: 'right', color: '#fff', stroke: '#1d2a14' });
  }

  function rankFor(s) { let r = RANKS[0][1]; RANKS.forEach((x) => { if (s >= x[0]) r = x[1]; }); return r; }

  function drawGameOver(c) {
    const k = PG.ease.outBack(clamp(S.overT / 0.5, 0, 1));
    c.fillStyle = 'rgba(10,18,8,' + 0.55 * clamp(S.overT / 0.4, 0, 1) + ')'; c.fillRect(0, 0, W, H);
    c.save(); c.translate(W / 2, H / 2); c.scale(k, k);
    PG.ui.panel(c, -260, -190, 520, 380, { color: 'rgba(24,36,20,0.96)', stroke: '#c8f26b', radius: 24 });
    PG.ui.text(c, S.overTitle, 0, -146, { size: S.overTitle.length > 14 ? 38 : 46, color: '#ff6b6b', stroke: '#1d2a14' });
    PG.ui.text(c, '"' + rankFor(score) + '"', 0, -98, { size: 26, color: '#ffd166' });
    PG.ui.text(c, String(score), 0, -42, { size: 70, color: '#fff', stroke: '#1d2a14' });
    if (S.newBest) PG.ui.text(c, 'NEW BEST!', 0, 10, { size: 26, color: '#80ed99', stroke: '#1d2a14', scale: 1 + Math.sin(S.overT * 8) * 0.06 });
    else PG.ui.text(c, 'Best ' + best, 0, 10, { size: 22, color: '#b8c9a8' });
    const acc = shotsFired ? Math.min(100, Math.round((shotsHit / shotsFired) * 100)) : 0;
    PG.ui.text(c, 'Wave ' + Math.max(1, wave) + '     Kills ' + kills + '     Best combo ' + bestCombo, 0, 58, { size: 20, color: '#dfe9d2' });
    PG.ui.text(c, 'Mega-loogies ' + megaFired + '     Hit rate ' + acc + '%', 0, 88, { size: 18, color: '#b8c9a8' });
    if (S.overT > 0.8) PG.ui.text(c, 'Press SPACE or tap to defend again', 0, 144, { size: 24, color: '#fff', scale: 1 + Math.sin(S.overT * 6) * 0.03 });
    c.restore();
  }

  /* ------------------------------------------------------------------ */
  /* Scene                                                               */
  /* ------------------------------------------------------------------ */
  resetRun();
  const scene = {
    enter() { S.mode = 'title'; S.t = 0; game.canvas.style.cursor = 'default'; setSong(SONG_FARM); },
    update,
    draw(c) {
      if (S.mode === 'title') { drawBackground(c); return drawTitleWorld(c); }
      drawWorld(c);
    },
    drawUI(c) {
      PG.blit(c, vignetteArt, 0, 0);
      if (S.mode === 'title') { drawTitle(c); return; }
      if (P.hp === 1 && S.mode === 'play') { c.fillStyle = 'rgba(255,0,0,' + (0.06 + Math.sin(S.t * 8) * 0.04) + ')'; c.fillRect(0, 0, W, H); }
      drawHUD(c);
      if (S.mode === 'play') drawCrosshair(c);
      if (S.mode === 'over') drawGameOver(c);
    },
  };
  function drawTitleWorld(c) {
    PG.blit(c, fgArt, 0, 490);
  }

  if (typeof window !== 'undefined') window.__llama = { S: S, get P() { return P; }, get enemies() { return enemies; }, get wave() { return wave; }, get score() { return score; } };
  game.setScene(scene);
  game.start();
})();
