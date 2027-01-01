/* HAMSTER PUTT-PUTT - PreGames
 * Mini golf where the ball is a hamster in a ball. 9 crazy holes.
 * Mouse/touch: press anywhere, drag BACK from the hamster, release to shoot (longer = harder).
 * Keys: LEFT/RIGHT aim, hold SPACE to charge power, release to shoot.  R: restart hole (+1 stroke).
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU, rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'hamster-putt', title: 'Hamster Putt-Putt', width: W, height: H, bg: '#6fc15a' });
  const audio = game.audio, input = game.input, fx = game.fx;
  const TS = 40, GC = 22, GR = 12, WWD = GC * TS, WHT = GR * TS, TOP = 80, BOT = 522, BR = 9, HR = 13, WALLH = 20, MAXS = 8, OUT = '#2a1a12';
  const RANKS = [[0, 'Seed Spiller'], [1500, 'Wheel Wobbler'], [3000, 'Hamster Rookie'], [4200, 'Putt-Putt Pro'], [5200, 'Birdie Hunter'], [6400, 'Cheek Pouch Champion'], [8000, 'Grand Hamster Master']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };
  const SONG = (function () {
    const ch = [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]], bass = [], arp = [], lead = [], r = PG.seeded(12), sc5 = [72, 74, 76, 79, 81];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 8 === 0 ? c[0] - 12 : i % 8 === 4 ? c[2] - 12 : 0); arp.push(i % 2 === 1 ? c[(i >> 1) % 3] + 12 : 0); lead.push(i % 4 === 2 && r() < 0.55 ? sc5[Math.floor(r() * sc5.length)] : 0); } });
    return { bpm: 98, bass: bass, arp: arp, lead: lead, leadType: 'triangle', drums: 'k...s...k..ks...' };
  })();

  /* ---------- projection: tilted table with perspective ---------- */
  const sc = (y) => 0.80 + 0.20 * y / WHT;
  const FN = (y) => (0.80 * y + 0.10 * y * y / WHT) / (0.90 * WHT);
  const PYf = (y) => TOP + (BOT - TOP) * FN(y);
  const PXf = (x, y) => 480 + (x - WWD / 2) * sc(y);
  function P(x, y, h) { h = h || 0; const s = sc(y), px = PXf(x, y); return [px + (px - 480) * 0.0022 * h, PYf(y) - h * s]; }
  function unproj(px, py) { let lo = -200, hi = WHT + 200; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (PYf(m) < py) lo = m; else hi = m; } const y = lo; return [(px - 480) / sc(y) + WWD / 2, y]; }

  /* ---------- holes (8 interior rows x 16 cols; walls added around) ---------- */
  const HOLES = [
    { name: 'Warm-Up Wheel', par: 2, tip: 'Easy does it.', rows: ['................', '.........#......', '.....#..........', '.T............H.', '.....#..........', '.........#......', '................', '................'] },
    { name: 'Sand Trap Snack', par: 3, tip: 'Sand eats speed. Go around!', rows: ['................', '................', '.T.......ss.....', '.........ss.....', '.........ss..#H.', '.........ss..#..', '................', '................'] },
    { name: 'Windmill Willy', par: 3, tip: 'Time the blades.', rows: ['.......##.......', '.......##.......', '................', '.T............H.', '................', '................', '.......##.......', '.......##.......'], mills: [{ x: 440, y: 240, L: 70, w: 1.6, ph: 0 }], gap: [2, 5, 7, 8] },
    { name: 'Ice Ice Baby', par: 3, tip: 'Ice has no brakes.', rows: ['..iiiiiiiiiiii..', '..iiiiiiiiiiii..', '..iii#iiiiiiii..', 'T.iiiiiiii#iii.H', '..iiiiiii#iiiii.'.slice(0, 16), '..iiiiiiiiiiii..', '..iiiiiiiiiiii..', '................'] },
    { name: 'Bumper Cars', par: 3, tip: 'Bumpers go BOING.', rows: ['................', '....o.....o.....', '.........ss.....', 'T....o.....o...H', '.........ss.....', '....o.....o.....', '................', '................'] },
    { name: 'Moat of Doom', par: 4, tip: 'Water = +1 stroke. Use the bridge.', rows: ['.......wwww.....', '.......wwww.....', '................', '.T............H.', '................', '................', '.......wwww.....', '.......wwww.....'], sliders: [{ x: 455, y: 240, hw: 18, hh: 18, ax: 'y', rg: 70, sp: 1.7, ph: 0 }, { x: 505, y: 240, hw: 18, hh: 18, ax: 'y', rg: 70, sp: 1.7, ph: Math.PI }] },
    { name: 'Boost Highway', par: 3, tip: 'Green arrows go zoom.', rows: ['................', '.T..>>>>>>......', '................', '##############..', '................', '......<<<<<<....', '................', '..H.............'], sliders: [{ x: 540, y: 160, hw: 16, hh: 20, ax: 'y', rg: 38, sp: 2.1, ph: 0 }] },
    { name: 'Zigzag Zoo', par: 4, tip: 'Round the bend, three times.', rows: ['T...#.......#...', '....#...#...#...', '....#...#...#...', '....#.ss#...#.H.', '....#...#.o.#...', '....#...#...#...', '....#...#...#...', '........#.......'] },
    { name: 'Fork Frenzy', par: 5, tip: 'Two windmills. Good luck.', rows: ['.....#....#.....', '.....#....#.....', '............ww..', '.T......ss....H.', '................', '............ww..', '.....#....#.....', '.....#....#.....'], mills: [{ x: 340, y: 240, L: 62, w: 1.8, ph: 0 }, { x: 540, y: 240, L: 62, w: -1.5, ph: 1 }] }
  ];
  HOLES.forEach((h) => { h.rows = h.rows.map((r) => (r + '................').slice(0, 16)); });

  /* ---------- hole state ---------- */
  const S = { mode: 'title', t: 0, btn: {}, hi: PG.save.get('hp-hi', 0), auto: /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : ''), started: false, hole: 0, total: 0, strokes: 0, phase: 'aim', pt: 0, aim: 0, pw: 0.5, charging: false, dir: 1, drag: null, bt: 0, results: [], shake: 0, resultT: 0, msg: '', msgSub: '', hpts: 0 };
  let G = [], DF = [], mills = [], sliders = [], bumpers = [], pads = [], tee = { x: 0, y: 0 }, hole = { x: 0, y: 0 }, ball = null, parts = [], texts = [], floorC = null, T0 = 0, trail = [], confetti = [];
  const sfxT = {};
  function sfx(n, p) { const k = n + (p || 1); if (S.t - (sfxT[k] || -1) > 0.06) { sfxT[k] = S.t; audio.sfx(n, p); } }
  function ptext(s, x, y, col, size) { texts.push({ s: s, x: x, y: y, c: col || '#fff', size: size || 20, t: 0 }); }
  function puff(x, y, n, col, spd, g) { for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(20, spd || 120); parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, g: g === undefined ? 300 : g, life: 0, max: rand(0.3, 0.8), col: Array.isArray(col) ? pick(col) : col, r: rand(1.8, 4) }); } }
  const tc = (c, r) => (r >= 0 && r < GR && c >= 0 && c < GC) ? G[r][c] : ' ';
  const tileAt = (x, y) => tc(Math.floor(x / TS), Math.floor(y / TS));
  const isWall = (ch) => ch === '#' || ch === ' ';

  function loadHole(n) {
    const h = HOLES[n]; S.hole = n; G = []; mills = []; sliders = []; bumpers = []; pads = []; trail = []; confetti = [];
    const blank = ' '.repeat(GC), wall = '  ##################  ', I = (s) => '  #' + s + '#  '; const lines = [blank, wall].concat(h.rows.map(I), [wall, blank]);
    for (let r = 0; r < GR; r++) { G.push([]); for (let c = 0; c < GC; c++) G[r].push(lines[r][c] || ' '); }
    for (let r = 0; r < GR; r++) for (let c = 0; c < GC; c++) { const ch = G[r][c], cx0 = c * TS + TS / 2, cy0 = r * TS + TS / 2; if (ch === 'T') { tee = { x: cx0, y: cy0 }; G[r][c] = '.'; } else if (ch === 'H') { hole = { x: cx0, y: cy0 }; G[r][c] = '.'; } else if (ch === 'o') { bumpers.push({ x: cx0, y: cy0, r: 15, hit: 0 }); G[r][c] = '.'; } }
    (h.mills || []).forEach((m) => mills.push({ x: m.x, y: m.y, L: m.L, w: m.w, ph: m.ph || 0 }));
    (h.sliders || []).forEach((s) => sliders.push(Object.assign({}, s)));
    ball = { x: tee.x, y: tee.y, vx: 0, vy: 0, sx: tee.x, sy: tee.y, roll: 0, moving: false, sink: 0 };
    S.strokes = 0; S.phase = 'aim'; S.pt = 0; S.aim = 0; S.pw = 0.5; S.charging = false; S.drag = null; T0 = 0; buildFloor(); parts = []; texts = [];
    DF = []; for (let r = 0; r < GR; r++) DF.push(new Array(GC).fill(9999)); const q = [[Math.floor(hole.x / TS), Math.floor(hole.y / TS)]]; DF[q[0][1]][q[0][0]] = 0;
    for (let i = 0; i < q.length; i++) { const c = q[i][0], r = q[i][1]; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach((d) => { const nc = c + d[0], nr = r + d[1], ch = tc(nc, nr); if (isWall(ch) || ch === 'w' || DF[nr][nc] < 9999) return; DF[nr][nc] = DF[r][c] + 1 + (ch === 's' ? 0.6 : 0); q.push([nc, nr]); }); }
  }

  /* ---------- obstacles as pure functions of time ---------- */
  function sliderPos(s, t) { const o = Math.sin(s.sp * t + s.ph) * s.rg, v = Math.cos(s.sp * t + s.ph) * s.rg * s.sp; return s.ax === 'y' ? { x: s.x, y: s.y + o, vx: 0, vy: v } : { x: s.x + o, y: s.y, vx: v, vy: 0 }; }
  function millAng(m, t) { return m.ph + m.w * t; }

  /* ---------- ball physics (shared by game and bot) ---------- */
  function bounceOff(b, nx, ny, bvx, bvy, e, kick) {
    const rvx = b.vx - bvx, rvy = b.vy - bvy, vn = rvx * nx + rvy * ny; if (vn >= 0) return 0;
    const j = -(1 + e) * vn; b.vx += j * nx; b.vy += j * ny; if (kick) { b.vx += nx * kick; b.vy += ny * kick; } return -vn;
  }
  function circAABB(b, x0, y0, x1, y1, bvx, bvy, e) {
    const qx = clamp(b.x, x0, x1), qy = clamp(b.y, y0, y1); let dx = b.x - qx, dy = b.y - qy, d2 = dx * dx + dy * dy; if (d2 >= BR * BR) return 0;
    let nx, ny, d; if (d2 < 1e-6) { const l = b.x - x0, r = x1 - b.x, t = b.y - y0, bo = y1 - b.y, m = Math.min(l, r, t, bo); if (m === l) { nx = -1; ny = 0; } else if (m === r) { nx = 1; ny = 0; } else if (m === t) { nx = 0; ny = -1; } else { nx = 0; ny = 1; } d = -m; } else { d = Math.sqrt(d2); nx = dx / d; ny = dy / d; }
    b.x += nx * (BR - d); b.y += ny * (BR - d); return bounceOff(b, nx, ny, bvx || 0, bvy || 0, e === undefined ? 0.78 : e, 0) || 0.0001;
  }
  function stepBall(b, dt, t, ev) {
    let v = Math.hypot(b.vx, b.vy); const n = Math.max(1, Math.ceil(v * dt / 3)), h = dt / n;
    for (let k = 0; k < n; k++) {
      const tt = t + k * h, ch = tileAt(b.x, b.y); v = Math.hypot(b.vx, b.vy);
      if (v > 0) { const dec = ch === 's' ? 700 : ch === 'i' ? 22 : 150; const nv = Math.max(0, v - dec * h); b.vx *= nv / v; b.vy *= nv / v; }
      if (ch === '>' || ch === '<' || ch === '^' || ch === 'v') { const ax = ch === '>' ? 1 : ch === '<' ? -1 : 0, ay = ch === 'v' ? 1 : ch === '^' ? -1 : 0; b.vx += ax * 1100 * h; b.vy += ay * 1100 * h; const sp = Math.hypot(b.vx, b.vy); if (sp > 700) { b.vx *= 700 / sp; b.vy *= 700 / sp; } if (ev) ev.pad = true; }
      const dh = Math.hypot(hole.x - b.x, hole.y - b.y); if (dh < 24 && v < 320) { const pull = 520 * (1 - dh / 24); b.vx += (hole.x - b.x) / (dh + 0.01) * pull * h; b.vy += (hole.y - b.y) / (dh + 0.01) * pull * h; }
      b.x += b.vx * h; b.y += b.vy * h;
      const c0 = Math.floor(b.x / TS), r0 = Math.floor(b.y / TS);
      for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++) if (isWall(tc(c, r))) { const imp = circAABB(b, c * TS, r * TS, (c + 1) * TS, (r + 1) * TS, 0, 0, 0.8); if (imp > 0 && ev) ev.wall = Math.max(ev.wall || 0, imp); }
      for (const bu of bumpers) { const dx = b.x - bu.x, dy = b.y - bu.y, d = Math.hypot(dx, dy); if (d < BR + bu.r && d > 0.01) { const nx = dx / d, ny = dy / d; b.x = bu.x + nx * (BR + bu.r); b.y = bu.y + ny * (BR + bu.r); const imp = bounceOff(b, nx, ny, 0, 0, 0.9, 260); if (imp > 0 && ev) { ev.bump = bu; } } }
      for (const m of mills) { const a0 = millAng(m, tt), w = m.w; for (let i = 0; i < 4; i++) { const a = a0 + i * Math.PI / 2, ex = Math.cos(a), ey = Math.sin(a); const rx = b.x - m.x, ry = b.y - m.y; const pr = clamp(rx * ex + ry * ey, 0, m.L); const qx = m.x + ex * pr, qy = m.y + ey * pr; const dx = b.x - qx, dy = b.y - qy, d = Math.hypot(dx, dy); if (d < BR + 4 && d > 0.01) { const nx = dx / d, ny = dy / d; b.x = qx + nx * (BR + 4); b.y = qy + ny * (BR + 4); const bvx = -w * (qy - m.y), bvy = w * (qx - m.x); const imp = bounceOff(b, nx, ny, bvx, bvy, 0.7, 0); if (imp > 0 && ev) ev.wall = Math.max(ev.wall || 0, imp); } } }
      for (const s of sliders) { const p = sliderPos(s, tt); const imp = circAABB(b, p.x - s.hw, p.y - s.hh, p.x + s.hw, p.y + s.hh, p.vx, p.vy, 0.8); if (imp > 0 && ev) ev.wall = Math.max(ev.wall || 0, imp); }
      const ch2 = tileAt(b.x, b.y); if (ch2 === 'w') { if (ev) ev.splash = true; return; }
      const d2 = Math.hypot(hole.x - b.x, hole.y - b.y), sp2 = Math.hypot(b.vx, b.vy); if (d2 < HR - 2 && sp2 < 520) { if (ev) ev.sunk = true; return; } else if (d2 < HR && sp2 >= 520 && ev) ev.lip = true;
    }
  }
  function ballStopped(b) { const v = Math.hypot(b.vx, b.vy); const ch = tileAt(b.x, b.y); if (v < 7 && ch !== '>' && ch !== '<' && ch !== '^' && ch !== 'v') { b.vx = b.vy = 0; return true; } return false; }

  /* ---------- game flow ---------- */
  function fxBall(n, col, spd) { const p = P(ball.x, ball.y, 6); puff(p[0], p[1], n, col, spd); }
  function shoot(ang, pw) {
    const v0 = 140 + 860 * clamp(pw, 0, 1); ball.vx = Math.cos(ang) * v0; ball.vy = Math.sin(ang) * v0; ball.sx = ball.x; ball.sy = ball.y; S.strokes++; S.phase = 'roll'; S.pt = 0; S.drag = null; S.charging = false; ball.moving = true; ball.lipT = 0;
    if (!S.started && S.mode === 'play') { S.started = true; game.report('start'); } sfx('whoosh', 0.8 + pw * 0.6); fxBall(8, ['#fff', '#cde'], 90); fx.shake(2 + pw * 3);
  }
  function giveUp() { ptext('Too many strokes!', 480, 200, '#ffb08a', 24); finishHole(true); }
  function splash() {
    const p = P(ball.x, ball.y, 4); puff(p[0], p[1], 22, ['#7fd3ff', '#fff', '#3a8ad8'], 190); S.strokes++; ptext('SPLASH! +1', p[0], p[1] - 30, '#8fdcff', 24); sfx('plop', 0.8); fx.shake(5);
    ball.x = ball.sx; ball.y = ball.sy; ball.vx = ball.vy = 0; ball.moving = false; S.phase = 'aim'; S.pt = 0; if (S.strokes >= MAXS) giveUp();
  }
  function sink() {
    S.phase = 'sink'; S.pt = 0; ball.moving = false; ball.vx = ball.vy = 0; sfx('coin', 1.2); audio.sfx(S.strokes === 1 ? 'win' : 'chime', 5); const p = P(hole.x, hole.y, 6); puff(p[0], p[1], 30, ['#ffe066', '#fff', '#ff7bd5', '#7be0ff'], 260, 200);
    for (let i = 0; i < 40; i++) confetti.push({ x: rand(100, W - 100), y: rand(-60, 0), vx: rand(-40, 40), vy: rand(60, 180), c: pick(['#ff4d6d', '#ffd23f', '#4dd2ff', '#7be07a', '#c77bff']), r: rand(0, TAU), vr: rand(-6, 6), life: 0 });
  }
  const WORDS = { '-3': 'ALBATROSS! Hamster has wings?!', '-2': 'EAGLE! Hamster is majestic.', '-1': 'BIRDIE! (Hamster did not fly)', '0': 'PAR-ty time!', '1': 'Bogey. Boo-gey.', '2': 'Double bogey. Ouch.', '3': 'Triple bogey. Hamster is tired.' };
  function finishHole(gaveUp) {
    const h = HOLES[S.hole], st = gaveUp ? MAXS : S.strokes, diff = st - h.par; S.hpts = gaveUp ? 0 : Math.max(0, h.par + 4 - st) * 150 + (st === 1 ? 1000 : 0); S.total += S.hpts; S.results.push({ st: st, par: h.par, gave: gaveUp });
    S.msg = gaveUp ? 'PICK UP! Hamster needs a nap.' : st === 1 ? 'HOLE IN ONE! Hamster rocket!' : (WORDS[String(clamp(diff, -3, 3))] || 'Par-ty time!'); S.msgSub = gaveUp ? '0 points' : '+' + S.hpts + ' points'; S.phase = 'result'; S.resultT = 0;
  }
  function nextHole() {
    if (S.hole + 1 < HOLES.length) { loadHole(S.hole + 1); audio.sfx('click'); } else endRun();
  }
  function endRun() {
    S.mode = 'done'; S.endT = 0; audio.music.stop(); audio.sfx('win'); if (S.total > S.hi) { S.hi = S.total; PG.save.set('hp-hi', S.hi); } let tot = 0, par = 0; S.results.forEach((r) => { tot += r.st; par += r.par; }); S.sumSt = tot; S.sumPar = par;
    game.report('gameover', { score: S.total, best: S.hi, strokes: tot, par: par });
  }
  function startRun() { S.mode = 'play'; S.total = 0; S.results = []; S.endT = 0; loadHole(0); audio.music.start(SONG); S.bt = 0.8; }

  function dfAt(b) { const c = Math.floor(b.x / TS), r = Math.floor(b.y / TS); const v = (r >= 0 && r < GR && c >= 0 && c < GC) ? DF[r][c] : 9999; return v; }
  function bestShot() {
    let best = null, bs = 1e9;
    for (let ai = 0; ai < 120; ai++) { const ang = ai / 120 * TAU; for (const pw of [0.25, 0.4, 0.55, 0.7, 0.85, 1]) {
      const b = { x: ball.x, y: ball.y, vx: Math.cos(ang) * (140 + 860 * pw), vy: Math.sin(ang) * (140 + 860 * pw) }; let sc2 = 1e8, done = false;
      for (let i = 0; i < 480; i++) { const ev = {}; stepBall(b, 1 / 60, T0 + i / 60, ev); if (ev.splash) { sc2 = 5000 + dfAt({ x: ball.x, y: ball.y }) * 40; done = true; break; } if (ev.sunk) { sc2 = -1000 + i; done = true; break; } if (ballStopped(b)) break; }
      if (!done) { const d = dfAt(b); sc2 = (d >= 9999 ? 6000 : d * 40) + Math.hypot(b.x - hole.x, b.y - hole.y) * 0.1; }
      if (sc2 < bs) { bs = sc2; best = { ang: ang, pw: pw }; } } }
    return best;
  }
  function botAim() { const b = bestShot(); if (!b) return; shoot(b.ang + rand(-0.06, 0.06), clamp(b.pw * rand(0.92, 1.08), 0.1, 1)); }

  function handleAimInput(dt) {
    const p = input.pointer;
    if (S.drag) { const wp = unproj(p.x, p.y), dx = ball.x - wp[0], dy = ball.y - wp[1], len = Math.hypot(dx, dy); S.aim = Math.atan2(dy, dx); S.pw = clamp((len - 14) / 170, 0, 1); if (!p.down || p.released) { if (S.pw > 0.07) shoot(S.aim, S.pw); else S.drag = null; } return; }
    if (p.pressed && p.y > 70) { S.drag = { t: S.t }; S.charging = false; return; }
    if (input.down('ArrowLeft', 'KeyA')) S.aim -= 1.8 * dt; if (input.down('ArrowRight', 'KeyD')) S.aim += 1.8 * dt;
    if (input.pressed('Space', 'Enter')) { S.charging = true; S.pw = 0.05; S.dir = 1; }
    if (S.charging) { S.pw += S.dir * 0.9 * dt; if (S.pw >= 1) { S.pw = 1; S.dir = -1; } if (S.pw <= 0.04) { S.pw = 0.04; S.dir = 1; } if (!input.down('Space', 'Enter')) shoot(S.aim, S.pw); }
  }
  function updatePlay(dt, demo) {
    T0 += dt; for (const b of bumpers) b.hit = Math.max(0, b.hit - dt * 4);
    if (S.phase === 'aim') {
      S.pt += dt;
      if (S.auto || demo) { S.bt -= dt; if (S.bt <= 0 && S.pt > 0.4) { S.bt = 0.5; botAim(); } } else { handleAimInput(dt); if (input.pressed('KeyR') && S.strokes > 0 && S.pt > 0.3) { ball.x = ball.sx; ball.y = ball.sy; S.strokes++; ptext('+1 restart', 480, 150, '#ffb08a', 18); } }
    } else if (S.phase === 'roll') {
      S.pt += dt; const ev = {}; stepBall(ball, dt, T0 - dt, ev); const sp = Math.hypot(ball.vx, ball.vy); ball.roll += sp * dt * 0.1;
      if (ev.wall) { const imp = ev.wall; if (imp > 90) { sfx('thud', 0.8 + Math.min(1, imp / 900) * 0.7); const p = P(ball.x, ball.y, 6); puff(p[0], p[1], Math.min(10, 3 + imp / 120), ['#e8c48a', '#fff'], 80 + imp * 0.2); } if (imp > 500) fx.shake(3); }
      if (ev.bump) { ev.bump.hit = 1; sfx('boing', rand(0.9, 1.4)); const p = P(ev.bump.x, ev.bump.y, 16); ptext('BOING!', p[0], p[1] - 10, '#ffe066', 16); puff(p[0], p[1], 10, ['#ff4d6d', '#fff'], 150); fx.shake(3); }
      if (ev.lip && ball.lipT <= 0) { ball.lipT = 1; ptext('LIP OUT!', P(hole.x, hole.y, 40)[0], P(hole.x, hole.y, 40)[1], '#fff', 20); sfx('blep', 1.4); }
      ball.lipT -= dt;
      if (ev.splash) { splash(); return; } if (ev.sunk) { sink(); return; }
      const ox = ball.x, oy = ball.y; if (ox < 0 || oy < 0 || ox > WWD || oy > WHT) { ball.x = ball.sx; ball.y = ball.sy; ball.vx = ball.vy = 0; }
      if (ballStopped(ball) || S.pt > 16) { ball.vx = ball.vy = 0; ball.moving = false; S.phase = 'aim'; S.pt = 0; S.bt = 0.5; if (S.strokes >= MAXS) giveUp(); }
    } else if (S.phase === 'sink') {
      S.pt += dt; const k = Math.min(1, S.pt / 0.5); ball.x += (hole.x - ball.x) * 0.2; ball.y += (hole.y - ball.y) * 0.2; ball.sink = k; if (S.pt > 1.0) { if (demo) { loadHole(0); S.bt = 0.8; } else finishHole(false); }
    } else if (S.phase === 'result') {
      S.resultT += dt; if (S.resultT > 0.7 && (input.pressed('Space', 'Enter') || input.pointer.pressed || (S.auto && S.resultT > 1.2) || S.resultT > 6)) nextHole();
    }
    for (let i = confetti.length - 1; i >= 0; i--) { const q = confetti[i]; q.life += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.r += q.vr * dt; if (q.y > H + 20) confetti.splice(i, 1); }
    if (ball.moving && S.phase === 'roll') { trail.push([ball.x, ball.y]); if (trail.length > 14) trail.shift(); } else if (trail.length) trail.shift();
  }
  function updateFX(dt) {
    for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life += dt; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.life > q.max) parts.splice(i, 1); }
    for (let i = texts.length - 1; i >= 0; i--) { texts[i].t += dt; texts[i].y -= 26 * dt; if (texts[i].t > 1.3) texts.splice(i, 1); }
  }

  /* ---------- drawing ---------- */
  let cx = null;
  function poly(pts, f, s, lw) { cx.beginPath(); pts.forEach((q, i) => i ? cx.lineTo(q[0], q[1]) : cx.moveTo(q[0], q[1])); cx.closePath(); if (f) { cx.fillStyle = f; cx.fill(); } if (s) { cx.strokeStyle = s; cx.lineWidth = lw || 1.5; cx.lineJoin = 'round'; cx.stroke(); } }
  function ell(x, y, rx, ry, f, s, lw) { cx.beginPath(); cx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU); if (f) { cx.fillStyle = f; cx.fill(); } if (s) { cx.strokeStyle = s; cx.lineWidth = lw || 2; cx.stroke(); } }
  function box(x0, y0, x1, y1, h, top, fr, sd, showFront, showSide) {
    const A = [x0, y0], B = [x1, y0], C = [x1, y1], D = [x0, y1];
    if (showFront) poly([P(D[0], D[1], 0), P(C[0], C[1], 0), P(C[0], C[1], h), P(D[0], D[1], h)], fr, 'rgba(0,0,0,0.25)', 1);
    if (showSide) { const left = (x0 + x1) / 2 < WWD / 2; if (left) poly([P(B[0], B[1], 0), P(C[0], C[1], 0), P(C[0], C[1], h), P(B[0], B[1], h)], sd, 'rgba(0,0,0,0.25)', 1); else poly([P(A[0], A[1], 0), P(D[0], D[1], 0), P(D[0], D[1], h), P(A[0], A[1], h)], sd, 'rgba(0,0,0,0.25)', 1); }
    poly([P(A[0], A[1], h), P(B[0], B[1], h), P(C[0], C[1], h), P(D[0], D[1], h)], top, 'rgba(255,255,255,0.45)', 1.5);
  }
  const cellQuad = (c, r) => [P(c * TS, r * TS, 0), P((c + 1) * TS, r * TS, 0), P((c + 1) * TS, (r + 1) * TS, 0), P(c * TS, (r + 1) * TS, 0)];
  function tree(x, y, k) { const s = sc(y) * k, p = P(x, y, 0); cx.save(); cx.translate(p[0], p[1]); cx.scale(s, s); ell(0, 0, 18, 6, 'rgba(0,40,0,0.25)'); cx.fillStyle = '#6a4424'; cx.fillRect(-4, -26, 8, 26); [[0, -44, 20, '#2f8a3a'], [-12, -34, 13, '#3a9a44'], [12, -34, 13, '#2a7a34'], [-4, -52, 10, '#58bb55']].forEach((q) => ell(q[0], q[1], q[2], q[2] * 0.88, q[3], '#1c5a24', 2)); cx.restore(); }

  function buildFloor() {
    if (typeof document === 'undefined') return; floorC = document.createElement('canvas'); floorC.width = W; floorC.height = H; const c = floorC.getContext('2d'), old = cx; cx = c;
    let g = c.createLinearGradient(0, 0, 0, 150); g.addColorStop(0, '#74c6ff'); g.addColorStop(1, '#d6f0ff'); c.fillStyle = g; c.fillRect(0, 0, W, 150);
    c.fillStyle = '#a5d6a0'; c.beginPath(); c.moveTo(0, 100); for (let x = 0; x <= W; x += 30) c.lineTo(x, 80 + Math.sin(x * 0.013) * 14 + Math.sin(x * 0.04) * 4); c.lineTo(W, 130); c.lineTo(0, 130); c.fill();
    c.fillStyle = '#8cc98a'; c.beginPath(); c.moveTo(0, 120); for (let x = 0; x <= W; x += 30) c.lineTo(x, 100 + Math.sin(x * 0.02 + 1) * 8); c.lineTo(W, 140); c.lineTo(0, 140); c.fill();
    g = c.createLinearGradient(0, 100, 0, H); g.addColorStop(0, '#6fb85a'); g.addColorStop(1, '#4f9a45'); c.fillStyle = g; c.fillRect(0, 100, W, H - 100);
    const rg = PG.seeded(40 + S.hole); for (let i = 0; i < 80; i++) { const x = rg() * W, y = 110 + rg() * 420; c.fillStyle = 'rgba(30,100,30,0.25)'; c.fillRect(x, y, 2, 5); }
    for (let i = 0; i < 28; i++) { const x = rg() * W, y = 112 + rg() * 410; c.fillStyle = pick(['#fff', '#ffd23f', '#ff8fb0']); c.beginPath(); c.arc(x, y, 2.4, 0, TAU); c.fill(); }
    [[1, 0.5], [20, 0.4], [0.5, 4], [21, 5], [2.5, 0.2], [19, 0.3]].forEach((q) => tree(q[0] * TS, q[1] * TS, 1.1));
    // shadow of the course
    c.save(); c.globalAlpha = 0.28; poly([P(2 * TS + 8, 1 * TS + 4, 0), P(20 * TS + 14, 1 * TS + 4, 0), P(20 * TS + 14, 11 * TS + 12, 0), P(2 * TS + 8, 11 * TS + 12, 0)], '#003000'); c.restore();
    for (let r = 0; r < GR; r++) for (let q = 0; q < GC; q++) {
      const ch = G[r][q]; if (isWall(ch)) continue; const quad = cellQuad(q, r); let col;
      if (ch === 's') col = (q + r) % 2 ? '#e8cf8c' : '#e2c680'; else if (ch === 'w') col = (q + r) % 2 ? '#3a8ad8' : '#3382cf'; else if (ch === 'i') col = (q + r) % 2 ? '#bfeaff' : '#b2e2fb'; else col = (q % 2) ? '#62c455' : '#5bb94f';
      poly(quad, col);
      if (ch === 's') for (let i = 0; i < 5; i++) { const x = q * TS + rg() * TS, y = r * TS + rg() * TS, p = P(x, y, 0); c.fillStyle = 'rgba(150,110,50,0.4)'; c.fillRect(p[0], p[1], 2 * sc(y), 2 * sc(y)); }
      if (ch === 'i') { const a = P(q * TS + 8, r * TS + 30, 0), b = P(q * TS + 22, r * TS + 12, 0); c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
    }
    // tee mat + cup
    poly([P(tee.x - 18, tee.y - 14, 0), P(tee.x + 18, tee.y - 14, 0), P(tee.x + 18, tee.y + 14, 0), P(tee.x - 18, tee.y + 14, 0)], '#2f7a8a', '#1a4a56', 2);
    const hp = P(hole.x, hole.y, 0), s = sc(hole.y); ell(hp[0], hp[1], (HR + 3) * s, (HR + 3) * s * 0.55, '#2a5a22'); ell(hp[0], hp[1] + 1 * s, HR * s, HR * s * 0.55, '#0c0c10'); ell(hp[0], hp[1] - 1 * s, HR * s * 0.8, HR * s * 0.4, '#000');
    cx = old;
  }
  function drawHamster(b, k) {
    const p = P(b.x, b.y, 0), s = sc(b.y), sink = b.sink || 0, R = 11 * s * (1 - sink * 0.85), sp = Math.hypot(b.vx, b.vy), fast = sp > 450;
    ell(p[0], p[1] + 1, R * 1.05, R * 0.45, 'rgba(0,30,0,' + (0.32 * (1 - sink)) + ')');
    cx.save(); cx.translate(p[0], p[1] - R * (1 - sink * 0.2)); cx.scale(R / 11, R / 11);
    ell(0, 0, 11, 11, 'rgba(210,240,255,0.30)', 'rgba(255,255,255,0.8)', 1.6);
    const run = Math.sin(b.roll * 2.2) * 2.2; cx.save(); cx.scale(1, 1 + (fast ? -0.04 : 0)); ell(0, 3, 7.6, 7, '#f0b062', '#9a5a22', 1.4); ell(0, 5, 4.4, 4.4, '#fff0cc'); ell(-5.4, -3.4, 2.6, 2.6, '#e09a52', '#9a5a22', 1.1); ell(5.4, -3.4, 2.6, 2.6, '#e09a52', '#9a5a22', 1.1); ell(-3.7, -1, 2.0, 2.0, '#fff'); ell(3.7, -1, 2.0, 2.0, '#fff');
    ell(-3.7, -1 + (fast ? 0 : 0.2), 0.9, fast ? 1.5 : 1.0, '#111'); ell(3.7, -1 + (fast ? 0 : 0.2), 0.9, fast ? 1.5 : 1.0, '#111'); ell(0, 1.6, 1.1, 0.8, '#ff7b9a'); ell(-5.2, 2.4, 1.6, 1.2, 'rgba(255,120,150,0.6)'); ell(5.2, 2.4, 1.6, 1.2, 'rgba(255,120,150,0.6)');
    if (b.moving) { ell(-4 + run, 9.4, 1.8, 1.2, '#e09a52'); ell(4 - run, 9.4, 1.8, 1.2, '#e09a52'); }
    cx.restore(); cx.strokeStyle = 'rgba(255,255,255,0.75)'; cx.lineWidth = 1.6; cx.beginPath(); cx.arc(0, 0, 8.6, 3.5, 4.6); cx.stroke(); cx.restore();
  }
  function drawFlag() { const p = P(hole.x, hole.y, 0), s = sc(hole.y); cx.save(); cx.translate(p[0], p[1]); cx.scale(s, s); cx.strokeStyle = '#eee'; cx.lineWidth = 2.6; cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(0, -58); cx.stroke(); const w = Math.sin(S.t * 5) * 3; poly([[0, -58], [26 + w, -52], [0, -44]], '#ff4d6d', OUT, 1.6); cx.restore(); }
  function drawMill(m) {
    const a0 = millAng(m, T0), h = 20, p0 = P(m.x, m.y, h), s = sc(m.y), g0 = P(m.x, m.y, 0);
    cx.save(); cx.lineCap = 'round';
    cx.strokeStyle = '#8a5a2a'; cx.lineWidth = 12 * s; cx.beginPath(); cx.moveTo(g0[0], g0[1]); cx.lineTo(p0[0], p0[1]); cx.stroke(); cx.strokeStyle = '#d9a35f'; cx.lineWidth = 7 * s; cx.stroke();
    for (let i = 0; i < 4; i++) { const a = a0 + i * Math.PI / 2, ex = m.x + Math.cos(a) * m.L, ey = m.y + Math.sin(a) * m.L, q = P(ex, ey, h), q0 = P(ex, ey, 0), g1 = P(m.x, m.y, 0);
      cx.strokeStyle = 'rgba(0,0,0,0.2)'; cx.lineWidth = 9 * s; cx.beginPath(); cx.moveTo(g1[0], g1[1]); cx.lineTo(q0[0], q0[1]); cx.stroke();
      cx.strokeStyle = OUT; cx.lineWidth = 11 * s; cx.beginPath(); cx.moveTo(p0[0], p0[1]); cx.lineTo(q[0], q[1]); cx.stroke(); cx.strokeStyle = i % 2 ? '#ffffff' : '#ff5a5a'; cx.lineWidth = 7 * s; cx.stroke(); }
    ell(p0[0], p0[1], 7 * s, 7 * s, '#ffd23f', OUT, 2); cx.restore();
  }
  function drawBumper(b) {
    const p = P(b.x, b.y, 0), s = sc(b.y), k = 1 + 0.25 * b.hit, R = b.r * s * k; cx.save(); ell(p[0] + 3, p[1] + 2, R * 1.05, R * 0.5, 'rgba(0,30,0,0.3)');
    const top = P(b.x, b.y, 16 * (1 - 0.3 * b.hit)); cx.fillStyle = '#c9234b'; cx.beginPath(); cx.moveTo(p[0] - R, p[1]); cx.lineTo(p[0] - R, top[1]); cx.lineTo(p[0] + R, top[1]); cx.lineTo(p[0] + R, p[1]); cx.ellipse(p[0], p[1], R, R * 0.5, 0, 0, Math.PI); cx.fill(); cx.strokeStyle = OUT; cx.lineWidth = 2; cx.stroke();
    ell(p[0], top[1], R, R * 0.5, b.hit > 0.3 ? '#ffe066' : '#ff4d6d', OUT, 2); ell(p[0], top[1], R * 0.6, R * 0.3, '#fff', OUT, 1.4); ell(p[0], top[1], R * 0.28, R * 0.14, '#ffd23f'); cx.restore();
  }
  function drawSlider(s0) { const p = sliderPos(s0, T0); const sd = [P(p.x - s0.hw, p.y, 0)]; box(p.x - s0.hw, p.y - s0.hh, p.x + s0.hw, p.y + s0.hh, 22, '#ff7b6a', '#c9362e', '#dc4a3e', true, true); const c = P(p.x, p.y, 22); cx.fillStyle = '#fff'; cx.fillRect(c[0] - 4 * sc(p.y), c[1] - 3 * sc(p.y), 8 * sc(p.y), 6 * sc(p.y)); }
  function drawPads() {
    for (let r = 0; r < GR; r++) for (let q = 0; q < GC; q++) { const ch = G[r][q]; if (ch !== '>' && ch !== '<' && ch !== '^' && ch !== 'v') continue; const dx = ch === '>' ? 1 : ch === '<' ? -1 : 0, dy = ch === 'v' ? 1 : ch === '^' ? -1 : 0; const c0 = q * TS + 20, r0 = r * TS + 20, ph = (S.t * 2) % 1;
      for (let i = 0; i < 2; i++) { const o = ((ph + i * 0.5) % 1 - 0.5) * 26, cxp = c0 + dx * o, cyp = r0 + dy * o; const a = P(cxp - dx * 8 + dy * 11, cyp - dy * 8 + dx * 11, 0), b = P(cxp + dx * 8, cyp + dy * 8, 0), d = P(cxp - dx * 8 - dy * 11, cyp - dy * 8 - dx * 11, 0); cx.strokeStyle = 'rgba(90,255,120,' + (0.9 - Math.abs(o) / 30) + ')'; cx.lineWidth = 4 * sc(r0); cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); cx.lineTo(d[0], d[1]); cx.stroke(); } }
  }
  function drawWorld(c) {
    cx = c; if (!floorC) buildFloor(); if (floorC) c.drawImage(floorC, 0, 0);
    for (let r = 0; r < GR; r++) for (let q = 0; q < GC; q++) if (G[r][q] === 'w') { const p = P(q * TS + 20, r * TS + 20, 0); const o = Math.sin(S.t * 2 + q * 1.3 + r) * 6 * sc(r * TS); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(p[0] - 9 + o, p[1]); c.lineTo(p[0] + 6 + o, p[1]); c.stroke(); }
    drawPads();
    // trail
    for (let i = 0; i < trail.length; i++) { const q = P(trail[i][0], trail[i][1], 5); c.fillStyle = 'rgba(255,255,255,' + (i / trail.length * 0.35) + ')'; c.beginPath(); c.arc(q[0], q[1], 5 * sc(trail[i][1]) * (i / trail.length), 0, TAU); c.fill(); }
    for (let r = 0; r < GR; r++) {
      for (let q = 0; q < GC; q++) { if (G[r][q] !== '#') continue; const x0 = q * TS, y0 = r * TS; const front = !isWall(tc(q, r + 1)) || tc(q, r + 1) === ' ' && false; const left = (x0 + 20) < WWD / 2; const sideN = left ? tc(q + 1, r) : tc(q - 1, r); box(x0, y0, x0 + TS, y0 + TS, WALLH, (q + r) % 2 ? '#e6b06a' : '#e0a862', '#a8702f', '#bd8540', !isWall(tc(q, r + 1)), !isWall(sideN)); }
      for (const bu of bumpers) if (Math.floor(bu.y / TS) === r) drawBumper(bu);
      for (const s of sliders) if (Math.floor(sliderPos(s, T0).y / TS) === r) drawSlider(s);
      for (const m of mills) if (Math.floor(m.y / TS) === r) drawMill(m);
      if (Math.floor(hole.y / TS) === r) drawFlag();
      if (Math.floor(ball.y / TS) === r) drawHamster(ball);
    }
    // aim helper
    if (S.mode === 'play' && S.phase === 'aim' && !S.auto) {
      const len = 18 + S.pw * 120, ex = ball.x + Math.cos(S.aim) * len, ey = ball.y + Math.sin(S.aim) * len; const a = P(ball.x, ball.y, 8), b = P(ex, ey, 8);
      c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 3; c.setLineDash([6, 6]); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.setLineDash([]);
      const hx = Math.cos(S.aim), hy = Math.sin(S.aim), p1 = P(ex - hx * 10 - hy * 7, ey - hy * 10 + hx * 7, 8), p2 = P(ex - hx * 10 + hy * 7, ey - hy * 10 - hx * 7, 8); poly([b, p1, p2], PG.mix('#7be07a', '#ff5d5d', S.pw), OUT, 1.5);
      if (S.drag) { const q = unproj(input.pointer.x, input.pointer.y), pa = P(ball.x, ball.y, 4), pb = P(q[0], q[1], 0); c.strokeStyle = 'rgba(255,230,120,0.8)'; c.lineWidth = 3; c.beginPath(); c.moveTo(pa[0], pa[1]); c.lineTo(pb[0], pb[1]); c.stroke(); }
    }
    for (const q of parts) { c.globalAlpha = Math.max(0, 1 - q.life / q.max); c.fillStyle = q.col; c.beginPath(); c.arc(q.x, q.y, q.r, 0, TAU); c.fill(); } c.globalAlpha = 1;
    for (const q of confetti) { c.save(); c.translate(q.x, q.y); c.rotate(q.r); c.fillStyle = q.c; c.fillRect(-4, -2, 8, 4); c.restore(); }
  }
  function panelTxt(c, s, x, y, o) { PG.ui.text(c, s, x, y, Object.assign({ stroke: '#14240f' }, o)); }
  function drawHUD(c) {
    const h = HOLES[S.hole]; PG.ui.panel(c, 8, 6, 330, 52, { color: 'rgba(20,40,20,0.82)', radius: 12 }); panelTxt(c, 'HOLE ' + (S.hole + 1) + '/' + HOLES.length, 20, 22, { size: 18, align: 'left', color: '#ffe066' }); panelTxt(c, h.name, 20, 43, { size: 14, align: 'left', color: '#d9f5d0' });
    PG.ui.panel(c, W / 2 - 150, 6, 300, 52, { color: 'rgba(20,40,20,0.82)', radius: 12 }); panelTxt(c, 'PAR ' + h.par, W / 2 - 90, 32, { size: 24, color: '#fff' }); panelTxt(c, 'STROKES ' + S.strokes, W / 2 + 50, 32, { size: 22, color: S.strokes > h.par ? '#ffb08a' : '#9bf6a0' });
    PG.ui.panel(c, W - 220, 6, 212, 52, { color: 'rgba(20,40,20,0.82)', radius: 12 }); panelTxt(c, S.total.toLocaleString(), W - 20, 24, { size: 26, align: 'right', color: '#ffe066' }); panelTxt(c, 'BEST ' + Math.max(S.hi, S.total).toLocaleString(), W - 20, 46, { size: 12, align: 'right', color: '#bfe8b0' });
    if (S.phase === 'aim' && S.pt < 5 && !S.auto) PG.ui.text(c, S.hole === 0 && S.strokes === 0 ? 'Drag BACK from the hamster, release to shoot  (or arrows + hold SPACE)' : h.tip, W / 2, 514, { size: 15, color: '#fff', stroke: '#14240f', alpha: Math.min(1, (5 - S.pt)) });
    if (S.phase === 'aim' && !S.auto) { const bw = 120; c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(W - bw - 16, H - 28, bw, 12); c.fillStyle = PG.mix('#7be07a', '#ff5d5d', S.pw); c.fillRect(W - bw - 15, H - 27, (bw - 2) * S.pw, 10); PG.ui.text(c, 'POWER', W - bw - 24, H - 22, { size: 11, align: 'right', color: '#fff', stroke: '#14240f' }); }
  }
  function drawTitle(c) {
    c.fillStyle = 'rgba(10,30,10,0.3)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'HAMSTER', W / 2 - 40, 116, { size: 104, color: '#ffb35c', stroke: '#4a2400', shadow: 'rgba(0,0,0,0.5)', rotate: -0.03 + Math.sin(S.t * 1.4) * 0.012 }); PG.ui.text(c, 'PUTT-PUTT', W / 2 + 40, 206, { size: 84, color: '#fff', stroke: '#14240f', shadow: 'rgba(0,0,0,0.5)', rotate: 0.03 + Math.sin(S.t * 1.2) * 0.012 });
    PG.ui.text(c, '9 crazy holes. One very brave hamster in a ball.', W / 2, 270, { size: 18, color: '#fff', stroke: '#14240f' });
    const b = { x: W / 2 - 150, y: 412, w: 300, h: 62, label: 'TEE OFF!', color: '#2fbf71', size: 30 }; S.btn.play = b; PG.ui.button(game, c, b); PG.ui.text(c, 'BEST ' + S.hi.toLocaleString(), W - 20, 24, { size: 16, align: 'right', color: '#ffe066', stroke: '#3b2200' });
  }
  function drawResult(c) {
    const k = Math.min(1, S.resultT / 0.25); c.fillStyle = 'rgba(10,25,10,' + 0.55 * k + ')'; c.fillRect(0, 0, W, H); const y = 150 + (1 - k) * 40;
    PG.ui.text(c, S.msg, W / 2, y, { size: 38, color: S.results[S.results.length - 1].st === 1 ? '#ffe066' : '#fff', stroke: '#14240f', alpha: k }); PG.ui.text(c, S.msgSub, W / 2, y + 62, { size: 34, color: '#ffe066', stroke: '#3b2200', alpha: k });
    PG.ui.text(c, S.results[S.results.length - 1].st + ' strokes  (par ' + HOLES[S.hole].par + ')', W / 2, y + 108, { size: 18, color: '#d9f5d0', stroke: '#14240f', alpha: k }); if (S.resultT > 0.7) PG.ui.text(c, 'click / SPACE to continue', W / 2, 400, { size: 16, color: '#fff', stroke: '#14240f', alpha: 0.6 + 0.4 * Math.sin(S.t * 5) });
  }
  function drawDone(c) {
    c.fillStyle = 'rgba(10,25,10,0.78)'; c.fillRect(0, 0, W, H); PG.ui.text(c, 'ROUND COMPLETE!', W / 2, 62, { size: 50, color: '#ffe066', stroke: '#3b2200' });
    const x0 = W / 2 - 4.5 * 78; for (let i = 0; i < HOLES.length; i++) { const r = S.results[i], x = x0 + i * 78, d = r.st - r.par, col = r.st === 1 ? '#ffe066' : d < 0 ? '#9bf6a0' : d === 0 ? '#fff' : '#ffb08a'; PG.ui.panel(c, x + 4, 100, 70, 66, { color: 'rgba(30,60,30,0.9)', radius: 10, shadow: false }); PG.ui.text(c, String(i + 1), x + 39, 116, { size: 13, color: '#bfe8b0' }); PG.ui.text(c, String(r.gave ? 'X' : r.st), x + 39, 144, { size: 30, color: col, stroke: '#14240f' }); PG.ui.text(c, 'par ' + r.par, x + 39, 160, { size: 10, color: '#bfe8b0' }); }
    PG.ui.text(c, S.total.toLocaleString(), W / 2, 252, { size: 76, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, '"' + rankOf(S.total) + '"', W / 2, 314, { size: 28, color: '#9bf6a0', stroke: '#10331a' });
    const dd = S.sumSt - S.sumPar; PG.ui.text(c, S.sumSt + ' strokes   (' + (dd > 0 ? '+' : '') + dd + ' vs par)     BEST ' + S.hi.toLocaleString(), W / 2, 352, { size: 16, color: '#ffe066' }); const b = { x: W / 2 - 110, y: 392, w: 220, h: 54, label: 'PLAY AGAIN', color: '#2fbf71', size: 26 }; S.btn.again = b; PG.ui.button(game, c, b);
  }
  const scene = {
    enter() { loadHole(0); S.bt = 1; },
    update(dt) {
      S.t += dt; dt = Math.min(dt, 1 / 30); updateFX(dt);
      if (S.mode === 'title') { updatePlay(dt, true); if (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.play || {}) || (S.auto && S.t > 0.3)) { audio.unlock(); audio.sfx('click'); startRun(); } return; }
      if (S.mode === 'done') { S.endT += dt; if (S.endT > 0.8 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.again || {}) || S.auto)) { audio.sfx('click'); startRun(); } return; }
      updatePlay(dt, false);
    },
    draw(c) { drawWorld(c); },
    drawUI(c) {
      if (S.mode === 'title') { S.btn = {}; drawTitle(c); return; } if (S.mode === 'done') { drawDone(c); return; }
      drawHUD(c); for (const t of texts) PG.ui.text(c, t.s, t.x, t.y, { size: t.size, color: t.c, stroke: '#14240f', alpha: Math.max(0, 1 - t.t / 1.3) });
      if (S.phase === 'result') drawResult(c);
    }
  };
  window.__hp = { S: S, ball: () => ball, hole: () => hole, setAuto: (v) => { S.auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
