/* PINATA PARTY - PreGames
 * Breakout in pseudo-3D. Paddle = sombrero. Smash piñatas, catch candy power-ups, dodge chili bombs, beat Don Piñata (every 5th level).
 * Mouse/touch drag or arrows/A D move; click / SPACE launches and fires the confetti laser.
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU, rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'pinata-party', title: 'Pinata Party', width: W, height: H, bg: '#2b0f4a' });
  const audio = game.audio, input = game.input, fx = game.fx;

  const BW = 600, BD = 720, PY = 676, COLS = 12, CW = 50, RH = 38, TOP = 44, BR = 9;
  const D0 = 1100, F = 1500, EH = 611, HOR = -333;
  function pj(x, y, h) { const d = D0 + (BD - y), s = F / d; return { x: W / 2 + x * s + cam.sx, y: HOR + (EH - (h || 0)) * s, s: s }; }
  const cam = { sx: 0 };
  const COLORS = ['#ff4d8d', '#ffb703', '#2ec4b6', '#8ecae6', '#c77dff', '#ff7b00', '#7bd88f', '#ff6b6b'];
  const NAMES = ['Warm-Up Fiesta', 'Stripe Stampede', 'Checkerboard Chaos', 'Pyramid Scheme', 'DON PIÑATA!', 'Heartbreaker', 'Diamond Dash', 'Rock Candy Ruckus', 'Zig-Zag Zoo', 'DON PIÑATA RELOADED'];
  const RANKS = [[0, 'Party Pooper'], [3000, 'Confetti Cadet'], [8000, 'Candy Crusher'], [16000, 'Bat Boss'], [30000, 'Piñata Pro'], [50000, 'Fiesta Master'], [80000, 'El Gran Piñatero']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };
  const PU = { M: { n: 'MULTIBALL', col: '#ff4d8d' }, W: { n: 'WIDE', col: '#2ec4b6' }, S: { n: 'STICKY', col: '#8ecae6' }, F: { n: 'FIREBALL', col: '#ff7b00' }, L: { n: 'LASER', col: '#c77dff' }, T: { n: 'SLOW', col: '#7bd88f' }, '+': { n: 'EXTRA LIFE', col: '#ff6b6b' }, P: { n: 'CHILI!', col: '#d00000' } };
  const SONG = (function () {
    const ch = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]], bass = [], arp = [], lead = [], r = PG.seeded(5), sc = [69, 72, 74, 76, 77, 81];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 4 === 0 ? c[0] - 24 : i % 4 === 2 ? c[2] - 24 : 0); arp.push(i % 2 ? 0 : c[(i >> 1) % 3] + 12); lead.push(i % 4 === 3 && r() < 0.65 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 140, bass: bass, arp: arp, lead: lead, leadType: 'square', drums: 'k.h.s.h.k.hks.h.' };
  })();

  /* ---------- levels ---------- */
  const PATTERNS = [
    (r, c) => (r < 3 ? '1' : '.'), (r, c) => (r % 2 === 0 && r < 6 ? '1' : '.'), (r, c) => ((r + c) % 2 === 0 && r < 6 ? '1' : '.'), (r, c) => (c >= r && c < 12 - r && r < 6 ? (r === 5 ? '2' : '1') : '.'),
    null, (r, c) => { const x = c - 5.5, y = r - 2; return (x * x / 30 + (y * y) / 4 < 1 && r < 7) ? '1' : (r < 4 && Math.abs(x) < 6 && Math.abs(x) > 4 ? '1' : '.'); },
    (r, c) => (Math.abs(c - 5.5) + Math.abs(r - 3) < 5.6 ? ((r + c) % 3 === 0 ? '2' : '1') : '.'), (r, c) => (r < 7 ? (c % 3 === 1 && r > 1 && r < 6 ? 'R' : (r % 2 ? '1' : '2')) : '.'), (r, c) => (r < 6 && (c + (r % 2 ? 3 : 0)) % 6 < 3 ? '1' : '.'), null
  ];
  function buildLevel(n) {
    const cyc = (n - 1) % 10, boss = n % 5 === 0, grid = [], tier = Math.floor((n - 1) / 10);
    for (let r = 0; r < 8; r++) { grid.push([]); for (let c = 0; c < COLS; c++) grid[r].push('.'); }
    const rows = boss ? 3 : 8;
    for (let r = 0; r < rows; r++) for (let c = 0; c < COLS; c++) {
      let t = boss ? (r === 0 ? '2' : (r === 1 ? 'R' : '1')) : PATTERNS[cyc] ? PATTERNS[cyc](r, c) : '.';
      if (boss && r === 1 && c % 3 !== 1) t = '1';
      if (t === '1' && Math.random() < 0.08 + n * 0.006) t = 'B'; else if (t === '1' && n > 2 && Math.random() < 0.1 + n * 0.012) t = '2'; else if (t === '2' && Math.random() < 0.15) t = 'G';
      if (t === '1' && tier > 0 && Math.random() < 0.4) t = '2';
      grid[r][c] = t;
    }
    const L = { n: n, boss: boss, bricks: [], name: NAMES[cyc], speed: clamp(340 + n * 14, 340, 560) };
    for (let r = 0; r < 8; r++) for (let c = 0; c < COLS; c++) { const t = grid[r][c]; if (t === '.') continue; L.bricks.push({ x: -BW / 2 + c * CW + 1, y: (boss ? 135 : TOP) + r * RH, w: CW - 2, h: RH - 4, t: t, hp: t === 'R' ? 99 : t === 'G' ? 3 : t === '2' ? 2 : 1, max: t === 'G' ? 3 : t === '2' ? 2 : 1, col: COLORS[(r + c * 3) % COLORS.length], flash: 0, c: c, r: r, ph: rand(0, TAU) }); }
    if (boss) L.boss = { x: 0, y: 14, w: 160, h: 100, hp: 24 + 8 * Math.floor(n / 5), max: 24 + 8 * Math.floor(n / 5), dir: 1, flash: 0, atk: 2.5, ph: 0, dead: 0 };
    return L;
  }

  /* ---------- state ---------- */
  const S = { mode: 'title', t: 0, hi: PG.save.get('pp-hi', 0), btn: {}, auto: /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : ''), started: false, botT: 0 };
  const G = { score: 0, lives: 3, level: 1, combo: 0, mult: 1, nextLife: 25000 };
  let L = null, balls = [], candies = [], shots = [], bombs = [], parts = [], texts = [], pad = null, banner = null, state = 'ready', stateT = 0, slow = 0, nextBall = 0, stars = [];
  function say(s, col) { banner = { s: s, c: col || '#fff', t: 2 }; }
  function ptext(str, x, y, col, size) { texts.push({ str: str, x: x, y: y, col: col || '#fff', size: size || 22, t: 0 }); }
  function confetti(x, y, n, o) { o = o || {}; for (let i = 0; i < n; i++) { const a = rand(0, TAU), sp = rand(60, o.sp || 320); parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up || 120), g: 520, life: 0, max: rand(0.6, 1.3), col: o.col || pick(COLORS), w: rand(4, 9), h: rand(3, 6), rot: rand(0, TAU), vr: rand(-12, 12) }); } }
  function startRun() { Object.assign(G, { score: 0, lives: 3, level: 1, combo: 0, mult: 1, nextLife: 25000 }); if (!S.started) { S.started = true; game.report('start'); } audio.music.start(SONG); startLevel(1); }
  function startLevel(n) {
    G.level = n; L = buildLevel(n); balls = []; candies = []; shots = []; bombs = []; parts = []; texts = []; pad = { x: 0, w: 110, tw: 110, wide: 0, sticky: 0, fire: 0, laser: 0, slow: 0, chili: 0, cool: 0, squash: 0 }; S.mode = 'play'; state = 'ready'; stateT = 0; newBall(); say('LEVEL ' + n + ': ' + L.name, '#ffe066'); G.combo = 0; G.mult = 1;
    if (L.boss) say('BOSS: DON PIÑATA!', '#ff6b6b');
  }
  function newBall() { balls.push({ x: pad.x, y: PY - BR - 4, vx: 0, vy: 0, stuck: true, off: 0, trail: [], hop: 0 }); }
  function launch() { for (const b of balls) if (b.stuck) { b.stuck = false; const a = clamp(b.off / (pad.w / 2), -0.8, 0.8) * 0.6 + rand(-0.12, 0.12), sp = ballSpeed(); b.vx = Math.sin(a) * sp; b.vy = -Math.cos(a) * sp; audio.sfx('whoosh', 1.3); } if (state === 'ready') { state = 'play'; } }
  const ballSpeed = () => L.speed * (pad.slow > 0 ? 0.7 : 1) * (1 + Math.min(0.22, (G.hits || 0) * 0.0012));
  function dmgBrick(b, d, ball) {
    if (b.t === 'R') { audio.sfx('tick', 0.7); b.flash = 0.1; return false; }
    b.hp -= d; b.flash = 0.12; G.combo++; G.mult = Math.min(8, 1 + Math.floor(G.combo / 4));
    const q = pj(b.x + b.w / 2, b.y + b.h / 2, 20);
    if (b.hp > 0) { audio.sfx('pop', 0.8 + b.hp * 0.1); addScore(5 * G.mult, q.x, q.y - 20, false); fx.shake(1.5); confetti(q.x, q.y, 4); return false; }
    b.dead = true; addScore((b.t === 'G' ? 60 : b.max * 12) * G.mult, q.x, q.y - 20, true); audio.sfx('pop', 1.1 + Math.random() * 0.3); audio.sfx('chime', 3 + (G.combo % 8)); fx.shake(3); confetti(q.x, q.y, 16);
    if (b.t === 'B') explode(b); dropCandy(b); void ball; return true;
  }
  function explode(b) { audio.sfx('explode'); fx.shake(9); fx.flash('#ffb703', 0.15); const q = pj(b.x + b.w / 2, b.y + b.h / 2, 20); confetti(q.x, q.y, 40, { sp: 480 }); for (const o of L.bricks) if (!o.dead && o !== b && Math.abs(o.x - b.x) < CW * 1.6 && Math.abs(o.y - b.y) < RH * 1.6) dmgBrick(o, 2); }
  function dropCandy(b) {
    const gold = b.t === 'G'; if (!gold && Math.random() > 0.2) { if (Math.random() < 0.3) candies.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, k: 'C', vy: 120, ph: rand(0, TAU) }); return; }
    const pool = ['M', 'M', 'W', 'W', 'S', 'F', 'L', 'L', 'T', '+', 'P', 'P']; let k = pick(pool); if (k === '+' && Math.random() < 0.6) k = 'W'; if (gold && k === 'P') k = 'M';
    candies.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, k: k, vy: 130, ph: rand(0, TAU) });
  }
  function addScore(v, x, y, big) { G.score += Math.round(v); ptext('+' + Math.round(v), x, y, big ? '#ffe066' : '#fff', big ? 24 : 16); if (G.score >= G.nextLife) { G.nextLife += 25000; G.lives++; say('EXTRA LIFE!', '#ff6b6b'); audio.sfx('powerup'); } }
  function applyPU(k) {
    audio.sfx('powerup'); const q = pj(pad.x, PY, 40);
    if (k === 'C') { addScore(50 * G.mult, q.x, q.y - 30, false); audio.sfx('coin'); return; }
    ptext(PU[k].n + '!', q.x, q.y - 50, PU[k].col, 28); confetti(q.x, q.y - 10, 20, { col: PU[k].col });
    if (k === 'M') { const src = balls.filter((b) => !b.stuck); const base = src.length ? src : balls; base.slice(0, 3).forEach((b) => { for (let i = 0; i < 2; i++) { const a = Math.atan2(b.vx, -b.vy) + (i ? 0.4 : -0.4), sp = ballSpeed(); balls.push({ x: b.x, y: b.y, vx: Math.sin(a) * sp, vy: -Math.cos(a) * sp, stuck: false, off: 0, trail: [], hop: 0 }); } }); }
    else if (k === 'W') { pad.wide = 14; pad.chili = 0; } else if (k === 'S') pad.sticky = 14; else if (k === 'F') pad.fire = 9; else if (k === 'L') pad.laser = 10; else if (k === 'T') pad.slow = 9; else if (k === '+') { G.lives++; } else if (k === 'P') { pad.chili = 9; pad.wide = 0; audio.sfx('hurt'); fx.shake(5); }
  }
  function loseBall() {
    if (balls.length) return; G.lives--; G.combo = 0; G.mult = 1; fx.shake(10); fx.flash('#ff2e63', 0.25); audio.sfx('lose'); pad.wide = pad.sticky = pad.fire = pad.laser = pad.slow = pad.chili = 0; candies = candies.filter((c) => c.k === 'C'); bombs = [];
    if (G.lives <= 0) { S.mode = 'over'; S.endT = 0; audio.music.stop(); S.newHi = G.score > S.hi; if (S.newHi) { S.hi = G.score; PG.save.set('pp-hi', S.hi); } game.report('gameover', { score: G.score, best: S.hi, level: G.level }); return; }
    state = 'ready'; stateT = 0; newBall(); say('Oops! ' + G.lives + (G.lives > 1 ? ' lives' : ' life') + ' left', '#ff8fa3');
  }

  /* ---------- update ---------- */
  function jig(b) { const a = rand(-0.05, 0.05), cs = Math.cos(a), sn = Math.sin(a), vx = b.vx * cs - b.vy * sn, vy = b.vx * sn + b.vy * cs; b.vx = vx; b.vy = vy; }
  function stepBall(b, dt) {
    if (b.stuck) { b.x = pad.x + b.off; b.y = PY - BR - 4; return; }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.x < -BW / 2 + BR) { b.x = -BW / 2 + BR; b.vx = Math.abs(b.vx); jig(b); audio.sfx('tick', 1.4); } else if (b.x > BW / 2 - BR) { b.x = BW / 2 - BR; b.vx = -Math.abs(b.vx); jig(b); audio.sfx('tick', 1.4); }
    if (b.y < BR) { b.y = BR; b.vy = Math.abs(b.vy); jig(b); audio.sfx('tick', 1.2); }
    if (b.vy > 0 && b.y + BR >= PY && b.y - BR <= PY + 14 && Math.abs(b.x - pad.x) <= pad.w / 2 + BR) {
      const a = clamp((b.x - pad.x) / (pad.w / 2), -1, 1) * 1.05, sp = ballSpeed(); G.combo = 0; G.mult = 1; G.hits = (G.hits || 0) + 1; pad.squash = 1; audio.sfx('boing', 1 + Math.random() * 0.2);
      if (pad.sticky > 0) { b.stuck = true; b.off = clamp(b.x - pad.x, -pad.w / 2 + 6, pad.w / 2 - 6); b.vx = b.vy = 0; return; }
      b.vx = Math.sin(a) * sp; b.vy = -Math.cos(a) * sp; b.y = PY - BR - 1; const q = pj(b.x, PY, 6); confetti(q.x, q.y, 6, { sp: 160, up: 60 });
    }
    if (b.y > BD + 30) { b.dead = true; return; }
    // bricks
    for (const k of L.bricks) {
      if (k.dead) continue; const cx = clamp(b.x, k.x, k.x + k.w), cy = clamp(b.y, k.y, k.y + k.h), dx = b.x - cx, dy = b.y - cy, d2 = dx * dx + dy * dy; if (d2 >= BR * BR) continue;
      const pierce = pad.fire > 0 && k.t !== 'R'; const killed = dmgBrick(k, pad.fire > 0 ? 2 : 1, b); if (pierce && killed) continue;
      let nx, ny; if (d2 === 0) { nx = 0; ny = -1; } else { const d = Math.sqrt(d2); nx = dx / d; ny = dy / d; }
      const dot = b.vx * nx + b.vy * ny; if (dot < 0) { b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; } b.x = cx + nx * (BR + 0.5); b.y = cy + ny * (BR + 0.5); break;
    }
    if (L.boss && L.boss.dead === 0) { const bs = L.boss, cx = clamp(b.x, bs.x - bs.w / 2, bs.x + bs.w / 2), cy = clamp(b.y, bs.y, bs.y + bs.h), dx = b.x - cx, dy = b.y - cy; if (dx * dx + dy * dy < BR * BR) { hitBoss(pad.fire > 0 ? 2 : 1); const d = Math.hypot(dx, dy) || 1, nx = dx / d, ny = dy / d, dot = b.vx * nx + b.vy * ny; if (dot < 0) { b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; } b.y = cy + ny * (BR + 1); b.x = cx + nx * (BR + 1); if (b.vy < 60) b.vy = 120; } }
    b.trail.push({ x: b.x, y: b.y }); if (b.trail.length > 9) b.trail.shift();
    const sp = Math.hypot(b.vx, b.vy); if (sp > 0 && Math.abs(b.vy) < sp * 0.18) { b.vy += (b.vy < 0 ? -1 : 1) * sp * 0.1; }
  }
  function hitBoss(d) { const bs = L.boss; bs.hp -= d; bs.flash = 0.15; G.combo++; G.mult = Math.min(8, 1 + Math.floor(G.combo / 4)); audio.sfx('hit', 0.8 + Math.random() * 0.3); fx.shake(5); const q = pj(bs.x, bs.y + 50, 50); confetti(q.x, q.y, 14); addScore(30 * G.mult, q.x, q.y - 60, true); if (bs.hp <= 0 && !bs.dead) { bs.dead = 1; audio.sfx('explode'); audio.sfx('win'); fx.flash('#fff', 0.5); fx.shake(16); confetti(q.x, q.y, 120, { sp: 600 }); say('DON PIÑATA IS DEFEATED!', '#ffe066'); addScore(2000, q.x, q.y - 100, true); L.bricks.forEach((k) => { if (!k.dead) { k.dead = true; const p = pj(k.x + k.w / 2, k.y, 20); confetti(p.x, p.y, 6); } }); for (let i = 0; i < 10; i++) candies.push({ x: rand(-250, 250), y: rand(20, 120), k: i % 3 ? 'C' : pick(['M', 'W', 'L']), vy: rand(100, 200), ph: rand(0, TAU) }); } }
  function update(dt) {
    S.t += dt; stateT += dt; cam.sx = Math.sin(S.t * 0.4) * 4; if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
    for (const k of ['wide', 'sticky', 'fire', 'laser', 'slow', 'chili']) if (pad[k] > 0) pad[k] = Math.max(0, pad[k] - dt);
    for (const b of L.bricks) if (b.flash > 0) b.flash -= dt;
    if (L.boss) { L.boss.flash = Math.max(0, L.boss.flash - dt); }
    pad.tw = (pad.wide > 0 ? 180 : pad.chili > 0 ? 66 : 110); pad.w += (pad.tw - pad.w) * Math.min(1, dt * 10); pad.squash = Math.max(0, pad.squash - dt * 5); pad.cool -= dt;
    // paddle control
    const p = input.pointer; let moved = false; const sN = F / D0;
    if (S.auto) botMove(dt); else {
      if (p.moved || p.down) { pad.x = clamp((p.x - W / 2 - cam.sx) / sN, -BW / 2 + pad.w / 2, BW / 2 - pad.w / 2); moved = true; } const ax = input.axisX(); if (ax) { pad.x = clamp(pad.x + ax * 620 * dt, -BW / 2 + pad.w / 2, BW / 2 - pad.w / 2); moved = true; }
      if (input.pressed('Space', 'Enter') || p.pressed) { if (state === 'ready' || balls.some((b) => b.stuck)) launch(); else if (pad.laser > 0 && pad.cool <= 0) fire(); }
      if (input.down('Space') && pad.laser > 0 && pad.cool <= 0 && !balls.some((b) => b.stuck)) fire(); void moved;
    }
    if (state === 'ready') { for (const b of balls) { b.off = clamp(b.off, -pad.w / 2, pad.w / 2); b.x = pad.x + b.off; } }
    const sub = Math.max(1, Math.ceil(dt / (1 / 200))); for (let i = 0; i < sub; i++) for (const b of balls) stepBall(b, dt / sub * (slow > 0 ? 0.4 : 1)); balls = balls.filter((b) => !b.dead); if (!balls.length && state === 'play') loseBall();
    for (const b of balls) b.hop = (b.hop || 0) + dt;
    // clear?
    if (S.mode === 'play' && state === 'play' && !L.bricks.some((k) => !k.dead && k.t !== 'R') && (!L.boss || L.boss.dead)) { state = 'clear'; stateT = 0; audio.sfx('win'); fx.flash('#fff', 0.3); say('LEVEL CLEAR! +' + (G.level * 500), '#7bf1a8'); G.score += G.level * 500; confetti(W / 2, 250, 90, { sp: 520 }); balls.forEach((b) => { b.vx = b.vy = 0; }); }
    if (state === 'clear' && stateT > 2.6) startLevel(G.level + 1);
    // boss
    if (L.boss && !L.boss.dead && state === 'play') { const bs = L.boss, sp = 90 + (1 - bs.hp / bs.max) * 120; bs.x += bs.dir * sp * dt; if (Math.abs(bs.x) > BW / 2 - bs.w / 2) bs.dir *= -1; bs.atk -= dt; if (bs.atk <= 0) { bs.atk = (1.9 - (1 - bs.hp / bs.max) * 0.9); for (let i = 0; i < (bs.hp < bs.max * 0.5 ? 2 : 1); i++) bombs.push({ x: bs.x + rand(-50, 50), y: bs.y + bs.h, vx: (pad.x - bs.x) * 0.15 + rand(-30, 30), vy: 170, ph: rand(0, TAU) }); audio.sfx('spit', 0.8); } }
    for (const b of bombs) { b.x += b.vx * dt; b.y += 175 * dt; if (b.y > PY - 4 && b.y < PY + 16 && Math.abs(b.x - pad.x) < pad.w / 2 + 8 && !b.dead) { b.dead = true; applyPU('P'); } if (b.y > BD + 20) b.dead = true; } bombs = bombs.filter((b) => !b.dead);
    for (const c of candies) { c.y += c.vy * dt; if (c.y > PY - 8 && c.y < PY + 18 && Math.abs(c.x - pad.x) < pad.w / 2 + 12 && !c.dead) { c.dead = true; applyPU(c.k); } if (c.y > BD + 30) c.dead = true; } candies = candies.filter((c) => !c.dead);
    for (const s of shots) { s.y -= 760 * dt; for (const k of L.bricks) if (!k.dead && s.x > k.x && s.x < k.x + k.w && s.y > k.y && s.y < k.y + k.h) { s.dead = true; dmgBrick(k, 1); break; } if (!s.dead && L.boss && !L.boss.dead && Math.abs(s.x - L.boss.x) < L.boss.w / 2 && s.y < L.boss.y + L.boss.h && s.y > L.boss.y) { s.dead = true; hitBoss(1); } if (s.y < 0) s.dead = true; } shots = shots.filter((s) => !s.dead); L.bricks = L.bricks.filter((k) => !k.dead);
    for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life += dt; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt; if (q.life > q.max) parts.splice(i, 1); }
    for (let i = texts.length - 1; i >= 0; i--) { texts[i].t += dt; texts[i].y -= 40 * dt; if (texts[i].t > 0.9) texts.splice(i, 1); }
    if (balls.length) G.hits = G.hits || 0;
  }
  function fire() { pad.cool = 0.28; shots.push({ x: pad.x - pad.w * 0.3, y: PY - 6 }, { x: pad.x + pad.w * 0.3, y: PY - 6 }); audio.sfx('shoot', 1.3); }
  function botMove(dt) {
    S.botT -= dt; const free = balls.filter((b) => !b.stuck); let tx = pad.x;
    const cand = candies.filter((c) => c.k !== 'P').sort((a, b) => b.y - a.y)[0], bomb = bombs[0];
    if (free.length) { const b = free.sort((a, c) => c.y - a.y)[0]; tx = b.x + (b.vy > 0 ? b.vx * Math.max(0, (PY - b.y) / Math.max(1, b.vy)) * 0.9 : b.vx * 0.1); const t = clamp(tx, -BW / 2 + 20, BW / 2 - 20); tx = t; if (cand && cand.y > 450 && b.y < 400) tx = cand.x; tx += Math.sin(S.t * 1.7) * pad.w * 0.28; }
    if (bomb && bomb.y > 560 && Math.abs(bomb.x - pad.x) < pad.w / 2 + 30 && !free.some((b) => b.vy > 0 && b.y > 480)) tx = bomb.x + (bomb.x > pad.x ? -1 : 1) * (pad.w / 2 + 40);
    const dx = tx - pad.x; pad.x = clamp(pad.x + clamp(dx, -520 * dt, 520 * dt), -BW / 2 + pad.w / 2, BW / 2 - pad.w / 2);
    if ((state === 'ready' || balls.some((b) => b.stuck)) && stateT > 0.8 + (balls.some((b) => b.stuck) ? 0.3 : 0)) { launch(); stateT = 0; }
    if (pad.laser > 0 && pad.cool <= 0 && !balls.some((b) => b.stuck)) fire();
  }
  const scene = {
    enter() { }, update(dt) {
      if (S.mode === 'title') { S.t += dt; cam.sx = Math.sin(S.t * 0.4) * 4; if (!L) { L = buildLevel(2); pad = { x: 0, w: 110, tw: 110, wide: 0, sticky: 0, fire: 0, laser: 0, slow: 0, chili: 0, cool: 0, squash: 0 }; balls = [{ x: 0, y: 400, vx: 150, vy: -260, stuck: false, off: 0, trail: [], hop: 0 }]; }
        pad.x = Math.sin(S.t * 1.1) * 200; balls.forEach((b) => { b.x += b.vx * dt; b.y += b.vy * dt; if (b.x < -280 || b.x > 280) b.vx *= -1; if (b.y < 120 || b.y > 600) b.vy *= -1; b.trail.push({ x: b.x, y: b.y }); if (b.trail.length > 9) b.trail.shift(); }); for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life += dt; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt; if (q.life > q.max) parts.splice(i, 1); } if (Math.random() < dt * 4) confetti(rand(100, 860), -10, 1, { sp: 20, up: -50 });
        if (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.play || {}) || (S.auto && S.t > 0.3)) { audio.unlock(); audio.sfx('click'); G.hits = 0; startRun(); } }
      else if (S.mode === 'play') { if (G.level === 1 && !G.hits) G.hits = 0; update(dt); }
      else if (S.mode === 'over') { S.endT += dt; for (let i = parts.length - 1; i >= 0; i--) { parts[i].life += dt; if (parts[i].life > parts[i].max) parts.splice(i, 1); } if (S.endT > 0.8 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.again || {}) || S.auto)) { audio.sfx('click'); G.hits = 0; startRun(); } }
    }, draw(c) { drawWorld(c); }, drawUI(c) { drawUI(c); }
  };

  /* ---------- drawing ---------- */
  function rr(c, x, y, w, h, r) { PG.ui.roundRect(c, x, y, w, h, r); }
  function poly(c, a) { c.beginPath(); a.forEach((q, i) => i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)); c.closePath(); }
  for (let i = 0; i < 40; i++) stars.push({ x: Math.random() * W, y: Math.random() * 110, ph: Math.random() * 6 });
  function drawBackdrop(c) {
    const t = S.t; let g = c.createLinearGradient(0, 0, 0, 200); g.addColorStop(0, '#1c0838'); g.addColorStop(1, '#5a1f7a'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 6; i++) { const x = 80 + i * 160 + Math.sin(t * 0.7 + i) * 20; c.fillStyle = 'rgba(255,255,255,0.05)'; c.beginPath(); c.moveTo(x - 8, 0); c.lineTo(x + 8, 0); c.lineTo(x + 70 * (i % 2 ? 1 : -1), 200); c.lineTo(x - 40 * (i % 2 ? 1 : -1), 200); c.fill(); }
    for (const s of stars) { c.globalAlpha = 0.3 + 0.5 * Math.abs(Math.sin(t * 1.5 + s.ph)); c.fillStyle = '#fff'; c.fillRect(s.x, s.y, 2, 2); } c.globalAlpha = 1;
    // bunting
    for (let row = 0; row < 2; row++) { const y0 = 58 + row * 22; c.strokeStyle = '#ffe9c0'; c.lineWidth = 2; c.beginPath(); for (let x = 0; x <= W; x += 20) { const y = y0 + Math.sin(x * 0.01 + row) * 8 + Math.pow((x - W / 2) / (W / 2), 2) * 14; x === 0 ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke(); for (let x = 20; x < W; x += 44) { const y = y0 + Math.sin(x * 0.01 + row) * 8 + Math.pow((x - W / 2) / (W / 2), 2) * 14, sw = Math.sin(t * 2 + x) * 3; c.fillStyle = COLORS[(Math.floor(x / 44) + row) % COLORS.length]; c.beginPath(); c.moveTo(x - 10, y); c.lineTo(x + 10, y); c.lineTo(x + sw, y + 20); c.closePath(); c.fill(); } }
    for (let i = 0; i < 6; i++) { const x = 60 + i * 168, y = 120 + Math.sin(t + i) * 12; c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y + 22); c.lineTo(x + Math.sin(t + i) * 3, y + 60); c.stroke(); c.fillStyle = COLORS[(i * 3) % COLORS.length]; c.beginPath(); c.ellipse(x, y, 14, 18, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.ellipse(x - 5, y - 6, 3, 5, -0.5, 0, TAU); c.fill(); }
  }
  function drawFloor(c) {
    const lights = Math.floor(S.t * 2.2);
    for (let r = 0; r < 12; r++) for (let q = 0; q < 12; q++) { const a = pj(-300 + q * 50, r * 60, 0), b = pj(-250 + q * 50, r * 60, 0), d = pj(-250 + q * 50, r * 60 + 60, 0), e = pj(-300 + q * 50, r * 60 + 60, 0), on = (q + r) % 2, lit = ((q * 7 + r * 3 + lights) % 17) === 0; c.fillStyle = lit ? '#ffd23f' : on ? '#7a2fb5' : '#5b1f93'; poly(c, [a, b, d, e]); c.fill(); }
    const sh = c.createLinearGradient(0, 169, 0, 500); sh.addColorStop(0, 'rgba(30,5,60,0.55)'); sh.addColorStop(1, 'rgba(255,255,255,0.06)'); c.fillStyle = sh; poly(c, [pj(-300, 0, 0), pj(300, 0, 0), pj(300, BD, 0), pj(-300, BD, 0)]); c.fill();
    [-1, 1].forEach((sx) => { const a = pj(sx * 300, 0, 0), b = pj(sx * 300, BD, 0), a2 = pj(sx * 300, 0, 34), b2 = pj(sx * 300, BD, 34); c.fillStyle = sx < 0 ? '#e63a8c' : '#2ec4b6'; poly(c, [a, b, b2, a2]); c.fill(); c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 2; c.beginPath(); c.moveTo(a2.x, a2.y); c.lineTo(b2.x, b2.y); c.stroke(); });
    const a = pj(-300, 0, 0), b = pj(300, 0, 0), a2 = pj(-300, 0, 90), b2 = pj(300, 0, 90); g2(c, a2, b2, a, b);
  }
  function g2(c, a2, b2, a, b) { const g = c.createLinearGradient(0, a2.y, 0, a.y); g.addColorStop(0, '#3b1060'); g.addColorStop(1, '#6a2a9a'); c.fillStyle = g; poly(c, [a2, b2, b, a]); c.fill(); c.fillStyle = '#ffd23f'; for (let i = 0; i < 12; i++) { const x = a.x + (b.x - a.x) * (i + 0.5) / 12; c.beginPath(); c.arc(x, (a.y + a2.y) / 2 + Math.sin(S.t * 2 + i) * 3, 3, 0, TAU); c.fill(); } }
  function drawPinata(c, k) {
    const q = pj(k.x + k.w / 2, k.y + k.h, 0), s = q.s, w = k.w * s, h = 40 * s, bob = Math.sin(S.t * 2 + k.ph) * 1.5 * s; if (k.t === 'R') { c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(q.x, q.y, w * 0.55, 5 * s, 0, 0, TAU); c.fill(); const g = c.createLinearGradient(q.x - w / 2, q.y - h, q.x + w / 2, q.y); g.addColorStop(0, '#d8e6f5'); g.addColorStop(1, '#6f7f9a'); c.fillStyle = g; c.beginPath(); c.moveTo(q.x - w / 2, q.y); c.lineTo(q.x - w * 0.35, q.y - h * 0.8); c.lineTo(q.x - w * 0.1, q.y - h); c.lineTo(q.x + w * 0.25, q.y - h * 0.85); c.lineTo(q.x + w / 2, q.y); c.closePath(); c.fill(); c.lineWidth = Math.max(1.5, 2 * s); c.strokeStyle = '#2d3a55'; c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.moveTo(q.x - w * 0.2, q.y - h * 0.3); c.lineTo(q.x - w * 0.05, q.y - h * 0.85); c.stroke(); return; }
    c.save(); c.translate(q.x, q.y + bob); c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(0, 0, w * 0.55, 5 * s, 0, 0, TAU); c.fill();
    const base = k.t === 'B' ? '#2b2b3a' : k.t === 'G' ? '#ffd23f' : k.col; c.lineWidth = Math.max(1.5, 2 * s); c.strokeStyle = '#2b0f4a'; c.lineJoin = 'round';
    c.fillStyle = base; c.beginPath(); c.ellipse(0, -h * 0.42, w * 0.46, h * 0.38, 0, 0, TAU); c.fill(); c.stroke(); // body
    c.beginPath(); c.arc(w * 0.34, -h * 0.74, h * 0.22, 0, TAU); c.fill(); c.stroke(); // head
    c.beginPath(); c.moveTo(w * 0.3, -h * 0.9); c.lineTo(w * 0.27, -h * 1.08); c.lineTo(w * 0.38, -h * 0.94); c.fill(); c.stroke(); c.beginPath(); c.moveTo(w * 0.4, -h * 0.9); c.lineTo(w * 0.45, -h * 1.08); c.lineTo(w * 0.47, -h * 0.9); c.fill(); c.stroke();
    c.fillStyle = base; for (const lx of [-0.3, -0.1, 0.12, 0.3]) { c.fillRect(lx * w - w * 0.04, -h * 0.12, w * 0.08, h * 0.12); c.strokeRect(lx * w - w * 0.04, -h * 0.12, w * 0.08, h * 0.12); }
    const fr = k.t === 'G' ? ['#fff2a8', '#e0a800'] : k.t === 'B' ? ['#ff6b6b', '#ffb703'] : [PG.shade(k.col, 0.35), PG.shade(k.col, -0.2)]; for (let i = 0; i < 3; i++) { c.fillStyle = fr[i % 2]; c.beginPath(); const yy = -h * (0.28 + i * 0.14); c.moveTo(-w * 0.44, yy); for (let x = -0.44; x <= 0.44; x += 0.11) { c.lineTo(x * w, yy); c.lineTo((x + 0.055) * w, yy + h * 0.07); } c.lineTo(w * 0.44, yy - h * 0.07); c.lineTo(-w * 0.44, yy - h * 0.07); c.closePath(); c.fill(); }
    c.fillStyle = '#fff'; c.beginPath(); c.arc(w * 0.4, -h * 0.78, h * 0.07, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(w * 0.42, -h * 0.78, h * 0.035, 0, TAU); c.fill();
    if (k.t === 'B') { c.strokeStyle = '#ffb703'; c.lineWidth = 2 * s; c.beginPath(); c.moveTo(-w * 0.05, -h * 0.8); c.quadraticCurveTo(-w * 0.1, -h * 1.1, -w * 0.02, -h * 1.15); c.stroke(); c.fillStyle = Math.sin(S.t * 20) > 0 ? '#fff' : '#ffb703'; c.beginPath(); c.arc(-w * 0.02, -h * 1.15, 3 * s, 0, TAU); c.fill(); }
    if (k.hp < k.max) { c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = 1.5 * s; c.beginPath(); c.moveTo(-w * 0.2, -h * 0.7); c.lineTo(-w * 0.05, -h * 0.5); c.lineTo(-w * 0.18, -h * 0.35); c.stroke(); }
    if (k.flash > 0) { c.globalAlpha = Math.min(0.85, k.flash * 8); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, -h * 0.42, w * 0.46, h * 0.38, 0, 0, TAU); c.fill(); c.globalAlpha = 1; }
    c.restore();
  }
  function drawBoss(c) {
    const bs = L.boss; if (bs.dead) return; const q = pj(bs.x, bs.y + bs.h, 0), s = q.s, w = bs.w * s, h = 96 * s, bob = Math.sin(S.t * 3) * 3 * s;
    c.save(); c.translate(q.x, q.y + bob); c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(0, 0, w * 0.55, 9 * s, 0, 0, TAU); c.fill(); c.lineWidth = 3.5 * s; c.strokeStyle = '#2b0f4a'; c.lineJoin = 'round';
    const g = c.createLinearGradient(0, -h, 0, 0); g.addColorStop(0, '#ffb703'); g.addColorStop(1, '#e63a8c'); c.fillStyle = g; c.beginPath(); c.ellipse(0, -h * 0.45, w * 0.46, h * 0.4, 0, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.arc(0, -h * 0.88, h * 0.26, 0, TAU); c.fill(); c.stroke(); c.beginPath(); c.moveTo(-h * 0.2, -h * 1.02); c.lineTo(-h * 0.36, -h * 1.34); c.lineTo(-h * 0.05, -h * 1.1); c.closePath(); c.moveTo(h * 0.2, -h * 1.02); c.lineTo(h * 0.36, -h * 1.34); c.lineTo(h * 0.05, -h * 1.1); c.closePath(); c.fill(); c.stroke();
    for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#2ec4b6' : '#fff'; c.beginPath(); const yy = -h * (0.2 + i * 0.13); c.moveTo(-w * 0.44, yy); for (let x = -0.44; x <= 0.44; x += 0.11) { c.lineTo(x * w, yy); c.lineTo((x + 0.055) * w, yy + h * 0.06); } c.lineTo(w * 0.44, yy - h * 0.06); c.lineTo(-w * 0.44, yy - h * 0.06); c.closePath(); c.fill(); }
    const ey = -h * 0.92, ang = bs.hp < bs.max * 0.5; c.fillStyle = '#fff'; c.beginPath(); c.arc(-h * 0.11, ey, h * 0.08, 0, TAU); c.arc(h * 0.11, ey, h * 0.08, 0, TAU); c.fill(); c.stroke(); c.fillStyle = ang ? '#d00000' : '#111'; c.beginPath(); c.arc(-h * 0.1, ey, h * 0.035, 0, TAU); c.arc(h * 0.12, ey, h * 0.035, 0, TAU); c.fill();
    c.strokeStyle = '#2b0f4a'; c.beginPath(); c.moveTo(-h * 0.2, ey - h * 0.1); c.lineTo(-h * 0.03, ey - h * 0.04); c.moveTo(h * 0.2, ey - h * 0.1); c.lineTo(h * 0.03, ey - h * 0.04); c.stroke(); c.beginPath(); c.arc(0, -h * 0.78, h * 0.1, 1.15 * Math.PI, 1.85 * Math.PI); c.stroke();
    c.fillStyle = '#e63946'; c.beginPath(); c.ellipse(0, -h * 1.0, h * 0.5, h * 0.09, 0, 0, TAU); c.fill(); c.stroke(); c.beginPath(); c.ellipse(0, -h * 1.1, h * 0.24, h * 0.14, 0, Math.PI, TAU); c.fill(); c.stroke();
    if (bs.flash > 0) { c.globalAlpha = Math.min(0.8, bs.flash * 6); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, -h * 0.45, w * 0.46, h * 0.4, 0, 0, TAU); c.fill(); c.globalAlpha = 1; }
    c.restore();
  }
  function drawCandy(c, k) {
    const q = pj(k.x, k.y, 14 + Math.sin(S.t * 6 + k.ph) * 3), s = q.s; c.fillStyle = 'rgba(0,0,0,0.25)'; const f = pj(k.x, k.y, 0); c.beginPath(); c.ellipse(f.x, f.y, 11 * s, 4 * s, 0, 0, TAU); c.fill();
    c.save(); c.translate(q.x, q.y); c.rotate(Math.sin(S.t * 5 + k.ph) * 0.3); const col = k.k === 'C' ? '#ffd23f' : PU[k.k].col, r = 13 * s;
    if (k.k === 'C') { c.fillStyle = col; c.strokeStyle = '#7a4a00'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, r * 0.7, 0, TAU); c.fill(); c.stroke(); c.beginPath(); c.moveTo(-r * 0.7, 0); c.lineTo(-r * 1.2, -r * 0.5); c.lineTo(-r * 1.2, r * 0.5); c.closePath(); c.moveTo(r * 0.7, 0); c.lineTo(r * 1.2, -r * 0.5); c.lineTo(r * 1.2, r * 0.5); c.closePath(); c.fill(); c.stroke(); c.restore(); return; }
    c.fillStyle = col; c.strokeStyle = '#2b0f4a'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-r * 1.2, 0); c.lineTo(-r * 1.9, -r * 0.7); c.lineTo(-r * 1.9, r * 0.7); c.closePath(); c.moveTo(r * 1.2, 0); c.lineTo(r * 1.9, -r * 0.7); c.lineTo(r * 1.9, r * 0.7); c.closePath(); c.fill(); c.stroke(); rr(c, -r * 1.25, -r * 0.95, r * 2.5, r * 1.9, r * 0.6); c.fill(); c.stroke(); PG.ui.text(c, k.k, 0, 1, { size: r * 1.35, color: '#fff', stroke: '#2b0f4a' }); c.restore();
  }
  function drawBall(c, b, idle) {
    const hop = Math.abs(Math.sin((b.hop || 0) * 5)) * 7; const f = pj(b.x, b.y, 0), q = pj(b.x, b.y, 10 + hop), s = q.s;
    for (let i = 0; i < b.trail.length; i++) { const t = b.trail[i], p = pj(t.x, t.y, 12); c.globalAlpha = i / b.trail.length * 0.4; c.fillStyle = pad.fire > 0 ? '#ff7b00' : '#ff9ad5'; c.beginPath(); c.arc(p.x, p.y, BR * p.s * (0.4 + i / b.trail.length * 0.5), 0, TAU); c.fill(); } c.globalAlpha = 1;
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(f.x, f.y, BR * s * 1.1, BR * s * 0.4, 0, 0, TAU); c.fill();
    if (pad.fire > 0) { const gl = c.createRadialGradient(q.x, q.y, 2, q.x, q.y, BR * s * 3); gl.addColorStop(0, 'rgba(255,200,60,0.8)'); gl.addColorStop(1, 'rgba(255,60,0,0)'); c.fillStyle = gl; c.beginPath(); c.arc(q.x, q.y, BR * s * 3, 0, TAU); c.fill(); }
    const g = c.createRadialGradient(q.x - BR * s * 0.35, q.y - BR * s * 0.4, 1, q.x, q.y, BR * s * 1.15); g.addColorStop(0, '#fff'); g.addColorStop(0.35, pad.fire > 0 ? '#ffb347' : '#ff9ad5'); g.addColorStop(1, pad.fire > 0 ? '#d94a00' : '#c2185b'); c.fillStyle = g; c.beginPath(); c.arc(q.x, q.y, BR * s * 1.15, 0, TAU); c.fill(); c.lineWidth = 2; c.strokeStyle = '#2b0f4a'; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 1.5; c.beginPath(); c.arc(q.x, q.y, BR * s * 0.8, 0.4 + S.t * 4, 1.6 + S.t * 4); c.stroke(); void idle;
  }
  function drawPaddle(c) {
    const f = pj(pad.x, PY, 0), s = f.s, w = pad.w * s, sq = 1 - Math.sin(pad.squash * Math.PI) * 0.12; c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(f.x, f.y + 2, w * 0.55, 9 * s, 0, 0, TAU); c.fill();
    c.save(); c.translate(f.x, f.y - 6 * s); c.scale(1, sq); c.lineWidth = Math.max(2, 3 * s); c.strokeStyle = '#2b0f4a'; c.lineJoin = 'round';
    c.fillStyle = pad.chili > 0 ? '#9b2226' : '#f4a261'; c.beginPath(); c.ellipse(0, 0, w * 0.52, 11 * s, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = pad.chili > 0 ? '#c1121f' : '#e76f51'; c.beginPath(); c.ellipse(0, -8 * s, w * 0.4, 7 * s, 0, 0, TAU); c.fill();
    const g = c.createLinearGradient(-w * 0.2, 0, w * 0.2, 0); g.addColorStop(0, '#ffb703'); g.addColorStop(1, '#e85d04'); c.fillStyle = g; c.beginPath(); c.moveTo(-w * 0.22, -6 * s); c.bezierCurveTo(-w * 0.22, -34 * s, w * 0.22, -34 * s, w * 0.22, -6 * s); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#e63946'; c.fillRect(-w * 0.22, -13 * s, w * 0.44, 5 * s); c.fillStyle = '#ffe066'; for (let i = -2; i <= 2; i++) c.fillRect(i * w * 0.08 - 2, -12 * s, 4 * s, 3 * s);
    c.fillStyle = '#fff'; c.beginPath(); c.arc(-w * 0.07, -20 * s, 3 * s, 0, TAU); c.arc(w * 0.07, -20 * s, 3 * s, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(-w * 0.06, -20 * s, 1.4 * s, 0, TAU); c.arc(w * 0.08, -20 * s, 1.4 * s, 0, TAU); c.fill();
    if (pad.laser > 0) { c.fillStyle = '#c77dff'; c.fillRect(-w * 0.36, -12 * s, 8 * s, 14 * s); c.fillRect(w * 0.36 - 8 * s, -12 * s, 8 * s, 14 * s); }
    if (pad.sticky > 0) { c.strokeStyle = '#8ecae6'; c.lineWidth = 3; c.globalAlpha = 0.7; c.beginPath(); c.ellipse(0, 0, w * 0.56, 13 * s, 0, 0, TAU); c.stroke(); c.globalAlpha = 1; }
    c.restore();
  }
  function drawWorld(c) {
    c.save(); drawBackdrop(c); if (!L) { c.restore(); return; } drawFloor(c);
    const items = []; for (const k of L.bricks) items.push({ y: k.y + k.h, f: () => drawPinata(c, k) }); if (L.boss) items.push({ y: L.boss.y + L.boss.h, f: () => drawBoss(c) });
    for (const k of candies) items.push({ y: k.y, f: () => drawCandy(c, k) }); for (const b of bombs) items.push({ y: b.y, f: () => { const q = pj(b.x, b.y, 16), s = q.s; c.fillStyle = 'rgba(0,0,0,0.3)'; const fq = pj(b.x, b.y, 0); c.beginPath(); c.ellipse(fq.x, fq.y, 10 * s, 4 * s, 0, 0, TAU); c.fill(); c.save(); c.translate(q.x, q.y); c.rotate(S.t * 6 + b.ph); c.fillStyle = '#d00000'; c.strokeStyle = '#2b0f4a'; c.lineWidth = 2; c.beginPath(); c.moveTo(-12 * s, 0); c.quadraticCurveTo(0, -14 * s, 14 * s, -2 * s); c.quadraticCurveTo(0, 10 * s, -12 * s, 0); c.fill(); c.stroke(); c.fillStyle = '#2d6a4f'; c.fillRect(-14 * s, -3 * s, 4 * s, 6 * s); c.restore(); } });
    for (const b of balls) items.push({ y: b.y, f: () => drawBall(c, b) }); items.push({ y: PY, f: () => drawPaddle(c) });
    for (const sh of shots) items.push({ y: sh.y, f: () => { const q = pj(sh.x, sh.y, 14), q2 = pj(sh.x, sh.y + 30, 14); c.strokeStyle = '#e0aaff'; c.lineWidth = 5 * q.s; c.lineCap = 'round'; c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(q2.x, q2.y); c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 2 * q.s; c.stroke(); } });
    items.sort((a, b) => a.y - b.y); items.forEach((it) => it.f());
    for (const q of parts) { const a = 1 - q.life / q.max; c.save(); c.globalAlpha = Math.max(0, a); c.translate(q.x, q.y); c.rotate(q.rot); c.fillStyle = q.col; c.fillRect(-q.w / 2, -q.h / 2, q.w, q.h); c.restore(); }
    c.restore();
  }

  /* ---------- UI ---------- */
  function drawHUD(c) {
    PG.ui.panel(c, 8, 6, W - 16, 44, { color: 'rgba(24,6,48,0.85)', stroke: '#ff4d8d', lineWidth: 3 });
    PG.ui.text(c, G.score.toLocaleString(), 26, 29, { size: 26, align: 'left', color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, 'LEVEL ' + G.level, W / 2, 20, { size: 18, color: '#fff' }); PG.ui.text(c, L.name, W / 2, 38, { size: 12, color: '#d9b8ff' });
    if (G.mult > 1) PG.ui.text(c, 'x' + G.mult, 260, 29, { size: 24, align: 'left', color: '#ff9f1c', stroke: '#3b2200', scale: 1 + Math.sin(S.t * 10) * 0.06 });
    for (let i = 0; i < Math.min(G.lives, 7); i++) { const x = W - 40 - i * 30; c.fillStyle = '#f4a261'; c.strokeStyle = '#2b0f4a'; c.lineWidth = 2; c.beginPath(); c.ellipse(x, 32, 13, 5, 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#e85d04'; c.beginPath(); c.moveTo(x - 6, 31); c.bezierCurveTo(x - 6, 17, x + 6, 17, x + 6, 31); c.fill(); c.stroke(); }
    let ty = 60; for (const k of ['wide', 'sticky', 'fire', 'laser', 'slow', 'chili']) { if (pad[k] > 0) { const code = { wide: 'W', sticky: 'S', fire: 'F', laser: 'L', slow: 'T', chili: 'P' }[k], info = PU[code], mx = { wide: 14, sticky: 14, fire: 9, laser: 10, slow: 9, chili: 9 }[k]; c.fillStyle = 'rgba(0,0,0,0.5)'; rr(c, 14, ty, 130, 20, 8); c.fill(); c.fillStyle = info.col; rr(c, 14, ty, Math.max(6, 130 * pad[k] / mx), 20, 8); c.fill(); PG.ui.text(c, info.n, 79, ty + 10, { size: 12, color: '#fff', stroke: '#000' }); ty += 24; } }
    if (L.boss && !L.boss.dead) { const bs = L.boss; c.fillStyle = 'rgba(0,0,0,0.55)'; rr(c, W / 2 - 160, 58, 320, 14, 7); c.fill(); c.fillStyle = '#ff4d6d'; rr(c, W / 2 - 160, 58, Math.max(6, 320 * bs.hp / bs.max), 14, 7); c.fill(); PG.ui.text(c, 'DON PIÑATA', W / 2, 65, { size: 11, color: '#fff', stroke: '#000' }); }
    if (state === 'ready' && !banner) PG.ui.text(c, S.auto ? '' : 'Click / SPACE to launch', W / 2, 520, { size: 18, color: '#fff', stroke: '#2b0f4a', alpha: 0.6 + 0.4 * Math.sin(S.t * 5) });
    if (banner) { const k = Math.min(1, banner.t * 2, (2 - banner.t) * 4); PG.ui.text(c, banner.s, W / 2, 290, { size: banner.s.length > 22 ? 36 : 48, color: banner.c, stroke: '#2b0f4a', shadow: 'rgba(0,0,0,0.5)', alpha: Math.max(0, k), scale: 0.8 + 0.2 * Math.max(0, k) }); }
    for (const t of texts) PG.ui.text(c, t.str, t.x, t.y, { size: t.size, color: t.col, stroke: '#2b0f4a', alpha: Math.max(0, 1 - t.t / 0.9) });
  }
  function drawTitle(c) {
    S.btn = {}; c.fillStyle = 'rgba(20,4,40,0.3)'; c.fillRect(0, 0, W, H);
    if (L) { drawPaddle(c); balls.forEach((b) => drawBall(c, b)); }
    PG.ui.text(c, 'PIÑATA', W / 2 - 10, 150, { size: 104, color: '#ff4d8d', stroke: '#2b0f4a', shadow: 'rgba(0,0,0,0.5)', rotate: -0.03 + Math.sin(S.t * 1.3) * 0.012 });
    PG.ui.text(c, 'PARTY', W / 2 + 120, 236, { size: 90, color: '#ffd23f', stroke: '#4a2a00', shadow: 'rgba(0,0,0,0.5)', rotate: 0.03 + Math.sin(S.t * 1.1) * 0.012 });
    PG.ui.text(c, 'Hit it till the candy comes out.', W / 2, 290, { size: 20, color: '#fff', stroke: '#2b0f4a' });
    const b = { x: W / 2 - 150, y: 330, w: 300, h: 64, label: 'LET\'S PARTY!', color: '#2fbf71', size: 30 }; S.btn.play = b; PG.ui.button(game, c, b);
    PG.ui.text(c, 'Mouse / touch / arrows to move.  Click or SPACE to launch.   BEST ' + S.hi.toLocaleString(), W / 2, 440, { size: 15, color: '#fff', stroke: '#2b0f4a' });
    for (const q of parts) { const a = 1 - q.life / q.max; c.save(); c.globalAlpha = Math.max(0, a); c.translate(q.x, q.y); c.rotate(q.rot); c.fillStyle = q.col; c.fillRect(-q.w / 2, -q.h / 2, q.w, q.h); c.restore(); }
  }
  function drawOver(c) {
    S.btn = {}; const k = Math.min(1, S.endT * 2); c.fillStyle = 'rgba(15,3,32,' + 0.82 * k + ')'; c.fillRect(0, 0, W, H);
    PG.ui.panel(c, W / 2 - 250, 60, 500, 400, { color: 'rgba(36,10,64,0.97)', stroke: '#ff4d8d', lineWidth: 4 }); PG.ui.text(c, 'PARTY OVER', W / 2, 114, { size: 52, color: '#ff8fa3', stroke: '#2b0f4a' });
    PG.ui.text(c, 'The piñatas will remember this.', W / 2, 152, { size: 15, color: '#d9b8ff' }); PG.ui.text(c, G.score.toLocaleString(), W / 2, 228, { size: 70, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, 'reached level ' + G.level + (S.newHi ? '   NEW BEST!' : ''), W / 2, 274, { size: 16, color: '#d9b8ff' });
    PG.ui.text(c, '"' + rankOf(G.score) + '"', W / 2, 322, { size: 32, color: '#9bf6a0', stroke: '#10331a' }); PG.ui.text(c, 'BEST ' + S.hi.toLocaleString(), W / 2, 364, { size: 18, color: '#ffe066' });
    const b = { x: W / 2 - 120, y: 392, w: 240, h: 54, label: 'AGAIN!', color: '#2fbf71', size: 28 }; S.btn.again = b; PG.ui.button(game, c, b);
  }
  function drawUI(c) { if (S.mode === 'title') drawTitle(c); else if (S.mode === 'play' && L) drawHUD(c); else if (S.mode === 'over') { drawHUD(c); drawOver(c); } }
  window.__pp = { S: S, G: G, L: () => L, balls: () => balls, setAuto: (v) => { S.auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
