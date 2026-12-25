/* FRUIT FIASCO - PreGames
 * Match-3 with chaos on a tilted table. Swap neighbours (click, drag, or keys) to match 3+.
 * 4 in a row = striped, L/T = blast, 5 = rainbow. Goals: score, collect, ice, crates, goo. Gremlins add crates in later levels.
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU, rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'fruit-fiasco', title: 'Fruit Fiasco', width: W, height: H, bg: '#2a0e4f' });
  const audio = game.audio, input = game.input, fx = game.fx;
  const N = 8, NL = 20, CX = 585, Z0 = 20, ZSPAN = 8, FF = 1240, KK = 28000, HOR = -922;
  const TYPES = [
    { n: 'Tomato', col: '#ff4d4d', dark: '#a30f1f' }, { n: 'Lemon', col: '#ffe14d', dark: '#b08900' }, { n: 'Blueberry', col: '#5b8def', dark: '#1d3f9b' },
    { n: 'Broccoli', col: '#4cd964', dark: '#1d7a2f' }, { n: 'Eggplant', col: '#b46bff', dark: '#5a1d9b' }, { n: 'Orange', col: '#ff9f2e', dark: '#b05a00' }
  ];
  const CRATE = 9, RAINBOW = 7;
  const RANKS = [[0, 'Fruit Rookie'], [4, 'Juice Apprentice'], [10, 'Smoothie Sorcerer'], [18, 'Jam Jedi'], [30, 'Compote King'], [44, 'Fruitastrophe Master'], [57, 'Supreme Fruit Overlord']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };
  const COMBO_TXT = ['', '', 'TASTY!', 'JUICY!', 'DELICIOUS!', 'FRUITASTIC!', 'FRUITASTROPHIC!'];
  const SONG = (function () {
    const ch = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], bass = [], arp = [], lead = [], r = PG.seeded(13), sc = [72, 74, 76, 79, 81, 84];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 8 === 0 ? c[0] - 24 : i % 8 === 4 ? c[2] - 24 : 0); arp.push(i % 2 ? c[(i >> 1) % 3] + 12 : 0); lead.push(i % 4 === 2 && r() < 0.6 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 112, bass: bass, arp: arp, lead: lead, leadType: 'triangle', drums: 'k...h...s...h.h.' };
  })();
  function levelDef(n) {
    const kinds = ['score', 'collect', 'ice', 'crate', 'goo'], kind = kinds[(n - 1) % 5], base = 1400 + n * 170, rnd = PG.seeded(900 + n * 17), d = { n: n, kind: kind, moves: clamp(24 - Math.floor(n / 5) * 1, 19, 24) + (kind === 'score' ? 3 : 0), base: base, stars: [base, Math.round(base * 1.5), Math.round(base * 2.2)], ice: [], crates: [], goo: [], chaos: n >= 6 ? 6 : 0, name: '' };
    if (kind === 'score') { d.target = base; d.name = 'Score ' + base.toLocaleString(); }
    else if (kind === 'collect') { d.ct = (n + 3) % 6; d.count = 14 + n; d.name = 'Collect ' + d.count + ' ' + TYPES[d.ct].n + 's'; }
    else if (kind === 'ice') { const pat = n % 4, layer = n > 12 ? 2 : 1; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const on = pat === 0 ? r > 4 : pat === 1 ? (r + c) % 2 === 0 && r > 1 && r < 7 : pat === 2 ? (r === 2 || r === 5 || c === 0 || c === 7) : (Math.abs(c - 3.5) + Math.abs(r - 3.5) < 4); if (on) d.ice.push([r, c, layer]); } d.name = 'Crack all the ice'; }
    else if (kind === 'crate') { const cnt = 5 + Math.floor(n / 4); while (d.crates.length < cnt) { const r = 1 + Math.floor(rnd() * 6), c = Math.floor(rnd() * N); if (!d.crates.some((q) => q[0] === r && q[1] === c)) d.crates.push([r, c, n > 10 ? 2 : 1]); } d.name = 'Smash ' + cnt + ' crates'; }
    else { const cnt = 3 + Math.floor(n / 8); while (d.goo.length < cnt) { const r = 3 + Math.floor(rnd() * 4), c = Math.floor(rnd() * N); if (!d.goo.some((q) => q[0] === r && q[1] === c)) d.goo.push([r, c]); } d.name = 'Clear the goo!'; }
    return d;
  }

  /* ---------- state ---------- */
  const S = { mode: 'title', t: 0, btn: {}, stars: PG.save.get('ff-stars', []), best: PG.save.get('ff-best', 0), cur: 0, started: false, auto: /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : ''), botT: 0 };
  let B = null, parts = [], texts = [], banner = null, bg = [];
  for (let i = 0; i < 26; i++) bg.push({ x: rand(0, W), y: rand(0, H), t: Math.floor(rand(0, 6)), r: rand(10, 38), v: rand(8, 24), ph: rand(0, TAU) });
  const totalStars = () => S.stars.reduce((a, b) => a + (b || 0), 0), unlocked = (n) => n === 0 || (S.stars[n - 1] || 0) > 0;
  const firstOpen = () => { let i = 0; while (i < NL && (S.stars[i] || 0) > 0) i++; return Math.min(i, NL - 1); };
  const sz = () => totalStars();
  function pj(gx, gy) { const z = Z0 + (N - gy) * ZSPAN / N, s = FF / z; return { x: CX + (gx - N / 2) * s, y: HOR + KK / z, s: s }; }
  function ban(s, c) { banner = { s: s, c: c || '#fff', t: 1.6 }; }
  function ptext(s, x, y, c, size) { texts.push({ s: s, x: x, y: y, c: c || '#fff', size: size || 24, t: 0 }); }
  function burst(x, y, col, n, o) { o = o || {}; for (let i = 0; i < n; i++) { const a = rand(0, TAU), sp = rand(60, o.sp || 260); parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, g: 480, life: 0, max: rand(0.4, 0.9), col: Array.isArray(col) ? pick(col) : col, size: rand(3, o.size || 7) }); } }

  /* ---------- board logic ---------- */
  function mk(t, r, c, from) { return { t: t, sp: 0, gx: c, gy: from === undefined ? r : from, vy: 0, scale: 1, hp: t === CRATE ? 1 : 0, born: 0, shake: 0 }; }
  function startLevel(n) {
    const d = levelDef(n + 1); B = { d: d, n: n, g: [], ice: [], goo: [], moves: d.moves, score: 0, collected: 0, crateLeft: d.crates.length, phase: 'idle', pt: 0, combo: 0, sel: null, cursor: [3, 3], idle: 0, hintCells: null, swapInfo: null, clearing: [], goal: false, moveCount: 0, drag: null, over: null, bonusT: 0, gooCleared: false, hadClear: false, flash: 0 };
    for (let r = 0; r < N; r++) { B.g.push([]); B.ice.push(new Array(N).fill(0)); B.goo.push(new Array(N).fill(false)); for (let c = 0; c < N; c++) { let t; do { t = Math.floor(Math.random() * 6); } while ((c >= 2 && B.g[r][c - 1].t === t && B.g[r][c - 2].t === t) || (r >= 2 && B.g[r - 1][c].t === t && B.g[r - 2][c].t === t)); B.g[r].push(mk(t, r, c, r - N - 1 - Math.random() * 2)); } }
    d.ice.forEach((q) => { B.ice[q[0]][q[1]] = q[2]; }); d.goo.forEach((q) => { B.goo[q[0]][q[1]] = true; }); d.crates.forEach((q) => { const p = mk(CRATE, q[0], q[1]); p.hp = q[2]; B.g[q[0]][q[1]] = p; });
    B.iceTotal = d.ice.reduce((a, q) => a + q[2], 0); S.mode = 'play'; parts = []; texts = []; ban('LEVEL ' + (n + 1) + ': ' + d.name, '#ffe066'); audio.music.start(SONG);
    if (!S.started) { S.started = true; game.report('start'); } B.phase = 'falling';
    if (!anyMoves()) shuffle(true);
  }
  const inb = (r, c) => r >= 0 && c >= 0 && r < N && c < N;
  const norm = (p) => p && p.t < 6;
  function findRuns() {
    const runs = [];
    for (let r = 0; r < N; r++) { let c = 0; while (c < N) { const p = B.g[r][c]; if (!norm(p)) { c++; continue; } let e = c; while (e + 1 < N && norm(B.g[r][e + 1]) && B.g[r][e + 1].t === p.t) e++; if (e - c >= 2) runs.push({ h: true, r: r, c0: c, c1: e, len: e - c + 1, t: p.t }); c = e + 1; } }
    for (let c = 0; c < N; c++) { let r = 0; while (r < N) { const p = B.g[r][c]; if (!norm(p)) { r++; continue; } let e = r; while (e + 1 < N && norm(B.g[e + 1][c]) && B.g[e + 1][c].t === p.t) e++; if (e - r >= 2) runs.push({ h: false, c: c, r0: r, r1: e, len: e - r + 1, t: p.t }); r = e + 1; } }
    return runs;
  }
  function runCells(run) { const o = []; if (run.h) for (let c = run.c0; c <= run.c1; c++) o.push([run.r, c]); else for (let r = run.r0; r <= run.r1; r++) o.push([r, run.c]); return o; }
  function anyMoves() { return !!bestMove(); }
  function bestMove() {
    let best = null, bs = -1;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
      const r2 = r + dr, c2 = c + dc; if (!inb(r2, c2)) continue; const a = B.g[r][c], b = B.g[r2][c2]; if (!a || !b || a.t === CRATE || b.t === CRATE) continue;
      let sc = 0; if (a.t === RAINBOW || b.t === RAINBOW) sc = 40; else if (a.sp && b.sp) sc = 30; else { B.g[r][c] = b; B.g[r2][c2] = a; const runs = findRuns(); B.g[r][c] = a; B.g[r2][c2] = b; if (runs.length) { sc = runs.reduce((x, q) => x + q.len * q.len, 0); if (a.sp || b.sp) sc += 5; runs.forEach((q) => runCells(q).forEach((z) => { if (B.ice[z[0]][z[1]] > 0) sc += 6; if (B.goo[z[0]][z[1]]) sc += 8; if (B.d.kind === 'collect' && q.t === B.d.ct) sc += 3; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach((dd) => { const nb = inb(z[0] + dd[0], z[1] + dd[1]) && B.g[z[0] + dd[0]][z[1] + dd[1]]; if (nb && nb.t === CRATE) sc += 6; }); })); } }
      if (sc > bs) { bs = sc; best = [r, c, r2, c2]; }
    }
    return best;
  }
  function shuffle(silent) {
    const ps = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (B.g[r][c] && B.g[r][c].t !== CRATE) ps.push(B.g[r][c]);
    for (let tries = 0; tries < 60; tries++) { for (let i = ps.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const x = ps[i].t, y = ps[i].sp; ps[i].t = ps[j].t; ps[i].sp = ps[j].sp; ps[j].t = x; ps[j].sp = y; } if (!findRuns().length && anyMoves()) break; }
    ps.forEach((p) => { p.scale = 0.2; }); if (!silent) { ban('NO MOVES! Shuffling...', '#8ecae6'); audio.sfx('whoosh'); }
  }
  function trySwap(r, c, r2, c2) {
    if (B.phase !== 'idle' || !inb(r2, c2) || B.moves <= 0) return; const a = B.g[r][c], b = B.g[r2][c2]; if (!a || !b || a.t === CRATE || b.t === CRATE) { audio.sfx('hurt', 1.3); return; }
    B.g[r][c] = b; B.g[r2][c2] = a; B.swapInfo = { r: r, c: c, r2: r2, c2: c2, a: a, b: b }; B.phase = 'swap'; B.pt = 0; B.sel = null; B.hintCells = null; B.idle = 0; audio.sfx('whoosh', 1.5);
  }
  function afterSwap() {
    const si = B.swapInfo, a = si.a, b = si.b; let special = false;
    if (a.sp || b.sp || a.t === RAINBOW || b.t === RAINBOW) {
      if (a.t === RAINBOW || b.t === RAINBOW || (a.sp && b.sp)) special = true; else special = false;
    }
    const runs = findRuns();
    if (!runs.length && !special) { B.g[si.r][si.c] = a; B.g[si.r2][si.c2] = b; B.phase = 'swapback'; B.pt = 0; audio.sfx('boing', 1.2); return; }
    B.moves--; B.moveCount++; B.combo = 0; B.gooCleared = false; B.phase = 'resolve'; B.pt = 0;
    if (special) comboSwap(si); else resolveMatches(si);
  }
  function comboSwap(si) {
    const a = si.a, b = si.b, set = new Set(), add = (r, c) => { if (inb(r, c)) set.add(r * N + c); }, pa = [si.r2, si.c2], pb = [si.r, si.c];
    const rainbow = a.t === RAINBOW ? a : b.t === RAINBOW ? b : null, other = rainbow === a ? b : a, rpos = rainbow === a ? pa : pb;
    if (rainbow && other.t === RAINBOW) { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) add(r, c); ban('RAINBOW EXPLOSION!', '#ff9ad5'); fx.flash('#fff', 0.5); }
    else if (rainbow) { add(rpos[0], rpos[1]); for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const p = B.g[r][c]; if (p && p.t === other.t) { if (other.sp) { p.sp = other.sp; } add(r, c); } } }
    else if (a.sp && b.sp) { const pr = pa; for (let k = 0; k < N; k++) { add(pr[0], k); add(k, pr[1]); } if (a.sp === 3 || b.sp === 3) { for (let k = 0; k < N; k++) { add(pr[0] + 1, k); add(pr[0] - 1, k); add(k, pr[1] + 1); add(k, pr[1] - 1); } ban('MEGA CROSS!', '#ffd23f'); } }
    clearCells(set); B.combo = 1;
  }
  function resolveMatches(si) {
    const runs = findRuns(); if (!runs.length) { endCascade(); return; }
    const set = new Set(), spawns = [], used = new Set(); B.combo++;
    runs.forEach((run) => runCells(run).forEach(([r, c]) => set.add(r * N + c)));
    // T / L: intersections
    const hs = runs.filter((q) => q.h), vs = runs.filter((q) => !q.h), inter = new Set();
    hs.forEach((h) => vs.forEach((v) => { if (v.c >= h.c0 && v.c <= h.c1 && h.r >= v.r0 && h.r <= v.r1 && h.t === v.t) { spawns.push({ r: h.r, c: v.c, t: h.t, sp: 3 }); inter.add(h.r * N + v.c); used.add(h); used.add(v); } }));
    runs.forEach((run) => { if (used.has(run) || run.len < 4) return; const cells = runCells(run); let pos = cells[Math.floor(cells.length / 2)]; if (si) { const f = cells.find((q) => (q[0] === si.r && q[1] === si.c) || (q[0] === si.r2 && q[1] === si.c2)); if (f) pos = f; } spawns.push(run.len >= 5 ? { r: pos[0], c: pos[1], t: RAINBOW, sp: 4 } : { r: pos[0], c: pos[1], t: run.t, sp: run.h ? 2 : 1 }); });
    spawns.forEach((s) => { set.delete(s.r * N + s.c); });
    clearCells(set, spawns);
    if (B.combo >= 2) { const q = pj(N / 2, 4); ban(COMBO_TXT[Math.min(B.combo, 6)], '#ffd23f'); audio.sfx('chime', 5 + B.combo * 2); void q; }
  }
  function clearCells(set, spawns) {
    const queue = [...set], done = new Set(set), add = (r, c) => { if (!inb(r, c)) return; const k = r * N + c, p = B.g[r][c]; if (done.has(k) || !p || (p.t === CRATE && false)) return; done.add(k); queue.push(k); };
    for (let qi = 0; qi < queue.length; qi++) { const k = queue[qi], r = Math.floor(k / N), c = k % N, p = B.g[r][c]; if (!p || !p.sp && p.t !== RAINBOW) continue;
      if (p.sp === 1) { for (let q = 0; q < N; q++) add(q, c); audio.sfx('whoosh', 0.8); streak(r, c, false); } else if (p.sp === 2) { for (let q = 0; q < N; q++) add(r, q); audio.sfx('whoosh', 0.8); streak(r, c, true); }
      else if (p.sp === 3) { for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) add(r + dr, c + dc); audio.sfx('explode', 1.2); fx.shake(9); const s = pj(c + 0.5, r + 0.5); burst(s.x, s.y, ['#fff', '#ffd23f', '#ff8a3d'], 30, { sp: 420 }); }
      else if (p.t === RAINBOW || p.sp === 4) { const cnt = new Array(6).fill(0); for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const q = B.g[a][b]; if (norm(q)) cnt[q.t]++; } const t = cnt.indexOf(Math.max(...cnt)); for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const q = B.g[a][b]; if (q && q.t === t) add(a, b); } audio.sfx('powerup'); }
    }
    let n = 0; const mult = Math.max(1, B.combo), clr = [];
    done.forEach((k) => { const r = Math.floor(k / N), c = k % N, p = B.g[r][c]; if (!p) return; clr.push([r, c, p]); });
    for (const [r, c, p] of clr) {
      if (p.t === CRATE) { p.hp--; if (p.hp > 0) { p.shake = 0.3; continue; } B.crateLeft--; }
      B.g[r][c] = null; n++; B.clearing.push({ p: p, r: r, c: c, t: 0 }); B.score += (p.sp ? 60 : 10) * mult * (p.t === CRATE ? 3 : 1);
      if (B.d.kind === 'collect' && p.t === B.d.ct) B.collected++;
      if (B.ice[r][c] > 0) { B.ice[r][c]--; B.score += 30; const s = pj(c + 0.5, r + 0.5); burst(s.x, s.y, ['#bfe9ff', '#fff'], 10); audio.sfx('tick', 0.6); }
      if (B.goo[r][c]) { B.goo[r][c] = false; B.gooCleared = true; B.score += 40; }
      const s = pj(c + 0.5, r + 0.5); burst(s.x, s.y, p.t === CRATE ? ['#c68642', '#8b5a2b'] : (TYPES[p.t] ? [TYPES[p.t].col, '#fff'] : ['#fff']), 8);
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = inb(r + dr, c + dc) && B.g[r + dr][c + dc]; if (q && q.t === CRATE && !done.has((r + dr) * N + c + dc) && !q.hitT) { q.hitT = 1; q.hp--; q.shake = 0.3; if (q.hp <= 0) { B.crateLeft--; const rr = r + dr, cc = c + dc; B.g[rr][cc] = null; B.clearing.push({ p: q, r: rr, c: cc, t: 0 }); B.score += 60; const s2 = pj(cc + 0.5, rr + 0.5); burst(s2.x, s2.y, ['#c68642', '#8b5a2b', '#fff'], 14); audio.sfx('thud', 1); fx.shake(4); } } }
    }
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const q = B.g[r][c]; if (q) q.hitT = 0; }
    if (spawns) spawns.forEach((s) => { const p = B.g[s.r][s.c]; if (p) { p.sp = s.sp; if (s.sp === 4) p.t = RAINBOW; p.scale = 1.5; audio.sfx('powerup', 1.2); const q = pj(s.c + 0.5, s.r + 0.5); burst(q.x, q.y, ['#fff', '#ffd23f'], 14); } });
    if (n) { audio.sfx('pop', 0.9 + Math.min(mult, 6) * 0.08); audio.sfx('chime', 2 + Math.min(mult, 10) * 2); fx.shake(2 + Math.min(mult, 6)); }
    B.phase = 'clearing'; B.pt = 0; B.hadClear = true;
  }
  function streak(r, c, horiz) { const a = pj(horiz ? 0 : c + 0.5, horiz ? r + 0.5 : 0), b = pj(horiz ? N : c + 0.5, horiz ? r + 0.5 : N); parts.push({ line: [a.x, a.y, b.x, b.y], life: 0, max: 0.35, col: '#fff', x: 0, y: 0, vx: 0, vy: 0, g: 0, size: 0 }); }
  function gravity() {
    for (let c = 0; c < N; c++) { let w = N - 1; for (let r = N - 1; r >= 0; r--) { const p = B.g[r][c]; if (p) { if (w !== r) { B.g[w][c] = p; B.g[r][c] = null; } w--; } } let k = 0; for (let r = w; r >= 0; r--) { k++; B.g[r][c] = mk(Math.floor(Math.random() * 6), r, c, -k - 0.3 * Math.random()); B.g[r][c].gy = -k - 0.2; } }
    B.phase = 'falling'; B.pt = 0;
  }
  function endCascade() {
    B.phase = 'turn'; B.pt = 0; B.combo = 0;
    if (B.moveCount > 0) {
      if (B.d.kind === 'goo' || B.goo.some((row) => row.some((v) => v))) { if (!B.gooCleared) { const cells = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (B.goo[r][c]) for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inb(r + dr, c + dc) && !B.goo[r + dr][c + dc]) cells.push([r + dr, c + dc]); if (cells.length) { const q = pick(cells); B.goo[q[0]][q[1]] = true; ptext('GOO SPREADS!', pj(q[1] + 0.5, q[0] + 0.5).x, pj(q[1] + 0.5, q[0] + 0.5).y, '#9bff5b', 20); audio.sfx('splat', 0.8); } } }
      if (B.d.chaos && B.moveCount % B.d.chaos === 0 && B.moves > 0) { let k = 0; for (let i = 0; i < 40 && k < 2; i++) { const r = Math.floor(Math.random() * N), c = Math.floor(Math.random() * N), p = B.g[r][c]; if (p && norm(p) && !p.sp) { p.t = CRATE; p.hp = 1; p.shake = 0.5; B.crateLeft++; k++; const s = pj(c + 0.5, r + 0.5); burst(s.x, s.y, ['#c68642', '#fff'], 10); } } if (k) { ban('The Gremlin hid ' + k + ' crates!', '#ff9f1c'); audio.sfx('quack', 0.6); } }
    }
    B.gooCleared = false;
  }
  function goalDone() { const d = B.d; if (d.kind === 'score') return B.score >= d.target; if (d.kind === 'collect') return B.collected >= d.count; if (d.kind === 'ice') return B.ice.every((row) => row.every((v) => v === 0)); if (d.kind === 'crate') return B.crateLeft <= 0 && d.crates.length > 0; return B.goo.every((row) => row.every((v) => !v)); }
  function finishLevel(win) {
    const st = win ? (B.score >= B.d.stars[2] ? 3 : B.score >= B.d.stars[1] ? 2 : 1) : 0; B.over = { win: win, st: st, t: 0 }; B.phase = 'over'; audio.music.stop(); audio.sfx(win ? 'win' : 'lose'); if (win) { S.stars[B.n] = Math.max(S.stars[B.n] || 0, st); for (let i = 0; i < NL; i++) S.stars[i] = S.stars[i] || 0; PG.save.set('ff-stars', S.stars); const sc = totalStars() * 1000 + B.score; if (sc > S.best) { S.best = sc; PG.save.set('ff-best', S.best); } fx.flash('#fff', 0.3); for (let i = 0; i < 60; i++) parts.push({ x: rand(200, 760), y: -10, vx: rand(-60, 60), vy: rand(80, 260), g: 120, life: 0, max: rand(1.5, 2.5), col: pick(['#ff4d4d', '#ffe14d', '#5b8def', '#4cd964', '#b46bff', '#ff9f2e']), size: rand(4, 8) }); }
    game.report('gameover', { score: totalStars() * 1000 + (win ? B.score : 0), best: S.best, level: B.n + 1, stars: st });
  }
  function bonusStep() {
    if (B.moves <= 0) { B.phase = 'turn2'; return; } B.moves--; const ps = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const p = B.g[r][c]; if (norm(p) && !p.sp) ps.push([r, c, p]); } if (!ps.length) { B.moves = 0; return; }
    const q = pick(ps); q[2].sp = Math.random() < 0.5 ? 1 : 2; q[2].scale = 1.5; audio.sfx('powerup', 1.3); B.combo = 2; B.bonusFire = [q[0], q[1]]; B.phase = 'bonus'; B.pt = 0;
  }
  /* ---------- update ---------- */
  function settled() { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const p = B.g[r][c]; if (p && (Math.abs(p.gy - r) > 0.01 || Math.abs(p.gx - c) > 0.01)) return false; } return true; }
  function updatePieces(dt) {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const p = B.g[r][c]; if (!p) continue; if (p.shake > 0) p.shake -= dt; p.scale += (1 - p.scale) * Math.min(1, dt * 10); p.born += dt;
      const dx = c - p.gx; if (Math.abs(dx) > 0.001) p.gx += Math.sign(dx) * Math.min(Math.abs(dx), 9 * dt);
      if (p.gy < r - 0.001) { p.vy += 42 * dt; p.gy += p.vy * dt; if (p.gy >= r) { p.gy = r; if (p.vy > 6) { p.vy = -p.vy * 0.22; p.gy = r - 0.001; } else p.vy = 0; } } else if (p.gy > r + 0.001) { p.gy -= Math.min(p.gy - r, 9 * dt); p.vy = 0; } else { p.gy = r; p.vy = 0; } }
  }
  function cellAt(x, y) { let best = null, bd = 1e9; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const q = pj(c + 0.5, r + 0.5), dx = Math.abs(x - q.x), dy = Math.abs(y - q.y); if (dx < q.s * 0.5 && dy < q.s * 0.5) { const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = [r, c]; } } } return best; }
  function updatePlay(dt) {
    B.pt += dt; if (B.flash > 0) B.flash -= dt; updatePieces(dt); for (const e of B.clearing) e.t += dt;
    if (B.phase === 'swap') { if (B.pt > 0.17) afterSwap(); }
    else if (B.phase === 'swapback') { if (B.pt > 0.17) { B.phase = 'idle'; B.swapInfo = null; } }
    else if (B.phase === 'clearing') { if (B.pt > 0.28) { B.clearing = []; gravity(); } }
    else if (B.phase === 'falling') { if (settled() && B.pt > 0.12) { const runs = findRuns(); if (runs.length) { B.phase = 'resolve'; resolveMatches(null); } else { if (B.hadClear) { B.hadClear = false; endCascade(); } else B.phase = 'turn'; } } }
    else if (B.phase === 'turn') { if (B.pt > 0.25) { if (goalDone() && !B.goal) { B.goal = true; ban('GOAL COMPLETE!', '#7bf1a8'); audio.sfx('powerup'); } if (B.goal) { if (B.moves > 0) { B.phase = 'bonusWait'; B.pt = 0; } else B.phase = 'turn2'; } else B.phase = 'turn2'; } }
    else if (B.phase === 'bonusWait') { if (B.pt > 0.4) bonusStep(); }
    else if (B.phase === 'bonus') { if (B.pt > 0.3) { const set = new Set([B.bonusFire[0] * N + B.bonusFire[1]]); B.combo = 2; clearCells(set); } }
    else if (B.phase === 'turn2') {
      if (B.goal && B.moves <= 0) { finishLevel(true); return; } if (B.moves <= 0 && !B.goal) { finishLevel(false); return; }
      if (!anyMoves()) { shuffle(false); } B.phase = 'idle'; B.idle = 0;
    } else if (B.phase === 'idle') {
      B.idle += dt; if (B.idle > 6 && !B.hintCells) { const m = bestMove(); if (m) { B.hintCells = [[m[0], m[1]], [m[2], m[3]]]; } }
      if (S.auto) botPlay(dt); else handleInput();
    }
    if (B.phase !== 'idle' && B.phase !== 'over') B.hintCells = null;
    if (B.phase === 'idle' && B.moves > 0 && B.goal === false && goalDone()) B.goal = true;
  }
  function botPlay(dt) { S.botT -= dt; if (S.botT > 0) return; S.botT = 0.3; const m = bestMove(); if (m) trySwap(m[0], m[1], m[2], m[3]); }
  function handleInput() {
    const p = input.pointer;
    if (p.pressed && p.y > 60) { S.kbd = false; const cell = cellAt(p.x, p.y); if (cell) { if (B.sel && Math.abs(B.sel[0] - cell[0]) + Math.abs(B.sel[1] - cell[1]) === 1) { trySwap(B.sel[0], B.sel[1], cell[0], cell[1]); B.drag = null; } else { B.sel = cell; B.drag = { x: p.x, y: p.y, cell: cell }; audio.sfx('tick', 1.3); } } }
    if (B.drag && p.down && B.sel) { const dx = p.x - B.drag.x, dy = p.y - B.drag.y, q = pj(B.sel[1] + 0.5, B.sel[0] + 0.5); if (Math.hypot(dx, dy) > q.s * 0.45) { const r = B.sel[0], c = B.sel[1]; const dr = Math.abs(dy) > Math.abs(dx) ? Math.sign(dy) : 0, dc = dr ? 0 : Math.sign(dx); B.drag = null; trySwap(r, c, r + dr, c + dc); } }
    if (p.released) B.drag = null;
    const k = [['ArrowUp', 'KeyW', -1, 0], ['ArrowDown', 'KeyS', 1, 0], ['ArrowLeft', 'KeyA', 0, -1], ['ArrowRight', 'KeyD', 0, 1]];
    for (const [k1, k2, dr, dc] of k) if (input.pressed(k1, k2)) { S.kbd = true; if (B.sel) { const r = B.sel[0], c = B.sel[1]; trySwap(r, c, r + dr, c + dc); B.cursor = [clamp(r + dr, 0, N - 1), clamp(c + dc, 0, N - 1)]; } else B.cursor = [clamp(B.cursor[0] + dr, 0, N - 1), clamp(B.cursor[1] + dc, 0, N - 1)]; }
    if (input.pressed('Space', 'Enter')) B.sel = B.sel ? null : B.cursor.slice();
    if (input.pressed('KeyH')) { const m = bestMove(); if (m) B.hintCells = [[m[0], m[1]], [m[2], m[3]]]; } if (input.pressed('KeyQ')) { S.mode = 'map'; }
  }
  function updateFx(dt) { for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.life > p.max) parts.splice(i, 1); } for (let i = texts.length - 1; i >= 0; i--) { texts[i].t += dt; texts[i].y -= 36 * dt; if (texts[i].t > 1) texts.splice(i, 1); } if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; } for (const b of bg) { b.y += b.v * dt; b.ph += dt; if (b.y > H + 50) { b.y = -50; b.x = rand(0, W); } } }
  const scene = {
    enter() { }, update(dt) {
      S.t += dt; updateFx(dt);
      if (S.mode === 'title') { if (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.play || {}) || (S.auto && S.t > 0.3)) { audio.unlock(); audio.sfx('click'); if (S.auto) startLevel(0); else { S.mode = 'map'; S.cur = firstOpen(); audio.music.start(SONG); } } }
      else if (S.mode === 'map') { let c = S.cur; if (input.pressed('ArrowRight', 'KeyD')) c++; if (input.pressed('ArrowLeft', 'KeyA')) c--; if (input.pressed('ArrowDown', 'KeyS')) c += 5; if (input.pressed('ArrowUp', 'KeyW')) c -= 5; c = clamp(c, 0, NL - 1); if (c !== S.cur) { S.cur = c; audio.sfx('tick', 1.2); }
        if (input.pressed('Enter', 'Space') && unlocked(S.cur)) { audio.sfx('click'); startLevel(S.cur); } const p = input.pointer; for (let i = 0; i < NL; i++) { const b = mapBtn(i); if (PG.ui.hit(p.x, p.y, b)) { if (p.moved) S.cur = i; if (p.pressed) { S.cur = i; if (unlocked(i)) { audio.sfx('click'); startLevel(i); } else audio.sfx('hurt', 0.8); } } } if (PG.ui.clicked(game, S.btn.back || {})) { S.mode = 'title'; } }
      else if (S.mode === 'play' && B) {
        if (B.phase === 'over') { B.over.t += dt; if (B.over.t > 0.8) { if (S.auto) { startLevel(B.over.win ? Math.min(NL - 1, B.n + 1) : B.n); return; } const b = S.btn; if (PG.ui.clicked(game, b.next || {}) || (input.pressed('Enter', 'Space') && B.over.win)) { audio.sfx('click'); if (B.over.win && B.n + 1 < NL) startLevel(B.n + 1); else { S.mode = 'map'; S.cur = firstOpen(); audio.music.start(SONG); } } else if (PG.ui.clicked(game, b.retry || {}) || (input.pressed('Enter', 'Space') && !B.over.win)) { audio.sfx('click'); startLevel(B.n); } else if (PG.ui.clicked(game, b.map2 || {}) || input.pressed('KeyQ')) { S.mode = 'map'; S.cur = firstOpen(); audio.music.start(SONG); } } }
        else { updatePlay(dt); if (!S.auto && B.phase === 'idle' && PG.ui.clicked(game, S.btn.menu || {})) { S.mode = 'map'; audio.sfx('click'); } }
      }
    }, draw(c) { drawWorld(c); }, drawUI(c) { drawUI(c); }
  };

  /* ---------- drawing ---------- */
  function rr(c, x, y, w, h, r) { PG.ui.roundRect(c, x, y, w, h, r); }
  function drawFruit(c, p, x, y, s, o) {
    o = o || {}; const T = TYPES[p.t]; const r = s * 0.4 * p.scale, pulse = o.hint ? 1 + Math.sin(S.t * 10) * 0.06 : 1;
    c.save(); c.translate(x, y); c.scale(pulse, pulse); c.lineWidth = Math.max(2, s * 0.045); c.lineJoin = 'round'; c.strokeStyle = '#2d1b4e';
    if (p.t === CRATE) { c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(0, r * 0.7, r * 1.0, r * 0.3, 0, 0, TAU); c.fill(); const sh = p.shake > 0 ? Math.sin(p.shake * 60) * 3 : 0; c.translate(sh, 0); c.fillStyle = '#c68642'; rr(c, -r, -r, r * 2, r * 2, 5); c.fill(); c.stroke(); c.strokeStyle = '#8b5a2b'; c.lineWidth = Math.max(2, s * 0.05); c.beginPath(); c.moveTo(-r, -r); c.lineTo(r, r); c.moveTo(r, -r); c.lineTo(-r, r); c.moveTo(-r * 0.9, 0); c.lineTo(r * 0.9, 0); c.stroke(); if (p.hp > 1) { c.strokeStyle = '#ffd23f'; c.lineWidth = 3; rr(c, -r * 0.95, -r * 0.95, r * 1.9, r * 1.9, 4); c.stroke(); } c.restore(); return; }
    c.fillStyle = 'rgba(0,0,0,0.32)'; c.beginPath(); c.ellipse(0, r * 0.82, r * 0.9, r * 0.28, 0, 0, TAU); c.fill();
    if (p.t === RAINBOW) { const g = c.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r * 1.1); g.addColorStop(0, '#fff'); g.addColorStop(1, '#bbb'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); for (let i = 0; i < 6; i++) { c.fillStyle = TYPES[i].col; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r * 0.95, S.t * 2 + i * TAU / 6, S.t * 2 + (i + 1) * TAU / 6); c.closePath(); c.fill(); } c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); }
    else {
      const g = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.15); g.addColorStop(0, '#fff'); g.addColorStop(0.25, T.col); g.addColorStop(1, T.dark); c.fillStyle = g;
      if (p.t === 1) { c.beginPath(); c.moveTo(-r * 1.1, 0); c.quadraticCurveTo(0, -r * 1.2, r * 1.1, 0); c.quadraticCurveTo(0, r * 1.2, -r * 1.1, 0); c.closePath(); c.fill(); c.stroke(); }
      else if (p.t === 3) { c.fillStyle = '#9be37a'; c.fillRect(-r * 0.22, r * 0.1, r * 0.44, r * 0.8); c.strokeRect(-r * 0.22, r * 0.1, r * 0.44, r * 0.8); c.fillStyle = g; for (const [ax, ay, ar] of [[-0.5, 0, 0.55], [0.5, 0, 0.55], [0, -0.45, 0.65], [-0.2, 0.2, 0.55], [0.25, 0.2, 0.55]]) { c.beginPath(); c.arc(ax * r, ay * r, ar * r, 0, TAU); c.fill(); } c.beginPath(); c.arc(-0.5 * r, 0, 0.55 * r, 2.2, 5.2); c.arc(0, -0.45 * r, 0.65 * r, 3.4, 6.0); c.arc(0.5 * r, 0, 0.55 * r, 4.2, 7.2); c.stroke(); }
      else if (p.t === 4) { c.save(); c.rotate(-0.35); c.beginPath(); c.ellipse(0, r * 0.1, r * 0.75, r * 1.05, 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#3aa65a'; c.beginPath(); c.moveTo(-r * 0.4, -r * 0.85); c.lineTo(r * 0.4, -r * 0.85); c.lineTo(r * 0.15, -r * 1.15); c.lineTo(-r * 0.15, -r * 1.15); c.closePath(); c.fill(); c.stroke(); c.restore(); }
      else { c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.stroke(); if (p.t === 0) { c.fillStyle = '#3aa65a'; c.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * TAU / 5; c.lineTo(Math.cos(a) * r * 0.45, -r * 0.95 + Math.sin(a) * r * 0.2); c.lineTo(Math.cos(a + 0.6) * r * 0.2, -r * 0.95 + Math.sin(a + 0.6) * r * 0.1); } c.closePath(); c.fill(); c.stroke(); } else if (p.t === 2) { c.fillStyle = '#1d3f9b'; c.beginPath(); for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - Math.PI / 2; c.lineTo(Math.cos(a) * r * 0.3, -r * 0.85 + Math.sin(a) * r * 0.12); } c.closePath(); c.fill(); } else if (p.t === 5) { c.fillStyle = '#3aa65a'; c.beginPath(); c.ellipse(r * 0.25, -r * 1.0, r * 0.35, r * 0.15, -0.4, 0, TAU); c.fill(); c.stroke(); c.fillStyle = 'rgba(180,80,0,0.35)'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(Math.cos(i * 2.1) * r * 0.6, Math.sin(i * 3.3) * r * 0.6 + r * 0.1, r * 0.05, 0, TAU); c.fill(); } } }
    }
    if (p.sp === 1 || p.sp === 2) { c.save(); c.beginPath(); c.arc(0, 0, r * 0.98, 0, TAU); c.clip(); c.fillStyle = 'rgba(255,255,255,0.65)'; for (let i = -2; i <= 2; i++) { if (p.sp === 2) c.fillRect(-r, i * r * 0.4 - r * 0.07, r * 2, r * 0.14); else c.fillRect(i * r * 0.4 - r * 0.07, -r, r * 0.14, r * 2); } c.restore(); c.fillStyle = '#fff'; c.strokeStyle = '#2d1b4e'; c.lineWidth = 2; const ar = r * 0.3, dir = p.sp === 2 ? [1, 0] : [0, 1]; for (const sgn of [-1, 1]) { c.beginPath(); c.moveTo(dir[0] * sgn * r * 1.15, dir[1] * sgn * r * 1.15); c.lineTo(dir[0] * sgn * r * 0.8 + dir[1] * ar, dir[1] * sgn * r * 0.8 + dir[0] * ar); c.lineTo(dir[0] * sgn * r * 0.8 - dir[1] * ar, dir[1] * sgn * r * 0.8 - dir[0] * ar); c.closePath(); c.fill(); c.stroke(); } }
    if (p.sp === 3) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.globalAlpha = 0.6 + 0.4 * Math.sin(S.t * 8); c.beginPath(); c.arc(0, 0, r * 1.2, 0, TAU); c.stroke(); c.globalAlpha = 1; c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + S.t, rr2 = i % 2 ? r * 0.3 : r * 0.6; c.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2 - r * 0.9); } c.closePath(); c.fill(); }
    // face
    const fy = p.t === 3 ? r * 0.15 : r * 0.05, sc = o.sel ? 1.15 : 1; c.fillStyle = '#fff'; c.strokeStyle = '#2d1b4e'; c.lineWidth = Math.max(1.5, s * 0.03); const bl = ((S.t * 0.7 + p.born * 0.3 + p.t) % 3.3) < 0.1; c.beginPath(); c.ellipse(-r * 0.32, fy, r * 0.17 * sc, bl ? r * 0.03 : r * 0.21 * sc, 0, 0, TAU); c.ellipse(r * 0.32, fy, r * 0.17 * sc, bl ? r * 0.03 : r * 0.21 * sc, 0, 0, TAU); c.fill(); c.stroke();
    if (!bl) { c.fillStyle = '#111'; const lx = clamp((input.pointer.x - x) * 0.004, -1, 1) * r * 0.06; c.beginPath(); c.arc(-r * 0.32 + lx, fy + r * 0.02, r * 0.08, 0, TAU); c.arc(r * 0.32 + lx, fy + r * 0.02, r * 0.08, 0, TAU); c.fill(); }
    c.strokeStyle = '#2d1b4e'; c.lineWidth = Math.max(1.5, s * 0.035); c.beginPath(); if (o.sel || o.pop) { c.ellipse(0, fy + r * 0.45, r * 0.14, r * 0.17, 0, 0, TAU); } else c.arc(0, fy + r * 0.28, r * 0.2, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    c.restore();
  }
  function drawBackdrop(c) {
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#3b1170'); g.addColorStop(1, '#1b0a38'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (const b of bg) { c.globalAlpha = 0.16; c.fillStyle = TYPES[b.t].col; c.beginPath(); c.arc(b.x + Math.sin(b.ph) * 16, b.y, b.r, 0, TAU); c.fill(); } c.globalAlpha = 1;
    c.fillStyle = 'rgba(255,255,255,0.05)'; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(i * 220 + 40, 0); c.lineTo(i * 220 + 90, 0); c.lineTo(i * 220 + 240, H); c.lineTo(i * 220 + 100, H); c.fill(); }
  }
  function drawBoard(c) {
    const a = pj(0, 0), b = pj(N, 0), d = pj(N, N), e = pj(0, N), th = 20;
    c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.moveTo(a.x - 12, a.y + 14); c.lineTo(b.x + 12, b.y + 14); c.lineTo(d.x + 18, d.y + th + 16); c.lineTo(e.x - 18, e.y + th + 16); c.closePath(); c.fill();
    c.fillStyle = '#5a2a1a'; c.beginPath(); c.moveTo(e.x - 8, e.y); c.lineTo(d.x + 8, d.y); c.lineTo(d.x + 8, d.y + th); c.lineTo(e.x - 8, e.y + th); c.closePath(); c.fill(); const fg = c.createLinearGradient(0, e.y, 0, e.y + th); fg.addColorStop(0, '#a35a2a'); fg.addColorStop(1, '#5a2a1a'); c.fillStyle = fg; c.fill();
    c.fillStyle = '#7a3d1c'; c.beginPath(); c.moveTo(a.x - 12, a.y - 6); c.lineTo(b.x + 12, b.y - 6); c.lineTo(d.x + 10, d.y + 4); c.lineTo(e.x - 10, e.y + 4); c.closePath(); c.fill();
    for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) { const p0 = pj(q, r), p1 = pj(q + 1, r), p2 = pj(q + 1, r + 1), p3 = pj(q, r + 1), on = (r + q) % 2; c.fillStyle = on ? '#4a2a82' : '#3c2070'; c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.lineTo(p3.x, p3.y); c.closePath(); c.fill();
      if (B && B.ice[r][q] > 0) { c.fillStyle = B.ice[r][q] > 1 ? 'rgba(150,215,255,0.55)' : 'rgba(180,230,255,0.38)'; c.fill(); c.strokeStyle = '#d8f2ff'; c.lineWidth = 2; c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.moveTo(p0.x + (p1.x - p0.x) * 0.2, p0.y + (p3.y - p0.y) * 0.2); c.lineTo(p0.x + (p1.x - p0.x) * 0.5, p0.y + (p3.y - p0.y) * 0.1); c.stroke(); }
      if (B && B.goo[r][q]) { const m = pj(q + 0.5, r + 0.5); c.fillStyle = 'rgba(120,255,60,0.6)'; c.beginPath(); c.ellipse(m.x, m.y + m.s * 0.15, m.s * 0.5, m.s * 0.32, 0, 0, TAU); c.fill(); c.strokeStyle = '#3d9a1f'; c.lineWidth = 2; c.stroke(); c.fillStyle = 'rgba(255,255,255,0.7)'; const ph = (S.t + q * 0.3) % 1; c.beginPath(); c.arc(m.x + Math.sin(q + r) * m.s * 0.2, m.y - ph * m.s * 0.3, m.s * 0.05, 0, TAU); c.fill(); }
      c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = 1; c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.lineTo(p3.x, p3.y); c.closePath(); c.stroke(); }
  }
  function drawWorld(c) {
    drawBackdrop(c); if (S.mode === 'title') { for (let i = 0; i < 8; i++) { const t = i % 6, x = 180 + i * 85 + Math.sin(S.t + i) * 10, y = 330 + Math.sin(S.t * 1.5 + i) * 26; drawFruit(c, { t: t, sp: i === 3 ? 1 : i === 6 ? 3 : 0, scale: 1, born: i }, x, y, 130, {}); } return; }
    if (!B || S.mode === 'map') return; drawBoard(c);
    const ents = []; for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) { const p = B.g[r][q]; if (p) ents.push({ y: p.gy, p: p, r: r, c: q }); } for (const e of B.clearing) ents.push({ y: e.r, p: e.p, r: e.r, c: e.c, clr: e });
    ents.sort((a, b) => a.y - b.y);
    for (const e of ents) { const p = e.p, q = pj(p.gx + 0.5, p.gy + 0.5); let o = {}; if (e.clr) { const k = e.clr.t / 0.28; if (k >= 1) continue; c.globalAlpha = 1 - k; const sv = p.scale; p.scale = sv * (1 + k * 0.4); o.pop = true; drawFruit(c, p, q.x, q.y - q.s * 0.05, q.s, o); p.scale = sv; c.globalAlpha = 1; continue; }
      if (B.sel && B.sel[0] === e.r && B.sel[1] === e.c) { o.sel = true; c.fillStyle = 'rgba(255,255,255,0.28)'; c.beginPath(); c.ellipse(q.x, q.y + q.s * 0.15, q.s * 0.5, q.s * 0.36, 0, 0, TAU); c.fill(); }
      if (B.hintCells && B.hintCells.some((h) => h[0] === e.r && h[1] === e.c)) o.hint = true; const bob = o.sel ? Math.sin(S.t * 10) * 3 : 0; drawFruit(c, p, q.x, q.y - q.s * 0.05 + bob, q.s, o); }
    if (S.mode === 'play' && !S.auto && B.phase === 'idle') { const q = pj(B.cursor[1] + 0.5, B.cursor[0] + 0.5); if (S.kbd) { c.strokeStyle = '#ffe066'; c.lineWidth = 3; c.strokeRect(q.x - q.s * 0.46, q.y - q.s * 0.46, q.s * 0.92, q.s * 0.92); } }
    for (const p of parts) { const a = 1 - p.life / p.max; c.globalAlpha = Math.max(0, a); if (p.line) { c.strokeStyle = '#fff'; c.lineWidth = 16 * a; c.beginPath(); c.moveTo(p.line[0], p.line[1]); c.lineTo(p.line[2], p.line[3]); c.stroke(); } else { c.fillStyle = p.col; c.beginPath(); c.arc(p.x, p.y, p.size * (0.4 + a * 0.6), 0, TAU); c.fill(); } } c.globalAlpha = 1;
  }

  /* ---------- UI ---------- */
  function mapBtn(i) { const col = i % 5, row = Math.floor(i / 5); return { x: 130 + col * 140, y: 130 + row * 100, w: 112, h: 84 }; }
  function star(c, x, y, r, lit) { c.save(); c.translate(x, y); c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.fillStyle = lit ? '#ffd23f' : '#3b2a66'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = lit ? '#8a5a00' : '#1b0a38'; c.stroke(); c.restore(); }
  function drawHUD(c) {
    S.btn = {}; const d = B.d; PG.ui.panel(c, 10, 10, 250, 400, { color: 'rgba(26,8,52,0.88)', stroke: '#b46bff', lineWidth: 3 });
    PG.ui.text(c, 'LEVEL ' + (B.n + 1), 135, 36, { size: 26, color: '#fff', stroke: '#2d1b4e' }); PG.ui.text(c, 'GOAL', 135, 72, { size: 14, color: '#d8b8ff' }); PG.ui.text(c, d.name, 135, 96, { size: 16, color: '#ffe066' });
    let prog = ''; if (d.kind === 'score') prog = B.score.toLocaleString() + ' / ' + d.target.toLocaleString(); else if (d.kind === 'collect') prog = Math.min(B.collected, d.count) + ' / ' + d.count; else if (d.kind === 'ice') prog = B.ice.reduce((a, r) => a + r.reduce((x, y) => x + y, 0), 0) + ' ice left'; else if (d.kind === 'crate') prog = Math.max(0, B.crateLeft) + ' crates left'; else prog = B.goo.reduce((a, r) => a + r.filter((v) => v).length, 0) + ' goo left';
    if (d.kind === 'collect') drawFruit(c, { t: d.ct, sp: 0, scale: 1, born: 0 }, 135, 140, 60, {}); PG.ui.text(c, prog, 135, d.kind === 'collect' ? 182 : 140, { size: 22, color: B.goal ? '#7bf1a8' : '#fff', stroke: '#2d1b4e' });
    PG.ui.text(c, 'MOVES', 135, 232, { size: 14, color: '#d8b8ff' }); PG.ui.text(c, String(B.moves), 135, 272, { size: 56, color: B.moves <= 5 ? '#ff6b6b' : '#fff', stroke: '#2d1b4e', scale: B.moves <= 5 ? 1 + Math.sin(S.t * 8) * 0.05 : 1 });
    PG.ui.text(c, 'SCORE', 135, 316, { size: 14, color: '#d8b8ff' }); PG.ui.text(c, B.score.toLocaleString(), 135, 344, { size: 28, color: '#ffe066', stroke: '#3b2200' });
    for (let i = 0; i < 3; i++) { star(c, 62 + i * 73, 384, 15, B.score >= d.stars[i] && (i > 0 || B.goal)); } c.fillStyle = 'rgba(255,255,255,0.15)'; rr(c, 24, 400, 222, 6, 3); c.fill(); c.fillStyle = '#ffd23f'; rr(c, 24, 400, Math.max(4, 222 * clamp(B.score / d.stars[2], 0, 1)), 6, 3); c.fill();
    const mb = { x: 20, y: 424, w: 110, h: 34, label: 'MENU (Q)', color: '#4aa8e8', size: 15 }, hb = { x: 140, y: 424, w: 110, h: 34, label: 'HINT (H)', color: '#f2c14e', size: 15 }; S.btn.menu = mb; S.btn.hint = hb; PG.ui.button(game, c, mb); PG.ui.button(game, c, hb); if (PG.ui.clicked(game, hb) && B.phase === 'idle') { const m = bestMove(); if (m) B.hintCells = [[m[0], m[1]], [m[2], m[3]]]; }
    if (d.chaos) PG.ui.text(c, 'Gremlin strikes every ' + d.chaos + ' moves', 135, 480, { size: 12, color: '#ffb36b' });
    if (banner) { const k = Math.min(1, banner.t * 2, (1.6 - banner.t) * 5); PG.ui.text(c, banner.s, CX, 300, { size: banner.s.length > 18 ? 34 : 46, color: banner.c, stroke: '#2d1b4e', shadow: 'rgba(0,0,0,0.5)', alpha: Math.max(0, k), scale: 0.8 + 0.2 * Math.max(0, k) }); }
    for (const t of texts) PG.ui.text(c, t.s, t.x, t.y, { size: t.size, color: t.c, stroke: '#2d1b4e', alpha: Math.max(0, 1 - t.t) });
  }
  function drawOver(c) {
    const o = B.over, k = clamp(o.t * 2, 0, 1); c.fillStyle = 'rgba(15,4,32,' + 0.72 * k + ')'; c.fillRect(0, 0, W, H);
    PG.ui.panel(c, W / 2 - 240, 90, 480, 340, { color: 'rgba(36,12,66,0.98)', stroke: o.win ? '#ffd23f' : '#ff5d73', lineWidth: 4 });
    PG.ui.text(c, o.win ? 'LEVEL CLEAR!' : 'OUT OF MOVES!', W / 2, 140, { size: 44, color: o.win ? '#ffe066' : '#ff8fa3', stroke: '#2d1b4e' });
    if (o.win) { for (let i = 0; i < 3; i++) { const pop = clamp((o.t - 0.3 - i * 0.25) * 5, 0, 1); if (pop > 0) star(c, W / 2 + (i - 1) * 80, 210 - (i === 1 ? 10 : 0), 34 * (0.5 + 0.5 * pop), i < o.st); } PG.ui.text(c, B.score.toLocaleString() + ' pts', W / 2, 280, { size: 34, color: '#fff', stroke: '#2d1b4e' }); PG.ui.text(c, 'Rank: ' + rankOf(totalStars()) + '  (' + totalStars() + ' stars)', W / 2, 322, { size: 18, color: '#9bf6a0' }); }
    else { PG.ui.text(c, 'The fruit won this round.', W / 2, 220, { size: 20, color: '#d8b8ff' }); PG.ui.text(c, B.score.toLocaleString() + ' pts', W / 2, 270, { size: 30, color: '#fff', stroke: '#2d1b4e' }); }
    const b1 = { x: W / 2 - 215, y: 350, w: 130, h: 50, label: 'RETRY', color: '#ef8354', size: 20 }, b2 = { x: W / 2 - 70, y: 350, w: 140, h: 50, label: o.win ? 'NEXT' : 'LEVELS', color: '#2fbf71', size: 24 }, b3 = { x: W / 2 + 85, y: 350, w: 130, h: 50, label: 'LEVELS', color: '#4aa8e8', size: 20 }; S.btn.retry = b1; S.btn.next = b2; S.btn.map2 = b3; PG.ui.button(game, c, b1); PG.ui.button(game, c, b2); PG.ui.button(game, c, b3);
  }
  function drawMap(c) {
    S.btn = {}; c.fillStyle = 'rgba(15,4,32,0.55)'; c.fillRect(0, 0, W, H); PG.ui.text(c, 'PICK A LEVEL', W / 2, 54, { size: 42, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, 'Stars ' + totalStars() + '/' + NL * 3 + '  -  "' + rankOf(totalStars()) + '"', W / 2, 96, { size: 20, color: '#d8b8ff' });
    for (let i = 0; i < NL; i++) { const b = mapBtn(i), sel = S.cur === i, lk = !unlocked(i), lift = sel ? 6 : 0, st = S.stars[i] || 0, d = levelDef(i + 1);
      c.fillStyle = 'rgba(0,0,0,0.4)'; rr(c, b.x + 3, b.y + 10, b.w, b.h, 14); c.fill(); const g = c.createLinearGradient(0, b.y - lift, 0, b.y + b.h - lift); g.addColorStop(0, lk ? '#6c6288' : '#f0d8ff'); g.addColorStop(1, lk ? '#463e60' : '#a46bff'); c.fillStyle = g; rr(c, b.x, b.y - lift, b.w, b.h, 14); c.fill(); c.lineWidth = sel ? 4 : 2.5; c.strokeStyle = sel ? '#ffe066' : '#2d1b4e'; c.stroke();
      PG.ui.text(c, String(i + 1), b.x + b.w / 2, b.y - lift + 26, { size: 28, color: lk ? '#2d2745' : '#2d1b4e' }); if (!lk) { for (let k = 0; k < 3; k++) star(c, b.x + b.w / 2 + (k - 1) * 26, b.y - lift + 58, 10, k < st); PG.ui.text(c, ({ score: 'SCORE', collect: 'COLLECT', ice: 'ICE', crate: 'CRATES', goo: 'GOO' })[d.kind], b.x + b.w / 2, b.y - lift + 76, { size: 10, color: '#4a2a82' }); } else PG.ui.text(c, 'LOCKED', b.x + b.w / 2, b.y - lift + 60, { size: 14, color: '#2d2745' }); }
    const bb = { x: 20, y: 486, w: 120, h: 40, label: 'BACK', color: '#ef8354', size: 20 }; S.btn.back = bb; PG.ui.button(game, c, bb); PG.ui.text(c, 'Click a level, or arrows + Enter', W - 20, 506, { size: 15, align: 'right', color: '#fff' });
  }
  function drawTitle(c) {
    S.btn = {}; c.fillStyle = 'rgba(15,4,32,0.25)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'FRUIT', W / 2 - 100, 130, { size: 104, color: '#ff4d6d', stroke: '#2d1b4e', shadow: 'rgba(0,0,0,0.5)', rotate: -0.04 + Math.sin(S.t * 1.3) * 0.012 });
    PG.ui.text(c, 'FIASCO', W / 2 + 70, 214, { size: 100, color: '#ffe14d', stroke: '#4a2a00', shadow: 'rgba(0,0,0,0.5)', rotate: 0.03 + Math.sin(S.t * 1.1) * 0.012 });
    PG.ui.text(c, 'Match-3 with chaos. The fruit is panicking.', W / 2, 262, { size: 20, color: '#fff', stroke: '#2d1b4e' });
    const b = { x: W / 2 - 150, y: 420, w: 300, h: 64, label: 'PLAY', color: '#2fbf71', size: 32 }; S.btn.play = b; PG.ui.button(game, c, b); PG.ui.text(c, 'Stars ' + totalStars() + '/' + NL * 3, 20, 520, { size: 15, align: 'left', color: '#d8b8ff' });
  }
  function drawUI(c) { if (S.mode === 'title') drawTitle(c); else if (S.mode === 'map') drawMap(c); else if (S.mode === 'play' && B) { drawHUD(c); if (B.phase === 'over') drawOver(c); } }
  window.__ff = { S: S, B: () => B, setAuto: (v) => { S.auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
