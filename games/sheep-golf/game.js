/* SHEEP GOLF  -  PreGames
 * Mini-golf where the ball is a very reluctant sheep. 9 holes: windmills, bumpers, teleporters, sliders, ice and water.
 * Mouse / touch: press anywhere, drag BACK from the sheep, release to launch (power = drag length).
 * Keyboard: A/D (or arrows) rotate aim, W/S power, hold SPACE to charge and release to shoot. Hold Shift to aim finer.
 * R restarts the shot position after water.  P pause, M mute, F fullscreen.
 */
(function () {
  'use strict';

  const W = 960, H = 540, TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'sheep-golf', title: 'Sheep Golf', width: W, height: H, bg: '#2f6b3a' });
  const audio = game.audio, input = game.input, fx = game.fx;

  const CS = 20, COLS = 48, ROWS = 25, OY = 40, BR = 9;
  const cx2x = (c) => c * CS + CS / 2, cy2y = (r) => OY + r * CS + CS / 2;

  const SCORE_NAMES = { '-3': ['ALBATROSS', 'Is that even legal?!'], '-2': ['EAGLE SHEEP', 'Majestic. Fluffy. Deadly.'], '-1': ['BAA-DIE!', 'Wool you look at that.'], '0': ['PAR-BAA', 'Perfectly average. Like mutton.'], '1': ['BOGBAA', 'It was the wind. Definitely.'], '2': ['DOUBLE BOG-BAA', 'The sheep demands a mulligan.'], '3': ['TRIPLE BOGBAA', 'We do not speak of this.'] };
  const BLEATS = ['Baa!', 'Baaaa!', 'Wheee!', 'Not again!', 'I regret this.', 'Ewe monster!', 'Why me?', 'My wool!', 'Mmmbaa!'];
  const RANKS = [[0, 'Lamb Chop'], [800, 'Wool Gatherer'], [1500, 'Fairway Flock'], [2200, 'Baa-rtender'], [2800, 'Golden Fleece'], [3300, 'Shepherd Supreme'], [4000, 'Legend of the Flock']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };

  const SONG = (function () {
    const ch = [[48, 55, 59, 64], [45, 52, 57, 60], [41, 48, 52, 57], [43, 50, 55, 59]];
    const bass = [], arp = [], lead = [], r = PG.seeded(14), sc = [72, 74, 76, 79, 81, 84];
    ch.forEach((c) => { for (let i = 0; i < 8; i++) { bass.push(i % 4 === 0 ? c[0] - 12 : i % 4 === 2 ? c[1] - 12 : 0); arp.push(i % 2 ? c[(i >> 1) % 4] + 12 : 0); lead.push(r() < 0.4 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 104, bass: bass, arp: arp, lead: lead, leadType: 'triangle', drums: 'k...h...s...h.h.' };
  })();

  /* ---------------------------------------------------------------- */
  /* Hole definitions (built programmatically on a cell grid)         */
  /* ---------------------------------------------------------------- */
  function mk() { return Array.from({ length: ROWS }, () => Array(COLS).fill('#')); }
  function R(g, x, y, w, h, ch) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (j >= 0 && j < ROWS && i >= 0 && i < COLS) g[j][i] = ch; }
  function Ci(g, cx, cy, rad, ch) { for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) if (g[j][i] !== '#' && Math.hypot(i - cx, j - cy) <= rad) g[j][i] = ch; }

  const HOLES = [];
  (function () {
    let g;
    g = mk(); R(g, 4, 9, 40, 7, '.');
    HOLES.push({ name: 'Baa-sic Training', par: 2, blurb: 'Point. Fling. Pretend you meant it.', g: g, tee: [7, 12], hole: [41, 12] });

    g = mk(); R(g, 4, 3, 34, 8, '.'); R(g, 30, 3, 8, 20, '.');
    HOLES.push({ name: 'The Dogleg of Doom', par: 3, blurb: 'Bank it off the bumper, or off your dignity.', g: g, tee: [7, 6], hole: [33, 20], bumpers: [[35, 7]] });

    g = mk(); R(g, 4, 4, 40, 17, '.'); Ci(g, 24, 12, 5, 's'); Ci(g, 40, 8, 2.2, 's'); R(g, 16, 4, 2, 6, '#'); R(g, 16, 15, 2, 6, '#'); R(g, 32, 4, 2, 5, '#'); R(g, 32, 16, 2, 5, '#');
    HOLES.push({ name: 'Sandy Wooly Bunker', par: 3, blurb: 'Sand in your wool. Forever.', g: g, tee: [7, 12], hole: [40, 12] });

    g = mk(); R(g, 4, 5, 40, 15, '.'); R(g, 19, 5, 8, 15, 'w'); R(g, 19, 11, 8, 3, 'B');
    HOLES.push({ name: 'Water, Water, Everywhere', par: 3, blurb: 'Sheep float. Mostly. Do not test it.', g: g, tee: [7, 12], hole: [41, 12] });

    g = mk(); R(g, 4, 7, 40, 11, '.');
    HOLES.push({ name: 'The Windmill of Regret', par: 3, blurb: 'Timing is everything. Also luck. Mostly luck.', g: g, tee: [7, 12], hole: [41, 12], windmills: [{ cx: 24, cy: 12, len: 98, w: 7, speed: 1.35 }] });

    g = mk(); R(g, 4, 4, 40, 17, '.'); R(g, 39, 7, 2, 1, '#'); R(g, 39, 17, 2, 1, '#');
    HOLES.push({ name: 'Bumper Cars', par: 3, blurb: 'Pinball, but you are the ball. And a sheep.', g: g, tee: [7, 12], hole: [42, 12], bumpers: [[14, 8], [14, 16], [20, 12], [26, 7], [26, 17], [32, 12], [37, 9], [37, 15], [23, 4], [23, 20]] });

    g = mk(); R(g, 4, 4, 16, 17, '.'); R(g, 28, 4, 16, 17, '.'); R(g, 34, 4, 2, 12, '#');
    HOLES.push({ name: 'Teleport Tango', par: 3, blurb: 'One portal is wrong. They look the same. Good luck.', g: g, tee: [7, 12], hole: [40, 7], tele: [{ id: 'a', cx: 17, cy: 7 }, { id: 'a', cx: 30, cy: 7 }, { id: 'b', cx: 17, cy: 17 }, { id: 'b', cx: 30, cy: 18 }] });

    g = mk(); R(g, 4, 6, 40, 13, '.');
    HOLES.push({ name: 'Sliding Doors of Fate', par: 3, blurb: 'Automatic doors. Manual panic.', g: g, tee: [6, 12], hole: [42, 12], sliders: [{ cx: 17, cy: 12, w: 40, h: 110, ax: 0, ay: 60, sp: 1.2, ph: 0 }, { cx: 27, cy: 12, w: 40, h: 110, ax: 0, ay: 60, sp: 1.2, ph: Math.PI }, { cx: 36, cy: 12, w: 40, h: 110, ax: 0, ay: 60, sp: 2.0, ph: 1 }] });

    g = mk(); R(g, 3, 18, 21, 5, '.'); R(g, 9, 18, 6, 5, 'w'); R(g, 9, 20, 6, 2, 'B'); R(g, 18, 6, 6, 17, '.'); R(g, 18, 10, 6, 7, 'i'); R(g, 18, 6, 28, 6, '.'); R(g, 19, 8, 2, 2, '>'); Ci(g, 43, 9, 3, 's'); R(g, 3, 18, 1, 5, '.');
    HOLES.push({ name: 'The Final Flock', par: 4, blurb: 'Water. Ice. Windmill. Sand. Your sheep has questions.', g: g, tee: [5, 20], hole: [43, 9], windmills: [{ cx: 33, cy: 9, len: 52, w: 7, speed: 1.6 }], bumpers: [[40, 7]] });
  })();
  const NH = HOLES.length;

  /* ---------------------------------------------------------------- */
  /* State                                                             */
  /* ---------------------------------------------------------------- */
  const S = { mode: 'title', t: 0, hole: 0, strokes: [], total: 0, best: PG.save.get('sheep-best', 0), modeT: 0, banner: null, score: 0, shotsThis: 0, aimAng: 0, aimPow: 0.5, drag: null, charge: 0, chargeDir: 1, charging: false, shake: 0, newBest: false, hio: 0, msg: null, camT: 0 };
  let B, Hl, art, objs, parts = [], texts = [], spect = [];
  let auto = /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : '');

  function cellAt(cx, cy) { if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return '#'; return Hl.g[cy][cx]; }
  function cellP(x, y) { return cellAt(Math.floor(x / CS), Math.floor((y - OY) / CS)); }
  const isWall = (ch) => ch === '#';

  function loadHole(n) {
    S.hole = n; Hl = HOLES[n];
    objs = { bump: (Hl.bumpers || []).map((b) => ({ x: cx2x(b[0]), y: cy2y(b[1]), r: 14, pulse: 0 })), tele: (Hl.tele || []).map((t) => ({ id: t.id, x: cx2x(t.cx), y: cy2y(t.cy), ph: rand(0, 6) })), wind: (Hl.windmills || []).map((w) => ({ x: cx2x(w.cx), y: cy2y(w.cy), len: w.len, w: w.w, sp: w.speed, a: rand(0, TAU), v: 0 })), slide: (Hl.sliders || []).map((s) => ({ x0: cx2x(s.cx), y0: cy2y(s.cy), w: s.w, h: s.h, ax: s.ax, ay: s.ay, sp: s.sp, ph: s.ph, x: 0, y: 0, vx: 0, vy: 0 })) };
    for (const s of objs.slide) updateSlider(s, 0, true);
    const tx = cx2x(Hl.tee[0]), ty = cy2y(Hl.tee[1]);
    B = { x: tx, y: ty, vx: 0, vy: 0, r: BR, rot: 0, sq: 0, face: 0, st: 'aim', lastX: tx, lastY: ty, tpCd: 0, sinkT: 0, hx: 0, hy: 0, wt: 0, rest: 0 };
    S.shotsThis = 0; S.drag = null; S.aimAng = Math.atan2(cy2y(Hl.hole[1]) - ty, cx2x(Hl.hole[0]) - tx); S.aimPow = 0.5; S.charging = false; S.charge = 0;
    parts = []; texts = [];
    buildArt();
    spect = [];
    const r = PG.seeded(n * 11 + 2);
    for (let k = 0, tries = 0; k < 5 && tries < 200; tries++) {
      const cx = Math.floor(r() * COLS), cy = Math.floor(r() * ROWS);
      let ok = Hl.g[cy][cx] === '#';
      for (let dx = -2; dx <= 2 && ok; dx++) for (let dy = -2; dy <= 2; dy++) if (cellAt(cx + dx, cy + dy) !== '#') { ok = false; break; }
      if (ok) { spect.push({ x: cx2x(cx), y: cy2y(cy), ph: r() * 6, hop: 0 }); k++; }
    }
  }

  function updateSlider(s, dt, init) {
    if (!init) s.ph += dt * s.sp;
    const ox = Math.sin(s.ph) * s.ax, oy = Math.sin(s.ph) * s.ay;
    const nx = s.x0 + ox, ny = s.y0 + oy;
    s.vx = dt > 0 ? (nx - s.x) / dt : 0; s.vy = dt > 0 ? (ny - s.y) / dt : 0;
    s.x = nx; s.y = ny;
  }

  /* ---------------------------------------------------------------- */
  /* Course art (prerendered)                                          */
  /* ---------------------------------------------------------------- */
  function buildArt() {
    const g = Hl.g;
    art = PG.offscreen(W, H, (c) => {
      const r = PG.seeded(S.hole * 5 + 9);
      // rough
      c.fillStyle = '#2d6a3a'; c.fillRect(0, 0, W, H);
      for (let k = 0; k < 500; k++) { c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,40,0,0.12)'; c.fillRect(r() * W, r() * H, 2 + r() * 4, 2 + r() * 4); }
      c.strokeStyle = 'rgba(20,70,30,0.7)'; c.lineWidth = 2; for (let k = 0; k < 160; k++) { const x = r() * W, y = r() * H; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 2, y - 7); c.moveTo(x, y); c.lineTo(x + 3, y - 6); c.stroke(); }
      const fl = ['#ffd6e0', '#fff3a8', '#ffffff', '#cdb4ff'];
      for (let k = 0; k < 40; k++) { c.fillStyle = fl[Math.floor(r() * fl.length)]; c.beginPath(); c.arc(r() * W, r() * H, 2.4, 0, TAU); c.fill(); }
      const near = (i, j) => { for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (cellAt(i + dx, j + dy) !== '#') return true; return false; };
      // floor
      for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
        const ch = g[j][i], x = i * CS, y = OY + j * CS;
        if (ch === '#') continue;
        if (ch === 'w') { c.fillStyle = '#2a8fd6'; c.fillRect(x, y, CS, CS); continue; }
        const stripe = (i >> 1) % 2;
        c.fillStyle = stripe ? '#79d36a' : '#6cc95e'; c.fillRect(x, y, CS, CS);
        if (ch === 's') { c.fillStyle = '#e8d49a'; c.fillRect(x, y, CS, CS); for (let k = 0; k < 5; k++) { c.fillStyle = r() < 0.5 ? '#d2bb7c' : '#f4e6b4'; c.fillRect(x + r() * 17, y + r() * 17, 2, 2); } }
        else if (ch === 'i') { c.fillStyle = '#bfeaff'; c.fillRect(x, y, CS, CS); c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(x + 3, y + 3, 6, 2); }
        else if (ch === 'B') { c.fillStyle = '#b5834f'; c.fillRect(x, y, CS, CS); c.strokeStyle = '#7d5530'; c.lineWidth = 1.5; c.strokeRect(x + 0.5, y + 0.5, CS - 1, CS - 1); c.beginPath(); c.moveTo(x, y + 10); c.lineTo(x + CS, y + 10); c.stroke(); }
        else if (ch === 'm') { c.fillStyle = '#6b4a2b'; c.fillRect(x, y, CS, CS); }
      }
      // sand/ice soften edge
      // walls
      for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
        if (g[j][i] !== '#' || !near(i, j)) continue;
        const x = i * CS, y = OY + j * CS;
        c.fillStyle = '#8a5a35'; c.fillRect(x, y, CS, CS);
        c.fillStyle = '#a97545'; c.fillRect(x, y, CS, 7);
        c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(x, y + CS - 5, CS, 5);
        c.strokeStyle = 'rgba(60,30,10,0.35)'; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, CS - 1, CS - 1);
      }
      // shadows on floor from walls (cast down/right)
      c.fillStyle = 'rgba(0,30,0,0.22)';
      for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
        if (g[j][i] === '#' || g[j][i] === 'w') continue;
        const x = i * CS, y = OY + j * CS;
        if (cellAt(i, j - 1) === '#') c.fillRect(x, y, CS, 6);
        if (cellAt(i - 1, j) === '#') c.fillRect(x, y, 5, CS);
      }
      // water edge foam
      for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) if (g[j][i] === 'w') {
        const x = i * CS, y = OY + j * CS;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = cellAt(i + dx, j + dy); if (n !== 'w' && n !== '#' && n !== 'B') { c.fillStyle = 'rgba(255,255,255,0.35)'; if (dx) c.fillRect(dx > 0 ? x + CS - 3 : x, y, 3, CS); else c.fillRect(x, dy > 0 ? y + CS - 3 : y, CS, 3); } }
      }
      // tee mat
      const tx = cx2x(Hl.tee[0]), ty = cy2y(Hl.tee[1]);
      c.fillStyle = '#2f9e44'; PG.ui.roundRect(c, tx - 20, ty - 14, 40, 28, 7); c.fill(); c.strokeStyle = '#a7e9b0'; c.lineWidth = 2; c.stroke();
      PG.ui.text(c, 'TEE', tx, ty + 24, { size: 11, color: '#d8f5dc', weight: 700 });
      // cup
      const hx = cx2x(Hl.hole[0]), hy = cy2y(Hl.hole[1]);
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.arc(hx + 1, hy + 2, 14, 0, TAU); c.fill();
      c.fillStyle = '#1a1420'; c.beginPath(); c.arc(hx, hy, 12, 0, TAU); c.fill();
      c.fillStyle = '#3a2f44'; c.beginPath(); c.arc(hx, hy + 1.5, 9.5, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 2; c.beginPath(); c.arc(hx, hy, 12.5, 0, TAU); c.stroke();
    }, 1);
  }

  /* ---------------------------------------------------------------- */
  /* Physics                                                           */
  /* ---------------------------------------------------------------- */
  function hit(speed, pitch) { if (speed > 70) { audio.sfx('thud', pitch || clamp(1.5 - speed / 800, 0.7, 1.4)); } }

  function collideWalls(b, ev) {
    const cx0 = Math.floor((b.x - b.r) / CS), cx1 = Math.floor((b.x + b.r) / CS), cy0 = Math.floor((b.y - OY - b.r) / CS), cy1 = Math.floor((b.y - OY + b.r) / CS);
    for (let j = cy0; j <= cy1; j++) for (let i = cx0; i <= cx1; i++) {
      if (!isWall(cellAt(i, j))) continue;
      const x0 = i * CS, y0 = OY + j * CS;
      const px = clamp(b.x, x0, x0 + CS), py = clamp(b.y, y0, y0 + CS);
      let dx = b.x - px, dy = b.y - py, d = Math.hypot(dx, dy);
      if (d >= b.r) continue;
      if (d < 0.0001) { const l = b.x - x0, r = x0 + CS - b.x, t = b.y - y0, bt = y0 + CS - b.y, m = Math.min(l, r, t, bt); dx = m === l ? -1 : m === r ? 1 : 0; dy = m === t ? -1 : m === bt ? 1 : 0; d = 0; } else { dx /= d; dy /= d; }
      b.x += dx * (b.r - d); b.y += dy * (b.r - d);
      const vn = b.vx * dx + b.vy * dy;
      if (vn < 0) {
        b.vx -= (1 + 0.82) * vn * dx; b.vy -= (1 + 0.82) * vn * dy;
        const tx = -dy, ty = dx, vt = b.vx * tx + b.vy * ty; b.vx -= tx * vt * 0.04; b.vy -= ty * vt * 0.04;
        if (ev) ev({ t: 'wall', v: -vn, x: b.x - dx * b.r, y: b.y - dy * b.r, nx: dx, ny: dy });
      }
    }
  }
  function collideDisc(b, ox, oy, orad, kick, ev, tag, ovx, ovy) {
    const dx0 = b.x - ox, dy0 = b.y - oy, d = Math.hypot(dx0, dy0), rr = b.r + orad;
    if (d >= rr || d < 0.0001) return false;
    const nx = dx0 / d, ny = dy0 / d;
    b.x = ox + nx * rr; b.y = oy + ny * rr;
    const rvx = b.vx - (ovx || 0), rvy = b.vy - (ovy || 0), vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      let nvx = rvx - (1 + (kick ? 1.0 : 0.85)) * vn * nx, nvy = rvy - (1 + (kick ? 1.0 : 0.85)) * vn * ny;
      if (kick) { const sp = Math.hypot(nvx, nvy), ns = Math.min(900, Math.max(330, sp + 170)); nvx = nvx / sp * ns; nvy = nvy / sp * ns; }
      b.vx = nvx + (ovx || 0); b.vy = nvy + (ovy || 0);
      if (ev) ev({ t: tag, v: -vn, x: ox + nx * orad, y: oy + ny * orad, nx: nx, ny: ny });
    }
    return true;
  }
  function collideSeg(b, x1, y1, x2, y2, hw, cx, cy, om, ev, tag) {
    const sx = x2 - x1, sy = y2 - y1, l2 = sx * sx + sy * sy;
    let t = clamp(((b.x - x1) * sx + (b.y - y1) * sy) / l2, 0, 1);
    const px = x1 + sx * t, py = y1 + sy * t, dx0 = b.x - px, dy0 = b.y - py, d = Math.hypot(dx0, dy0), rr = b.r + hw;
    if (d >= rr || d < 0.0001) return;
    const nx = dx0 / d, ny = dy0 / d;
    b.x = px + nx * rr; b.y = py + ny * rr;
    const svx = -om * (py - cy), svy = om * (px - cx);
    const rvx = b.vx - svx, rvy = b.vy - svy, vn = rvx * nx + rvy * ny;
    if (vn < 0) { b.vx = rvx - 1.85 * vn * nx + svx; b.vy = rvy - 1.85 * vn * ny + svy; if (ev) ev({ t: tag, v: -vn, x: px + nx * hw, y: py + ny * hw, nx: nx, ny: ny }); }
  }
  function collideRect(b, rx, ry, rw, rh, vx, vy, ev) {
    const px = clamp(b.x, rx, rx + rw), py = clamp(b.y, ry, ry + rh), dx0 = b.x - px, dy0 = b.y - py, d = Math.hypot(dx0, dy0);
    if (d >= b.r) return;
    let nx, ny;
    if (d < 0.0001) { const l = b.x - rx, r = rx + rw - b.x, t = b.y - ry, bt = ry + rh - b.y, m = Math.min(l, r, t, bt); nx = m === l ? -1 : m === r ? 1 : 0; ny = m === t ? -1 : m === bt ? 1 : 0; b.x += nx * (m + b.r); b.y += ny * (m + b.r); }
    else { nx = dx0 / d; ny = dy0 / d; b.x = px + nx * b.r; b.y = py + ny * b.r; }
    const rvx = b.vx - vx, rvy = b.vy - vy, vn = rvx * nx + rvy * ny;
    if (vn < 0) { b.vx = rvx - 1.8 * vn * nx + vx; b.vy = rvy - 1.8 * vn * ny + vy; if (ev) ev({ t: 'slider', v: -vn, x: px, y: py, nx: nx, ny: ny }); }
  }

  /* one physics substep. dyn=false -> only static things (aim preview). returns status */
  function phys(b, dt, dyn, ev) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    collideWalls(b, ev);
    for (const bp of objs.bump) if (collideDisc(b, bp.x, bp.y, bp.r, true, ev, 'bump')) bp.hitFlag = true;
    if (dyn) {
      for (const w of objs.wind) {
        for (let k = 0; k < 4; k++) { const a = w.a + k * TAU / 4; collideSeg(b, w.x, w.y, w.x + Math.cos(a) * w.len, w.y + Math.sin(a) * w.len, w.w / 2, w.x, w.y, w.sp, ev, 'blade'); }
        collideDisc(b, w.x, w.y, 13, false, ev, 'hub');
      }
      for (const s of objs.slide) collideRect(b, s.x - s.w / 2, s.y - s.h / 2, s.w, s.h, s.vx, s.vy, ev);
    }
    // surface
    const ch = cellP(b.x, b.y);
    let k = 0.55, c0 = 24;
    if (ch === 's') { k = 3.4; c0 = 60; } else if (ch === 'i') { k = 0.06; c0 = 2; } else if (ch === 'm') { k = 4; c0 = 80; }
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 0) {
      const ns = Math.max(0, sp * Math.exp(-k * dt) - c0 * dt);
      b.vx *= ns / sp; b.vy *= ns / sp;
    }
    if (ch === '>') { b.vx += 2600 * dt; if (Math.hypot(b.vx, b.vy) > 800) { const q = 800 / Math.hypot(b.vx, b.vy); b.vx *= q; b.vy *= q; } }
    return ch;
  }

  /* ---------------------------------------------------------------- */
  /* Game logic                                                        */
  /* ---------------------------------------------------------------- */
  function burst(x, y, o) {
    const n = o.count || 8, cols = Array.isArray(o.color) ? o.color : [o.color || '#fff'];
    for (let i = 0; i < n; i++) {
      const a = o.angle !== undefined ? o.angle + rand(-1, 1) * (o.spread === undefined ? 0.6 : o.spread) : rand(0, TAU), sp = rand((o.speed || 120) * 0.25, o.speed || 120);
      if (parts.length > 500) parts.shift();
      parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, max: rand(0.6, 1.2) * (o.life || 0.5), s0: o.size || 4, color: pick(cols), drag: o.drag === undefined ? 3 : o.drag, grav: o.grav || 0, a0: o.alpha === undefined ? 1 : o.alpha });
    }
  }
  function ftext(x, y, str, o) { o = o || {}; texts.push({ x: x, y: y, str: str, t: 0, max: o.life || 1.1, vy: o.vy === undefined ? -40 : o.vy, color: o.color || '#fff', size: o.size || 20 }); if (texts.length > 30) texts.shift(); }
  function bleat(pitch) { audio.sfx('blep', pitch || rand(2.6, 3.4)); }

  function shoot(ang, pow) {
    if (B.st !== 'aim') return;
    const sp = 120 + pow * 860;
    B.vx = Math.cos(ang) * sp; B.vy = Math.sin(ang) * sp; B.st = 'roll'; B.lastX = B.x; B.lastY = B.y; B.face = ang;
    S.shotsThis++; B.sq = 0.5; B.rest = 0;
    audio.sfx('pop', 0.9 + pow * 0.4); if (pow > 0.7) audio.sfx('whoosh', 1.2);
    burst(B.x, B.y, { count: 8, color: ['#6cc95e', '#b8f2a0', '#fff'], speed: 120, life: 0.4, size: 3 });
    if (Math.random() < 0.55) { ftext(B.x, B.y - 26, pick(BLEATS), { size: 18, color: '#fff7d6' }); bleat(); }
    S.charging = false; S.drag = null;
  }

  function evHandler(e) {
    if (e.t === 'wall' || e.t === 'hub') {
      hit(e.v); B.sq = clamp(e.v / 900, 0.1, 0.5); B.sqa = Math.atan2(e.ny, e.nx);
      if (e.v > 90) { burst(e.x, e.y, { count: 4 + Math.round(e.v / 100), color: ['#fff', '#f2f2f2', '#ffe9d6'], speed: 100 + e.v * 0.2, life: 0.35, size: 3, angle: Math.atan2(e.ny, e.nx), spread: 1 }); if (e.v > 260) fx.shake(clamp(e.v / 200, 1, 5)); }
    } else if (e.t === 'bump') {
      audio.sfx('boing', rand(1.3, 1.8)); fx.shake(3); B.sq = 0.5; B.sqa = Math.atan2(e.ny, e.nx);
      burst(e.x, e.y, { count: 10, color: ['#ffd23f', '#ff6b9d', '#fff'], speed: 220, life: 0.4, size: 4 }); ftext(e.x, e.y - 14, pick(['BOING!', 'BONK!', 'BOOP!']), { size: 18, color: '#ffd23f', life: 0.7 });
    } else if (e.t === 'blade') { audio.sfx('hit', 0.8); fx.shake(4); B.sq = 0.45; B.sqa = Math.atan2(e.ny, e.nx); burst(e.x, e.y, { count: 8, color: ['#fff', '#ffe9d6'], speed: 200, life: 0.4, size: 3 }); if (Math.random() < 0.5) { ftext(B.x, B.y - 22, 'WHACK!', { size: 20, color: '#ff9f43', life: 0.8 }); bleat(3.4); } }
    else if (e.t === 'slider') { audio.sfx('hit', 0.7); fx.shake(3); B.sq = 0.4; B.sqa = Math.atan2(e.ny, e.nx); burst(e.x, e.y, { count: 6, color: ['#fff', '#ffd6a5'], speed: 160, life: 0.35, size: 3 }); }
  }

  function updateBall(dt) {
    const sub = 1 / 180;
    let n = Math.ceil(dt / sub);
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      if (B.st === 'roll') {
        const ch = phys(B, h, true, evHandler);
        if (stepRules(ch, h)) break;
      } else if (B.st === 'sink') break;
    }
    if (B.tpCd > 0) B.tpCd -= dt;
    if (B.st === 'roll') {
      const sp = Math.hypot(B.vx, B.vy);
      B.rot += sp * dt / BR;
      if (sp > 30) B.face = PG.damp(B.face, Math.atan2(B.vy, B.vx), 0, dt) ; // keep last aim
      if (sp < 7 && cellP(B.x, B.y) !== '>') { B.rest += dt; if (B.rest > 0.15) { B.vx = B.vy = 0; B.st = 'aim'; settle(); } } else B.rest = 0;
      if (sp > 50 && Math.random() < dt * 14) { const ch = cellP(B.x, B.y); burst(B.x, B.y + 6, { count: 1, color: ch === 's' ? ['#e8d49a', '#fff0c0'] : ch === 'i' ? ['#fff', '#bfeaff'] : ['#8fe07e', '#b8f2a0'], speed: 40, life: 0.35, size: 3, grav: 0 }); }
    }
    B.sq = Math.max(0, B.sq - dt * 3.4);
  }
  function settle() {
    // new aim toward the hole
    const dx = cx2x(Hl.hole[0]) - B.x, dy = cy2y(Hl.hole[1]) - B.y;
    S.aimAng = Math.atan2(dy, dx); S.aimPow = clamp(Math.hypot(dx, dy) / 700, 0.2, 0.9);
    B.lastX = B.x; B.lastY = B.y;
    if (S.shotsThis >= Hl.par + 5) endHole(true);
  }

  function stepRules(ch, h) {
    // water
    if (ch === 'w' && B.st === 'roll') {
      B.st = 'splash'; B.wt = 0; B.vx = B.vy = 0;
      audio.sfx('splat', 0.8); audio.sfx('plop', 0.7); fx.shake(4);
      burst(B.x, B.y, { count: 22, color: ['#9bdcff', '#fff', '#4cc9f0'], speed: 240, life: 0.7, size: 5, grav: 400 });
      ftext(B.x, B.y - 20, 'SPLASH! +1', { size: 26, color: '#9bdcff' }); S.msg = null;
      S.shotsThis++; bleat(3.8);
      return true;
    }
    // teleporters
    if (B.tpCd <= 0) for (const t of objs.tele) {
      if (Math.hypot(B.x - t.x, B.y - t.y) < 14) {
        const other = objs.tele.find((q) => q !== t && q.id === t.id);
        if (other) { burst(t.x, t.y, { count: 16, color: ['#c77dff', '#ffd23f', '#fff'], speed: 200, life: 0.5, size: 4 }); B.x = other.x; B.y = other.y; B.tpCd = 0.7; burst(other.x, other.y, { count: 16, color: ['#c77dff', '#ffd23f', '#fff'], speed: 200, life: 0.5, size: 4 }); audio.sfx('whoosh', 1.3); audio.sfx('chime', 8); ftext(other.x, other.y - 18, 'WHOOSH!', { size: 18, color: '#e0aaff', life: 0.8 }); return false; }
      }
    }
    // hole
    const hx = cx2x(Hl.hole[0]), hy = cy2y(Hl.hole[1]), d = Math.hypot(B.x - hx, B.y - hy), sp = Math.hypot(B.vx, B.vy);
    if (d < 26 && sp < 300) { const k = (1 - d / 26) * 900 * h; if (d > 1) { B.vx += (hx - B.x) / d * k; B.vy += (hy - B.y) / d * k; } }
    if (d < 10.5 && sp < 400) { B.st = 'sink'; B.sinkT = 0; B.hx = hx; B.hy = hy; sink(); return true; }
    return false;
  }

  function sink() {
    audio.sfx('plop', 0.8); audio.sfx('coin', 1.0);
    endHole(false);
  }
  function endHole(pickup) {
    const strokes = pickup ? Hl.par + 5 : S.shotsThis;
    S.strokes[S.hole] = strokes;
    const diff = strokes - Hl.par;
    const hio = !pickup && strokes === 1;
    const key = hio ? '-3' : String(clamp(diff, -3, 3));
    let nm = SCORE_NAMES[key];
    if (hio) nm = ['HOLE IN ONE!!', 'EWE-NBELIEVABLE!'];
    if (pickup) nm = ['PICKED UP', 'The shepherd carries the sheep away.'];
    if (diff >= 4 && !pickup) nm = ['BAA-D DAY', 'Wool you ever recover?'];
    S.banner = { text: nm[0], sub: nm[1], t: 0, diff: diff, strokes: strokes, hio: hio };
    S.mode = 'holed'; S.modeT = 0;
    S.score += pickup ? 0 : Math.max(0, Hl.par + 3 - strokes) * 100 + (hio ? 500 : 0);
    if (!pickup) {
      const good = diff < 0;
      audio.sfx(good ? 'win' : 'chime', good ? 1 : 2);
      if (good) { burst(B.hx || B.x, B.hy || B.y, { count: hio ? 90 : 40, color: ['#ffd23f', '#ff6b9d', '#4cc9f0', '#9bf6a0', '#fff'], speed: 420, life: 1.1, size: 5, grav: 260, drag: 1.2 }); fx.flash('#fff3a8', 0.35); }
      for (const s of spect) s.hop = good ? 1 : 0.3;
      bleat(good ? 4 : 2.4);
    } else audio.sfx('lose');
    if (hio) { audio.sfx('powerup'); fx.shake(8); }
  }

  /* ---------------------------------------------------------------- */
  /* Aim preview                                                       */
  /* ---------------------------------------------------------------- */
  function preview(ang, pow) {
    const sp = 120 + pow * 860, p = { x: B.x, y: B.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: BR };
    const pts = [];
    const h = 1 / 120, maxT = 0.45 + pow * 0.9;
    for (let i = 0, t = 0; t < maxT; i++, t += h) {
      const ch = phys(p, h, false, null);
      if (ch === 'w') break;
      if (i % 4 === 0) pts.push({ x: p.x, y: p.y });
      if (Math.hypot(p.vx, p.vy) < 12) break;
    }
    return pts;
  }

  /* ---------------------------------------------------------------- */
  /* Input                                                             */
  /* ---------------------------------------------------------------- */
  function handleAim(dt) {
    if (B.st !== 'aim' || S.mode !== 'play') return;
    const ptr = input.pointer;
    const fine = input.down('ShiftLeft', 'ShiftRight') ? 0.3 : 1;
    const ax = input.axisX();
    if (ax) { S.aimAng += ax * 1.6 * fine * dt; S.drag = null; }
    const ay = input.axisY();
    if (ay) S.aimPow = clamp(S.aimPow - ay * 0.6 * fine * dt, 0.05, 1);
    if (input.down('Space')) {
      if (!S.charging) { S.charging = true; S.charge = 0.05; S.chargeDir = 1; }
      S.charge += S.chargeDir * 1.1 * dt; if (S.charge >= 1) { S.charge = 1; S.chargeDir = -1; } if (S.charge <= 0.05) { S.charge = 0.05; S.chargeDir = 1; }
      S.aimPow = S.charge;
    } else if (S.charging) { shoot(S.aimAng, S.aimPow); return; }
    // pointer drag (slingshot)
    if (ptr.pressed && !S.charging) S.drag = { sx: ptr.x, sy: ptr.y };
    if (S.drag && ptr.down) {
      const dx = B.x - ptr.x, dy = B.y - ptr.y, d = Math.hypot(dx, dy);
      if (d > 26) { S.aimAng = Math.atan2(dy, dx); S.aimPow = clamp((d - 26) / 170, 0, 1); S.dragOn = true; } else S.dragOn = false;
    }
    if (S.drag && ptr.released) { if (S.dragOn && S.aimPow > 0.05) shoot(S.aimAng, S.aimPow); S.drag = null; S.dragOn = false; }
  }

  /* ---------------------------------------------------------------- */
  /* Scene flow                                                        */
  /* ---------------------------------------------------------------- */
  function startGame() {
    S.mode = 'intro'; S.modeT = 0; S.strokes = []; S.score = 0; S.newBest = false; S.hio = 0;
    audio.unlock(); audio.music.start(SONG); game.report('start');
    loadHole(0);
  }
  function nextHole() {
    if (S.hole + 1 >= NH) { finishGame(); return; }
    loadHole(S.hole + 1); S.mode = 'intro'; S.modeT = 0;
  }
  function finishGame() {
    S.mode = 'final'; S.modeT = 0;
    const tot = S.strokes.reduce((a, b) => a + b, 0), par = HOLES.reduce((a, h) => a + h.par, 0);
    S.total = tot; S.parTotal = par;
    S.newBest = S.score > S.best; if (S.newBest) { S.best = S.score; PG.save.set('sheep-best', S.best); }
    audio.music.stop(); audio.sfx('win');
    game.report('gameover', { score: S.score, best: S.best, strokes: tot, par: par });
  }

  /* bot: simple brute-force shot search (balance/regression testing) */
  function botShot() {
    if (B.st !== 'aim' || S.mode !== 'play') return;
    let bestA = 0, bestP = 0.5, bestD = 1e9;
    const hx = cx2x(Hl.hole[0]), hy = cy2y(Hl.hole[1]);
    for (let a = 0; a < 72; a++) for (const pw of [0.3, 0.45, 0.6, 0.75, 0.9, 1]) {
      const ang = a * TAU / 72, sp = 120 + pw * 860;
      const p = { x: B.x, y: B.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: BR };
      let best = 1e9, bad = false;
      for (let i = 0; i < 360; i++) {
        const ch = phys(p, 1 / 120, true, null);
        if (ch === 'w') { bad = true; break; }
        const d = Math.hypot(p.x - hx, p.y - hy); if (d < best) best = d;
        if (d < 10 && Math.hypot(p.vx, p.vy) < 400) { best = 0; break; }
        if (Math.hypot(p.vx, p.vy) < 8) break;
      }
      // tiebreak by final distance
      const fin = Math.hypot(p.x - hx, p.y - hy);
      const score = bad ? 1e8 : best * 2 + fin * 0.2;
      if (score < bestD) { bestD = score; bestA = ang; bestP = pw; }
    }
    shoot(bestA + rand(-0.03, 0.03), bestP);
  }

  function updateWorld(dt) {
    S.t += dt;
    for (const w of objs.wind) { w.a += w.sp * dt; }
    for (const s of objs.slide) updateSlider(s, dt);
    for (const b of objs.bump) if (b.pulse > 0) b.pulse -= dt * 4;
    for (const b of objs.bump) if (b.hitFlag) { b.pulse = 1; b.hitFlag = false; }
    for (const i of parts) { i.t += dt; i.x += i.vx * dt; i.y += i.vy * dt; const k = Math.exp(-i.drag * dt); i.vx *= k; i.vy *= k; i.vy += i.grav * dt; }
    parts = parts.filter((p) => p.t < p.max);
    for (const t of texts) { t.t += dt; t.y += t.vy * dt; }
    texts = texts.filter((t) => t.t < t.max);
    for (const s of spect) s.hop = Math.max(0, s.hop - dt * 0.7);
  }

  const scene = {
    enter() { S.mode = 'title'; loadHole(0); S.strokes = []; },
    update(dt) {
      S.modeT += dt;
      if (S.mode === 'title') {
        updateWorld(dt);
        if (input.confirm() || (S.btn && PG.ui.clicked(game, S.btn))) startGame();
      } else if (S.mode === 'intro') {
        updateWorld(dt);
        if (S.modeT > 2.2 || (S.modeT > 0.4 && input.confirm())) { S.mode = 'play'; S.modeT = 0; }
      } else if (S.mode === 'play') {
        updateWorld(dt);
        handleAim(dt);
        if (auto && B.st === 'aim' && S.modeT > 0.6) botShot();
        updateBall(dt);
        if (B.st === 'splash') {
          B.wt += dt;
          if (B.wt > 0.9) { B.x = B.lastX; B.y = B.lastY; B.st = 'aim'; B.vx = B.vy = 0; settle(); if (S.shotsThis >= Hl.par + 5) { /* handled */ } }
        }
      } else if (S.mode === 'holed') {
        updateWorld(dt);
        if (B.st === 'sink') { B.sinkT += dt; B.x = PG.damp(B.x, B.hx, 14, dt); B.y = PG.damp(B.y, B.hy, 14, dt); }
        if (S.modeT > 1.0 && (input.confirm() || auto || S.modeT > 6)) nextHole();
      } else {
        updateWorld(dt);
        if (S.modeT > 1.0 && (input.confirm() || (S.btn && PG.ui.clicked(game, S.btn)))) startGame();
      }
    },
    draw(c) { drawWorld(c); },
    drawUI(c) { drawUI(c); },
  };

  /* ---------------------------------------------------------------- */
  /* Drawing                                                           */
  /* ---------------------------------------------------------------- */
  function drawSheep(c, x, y, rot, sq, sqa, face, scale, blink) {
    c.save(); c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(2, 7 * scale, 9 * scale, 4 * scale, 0, 0, TAU); c.fill();
    c.rotate(sqa || 0); c.scale(1 - sq * 0.5, 1 + sq * 0.4); c.rotate(-(sqa || 0));
    c.scale(scale, scale);
    // wool: cloud bumps rotating with roll
    c.save(); c.rotate(rot);
    c.fillStyle = '#f6f2e8';
    for (let k = 0; k < 7; k++) { const a = k * TAU / 7; c.beginPath(); c.arc(Math.cos(a) * 6.2, Math.sin(a) * 6.2, 4.4, 0, TAU); c.fill(); }
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0, 0, 7.6, 0, TAU); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.07)'; for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(-2 + k * 2.4, 1.5, 1.8, 0, TAU); c.fill(); }
    c.restore();
    // face (upright toward heading)
    c.save(); c.rotate(face * 0.15);
    const fx0 = Math.cos(face) * 3.2, fy0 = Math.sin(face) * 3.2;
    c.fillStyle = '#3d3540'; c.beginPath(); c.ellipse(fx0, fy0, 5.2, 4.6, face, 0, TAU); c.fill();
    c.fillStyle = '#2b2530'; c.beginPath(); c.ellipse(fx0 + Math.cos(face - 1.5) * 4.6, fy0 + Math.sin(face - 1.5) * 4.6, 2.2, 1.2, face + 0.5, 0, TAU); c.ellipse(fx0 + Math.cos(face + 1.5) * 4.6, fy0 + Math.sin(face + 1.5) * 4.6, 2.2, 1.2, face - 0.5, 0, TAU); c.fill();
    const ex = fx0 + Math.cos(face) * 1.0, ey = fy0 + Math.sin(face) * 1.0, px = -Math.sin(face) * 2.0, py = Math.cos(face) * 2.0;
    if (blink) { c.strokeStyle = '#fff'; c.lineWidth = 1; c.beginPath(); c.moveTo(ex + px - 1, ey + py); c.lineTo(ex + px + 1, ey + py); c.moveTo(ex - px - 1, ey - py); c.lineTo(ex - px + 1, ey - py); c.stroke(); }
    else { c.fillStyle = '#fff'; c.beginPath(); c.arc(ex + px, ey + py, 1.5, 0, TAU); c.arc(ex - px, ey - py, 1.5, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(ex + px + Math.cos(face) * 0.4, ey + py + Math.sin(face) * 0.4, 0.8, 0, TAU); c.arc(ex - px + Math.cos(face) * 0.4, ey - py + Math.sin(face) * 0.4, 0.8, 0, TAU); c.fill(); }
    c.restore();
    c.restore();
  }

  function drawWorld(c) {
    c.drawImage(art, 0, 0, art.logicalW, art.logicalH);
    const t = S.t, g = Hl.g;
    // animated water + boost + ice shine
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const ch = g[j][i]; if (ch !== 'w' && ch !== '>' && ch !== 'i') continue;
      const x = i * CS, y = OY + j * CS;
      if (ch === 'w') { c.fillStyle = 'rgba(255,255,255,' + (0.12 + 0.1 * Math.sin(t * 2 + i * 0.8 + j * 0.5)) + ')'; c.fillRect(x + 2, y + 5 + Math.sin(t * 2 + i) * 2, 14, 2); c.fillRect(x + 6, y + 13 + Math.cos(t * 2 + j) * 2, 10, 2); }
      else if (ch === '>') { c.fillStyle = '#ffb703'; c.fillRect(x, y, CS, CS); const o = (t * 40) % CS; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x + o - 8, y + 4); c.lineTo(x + o + 2, y + 10); c.lineTo(x + o - 8, y + 16); c.fill(); }
      else if (ch === 'i') { c.fillStyle = 'rgba(255,255,255,' + (0.1 + 0.1 * Math.sin(t * 3 + i + j)) + ')'; c.fillRect(x + 6, y + 6, 8, 3); }
    }
    // spectators
    const bx = B.x, by = B.y;
    for (const s of spect) { const a = Math.atan2(by - s.y, bx - s.x), hop = Math.abs(Math.sin(S.t * 14 + s.ph)) * 10 * s.hop; drawSheep(c, s.x, s.y - hop, 0, 0, 0, a, 1.15, Math.sin(S.t * 2 + s.ph) > 0.95); }
    // teleporters
    for (const tp of objs.tele) {
      const col = tp.id === 'a' ? '#c77dff' : '#ff9f43';
      c.save(); c.translate(tp.x, tp.y);
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(1, 2, 15, 13, 0, 0, TAU); c.fill();
      c.fillStyle = col; c.beginPath(); c.arc(0, 0, 14, 0, TAU); c.fill();
      c.fillStyle = '#1b1030'; c.beginPath(); c.arc(0, 0, 10, 0, TAU); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 2; for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(0, 0, 3 + k * 2.6, t * 4 + k, t * 4 + k + 3.2); c.stroke(); }
      PG.ui.text(c, tp.id.toUpperCase(), 0, 25, { size: 11, color: col, stroke: '#1b1030' });
      c.restore();
    }
    // bumpers
    for (const bp of objs.bump) {
      const sc = 1 + Math.max(0, bp.pulse) * 0.25;
      c.save(); c.translate(bp.x, bp.y); c.scale(sc, sc);
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.arc(2, 4, 15, 0, TAU); c.fill();
      c.fillStyle = '#e63946'; c.beginPath(); c.arc(0, 0, 15, 0, TAU); c.fill();
      c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(0, 0, 10.5, 0, TAU); c.fill();
      c.fillStyle = '#e63946'; c.beginPath(); c.arc(0, 0, 5.5, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.arc(-5, -5, 3, 0, TAU); c.fill();
      c.restore();
    }
    // sliders
    for (const s of objs.slide) {
      const x = s.x - s.w / 2, y = s.y - s.h / 2;
      c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(x + 5, y + 7, s.w, s.h);
      c.fillStyle = '#e63946'; PG.ui.roundRect(c, x, y, s.w, s.h, 6); c.fill();
      c.fillStyle = '#ff6b6b'; PG.ui.roundRect(c, x + 3, y + 3, s.w - 6, s.h * 0.4, 4); c.fill();
      c.fillStyle = '#fff'; for (let k = 0; k < Math.floor(s.h / 22); k++) c.fillRect(x + 8, y + 10 + k * 22, s.w - 16, 8);
    }
    // windmills
    for (const w of objs.wind) {
      c.fillStyle = 'rgba(0,0,0,0.3)'; for (let k = 0; k < 4; k++) { const a = w.a + k * TAU / 4; c.save(); c.translate(w.x + 5, w.y + 7); c.rotate(a); c.fillRect(0, -w.w / 2, w.len, w.w); c.restore(); }
      for (let k = 0; k < 4; k++) {
        const a = w.a + k * TAU / 4; c.save(); c.translate(w.x, w.y); c.rotate(a);
        c.fillStyle = '#f4efe2'; PG.ui.roundRect(c, 0, -w.w / 2, w.len, w.w, 3); c.fill();
        c.fillStyle = k % 2 ? '#e63946' : '#4361ee'; c.fillRect(w.len * 0.35, -w.w / 2 + 1, w.len * 0.6, w.w - 2);
        c.restore();
      }
      c.fillStyle = '#7d5530'; c.beginPath(); c.arc(w.x, w.y, 13, 0, TAU); c.fill(); c.fillStyle = '#d9a35f'; c.beginPath(); c.arc(w.x, w.y, 8, 0, TAU); c.fill(); c.fillStyle = '#e63946'; c.beginPath(); c.arc(w.x, w.y, 3, 0, TAU); c.fill();
    }
    // flag
    const hx = cx2x(Hl.hole[0]), hy = cy2y(Hl.hole[1]);
    if (B.st !== 'sink' || S.modeT < 0.3) {
      c.save(); c.translate(hx, hy);
      c.strokeStyle = '#f4efe2'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -44); c.stroke();
      const wv = Math.sin(t * 5) * 3;
      c.fillStyle = '#e63946'; c.beginPath(); c.moveTo(1, -44); c.quadraticCurveTo(14, -42 + wv, 26, -37 + wv); c.quadraticCurveTo(14, -30 + wv, 1, -29); c.fill();
      PG.ui.text(c, String(S.hole + 1), 11, -37 + wv * 0.5, { size: 10, color: '#fff' });
      c.restore();
    }
    // aim preview
    if (S.mode === 'play' && B.st === 'aim') {
      const pts = preview(S.aimAng, S.aimPow);
      pts.forEach((p, i) => { const a = 1 - i / (pts.length + 4); c.fillStyle = 'rgba(255,255,255,' + (0.85 * a) + ')'; c.beginPath(); c.arc(p.x, p.y, 3.2 * (0.6 + a * 0.5), 0, TAU); c.fill(); });
      // power ring
      const d = 26 + S.aimPow * 40, ax = B.x + Math.cos(S.aimAng) * d, ay = B.y + Math.sin(S.aimAng) * d;
      c.save(); c.translate(ax, ay); c.rotate(S.aimAng); c.fillStyle = PG.mix('#ffe066', '#ff4d6d', S.aimPow); c.strokeStyle = '#3b2230'; c.lineWidth = 2; c.beginPath(); c.moveTo(12, 0); c.lineTo(-6, -9); c.lineTo(-6, 9); c.closePath(); c.fill(); c.stroke(); c.restore();
    }
    // sheep
    if (B.st === 'sink') { const k = clamp(1 - B.sinkT * 2.2, 0, 1); if (k > 0) drawSheep(c, B.x, B.y, B.rot, 0, 0, B.face, k, false); }
    else if (B.st === 'splash') { if (B.wt < 0.25) drawSheep(c, B.x, B.y, B.rot, 0, 0, B.face, 1 - B.wt * 2, false); }
    else drawSheep(c, B.x, B.y, B.rot, B.sq, B.sqa, B.st === 'aim' ? S.aimAng : B.face, 1, Math.sin(S.t * 1.7) > 0.96);
    for (const p of parts) { const u = p.t / p.max; c.globalAlpha = Math.max(0, (1 - u) * p.a0); c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, Math.max(0.6, p.s0 * (1 - u * 0.5)), 0, TAU); c.fill(); }
    c.globalAlpha = 1;
    for (const tx of texts) PG.ui.text(c, tx.str, tx.x, tx.y, { size: tx.size, color: tx.color, stroke: '#26233a', alpha: clamp((1 - tx.t / tx.max) * 2.2, 0, 1) });
  }

  function drawUI(c) {
    if (S.mode === 'title') { drawTitle(c); return; }
    // top bar
    c.fillStyle = '#1f3a2a'; c.fillRect(0, 0, W, OY);
    c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(0, OY - 3, W, 3);
    if (S.mode !== 'final') {
      PG.ui.text(c, 'HOLE ' + (S.hole + 1) + '/' + NH, 14, 21, { size: 20, align: 'left', color: '#ffe066', stroke: '#13261b' });
      PG.ui.text(c, Hl.name, 130, 21, { size: 16, align: 'left', color: '#d8f5dc' });
      PG.ui.text(c, 'PAR ' + Hl.par, 560, 21, { size: 20, align: 'left', color: '#fff', stroke: '#13261b' });
      PG.ui.text(c, 'STROKES ' + S.shotsThis, 650, 21, { size: 20, align: 'left', color: S.shotsThis > Hl.par ? '#ff9a9a' : '#fff', stroke: '#13261b' });
      PG.ui.text(c, 'SCORE ' + S.score, W - 14, 21, { size: 20, align: 'right', color: '#9bf6a0', stroke: '#13261b' });
    }
    if (S.mode === 'intro') {
      const u = clamp(S.modeT * 3, 0, 1);
      c.fillStyle = 'rgba(10,30,15,' + (0.55 * u) + ')'; c.fillRect(0, OY, W, H - OY);
      PG.ui.text(c, 'HOLE ' + (S.hole + 1), W / 2, 200, { size: 74, color: '#ffe066', stroke: '#3b2a00', scale: 0.7 + 0.3 * u, shadow: 'rgba(0,0,0,0.3)' });
      PG.ui.text(c, Hl.name, W / 2, 262, { size: 34, color: '#fff', stroke: '#13261b' });
      PG.ui.text(c, 'PAR ' + Hl.par, W / 2, 304, { size: 26, color: '#9bf6a0', stroke: '#13261b' });
      PG.ui.text(c, '"' + Hl.blurb + '"', W / 2, 346, { size: 18, color: '#d8f5dc' });
    }
    if (S.mode === 'play') {
      if (S.drag && S.dragOn || S.charging) { const w = 150, x = B.x - w / 2, y = B.y + 26 > H - 20 ? B.y - 40 : B.y + 26; c.fillStyle = 'rgba(0,0,0,0.5)'; PG.ui.roundRect(c, x, y, w, 10, 5); c.fill(); c.fillStyle = PG.mix('#9bf6a0', '#ff4d6d', S.aimPow); PG.ui.roundRect(c, x, y, Math.max(8, w * S.aimPow), 10, 5); c.fill(); }
      if (S.hole === 0 && S.shotsThis === 0 && B.st === 'aim') PG.ui.text(c, 'Press & drag BACK from the sheep, then release!   (or A/D to aim, hold SPACE)', W / 2, H - 22, { size: 18, color: '#fff', stroke: '#13261b', alpha: 0.7 + Math.sin(S.t * 4) * 0.3 });
    }
    if (S.mode === 'holed' && S.banner) {
      const b = S.banner, u = clamp(S.modeT * 3, 0, 1);
      PG.ui.text(c, b.text, W / 2, 190, { size: b.hio ? 78 : 60, color: b.diff < 0 ? '#ffe066' : b.diff === 0 ? '#9bf6a0' : '#ff9a9a', stroke: '#13261b', scale: 0.6 + 0.4 * u, rotate: Math.sin(S.modeT * 6) * 0.03, shadow: 'rgba(0,0,0,0.3)' });
      PG.ui.text(c, b.sub, W / 2, 245, { size: 22, color: '#fff', stroke: '#13261b', alpha: u });
      PG.ui.text(c, b.strokes + ' stroke' + (b.strokes > 1 ? 's' : '') + '  (par ' + Hl.par + ')', W / 2, 285, { size: 20, color: '#d8f5dc', stroke: '#13261b', alpha: u });
      if (S.modeT > 1) PG.ui.text(c, S.hole + 1 >= NH ? 'Press SPACE / click for the scorecard' : 'Press SPACE / click for the next hole', W / 2, 330, { size: 18, color: '#fff', stroke: '#13261b', alpha: 0.6 + Math.sin(S.t * 5) * 0.4 });
    }
    if (S.mode === 'final') drawFinal(c);
  }

  function drawTitle(c) {
    c.fillStyle = 'rgba(10,40,20,0.5)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'SHEEP', W / 2, 112, { size: 112, color: '#ffffff', stroke: '#2b4a35', shadow: 'rgba(0,0,0,0.3)', rotate: -0.03 + Math.sin(S.t * 1.3) * 0.012 });
    PG.ui.text(c, 'GOLF', W / 2, 212, { size: 112, color: '#ffe066', stroke: '#5a3a00', shadow: 'rgba(0,0,0,0.3)', rotate: 0.025 + Math.sin(S.t * 1.1) * 0.01 });
    drawSheep(c, W / 2 + 270, 150 + Math.sin(S.t * 3) * 8, S.t * 2, 0, 0, 0.5, 3.2, false);
    PG.ui.text(c, 'The ball is a sheep. The sheep is not thrilled.', W / 2, 278, { size: 22, color: '#fff', stroke: '#13261b' });
    const b = { x: W / 2 - 130, y: 310, w: 260, h: 66, label: 'TEE OFF!', color: '#ff7aa8', size: 36 };
    S.btn = b; PG.ui.button(game, c, b);
    PG.ui.panel(c, W / 2 - 330, 410, 660, 100, { color: 'rgba(20,40,28,0.88)' });
    PG.ui.text(c, 'Drag BACK from the sheep and release to launch (longer drag = more power).', W / 2, 434, { size: 17, color: '#fff' });
    PG.ui.text(c, 'Keyboard: A/D aim, W/S power, hold SPACE to charge. Shift = fine aim.', W / 2, 458, { size: 15, color: '#bde0fe' });
    PG.ui.text(c, '9 holes. Water adds a stroke. Fewer strokes = more points. Hole-in-one = EWE-NBELIEVABLE.', W / 2, 482, { size: 14, color: '#ffd6a5' });
    PG.ui.text(c, 'BEST ' + S.best, W - 20, 22, { size: 20, align: 'right', color: '#ffe066', stroke: '#13261b' });
  }

  function drawFinal(c) {
    c.fillStyle = 'rgba(8,24,14,' + clamp(S.modeT * 1.4, 0, 0.85) + ')'; c.fillRect(0, OY, W, H - OY);
    PG.ui.panel(c, W / 2 - 330, 52, 660, 456, { color: 'rgba(24,44,32,0.96)', stroke: '#9bf6a0', lineWidth: 4 });
    PG.ui.text(c, 'SCORECARD', W / 2, 90, { size: 42, color: '#ffe066', stroke: '#3b2a00' });
    const x0 = W / 2 - 300, cw = 60;
    PG.ui.text(c, 'HOLE', x0, 134, { size: 13, align: 'left', color: '#8fb59a' }); PG.ui.text(c, 'PAR', x0, 160, { size: 13, align: 'left', color: '#8fb59a' }); PG.ui.text(c, 'YOU', x0, 188, { size: 14, align: 'left', color: '#fff' });
    for (let i = 0; i < NH; i++) {
      const x = x0 + 70 + i * cw, st = S.strokes[i], d = st - HOLES[i].par;
      PG.ui.text(c, String(i + 1), x, 134, { size: 15, color: '#d8f5dc' }); PG.ui.text(c, String(HOLES[i].par), x, 160, { size: 15, color: '#d8f5dc' });
      c.fillStyle = d < 0 ? '#ffd23f' : d === 0 ? '#4caf6a' : '#c0504d'; c.beginPath(); c.arc(x, 188, 15, 0, TAU); c.fill();
      PG.ui.text(c, String(st), x, 189, { size: 16, color: d < 0 ? '#3b2a00' : '#fff' });
    }
    PG.ui.text(c, 'TOTAL ' + S.total + '  /  PAR ' + S.parTotal + '   (' + (S.total - S.parTotal > 0 ? '+' : '') + (S.total - S.parTotal) + ')', W / 2, 244, { size: 24, color: '#fff' });
    PG.ui.text(c, String(S.score), W / 2, 306, { size: 66, color: '#ffe066', stroke: '#3b2a00' });
    PG.ui.text(c, '"' + rankOf(S.score) + '"', W / 2, 358, { size: 28, color: '#9bf6a0', stroke: '#13261b' });
    if (S.newBest) PG.ui.text(c, 'NEW BEST!', W / 2 + 200, 296, { size: 24, color: '#ff9ff3', stroke: '#3b1a4a', rotate: 0.2 });
    PG.ui.text(c, 'BEST ' + S.best, W / 2, 396, { size: 18, color: '#ffe066' });
    const b = { x: W / 2 - 120, y: 424, w: 240, h: 54, label: 'PLAY AGAIN', color: '#ff7aa8', size: 26 };
    S.btn = b; PG.ui.button(game, c, b);
  }

  window.__sg = { S: S, get B() { return B; }, setAuto: (v) => { auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } }, load: (n) => { loadHole(n); } , get Hl() { return Hl; } };
  game.setScene(scene);
  game.start();
})();
