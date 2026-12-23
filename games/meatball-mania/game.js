/* MEATBALL MANIA  -  PreGames
 * Pinball on a gingham tablecloth. The ball is a meatball. Pepperoni bumpers, mushroom drop targets,
 * P-I-Z-Z-A rollovers for bonus multiplier, a pizza oven that unlocks MULTIBALL.
 * Left flipper: Z / Left arrow / Shift      Right flipper: / or M? no -> Right arrow / "/" / Shift(right)
 * Plunger: hold SPACE or Down arrow, release.  Nudge: X.   Mouse/touch: left half / right half of the screen = flippers,
 * hold the right panel to pull the plunger.  P pause, M mute, F fullscreen.
 */
(function () {
  'use strict';

  const W = 960, H = 540, TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'meatball-mania', title: 'Meatball Mania', width: W, height: H, bg: '#14100f' });
  const audio = game.audio, input = game.input, fx = game.fx;
  const OX = 270; // table x offset on screen
  const TW = 420, TH = 540;

  const GRAV = 640, BR = 9, MAXV = 1500;
  const RANKS = [[0, 'Raw Dough'], [30000, 'Sauce Apprentice'], [80000, 'Meatball Roller'], [160000, 'Pizzaiolo'], [300000, 'Mamma Mia Master'], [550000, 'Nonna\'s Favorite'], [900000, 'Pasta Pinball Wizard']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };
  const LINES = { bumper: ['MAMMA MIA!', 'SPICY!', 'PEPPERONI POWER!', 'THAT\'S-A NICE!'], drain: ['GONE LIKE LUNCH', 'THE MEATBALL ROLLED AWAY', 'BUON APPETITO... TO THE VOID'], save: ['BALL SAVED!', 'NONNA SAYS: TRY AGAIN'] };

  const SONG = (function () {
    const ch = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
    const bass = [], arp = [], lead = [], r = PG.seeded(21), sc = [69, 71, 72, 76, 79, 81];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 4 === 0 ? c[0] - 24 : i % 4 === 2 ? c[0] - 12 : 0); arp.push(i % 2 ? c[(i >> 1) % 3] + 12 : 0); lead.push(r() < 0.5 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 138, bass: bass, arp: arp, lead: lead, leadType: 'square', drums: 'k.h.s.hhk.hks.hh' };
  })();
  const SONG_MB = (function () {
    const ch = [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]];
    const bass = [], arp = [], lead = [], r = PG.seeded(7), sc = [62, 65, 69, 72, 74, 77];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 2 === 0 ? c[0] - 24 : 0); arp.push(c[i % 3] + 12); lead.push(r() < 0.6 ? sc[Math.floor(r() * sc.length)] + 12 : 0); } });
    return { bpm: 164, bass: bass, arp: arp, lead: lead, leadType: 'sawtooth', drums: 'k.hhs.hhk.hhskhh' };
  })();

  /* ---------------------------------------------------------------- */
  /* Table geometry (table-local coordinates)                          */
  /* ---------------------------------------------------------------- */
  const walls = [];
  function seg(x1, y1, x2, y2, o) { const s = Object.assign({ x1: x1, y1: y1, x2: x2, y2: y2, e: 0.45, hw: 0 }, o || {}); walls.push(s); return s; }
  const ARC = { cx: 210, cy: 200, r: 200 };
  (function build() {
    const N = 44;
    for (let i = 0; i < N; i++) { const a0 = Math.PI + (i / N) * Math.PI, a1 = Math.PI + ((i + 1) / N) * Math.PI; seg(ARC.cx + Math.cos(a0) * ARC.r, ARC.cy + Math.sin(a0) * ARC.r, ARC.cx + Math.cos(a1) * ARC.r, ARC.cy + Math.sin(a1) * ARC.r, { arc: true }); }
    seg(10, 200, 10, 560); seg(410, 200, 410, 560);
    seg(382, 205, 382, 514);                       // lane inner wall
    seg(382, 205, 410, 190, { ow: [-0.472, -0.882], e: 0.2, gate: true }); // one-way flap (collides only from above)
    // guides + posts
    seg(34, 392, 112, 470, { e: 0.35 }); seg(358, 392, 280, 470, { e: 0.35 });
    // slingshots (kick face + dead faces)
    for (const m of [0, 1]) {
      const X = (x) => (m ? 392 - x : x);
      seg(X(50), 330, X(96), 420, { kick: 470, sling: m ? 'R' : 'L', e: 0.6 });
      seg(X(50), 330, X(50), 382, { e: 0.4 }); seg(X(50), 382, X(96), 420, { e: 0.4 });
      seg(X(34), 392, X(50), 382, { e: 0.35 });
    }
    // top rollover separators
    for (const x of [130, 170, 210, 250]) seg(x, 40, x, 84, { e: 0.4 });
    // top-left & top-right corner deflectors
    seg(14, 120, 60, 80, { e: 0.4 });
  })();
  const posts = [{ x: 34, y: 392, r: 5 }, { x: 358, y: 392, r: 5 }, { x: 110, y: 468, r: 4 }, { x: 282, y: 468, r: 4 }, { x: 52, y: 330, r: 4 }, { x: 340, y: 330, r: 4 }];
  const BUMPERS = [{ x: 150, y: 165, r: 17, h: 0 }, { x: 236, y: 140, r: 17, h: 0 }, { x: 205, y: 215, r: 17, h: 0 }, { x: 290, y: 190, r: 17, h: 0 }];
  const LANES = [{ x: 110, l: 'P' }, { x: 150, l: 'I' }, { x: 190, l: 'Z' }, { x: 230, l: 'Z' }, { x: 270, l: 'A' }].map((l) => ({ x: l.x, y: 66, l: l.l, on: false }));
  const DROPS = [0, 1, 2].map((i) => ({ x: 30, y: 255 + i * 28, up: true, h: 0, seg: null }));
  DROPS.forEach((d) => { d.seg = seg(30, d.y - 11, 30, d.y + 11, { e: 0.4, drop: d, hw: 3 }); });
  const OVEN = { x: 340, y: 262, r: 14, glow: 0 };
  const FL = [
    { s: 1, px: 118, py: 478, L: 70, a: 0.5, w: 0, key: 'L' },
    { s: -1, px: 274, py: 478, L: 70, a: 0.5, w: 0, key: 'R' },
  ];
  const REST = 0.5, UP = -0.5;
  const PLUNGER = { x: 396, rest: 514, pull: 0 };

  /* ---------------------------------------------------------------- */
  /* State                                                             */
  /* ---------------------------------------------------------------- */
  const S = { mode: 'title', t: 0, score: 0, shown: 0, ball: 1, balls: 3, mult: 1, bonus: 0, hi: PG.save.get('meatball-hi', 0), mb: false, mbWait: 0, ovenN: 0, saveT: 0, tilt: false, nudges: [], dmd: { a: 'MEATBALL MANIA', b: 'PRESS SPACE TO START', t: 99 }, bonusT: 0, bonusCount: 0, charge: 0, charging: false, extra: false, endT: 0, newHi: false, shots: 0, multiballs: 0, jackpots: 0, drops: 0, pizzas: 0, queue: [], dropReset: 0, lastLaunch: 0, stall: 0 };
  let balls = [], parts = [], texts = [];
  let auto = /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : '');

  function dmd(a, b, t) { S.dmd = { a: a, b: b || '', t: t || 2.2 }; }
  function addScore(v, x, y) { v = Math.round(v); S.score += v; if (x !== undefined) texts.push({ x: x, y: y, str: '+' + v, t: 0, max: 0.8 }); if (!S.extra && S.score >= 150000) { S.extra = true; S.balls++; dmd('EXTRA BALL!', 'NONNA IS PROUD', 3); audio.sfx('powerup'); } }
  function puff(x, y, o) {
    const n = o.count || 8, cols = Array.isArray(o.color) ? o.color : [o.color || '#fff'];
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), sp = rand((o.speed || 120) * 0.2, o.speed || 120); if (parts.length > 400) parts.shift(); parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, max: rand(0.5, 1.0) * (o.life || 0.5), s: o.size || 3, c: pick(cols), g: o.grav || 0 }); }
  }

  function newBall(x, y, vx, vy) { const b = { x: x, y: y, vx: vx || 0, vy: vy || 0, r: BR, rot: 0, lock: 0, inLane: false, sq: 0, sqa: 0, rest: 0, trail: [] }; balls.push(b); return b; }
  function resetTable() {
    LANES.forEach((l) => { l.on = false; }); DROPS.forEach((d) => { d.up = true; d.h = 0; }); BUMPERS.forEach((b) => { b.h = 0; });
    S.mult = 1; S.bonus = 0; S.mb = false; S.ovenN = 0; S.tilt = false; S.nudges = []; S.saveT = 0;
  }
  function serve() {
    balls = []; const b = newBall(PLUNGER.x, 500); b.inLane = true;
    S.mode = 'play'; S.charge = 0; S.charging = false; PLUNGER.pull = 0; S.saveT = 0; S.launched = false;
    dmd('BALL ' + S.ball, 'HOLD SPACE, RELEASE TO LAUNCH', 3);
  }
  function startGame() {
    S.score = 0; S.shown = 0; S.ball = 1; S.balls = 3; S.extra = false; S.newHi = false; S.shots = S.multiballs = S.jackpots = S.drops = S.pizzas = 0;
    resetTable(); audio.unlock(); audio.music.start(SONG); game.report('start'); serve();
  }

  /* ---------------------------------------------------------------- */
  /* Physics                                                           */
  /* ---------------------------------------------------------------- */
  function flipperPts(f) { return { x1: f.px, y1: f.py, x2: f.px + f.s * f.L * Math.cos(f.a), y2: f.py + f.L * Math.sin(f.a) }; }

  function bounceSeg(b, x1, y1, x2, y2, hw, e, vsx, vsy, ow, kick) {
    const sx = x2 - x1, sy = y2 - y1, l2 = sx * sx + sy * sy;
    const t = clamp(((b.x - x1) * sx + (b.y - y1) * sy) / l2, 0, 1);
    const px = x1 + sx * t, py = y1 + sy * t;
    let dx = b.x - px, dy = b.y - py, d = Math.hypot(dx, dy);
    const rr = b.r + hw;
    if (d >= rr) return -1;
    let nx, ny;
    if (ow) { const side = (b.x - x1) * ow[0] + (b.y - y1) * ow[1]; if (side < 0) return -1; nx = ow[0]; ny = ow[1]; }
    else if (d < 1e-5) { nx = -sy / Math.sqrt(l2); ny = sx / Math.sqrt(l2); } else { nx = dx / d; ny = dy / d; }
    b.x = px + nx * rr; b.y = py + ny * rr;
    const rvx = b.vx - (vsx || 0), rvy = b.vy - (vsy || 0), vn = rvx * nx + rvy * ny;
    if (vn >= 0) return 0;
    b.vx = rvx - (1 + e) * vn * nx + (vsx || 0); b.vy = rvy - (1 + e) * vn * ny + (vsy || 0);
    if (kick) { const cur = b.vx * nx + b.vy * ny; if (cur < kick) { b.vx += nx * (kick - cur); b.vy += ny * (kick - cur); } }
    // light tangential friction
    return -vn;
  }

  function stepBall(b, dt) {
    if (b.lock > 0) return;
    b.vy += GRAV * dt;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > MAXV) { b.vx *= MAXV / sp; b.vy *= MAXV / sp; }
    b.vx *= 1 - 0.05 * dt; b.vy *= 1 - 0.05 * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    // lane plunger floor
    if (b.x > 382 && b.y > PLUNGER.rest - 2 - b.r && b.y < 560) { if (b.vy > 0 || b.y > PLUNGER.rest - b.r) { b.y = Math.min(b.y, PLUNGER.rest - b.r); if (b.vy > 0) b.vy *= -0.1; } b.inLane = true; }
    else if (b.y < 215) b.inLane = false;
    let imp;
    for (const w of walls) {
      if (w.drop && !w.drop.up) continue;
      const hit = bounceSeg(b, w.x1, w.y1, w.x2, w.y2, w.hw, w.e, 0, 0, w.ow, w.kick);
      if (hit > 0) onWall(b, w, hit);
    }
    for (const p of posts) { const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy), rr = b.r + p.r; if (d < rr && d > 0) { const nx = dx / d, ny = dy / d; b.x = p.x + nx * rr; b.y = p.y + ny * rr; const vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= 1.5 * vn * nx; b.vy -= 1.5 * vn * ny; } } }
    for (const bp of BUMPERS) {
      const dx = b.x - bp.x, dy = b.y - bp.y, d = Math.hypot(dx, dy), rr = b.r + bp.r;
      if (d < rr && d > 0) {
        const nx = dx / d, ny = dy / d; b.x = bp.x + nx * rr; b.y = bp.y + ny * rr;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) { b.vx -= 2 * vn * nx; b.vy -= 2 * vn * ny; }
        const cur = b.vx * nx + b.vy * ny; if (cur < 330) { b.vx += nx * (330 - cur); b.vy += ny * (330 - cur); }
        bp.h = 1; b.sq = 0.5; b.sqa = Math.atan2(ny, nx);
        addScore(100 * S.mult, bp.x + OX, bp.y - 24); S.bonus += 50;
        audio.sfx('boing', 1.4 + Math.random() * 0.5); fx.shake(1.5);
        puff(bp.x + nx * bp.r, bp.y + ny * bp.r, { count: 6, color: ['#ffd23f', '#ff6b6b', '#fff'], speed: 170, life: 0.3 });
        if (Math.random() < 0.18) dmd(pick(LINES.bumper), '', 1.0);
      }
    }
    for (const f of FL) {
      const p = flipperPts(f);
      const swing = f.w;
      const t = clamp(((b.x - p.x1) * (p.x2 - p.x1) + (b.y - p.y1) * (p.y2 - p.y1)) / (f.L * f.L), 0, 1);
      const vsx = -f.s * Math.sin(f.a) * f.L * t * swing, vsy = Math.cos(f.a) * f.L * t * swing;
      imp = bounceSeg(b, p.x1, p.y1, p.x2, p.y2, 6.5, 0.28, vsx, vsy, null, 0);
      if (imp > 40) { if (Math.abs(swing) > 4) { audio.sfx('hit', 1.3); } }
    }
    // rollovers
    for (const l of LANES) if (!l.on && Math.hypot(b.x - l.x, b.y - l.y) < 11) { l.on = true; l.flash = 1; addScore(500 * S.mult, l.x + OX, l.y + 20); audio.sfx('chime', 6 + LANES.filter((q) => q.on).length * 2); if (LANES.every((q) => q.on)) lanesDone(); }
    // oven
    if (b.cool > 0) b.cool -= dt; else if (Math.hypot(b.x - OVEN.x, b.y - OVEN.y) < 11 && b.lock <= 0) ovenCapture(b);
    // drain
    if (b.y > 560) b.dead = true;
  }

  function onWall(b, w, hit) {
    if (w.sling) {
      b.sq = 0.4;
      addScore(10 * S.mult); S.bonus += 20; w.flash = 1; audio.sfx('pop', 1.6); fx.shake(1.2);
      const cx = (w.x1 + w.x2) / 2, cy = (w.y1 + w.y2) / 2; puff(cx, cy, { count: 5, color: ['#ffe066', '#fff'], speed: 140, life: 0.25 });
    } else if (w.drop) {
      const d = w.drop; d.up = false; d.h = 1; S.drops++;
      addScore(1000 * S.mult, d.x + OX + 24, d.y); S.bonus += 300; audio.sfx('coin', 1.0); puff(d.x, d.y, { count: 8, color: ['#fff', '#e8d6b3', '#d9534f'], speed: 150, life: 0.4 });
      if (DROPS.every((q) => !q.up)) { addScore(10000 * S.mult, OX + 120, 250); S.bonus += 2000; dmd('MUSHROOM MADNESS!', '+10,000', 2.4); audio.sfx('powerup'); S.dropReset = 1.4; }
    } else if (hit > 160 && !w.gate) { audio.sfx('tick', 0.8 + Math.min(hit, 800) / 1600); }
  }

  function lanesDone() {
    LANES.forEach((l) => { l.on = false; l.flash = 1; });
    if (S.mult < 5) S.mult++;
    S.pizzas++;
    addScore(5000 * S.mult, OX + 210, 120); audio.sfx('powerup');
    dmd('P-I-Z-Z-A!', 'BONUS X' + S.mult, 2.4);
  }

  function ovenCapture(b) {
    b.lock = 1.0; b.vx = b.vy = 0; b.x = OVEN.x; b.y = OVEN.y; OVEN.glow = 1;
    audio.sfx('plop', 0.7);
    if (S.mb) {
      S.jackpots++; addScore(20000 * S.mult, OX + 300, 230); S.bonus += 3000; dmd('JACKPOT!!', '20,000 x' + S.mult, 2.6); audio.sfx('win'); fx.flash('#ffe066', 0.35);
    } else {
      S.ovenN++; addScore(5000 * S.mult, OX + 300, 230); S.bonus += 1000;
      if (S.ovenN >= 3) { dmd('MULTIBALL READY', 'NEXT OVEN HIT!', 2.2); }
      else dmd('OVEN HIT ' + S.ovenN + '/3', 'THREE FOR MULTIBALL', 2);
      if (S.ovenN === 3) { startMultiball(b); }
    }
  }
  function startMultiball(b) {
    S.mb = true; S.multiballs++; S.saveT = Math.max(S.saveT, 12); S.mbWait = 0;
    dmd('MEATBALL MULTIBALL!', '20,000 JACKPOT AT THE OVEN', 3); audio.sfx('win'); audio.music.start(SONG_MB); fx.flash('#ff9f1c', 0.5);
    S.queue = [0.5, 1.2];
  }
  function ovenEject(b) {
    const a = -2.2 + rand(-0.15, 0.15); b.vx = Math.cos(a) * 650; b.vy = Math.sin(a) * 650; b.lock = 0; b.cool = 1.8; OVEN.glow = 0.6;
    audio.sfx('explode', 1.4); puff(OVEN.x, OVEN.y, { count: 14, color: ['#ff9f1c', '#ffd23f', '#fff'], speed: 260, life: 0.5, size: 4 });
  }

  function nudge() {
    if (S.mode !== 'play' || S.tilt) return;
    const now = S.t; S.nudges = S.nudges.filter((n) => now - n < 4); S.nudges.push(now);
    for (const b of balls) { if (!b.inLane) { b.vx += rand(-80, 80); b.vy -= rand(60, 140); } }
    fx.shake(5); audio.sfx('thud', 1.2);
    if (S.nudges.length >= 3) { S.tilt = true; S.bonus = 0; dmd('TILT!', 'FLIPPERS OFF - NONNA IS ANGRY', 3); audio.sfx('hurt'); fx.flash('#ff4d6d', 0.4); }
    else if (S.nudges.length === 2) dmd('DANGER', 'DON\'T SHAKE THE TABLE', 1.2);
  }

  /* ---------------------------------------------------------------- */
  /* Update                                                            */
  /* ---------------------------------------------------------------- */
  function flipInput() {
    const p = input.pointer;
    let l = input.down('KeyZ', 'ArrowLeft', 'ShiftLeft'), r = input.down('Slash', 'ArrowRight', 'ShiftRight', 'KeyM2');
    if (p.down && !S.charging) { if (p.x < W / 2 - 40) l = true; else if (p.x > W / 2 + 40 && !(S.ballInLane() && p.x > 700)) r = true; }
    return { l: l && !S.tilt, r: r && !S.tilt };
  }
  S.ballInLane = () => balls.some((b) => b.inLane && b.y > 400 && b.x > 382);

  let botT = 0, botT2 = 0;
  function botControl() {
    const res = { l: false, r: false };
    for (const b of balls) {
      if (b.lock > 0) continue;
      if (b.y > 400 && b.vy > -50) {
        if (b.x < 205 && b.x > 100 && b.y > 430 && b.y < 505) res.l = true;
        if (b.x >= 187 && b.x < 295 && b.y > 430 && b.y < 505) res.r = true;
      }
    }
    botT2 += 1 / 60; if (botT2 > 0.5) botT2 = 0;
    if (botT2 > 0.25) { res.l = false; res.r = false; }
    return res;
  }

  function physicsFrame(dt, flips) {
    for (const f of FL) {
      const up = flips[f.key.toLowerCase()];
      const target = up ? UP : REST, old = f.a;
      f.a = PG.approach(f.a, target, (up ? 21 : 13) * dt);
      f.w = (f.a - old) / dt;
    }
    for (const b of balls) stepBall(b, dt);
  }

  function updatePlay(dt) {
    S.t += dt;
    S.shown += (S.score - S.shown) * 0.2;
    for (const bp of BUMPERS) bp.h = Math.max(0, bp.h - dt * 5);
    for (const w of walls) if (w.flash) w.flash = Math.max(0, w.flash - dt * 5);
    for (const l of LANES) if (l.flash) l.flash = Math.max(0, l.flash - dt * 2);
    for (const d of DROPS) d.h = Math.max(0, d.h - dt * 3);
    OVEN.glow = Math.max(0, OVEN.glow - dt * 1.2);
    if (S.dropReset > 0) { S.dropReset -= dt; if (S.dropReset <= 0) DROPS.forEach((d) => { d.up = true; }); }
    if (S.dmd.t > 0) S.dmd.t -= dt;
    // plunger
    const lane = balls.find((b) => b.inLane && b.x > 382 && b.y > 440);
    const spaceDown = input.down('Space', 'ArrowDown') || (input.pointer.down && input.pointer.x > 700 && !!lane);
    if (lane && !S.launched || (lane && S.mb)) {
      if (spaceDown && !S.tilt) { S.charging = true; S.charge = Math.min(1, S.charge + dt * 1.3); }
      else if (S.charging) { launch(lane, S.charge); S.charging = false; S.charge = 0; }
      if (auto && !S.charging) { botT += dt; if (botT > 1.2) { S.charge = 0.92 + Math.random() * 0.08; launch(lane, S.charge); S.charge = 0; botT = 0; } }
    } else { S.charging = false; }
    PLUNGER.pull = PG.damp(PLUNGER.pull, S.charging ? S.charge : 0, S.charging ? 20 : 40, dt);
    if (input.pressed('KeyX')) nudge();
    const flips = auto ? botControl() : flipInput();
    if (flips.l && !S._fl) audio.sfx('click', 0.7); S._fl = flips.l;
    if (flips.r && !S._fr) audio.sfx('click', 0.7); S._fr = flips.r;
    const sub = 1 / 240; let steps = Math.ceil(dt / sub);
    for (let i = 0; i < steps; i++) physicsFrame(dt / steps, flips);
    // post-step bookkeeping
    for (const b of balls) {
      if (b.lock > 0) { b.lock -= dt; if (b.lock <= 0) ovenEject(b); }
      b.sq = Math.max(0, b.sq - dt * 4);
      b.rot += Math.hypot(b.vx, b.vy) * dt / BR * 0.5;
      b.trail.push({ x: b.x, y: b.y }); if (b.trail.length > 8) b.trail.shift();
      // anti-stall
      if (!b.inLane && b.lock <= 0 && Math.hypot(b.vx, b.vy) < 6 && b.y < 500) { b.rest += dt; if (b.rest > 2.2) { b.vx += rand(-120, 120); b.vy -= 160; b.rest = 0; } } else b.rest = 0;
    }
    if (S.saveT > 0) S.saveT -= dt;
    if (S.queue.length) { S.queue = S.queue.map((q) => q - dt); while (S.queue.length && S.queue[0] <= 0) { S.queue.shift(); const b = newBall(OVEN.x, OVEN.y); b.lock = 0.01; b.cool = 0; } }
    // drains
    const dead = balls.filter((b) => b.dead);
    if (dead.length) {
      balls = balls.filter((b) => !b.dead);
      for (const b of dead) {
        if (S.saveT > 0 && !S.tilt) { audio.sfx('powerup'); dmd(pick(LINES.save[0]), '', 2); const nb = newBall(PLUNGER.x, 500); nb.inLane = true; S.launched = false; S.saveT = 0; dmd(pick(LINES.save), 'RE-LAUNCHING', 2); }
      }
      if (!balls.length && !S.queue.length) endBall();
      else if (S.mb && balls.length === 1) { S.mb = false; audio.music.start(SONG); dmd('MULTIBALL OVER', 'BACK TO REGULAR MEATBALLS', 2); S.ovenN = 0; }
      else if (S.mb === false && S.ovenN === 0 && false) { }
    }
    for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.97; p.vy = p.vy * 0.97 + p.g * dt; }
    parts = parts.filter((p) => p.t < p.max);
    for (const t of texts) t.t += dt; texts = texts.filter((t) => t.t < t.max);
  }
  function launch(b, pw) {
    if (pw < 0.05) pw = 0.05;
    b.vy = -(600 + pw * 720); b.vx = 0; S.launched = true; S.saveT = Math.max(S.saveT, S.mb ? 8 : 14); S.shots++;
    audio.sfx('shoot', 0.8); audio.sfx('whoosh', 0.8);
    dmd('GO GO GO!', 'BALL SAVE ACTIVE', 1.6);
  }
  function endBall() {
    S.mode = 'bonus'; S.bonusT = 0; S.bonusCount = 0; S.mb = false; S.queue = [];
    audio.sfx(S.tilt ? 'lose' : 'chime', S.tilt ? 1 : 4);
    if (!S.tilt) dmd('END OF BALL ' + S.ball, 'BONUS ' + S.bonus + ' x' + S.mult, 3); else dmd('TILTED', 'NO BONUS', 2.4);
    audio.music.start(SONG);
  }
  function afterBonus() {
    if (S.tilt === false) { }
    const bonus = S.tilt ? 0 : S.bonus * S.mult;
    S.score += bonus;
    if (S.ball >= S.balls) { gameOver(); return; }
    S.ball++; resetTable(); serve();
  }
  function gameOver() {
    S.mode = 'over'; S.endT = 0; audio.music.stop(); audio.sfx('lose');
    S.newHi = S.score > S.hi; if (S.newHi) { S.hi = S.score; PG.save.set('meatball-hi', S.hi); }
    game.report('gameover', { score: S.score, best: S.hi, multiballs: S.multiballs });
  }

  /* ---------------------------------------------------------------- */
  /* Drawing                                                           */
  /* ---------------------------------------------------------------- */
  let tableArt;
  function buildArt() {
    tableArt = PG.offscreen(TW, TH, (c) => {
      // table backdrop
      c.fillStyle = '#2b1b12'; c.fillRect(0, 0, TW, TH);
      // playfield clip: arc + walls polygon
      c.save(); c.beginPath(); c.moveTo(10, 560); c.lineTo(10, 200); c.arc(210, 200, 200, Math.PI, TAU); c.lineTo(410, 560); c.closePath(); c.clip();
      for (let j = 0; j < 28; j++) for (let i = 0; i < 22; i++) { c.fillStyle = (i + j) % 2 ? '#e8e3d6' : '#d9483b'; c.fillRect(i * 20 - 10, j * 20 - 10, 20, 20); }
      for (let j = 0; j < 28; j++) for (let i = 0; i < 22; i++) if ((i + j) % 2 === 0) { c.fillStyle = 'rgba(120,10,10,0.25)'; c.fillRect(i * 20 - 10, j * 20 - 10, 20, 20); }
      const g = c.createRadialGradient(210, 260, 80, 210, 280, 330); g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(30,5,0,0.5)'); c.fillStyle = g; c.fillRect(0, 0, TW, TH);
      // sauce splatters
      const r = PG.seeded(5); c.fillStyle = 'rgba(170,30,20,0.25)'; for (let k = 0; k < 14; k++) { c.beginPath(); c.arc(30 + r() * 350, 40 + r() * 460, 4 + r() * 8, 0, TAU); c.fill(); }
      // lane floor
      c.fillStyle = 'rgba(30,20,10,0.5)'; c.fillRect(382, 190, 28, 370);
      // top ring texture
      c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = 2; c.beginPath(); c.arc(210, 200, 170, Math.PI, TAU); c.stroke();
      // inlane arrows
      c.restore();
    }, 2);
  }

  function drawMeatball(c, b, scale) {
    c.save(); c.translate(b.x, b.y);
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(3, 5, 9, 6, 0, 0, TAU); c.fill();
    c.rotate(b.sqa || 0); c.scale(1 + (b.sq || 0) * 0.4, 1 - (b.sq || 0) * 0.35); c.rotate(-(b.sqa || 0));
    c.scale(scale || 1, scale || 1);
    const g = c.createRadialGradient(-3, -3, 1, 0, 0, 10); g.addColorStop(0, '#b7653a'); g.addColorStop(1, '#6e3418');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 9.5, 0, TAU); c.fill();
    c.save(); c.rotate(b.rot || 0); c.fillStyle = 'rgba(60,25,10,0.45)'; [[-4, 3, 1.8], [3, -5, 1.6], [5, 4, 1.4], [-6, -3, 1.2], [0, 6, 1.3]].forEach((q) => { c.beginPath(); c.arc(q[0], q[1], q[2], 0, TAU); c.fill(); }); c.fillStyle = 'rgba(255,230,200,0.25)'; c.beginPath(); c.arc(2, -1, 1.3, 0, TAU); c.fill(); c.restore();
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(-3.2, -4, 3.2, 1.8, -0.6, 0, TAU); c.fill();
    // googly eyes look along velocity
    const sp = Math.hypot(b.vx, b.vy) || 1, lx = b.vx / sp * 1.3, ly = b.vy / sp * 1.3;
    c.fillStyle = '#fff'; c.beginPath(); c.arc(-3, -1, 3, 0, TAU); c.arc(3.2, -1, 3, 0, TAU); c.fill();
    c.fillStyle = '#111'; c.beginPath(); c.arc(-3 + lx, -1 + ly, 1.4, 0, TAU); c.arc(3.2 + lx, -1 + ly, 1.4, 0, TAU); c.fill();
    c.restore();
  }

  function drawTable(c) {
    c.save(); c.translate(OX, 0);
    c.drawImage(tableArt, 0, 0, TW, TH);
    // walls (rails)
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (const w of walls) {
      if (w.drop) continue;
      if (w.gate) { c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 3; c.beginPath(); c.moveTo(w.x1, w.y1); c.lineTo(w.x2, w.y2); c.stroke(); continue; }
      c.strokeStyle = '#3b2314'; c.lineWidth = w.arc || w.x1 === w.x2 && (w.x1 === 10 || w.x1 === 410) ? 10 : 7; c.beginPath(); c.moveTo(w.x1, w.y1); c.lineTo(w.x2, w.y2); c.stroke();
    }
    for (const w of walls) {
      if (w.drop || w.gate) continue;
      c.strokeStyle = w.sling ? (w.flash ? '#fff7b0' : '#ffd23f') : '#9b6a3c'; c.lineWidth = w.sling ? 5 : 3; c.beginPath(); c.moveTo(w.x1, w.y1); c.lineTo(w.x2, w.y2); c.stroke();
    }
    // slingshot cheese fill
    for (const m of [0, 1]) { const X = (x) => (m ? 392 - x : x); c.fillStyle = 'rgba(255,214,64,0.55)'; c.beginPath(); c.moveTo(X(50), 330); c.lineTo(X(50), 382); c.lineTo(X(96), 420); c.closePath(); c.fill(); c.fillStyle = 'rgba(200,140,10,0.5)'; c.beginPath(); c.arc(X(60), 372, 3, 0, TAU); c.arc(X(68), 392, 2.5, 0, TAU); c.arc(X(58), 350, 2.2, 0, TAU); c.fill(); }
    // posts
    for (const p of posts) { c.fillStyle = '#d9d9d9'; c.beginPath(); c.arc(p.x, p.y, p.r + 1, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(p.x - 1, p.y - 1, p.r * 0.5, 0, TAU); c.fill(); }
    // rollover lanes
    for (const l of LANES) {
      const lit = l.on || (l.flash > 0 && Math.floor(S.t * 12) % 2);
      c.fillStyle = lit ? '#ffe066' : '#6a2a12'; c.beginPath(); c.arc(l.x, l.y, 9, 0, TAU); c.fill(); c.strokeStyle = '#2b1b12'; c.lineWidth = 2; c.stroke();
      if (lit) { c.fillStyle = 'rgba(255,224,102,0.35)'; c.beginPath(); c.arc(l.x, l.y, 15, 0, TAU); c.fill(); }
      PG.ui.text(c, l.l, l.x, l.y - 24, { size: 15, color: lit ? '#ffe066' : '#c9a47a', stroke: '#2b1b12' });
    }
    // bumpers (pepperoni)
    for (const b of BUMPERS) {
      const s = 1 + b.h * 0.18;
      c.save(); c.translate(b.x, b.y); c.scale(s, s);
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.arc(3, 5, b.r + 1, 0, TAU); c.fill();
      c.fillStyle = b.h > 0.4 ? '#ffffff' : '#b82424'; c.beginPath(); c.arc(0, 0, b.r, 0, TAU); c.fill();
      c.fillStyle = b.h > 0.4 ? '#ffd6d6' : '#d9403a'; c.beginPath(); c.arc(-1, -1, b.r - 3.5, 0, TAU); c.fill();
      c.fillStyle = 'rgba(110,10,10,0.7)'; [[-6, -4], [5, -7], [7, 4], [-3, 7], [0, 0]].forEach((q) => { c.beginPath(); c.arc(q[0], q[1], 2.1, 0, TAU); c.fill(); });
      c.strokeStyle = '#ffe9a8'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, b.r, 0, TAU); c.stroke();
      c.restore();
    }
    // drop targets (mushrooms)
    for (const d of DROPS) {
      c.save(); c.translate(d.x, d.y);
      if (d.up) { c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(1, -9, 9, 22); c.fillStyle = '#f5ecd7'; PG.ui.roundRect(c, 0, -4, 6, 8, 2); c.fill(); c.fillStyle = '#d9483b'; c.beginPath(); c.moveTo(-1, -12); c.quadraticCurveTo(13, -2, -1, 12); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(3, -5, 1.8, 0, TAU); c.arc(5, 3, 1.6, 0, TAU); c.fill(); }
      else { c.fillStyle = 'rgba(245,236,215,0.5)'; c.fillRect(-2, -3, 5, 6); }
      c.restore();
    }
    // oven
    c.save(); c.translate(OVEN.x, OVEN.y);
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(2, 3, 18, 0, TAU); c.fill();
    c.fillStyle = '#8a3b2a'; c.beginPath(); c.arc(0, 0, 18, 0, TAU); c.fill();
    c.strokeStyle = '#5a1f14'; c.lineWidth = 2; for (let k = 0; k < 8; k++) { const a = k * TAU / 8; c.beginPath(); c.moveTo(Math.cos(a) * 12, Math.sin(a) * 12); c.lineTo(Math.cos(a) * 18, Math.sin(a) * 18); c.stroke(); }
    const gl = clamp(OVEN.glow + (S.mb ? 0.5 + Math.sin(S.t * 10) * 0.3 : S.ovenN * 0.15), 0, 1);
    c.fillStyle = PG.mix('#1a0a05', '#ff9f1c', gl); c.beginPath(); c.arc(0, 0, 12, 0, TAU); c.fill();
    if (gl > 0.3) { c.fillStyle = 'rgba(255,200,80,' + gl * 0.5 + ')'; c.beginPath(); c.arc(0, 0, 22, 0, TAU); c.fill(); }
    PG.ui.text(c, 'OVEN', 0, -26, { size: 11, color: '#ffd9a0', stroke: '#2b1b12' });
    for (let k = 0; k < 3; k++) { c.fillStyle = (S.mb || k < S.ovenN) ? '#ffe066' : '#4a2a1a'; c.beginPath(); c.arc(-9 + k * 9, 30, 3.4, 0, TAU); c.fill(); }
    c.restore();
    // flippers (breadsticks)
    for (const f of FL) {
      const p = flipperPts(f), ang = Math.atan2(p.y2 - p.y1, p.x2 - p.x1);
      c.save(); c.translate(p.x1, p.y1); c.rotate(ang);
      c.fillStyle = 'rgba(0,0,0,0.3)'; PG.ui.roundRect(c, -8, -4, f.L + 12, 17, 8); c.fill();
      c.fillStyle = '#e6b866'; PG.ui.roundRect(c, -9, -8, f.L + 14, 16, 8); c.fill();
      c.fillStyle = '#f6d99a'; PG.ui.roundRect(c, -6, -6, f.L + 8, 7, 4); c.fill();
      c.strokeStyle = 'rgba(150,90,20,0.5)'; c.lineWidth = 1.4; for (let k = 10; k < f.L; k += 12) { c.beginPath(); c.moveTo(k, -7); c.lineTo(k + 4, 7); c.stroke(); }
      c.fillStyle = '#fff'; [[16, -3], [34, 2], [50, -2]].forEach((q) => c.fillRect(q[0], q[1], 2, 1.2));
      c.restore();
      c.fillStyle = '#b97a2b'; c.beginPath(); c.arc(f.px, f.py, 6, 0, TAU); c.fill(); c.fillStyle = '#e6b866'; c.beginPath(); c.arc(f.px - 1, f.py - 1, 2.5, 0, TAU); c.fill();
    }
    // plunger
    const py = PLUNGER.rest + PLUNGER.pull * 26;
    c.fillStyle = '#777'; c.fillRect(PLUNGER.x - 2, py, 4, 560 - py);
    c.strokeStyle = '#c9c9c9'; c.lineWidth = 2; c.beginPath(); for (let k = 0; k < 8; k++) { const yy = py + 4 + k * 5; c.moveTo(PLUNGER.x - 8, yy); c.lineTo(PLUNGER.x + 8, yy + 2.5); } c.stroke();
    c.fillStyle = '#e63946'; PG.ui.roundRect(c, PLUNGER.x - 12, py - 4, 24, 8, 3); c.fill();
    // ball trails + balls
    for (const b of balls) {
      if (b.lock > 0) continue;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 500) b.trail.forEach((q, i) => { c.fillStyle = 'rgba(120,50,20,' + (i / b.trail.length * 0.25) + ')'; c.beginPath(); c.arc(q.x, q.y, 6 * i / b.trail.length + 2, 0, TAU); c.fill(); });
      drawMeatball(c, b, 1);
    }
    for (const p of parts) { c.globalAlpha = Math.max(0, 1 - p.t / p.max); c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.fill(); }
    c.globalAlpha = 1;
    for (const t of texts) PG.ui.text(c, t.str, t.x - OX, t.y, { size: 16, color: '#ffe066', stroke: '#2b1b12', alpha: 1 - t.t / t.max });
    c.restore();
    // table frame (outside clip)
    c.fillStyle = '#1a100a'; c.fillRect(OX - 24, 0, 24, H); c.fillRect(OX + TW, 0, 24, H);
    c.fillStyle = '#4a2c18'; c.fillRect(OX - 8, 0, 8, H); c.fillRect(OX + TW, 0, 8, H);
  }

  function drawSide(c) {
    // backglass left
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2a0f1a'); g.addColorStop(1, '#14100f'); c.fillStyle = g; c.fillRect(0, 0, OX - 24, H); c.fillRect(OX + TW + 24, 0, W - OX - TW - 24, H);
    // neon title
    const fl = 0.85 + Math.sin(S.t * 7) * 0.05 + (Math.sin(S.t * 31) > 0.97 ? -0.4 : 0);
    PG.ui.text(c, 'MEATBALL', 123, 62, { size: 40, color: '#ff6b6b', stroke: '#6b0f1a', alpha: fl, shadow: 'rgba(255,60,60,0.5)', strokeWidth: 8 });
    PG.ui.text(c, 'MANIA', 123, 108, { size: 50, color: '#ffe066', stroke: '#7a4a00', alpha: fl, shadow: 'rgba(255,200,60,0.5)', strokeWidth: 9, rotate: -0.03 });
    // DMD
    c.fillStyle = '#050805'; PG.ui.roundRect(c, 14, 150, 222, 110, 8); c.fill(); c.strokeStyle = '#3b2a1a'; c.lineWidth = 4; c.stroke();
    const d = S.dmd, on = d.t > 0 || S.mode === 'title';
    c.save(); c.beginPath(); PG.ui.roundRect(c, 14, 150, 222, 110, 8); c.clip();
    c.fillStyle = 'rgba(255,170,0,0.07)'; for (let y = 154; y < 260; y += 4) for (let x = 18; x < 234; x += 4) c.fillRect(x, y, 3, 3);
    const msgA = on ? d.a : 'BALL ' + S.ball + '   MULT X' + S.mult, msgB = on ? d.b : (S.mb ? 'MULTIBALL!' : 'KEEP IT ROLLING');
    PG.ui.text(c, msgA, 125, 190, { size: msgA.length > 14 ? 17 : 22, color: '#ffb000', weight: 800, alpha: 0.95 });
    PG.ui.text(c, msgB, 125, 226, { size: msgB.length > 22 ? 11.5 : 14, color: '#ff8c00', weight: 700, alpha: 0.9 });
    c.restore();
    // controls hint
    PG.ui.text(c, 'Z / LEFT / SHIFT   left flipper', 22, 306, { size: 13, align: 'left', color: '#d9c7a8' });
    PG.ui.text(c, '/ / RIGHT / SHIFT   right flipper', 22, 328, { size: 13, align: 'left', color: '#d9c7a8' });
    PG.ui.text(c, 'HOLD SPACE   plunger', 22, 350, { size: 13, align: 'left', color: '#d9c7a8' });
    PG.ui.text(c, 'X   nudge (3 = TILT)', 22, 372, { size: 13, align: 'left', color: '#d9c7a8' });
    PG.ui.text(c, 'Mouse: left/right half', 22, 394, { size: 12, align: 'left', color: '#a9967a' });
    PG.ui.text(c, 'P-I-Z-Z-A = bonus multiplier', 22, 430, { size: 13, align: 'left', color: '#ffe066' });
    PG.ui.text(c, '3 oven hits = MULTIBALL', 22, 452, { size: 13, align: 'left', color: '#ff9f43' });
    PG.ui.text(c, 'Clear mushrooms = 10,000', 22, 474, { size: 13, align: 'left', color: '#ffb3c1' });
    // right: scoring
    const rx = OX + TW + 24 + 16, rw = W - rx - 14;
    PG.ui.text(c, 'SCORE', rx + rw / 2, 40, { size: 20, color: '#bda98c' });
    PG.ui.text(c, Math.round(S.shown).toLocaleString(), rx + rw / 2, 82, { size: 38, color: '#ffe066', stroke: '#3b2200' });
    PG.ui.text(c, 'HI ' + Math.max(S.hi, S.score).toLocaleString(), rx + rw / 2, 118, { size: 16, color: '#d9c7a8' });
    PG.ui.text(c, 'BALL', rx + 30, 168, { size: 16, color: '#bda98c' });
    for (let i = 0; i < S.balls; i++) { const bb = { x: rx + 100 + i * 26, y: 168, vx: 0, vy: 0, rot: 0, sq: 0 }; c.globalAlpha = i + 1 < S.ball ? 0.25 : 1; drawMeatball(c, bb, 0.8); c.globalAlpha = 1; if (i + 1 === S.ball) { c.strokeStyle = '#ffe066'; c.lineWidth = 2; c.beginPath(); c.arc(bb.x, bb.y, 12, 0, TAU); c.stroke(); } }
    PG.ui.text(c, 'BONUS', rx + 36, 214, { size: 16, color: '#bda98c' });
    PG.ui.text(c, S.bonus.toLocaleString() + ' x' + S.mult, rx + rw - 10, 214, { size: 20, align: 'right', color: '#fff' });
    PG.ui.text(c, 'MULT', rx + 30, 250, { size: 14, color: '#bda98c' });
    for (let i = 1; i <= 5; i++) { c.fillStyle = i <= S.mult ? '#ffb000' : '#3b2a1a'; PG.ui.roundRect(c, rx + 100 + (i - 1) * 22, 240, 19, 20, 5); c.fill(); PG.ui.text(c, 'x' + i, rx + 109.5 + (i - 1) * 22, 251, { size: 10, color: i <= S.mult ? '#3b2200' : '#6b5a46' }); }
    // status lights
    const stat = [['BALL SAVE', S.saveT > 0, '#4cc9f0'], ['MULTIBALL', S.mb, '#ff9f1c'], ['TILT', S.tilt, '#ff4d6d']];
    stat.forEach((s, i) => { const y = 300 + i * 32; c.fillStyle = s[1] ? s[2] : '#2a2018'; PG.ui.roundRect(c, rx, y - 11, rw, 22, 6); c.fill(); PG.ui.text(c, s[0] + (s[0] === 'BALL SAVE' && S.saveT > 0 ? '  ' + Math.ceil(S.saveT) : ''), rx + rw / 2, y, { size: 13, color: s[1] ? '#10222b' : '#6b5a46' }); });
    // plunger meter
    PG.ui.text(c, 'PLUNGER', rx + rw / 2, 420, { size: 13, color: '#bda98c' });
    c.fillStyle = '#2a2018'; PG.ui.roundRect(c, rx, 432, rw, 14, 7); c.fill(); c.fillStyle = PG.mix('#9bf6a0', '#ff4d6d', S.charge); PG.ui.roundRect(c, rx, 432, Math.max(7, rw * S.charge), 14, 7); c.fill();
    PG.ui.text(c, rankOf(S.score), rx + rw / 2, 480, { size: 15, color: '#9bf6a0' });
  }

  function drawTitle(c) {
    c.fillStyle = 'rgba(8,4,4,0.6)'; c.fillRect(OX - 24, 0, TW + 48, H);
    PG.ui.text(c, 'MEATBALL', OX + 210, 140, { size: 66, color: '#ff6b6b', stroke: '#6b0f1a', shadow: 'rgba(0,0,0,0.4)', rotate: -0.04 + Math.sin(S.t * 1.4) * 0.015 });
    PG.ui.text(c, 'MANIA', OX + 210, 214, { size: 78, color: '#ffe066', stroke: '#7a4a00', shadow: 'rgba(0,0,0,0.4)', rotate: 0.03 + Math.sin(S.t * 1.2) * 0.012 });
    drawMeatball(c, { x: OX + 210, y: 290 + Math.sin(S.t * 4) * 10, vx: Math.cos(S.t), vy: Math.sin(S.t), rot: S.t * 3, sq: 0 }, 2.6);
    PG.ui.text(c, 'Nonna\'s table. Nonna\'s rules.', OX + 210, 360, { size: 17, color: '#fff' });
    const b = { x: OX + 80, y: 400, w: 260, h: 62, label: 'SERVE IT!', color: '#ff7aa8', size: 32 };
    S.btn = b; PG.ui.button(game, c, b);
    PG.ui.text(c, 'Press SPACE or click', OX + 210, 490, { size: 15, color: '#d9c7a8' });
  }
  function drawBonus(c) {
    c.fillStyle = 'rgba(10,5,5,0.7)'; c.fillRect(OX - 8, 0, TW + 16, H);
    PG.ui.text(c, S.tilt ? 'TILT!' : 'END OF BALL ' + S.ball, OX + 210, 160, { size: 38, color: S.tilt ? '#ff6b6b' : '#ffe066', stroke: '#3b2200' });
    if (!S.tilt) {
      const total = S.bonus * S.mult, shown = Math.round(total * clamp(S.bonusT / 1.4, 0, 1));
      PG.ui.text(c, 'BONUS  ' + S.bonus.toLocaleString() + '  x' + S.mult, OX + 210, 230, { size: 22, color: '#fff' });
      PG.ui.text(c, '+' + shown.toLocaleString(), OX + 210, 290, { size: 50, color: '#9bf6a0', stroke: '#10331a' });
    } else PG.ui.text(c, 'Nonna says: no bonus for you.', OX + 210, 250, { size: 20, color: '#fff' });
    if (S.bonusT > 1.8) PG.ui.text(c, 'Press SPACE', OX + 210, 360, { size: 18, color: '#fff', alpha: 0.6 + Math.sin(S.t * 6) * 0.4 });
  }
  function drawOver(c) {
    c.fillStyle = 'rgba(10,5,5,' + clamp(S.endT * 1.4, 0, 0.82) + ')'; c.fillRect(0, 0, W, H);
    PG.ui.panel(c, W / 2 - 250, 60, 500, 420, { color: 'rgba(34,18,16,0.96)', stroke: '#ffb000', lineWidth: 4 });
    PG.ui.text(c, 'GAME OVER', W / 2, 108, { size: 50, color: '#ff9a7a', stroke: '#4a1408' });
    PG.ui.text(c, 'The meatball has retired to the pasta pot.', W / 2, 146, { size: 16, color: '#d9c7a8' });
    PG.ui.text(c, S.score.toLocaleString(), W / 2, 210, { size: 62, color: '#ffe066', stroke: '#3b2200' });
    PG.ui.text(c, '"' + rankOf(S.score) + '"', W / 2, 260, { size: 26, color: '#9bf6a0', stroke: '#10331a' });
    if (S.newHi) PG.ui.text(c, 'NEW HI-SCORE!', W / 2 + 175, 160, { size: 20, color: '#ff9ff3', stroke: '#3b1a4a', rotate: 0.2 });
    const rows = [['Multiballs', S.multiballs], ['Jackpots', S.jackpots], ['Mushrooms', S.drops], ['PIZZA bonuses', S.pizzas]];
    rows.forEach((r, i) => { const x = W / 2 + (i % 2 ? 10 : -220), y = 312 + Math.floor(i / 2) * 32; PG.ui.text(c, r[0], x, y, { size: 16, align: 'left', color: '#bda98c' }); PG.ui.text(c, String(r[1]), x + 200, y, { size: 18, align: 'right', color: '#fff' }); });
    PG.ui.text(c, 'HI-SCORE ' + S.hi.toLocaleString(), W / 2, 392, { size: 18, color: '#ffe066' });
    const b = { x: W / 2 - 120, y: 410, w: 240, h: 54, label: 'AGAIN!', color: '#ff7aa8', size: 28 };
    S.btn = b; PG.ui.button(game, c, b);
  }

  /* ---------------------------------------------------------------- */
  /* Scene                                                             */
  /* ---------------------------------------------------------------- */
  const scene = {
    enter() { S.mode = 'title'; balls = [newBall(PLUNGER.x, 500)]; balls = []; buildArt(); },
    update(dt) {
      S.t += dt;
      if (S.mode === 'title') {
        for (const p of parts) p.t += dt;
        if (input.confirm() || (S.btn && PG.ui.clicked(game, S.btn))) startGame();
      } else if (S.mode === 'play') updatePlay(dt);
      else if (S.mode === 'bonus') {
        S.bonusT += dt; S.shown += (S.score - S.shown) * 0.2;
        if (S.bonusT > 1.8 && (input.confirm() || auto || S.bonusT > 5)) afterBonus();
      } else { S.endT += dt; if (S.endT > 0.8 && (input.confirm() || auto || (S.btn && PG.ui.clicked(game, S.btn)))) startGame(); }
    },
    draw(c) { c.fillStyle = '#14100f'; c.fillRect(0, 0, W, H); drawTable(c); drawSide(c); },
    drawUI(c) {
      if (S.mode === 'title') drawTitle(c);
      if (S.mode === 'bonus') drawBonus(c);
      if (S.mode === 'over') drawOver(c);
    },
  };
  window.__pb = { S: S, get balls() { return balls; }, setAuto: (v) => { auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
