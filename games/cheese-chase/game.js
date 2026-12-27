/* CHEESE CHASE - PreGames
 * You are Squeaky, a mouse with a cheese addiction. Eat every crumb in the factory maze. Four cats hunt you, each with
 * its own personality. Mega Cheese makes you huge and the cats scared - eat them for combo points. Every level is a new maze.
 * Move: arrows / WASD / swipe.
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU, rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'cheese-chase', title: 'Cheese Chase', width: W, height: H, bg: '#1a0f26' });
  const audio = game.audio, input = game.input, fx = game.fx;
  const COLS = 19, ROWS = 21, T = 34, BW = COLS * T, BH = ROWS * T, TOP = 96, BOT = 512, TUN = 5, WALLH = 16;
  const sOf = (wy) => 1 / (1 + (1 - wy / BH) * 0.85), S0 = sOf(0);
  const gy = (wy) => TOP + (BOT - TOP) * (sOf(wy) - S0) / (1 - S0);
  const P3 = (wx, wy, h) => { const s = sOf(wy); return [W / 2 + (wx - BW / 2) * s, gy(wy) - (h || 0) * s * 0.95]; };
  const DIRS = [[0, -1], [-1, 0], [0, 1], [1, 0]];
  const RANKS = [[0, 'Crumb Nibbler'], [3000, 'Pantry Prowler'], [8000, 'Cheese Thief'], [16000, 'Whisker Dodger'], [28000, 'Cat Teaser'], [45000, 'Fromage Fugitive'], [70000, 'Grand Cheese Master']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };
  const LVNAMES = ['Cheddar Cellar', 'Swiss Slums', 'Gouda Gulch', 'Brie Basement', 'Parmesan Palace', 'Nacho Nightmare', 'Fondue Fortress', 'Mozzarella Mines', 'Camembert Catacombs', 'The Final Fromage'];
  const PAL = [['#f2b632', '#fff0a8', '#c98a14'], ['#f7e08a', '#fffbd0', '#cfb24d'], ['#e8913c', '#ffd2a0', '#b5651a'], ['#f3e9d2', '#ffffff', '#c9b88f'], ['#e0b060', '#ffe6b0', '#a8782e'], ['#e86a2a', '#ffb98a', '#a8400f']];
  const CATS = [{ n: 'Whiskers', col: '#e63946', corner: [17, -3] }, { n: 'Mittens', col: '#ff8fc7', corner: [1, -3] }, { n: 'Sir Fluffington', col: '#3ec9e8', corner: [18, 23] }, { n: 'Lasagna', col: '#ff9f1c', corner: [0, 23] }];
  const QUIPS = ['MEOW-CH!', 'FUR REAL?', 'PURR-FECT!', 'CAT-ASTROPHE!', 'HISS-TORY!'];
  const SONG = (function () {
    const ch = [[45, 48, 52], [41, 45, 48], [43, 47, 50], [40, 44, 47]], bass = [], arp = [], lead = [], r = PG.seeded(9), sc = [69, 72, 74, 76, 79];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 4 === 0 ? c[0] : i % 4 === 2 ? c[0] + 12 : 0); arp.push(i % 2 === 1 ? c[(i >> 1) % 3] + 24 : 0); lead.push(i % 4 === 0 && r() < 0.7 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 150, bass: bass, arp: arp, lead: lead, leadType: 'triangle', drums: 'k.h.k.h.k.h.khh.' };
  })();

  const S = { mode: 'title', t: 0, btn: {}, hi: PG.save.get('cc-hi', 0), auto: /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : ''), started: false, score: 0, lives: 3, level: 1, endT: 0, demo: true, sx: 0, sy: 0 };
  let g = [], dots = [], dotsLeft = 0, M = null, cats = [], texts = [], parts = [], ann = null, G = null, bonus = null;
  function say(s, col, t, size) { ann = { s: s, c: col || '#fff', t: t || 1.5, max: t || 1.5, size: size || 54 }; }
  function ptext(s, x, y, col, size) { texts.push({ s: s, x: x, y: y, c: col || '#fff', size: size || 20, t: 0 }); }
  function puff(x, y, n, col, spd) { for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(30, spd || 150); parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, g: 200, life: 0, max: rand(0.3, 0.8), col: col, r: rand(1.5, 4) }); } }

  /* ---------- maze generation ---------- */
  function genMaze(level) {
    const rng = PG.seeded(100 + level * 13), HC = [1, 3, 5, 7, 9]; g = []; for (let r = 0; r < ROWS; r++) { g.push([]); for (let c = 0; c < COLS; c++) g[r].push(1); }
    const excl = (r, c) => r >= 9 && r <= 11 && c >= 7 && c <= 11, inHalf = (r, c) => r >= 1 && r <= 19 && r % 2 === 1 && c >= 1 && c <= 9 && c % 2 === 1 && !excl(r, c);
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const st = [[1, 9]]; g[1][9] = 0; while (st.length) { const [r, c] = st[st.length - 1], opts = shuffle([[-2, 0], [2, 0], [0, -2], [0, 2]]).filter((d) => inHalf(r + d[0], c + d[1]) && g[r + d[0]][c + d[1]] === 1); if (!opts.length) { st.pop(); continue; } const d = opts[0]; g[r + d[0] / 2][c + d[1] / 2] = 0; g[r + d[0]][c + d[1]] = 0; st.push([r + d[0], c + d[1]]); }
    const links = []; for (const c0 of HC) for (let r = 1; r <= 19; r += 2) { if (inHalf(r, c0) && inHalf(r, c0 + 2)) links.push([r, c0 + 1]); if (inHalf(r, c0) && inHalf(r + 2, c0)) links.push([r + 1, c0]); }
    for (const l of links) if (g[l[0]][l[1]] === 1 && rng() < 0.3) g[l[0]][l[1]] = 0;
    const open = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS && g[r][c] === 0;
    for (const c0 of HC) for (let r = 1; r <= 19; r += 2) { if (!inHalf(r, c0)) continue; let n = 0; for (const d of DIRS) if (open(r + d[1], c0 + d[0])) n++; if (n <= 1 && rng() < 0.85) { const cand = links.filter((l) => g[l[0]][l[1]] === 1 && (Math.abs(l[0] - r) + Math.abs(l[1] - c0)) === 1); if (cand.length) { const l = cand[Math.floor(rng() * cand.length)]; g[l[0]][l[1]] = 0; } } }
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < 9; c++) g[r][COLS - 1 - c] = g[r][c];
    for (let r = 9; r <= 11; r++) for (let c = 7; c <= 11; c++) g[r][c] = 2; g[8][9] = 3; g[TUN][0] = 0; g[TUN][COLS - 1] = 0;
    for (let c = 6; c <= 12; c++) { g[8][c] = c === 9 ? 3 : 1; g[12][c] = 1; } for (let r = 8; r <= 12; r++) { g[r][6] = 1; g[r][12] = 1; }
    g[7][9] = 0; g[13][9] = 0; g[17][9] = 0; g[TUN][1] = 0; g[TUN][COLS - 2] = 0;
    dots = []; dotsLeft = 0; for (let r = 0; r < ROWS; r++) { dots.push([]); for (let c = 0; c < COLS; c++) { let v = 0; if (g[r][c] === 0 && !(r === 17 && c === 9) && !(r === TUN && (c === 0 || c === COLS - 1)) && !(r === 7 && c === 9)) { v = 1; dotsLeft++; } dots[r].push(v); } }
    for (const p of [[1, 1], [1, 17], [19, 1], [19, 17]]) if (dots[p[0]][p[1]] === 1) dots[p[0]][p[1]] = 2;
  }
  const solid = (c, r) => (c < 0 || c >= COLS) ? r !== TUN : r < 0 || r >= ROWS || g[r][c] === 1;
  function canWalk(c, r, ent) { c = Math.round(c); r = Math.round(r); if (c < 0 || c >= COLS) return r === TUN && c >= -1 && c <= COLS; if (r < 0 || r >= ROWS) return false; const v = g[r][c]; if (v === 1) return false; if (v === 0) return true; return !!(ent && ent.house); }

  /* ---------- game setup ---------- */
  function newMouse() { return { x: 9, y: 17, dx: 0, dy: 0, wx: 0, wy: 0, face: 1, mega: 0, anim: 0, dead: 0, eat: 0 }; }
  function newCat(i) { const sp = [[9, 7], [8, 10], [9, 10], [10, 10]][i]; return { i: i, x: sp[0], y: sp[1], dx: i === 0 ? -1 : 0, dy: 0, st: i === 0 ? 'out' : 'house', sc: false, script: null, rev: false, spot: [9 - 1 + (i > 0 ? i - 1 : 0), 10], anim: rand(0, 5), flash: 0 }; }
  function startLevel(lv) {
    genMaze(lv); M = newMouse(); cats = [0, 1, 2, 3].map(newCat); G = { t: 0, phase: 0, phaseT: 0, scatter: true, fright: 0, chain: 0, eaten: 0, idle: 0, flashT: 0, invinc: S.demo, fruitT: 0, fruits: 0 }; bonus = null; texts = []; parts = []; if (lv < 4) { /* gentler start */ }
    S.mode = S.demo ? 'play' : 'ready'; G.readyT = 2.4; if (!S.demo) say(LVNAMES[(lv - 1) % LVNAMES.length], '#ffe066', 2.2, 44);
  }
  function startRun() { S.demo = false; S.score = 0; S.lives = 3; S.level = 1; S.nextLife = 10000; S.started || (S.started = true, game.report('start')); audio.music.start(SONG); startLevel(1); }
  function gameOver() { S.mode = 'over'; S.endT = 0; if (S.score > S.hi) { S.hi = S.score; PG.save.set('cc-hi', S.hi); S.newHi = true; } else S.newHi = false; audio.music.stop(); game.report('gameover', { score: S.score, best: S.hi, level: S.level }); }
  const scatterTimes = () => (S.level < 3 ? [7, 20, 7, 20, 5, 20, 5, 1e9] : [5, 20, 5, 20, 4, 25, 3, 1e9]);
  const catSpeed = (c) => { if (c.st === 'eaten') return 9; if (S.catK && c.st === 'out' && !c.sc) return S.catK; if (c.sc) return 2.9; if (c.y === TUN && (c.x < 3 || c.x > COLS - 4)) return 2.6; return Math.min(5.5, 3.95 + 0.13 * S.level); };
  const mouseSpeed = () => 5.8 + (M.mega > 0 ? 0.4 : 0);

  /* ---------- movement ---------- */
  function advance(e, dist, decide) {
    let guard = 0;
    while (dist > 1e-6 && guard++ < 10) {
      const atC = Math.abs(e.x - Math.round(e.x)) < 1e-4 && Math.abs(e.y - Math.round(e.y)) < 1e-4;
      if (atC) { e.x = Math.round(e.x); e.y = Math.round(e.y); decide(e); if (!e.dx && !e.dy) return; }
      let d; if (e.dx > 0) d = Math.floor(e.x + 1e-4) + 1 - e.x; else if (e.dx < 0) d = e.x - (Math.ceil(e.x - 1e-4) - 1); else if (e.dy > 0) d = Math.floor(e.y + 1e-4) + 1 - e.y; else d = e.y - (Math.ceil(e.y - 1e-4) - 1);
      const m = Math.min(d, dist); e.x += e.dx * m; e.y += e.dy * m; dist -= m; if (e.x < -1 - 1e-4) e.x = COLS; else if (e.x > COLS + 1e-4) e.x = -1;
    }
  }
  function mouseDecide(m) {
    const w = G.want; if (w && canWalk(m.x + w[0], m.y + w[1], null)) { m.dx = w[0]; m.dy = w[1]; } else if (!canWalk(m.x + m.dx, m.y + m.dy, null)) { m.dx = 0; m.dy = 0; }
    if (m.dx) m.face = m.dx;
  }
  function targetOf(c) {
    if (c.st === 'eaten') return [9, 8]; if (c.sc) return null; const k = CATS[c.i];
    if (G.scatter) return k.corner; const mx = Math.round(M.x), my = Math.round(M.y);
    if (c.i === 0) return [mx, my]; if (c.i === 1) return [mx + M.dx * 4, my + M.dy * 4];
    if (c.i === 2) { const w = cats[0], ax = mx + M.dx * 2, ay = my + M.dy * 2; return [ax * 2 - Math.round(w.x), ay * 2 - Math.round(w.y)]; }
    return Math.hypot(mx - c.x, my - c.y) > 8 ? [mx, my] : k.corner;
  }
  function catDecide(c) {
    const tgt = targetOf(c), allowHouse = c.st === 'eaten', ent = { house: allowHouse }; let opts = [];
    for (const d of DIRS) { if (d[0] === -c.dx && d[1] === -c.dy && !(c.dx === 0 && c.dy === 0)) continue; if (canWalk(c.x + d[0], c.y + d[1], ent)) opts.push(d); }
    if (c.rev) { c.rev = false; if (canWalk(c.x - c.dx, c.y - c.dy, ent)) { c.dx = -c.dx; c.dy = -c.dy; return; } }
    if (!opts.length) { c.dx = -c.dx; c.dy = -c.dy; return; }
    if (!tgt) { const d = pick(opts); c.dx = d[0]; c.dy = d[1]; return; }
    let best = opts[0], bd = 1e9; for (const d of opts) { const dd = (c.x + d[0] - tgt[0]) ** 2 + (c.y + d[1] - tgt[1]) ** 2; if (dd < bd) { bd = dd; best = d; } } c.dx = best[0]; c.dy = best[1];
  }
  function runScript(c, dt) {
    const w = c.script[0], dx = w[0] - c.x, dy = w[1] - c.y, d = Math.hypot(dx, dy), sp = 3.4 * dt; if (d <= sp) { c.x = w[0]; c.y = w[1]; c.script.shift(); if (!c.script.length) { c.script = null; if (c.st === 'leaving') { c.st = 'out'; c.dx = Math.random() < 0.5 ? -1 : 1; c.dy = 0; } else if (c.st === 'revive') { c.st = 'leaving'; c.sc = false; c.script = [[9, 9], [9, 8], [9, 7]]; } } } else { c.x += dx / d * sp; c.y += dy / d * sp; }
  }
  function releaseCheck(dt) {
    G.idle += dt; const th = [0, 15, 45, 90].map((v) => Math.max(0, v - S.level * 3)); const wait = Math.max(1.5, 4.5 - 0.3 * S.level);
    for (const c of cats) { if (c.st !== 'house') continue; if (G.eaten >= th[c.i] || G.idle > wait * c.i) { c.st = 'leaving'; c.script = [[9, 10], [9, 9], [9, 8], [9, 7]]; G.idle = 0; break; } }
  }

  /* ---------- bot ---------- */
  const NB = (x, y, d) => { let nx = x + d[0]; if (nx < -1) nx = COLS; else if (nx > COLS) nx = -1; return [nx, y + d[1]]; };
  function botWant(mx, my) {
    const K = (x, y) => y * 100 + x;
    const danger = cats.filter((c) => (c.st === 'out' || c.st === 'leaving') && !c.sc), scared = cats.filter((c) => c.st === 'out' && c.sc && G.fright > 2);
    const cd = new Map(); let fr = []; for (const c of danger) { const tx = c.dx > 0 ? Math.ceil(c.x - 1e-3) : c.dx < 0 ? Math.floor(c.x + 1e-3) : Math.round(c.x), ty = c.dy > 0 ? Math.ceil(c.y - 1e-3) : c.dy < 0 ? Math.floor(c.y + 1e-3) : Math.round(c.y); for (const t of [[Math.round(c.x), Math.round(c.y)], [tx, ty]]) { const k = K(t[0], t[1]); if (!cd.has(k)) { cd.set(k, 0); fr.push(t); } } }
    for (let d = 1; d < 26 && fr.length; d++) { const nf = []; for (const p of fr) for (const e of DIRS) { const [nx, ny] = NB(p[0], p[1], e), k = K(nx, ny); if (cd.has(k) || !canWalk(nx, ny, { house: true })) continue; cd.set(k, d); nf.push([nx, ny]); } fr = nf; }
    const search = (pred) => { const seen = new Map(), q = []; seen.set(K(mx, my), 0);
      for (const d of DIRS) { const [nx, ny] = NB(mx, my, d); if (!canWalk(nx, ny, null)) continue; const k = K(nx, ny); if ((cd.get(k) === undefined ? 99 : cd.get(k)) <= 2) continue; seen.set(k, 1); q.push([nx, ny, d, 1]); }
      let head = 0; while (head < q.length) { const [x, y, d0, dist] = q[head++]; if (x >= 0 && x < COLS && pred(x, y, dist)) return d0; if (dist > 120) continue; for (const e of DIRS) { const [nx, ny] = NB(x, y, e), kk = K(nx, ny); if (seen.has(kk) || !canWalk(nx, ny, null)) continue; const c0 = cd.get(kk) === undefined ? 99 : cd.get(kk); if (dist + 1 + 1.5 >= c0) continue; seen.set(kk, dist + 1); q.push([nx, ny, d0, dist + 1]); } } return null; };
    const nearD = danger.some((c) => Math.abs(c.x - M.x) + Math.abs(c.y - M.y) < 9);
    let found = null; if (scared.length) found = search((x, y, dist) => scared.some((s2) => Math.round(s2.x) === x && Math.round(s2.y) === y) && dist < G.fright * 4);
    if (!found && nearD && M.mega <= 0) found = search((x, y) => dots[y][x] === 2);
    if (!found) found = search((x, y) => dots[y][x] > 0);
    if (found) return found;
    let best = null, bs = -1e9; for (const d of DIRS) { const nx = mx + d[0], ny = my + d[1]; if (!canWalk(nx, ny, null)) continue; const c0 = cd.get(K(nx, ny)) === undefined ? 99 : cd.get(K(nx, ny)); let room = 0; const sn = new Set([K(mx, my), K(nx, ny)]); let f2 = [[nx, ny]]; for (let k = 0; k < 4; k++) { const nf = []; for (const p of f2) for (const e of DIRS) { const a2 = p[0] + e[0], b2 = p[1] + e[1], kk = K(a2, b2); if (!sn.has(kk) && canWalk(a2, b2, null)) { sn.add(kk); nf.push([a2, b2]); room++; } } f2 = nf; } const sc = c0 * 3 + room; if (sc > bs) { bs = sc; best = d; } }
    return best;
  }

  /* ---------- update ---------- */
  function killMouse() { if (G.invinc) return; S.mode = 'dying'; G.deadT = 0; audio.sfx('lose'); audio.music.stop(); fx.shake(10); puff(...scr(M.x, M.y, 12), 20, '#ccc', 200); }
  function eatTile() {
    const c = Math.round(M.x), r = Math.round(M.y); if (c < 0 || c >= COLS || Math.abs(M.x - c) > 0.45 || Math.abs(M.y - r) > 0.45) return; const v = dots[r][c]; if (!v) return;
    dots[r][c] = 0; dotsLeft--; G.eaten++; G.idle = 0; M.eat = 0.12; S.score += v === 2 ? 50 : 10; audio.sfx('tick', G.eaten % 2 ? 1.0 : 1.35);
    if (v === 2) { audio.sfx('powerup'); M.mega = Math.max(2.5, 7 - 0.5 * S.level); G.fright = M.mega; G.chain = 0; for (const k of cats) if (k.st === 'out' || k.st === 'leaving' || k.st === 'house') { if (k.st === 'out') { k.rev = true; } k.sc = true; } say('MEGA CHEESE!', '#ffe066', 1, 42); fx.shake(5); const p = scr(c, r, 0); puff(p[0], p[1], 24, '#ffe066', 220); }
    if (G.eaten === 40 || G.eaten === 110) { bonus = { x: 9, y: 13, t: 9, kind: Math.min(5, (S.level - 1) % 6) }; }
    if (S.score >= S.nextLife && !S.demo) { S.nextLife += 10000; S.lives++; ptext('1UP!', ...scr(M.x, M.y, 40), '#9bf6a0', 28); audio.sfx('win'); }
    if (dotsLeft <= 0) { S.mode = 'clear'; G.clearT = 0; audio.sfx('win'); audio.music.stop(); S.score += 500 + 100 * S.level; }
  }
  function updatePlay(dt) {
    G.t += dt; M.anim += dt * 10; M.eat = Math.max(0, M.eat - dt);
    if (S.auto || S.demo) {
      const step = mouseSpeed() * dt; let ox = null, oy = null; if (!M.dx && !M.dy) { ox = Math.round(M.x); oy = Math.round(M.y); } else { let d; if (M.dx > 0) d = Math.floor(M.x + 1e-4) + 1 - M.x; else if (M.dx < 0) d = M.x - (Math.ceil(M.x - 1e-4) - 1); else if (M.dy > 0) d = Math.floor(M.y + 1e-4) + 1 - M.y; else d = M.y - (Math.ceil(M.y - 1e-4) - 1); if (d <= step + 1e-6) { ox = Math.round(M.x + M.dx * d); oy = Math.round(M.y + M.dy * d); } }
      if (ox !== null) { const d = botWant(ox, oy); if (d) G.want = d; } else if (cats.some((k) => (k.st === 'out' || k.st === 'leaving') && !k.sc && Math.abs(k.x - M.x) + Math.abs(k.y - M.y) < 4.5)) { const d = botWant(Math.round(M.x), Math.round(M.y)); if (d && d[0] === -M.dx && d[1] === -M.dy) G.want = d; }
    }
    else readInput();
    if (G.want && (G.want[0] === -M.dx && G.want[1] === -M.dy) && (M.dx || M.dy) && canWalk(M.x + G.want[0], M.y + G.want[1], null)) { M.dx = G.want[0]; M.dy = G.want[1]; M.face = M.dx || M.face; }
    advance(M, mouseSpeed() * dt, mouseDecide); eatTile(); if (S.mode === 'clear' || S.mode === 'dying') return;
    if (M.mega > 0) { M.mega -= dt; G.fright = M.mega; if (M.mega <= 0) { for (const k of cats) k.sc = false; } }
    if (G.fright <= 0 || M.mega <= 0) { G.phaseT += dt; const ts = scatterTimes(); if (G.phaseT >= ts[Math.min(G.phase, ts.length - 1)]) { G.phase++; G.phaseT = 0; G.scatter = !G.scatter; for (const k of cats) if (k.st === 'out') k.rev = true; } }
    releaseCheck(dt);
    for (const c of cats) {
      c.anim += dt * 8;
      if (c.script) { runScript(c, dt); } else if (c.st === 'house') { c.y = 10 + Math.sin(S.t * 5 + c.i) * 0.15; c.x = [9, 8, 9, 10][c.i]; }
      else if (c.st === 'out' || c.st === 'eaten') { advance(c, catSpeed(c) * dt, catDecide); if (c.st === 'eaten' && Math.abs(c.x - 9) < 0.05 && Math.abs(c.y - 8) < 0.05) { c.st = 'revive'; c.x = 9; c.y = 8; c.dx = c.dy = 0; c.script = [[9, 9], [9, 10], [9, 9], [9, 8]]; c.sc = false; } }
      if (c.st === 'revive' && !c.script) { c.st = 'leaving'; c.script = [[9, 8], [9, 7]]; }
      if (c.st === 'out' || c.st === 'leaving') { if (Math.hypot(c.x - M.x, c.y - M.y) < 0.62) { if (c.sc) { c.st = 'eaten'; c.sc = false; c.script = null; G.chain++; const pts = 200 * (1 << (G.chain - 1)); S.score += pts; ptext(pts + ' ' + pick(QUIPS), ...scr(c.x, c.y, 40), '#7be0ff', 22); audio.sfx('chime', 3 + G.chain * 2); audio.sfx('boing'); fx.shake(6); const p = scr(c.x, c.y, 10); puff(p[0], p[1], 18, CATS[c.i].col, 200); } else { killMouse(); return; } } }
    }
    if (bonus) { bonus.t -= dt; if (bonus.t <= 0) bonus = null; else if (Math.hypot(bonus.x - M.x, bonus.y - M.y) < 0.6) { const pts = 500 + 200 * S.level; S.score += pts; ptext('+' + pts + ' YUM!', ...scr(bonus.x, bonus.y, 40), '#ffe066', 22); audio.sfx('coin'); bonus = null; } }
  }
  function readInput() {
    const k = input, p = k.pointer; let d = null; if (k.pressed('ArrowUp', 'KeyW')) d = DIRS[0]; else if (k.pressed('ArrowLeft', 'KeyA')) d = DIRS[1]; else if (k.pressed('ArrowDown', 'KeyS')) d = DIRS[2]; else if (k.pressed('ArrowRight', 'KeyD')) d = DIRS[3];
    if (p.pressed) { S.sx = p.x; S.sy = p.y; } if (p.down) { const dx = p.x - S.sx, dy = p.y - S.sy; if (Math.hypot(dx, dy) > 24) { d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? DIRS[3] : DIRS[1]) : (dy > 0 ? DIRS[2] : DIRS[0]); S.sx = p.x; S.sy = p.y; } }
    if (d) G.want = d;
  }
  const scene = {
    enter() { }, update(dt) {
      S.t += dt; for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life += dt; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.life > q.max) parts.splice(i, 1); }
      for (let i = texts.length - 1; i >= 0; i--) { texts[i].t += dt; texts[i].y -= 30 * dt; if (texts[i].t > 1.2) texts.splice(i, 1); } if (ann) { ann.t -= dt; if (ann.t <= 0) ann = null; }
      if (S.mode === 'title') {
        if (!G) startLevel(1); S.mode = 'title'; updatePlay(dt); if (S.mode !== 'title') { S.mode = 'title'; } if (G && (dotsLeft <= 5 || false)) startLevel(1 + Math.floor(S.t / 40) % 5); S.mode = 'title';
        if (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.play || {}) || (S.auto && S.t > 0.3)) { audio.unlock(); audio.sfx('click'); startRun(); } return;
      }
      if (S.mode === 'ready') { G.readyT -= dt; if (G.readyT <= 0) { S.mode = 'play'; say('GO!', '#9bf6a0', 0.7, 54); } return; }
      if (S.mode === 'play') { updatePlay(dt); return; }
      if (S.mode === 'dying') { G.deadT += dt; if (G.deadT > 1.6) { S.lives--; if (S.lives <= 0) gameOver(); else { const keep = dots; M = newMouse(); cats = [0, 1, 2, 3].map(newCat); G.want = null; G.fright = 0; G.scatter = true; G.phase = 0; G.phaseT = 0; G.idle = 0; bonus = null; S.mode = 'ready'; G.readyT = 1.8; audio.music.start(SONG); } } return; }
      if (S.mode === 'clear') { G.clearT += dt; if (G.clearT > 2.4) { S.level++; startLevel(S.level); audio.music.start(SONG); } return; }
      if (S.mode === 'over') { S.endT += dt; if (S.endT > 0.8 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.again || {}) || S.auto)) { audio.sfx('click'); startRun(); } }
    }, draw(c) { drawWorld(c); }, drawUI(c) { drawUI(c); }
  };
  const scr = (x, y, h) => P3((x + 0.5) * T, (y + 0.5) * T, h || 0);

  /* ---------- drawing ---------- */
  const OUT = '#1d0f2a';
  function poly(c, pts, fill, stroke) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); } }
  function drawWall(c, r, col, pal) {
    const x0 = col * T, x1 = x0 + T, y0 = r * T, y1 = y0 + T, H2 = WALLH, haze = 1 - sOf(y0) * 0.3;
    const top = [P3(x0, y0, H2), P3(x1, y0, H2), P3(x1, y1, H2), P3(x0, y1, H2)];
    if (r + 1 >= ROWS || g[r + 1][col] !== 1) { poly(c, [P3(x0, y1, 0), P3(x1, y1, 0), P3(x1, y1, H2), P3(x0, y1, H2)], pal[0], 'rgba(60,30,0,0.5)'); const a = P3(x0 + T * 0.3, y1, H2 * 0.5), s = sOf(y1); c.fillStyle = pal[2]; c.beginPath(); c.ellipse(a[0], a[1], 3.2 * s, 2.2 * s, 0, 0, TAU); c.fill(); const b2 = P3(x0 + T * 0.7, y1, H2 * 0.4); c.beginPath(); c.ellipse(b2[0], b2[1], 2.2 * s, 1.6 * s, 0, 0, TAU); c.fill(); }
    const cx = (x0 + x1) / 2; if (cx < BW / 2 - 1 && col + 1 < COLS && g[r][col + 1] !== 1) poly(c, [P3(x1, y0, 0), P3(x1, y1, 0), P3(x1, y1, H2), P3(x1, y0, H2)], pal[2], 'rgba(60,30,0,0.5)');
    if (cx > BW / 2 + 1 && col > 0 && g[r][col - 1] !== 1) poly(c, [P3(x0, y0, 0), P3(x0, y1, 0), P3(x0, y1, H2), P3(x0, y0, H2)], pal[2], 'rgba(60,30,0,0.5)');
    poly(c, top, pal[1], 'rgba(90,50,0,0.45)');
  }
  function drawMouse(c, x, y, s) {
    const m = M, big = m.mega > 0 ? 1.35 : 1, dead = S.mode === 'dying'; c.save(); c.translate(x, y); c.scale(s * big, s * big); c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(0, 0, 13, 5, 0, 0, TAU); c.fill();
    if (dead) { const k = Math.min(1, G.deadT / 1.2); c.rotate(k * 12); c.scale(1 - k * 0.9, 1 - k * 0.9); c.globalAlpha = 1 - k * 0.5; } c.scale(m.face || 1, 1); c.lineWidth = 2.2; c.strokeStyle = OUT; c.lineJoin = 'round';
    if (m.mega > 0) { c.fillStyle = 'rgba(255,230,100,' + (0.25 + 0.15 * Math.sin(S.t * 12)) + ')'; c.beginPath(); c.arc(0, -16, 24, 0, TAU); c.fill(); }
    c.strokeStyle = '#e8a0b0'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-12, -8); c.quadraticCurveTo(-24, -4 + Math.sin(S.t * 10) * 3, -22, -16); c.stroke(); c.strokeStyle = OUT; c.lineWidth = 2.2;
    const bob = (m.dx || m.dy) && !dead ? Math.abs(Math.sin(m.anim)) * 2 : 0; c.translate(0, -bob);
    c.fillStyle = '#b9b3c8'; c.beginPath(); c.ellipse(0, -11, 13, 11, 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#d9d4e6'; c.beginPath(); c.ellipse(1, -8, 8, 6, 0, 0, TAU); c.fill();
    c.fillStyle = '#b9b3c8'; c.beginPath(); c.ellipse(9, -17, 8, 7, 0, 0, TAU); c.fill(); c.stroke(); for (const e of [[3, -26], [11, -27]]) { c.fillStyle = '#b9b3c8'; c.beginPath(); c.ellipse(e[0], e[1], 5.5, 6.5, 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#ffb3c7'; c.beginPath(); c.ellipse(e[0], e[1], 3, 4, 0, 0, TAU); c.fill(); }
    c.fillStyle = '#ff8fab'; c.beginPath(); c.arc(16, -17, 2.2, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(11, -19, 2.8, 0, TAU); c.fill(); c.fillStyle = OUT; c.beginPath(); c.arc(12, -19, 1.4, 0, TAU); c.fill(); c.lineWidth = 1; c.beginPath(); c.moveTo(14, -16); c.lineTo(22, -18); c.moveTo(14, -15); c.lineTo(22, -13); c.stroke(); if (m.eat > 0) { c.fillStyle = '#ffe066'; c.fillRect(17, -14, 3, 2); }
    c.restore();
  }
  function drawCat(c, k, x, y, s) {
    const col = k.sc ? (G.fright < 2 && Math.floor(S.t * 8) % 2 ? '#fff' : '#4b6cff') : CATS[k.i].col, eyes = k.st === 'eaten'; c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(0, 0, 13, 5, 0, 0, TAU); c.fill(); if (k.sc) c.translate(rand(-0.8, 0.8), 0);
    c.lineWidth = 2.2; c.strokeStyle = OUT; c.lineJoin = 'round'; const bob = Math.abs(Math.sin(k.anim)) * 1.5; c.translate(0, -bob);
    if (!eyes) { c.fillStyle = col; c.beginPath(); c.moveTo(-13, -4); c.lineTo(-13, -16); c.quadraticCurveTo(-13, -30, 0, -30); c.quadraticCurveTo(13, -30, 13, -16); c.lineTo(13, -4); for (let i = 0; i < 4; i++) c.lineTo(13 - i * 6.5 - 3.25, -4 + (i % 2 ? 0 : 4)); c.closePath(); c.fill(); c.stroke(); c.fillStyle = col; for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(sd * 12, -24); c.lineTo(sd * 10, -36); c.lineTo(sd * 3, -29); c.closePath(); c.fill(); c.stroke(); c.fillStyle = k.sc ? '#99b' : '#ffd0e0'; c.beginPath(); c.moveTo(sd * 10, -27); c.lineTo(sd * 9, -33); c.lineTo(sd * 5, -29); c.closePath(); c.fill(); c.fillStyle = col; } c.strokeStyle = k.sc ? '#fff' : 'rgba(0,0,0,0.35)'; c.lineWidth = 1.4; for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(sd * 8, -14); c.lineTo(sd * 18, -16); c.moveTo(sd * 8, -12); c.lineTo(sd * 18, -10); c.stroke(); } c.strokeStyle = OUT; }
    const ex = (k.dx || 0) * 2, ey = (k.dy || 0) * 1.5; for (const sd of [-1, 1]) { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(sd * 5.5, -20, k.sc ? 3.8 : 4, k.sc ? 4.6 : 5, 0, 0, TAU); c.fill(); if (!eyes || true) c.stroke(); c.fillStyle = k.sc ? OUT : '#111'; c.beginPath(); c.arc(sd * 5.5 + ex, -20 + ey, k.sc ? 1.4 : 2.2, 0, TAU); c.fill(); }
    if (!eyes) { if (k.sc) { c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-7, -10); for (let i = 1; i < 5; i++) c.lineTo(-7 + i * 3.5, -10 + (i % 2 ? -2.5 : 0)); c.stroke(); } else { c.fillStyle = '#ff6b8a'; c.beginPath(); c.arc(0, -14, 2, 0, TAU); c.fill(); } }
    c.restore();
  }
  function drawFruit(c, b) { const p = scr(b.x, b.y, 0), s = sOf((b.y + 0.5) * T), f = Math.sin(S.t * 4) * 2; c.save(); c.translate(p[0], p[1] - 8 * s + f); c.scale(s, s); c.lineWidth = 2; c.strokeStyle = OUT; c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(-12, 4); c.lineTo(12, 4); c.lineTo(0, -16); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#e63946'; for (const q of [[-3, -3], [4, 0], [0, -9]]) { c.beginPath(); c.arc(q[0], q[1], 2.6, 0, TAU); c.fill(); } c.restore(); }
  function drawBackdrop(c) {
    let gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#3a1a4a'); gr.addColorStop(0.3, '#2a1438'); gr.addColorStop(1, '#150a1e'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(255,200,120,0.07)'; c.lineWidth = 2; for (let i = -12; i <= 12; i++) { c.beginPath(); c.moveTo(W / 2 + i * 22, TOP - 20); c.lineTo(W / 2 + i * 120, H); c.stroke(); } for (let i = 0; i < 12; i++) { const y = TOP - 20 + Math.pow(i / 11, 2) * (H - TOP + 20); c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    for (const lx of [150, 480, 810]) { const g2 = c.createRadialGradient(lx, 20, 4, lx, 20, 150); g2.addColorStop(0, 'rgba(255,220,140,0.5)'); g2.addColorStop(1, 'rgba(255,220,140,0)'); c.fillStyle = g2; c.fillRect(lx - 160, 0, 320, 180); c.fillStyle = '#ffe6a8'; c.beginPath(); c.ellipse(lx, 18, 22, 8, 0, 0, TAU); c.fill(); c.strokeStyle = '#111'; c.lineWidth = 2; c.beginPath(); c.moveTo(lx, 0); c.lineTo(lx, 12); c.stroke(); }
    for (const sx of [70, 890]) { c.fillStyle = '#e8a43a'; c.strokeStyle = OUT; c.lineWidth = 3; for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(sx, 330 + i * 60, 44, 20, 0, 0, TAU); c.fill(); c.stroke(); c.fillRect(sx - 44, 330 + i * 60, 88, 26); c.strokeRect(sx - 44, 330 + i * 60, 88, 26); c.fillStyle = '#ffd36b'; c.beginPath(); c.ellipse(sx, 330 + i * 60, 44, 20, 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#c98a14'; c.beginPath(); c.arc(sx - 14, 330 + i * 60, 5, 0, TAU); c.arc(sx + 12, 336 + i * 60, 4, 0, TAU); c.fill(); c.fillStyle = '#e8a43a'; } }
  }
  function drawWorld(c) {
    c.save(); drawBackdrop(c); if (!G) { c.restore(); return; } const pal = PAL[(S.level - 1) % PAL.length], flash = S.mode === 'clear' && Math.floor(G.clearT * 6) % 2 === 0;
    const bp = [P3(0, 0, 0), P3(BW, 0, 0), P3(BW, BH, 0), P3(0, BH, 0)]; poly(c, [[bp[0][0] - 8, bp[0][1] - 4], [bp[1][0] + 8, bp[1][1] - 4], [bp[2][0] + 14, bp[2][1] + 10], [bp[3][0] - 14, bp[3][1] + 10]], '#0e0716');
    for (let r = 0; r < ROWS; r++) for (let col = 0; col < COLS; col++) { const v = g[r][col]; if (v === 1) continue; const x0 = col * T, y0 = r * T; poly(c, [P3(x0, y0, 0), P3(x0 + T, y0, 0), P3(x0 + T, y0 + T, 0), P3(x0, y0 + T, 0)], v === 2 ? '#5a3a3a' : v === 3 ? '#ff8fc7' : (r + col) % 2 ? '#3a2a58' : '#33244d'); }
    for (const tr of [-1, COLS]) { const x0 = tr * T; poly(c, [P3(x0, TUN * T, 0), P3(x0 + T, TUN * T, 0), P3(x0 + T, TUN * T + T, 0), P3(x0, TUN * T + T, 0)], '#0a0510'); }
    const ents = []; ents.push({ y: M.y, f: () => { const p = scr(M.x, M.y, 0); drawMouse(c, p[0], p[1], sOf((M.y + 0.5) * T)); } }); for (const k of cats) ents.push({ y: k.y, f: () => { const p = scr(k.x, k.y, 0), s = sOf((k.y + 0.5) * T); if (k.x < -0.4 || k.x > COLS - 0.6) c.globalAlpha = 0.45; drawCat(c, k, p[0], p[1], s); c.globalAlpha = 1; } }); if (bonus) ents.push({ y: bonus.y, f: () => drawFruit(c, bonus) }); ents.sort((a, b) => a.y - b.y);
    let ei = 0; const wp = flash ? ['#fff', '#fff', '#ccc'] : pal;
    for (let r = 0; r < ROWS; r++) {
      for (let col = 0; col < COLS; col++) { const d = dots[r][col]; if (!d) continue; const p = scr(col, r, 0), s = sOf((r + 0.5) * T); if (d === 1) { c.fillStyle = '#ffe9a8'; c.beginPath(); c.ellipse(p[0], p[1] - 2 * s, 3.2 * s, 2.6 * s, 0, 0, TAU); c.fill(); } else { const pu = 1 + Math.sin(S.t * 8) * 0.15; c.save(); c.translate(p[0], p[1] - 8 * s); c.scale(s * pu, s * pu); c.fillStyle = 'rgba(255,230,100,0.35)'; c.beginPath(); c.arc(0, 0, 15, 0, TAU); c.fill(); c.lineWidth = 2; c.strokeStyle = OUT; c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(-10, 6); c.lineTo(10, 6); c.lineTo(0, -10); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#c98a14'; c.beginPath(); c.arc(-2, 1, 2.2, 0, TAU); c.arc(4, 3, 1.6, 0, TAU); c.fill(); c.restore(); } }
      while (ei < ents.length && ents[ei].y < r + 0.5) ents[ei++].f();
      for (let col = 0; col < COLS; col++) if (g[r][col] === 1) drawWall(c, r, col, wp);
    }
    while (ei < ents.length) ents[ei++].f();
    for (const q of parts) { c.globalAlpha = Math.max(0, 1 - q.life / q.max); c.fillStyle = q.col; c.beginPath(); c.arc(q.x, q.y, q.r, 0, TAU); c.fill(); } c.globalAlpha = 1; c.restore();
    if (M.mega > 0) { const gr = c.createRadialGradient(W / 2, H / 2, 280, W / 2, H / 2, 620); gr.addColorStop(0, 'rgba(80,120,255,0)'); gr.addColorStop(1, 'rgba(80,120,255,' + (0.25 + 0.1 * Math.sin(S.t * 8)) + ')'); c.fillStyle = gr; c.fillRect(0, 0, W, H); }
  }
  function drawUI(c) {
    if (S.mode === 'title') { S.btn = {}; drawTitle(c); return; }
    PG.ui.text(c, 'SCORE', 24, 20, { size: 13, align: 'left', color: '#d9c8ff', stroke: '#14062b' }); PG.ui.text(c, S.score.toLocaleString(), 24, 44, { size: 28, align: 'left', color: '#ffe066', stroke: '#3b2200' });
    PG.ui.text(c, 'BEST', W - 24, 20, { size: 13, align: 'right', color: '#d9c8ff', stroke: '#14062b' }); PG.ui.text(c, Math.max(S.hi, S.score).toLocaleString(), W - 24, 44, { size: 24, align: 'right', color: '#fff', stroke: '#14062b' });
    PG.ui.text(c, 'LEVEL ' + S.level, W / 2, 20, { size: 20, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, LVNAMES[(S.level - 1) % LVNAMES.length], W / 2, 44, { size: 14, color: '#fff', stroke: '#14062b' }); PG.ui.text(c, dotsLeft + ' crumbs left', W / 2, 66, { size: 12, color: '#d9c8ff' });
    for (let i = 0; i < S.lives - (S.mode === 'ready' || S.mode === 'dying' ? 0 : 1) + 0; i++) { c.save(); c.translate(36 + i * 34, H - 20); c.scale(0.75, 0.75); c.fillStyle = '#b9b3c8'; c.strokeStyle = OUT; c.lineWidth = 2.4; c.beginPath(); c.ellipse(0, -10, 12, 10, 0, 0, TAU); c.fill(); c.stroke(); c.beginPath(); c.arc(-4, -22, 6, 0, TAU); c.arc(5, -22, 6, 0, TAU); c.fill(); c.stroke(); c.restore(); }
    if (M && M.mega > 0) { c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(W / 2 - 80, H - 28, 160, 10); c.fillStyle = '#ffd23f'; c.fillRect(W / 2 - 79, H - 27, 158 * M.mega / Math.max(2.5, 7 - 0.5 * S.level), 8); PG.ui.text(c, 'MEGA CHEESE', W / 2, H - 38, { size: 11, color: '#ffe066', stroke: '#000' }); }
    for (const t of texts) PG.ui.text(c, t.s, t.x, t.y, { size: t.size, color: t.c, stroke: '#14062b', alpha: Math.max(0, 1 - t.t / 1.2) });
    if (S.mode === 'ready') PG.ui.text(c, 'READY!', W / 2, 300, { size: 54, color: '#ffe066', stroke: '#3b2200', shadow: 'rgba(0,0,0,0.5)' });
    if (ann) { const k = Math.min(1, (ann.max - ann.t) * 6, ann.t * 3); PG.ui.text(c, ann.s, W / 2, 240, { size: ann.size, color: ann.c, stroke: '#14062b', shadow: 'rgba(0,0,0,0.5)', scale: 0.6 + 0.4 * k, alpha: k }); }
    if (S.mode === 'clear') PG.ui.text(c, 'LEVEL CLEAR!', W / 2, 280, { size: 56, color: '#9bf6a0', stroke: '#10331a', shadow: 'rgba(0,0,0,0.5)' });
    if (S.mode === 'over') drawOver(c);
  }
  function drawTitle(c) {
    c.fillStyle = 'rgba(15,5,30,0.55)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'CHEESE', W / 2, 120, { size: 104, color: '#ffd23f', stroke: '#3b2200', shadow: 'rgba(0,0,0,0.6)', rotate: -0.03 + Math.sin(S.t * 1.4) * 0.012 }); PG.ui.text(c, 'CHASE', W / 2 + 10, 215, { size: 100, color: '#ff8fc7', stroke: '#3a0a2a', shadow: 'rgba(0,0,0,0.6)', rotate: 0.03 + Math.sin(S.t * 1.2) * 0.012 });
    PG.ui.text(c, 'Eat every crumb. Outsmart four cats. Do not get fur-ious.', W / 2, 286, { size: 17, color: '#fff', stroke: '#14062b' });
    const b = { x: W / 2 - 150, y: 420, w: 300, h: 62, label: 'SQUEAK!', color: '#2fbf71', size: 30 }; S.btn.play = b; PG.ui.button(game, c, b); PG.ui.text(c, 'BEST ' + S.hi.toLocaleString(), W - 20, 24, { size: 16, align: 'right', color: '#ffe066', stroke: '#3b2200' });
  }
  function drawOver(c) {
    S.btn = {}; const k = clamp(S.endT * 2, 0, 1); c.fillStyle = 'rgba(15,5,30,' + 0.88 * k + ')'; c.fillRect(0, 0, W, H); PG.ui.panel(c, W / 2 - 270, 56, 540, 408, { color: 'rgba(48,20,60,0.98)', stroke: '#ff5d73', lineWidth: 4 });
    PG.ui.text(c, 'CAT GOT YOUR CHEESE', W / 2, 108, { size: 42, color: '#ff8fa3', stroke: '#14062b' }); PG.ui.text(c, 'Reached level ' + S.level + ' (' + LVNAMES[(S.level - 1) % LVNAMES.length] + ')', W / 2, 148, { size: 15, color: '#d9c8ff' });
    PG.ui.text(c, S.score.toLocaleString(), W / 2, 238, { size: 72, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, '"' + rankOf(S.score) + '"', W / 2, 304, { size: 30, color: '#9bf6a0', stroke: '#10331a' }); PG.ui.text(c, (S.newHi ? 'NEW BEST! ' : 'BEST ') + S.hi.toLocaleString(), W / 2, 346, { size: 18, color: '#ffe066' });
    const b = { x: W / 2 - 120, y: 384, w: 240, h: 54, label: 'AGAIN!', color: '#2fbf71', size: 28 }; S.btn.again = b; PG.ui.button(game, c, b);
  }
  window.__cc = { dotsArr: () => dots, g: () => g, S: S, G: () => G, M: () => M, cats: () => cats, dots: () => dotsLeft, setAuto: (v) => { S.auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
