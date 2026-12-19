/* BURGER BABEL  -  PreGames
 * A crane swings ingredients over the plate. Drop them with perfect timing and stack the
 * wobbliest, tallest burger the hungry customers have ever seen. Lean too far and it all comes down.
 * Controls: click / tap / Space to drop. P pause, M mute, F fullscreen.
 */
(function () {
  'use strict';

  const W = 960, H = 540;
  const BASE_X = 330, BASE_Y = H - 64; // plate centre / plate-top
  const TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'burger-babel', title: 'Burger Babel', width: W, height: H, bg: '#ffe2b0' });
  const fx = game.fx, audio = game.audio, input = game.input;

  /* ------------------------------------------------------------------ */
  /* Ingredient art (drawn centred on 0,0 inside a w x h box)            */
  /* ------------------------------------------------------------------ */
  function rr(c, x, y, w, h, r) { PG.ui.roundRect(c, x, y, w, h, r); }
  const INGR = {
    bunB: { name: 'BOTTOM BUN', w: 132, h: 26, draw(c, w, h) {
      const g = c.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, '#f2b45a'); g.addColorStop(1, '#d9892b');
      c.fillStyle = g; rr(c, -w / 2, -h / 2, w, h, 12); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.28)'; rr(c, -w / 2 + 8, -h / 2 + 3, w - 16, 5, 3); c.fill();
    } },
    bunT: { name: 'TOP BUN', w: 134, h: 38, draw(c, w, h) {
      const g = c.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, '#f6bf6a'); g.addColorStop(1, '#dc8d2c');
      c.fillStyle = g; c.beginPath(); c.moveTo(-w / 2, h / 2); c.lineTo(-w / 2, 2); c.quadraticCurveTo(-w / 2, -h / 2 - 6, 0, -h / 2 - 6); c.quadraticCurveTo(w / 2, -h / 2 - 6, w / 2, 2); c.lineTo(w / 2, h / 2 - 4); c.quadraticCurveTo(w / 2, h / 2, w / 2 - 8, h / 2); c.lineTo(-w / 2 + 8, h / 2); c.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - 4); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.ellipse(-18, -h / 2 + 5, 30, 5, -0.1, 0, TAU); c.fill();
      c.fillStyle = '#fff3d6';
      [[-34, -6, 0.4], [-14, -12, -0.5], [10, -13, 0.2], [32, -7, -0.4], [-2, -2, 0.6], [22, 1, 0.1], [-28, 4, -0.2]].forEach((s) => { c.save(); c.translate(s[0], s[1]); c.rotate(s[2]); c.beginPath(); c.ellipse(0, 0, 4, 2.2, 0, 0, TAU); c.fill(); c.restore(); });
    } },
    patty: { name: 'PATTY', w: 138, h: 22, draw(c, w, h) {
      const g = c.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, '#7b4a32'); g.addColorStop(1, '#4a2a1b');
      c.fillStyle = g; rr(c, -w / 2, -h / 2, w, h, 10); c.fill();
      c.strokeStyle = 'rgba(25,10,5,0.45)'; c.lineWidth = 3; c.lineCap = 'round';
      for (let x = -w / 2 + 14; x < w / 2 - 8; x += 18) { c.beginPath(); c.moveTo(x, -h / 2 + 5); c.lineTo(x + 8, h / 2 - 5); c.stroke(); }
      c.fillStyle = 'rgba(255,255,255,0.14)'; rr(c, -w / 2 + 8, -h / 2 + 2, w - 16, 4, 2); c.fill();
    } },
    cheese: { name: 'CHEESE', w: 142, h: 12, draw(c, w, h) {
      c.fillStyle = '#ffc928'; c.beginPath(); c.moveTo(-w / 2, -h / 2); c.lineTo(w / 2, -h / 2); c.lineTo(w / 2, h / 4); c.lineTo(w / 2 - 12, h / 2 + 8); c.lineTo(w / 2 - 22, h / 4); c.lineTo(-w / 2 + 26, h / 4); c.lineTo(-w / 2 + 16, h / 2 + 10); c.lineTo(-w / 2 + 6, h / 4); c.lineTo(-w / 2, h / 4); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(-w / 2 + 4, -h / 2 + 1, w - 8, 2.5);
    } },
    lettuce: { name: 'LETTUCE', w: 152, h: 14, draw(c, w, h) {
      c.fillStyle = '#6fbf3a'; c.beginPath(); c.moveTo(-w / 2, 0);
      for (let x = -w / 2; x <= w / 2; x += 6) c.lineTo(x, -h / 2 + Math.sin(x * 0.28) * 3.2 - 1);
      for (let x = w / 2; x >= -w / 2; x -= 6) c.lineTo(x, h / 2 + Math.sin(x * 0.28 + 1.5) * 3);
      c.closePath(); c.fill();
      c.strokeStyle = '#a6e06a'; c.lineWidth = 2; c.beginPath(); for (let x = -w / 2 + 4; x < w / 2; x += 6) c.lineTo(x, -h / 2 + 2 + Math.sin(x * 0.28) * 3); c.stroke();
    } },
    tomato: { name: 'TOMATO', w: 128, h: 14, draw(c, w, h) {
      c.fillStyle = '#e5322d'; rr(c, -w / 2, -h / 2, w, h, 6); c.fill();
      c.fillStyle = '#ff7a6b'; for (let x = -w / 2 + 16; x < w / 2 - 8; x += 26) { c.beginPath(); c.ellipse(x, 0, 7, 2.6, 0, 0, TAU); c.fill(); }
      c.fillStyle = '#ffe7a0'; for (let x = -w / 2 + 28; x < w / 2 - 8; x += 26) { c.beginPath(); c.arc(x, 0, 1.6, 0, TAU); c.fill(); }
    } },
    onion: { name: 'ONION', w: 120, h: 12, draw(c, w, h) {
      c.fillStyle = '#e9d5f0'; rr(c, -w / 2, -h / 2, w, h, 6); c.fill();
      c.strokeStyle = '#b48ad0'; c.lineWidth = 1.6; for (let x = -w / 2 + 14; x < w / 2 - 6; x += 22) { c.beginPath(); c.ellipse(x, 0, 8, 3.4, 0, 0, TAU); c.stroke(); }
    } },
    pickle: { name: 'PICKLES', w: 114, h: 11, draw(c, w, h) {
      c.fillStyle = '#5d9b2f'; rr(c, -w / 2, -h / 2, w, h, 5.5); c.fill();
      c.fillStyle = '#a5d36a'; for (let x = -w / 2 + 12; x < w / 2 - 8; x += 16) { c.beginPath(); c.arc(x, 0, 2.2, 0, TAU); c.fill(); }
    } },
    bacon: { name: 'BACON', w: 144, h: 11, draw(c, w, h) {
      c.fillStyle = '#c63a3a'; c.beginPath(); c.moveTo(-w / 2, 0);
      for (let x = -w / 2; x <= w / 2; x += 6) c.lineTo(x, -h / 2 + Math.sin(x * 0.22) * 2.6);
      for (let x = w / 2; x >= -w / 2; x -= 6) c.lineTo(x, h / 2 + Math.sin(x * 0.22) * 2.6);
      c.closePath(); c.fill();
      c.strokeStyle = '#f4b3a0'; c.lineWidth = 2.4; c.beginPath(); for (let x = -w / 2 + 4; x < w / 2; x += 6) c.lineTo(x, Math.sin(x * 0.22) * 2.6); c.stroke();
    } },
    egg: { name: 'FRIED EGG', w: 124, h: 16, draw(c, w, h) {
      c.fillStyle = '#fffdf6'; c.beginPath(); c.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU); c.fill();
      c.fillStyle = '#ffb81f'; c.beginPath(); c.arc(-6, -2, 10, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(-9, -5, 3, 0, TAU); c.fill();
    } },
  };
  const MIDDLE = ['patty', 'cheese', 'lettuce', 'tomato', 'onion', 'pickle', 'bacon', 'egg'];

  /* ------------------------------------------------------------------ */
  /* Customers                                                           */
  /* ------------------------------------------------------------------ */
  const CUSTOMERS = [
    { name: 'Hungry Hank', kind: 'human', skin: '#f1c27d', hat: '#e53935' },
    { name: 'Sir Reginald (a goat)', kind: 'goat', skin: '#efe6d8', hat: null },
    { name: 'Suspicious Raccoon', kind: 'raccoon', skin: '#8e9aa6', hat: null },
    { name: 'Alien Gary', kind: 'alien', skin: '#7edc8b', hat: null },
    { name: 'Grandma Turbo', kind: 'human', skin: '#f5cba7', hat: '#8e24aa' },
    { name: 'Chad the Gym Bro', kind: 'human', skin: '#d9a066', hat: '#1e88e5' },
    { name: 'Mr. Penguin', kind: 'penguin', skin: '#37474f', hat: null },
    { name: 'Dave (a ghost)', kind: 'ghost', skin: '#f3f6ff', hat: null },
  ];
  const LINES = {
    3: ['Chef\'s kiss!', 'Is this... art?', 'I will tell EVERYONE!', 'Marry me, burger!'],
    2: ['Decent. Barely.', 'Acceptable, mortal.', 'I have had worse.', 'Not bad, not bad.'],
    1: ['It leans. I lean too.', 'Gravity is optional?', 'Structurally, a crime.', 'Is it supposed to do that?'],
  };
  const CRASH = ['MY BURGER!!', 'LANDSLIDE!', 'Timber!!!', 'NOOOO!', 'Not the pickles!', 'Burgergeddon!'];
  const RANKS = [[0, 'Fry Cook Trainee'], [3, 'Grill Apprentice'], [6, 'Patty Wizard'], [10, 'Sultan of Stacks'], [15, 'Burger Baron'], [22, 'Legend of the Grill']];

  /* ------------------------------------------------------------------ */
  /* State                                                               */
  /* ------------------------------------------------------------------ */
  const S = { mode: 'title', t: 0, level: 0, lives: 3, score: 0, shown: 0, served: 0, combo: 0, bestCombo: 0, perfects: 0, cam: 0, camT: 0, sway: 0, kick: 0, kickT: 9, ratio: 0, ratioS: 0, timer: 0, newBest: false, wobbleWarn: 0, recipe: [], recipeIdx: 0, customer: CUSTOMERS[0], react: null, scorePop: 0, intro: 0 };
  let best = PG.save.get('bb-best', 0), bestServed = PG.save.get('bb-served', 0);
  let stack = [], debris = [], crane, item = null, slide = null, plateX = 0, lastLine = '';

  function newOrder() {
    const n = 2 + Math.min(S.level, 4) + (Math.random() < 0.5 ? 1 : 0);
    const mid = [];
    for (let i = 0; i < n; i++) { let k; do { k = pick(MIDDLE); } while (k === mid[mid.length - 1]); mid.push(k); }
    S.recipe = ['bunB'].concat(mid, ['bunT']);
    S.recipeIdx = 0;
    S.customer = pick(CUSTOMERS);
    S.react = null;
    stack = []; S.cam = 0; S.camT = 0; S.sway = 0; S.kick = 0; S.ratio = 0; S.ratioS = 0;
    spawnItem();
  }

  function startGame() {
    S.mode = 'play'; S.level = 0; S.lives = 3; S.score = 0; S.shown = 0; S.served = 0; S.combo = 0; S.bestCombo = 0; S.perfects = 0; S.newBest = false;
    debris.length = 0; slide = null; plateX = 0; fx.clear();
    crane = { t: 0, f: 1.5, x: BASE_X, prevX: BASE_X, vx: 0 };
    newOrder();
    audio.unlock(); audio.sfx('powerup'); audio.music.start(SONG);
    game.report('start');
  }

  const SONG = (function () {
    const chords = [[50, 54, 57], [43, 47, 50], [47, 50, 54], [45, 49, 52]]; // D G Bm A
    const bass = [], arp = [], lead = [];
    const r = PG.seeded(11);
    const sc = [74, 76, 78, 81, 83, 86];
    chords.forEach((ch) => {
      [1, 0, 1, 0, 1, 0, 1, 1].forEach((on) => bass.push(on ? ch[0] - 12 : 0));
      for (let i = 0; i < 8; i++) arp.push(i % 2 ? ch[(i >> 1) % 3] + 12 : 0);
      for (let i = 0; i < 8; i++) lead.push(r() < 0.5 ? sc[Math.floor(r() * sc.length)] : 0);
    });
    return { bpm: 118, bass: bass, arp: arp, lead: lead, leadType: 'triangle', drums: 'k.h.s.hhk.hks.h.' };
  })();

  /* ------------------------------------------------------------------ */
  /* Stack logic                                                         */
  /* ------------------------------------------------------------------ */
  const PLATE = { x: BASE_X, w: 210 };
  function stackH() { let h = 0; for (const p of stack) h += p.h; return h; }
  function curSway() { return S.ratioS * 0.1 * Math.sin(S.t * 2.5) + S.kick * Math.sin(S.kickT * 17) * Math.exp(-S.kickT * 3.2); }
  function topInfo() {
    const n = stack.length;
    if (!n) return { x: PLATE.x, w: PLATE.w, h: 0 };
    const t = stack[n - 1], a = curSway(), hh = stackH() - t.h / 2;
    return { x: BASE_X + (t.x - BASE_X) * Math.cos(a) + hh * Math.sin(a), w: t.w, h: stackH() };
  }
  function stackRatio() {
    // worst "overhang ratio" over all support layers (>=1 => it topples)
    let worst = 0;
    for (let i = -1; i < stack.length - 1; i++) {
      let m = 0, mx = 0;
      for (let j = i + 1; j < stack.length; j++) { const mass = stack[j].w * stack[j].h; m += mass; mx += mass * stack[j].x; }
      const sx = i < 0 ? PLATE.x : stack[i].x, sw = i < 0 ? PLATE.w : stack[i].w;
      worst = Math.max(worst, Math.abs(mx / m - sx) / (sw / 2));
    }
    return worst;
  }

  function spawnItem() {
    if (S.recipeIdx >= S.recipe.length) { item = null; return; }
    item = { k: S.recipe[S.recipeIdx], state: 'hang', x: 0, y: 0, vx: 0, vy: 0, rot: 0 };
  }

  function drop() {
    if (!item || item.state !== 'hang') return;
    item.state = 'fall'; item.vx = crane.vx * 0.5; item.vy = 40;
    audio.sfx('whoosh', 1.4);
  }

  function land() {
    const def = INGR[item.k];
    const top = topInfo();
    const dx = item.x - top.x;
    const overlap = Math.min(item.x + def.w / 2, top.x + top.w / 2) - Math.max(item.x - def.w / 2, top.x - top.w / 2);
    if (overlap < 16) return false; // keeps falling: a miss
    const perfect = Math.abs(dx) < 8 && stack.length > 0;
    const hh = stackH();
    const a = curSway();
    let lx = item.x - hh * Math.sin(a);
    if (perfect) { lx = stack[stack.length - 1].x; }
    stack.push({ k: item.k, x: lx, w: def.w, h: def.h, off: perfect ? 0 : dx, sq: 0.25 });
    S.recipeIdx++;
    S.kick = clamp(S.kick + (perfect ? 0.005 : 0.025) * PG.sign(dx || 1) + clamp(dx * 0.0006, -0.04, 0.04), -0.09, 0.09); S.kickT = 0;
    const px = item.x, py = BASE_Y - hh - def.h / 2 - S.cam;
    if (perfect) {
      S.combo++; S.perfects++; S.bestCombo = Math.max(S.bestCombo, S.combo);
      const pts = 50 * Math.min(S.combo, 8);
      add(pts);
      fx.text(px, py - 30, S.combo > 1 ? 'PERFECT x' + S.combo + '!' : 'PERFECT!', { color: '#fff176', size: 28 + Math.min(S.combo, 6) * 2, life: 1.1 });
      audio.sfx('chime', [0, 2, 4, 7, 9, 12, 14, 16][Math.min(S.combo - 1, 7)]); audio.sfx('coin');
      fx.burst(px, py, { count: 16, color: ['#fff176', '#ffd54f', '#ffffff'], speed: 260, gravity: 200, size: 4, shape: 'square', life: 0.7 });
      game.hitstop(0.03);
    } else {
      if (S.combo > 0) fx.text(px, py - 26, 'combo lost', { color: '#ffccbc', size: 18, life: 0.8 });
      S.combo = 0;
      add(10);
      audio.sfx('thud', 1.2); audio.sfx('plop');
      fx.burst(px, py + 6, { count: 8, color: ['#fff3d6', '#ffe0b2'], speed: 140, gravity: 400, size: 3, life: 0.4 });
    }
    fx.shake(perfect ? 2 : 4);
    S.ratio = stackRatio();
    item = null;
    if (S.ratio >= 1) { topple(); return true; }
    if (S.recipeIdx >= S.recipe.length) { serve(); return true; }
    S.camT = Math.max(0, stackH() - 230);
    spawnItem();
    return true;
  }

  function add(n) { S.score += n; S.scorePop = 0.25; }

  function lostItem() {
    // ingredient hit the floor
    S.combo = 0;
    audio.sfx('splat', 0.8);
    fx.text(item.x, H - 120, 'SPLAT!', { color: '#ffab91', size: 30 });
    fx.shake(5);
    strike('Dropped!');
    item = null;
    if (S.mode === 'play') spawnItem();
  }

  function strike(why) {
    S.lives--;
    S.combo = 0;
    fx.flash('#ff5252', 0.3);
    if (S.lives <= 0) gameOver();
    void why;
  }

  function topple() {
    // turn the stack into falling debris
    const a = curSway(), lean = PG.sign(stack[stack.length - 1].x - BASE_X) || 1;
    let h = 0;
    for (const p of stack) {
      const hh = h + p.h / 2;
      const lx = (p.x - BASE_X) * Math.cos(a) + hh * Math.sin(a);
      const ly = -hh * Math.cos(a) + (p.x - BASE_X) * Math.sin(a);
      debris.push({ k: p.k, x: BASE_X + lx, y: BASE_Y + ly - S.cam, vx: lean * (60 + h * 1.4 + rand(0, 80)), vy: -rand(80, 260), rot: a, vr: lean * rand(1.5, 5), w: p.w, h: p.h });
      h += p.h;
    }
    stack = [];
    S.mode = 'crash'; S.timer = 0;
    S.react = { text: pick(CRASH), t: 2, mood: 'angry' };
    audio.sfx('explode', 0.8); audio.sfx('hurt');
    fx.shake(14); fx.flash('#ff8a65', 0.35); game.hitstop(0.08);
    strike('Toppled');
  }

  function serve() {
    let sum = 0;
    stack.forEach((p) => (sum += Math.abs(p.off)));
    const avg = sum / stack.length;
    const stars = avg < 12 ? 3 : avg < 30 ? 2 : 1;
    const pts = 100 * stars + 20 * stack.length;
    add(pts);
    S.served++;
    S.mode = 'serve'; S.timer = 0;
    S.react = { text: pick(LINES[stars]), t: 2.4, mood: stars === 1 ? 'meh' : 'happy', stars: stars, pts: pts };
    if (stars === 3 && S.lives < 3) { S.lives++; fx.text(BASE_X, 120, '+1 PATIENCE', { color: '#ff8a80', size: 30, life: 1.5 }); }
    audio.sfx('win'); audio.sfx('coin');
    fx.flash('#fff3b0', 0.4);
    const hh = stackH();
    for (let i = 0; i < 26; i++) fx.burst(BASE_X + rand(-80, 80), BASE_Y - hh * rand(0.3, 1) - S.cam, { count: 1, color: ['#ffd54f', '#ff8a65', '#fff59d', '#80deea'], speed: 300, gravity: 300, size: 5, shape: 'square', life: 1.2 });
    slide = { x: 0, vx: 0 };
  }

  function gameOver() {
    S.mode = 'over'; S.timer = 0;
    audio.music.stop(); audio.sfx('lose');
    S.newBest = S.score > best;
    if (S.newBest) { best = S.score; PG.save.set('bb-best', best); }
    if (S.served > bestServed) { bestServed = S.served; PG.save.set('bb-served', bestServed); }
    game.report('gameover', { score: S.score, best: best, served: S.served });
  }

  /* ------------------------------------------------------------------ */
  /* Update                                                              */
  /* ------------------------------------------------------------------ */
  function updateCrane(dt) {
    crane.f = Math.min(3.4, 1.5 + S.level * 0.16);
    crane.t += dt * crane.f;
    const amp = Math.min(330, 190 + S.level * 22);
    const nx = BASE_X + Math.sin(crane.t) * amp;
    crane.vx = (nx - crane.x) / dt; crane.x = nx;
    if (item && item.state === 'hang') {
      const ang = -Math.cos(crane.t) * 0.22 * Math.min(1, crane.f / 2);
      item.x = crane.x + Math.sin(ang) * 74;
      item.y = 46 + Math.cos(ang) * 74 + INGR[item.k].h / 2;
      item.rot = ang;
    }
  }

  function updateCommon(dt) {
    S.t += dt;
    S.shown += (S.score - S.shown) * Math.min(1, dt * 9);
    if (S.scorePop > 0) S.scorePop -= dt;
    S.kickT += dt;
    S.ratioS = PG.damp(S.ratioS, S.ratio, 5, dt);
    S.cam = PG.damp(S.cam, S.camT, 3, dt);
    for (const p of stack) if (p.sq > 0) p.sq -= dt;
    if (S.react) { S.react.t -= dt; if (S.react.t <= 0 && S.mode === 'play') S.react = null; }
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.vy += 1300 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt;
      if (d.y > BASE_Y + 30 && d.vy > 0) { d.y = BASE_Y + 30; d.vy *= -0.35; d.vx *= 0.7; d.vr *= 0.6; if (Math.abs(d.vy) > 120) audio.sfx('tick', 0.6); else d.vy = 0; }
      if (d.x < -200 || d.x > W + 200) debris.splice(i, 1);
    }
  }

  const scene = {
    enter() { S.mode = 'title'; },
    update(dt) {
      updateCommon(dt);
      if (S.mode === 'title') {
        if (input.confirm()) startGame();
      } else if (S.mode === 'play') {
        S.level = Math.floor(S.served / 1);
        if (S.level > 8) S.level = 8;
        S.ratio = stackRatio();
        updateCrane(dt);
        if (S.ratio > 0.72 && Math.random() < dt * 2.2) fx.text(BASE_X + rand(-60, 60), BASE_Y - stackH() - S.cam - 40, '!', { color: '#ff5252', size: 28, life: 0.5 });
        if (S.ratio > 0.72 && !S.wobbleWarn) { S.wobbleWarn = 1; fx.text(BASE_X, 140, 'WOBBLY!!', { color: '#ff5252', size: 40, life: 1.2 }); audio.sfx('honk', 1.3); }
        if (S.ratio < 0.6) S.wobbleWarn = 0;
        if (input.confirm()) drop();
        if (item && item.state === 'fall') {
          item.vy += 1500 * dt; item.y += item.vy * dt; item.x += item.vx * dt; item.rot = PG.damp(item.rot, 0, 8, dt);
          const def = INGR[item.k];
          const surf = BASE_Y - stackH() - S.cam;
          if (item.y + def.h / 2 >= surf && item.y + def.h / 2 - item.vy * dt <= surf + 4) {
            if (!land()) { /* miss: keep falling */ }
          }
          if (item && item.y > H + 40) lostItem();
        }
      } else if (S.mode === 'crash') {
        S.timer += dt; crane.t += dt;
        if (S.timer > 1.8 && S.mode === 'crash') { debris.length = 0; newOrder(); S.mode = 'play'; }
      } else if (S.mode === 'serve') {
        S.timer += dt;
        if (slide) { slide.vx += 1600 * dt * (S.timer > 1.0 ? 1 : 0); slide.x += slide.vx * dt; }
        if (S.timer > 2.2) { slide = null; S.mode = 'play'; newOrder(); }
      } else if (S.mode === 'over') {
        if (S.timer < 9) S.timer += dt;
        if (S.timer > 0.9 && input.confirm()) startGame();
      }
    },

    draw(c) {
      drawBackground(c);
      drawCustomer(c);
      const sx = slide ? slide.x : 0;
      c.save(); c.translate(sx, 0);
      drawPlate(c);
      drawStack(c);
      c.restore();
      if (S.mode === 'play' || S.mode === 'crash' || S.mode === 'title') drawCrane(c);
      for (const d of debris) { c.save(); c.translate(d.x, d.y); c.rotate(d.rot); INGR[d.k].draw(c, d.w, d.h); c.restore(); }
      if (item && item.state === 'fall') { c.save(); c.translate(item.x, item.y); c.rotate(item.rot); INGR[item.k].draw(c, INGR[item.k].w, INGR[item.k].h); c.restore(); drawDropGuide(c); }
    },

    drawUI(c) {
      if (S.mode === 'title') drawTitle(c); else drawHUD(c);
      if (S.mode === 'over') drawOver(c);
    },
  };

  /* ------------------------------------------------------------------ */
  /* Drawing                                                             */
  /* ------------------------------------------------------------------ */
  const bgArt = PG.offscreen(W, H, (c) => {
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#ffd9a0'); g.addColorStop(1, '#ffb877'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    // retro diner wall stripes
    c.fillStyle = 'rgba(255,255,255,0.14)'; for (let x = 0; x < W; x += 60) c.fillRect(x, 0, 30, H - 120);
    // window
    c.fillStyle = '#8ad4ff'; rr(c, 70, 60, 200, 120, 12); c.fill();
    c.fillStyle = '#b8e8ff'; c.fillRect(74, 64, 192, 60);
    c.strokeStyle = '#6b3e26'; c.lineWidth = 8; rr(c, 70, 60, 200, 120, 12); c.stroke(); c.beginPath(); c.moveTo(170, 60); c.lineTo(170, 180); c.stroke();
    PG.ui.text(c, 'EAT', 170, 118, { size: 22, color: '#ff5252', stroke: '#fff', strokeWidth: 3 });
    // checkered floor
    for (let x = 0; x < W; x += 48) for (let y = H - 120; y < H; y += 24) { c.fillStyle = (x / 48 + (y - (H - 120)) / 24) % 2 === 0 ? '#fff4e0' : '#e0533d'; c.fillRect(x, y, 48, 24); }
    // counter
    c.fillStyle = '#6b3e26'; c.fillRect(0, H - 120, W, 14);
    c.fillStyle = '#8d5733'; c.fillRect(0, H - 108, W, 6);
  }, 1);

  function drawBackground(c) {
    PG.blit(c, bgArt, 0, 0);
    if (S.mode !== 'title') PG.ui.text(c, 'BURGER BABEL', 560, 60, { size: 34, color: '#fff3b0', stroke: '#e53935', strokeWidth: 8, alpha: 0.9 });
  }

  function drawPlate(c) {
    const y = BASE_Y - S.cam;
    if (y > H + 30) return;
    c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.ellipse(BASE_X, y + 14, 118, 12, 0, 0, TAU); c.fill();
    c.fillStyle = '#f5f5f5'; c.beginPath(); c.ellipse(BASE_X, y + 6, 112, 13, 0, 0, TAU); c.fill();
    c.fillStyle = '#dfe6ee'; c.beginPath(); c.ellipse(BASE_X, y + 3, 92, 8, 0, 0, TAU); c.fill();
    c.strokeStyle = '#4a90e2'; c.lineWidth = 3; c.beginPath(); c.ellipse(BASE_X, y + 6, 104, 11, 0, 0, TAU); c.stroke();
  }

  function drawStack(c) {
    if (!stack.length) return;
    const a = curSway();
    c.save();
    c.translate(BASE_X, BASE_Y - S.cam);
    c.rotate(a);
    let h = 0;
    for (const p of stack) {
      const sq = p.sq > 0 ? 1 + Math.sin((p.sq / 0.25) * Math.PI) * 0.16 : 1;
      c.save();
      c.translate(p.x - BASE_X, -(h + p.h / 2));
      c.scale(1 / sq, sq);
      INGR[p.k].draw(c, p.w, p.h);
      c.restore();
      h += p.h;
    }
    c.restore();
  }

  function drawCrane(c) {
    if (!crane) return;
    const px = crane.x;
    c.strokeStyle = '#37474f'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 22); c.lineTo(W, 22); c.stroke();
    c.fillStyle = '#546e7a'; rr(c, px - 22, 10, 44, 24, 6); c.fill();
    c.fillStyle = '#ffca28'; c.fillRect(px - 22, 10, 44, 6);
    if (item && item.state === 'hang') {
      c.strokeStyle = '#263238'; c.lineWidth = 3; c.beginPath(); c.moveTo(px, 34); c.lineTo(item.x, item.y - INGR[item.k].h / 2 - 6); c.stroke();
      c.fillStyle = '#90a4ae'; c.beginPath(); c.arc(item.x, item.y - INGR[item.k].h / 2 - 6, 5, 0, TAU); c.fill();
      c.save(); c.translate(item.x, item.y); c.rotate(item.rot); INGR[item.k].draw(c, INGR[item.k].w, INGR[item.k].h); c.restore();
      // drop guide
      drawDropGuide(c);
    }
  }

  function drawDropGuide(c) {
    if (!item) return;
    const surf = BASE_Y - stackH() - S.cam;
    const top = topInfo();
    const ix = item.x;
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 2; c.setLineDash([4, 8]);
    c.beginPath(); c.moveTo(ix, item.y + INGR[item.k].h / 2); c.lineTo(ix, surf); c.stroke(); c.setLineDash([]);
    // target tick on top surface
    const dx = ix - top.x;
    const good = Math.abs(dx) < 8;
    c.strokeStyle = good ? '#fff176' : 'rgba(255,255,255,0.4)'; c.lineWidth = good ? 4 : 2;
    c.beginPath(); c.moveTo(top.x - top.w / 2, surf + 1); c.lineTo(top.x + top.w / 2, surf + 1); c.stroke();
  }

  function drawFace(c, cu, mood, t) {
    const k = cu.kind;
    c.save();
    // body
    c.fillStyle = k === 'ghost' ? 'rgba(243,246,255,0.92)' : PG.shade(cu.skin, -0.25);
    if (k === 'ghost') { c.beginPath(); c.moveTo(-46, 50); c.lineTo(-46, -10); c.arc(0, -10, 46, Math.PI, 0); c.lineTo(46, 50); for (let i = 0; i < 4; i++) c.lineTo(46 - (i + 0.5) * 23, 40 + (i % 2 ? 0 : 8)); c.closePath(); c.fill(); }
    else { rr(c, -44, 30, 88, 60, 16); c.fill(); }
    if (k === 'penguin') { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, 56, 26, 30, 0, 0, TAU); c.fill(); }
    // ears etc (behind head)
    if (k === 'goat') { c.fillStyle = '#efe6d8'; c.beginPath(); c.ellipse(-44, -4, 16, 7, 0.4, 0, TAU); c.ellipse(44, -4, 16, 7, -0.4, 0, TAU); c.fill(); c.strokeStyle = '#8d6e63'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(-18, -34); c.quadraticCurveTo(-30, -62, -14, -66); c.moveTo(18, -34); c.quadraticCurveTo(30, -62, 14, -66); c.stroke(); }
    if (k === 'raccoon') { c.fillStyle = cu.skin; c.beginPath(); c.arc(-30, -34, 12, 0, TAU); c.arc(30, -34, 12, 0, TAU); c.fill(); }
    if (k === 'alien') { c.fillStyle = cu.skin; c.fillRect(-2, -68, 4, 22); c.beginPath(); c.arc(0, -70, 7, 0, TAU); c.fill(); }
    // head
    c.fillStyle = cu.skin;
    if (k === 'alien') { c.beginPath(); c.ellipse(0, -4, 36, 44, 0, 0, TAU); c.fill(); }
    else if (k === 'ghost') { /* body is head */ }
    else { c.beginPath(); c.arc(0, 0, 40, 0, TAU); c.fill(); }
    if (k === 'raccoon') { c.fillStyle = '#263238'; c.beginPath(); c.ellipse(-15, -4, 17, 10, 0.2, 0, TAU); c.ellipse(15, -4, 17, 10, -0.2, 0, TAU); c.fill(); c.fillStyle = '#eceff1'; c.beginPath(); c.ellipse(0, 14, 20, 16, 0, 0, TAU); c.fill(); }
    if (k === 'penguin') { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, 6, 30, 30, 0, 0, TAU); c.fill(); c.fillStyle = '#ffa726'; c.beginPath(); c.moveTo(-9, 8); c.lineTo(9, 8); c.lineTo(0, 22); c.closePath(); c.fill(); }
    if (k === 'goat') { c.fillStyle = '#efe6d8'; c.beginPath(); c.moveTo(-8, 34); c.lineTo(8, 34); c.lineTo(0, 62); c.closePath(); c.fill(); }
    if (cu.hat) { c.fillStyle = cu.hat; c.beginPath(); c.arc(0, -16, 38, Math.PI * 1.05, Math.PI * 1.95); c.fill(); c.fillRect(-4, -58, 40, 8); }
    // eyes
    const ey = k === 'alien' ? -8 : -6;
    const eyeR = k === 'alien' ? 11 : 8;
    const px = Math.sin(t * 1.5) * 2;
    c.fillStyle = k === 'alien' ? '#1b1b2f' : '#fff';
    c.beginPath(); c.ellipse(-16, ey, eyeR, eyeR * (mood === 'angry' ? 0.8 : 1.1), 0, 0, TAU); c.ellipse(16, ey, eyeR, eyeR * (mood === 'angry' ? 0.8 : 1.1), 0, 0, TAU); c.fill();
    if (k !== 'alien') { c.fillStyle = '#212121'; c.beginPath(); c.arc(-16 + px, ey + 1, 3.6, 0, TAU); c.arc(16 + px, ey + 1, 3.6, 0, TAU); c.fill(); }
    if (mood === 'angry') { c.strokeStyle = '#3e2723'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(-28, ey - 14); c.lineTo(-8, ey - 7); c.moveTo(28, ey - 14); c.lineTo(8, ey - 7); c.stroke(); }
    // mouth
    c.strokeStyle = '#4e342e'; c.lineWidth = 3.5; c.lineCap = 'round';
    c.beginPath();
    const my = k === 'raccoon' ? 22 : 20;
    if (mood === 'happy') { c.fillStyle = '#7b1e1e'; c.arc(0, my - 2, 12, 0.1, Math.PI - 0.1); c.closePath(); c.fill(); }
    else if (mood === 'angry') { c.arc(0, my + 12, 11, Math.PI + 0.3, TAU - 0.3); c.stroke(); }
    else if (mood === 'meh') { c.moveTo(-9, my + 4); c.lineTo(9, my + 2); c.stroke(); }
    else { c.moveTo(-8, my + 3); c.quadraticCurveTo(0, my + 8, 8, my + 3); c.stroke(); }
    c.restore();
  }

  function drawCustomer(c) {
    const cu = S.customer;
    if (S.mode === 'title') return;
    const mood = S.react ? S.react.mood : S.mode === 'over' ? 'angry' : 'wait';
    const bob = Math.sin(S.t * 3) * 3;
    c.save(); c.translate(790, H - 190 + bob);
    c.fillStyle = 'rgba(0,0,0,0.15)'; c.beginPath(); c.ellipse(0, 112 - bob, 60, 9, 0, 0, TAU); c.fill();
    drawFace(c, cu, mood, S.t);
    c.restore();
    // counter front covers the customer's body
    c.fillStyle = '#6b3e26'; c.fillRect(690, H - 120, 200, 14);
    // order ticket
    const bx = 690, by = 78;
    PG.ui.panel(c, bx, by, 220, 36 + S.recipe.length * 22, { color: '#fffdf2', stroke: '#b0856a', radius: 8 });
    PG.ui.text(c, S.customer.name.toUpperCase(), bx + 110, by + 16, { size: 13, color: '#6b3e26' });
    for (let i = 0; i < S.recipe.length; i++) {
      const n = S.recipe[S.recipe.length - 1 - i]; const idx = S.recipe.length - 1 - i;
      const done = idx < S.recipeIdx, cur = idx === S.recipeIdx;
      PG.ui.text(c, (done ? 'OK  ' : cur ? '>  ' : '    ') + INGR[n].name, bx + 18, by + 40 + i * 22, { size: 15, align: 'left', color: done ? '#a5a5a5' : cur ? '#e53935' : '#4e342e', weight: cur ? 700 : 500 });
    }
    if (S.react) {
      const r = S.react;
      const w = Math.max(160, r.text.length * 10 + 24);
      const x0 = clamp(790 - w / 2, 8, W - w - 8), y0 = H - 330;
      PG.ui.panel(c, x0, y0, w, 40, { color: '#ffffff', stroke: '#37474f', radius: 14, shadow: false, lineWidth: 3 });
      PG.ui.text(c, r.text, x0 + w / 2, y0 + 21, { size: 18, color: '#263238' });
      if (r.stars) { for (let i = 0; i < 3; i++) PG.ui.star(c, 790 - 30 + i * 30, y0 - 18, 13, i < r.stars ? '#ffc107' : 'rgba(0,0,0,0.2)'); }
    }
  }

  function drawHUD(c) {
    const pop = S.scorePop > 0 ? 1 + S.scorePop * 1.0 : 1;
    PG.ui.text(c, String(Math.round(S.shown)), 24, 40, { size: 44, align: 'left', color: '#fff', stroke: '#6b3e26', scale: pop });
    PG.ui.text(c, 'BURGERS ' + S.served + '   BEST ' + best, 26, 76, { size: 16, align: 'left', color: '#fff', stroke: '#6b3e26' });
    for (let i = 0; i < 3; i++) PG.ui.heart(c, W - 34 - i * 40, 34, 15, i < S.lives ? '#ff5252' : 'rgba(60,30,20,0.35)', '#6b3e26');
    PG.ui.text(c, 'PATIENCE', W - 94, 62, { size: 12, color: '#fff', stroke: '#6b3e26' });
    if (S.combo >= 2) PG.ui.text(c, 'PERFECT STREAK x' + S.combo, 26, 104, { size: 22, align: 'left', color: '#fff176', stroke: '#6b3e26' });
    if (S.mode === 'play' && S.served === 0 && stack.length < 2) PG.ui.text(c, 'Tap / Space to drop. Line it up with the dotted guide!', W / 2, H - 22, { size: 19, color: '#fff', stroke: '#6b3e26' });
    // wobble meter
    if (S.mode === 'play' && stack.length > 1) {
      const m = clamp(S.ratioS, 0, 1);
      const x = 24, y = H - 150, w = 14, h = 100;
      c.fillStyle = 'rgba(40,20,10,0.4)'; rr(c, x, y, w, h, 7); c.fill();
      c.fillStyle = m > 0.72 ? '#ff5252' : m > 0.45 ? '#ffb300' : '#7cd35a'; rr(c, x, y + h * (1 - m), w, h * m, 7); c.fill();
      PG.ui.text(c, 'WOBBLE', x + 7, y - 10, { size: 12, color: '#fff', stroke: '#6b3e26' });
    }
  }

  function drawTitle(c) {
    const t = S.t;
    c.fillStyle = 'rgba(40,20,10,0.35)'; c.fillRect(0, 0, W, H);
    // decorative falling burger on title
    c.save(); c.translate(W / 2, 330); const sway = Math.sin(t * 2) * 0.07; c.rotate(sway);
    let h = 0; ['bunB', 'patty', 'cheese', 'lettuce', 'tomato', 'patty', 'bunT'].forEach((k) => { const d = INGR[k]; c.save(); c.translate(Math.sin(t * 2 + h * 0.05) * 6, -(h + d.h / 2)); d.draw(c, d.w, d.h); c.restore(); h += d.h; }); c.restore();
    PG.ui.text(c, 'BURGER', W / 2, 78, { size: 92, color: '#fff3b0', stroke: '#b71c1c', shadow: 'rgba(0,0,0,0.3)', rotate: -0.03 });
    PG.ui.text(c, 'BABEL', W / 2, 150, { size: 78, color: '#ff8a65', stroke: '#4e1b10', shadow: 'rgba(0,0,0,0.3)', rotate: 0.03 });
    const b = { x: W / 2 - 115, y: 390 + Math.sin(t * 5) * 2, w: 230, h: 66, label: 'PLAY', color: '#43a047', size: 36 };
    PG.ui.button(game, c, b);
    PG.ui.text(c, 'Tap / Space drops the ingredient. Stack it tall. Do not lean.', W / 2, 492, { size: 20, color: '#fff', stroke: '#4e1b10' });
    PG.ui.text(c, 'Perfect landings = combos. 3-star burgers refill your patience.', W / 2, 518, { size: 17, color: '#ffe0b2', stroke: '#4e1b10' });
    if (best > 0) PG.ui.text(c, 'BEST ' + best, W - 30, 34, { size: 24, align: 'right', color: '#fff', stroke: '#6b3e26' });
  }

  function drawOver(c) {
    const k = PG.ease.outBack(clamp(S.timer / 0.5, 0, 1));
    c.fillStyle = 'rgba(30,12,6,' + 0.55 * clamp(S.timer / 0.4, 0, 1) + ')'; c.fillRect(0, 0, W, H);
    c.save(); c.translate(W / 2, H / 2); c.scale(k, k);
    PG.ui.panel(c, -250, -165, 500, 330, { color: 'rgba(60,28,14,0.96)', stroke: '#ffca28', radius: 24 });
    PG.ui.text(c, 'KITCHEN CLOSED!', 0, -122, { size: 50, color: '#ff8a65', stroke: '#2b110a' });
    let rank = RANKS[0][1]; RANKS.forEach((r) => { if (S.served >= r[0]) rank = r[1]; });
    PG.ui.text(c, '"' + rank + '"', 0, -76, { size: 26, color: '#ffd54f' });
    PG.ui.text(c, String(S.score), 0, -26, { size: 68, color: '#fff', stroke: '#2b110a' });
    if (S.newBest) PG.ui.text(c, 'NEW BEST!', 0, 22, { size: 26, color: '#a5d6a7', stroke: '#2b110a', scale: 1 + Math.sin(S.t * 8) * 0.06 });
    else PG.ui.text(c, 'Best ' + best, 0, 22, { size: 22, color: '#d7b8a8' });
    PG.ui.text(c, 'Burgers served ' + S.served + '    Perfects ' + S.perfects + '    Best streak ' + S.bestCombo, 0, 64, { size: 19, color: '#ffe0b2' });
    if (S.timer > 0.9) PG.ui.text(c, 'Press SPACE or tap to cook again', 0, 118, { size: 24, color: '#fff', scale: 1 + Math.sin(S.t * 6) * 0.03 });
    c.restore();
  }

  S.recipe = ['bunB', 'patty', 'cheese', 'bunT'];
  crane = { t: 0, f: 1.5, x: BASE_X, prevX: BASE_X, vx: 0 };
  game.setScene(scene);
  game.start();
})();
