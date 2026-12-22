/* PENGUIN ROCKET  -  PreGames
 * A determined penguin, a pathetic launcher, and one very big dream: the Moon.
 * Aim & launch, boost with the hot-sauce rocket, bounce off whales, dodge seagulls and thunderclouds,
 * collect fish, then spend your cash in the upgrade shop and go higher.
 *
 * AIM:     drag back from the penguin and release   (or W/S angle, A/D power, Space to launch)
 * FLIGHT:  hold mouse / Space = rocket boost (mouse also steers toward the pointer), W/S or Up/Down = pitch
 * P pause, M mute, F fullscreen
 */
(function () {
  'use strict';

  const W = 960, H = 540, TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'penguin-rocket', title: 'Penguin Rocket', width: W, height: H, bg: '#7ec8ff' });
  const fx = game.fx, audio = game.audio, input = game.input;

  const MOON_Y = 32000, CELL = 500, PX = 330, GROUND_SY = H * 0.64;
  const G0 = 720;

  /* ------------------------------------------------------------------ */
  /* Upgrades + save                                                     */
  /* ------------------------------------------------------------------ */
  const UPS = [
    { id: 'sling', name: 'Rubber Band of Destiny', desc: 'Launch harder', base: 22 },
    { id: 'fuel', name: 'Fish-Oil Tank', desc: 'More boost time (smells awful)', base: 28 },
    { id: 'thrust', name: 'Hot Sauce Booster', desc: 'A much angrier rocket', base: 36 },
    { id: 'wings', name: 'Flappier Wings', desc: 'Turn faster, fall slower', base: 30 },
    { id: 'bounce', name: 'Bouncy Belly', desc: 'Bounce more off everything', base: 26 },
    { id: 'magnet', name: 'Sardine Magnet', desc: 'Pulls in fish and cans', base: 18 },
  ];
  const LVL_NAMES = ['Pathetic', 'Okay-ish', 'Decent', 'Spicy', 'Serious', 'Extreme', 'Ridiculous', 'Illegal', 'Forbidden', 'Mythical', 'MAX'];
  const MAXL = 10;
  const defaultSave = { cash: 0, up: {}, bestAlt: 0, bestDist: 0, runs: 0, won: false, moons: 0 };
  let sv = Object.assign({}, defaultSave, PG.save.get('penguin-save', {}));
  sv.up = Object.assign({}, sv.up);
  function persist() { PG.save.set('penguin-save', sv); }
  function lvl(id) { return sv.up[id] || 0; }
  function cost(u) { return Math.round(u.base * Math.pow(1.55, lvl(u.id))); }

  const ZONES = [
    { from: 0, name: 'ARCTIC OCEAN', line: 'Cold. Wet. Hopeful.', sky: ['#7ec8ff', '#cdeeff'] },
    { from: 1800, name: 'CLOUD KINGDOM', line: 'Please stop screaming at the clouds.', sky: ['#5aa9f0', '#bfe3ff'] },
    { from: 5000, name: 'STRATOSPHERE', line: 'Birds? Where we are going, there are no birds.', sky: ['#2c4fa8', '#6d9be0'] },
    { from: 10000, name: 'OUTER SPACE', line: 'You are a penguin in space. Think about that.', sky: ['#07071a', '#1a1245'] },
    { from: 22000, name: 'NEARLY THERE', line: 'The Moon looks bigger. Or you are just dizzy.', sky: ['#05050f', '#241a52'] },
  ];
  const RANKS = [[0, 'Sad Waddler'], [400, 'Wobbly Flapper'], [1500, 'Cloud Tickler'], [4000, 'Sky Menace'], [8000, 'Stratosphere Dad'], [16000, 'Astro-Nut'], [32000, 'Moon Penguin']];

  function zoneOf(alt) { let z = 0; for (let i = 0; i < ZONES.length; i++) if (alt >= ZONES[i].from) z = i; return z; }

  /* ------------------------------------------------------------------ */
  /* State                                                               */
  /* ------------------------------------------------------------------ */
  const S = { mode: 'title', t: 0, aimAngle: 0.95, aimPower: 0.75, drag: false, timer: 0, camX: 0, camY: 0, zoom: 1, shopSel: 0, seed: 1, banner: null, last: null, shake: 0, winT: 0, msg: null };
  let R = null;           // current run
  let objs = [], cellSet = new Set(), grounds = [], groundGenX = 0, trail = [];

  function newRun() {
    const fuelMax = 0.7 + 0.5 * lvl('fuel');
    R = { x: 0, y: 70, vx: 0, vy: 0, heading: 1, fuel: fuelMax, fuelMax: fuelMax, stun: 0, coins: 0, fuelCans: 0, dist: 0, maxAlt: 0, t: 0, bounces: 0, zone: 0, flap: 0, boosting: false, face: 'happy', faceT: 0, topSpeed: 0, hits: 0, onGround: false, restT: 0, popped: 0, rings: 0, wonRun: false };
    objs = []; cellSet = new Set(); grounds = []; trail = []; groundGenX = -400;
    S.seed = Math.floor(rand(1, 1e6));
    S.camX = 0; S.camY = 0; S.zoom = 1; S.banner = null; S.msg = null;
    fx.clear();
  }

  /* ------------------------------------------------------------------ */
  /* World generation                                                    */
  /* ------------------------------------------------------------------ */
  function genCell(cx, cy) {
    const rnd = PG.seeded((cx * 73856093) ^ (cy * 19349663) ^ S.seed);
    const y0 = cy * CELL, x0 = cx * CELL;
    if (y0 >= MOON_Y - 300) return;
    const z = zoneOf(y0);
    const add = (k, extra) => objs.push(Object.assign({ k: k, x: x0 + rnd() * CELL, y: y0 + rnd() * CELL, bx: 0, ph: rnd() * TAU, dead: 0, t: 0 }, extra || {}));
    const roll = rnd();
    if (z === 0) {
      if (roll < 0.55) coinsAt(rnd, x0 + rnd() * CELL, y0 + rnd() * CELL);
      else if (roll < 0.78) add('gull', { r: 28 });
      else if (roll < 0.92) add('balloon', { r: 30 });
      else add('fuel', { r: 24 });
    } else if (z === 1) {
      if (roll < 0.35) coinsAt(rnd, x0 + rnd() * CELL, y0 + rnd() * CELL);
      else if (roll < 0.5) add('gull', { r: 28 });
      else if (roll < 0.74) add('storm', { r: 52 });
      else if (roll < 0.86) add('balloon', { r: 30 });
      else if (roll < 0.95) add('fuel', { r: 24 });
      else add('ring', { r: 50 });
    } else if (z === 2) {
      if (roll < 0.38) coinsAt(rnd, x0 + rnd() * CELL, y0 + rnd() * CELL);
      else if (roll < 0.58) add('ring', { r: 50 });
      else if (roll < 0.74) add('fuel', { r: 24 });
      else if (roll < 0.88) add('storm', { r: 52 });
      else add('balloon', { r: 30 });
    } else {
      if (roll < 0.38) coinsAt(rnd, x0 + rnd() * CELL, y0 + rnd() * CELL);
      else if (roll < 0.62) add('ufo', { r: 46 });
      else if (roll < 0.8) add('ring', { r: 50 });
      else add('fuel', { r: 24 });
    }
    for (const o of objs) if (!o.bx) o.bx = o.x;
  }

  function coinsAt(rnd, x, y) {
    const n = 4 + Math.floor(rnd() * 4), arc = rnd() < 0.5;
    for (let i = 0; i < n; i++) objs.push({ k: 'coin', x: x + i * 44, y: y + (arc ? Math.sin((i / (n - 1)) * Math.PI) * 60 : 0), bx: x + i * 44, ph: i * 0.6, r: 16, dead: 0, t: 0 });
  }

  function genWorld() {
    const lookX = 1800 + Math.abs(R.vx) * 0.7, lookY = 1500 + Math.abs(R.vy) * 0.7;
    const cx0 = Math.floor((S.camX - 900) / CELL), cx1 = Math.floor((S.camX + lookX) / CELL);
    const cy0 = Math.max(1, Math.floor((S.camY - 900) / CELL)), cy1 = Math.floor((S.camY + lookY) / CELL);
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
      const key = cx + ',' + cy;
      if (cx < 1 || cellSet.has(key)) continue;
      cellSet.add(key); genCell(cx, cy);
    }
    // ground features (trampolines)
    while (groundGenX < S.camX + 3200) {
      groundGenX += rand(520, 1100);
      const whale = Math.random() < 0.3;
      grounds.push({ k: whale ? 'whale' : 'berg', x: groundGenX, w: whale ? 230 : 170, bounce: whale ? 1050 : 720, t: 0 });
    }
    objs = objs.filter((o) => o.x > S.camX - 1700 && !(o.dead > 1));
    grounds = grounds.filter((g) => g.x > S.camX - 1700);
  }

  /* ------------------------------------------------------------------ */
  /* Flow                                                                */
  /* ------------------------------------------------------------------ */
  const SONG = (function () {
    const chords = [[45, 48, 52], [41, 45, 48], [48, 52, 55], [43, 47, 50]];
    const bass = [], arp = [], lead = [];
    const r = PG.seeded(33);
    const sc = [69, 72, 74, 76, 79, 81];
    chords.forEach((ch) => {
      [1, 0, 0, 1, 0, 1, 1, 0].forEach((on) => bass.push(on ? ch[0] - 12 : 0));
      for (let i = 0; i < 8; i++) arp.push(i % 2 === 0 ? ch[(i >> 1) % 3] + 12 : 0);
      for (let i = 0; i < 8; i++) lead.push(r() < 0.5 ? sc[Math.floor(r() * sc.length)] : 0);
    });
    return { bpm: 126, bass: bass, arp: arp, lead: lead, leadType: 'square', drums: 'k.h.s.h.k.hks.h.' };
  })();

  function toAim() {
    newRun();
    S.mode = 'aim'; S.drag = false; S.timer = 0;
    S.aimAngle = clamp(S.aimAngle, 0.2, 1.45);
  }

  function launch() {
    const v0 = 600 + S.aimPower * (380 + 110 * lvl('sling'));
    R.vx = Math.cos(S.aimAngle) * v0; R.vy = Math.sin(S.aimAngle) * v0;
    R.heading = S.aimAngle;
    S.mode = 'flight'; S.drag = false;
    audio.unlock(); audio.sfx('boing'); audio.sfx('whoosh');
    fx.shake(8);
    audio.music.start(SONG);
    game.report('start');
  }

  function dist2(a, b, c, d) { return Math.hypot(a - c, b - d); }

  function hitFx(o, text, color) {
    R.face = 'hurt'; R.faceT = 0.7; R.hits++;
    fx.shake(10); game.hitstop(0.07); fx.flash(color || '#ff5252', 0.25);
    audio.sfx('hurt');
    R.msg = null;
    S.msg = { text: text, t: 1.6 };
    void o;
  }

  function endRun() {
    S.mode = 'summary';
    S.timer = 0;
    audio.music.stop();
    const alt = Math.floor(R.maxAlt), dist = Math.floor(R.dist);
    const cash = R.coins * 2 + Math.floor(dist / 60) + Math.floor(alt / 12) + R.rings * 5 + (R.wonRun ? (sv.won ? 400 : 1500) : 0);
    S.last = { alt: alt, dist: dist, coins: R.coins, cash: cash, rings: R.rings, bounces: R.bounces, top: Math.round(R.topSpeed), won: R.wonRun, newAlt: alt > sv.bestAlt, newDist: dist > sv.bestDist };
    sv.cash += cash; sv.runs++;
    if (alt > sv.bestAlt) sv.bestAlt = alt;
    if (dist > sv.bestDist) sv.bestDist = dist;
    if (R.wonRun) { sv.won = true; sv.moons++; }
    persist();
    game.report('gameover', { score: alt, best: sv.bestAlt, distance: dist });
  }

  function winRun() {
    R.wonRun = true; S.mode = 'win'; S.winT = 0;
    audio.music.stop(); audio.sfx('win'); audio.sfx('powerup');
    fx.flash('#ffffff', 0.6);
    for (let i = 0; i < 60; i++) fx.burst(rand(0, W), rand(0, H * 0.5), { count: 1, color: ['#ffd54f', '#ff6fa5', '#80d8ff', '#ffffff'], speed: 200, gravity: 150, size: 6, shape: 'square', life: 2 });
  }

  /* ------------------------------------------------------------------ */
  /* Flight physics                                                      */
  /* ------------------------------------------------------------------ */
  function updateFlight(dt) {
    const p = R;
    p.t += dt; p.flap += dt * (8 + Math.hypot(p.vx, p.vy) * 0.004);
    if (p.stun > 0) p.stun -= dt;
    if (p.faceT > 0) { p.faceT -= dt; if (p.faceT <= 0) p.face = 'happy'; }
    const alt = Math.max(0, p.y);
    const dens = clamp(1 - alt / 9000, 0.12, 1);
    const speed = Math.hypot(p.vx, p.vy);
    p.topSpeed = Math.max(p.topSpeed, speed);

    // steering (pitch): keyboard or pointer
    const ptr = input.pointer;
    const turn = 1.3 + 0.12 * lvl('wings');
    let want = 0;
    const kUp = input.down('KeyW', 'ArrowUp'), kDn = input.down('KeyS', 'ArrowDown');
    if (kUp || kDn) want = (kUp ? 1 : 0) - (kDn ? 1 : 0);
    let ptrHeading = null;
    if (ptr.down) { const px = ptrToWorldDir(); ptrHeading = px; }
    if (speed > 80) {
      let h = Math.atan2(p.vy, p.vx);
      if (ptrHeading !== null) { let d = ptrHeading - h; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; h += clamp(d, -turn * dt, turn * dt); }
      else if (want) h += want * turn * dt;
      else {
        // gentle auto-levelling glide when wings are upgraded
        const g = lvl('wings'); if (g > 0 && p.y > 40) { const target = -0.15; let d = target - h; h += clamp(d, -0.15 * g * dt, 0.15 * g * dt) * 0.5; }
      }
      // turning is not free: induced drag bleeds speed (wings reduce it), so you cannot hover with the pitch keys
      const turned = Math.abs(h - Math.atan2(p.vy, p.vx));
      const sp2 = speed * Math.exp(-(0.5 - 0.03 * lvl('wings')) * Math.min(turned, 1));
      p.vx = Math.cos(h) * sp2; p.vy = Math.sin(h) * sp2;
    }
    const heading = Math.atan2(p.vy, p.vx);
    p.heading = PG.damp(p.heading, heading, 12, dt);

    // boost
    const boostIn = input.down('Space') || ptr.down;
    p.boosting = false;
    if (boostIn && p.fuel > 0 && p.stun <= 0) {
      p.boosting = true; p.fuel = Math.max(0, p.fuel - dt);
      const acc = 900 + 120 * lvl('thrust');
      p.vx += Math.cos(heading) * acc * dt; p.vy += Math.sin(heading) * acc * dt;
      emitFlame(p);
      if (Math.random() < dt * 14) audio.sfx('dash', rand(0.9, 1.3));
      if (p.fuel <= 0) { S.msg = { text: 'OUT OF FUEL! Glide, penguin, glide!', t: 1.6 }; audio.sfx('tick', 0.5); }
    }
    // forces
    const gScale = clamp(1 - alt / 32000, 0.5, 1);
    const wingLift = speed > 150 ? 1 - 0.05 * lvl('wings') : 1;
    p.vy -= G0 * gScale * wingLift * dt;
    const k = 0.27 * dens;
    p.vx -= p.vx * k * dt; p.vy -= p.vy * k * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.dist = Math.max(p.dist, p.x);
    p.maxAlt = Math.max(p.maxAlt, p.y);
    p.zoneNow = zoneOf(p.y);
    if (p.zoneNow > p.zone) { p.zone = p.zoneNow; S.banner = { text: ZONES[p.zone].name, line: ZONES[p.zone].line, t: 3 }; audio.sfx('chime', 7); audio.sfx('whoosh'); }
    // trail
    if (speed > 400 && Math.random() < 0.9) trail.push({ x: p.x - Math.cos(heading) * 18, y: p.y - Math.sin(heading) * 18, t: 0, max: 0.6, s: clamp(speed * 0.004, 2, 9) });
    if (trail.length > 160) trail.shift();
    for (const t of trail) t.t += dt;
    trail = trail.filter((t) => t.t < t.max);

    // objects
    const magR = 50 + 45 * lvl('magnet');
    for (const o of objs) {
      if (o.dead) { o.dead += dt * 2; continue; }
      o.t += dt;
      if (o.k === 'gull') { o.x = o.bx + Math.sin(o.t * 1.4 + o.ph) * 120; o.y += Math.sin(o.t * 3 + o.ph) * 20 * dt; }
      else if (o.k === 'balloon') o.y += 18 * dt;
      else if (o.k === 'ufo') { o.x = o.bx + Math.sin(o.t * 0.9 + o.ph) * 200; o.y += Math.sin(o.t * 2 + o.ph) * 25 * dt; }
      const d = dist2(o.x, o.y, p.x, p.y);
      if (d > 900) continue;
      if ((o.k === 'coin' || o.k === 'fuel') && d < magR && d > 1) { const m = 900 * dt * (1 - d / magR + 0.3); o.x += ((p.x - o.x) / d) * m; o.y += ((p.y - o.y) / d) * m; }
      if (d < o.r + 24) touch(o);
    }
    for (const g of grounds) g.t += dt;

    // ground
    if (p.y <= 22) {
      let tramp = null;
      for (const g of grounds) if (Math.abs(p.x - g.x) < g.w / 2 + 14) tramp = g;
      p.y = 22;
      if (p.vy < 0) {
        p.bounces++;
        if (tramp && p.vy < -60) {
          p.vy = tramp.bounce * (1 + 0.09 * lvl('bounce')); p.vx = Math.max(p.vx, 120) * 1.05; tramp.t = 0.01;
          audio.sfx('boing', tramp.k === 'whale' ? 0.8 : 1.1); fx.shake(9); game.hitstop(0.05);
          S.msg = { text: tramp.k === 'whale' ? 'WHALE BOUNCE!' : 'ICEBERG BOING!', t: 1.1 };
          splash(p.x, 22, 26);
        } else {
          const rest = 0.35 + 0.05 * lvl('bounce');
          const impact = -p.vy;
          p.vy = impact * rest; p.vx *= 0.82;
          splash(p.x, 22, impact > 300 ? 16 : 6);
          if (impact > 200) { audio.sfx('plop', 0.7); fx.shake(4); }
          if (p.vy < 130) { p.vy = 0; p.onGround = true; }
        }
      }
      if (p.onGround) { p.vx *= Math.exp(-2.2 * dt); p.restT += dt; if (Math.abs(p.vx) < 30 || p.restT > 1.2) { endRun(); return; } }
    } else { p.onGround = false; p.restT = 0; }
    if (p.y >= MOON_Y - 40) { winRun(); return; }
    // camera
    updateCamera(dt);
    genWorld();
    if (S.banner) { S.banner.t -= dt; if (S.banner.t <= 0) S.banner = null; }
  }

  function ptrToWorldDir() {
    const ptr = input.pointer;
    const sy = H * 0.5; // penguin screen y while flying is roughly the vertical centre
    return Math.atan2(-(ptr.y - sy), ptr.x - PX);
  }

  function emitFlame(p) {
    const a = Math.atan2(p.vy, p.vx);
    const bx = p.x - Math.cos(a) * 22, by = p.y - Math.sin(a) * 22;
    trail.push({ x: bx, y: by, t: 0, max: 0.35, s: 9, flame: true });
    trail.push({ x: bx - Math.cos(a) * 14, y: by - Math.sin(a) * 14, t: 0, max: 0.28, s: 6, flame: true });
  }

  function splash(wx, wy, n) {
    const sx = sxOf(wx), sy = syOf(wy);
    fx.burst(sx, sy, { count: n, color: ['#ffffff', '#cfefff', '#8fd3ff'], speed: 320, angle: -Math.PI / 2, spread: 0.9, gravity: 700, size: 4, life: 0.7 });
  }

  function touch(o) {
    const p = R;
    switch (o.k) {
      case 'coin': o.dead = 0.01; p.coins++; audio.sfx('coin', 1 + (p.coins % 6) * 0.06); fx.text(sxOf(o.x), syOf(o.y) - 10, '+2', { size: 16, color: '#ffe082', life: 0.6 }); break;
      case 'fuel': o.dead = 0.01; p.fuel = Math.min(p.fuelMax + 0.6, p.fuel + 0.7); p.fuelCans++; audio.sfx('powerup'); fx.text(sxOf(o.x), syOf(o.y) - 20, '+FUEL', { size: 22, color: '#ff8a65', life: 0.9 }); fx.burst(sxOf(o.x), syOf(o.y), { count: 12, color: ['#ff8a65', '#ffd54f'], speed: 220, gravity: 0, size: 4, life: 0.5 }); break;
      case 'balloon': o.dead = 0.01; p.vy += 240; p.popped++; audio.sfx('pop'); audio.sfx('boing', 1.4); fx.text(sxOf(o.x), syOf(o.y) - 20, 'POP! UP!', { size: 22, color: '#ff80ab', life: 0.9 }); fx.burst(sxOf(o.x), syOf(o.y), { count: 14, color: ['#ff4081', '#ff80ab', '#ffffff'], speed: 260, gravity: 200, size: 4, life: 0.6 }); break;
      case 'ring': { o.dead = 0.01; p.rings++; const a = Math.atan2(p.vy, p.vx); p.vx += Math.cos(a) * 340; p.vy += Math.sin(a) * 340; audio.sfx('win'); audio.sfx('whoosh', 1.6); fx.shake(6); fx.flash('#fff3b0', 0.25); fx.text(sxOf(o.x), syOf(o.y) - 30, 'ZOOM! +5', { size: 26, color: '#fff176', life: 1 }); break; }
      case 'gull': o.dead = 0.01; p.vx *= 0.55; p.vy *= 0.6; hitFx(o, pick(['SQUAWK!', 'Seagull said NO.', 'Chips? No chips?']), '#ffffff'); fx.burst(sxOf(o.x), syOf(o.y), { count: 16, color: ['#ffffff', '#eceff1'], speed: 260, gravity: 200, size: 4, shape: 'square', life: 0.8 }); break;
      case 'storm': o.dead = 0.01; p.vx *= 0.5; p.vy *= 0.5; p.stun = 1.0; hitFx(o, pick(['ZAPPED!', 'Static cling!', 'Thunder! And also pain.']), '#fff176'); audio.sfx('explode', 1.3); break;
      case 'ufo': o.dead = 0.01; p.vx *= 0.5; p.vy *= 0.5; p.stun = 0.6; hitFx(o, pick(['"Have you considered alien insurance?"', 'BEAM ME UP, NOT SLOWLY!', 'Excuse me, this is MY orbit.']), '#a5ffb0'); break;
      default: break;
    }
  }

  /* camera helpers */
  function sxOf(wx) { return (wx - S.camX) * S.zoom + PX; }
  function syOf(wy) { return GROUND_SY - (wy - S.camY) * S.zoom; }

  function updateCamera(dt) {
    const speed = Math.hypot(R.vx, R.vy);
    S.zoom = PG.damp(S.zoom, clamp(1 - speed / 7500, 0.55, 1), 2.5, dt);
    const lookX = clamp(R.vx * 0.12, -50, 520), lookY = clamp(R.vy * 0.05, -120, 240);
    S.camX = PG.damp(S.camX, R.x + lookX, 7, dt);
    S.camY = PG.damp(S.camY, Math.max(0, R.y - 60 + lookY), 7, dt);
  }

  /* ------------------------------------------------------------------ */
  /* Scene                                                               */
  /* ------------------------------------------------------------------ */
  const scene = {
    enter() { S.mode = 'title'; newRun(); },
    update(dt) {
      S.t += dt;
      if (S.msg) { S.msg.t -= dt; if (S.msg.t <= 0) S.msg = null; }
      if (S.mode === 'title') {
        R.y = 70; S.camX = 0; S.camY = 0;
        if (input.confirm()) { audio.unlock(); toAim(); audio.sfx('coo'); }
      } else if (S.mode === 'aim') {
        updateAim(dt);
      } else if (S.mode === 'flight') {
        updateFlight(dt);
      } else if (S.mode === 'win') {
        S.winT += dt;
        R.y = MOON_Y; S.camY = PG.damp(S.camY, MOON_Y - 100, 3, dt);
        if (S.winT > 5 && input.confirm()) endRun();
      } else if (S.mode === 'summary') {
        S.timer += dt;
        updateShop();
      }
    },
    draw(c) {
      drawWorld(c);
    },
    drawUI(c) {
      if (S.mode === 'title') drawTitle(c);
      else if (S.mode === 'aim') drawAimUI(c);
      else if (S.mode === 'flight') drawHUD(c);
      else if (S.mode === 'win') drawWin(c);
      else if (S.mode === 'summary') drawShop(c);
    },
  };

  function updateAim(dt) {
    const ptr = input.pointer;
    if (ptr.pressed) S.drag = true;
    const ax = PX, ay = syOf(70);
    if (S.drag && ptr.down) {
      const pullX = ax - ptr.x, pullY = ptr.y - ay;
      const len = Math.hypot(pullX, pullY);
      if (pullX > 8) { S.aimAngle = clamp(Math.atan2(pullY, pullX), 0.15, 1.5); }
      S.aimPower = clamp(len / 170, 0, 1);
    }
    if (S.drag && ptr.released) { S.drag = false; if (S.aimPower > 0.18 && ptr.x < ax - 8) { launch(); return; } }
    if (input.down('KeyW', 'ArrowUp')) S.aimAngle = clamp(S.aimAngle + dt * 1.1, 0.15, 1.5);
    if (input.down('KeyS', 'ArrowDown')) S.aimAngle = clamp(S.aimAngle - dt * 1.1, 0.15, 1.5);
    if (input.down('KeyD', 'ArrowRight')) S.aimPower = clamp(S.aimPower + dt * 0.8, 0.1, 1);
    if (input.down('KeyA', 'ArrowLeft')) S.aimPower = clamp(S.aimPower - dt * 0.8, 0.1, 1);
    if (input.pressed('Space', 'Enter')) launch();
    for (const g of grounds) g.t += dt;
    if (!grounds.length) { grounds.push({ k: 'berg', x: 700, w: 170, bounce: 720, t: 0 }, { k: 'whale', x: 1500, w: 230, bounce: 1050, t: 0 }); }
  }

  /* ---------- shop ---------- */
  const SHOP_ROWS = UPS.map((u, i) => ({ x: 28, y: 112 + i * 62, w: 560, h: 54, u: u, i: i }));
  function buy(i) {
    const u = UPS[i];
    if (lvl(u.id) >= MAXL) { audio.sfx('tick', 0.5); return; }
    const c = cost(u);
    if (sv.cash < c) { audio.sfx('hit', 0.8); fx.shake(3); S.msg = { text: 'Not enough fish money!', t: 1 }; return; }
    sv.cash -= c; sv.up[u.id] = lvl(u.id) + 1; persist();
    audio.sfx('powerup', 1 + lvl(u.id) * 0.04); audio.sfx('coin');
    fx.burst(300, 120 + i * 62, { count: 14, color: ['#ffd54f', '#fff59d', '#ffffff'], speed: 260, gravity: 200, size: 4, shape: 'square', life: 0.7 });
  }
  const LAUNCH_BTN = { x: 640, y: 440, w: 290, h: 70, label: 'LAUNCH AGAIN', color: '#ff7a59', size: 28 };
  function updateShop() {
    for (let i = 0; i < 6; i++) if (input.pressed('Digit' + (i + 1))) buy(i);
    const ptr = input.pointer;
    if (ptr.pressed) {
      for (const r of SHOP_ROWS) if (PG.ui.hit(ptr.x, ptr.y, r)) buy(r.i);
      if (PG.ui.hit(ptr.x, ptr.y, LAUNCH_BTN)) { toAim(); audio.sfx('click'); return; }
    }
    if (S.timer > 0.4 && input.pressed('Space', 'Enter')) toAim();
  }

  /* ------------------------------------------------------------------ */
  /* Drawing                                                             */
  /* ------------------------------------------------------------------ */
  function skyColors(alt) {
    const z = zoneOf(alt), cur = ZONES[z], nxt = ZONES[z + 1];
    if (nxt && alt > nxt.from - 800) { const t = (alt - (nxt.from - 800)) / 800; return [PG.mix(cur.sky[0], nxt.sky[0], t), PG.mix(cur.sky[1], nxt.sky[1], t)]; }
    return cur.sky;
  }

  const STARS = (function () { const r = PG.seeded(9), a = []; for (let i = 0; i < 140; i++) a.push({ x: r() * W, y: r() * H, s: r() * 1.8 + 0.4, tw: r() * TAU }); return a; })();

  function drawWorld(c) {
    const alt = S.camY;
    const sc = skyColors(alt);
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, sc[0]); g.addColorStop(1, sc[1]);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // stars
    const starA = clamp((alt - 5500) / 5000, 0, 1);
    if (starA > 0) { for (const s of STARS) { c.globalAlpha = starA * (0.5 + 0.5 * Math.sin(S.t * 2 + s.tw)); c.fillStyle = '#fff'; c.fillRect(s.x, s.y, s.s, s.s); } c.globalAlpha = 1; }
    // sun
    c.fillStyle = 'rgba(255,248,200,' + clamp(0.9 - alt / 9000, 0.25, 0.9) + ')'; c.beginPath(); c.arc(760, 110, 46, 0, TAU); c.fill();
    // distant planets in space
    if (alt > 8500) { const pa = clamp((alt - 8500) / 3000, 0, 1); c.globalAlpha = pa; c.fillStyle = '#ff9ff3'; c.beginPath(); c.arc(180 - S.camX * 0.01 % 40, 130, 46, 0, TAU); c.fill(); c.fillStyle = '#c56cf0'; c.beginPath(); c.ellipse(180 - S.camX * 0.01 % 40, 130, 70, 12, -0.3, 0, TAU); c.stroke(); c.fillStyle = '#48dbfb'; c.beginPath(); c.arc(640, 310 - alt * 0.002 % 30, 22, 0, TAU); c.fill(); c.globalAlpha = 1; }
    drawFarLayers(c);
    drawClouds(c);
    drawMoon(c);
    drawGround(c);
    for (const o of objs) drawObj(c, o);
    drawTrail(c);
    drawSpeedLines(c);
    if (S.mode === 'aim' || S.mode === 'title') drawLauncher(c);
    if (S.mode !== 'summary') drawPenguin(c);
  }

  function drawFarLayers(c) {
    const a = clamp(1 - S.camY / 2200, 0, 1);
    if (a <= 0) return;
    c.globalAlpha = a;
    const base = syOf(0);
    // ice mountains
    c.fillStyle = '#dff3ff';
    c.beginPath(); c.moveTo(0, base);
    for (let x = 0; x <= W; x += 16) { const wx = x + S.camX * 0.15; c.lineTo(x, base - 70 - 55 * Math.abs(Math.sin(wx / 130)) - 30 * Math.sin(wx / 47)); }
    c.lineTo(W, base); c.fill();
    c.fillStyle = '#b8defa';
    c.beginPath(); c.moveTo(0, base);
    for (let x = 0; x <= W; x += 16) { const wx = x + S.camX * 0.3; c.lineTo(x, base - 36 - 28 * Math.abs(Math.sin(wx / 90 + 2))); }
    c.lineTo(W, base); c.fill();
    c.globalAlpha = 1;
  }

  function drawClouds(c) {
    if (S.camY > 8500 || S.camY < 300) return;
    const a = clamp(Math.min((S.camY - 300) / 600, (8500 - S.camY) / 1500), 0, 1);
    c.globalAlpha = 0.85 * a;
    for (let i = 0; i < 16; i++) {
      const cyw = 700 + ((i * 677) % 7600);
      const sy = GROUND_SY - (cyw - S.camY) * 0.7 * S.zoom;
      if (sy < -80 || sy > H + 80) continue;
      const sx = (((i * 389 + 60) - S.camX * 0.35 * S.zoom) % 1500 + 1500) % 1500 - 260;
      const s = 0.8 + (i % 4) * 0.3;
      c.fillStyle = '#fff';
      [[0, 0, 30], [34, -10, 38], [74, 0, 30], [36, 12, 30]].forEach((b) => { c.beginPath(); c.arc(sx + b[0] * s, sy + b[1] * s, b[2] * s, 0, TAU); c.fill(); });
    }
    c.globalAlpha = 1;
  }

  function drawMoon(c) {
    const my = syOf(MOON_Y);
    if (my > H + 100) return;
    const g = c.createLinearGradient(0, my, 0, H); g.addColorStop(0, '#d6d6e0'); g.addColorStop(1, '#8c8ca0');
    c.fillStyle = g; c.beginPath(); c.moveTo(0, H + 10); c.lineTo(0, my + 20);
    for (let x = 0; x <= W; x += 20) c.lineTo(x, my + 20 - Math.sin((x + S.camX * 0.5) / 160) * 12);
    c.lineTo(W, H + 10); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < 6; i++) { const cx = ((i * 211 + 80 - S.camX * 0.5) % (W + 200) + W + 200) % (W + 200) - 100; c.beginPath(); c.ellipse(cx, my + 60 + (i % 3) * 30, 40 + (i % 3) * 14, 12, 0, 0, TAU); c.fill(); }
    // flag
    const fxp = PX + 90;
    c.strokeStyle = '#ddd'; c.lineWidth = 4; c.beginPath(); c.moveTo(fxp, my + 18); c.lineTo(fxp, my - 90); c.stroke();
    c.fillStyle = '#ff5252'; c.beginPath(); c.moveTo(fxp, my - 90); c.lineTo(fxp + 56, my - 76 + Math.sin(S.t * 3) * 3); c.lineTo(fxp, my - 58); c.fill();
    PG.ui.text(c, 'THE MOON', W / 2 + 150, my - 150, { size: 36, color: '#fff', stroke: '#2b2b4a', alpha: 0.9 });
  }

  function drawGround(c) {
    const gy = syOf(0);
    if (gy > H + 60) return;
    const zl = S.zoom;
    // sea
    const g = c.createLinearGradient(0, gy, 0, H); g.addColorStop(0, '#2aa6d8'); g.addColorStop(1, '#0b5b8a');
    c.fillStyle = g; c.beginPath(); c.moveTo(0, H + 10); c.lineTo(0, gy);
    for (let x = 0; x <= W; x += 12) c.lineTo(x, gy + Math.sin((x / zl + S.camX) * 0.025 + S.t * 2) * 4);
    c.lineTo(W, H + 10); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 2; c.beginPath();
    for (let x = 0; x <= W; x += 12) { const y = gy + Math.sin((x / zl + S.camX) * 0.025 + S.t * 2) * 4; if (x === 0) c.moveTo(x, y); else c.lineTo(x, y); }
    c.stroke();
    for (const t of grounds) {
      const sx = sxOf(t.x);
      if (sx < -200 || sx > W + 200) continue;
      const k = t.t > 0 && t.t < 0.4 ? Math.sin((t.t / 0.4) * Math.PI) : 0;
      c.save(); c.translate(sx, gy); c.scale(zl, zl);
      if (t.k === 'whale') {
        c.translate(0, -k * 20);
        c.fillStyle = '#3a6ea5'; c.beginPath(); c.ellipse(0, 6, 120, 38, 0, Math.PI, TAU); c.fill();
        c.fillStyle = '#e6f2ff'; c.beginPath(); c.ellipse(0, 6, 108, 18, 0, 0, Math.PI); c.fill();
        c.fillStyle = '#3a6ea5'; c.beginPath(); c.moveTo(-108, 4); c.quadraticCurveTo(-150, -24, -142, -46); c.quadraticCurveTo(-120, -20, -96, -6); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(78, -16, 7, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(80, -16, 3, 0, TAU); c.fill();
        c.strokeStyle = '#1f4a78'; c.lineWidth = 3; c.beginPath(); c.arc(92, -4, 12, 0.2, 1.3); c.stroke();
        c.fillStyle = 'rgba(190,235,255,0.9)'; for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(-10 + i * 6, -44 - Math.sin(S.t * 6 + i) * 8 - (k * 26), 5, 14, 0, 0, TAU); c.fill(); }
      } else {
        c.translate(0, -k * 10);
        c.fillStyle = '#e8f6ff'; c.beginPath(); c.moveTo(-85, 8); c.lineTo(-52, -34); c.lineTo(-22, -22); c.lineTo(6, -62); c.lineTo(40, -26); c.lineTo(70, -40); c.lineTo(88, 8); c.closePath(); c.fill();
        c.fillStyle = '#b6dcf2'; c.beginPath(); c.moveTo(6, -62); c.lineTo(40, -26); c.lineTo(20, 8); c.lineTo(-10, 8); c.closePath(); c.fill();
        c.fillStyle = '#ff5a5a'; PG.ui.roundRect(c, -16, -72, 32, 12, 4); c.fill();
        PG.ui.text(c, 'BOING', 0, -66, { size: 10, color: '#fff' });
      }
      c.restore();
    }
  }

  function drawObj(c, o) {
    const sx = sxOf(o.x), sy = syOf(o.y);
    if (sx < -120 || sx > W + 120 || sy < -120 || sy > H + 120) return;
    c.save(); c.translate(sx, sy); c.scale(S.zoom, S.zoom);
    if (o.dead) { c.globalAlpha = clamp(1 - o.dead, 0, 1); c.scale(1 + o.dead, 1 + o.dead); }
    switch (o.k) {
      case 'coin': {
        const sq = Math.abs(Math.cos(S.t * 4 + o.ph));
        c.fillStyle = '#ffd54f'; c.beginPath(); c.ellipse(0, 0, 13 * (0.35 + sq * 0.65), 13, 0, 0, TAU); c.fill();
        c.fillStyle = '#ffb300'; c.beginPath(); c.ellipse(0, 0, 8 * (0.35 + sq * 0.65), 8, 0, 0, TAU); c.fill();
        break;
      }
      case 'fuel':
        c.fillStyle = 'rgba(255,200,120,0.35)'; c.beginPath(); c.arc(0, 0, 32, 0, TAU); c.fill();
        c.fillStyle = '#cfd8dc'; PG.ui.roundRect(c, -17, -12, 34, 24, 5); c.fill(); c.fillStyle = '#ef5350'; c.fillRect(-17, -4, 34, 9);
        PG.ui.text(c, 'FISH', 0, 1, { size: 8, color: '#fff' });
        c.fillStyle = '#90a4ae'; c.fillRect(-4, -15, 8, 4);
        break;
      case 'balloon':
        c.translate(0, Math.sin(S.t * 2 + o.ph) * 4);
        c.fillStyle = '#ff4081'; c.beginPath(); c.ellipse(0, -4, 22, 28, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.ellipse(-8, -14, 5, 9, -0.4, 0, TAU); c.fill();
        c.strokeStyle = '#ccc'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 24); c.quadraticCurveTo(6, 34, 0, 44); c.stroke();
        break;
      case 'ring':
        c.rotate(S.t); c.strokeStyle = '#ffd54f'; c.lineWidth = 9; c.beginPath(); c.arc(0, 0, 40, 0, TAU); c.stroke();
        c.strokeStyle = '#fff59d'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 40, 0, TAU); c.stroke();
        for (let i = 0; i < 4; i++) { c.save(); c.rotate((i * TAU) / 4); c.fillStyle = '#fff176'; c.beginPath(); c.arc(40, 0, 6, 0, TAU); c.fill(); c.restore(); }
        break;
      case 'gull': {
        const f = Math.sin(S.t * 10 + o.ph) * 0.6;
        c.fillStyle = '#fafafa'; c.beginPath(); c.ellipse(0, 0, 18, 11, 0, 0, TAU); c.fill();
        c.save(); c.rotate(-0.4 + f); c.beginPath(); c.ellipse(-4, -20, 8, 24, 0.1, 0, TAU); c.fill(); c.restore();
        c.save(); c.rotate(0.4 - f); c.beginPath(); c.ellipse(4, -20, 8, 24, -0.1, 0, TAU); c.fill(); c.restore();
        c.fillStyle = '#ffa726'; c.beginPath(); c.moveTo(16, -2); c.lineTo(32, 2); c.lineTo(16, 5); c.fill();
        c.fillStyle = '#111'; c.beginPath(); c.arc(12, -4, 2.5, 0, TAU); c.fill();
        c.strokeStyle = '#d32f2f'; c.lineWidth = 2; c.beginPath(); c.moveTo(6, -10); c.lineTo(15, -7); c.stroke();
        break;
      }
      case 'storm': {
        c.fillStyle = '#546e7a'; [[-30, 4, 26], [0, -8, 34], [34, 4, 26], [8, 14, 24]].forEach((b) => { c.beginPath(); c.arc(b[0], b[1], b[2], 0, TAU); c.fill(); });
        c.fillStyle = '#78909c'; c.beginPath(); c.arc(-6, -14, 14, 0, TAU); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(-10, 0, 6, 0, TAU); c.arc(12, 0, 6, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(-9, 1, 2.6, 0, TAU); c.arc(13, 1, 2.6, 0, TAU); c.fill();
        c.strokeStyle = '#263238'; c.lineWidth = 3; c.beginPath(); c.moveTo(-18, -8); c.lineTo(-4, -2); c.moveTo(20, -8); c.lineTo(6, -2); c.stroke();
        if (Math.sin(S.t * 8 + o.ph) > 0.5) { c.fillStyle = '#fff176'; c.beginPath(); c.moveTo(4, 18); c.lineTo(-6, 36); c.lineTo(2, 34); c.lineTo(-4, 52); c.lineTo(12, 30); c.lineTo(4, 32); c.closePath(); c.fill(); }
        break;
      }
      case 'ufo': {
        c.fillStyle = 'rgba(165,255,176,' + (0.12 + 0.08 * Math.sin(S.t * 6)) + ')'; c.beginPath(); c.moveTo(-16, 10); c.lineTo(16, 10); c.lineTo(46, 90); c.lineTo(-46, 90); c.closePath(); c.fill();
        c.fillStyle = '#b0bec5'; c.beginPath(); c.ellipse(0, 4, 44, 12, 0, 0, TAU); c.fill();
        c.fillStyle = 'rgba(140,230,255,0.8)'; c.beginPath(); c.ellipse(0, -6, 20, 16, 0, Math.PI, TAU); c.fill();
        c.fillStyle = '#7cb342'; c.beginPath(); c.arc(0, -8, 8, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(-3, -9, 2, 0, TAU); c.arc(3, -9, 2, 0, TAU); c.fill();
        for (let i = -2; i <= 2; i++) { c.fillStyle = (Math.floor(S.t * 6) + i) % 2 ? '#ffeb3b' : '#ff5252'; c.beginPath(); c.arc(i * 14, 6, 3, 0, TAU); c.fill(); }
        break;
      }
      default: break;
    }
    c.restore();
  }

  function drawTrail(c) {
    for (const t of trail) {
      const k = t.t / t.max, sx = sxOf(t.x), sy = syOf(t.y);
      if (t.flame) { c.fillStyle = k < 0.4 ? 'rgba(255,240,150,' + (1 - k) + ')' : 'rgba(255,110,40,' + (1 - k) + ')'; }
      else c.fillStyle = 'rgba(255,255,255,' + (0.35 * (1 - k)) + ')';
      c.beginPath(); c.arc(sx, sy, t.s * (1 - k * 0.7) * S.zoom, 0, TAU); c.fill();
    }
  }

  function drawSpeedLines(c) {
    if (S.mode !== 'flight') return;
    const sp = Math.hypot(R.vx, R.vy);
    if (sp < 1400) return;
    const a = clamp((sp - 1400) / 3000, 0, 0.5);
    const ang = Math.atan2(-R.vy, R.vx);
    c.strokeStyle = 'rgba(255,255,255,' + a + ')'; c.lineWidth = 2; c.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const bx = ((i * 211 - S.camX * 0.9 * S.zoom) % (W + 300) + W + 300) % (W + 300) - 150;
      const by = ((i * 137 + S.camY * 0.9) % H + H) % H;
      c.beginPath(); c.moveTo(bx, by); c.lineTo(bx - Math.cos(ang) * 90, by - Math.sin(ang) * 90); c.stroke();
    }
  }

  function drawLauncher(c) {
    const sx = sxOf(0), gy = syOf(0), L = lvl('sling');
    c.save(); c.translate(sx, gy);
    c.fillStyle = '#e8f6ff'; c.beginPath(); c.moveTo(-90, 10); c.lineTo(-60, -20); c.lineTo(80, -20); c.lineTo(110, 10); c.closePath(); c.fill();
    c.fillStyle = '#b6dcf2'; c.fillRect(-60, -20, 140, 8);
    if (L < 3) {
      c.strokeStyle = '#8d5a2b'; c.lineWidth = 10; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, -20); c.lineTo(0, -60); c.lineTo(-24, -90); c.moveTo(0, -60); c.lineTo(24, -90); c.stroke();
    } else if (L < 7) {
      c.fillStyle = '#607d8b'; PG.ui.roundRect(c, -26, -64, 52, 44, 8); c.fill();
      c.strokeStyle = '#ffb300'; c.lineWidth = 6; c.beginPath(); for (let i = 0; i < 5; i++) { c.moveTo(-20, -60 - i * 0); } c.stroke();
      c.strokeStyle = '#b0bec5'; c.lineWidth = 7; c.beginPath(); c.moveTo(-20, -64); for (let i = 0; i < 6; i++) c.lineTo(i % 2 ? -20 : 20, -64 - i * 8); c.stroke();
      c.strokeStyle = '#8d5a2b'; c.lineWidth = 8; c.beginPath(); c.moveTo(-28, -50); c.lineTo(-34, -104); c.moveTo(28, -50); c.lineTo(34, -104); c.stroke();
    } else {
      c.fillStyle = '#455a64'; PG.ui.roundRect(c, -40, -52, 80, 34, 10); c.fill();
      c.save(); c.translate(0, -52); c.rotate(-S.aimAngle); c.fillStyle = '#37474f'; PG.ui.roundRect(c, -16, -18, 96, 36, 12); c.fill(); c.fillStyle = '#ff7043'; c.fillRect(70, -18, 10, 36); c.fillStyle = '#ffd54f'; c.beginPath(); c.arc(0, 0, 8, 0, TAU); c.fill(); c.restore();
    }
    c.restore();
  }

  function drawPenguin(c) {
    const p = R;
    if (S.mode === 'title' && false) return;
    let sx = sxOf(p.x), sy = syOf(p.y);
    let rot, sq = 1;
    if (S.mode === 'aim' || S.mode === 'title') {
      const pull = S.drag || S.mode === 'aim' ? S.aimPower : 0;
      sx -= Math.cos(S.aimAngle) * pull * 46 * (lvl('sling') < 7 ? 1 : 0);
      sy += Math.sin(S.aimAngle) * pull * 46 * (lvl('sling') < 7 ? 1 : 0);
      rot = -S.aimAngle + Math.sin(S.t * 3) * 0.05;
      if (S.mode === 'title') { sy += Math.sin(S.t * 3) * 4; rot = -0.9; }
    } else {
      rot = -(p.onGround ? 0 : p.heading);
      if (p.onGround) rot = Math.sin(p.restT * 20) * 0.1;
    }
    c.save(); c.translate(sx, sy); c.scale(S.zoom < 1 ? Math.max(S.zoom, 0.7) : 1, S.zoom < 1 ? Math.max(S.zoom, 0.7) : 1); c.rotate(rot);
    if (S.mode === 'win') { c.rotate(0); }
    // rocket pack
    c.fillStyle = '#e53935'; PG.ui.roundRect(c, -34, -8, 20, 16, 5); c.fill(); c.fillStyle = '#ffeb3b'; c.fillRect(-34, -2, 20, 4);
    if (p.boosting) { c.fillStyle = '#ff9800'; c.beginPath(); c.moveTo(-34, -6); c.lineTo(-64 - Math.random() * 16, 0); c.lineTo(-34, 6); c.closePath(); c.fill(); c.fillStyle = '#fff59d'; c.beginPath(); c.moveTo(-34, -3); c.lineTo(-50 - Math.random() * 8, 0); c.lineTo(-34, 3); c.closePath(); c.fill(); }
    // body (facing right)
    c.fillStyle = '#263238'; c.beginPath(); c.ellipse(0, 0, 26, 17, 0, 0, TAU); c.fill();
    c.fillStyle = '#fafafa'; c.beginPath(); c.ellipse(4, 4, 19, 11, 0, 0, TAU); c.fill();
    // wing
    const wf = Math.sin(p.flap) * 0.7;
    c.save(); c.translate(-2, -4); c.rotate(0.6 + wf); c.fillStyle = '#37474f'; c.beginPath(); c.ellipse(-4, 0, 14, 5, 0, 0, TAU); c.fill(); c.restore();
    // head
    c.fillStyle = '#263238'; c.beginPath(); c.arc(22, -4, 12, 0, TAU); c.fill();
    c.fillStyle = '#ff9800'; c.beginPath(); c.moveTo(31, -6); c.lineTo(44, -2); c.lineTo(31, 1); c.closePath(); c.fill();
    // goggles
    const fast = Math.hypot(p.vx, p.vy) > 900 || p.boosting;
    c.fillStyle = '#80deea'; c.beginPath(); c.arc(24, -7, 6.5, 0, TAU); c.fill(); c.strokeStyle = '#ff7043'; c.lineWidth = 2.4; c.stroke();
    c.strokeStyle = '#ff7043'; c.lineWidth = 3; c.beginPath(); c.moveTo(18, -8); c.lineTo(10, -8); c.stroke();
    if (p.face === 'hurt') { c.strokeStyle = '#111'; c.lineWidth = 2; c.beginPath(); c.moveTo(21, -10); c.lineTo(27, -4); c.moveTo(27, -10); c.lineTo(21, -4); c.stroke(); }
    else { c.fillStyle = '#fff'; c.beginPath(); c.arc(25, -7, fast ? 3.8 : 2.8, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(26, -7, fast ? 1.2 : 1.7, 0, TAU); c.fill(); }
    // feet
    c.fillStyle = '#ff9800'; c.beginPath(); c.ellipse(8, 17, 8, 3.4, 0.2, 0, TAU); c.ellipse(-6, 16, 8, 3.4, 0.1, 0, TAU); c.fill();
    c.restore();
    void sq;
  }

  /* ---------- UI ---------- */
  function drawTitle(c) {
    const t = S.t;
    PG.ui.text(c, 'PENGUIN', W / 2, 96, { size: 100, color: '#ffffff', stroke: '#17324d', shadow: 'rgba(0,0,0,0.25)', rotate: -0.03 + Math.sin(t * 1.5) * 0.012 });
    PG.ui.text(c, 'ROCKET', W / 2, 184, { size: 86, color: '#ff7a59', stroke: '#17324d', shadow: 'rgba(0,0,0,0.25)', rotate: 0.03 + Math.sin(t * 1.3) * 0.01 });
    PG.ui.text(c, 'Destination: the Moon. Budget: sardines.', W / 2, 246, { size: 24, color: '#fff', stroke: '#17324d' });
    PG.ui.button(game, c, { x: W / 2 - 115, y: 300 + Math.sin(t * 5) * 2, w: 230, h: 66, label: 'PLAY', color: '#ff7a59', size: 36 });
    PG.ui.panel(c, W / 2 - 350, 396, 700, 120, { color: 'rgba(15,35,60,0.78)', radius: 16 });
    PG.ui.text(c, 'AIM: drag back from the penguin & release   (or W/S, A/D, Space)', W / 2, 420, { size: 19, color: '#fff' });
    PG.ui.text(c, 'FLY: hold mouse / Space = rocket boost, steer with the pointer or W/S', W / 2, 449, { size: 19, color: '#cfe8ff' });
    PG.ui.text(c, 'Bounce off whales, pop balloons, dodge seagulls, buy upgrades, reach the MOON.', W / 2, 478, { size: 18, color: '#ffd1b3' });
    if (sv.bestAlt > 0) PG.ui.text(c, 'BEST ' + sv.bestAlt + ' m    CASH $' + sv.cash, W - 24, 30, { size: 20, align: 'right', color: '#fff', stroke: '#17324d' });
  }

  function drawAimUI(c) {
    // trajectory preview
    const v0 = 600 + S.aimPower * (380 + 110 * lvl('sling'));
    let x = 0, y = 70, vx = Math.cos(S.aimAngle) * v0, vy = Math.sin(S.aimAngle) * v0;
    c.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 40; i++) {
      for (let j = 0; j < 4; j++) { vy -= G0 * 0.0125 * 1; vx -= vx * 0.1 * 0.0125; vy -= vy * 0.1 * 0.0125; x += vx * 0.0125; y += vy * 0.0125; }
      if (y < 0) break;
      const sx = sxOf(x), sy = syOf(y);
      if (sx > W) break;
      c.beginPath(); c.arc(sx, sy, 3.5 - i * 0.05, 0, TAU); c.fill();
    }
    // sling band
    if (lvl('sling') < 7) { c.strokeStyle = 'rgba(40,20,10,0.8)'; c.lineWidth = 4; const px = sxOf(0), py = syOf(0) - 90; const bx = sxOf(0) - Math.cos(S.aimAngle) * S.aimPower * 46, by = syOf(70) + Math.sin(S.aimAngle) * S.aimPower * 46; c.beginPath(); c.moveTo(px - 24, py); c.lineTo(bx, by); c.lineTo(px + 24, py); c.stroke(); }
    // power bar
    PG.ui.panel(c, 24, 24, 220, 70, { color: 'rgba(15,35,60,0.7)', radius: 12 });
    PG.ui.text(c, 'POWER', 40, 44, { size: 15, align: 'left', color: '#fff' });
    c.fillStyle = 'rgba(255,255,255,0.2)'; PG.ui.roundRect(c, 40, 56, 190, 14, 7); c.fill();
    c.fillStyle = PG.mix('#7cd35a', '#ff5252', S.aimPower); PG.ui.roundRect(c, 40, 56, Math.max(8, 190 * S.aimPower), 14, 7); c.fill();
    PG.ui.text(c, 'ANGLE ' + Math.round((S.aimAngle * 180) / Math.PI) + '°', 40, 84, { size: 14, align: 'left', color: '#cfe8ff' });
    PG.ui.text(c, '$' + sv.cash, W - 24, 34, { size: 30, align: 'right', color: '#ffe082', stroke: '#17324d' });
    PG.ui.text(c, 'Drag back from the penguin and release to launch!  (or Space)', W / 2, H - 22, { size: 20, color: '#fff', stroke: '#17324d' });
    drawMsg(c);
  }

  function drawMsg(c) {
    if (!S.msg) return;
    const k = PG.ease.outBack(clamp((1.6 - S.msg.t) / 0.25 + 0.01, 0, 1));
    PG.ui.text(c, S.msg.text, W / 2, 150, { size: 32, color: '#fff', stroke: '#c62828', scale: k, alpha: clamp(S.msg.t / 0.3, 0, 1) });
  }

  function drawHUD(c) {
    const p = R;
    const alt = Math.floor(Math.max(0, p.y)), dist = Math.floor(p.x);
    PG.ui.text(c, alt + ' m', 24, 38, { size: 42, align: 'left', color: '#fff', stroke: '#17324d' });
    PG.ui.text(c, 'dist ' + dist + ' m   fish ' + p.coins + '   speed ' + Math.round(Math.hypot(p.vx, p.vy)), 26, 72, { size: 16, align: 'left', color: '#fff', stroke: '#17324d' });
    // fuel bar
    const fw = 200, fr = p.fuel / (p.fuelMax + 0.6);
    c.fillStyle = 'rgba(15,35,60,0.6)'; PG.ui.roundRect(c, 24, 88, fw, 16, 8); c.fill();
    c.fillStyle = p.fuel < 0.6 ? '#ff5252' : '#ff9800'; PG.ui.roundRect(c, 24, 88, Math.max(6, fw * clamp(fr, 0, 1)), 16, 8); c.fill();
    PG.ui.text(c, 'FUEL', 24 + fw + 10, 96, { size: 13, align: 'left', color: '#fff' });
    // altitude progress to moon
    const pw = 12, ph = 220, px = W - 30, py = 60;
    c.fillStyle = 'rgba(15,35,60,0.6)'; PG.ui.roundRect(c, px, py, pw, ph, 6); c.fill();
    const prog = clamp(p.y / MOON_Y, 0, 1);
    c.fillStyle = '#ffd54f'; PG.ui.roundRect(c, px, py + ph * (1 - prog), pw, Math.max(6, ph * prog), 6); c.fill();
    PG.ui.text(c, 'MOON', px + 6, py - 12, { size: 13, color: '#fff', stroke: '#17324d' });
    if (S.banner) {
      const b = S.banner, k = PG.ease.outBack(clamp((3 - b.t) / 0.4 + 0.01, 0, 1)), al = clamp(b.t / 0.4, 0, 1);
      PG.ui.text(c, b.text, W / 2, 110, { size: 46, color: '#fff', stroke: '#17324d', scale: k, alpha: al });
      PG.ui.text(c, b.line, W / 2, 150, { size: 20, color: '#fff', stroke: '#17324d', alpha: al });
    }
    if (p.t < 4 && S.mode === 'flight') PG.ui.text(c, 'HOLD mouse / Space to boost - steer toward the pointer!', W / 2, H - 22, { size: 20, color: '#fff', stroke: '#17324d', alpha: clamp((4 - p.t) / 1, 0, 1) });
    drawMsg(c);
  }

  function drawWin(c) {
    const k = clamp(S.winT / 1.2, 0, 1);
    c.fillStyle = 'rgba(8,8,30,' + 0.45 * k + ')'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'ONE SMALL STEP', W / 2, 150, { size: 58, color: '#fff', stroke: '#17324d', scale: PG.ease.outBack(k) });
    PG.ui.text(c, 'for penguin, one giant leap for fish.', W / 2, 205, { size: 28, color: '#ffe082', stroke: '#17324d', alpha: clamp((S.winT - 0.6) / 0.6, 0, 1) });
    PG.ui.text(c, 'YOU REACHED THE MOON!', W / 2, 290, { size: 40, color: '#ff7a59', stroke: '#17324d', alpha: clamp((S.winT - 1.4) / 0.6, 0, 1) });
    if (S.winT > 3) PG.ui.text(c, 'Press SPACE or tap', W / 2, 400, { size: 24, color: '#fff', scale: 1 + Math.sin(S.t * 6) * 0.03 });
    if (S.winT > 0.3 && Math.random() < 0.15) fx.burst(rand(0, W), -10, { count: 6, color: ['#ffd54f', '#ff6fa5', '#80d8ff', '#ffffff'], speed: 80, angle: Math.PI / 2, spread: 0.6, gravity: 300, size: 5, shape: 'square', life: 2.5 });
  }

  function drawShop(c) {
    c.fillStyle = '#10243d'; c.fillRect(0, 0, W, H);
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#16355a'); g.addColorStop(1, '#0b1a2e'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'THE UPGRADE SHOP', 300, 40, { size: 38, color: '#ffd54f', stroke: '#0b1a2e' });
    PG.ui.text(c, 'Click a row or press 1-6 to buy', 300, 76, { size: 16, color: '#9fb7d6' });
    for (const r of SHOP_ROWS) {
      const u = r.u, L = lvl(u.id), cst = cost(u), can = sv.cash >= cst && L < MAXL;
      const ptr = input.pointer, hov = !ptr.touch && PG.ui.hit(ptr.x, ptr.y, r);
      PG.ui.panel(c, r.x, r.y, r.w, r.h, { color: hov ? 'rgba(60,100,150,0.85)' : 'rgba(30,60,100,0.8)', stroke: can ? '#ffd54f' : 'rgba(255,255,255,0.12)', lineWidth: 2, radius: 12, shadow: false });
      PG.ui.text(c, (r.i + 1) + '. ' + u.name, r.x + 14, r.y + 17, { size: 18, align: 'left', color: '#fff' });
      PG.ui.text(c, u.desc + '  -  ' + LVL_NAMES[L], r.x + 14, r.y + 39, { size: 13, align: 'left', color: '#9fb7d6' });
      for (let i = 0; i < MAXL; i++) { c.fillStyle = i < L ? '#ffd54f' : 'rgba(255,255,255,0.15)'; PG.ui.roundRect(c, r.x + 300 + i * 12, r.y + 12, 9, 14, 3); c.fill(); }
      const label = L >= MAXL ? 'MAXED' : '$' + cst;
      PG.ui.text(c, label, r.x + r.w - 14, r.y + 30, { size: 22, align: 'right', color: L >= MAXL ? '#80ed99' : can ? '#ffe082' : '#e57373', stroke: '#0b1a2e' });
    }
    // right column
    PG.ui.panel(c, 620, 24, 316, 392, { color: 'rgba(20,45,80,0.85)', stroke: 'rgba(255,255,255,0.15)', radius: 16 });
    PG.ui.text(c, 'LAST FLIGHT', 778, 50, { size: 22, color: '#ffd54f' });
    const L = S.last;
    if (L) {
      let rank = RANKS[0][1]; RANKS.forEach((r) => { if (L.alt >= r[0]) rank = r[1]; });
      PG.ui.text(c, '"' + rank + '"', 778, 80, { size: 20, color: '#ff9e80' });
      PG.ui.text(c, L.alt + ' m high', 778, 118, { size: 34, color: '#fff', stroke: '#0b1a2e' });
      if (L.newAlt) PG.ui.text(c, 'NEW BEST!', 778, 146, { size: 18, color: '#80ed99', scale: 1 + Math.sin(S.t * 8) * 0.05 });
      PG.ui.text(c, 'Distance ' + L.dist + ' m', 778, 176, { size: 17, color: '#cfe8ff' });
      PG.ui.text(c, 'Fish ' + L.coins + '   Rings ' + L.rings + '   Bounces ' + L.bounces, 778, 200, { size: 15, color: '#cfe8ff' });
      PG.ui.text(c, 'Top speed ' + L.top, 778, 222, { size: 15, color: '#cfe8ff' });
      PG.ui.text(c, '+$' + L.cash, 778, 272, { size: 40, color: '#ffe082', stroke: '#0b1a2e' });
      if (L.won) PG.ui.text(c, 'MOON BONUS INCLUDED!', 778, 304, { size: 16, color: '#80ed99' });
    }
    PG.ui.text(c, 'CASH  $' + sv.cash, 778, 350, { size: 30, color: '#ffd54f', stroke: '#0b1a2e' });
    PG.ui.text(c, 'Best ' + sv.bestAlt + ' m   Flights ' + sv.runs + (sv.won ? '   Moons ' + sv.moons : ''), 778, 386, { size: 14, color: '#9fb7d6' });
    PG.ui.button(game, c, LAUNCH_BTN);
    PG.ui.text(c, 'or press SPACE', 785, 524, { size: 14, color: '#9fb7d6' });
    if (S.msg) PG.ui.text(c, S.msg.text, 300, 500, { size: 22, color: '#ff8a80', stroke: '#0b1a2e' });
  }

  if (typeof window !== 'undefined') window.__pr = { S: S, sv: sv, get R() { return R; }, get objs() { return objs; } };
  game.setScene(scene);
  game.start();
})();
