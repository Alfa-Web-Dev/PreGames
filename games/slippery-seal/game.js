/* SLIPPERY SEAL - PreGames
 * Ice-sliding puzzle. Sheldon the Seal slides until something stops him. Eat all fish, then reach the igloo.
 * Keys: arrows/WASD slide, U/Z undo, R reset, H hint, Q level map.  Mouse/touch: swipe, or tap a side of the seal.
 * Levels are generated from fixed seeds and verified solvable by a BFS solver (par = optimal slides).
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU, rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'slippery-seal', title: 'Slippery Seal', width: W, height: H, bg: '#0b2a4a' });
  const audio = game.audio, input = game.input, fx = game.fx;
  const NL = 30;
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]], ARR = { '^': 0, '>': 1, 'v': 2, '<': 3 }, ARRCH = '^>v<';
  const RANKS = [[0, 'Ice Cube Intern'], [12, 'Belly Flopper'], [27, 'Slippery Rookie'], [42, 'Glide Guru'], [58, 'Flipper Pro'], [74, 'Arctic Legend'], [87, 'Supreme Seal Majesty']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };
  const WORLDS = ['Chilly Beginnings', 'Slippery Slope Inc.', 'Absolute Zero Chill'];
  const Q = {
    bump: ['Bonk.', 'Physics said no.', 'Ow. Ice is hard.', 'Wall: 1, Seal: 0.', 'Not that way!'],
    fall: ['Glug glug.', 'Gary: "Told you. Not really."', 'Wet. Cold. Regret.', 'Seals CAN swim. Dignity cannot.', 'Splash! 10/10 form.'],
    win: ['Fish consumed. Dignity not found.', 'Sheldon is a certified slider!', 'Gary: "I helped." (He did not.)', 'Smooth like butter. Cold butter.', 'Igloo secured. Nap time.'],
    hint: ['Gary says: that way. Probably.', 'Gary points confidently at something.', 'Gary: "Trust me, I\'m a penguin."'],
    stuck: ['Dead end! Press U to undo.', 'Hmm. Sheldon is stuck. Undo (U)!', 'No way out from here. Undo (U)!'],
    undo: ['Time rewinds. Fish are unimpressed.', 'Undo! Nobody saw that.', 'Rewind: ice edition.']
  };
  const TUT = { 0: 'Arrow keys / swipe: Sheldon slides until something stops him. Eat all fish, then slide into the igloo!', 1: 'Rocks stop you. Plan where to stop!', 4: 'Water holes: cold. Gary says "it\'s fine". It is not.', 7: 'Snow banks stop you instantly. Fluffy brakes!', 12: 'Arrow tiles turn you mid-slide. Wheee!' };
  const SONG = (function () {
    const ch = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
    const bass = [], arp = [], lead = [], r = PG.seeded(21), sc = [76, 79, 81, 84, 88];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 8 === 0 ? c[0] - 12 : i % 8 === 4 ? c[2] - 12 : 0); arp.push(i % 2 ? 0 : c[(i >> 1) % 3] + 12); lead.push(i % 4 === 2 && r() < 0.6 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 96, bass: bass, arp: arp, lead: lead, leadType: 'triangle', drums: 'k...h...s...h...' };
  })();

  /* ---------------- puzzle core ---------------- */
  function slide(L, x, y, d, mask) {
    const path = [{ x: x, y: y, d: d, fish: -1 }]; let dead = false, bump = false, end = 'wall', steps = 0;
    while (steps++ < 64) {
      const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h || L.cells[ny * L.w + nx] === '#') { bump = true; break; }
      x = nx; y = ny;
      const fi = L.fishAt[y * L.w + x]; let ate = -1;
      if (fi >= 0 && !(mask & (1 << fi))) { mask |= 1 << fi; ate = fi; }
      const ch = L.cells[y * L.w + x], node = { x: x, y: y, d: d, fish: ate };
      path.push(node);
      if (ch === 'o') { dead = true; end = 'water'; break; }
      if (ch === 's') { end = 'snow'; break; }
      if (ch === 'G') { end = 'igloo'; break; }
      if (ARR[ch] !== undefined) { d = ARR[ch]; node.turn = d; }
    }
    return { path: path, x: x, y: y, m: mask, dead: dead, bump: bump, end: end, d: d };
  }
  function solve(L, sx, sy, m0) {
    const full = (1 << L.fish.length) - 1, key = (x, y, m) => (y * L.w + x) * 64 + m, prev = new Map(), q = [[sx, sy, m0]];
    prev.set(key(sx, sy, m0), null);
    for (let qi = 0; qi < q.length; qi++) {
      const s = q[qi];
      for (let d = 0; d < 4; d++) {
        const r = slide(L, s[0], s[1], d, s[2]);
        if (r.dead || (r.x === s[0] && r.y === s[1] && r.m === s[2])) continue;
        const k = key(r.x, r.y, r.m); if (prev.has(k)) continue;
        prev.set(k, { from: key(s[0], s[1], s[2]), d: d }); q.push([r.x, r.y, r.m]);
        if (L.cells[r.y * L.w + r.x] === 'G' && r.m === full) { const dirs = []; let cur = prev.get(k); while (cur) { dirs.push(cur.d); cur = prev.get(cur.from); } return dirs.reverse(); }
      }
    }
    return null;
  }
  function params(n) {
    const w = 7 + (n >= 8 ? 1 : 0) + (n >= 18 ? 1 : 0), h = 6 + (n >= 12 ? 1 : 0), cells = w * h, minPar = 2 + Math.floor(n * 0.3);
    return { w: w, h: h, rocks: Math.round(cells * (0.15 + n * 0.0016)), fish: Math.min(5, 1 + Math.floor(n / 6)), water: n >= 4 ? Math.min(4, 1 + Math.floor((n - 4) / 6)) : 0,
      snow: n >= 7 ? Math.min(3, 1 + Math.floor((n - 7) / 8)) : 0, arrows: n >= 12 ? Math.min(3, 1 + Math.floor((n - 12) / 6)) : 0, minPar: minPar, maxPar: minPar + 1 + Math.floor(n / 4) };
  }
  const levelCache = {};
  function getLevel(n) {
    if (levelCache[n]) return levelCache[n];
    const P = params(n), rnd = PG.seeded(4000 + n * 131); let best = null, bestScore = 1e9;
    for (let att = 0; att < 3000; att++) {
      const cells = new Array(P.w * P.h).fill('.'), free = []; for (let i = 0; i < P.w * P.h; i++) free.push(i);
      const take = () => free.splice(Math.floor(rnd() * free.length), 1)[0];
      for (let i = 0; i < P.rocks; i++) cells[take()] = '#';
      for (let i = 0; i < P.water; i++) cells[take()] = 'o';
      for (let i = 0; i < P.snow; i++) cells[take()] = 's';
      for (let i = 0; i < P.arrows; i++) cells[take()] = ARRCH[Math.floor(rnd() * 4)];
      const g = take(); cells[g] = 'G';
      const fish = []; for (let i = 0; i < P.fish; i++) { const f = take(); fish.push({ x: f % P.w, y: Math.floor(f / P.w) }); }
      const st = take(), L = { w: P.w, h: P.h, cells: cells, fish: fish, start: { x: st % P.w, y: Math.floor(st / P.w) }, fishAt: new Int8Array(P.w * P.h).fill(-1) };
      fish.forEach((f, i) => { L.fishAt[f.y * P.w + f.x] = i; });
      const sol = solve(L, L.start.x, L.start.y, 0); if (!sol) continue;
      const sc = sol.length < P.minPar ? (P.minPar - sol.length) * 3 : sol.length > P.maxPar ? sol.length - P.maxPar : 0;
      if (sc < bestScore) { bestScore = sc; L.sol = sol; L.par = sol.length; best = L; }
      if (sc === 0 && att > 25) break;
    }
    levelCache[n] = best; return best;
  }

  /* ---------------- state ---------------- */
  const S = { mode: 'title', t: 0, stars: PG.save.get('ss-stars', []), pts: PG.save.get('ss-pts', []), cur: 0, btn: {}, shakeX: 0, quip: '', quipT: 0, auto: /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : ''), botT: 0, mapT: 0, started: false };
  let P = null, parts = [], texts = [], CAM = null, snow = [];
  for (let i = 0; i < 90; i++) snow.push({ x: rand(0, W), y: rand(0, H), z: rand(0.3, 1), ph: rand(0, TAU) });
  const totalStars = () => S.stars.reduce((a, b) => a + (b || 0), 0), totalPts = () => S.pts.reduce((a, b) => a + (b || 0), 0);
  const firstOpen = () => { let i = 0; while (i < NL && (S.stars[i] || 0) > 0) i++; return Math.min(i, NL - 1); };
  const unlocked = (n) => n <= firstOpen() || (S.stars[n] || 0) > 0;
  function say(m, t) { S.quip = m; S.quipT = t || 2.2; }
  function ptext(str, x, y, col, size) { texts.push({ str: str, x: x, y: y, col: col || '#fff', size: size || 24, t: 0 }); }
  function puff(x, y, o) { const n = o.count || 8, cols = Array.isArray(o.color) ? o.color : [o.color || '#fff']; for (let i = 0; i < n; i++) { const a = rand(0, TAU), sp = rand(o.speed * 0.3 || 30, o.speed || 120); parts.push({ x: x, y: y, vx: Math.cos(a) * sp * (o.flat ? 1.4 : 1), vy: Math.sin(a) * sp * (o.flat ? 0.4 : 1) - (o.up || 0), g: o.g === undefined ? 260 : o.g, life: 0, max: rand(0.4, 0.9) * (o.life || 1), col: pick(cols), size: rand(o.size * 0.6 || 2, o.size || 5) }); } }
  function setCam(L) {
    const zn = 8, zf = zn + L.h, tn = Math.min(104, 880 / L.w), F = tn * zn, span = 290, K = span / (1 / zn - 1 / zf);
    CAM = { zn: zn, F: F, K: K, HOR: 452 - K / zn, w: L.w, h: L.h, sway: 0, bob: 0 };
  }
  function pp(gx, gy) { const z = CAM.zn + (CAM.h - gy), s = CAM.F / z; return { x: W / 2 + (gx - CAM.w / 2) * s + CAM.sway, y: CAM.HOR + CAM.K / z + CAM.bob, s: s }; }
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >> 13)) * 1274126177 | 0; return ((h ^ (h >> 16)) >>> 0) / 4294967296; };

  /* ---------------- flow ---------------- */
  function startLevel(n) {
    const L = getLevel(n); setCam(L);
    P = { n: n, L: L, x: L.start.x, y: L.start.y, mask: 0, disp: 0, moves: 0, hist: [], anim: null, falls: 0, hinted: false, hintDir: -1, stuck: false, t: 0, face: 1, squash: 0, fall: null, win: null, gx: L.start.x, gy: L.start.y, spin: 0, slideT: 0, sol: L.sol.length, tut: TUT[n] || '', tutT: TUT[n] ? 9 : 0, quipDone: 0 };
    S.mode = 'play'; S.cur = n; parts = []; texts = []; S.quipT = 0;
    if (!S.started) { S.started = true; game.report('start'); }
    audio.music.start(SONG);
  }
  function refreshSol() { const s = solve(P.L, P.x, P.y, P.mask); P.stuck = !s; P.sol = s ? s.length : -1; P.solDirs = s; }
  function tryMove(d) {
    if (!P || P.anim || P.win || P.fall) return;
    const r = slide(P.L, P.x, P.y, d, P.mask); P.face = (d === 1 ? 1 : d === 3 ? -1 : P.face); P.hintDir = -1; P.tutT = Math.min(P.tutT, 1.2);
    if (r.path.length === 1) { bonk(d); return; }
    P.hist.push({ x: P.x, y: P.y, mask: P.mask, moves: P.moves, face: P.face });
    P.anim = { path: r.path, res: r, k: 0, p: 0, t: 0 }; audio.sfx('whoosh', 1.1);
  }
  function bonk(d) {
    const q = pp(P.x + 0.5, P.y + 0.5); P.squash = 0.8; audio.sfx('thud', 1.3); fx.shake(3);
    puff(q.x + DIRS[d][0] * q.s * 0.4, q.y - q.s * 0.2, { count: 6, color: ['#fff', '#cfefff'], speed: 90, size: 4, g: 200 });
    if (Math.random() < 0.35) say(pick(Q.bump), 1.4);
  }
  function undo() {
    if (!P || P.anim || P.win || P.fall || !P.hist.length) return;
    const h = P.hist.pop(); P.x = h.x; P.y = h.y; P.mask = h.mask; P.disp = h.mask; P.moves = h.moves; P.face = h.face; P.gx = P.x; P.gy = P.y; P.hintDir = -1;
    audio.sfx('blep', 1.2); say(pick(Q.undo), 1.2); refreshSol();
  }
  function hint() {
    if (!P || P.anim || P.win || P.fall) return;
    refreshSol(); if (!P.solDirs) { say(pick(Q.stuck), 2.4); return; }
    P.hintDir = P.solDirs[0]; P.hinted = true; audio.sfx('tick', 1.5); say(pick(Q.hint), 2.2);
  }
  function arrive(nd) {
    const q = pp(nd.x + 0.5, nd.y + 0.5);
    if (nd.fish >= 0) { P.disp |= 1 << nd.fish; P.eaten = (P.eaten || 0) + 1; audio.sfx('chime', 2 * P.eaten); ptext('NOM!', q.x, q.y - q.s * 0.6, '#ffd166', 26); puff(q.x, q.y - q.s * 0.3, { count: 12, color: ['#ffd166', '#ff9f1c', '#fff'], speed: 160, size: 5, up: 60 }); fx.shake(2); }
    if (nd.turn !== undefined) { audio.sfx('tick', 1.8); puff(q.x, q.y, { count: 6, color: ['#7fd4ff', '#fff'], speed: 100, size: 4 }); }
  }
  function finishSlide() {
    const a = P.anim, r = a.res; P.anim = null; P.x = r.x; P.y = r.y; P.squash = 1;
    const q = pp(r.x + 0.5, r.y + 0.5);
    if (r.dead) { P.fall = { t: 0 }; audio.sfx('plop', 0.8); puff(q.x, q.y, { count: 22, color: ['#bfe9ff', '#5fb3e8', '#fff'], speed: 220, size: 6, up: 160 }); fx.shake(5); fx.flash('#3ab0ff', 0.15); return; }
    P.mask = r.m; P.disp = r.m; P.moves++; P.face = (r.d === 1 ? 1 : r.d === 3 ? -1 : P.face);
    if (r.end === 'snow') { audio.sfx('plop', 1.4); puff(q.x, q.y - q.s * 0.2, { count: 14, color: ['#fff', '#e6f6ff'], speed: 120, size: 6, g: 120 }); }
    else if (r.bump) { audio.sfx('thud', 1.1); fx.shake(3); puff(q.x + DIRS[r.d][0] * q.s * 0.4, q.y - q.s * 0.2, { count: 8, color: ['#fff', '#cfefff'], speed: 110, size: 4, g: 200 }); }
    const full = (1 << P.L.fish.length) - 1;
    if (r.end === 'igloo') { if (r.m === full) { complete(); return; } else { say('Igloo is closed. ' + (P.L.fish.length - bitc(r.m)) + ' fish left!', 1.8); } }
    refreshSol(); if (P.stuck) { say(pick(Q.stuck), 3); audio.sfx('hurt', 0.7); }
  }
  const bitc = (m) => { let c = 0; while (m) { c += m & 1; m >>= 1; } return c; };
  function complete() {
    const par = P.L.par, mv = P.moves; let st = mv <= par ? 3 : mv <= par + 3 ? 2 : 1; if (P.hinted) st = Math.min(st, 2);
    const pts = st * 100 + Math.max(0, (par + 3 - mv) * 10) + P.L.fish.length * 20;
    P.win = { t: 0, st: st, pts: pts, rec: st > (S.stars[P.n] || 0) };
    S.stars[P.n] = Math.max(S.stars[P.n] || 0, st); S.pts[P.n] = Math.max(S.pts[P.n] || 0, pts); for (let i = 0; i < NL; i++) { S.stars[i] = S.stars[i] || 0; S.pts[i] = S.pts[i] || 0; }
    PG.save.set('ss-stars', S.stars); PG.save.set('ss-pts', S.pts);
    const best = Math.max(PG.save.get('ss-best', 0), totalPts()); PG.save.set('ss-best', best);
    audio.sfx('win'); fx.flash('#fff', 0.25); say(pick(Q.win), 4);
    game.report('gameover', { score: totalPts(), best: best, level: P.n + 1, stars: st });
    const q = pp(P.x + 0.5, P.y + 0.5); for (let i = 0; i < 70; i++) parts.push({ x: q.x, y: q.y - q.s * 0.6, vx: rand(-260, 260), vy: rand(-420, -120), g: 520, life: 0, max: rand(1, 1.8), col: pick(['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#fff']), size: rand(4, 8), conf: true });
  }
  function nextLevel() { if (P.n + 1 >= NL) { S.mode = 'end'; S.endT = 0; audio.music.stop(); audio.sfx('win'); return; } startLevel(P.n + 1); }

  /* ---------------- update ---------------- */
  function bot(dt) {
    if (!P || P.anim || P.fall) return; S.botT -= dt; if (S.botT > 0) return; S.botT = 0.25;
    if (P.win) { if (P.win.t > 1.2) nextLevel(); return; }
    refreshSol(); if (!P.solDirs) { undo(); return; } tryMove(P.solDirs[0]);
  }
  function updatePlay(dt) {
    P.t += dt; CAM.sway = Math.sin(S.t * 0.5) * 5; CAM.bob = Math.sin(S.t * 1.1) * 2;
    P.squash = Math.max(0, P.squash - dt * 3.2); P.tutT = Math.max(0, P.tutT - dt);
    if (P.anim) {
      const a = P.anim; a.t += dt; a.p += (6 + 9 * Math.min(1, a.t / 0.22)) * dt; const last = a.path.length - 1;
      while (a.k < last && a.p >= a.k + 1) { a.k++; const nd = a.path[a.k]; if (nd.d === 1) P.face = 1; else if (nd.d === 3) P.face = -1; arrive(nd); }
      const i = Math.min(Math.floor(a.p), last), f = a.p - i, A = a.path[i], B = a.path[Math.min(i + 1, last)];
      P.gx = A.x + (B.x - A.x) * f; P.gy = A.y + (B.y - A.y) * f; P.slideT = 1;
      if (Math.random() < 0.6) { const q = pp(P.gx + 0.5, P.gy + 0.5); parts.push({ x: q.x + rand(-6, 6), y: q.y - 2, vx: rand(-30, 30), vy: rand(-60, -10), g: 60, life: 0, max: rand(0.3, 0.6), col: '#e8f8ff', size: rand(2, 5) * q.s / 90 }); }
      if (a.p >= last) { P.gx = a.path[last].x; P.gy = a.path[last].y; finishSlide(); }
    } else P.slideT = Math.max(0, P.slideT - dt * 6);
    if (P.fall) { P.fall.t += dt; if (P.fall.t > 0.9) { const h = P.hist.pop(); P.x = h.x; P.y = h.y; P.mask = h.mask; P.disp = h.mask; P.moves = h.moves; P.gx = P.x; P.gy = P.y; P.falls++; P.fall = null; say(pick(Q.fall), 2); refreshSol(); } }
    if (P.win) { P.win.t += dt; if (P.win.t > 0.6 && !P.win.sfx) { P.win.sfx = 1; } }
    if (S.auto) bot(dt); else if (!P.win && !P.anim && !P.fall) {
      let d = -1;
      if (input.pressed('ArrowUp', 'KeyW')) d = 0; else if (input.pressed('ArrowRight', 'KeyD')) d = 1; else if (input.pressed('ArrowDown', 'KeyS')) d = 2; else if (input.pressed('ArrowLeft', 'KeyA')) d = 3;
      if (d >= 0) tryMove(d);
      if (input.pressed('KeyU', 'KeyZ', 'Backspace')) undo(); if (input.pressed('KeyR')) resetLevel(); if (input.pressed('KeyH')) hint(); if (input.pressed('KeyQ')) toMap();
      const p = input.pointer;
      if (p.pressed) { S.pd = { x: p.x, y: p.y }; S.pdBtn = false; for (const k in S.btn) if (PG.ui.hit(p.x, p.y, S.btn[k])) S.pdBtn = true; }
      if (p.released && S.pd && !S.pdBtn) {
        const dx = p.x - S.pd.x, dy = p.y - S.pd.y; let dd = -1;
        if (Math.hypot(dx, dy) > 28) dd = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
        else { const q = pp(P.x + 0.5, P.y + 0.5), ex = p.x - q.x, ey = p.y - (q.y - q.s * 0.3); dd = Math.abs(ex) > Math.abs(ey) * 1.1 ? (ex > 0 ? 1 : 3) : (ey > 0 ? 2 : 0); }
        if (p.y > 60 && p.y < 470) tryMove(dd); S.pd = null;
      }
    } else if (P.win && !S.auto) { if (P.win.t > 0.9 && (input.pressed('Enter', 'Space', 'KeyN'))) nextLevel(); if (input.pressed('KeyR')) resetLevel(); if (input.pressed('KeyQ')) toMap(); }
    if (P.win || P.fall || P.anim) { /* buttons inactive during anim except in win */ }
    if (S.quipT > 0) S.quipT -= dt;
  }
  function resetLevel() { if (!P) return; audio.sfx('click'); const n = P.n, hh = P.hinted; startLevel(n); P.hinted = hh; }
  function toMap() { S.mode = 'map'; S.cur = P ? P.n : S.cur; audio.sfx('click'); }
  function updateParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.life > p.max) parts.splice(i, 1); }
    for (let i = texts.length - 1; i >= 0; i--) { texts[i].t += dt; texts[i].y -= 40 * dt; if (texts[i].t > 0.9) texts.splice(i, 1); }
    for (const s of snow) { s.y += (30 + 60 * s.z) * dt; s.x += Math.sin(S.t * 0.8 + s.ph) * 20 * dt * s.z; if (s.y > H + 5) { s.y = -5; s.x = rand(0, W); } }
  }
  const scene = {
    enter() { }, update(dt) {
      S.t += dt; updateParts(dt);
      if (S.mode === 'title') {
        if (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.play || {})) { audio.unlock(); audio.sfx('click'); audio.music.start(SONG); startLevel(firstOpen()); }
        else if (PG.ui.clicked(game, S.btn.levels || {}) || input.pressed('KeyL')) { audio.sfx('click'); audio.music.start(SONG); S.mode = 'map'; S.cur = firstOpen(); }
        if (S.auto && S.t > 0.3) startLevel(0);
      } else if (S.mode === 'map') {
        let c = S.cur; if (input.pressed('ArrowRight', 'KeyD')) c++; if (input.pressed('ArrowLeft', 'KeyA')) c--; if (input.pressed('ArrowDown', 'KeyS')) c += 10; if (input.pressed('ArrowUp', 'KeyW')) c -= 10;
        c = clamp(c, 0, NL - 1); if (c !== S.cur) { S.cur = c; audio.sfx('tick', 1.3); }
        if (input.pressed('Enter', 'Space') && unlocked(S.cur)) { audio.sfx('click'); startLevel(S.cur); }
        const p = input.pointer; for (let i = 0; i < NL; i++) { const b = mapBtn(i); if (PG.ui.hit(p.x, p.y, b)) { if (p.moved) S.cur = i; if (p.pressed) { S.cur = i; if (unlocked(i)) { audio.sfx('click'); startLevel(i); } else { audio.sfx('hurt', 0.8); say('Locked! Finish earlier levels first.', 1.5); } } } }
        if (PG.ui.clicked(game, S.btn.back || {}) || input.pressed('KeyQ')) { audio.sfx('click'); S.mode = 'title'; }
        if (S.quipT > 0) S.quipT -= dt;
      } else if (S.mode === 'play' && P) {
        updatePlay(dt);
        if (!S.auto) {
          if (P.win && P.win.t > 0.9) { if (PG.ui.clicked(game, S.btn.next || {})) { audio.sfx('click'); nextLevel(); } else if (PG.ui.clicked(game, S.btn.retry || {})) resetLevel(); else if (PG.ui.clicked(game, S.btn.map2 || {})) toMap(); }
          else if (!P.win) { if (PG.ui.clicked(game, S.btn.undo || {})) undo(); else if (PG.ui.clicked(game, S.btn.reset || {})) resetLevel(); else if (PG.ui.clicked(game, S.btn.hint || {})) hint(); else if (PG.ui.clicked(game, S.btn.map || {})) toMap(); }
        }
      } else if (S.mode === 'end') { S.endT += dt; if (S.endT > 0.8 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.endmap || {}))) { audio.music.start(SONG); S.mode = 'map'; } }
    }, draw(c) { drawWorld(c); }, drawUI(c) { drawUI(c); }
  };

  /* ---------------- drawing helpers ---------------- */
  function ell(c, x, y, rx, ry, rot) { c.beginPath(); c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot || 0, 0, TAU); }
  function quad(c, a, b, d, e) { c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(d.x, d.y); c.lineTo(e.x, e.y); c.closePath(); }
  function drawBackground(c) {
    const t = S.t, hz = 132;
    let g = c.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, '#050c26'); g.addColorStop(0.6, '#173a73'); g.addColorStop(1, '#4a8cc4'); c.fillStyle = g; c.fillRect(0, 0, W, hz + 2);
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) { const col = ['rgba(60,255,170,', 'rgba(120,120,255,', 'rgba(60,220,255,'][k]; c.beginPath(); c.moveTo(0, 0); for (let x = 0; x <= W; x += 24) c.lineTo(x, 28 + k * 18 + Math.sin(x * 0.012 + t * (0.4 + k * 0.15) + k * 2) * 20 + Math.sin(x * 0.03 + t * 0.7) * 6); for (let x = W; x >= 0; x -= 24) c.lineTo(x, 70 + k * 18 + Math.sin(x * 0.01 + t * 0.3 + k) * 26); c.closePath(); g = c.createLinearGradient(0, 10, 0, 110); g.addColorStop(0, col + '0.0)'); g.addColorStop(0.4, col + '0.28)'); g.addColorStop(1, col + '0.0)'); c.fillStyle = g; c.fill(); }
    c.restore();
    for (let i = 0; i < 40; i++) { const x = hash(i, 1) * W, y = hash(i, 2) * 80; c.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + i)); c.fillStyle = '#fff'; c.fillRect(x, y, 2, 2); } c.globalAlpha = 1;
    const sway = CAM ? CAM.sway : 0;
    [[0.25, '#2a5e92', 70, 0.012], [0.5, '#3d7cb3', 46, 0.02]].forEach((m) => { c.fillStyle = m[1]; c.beginPath(); c.moveTo(0, hz + 2); for (let x = 0; x <= W + 40; x += 40) c.lineTo(x, hz - 6 - (Math.abs(Math.sin(x * m[3] + m[0] * 9)) * m[2])); c.lineTo(W + 40, hz + 2); c.fill(); });
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.moveTo(0, hz + 2); for (let x = 0; x <= W + 40; x += 40) c.lineTo(x, hz - 6 - Math.abs(Math.sin(x * 0.02 + 4.5)) * 46 + 12); c.lineTo(W, hz + 2); c.globalAlpha = 0.18; c.fill(); c.globalAlpha = 1;
    g = c.createLinearGradient(0, hz, 0, H); g.addColorStop(0, '#2c7fb8'); g.addColorStop(0.35, '#16578f'); g.addColorStop(1, '#082a52'); c.fillStyle = g; c.fillRect(0, hz, W, H - hz);
    c.strokeStyle = 'rgba(190,235,255,0.22)'; c.lineWidth = 2;
    for (let i = 0; i < 26; i++) { const k = i / 26, y = hz + 6 + k * k * (H - hz), amp = 4 + k * 22, x0 = ((hash(i, 7) * W + t * (10 + k * 40) * (i % 2 ? 1 : -1)) % (W + 200) + W + 200) % (W + 200) - 100; c.beginPath(); c.moveTo(x0, y); c.quadraticCurveTo(x0 + amp * 2, y - amp * 0.25, x0 + amp * 4, y); c.stroke(); }
    for (let i = 0; i < 4; i++) { const k = 0.1 + hash(i, 9) * 0.25, x = ((hash(i, 3) * W + t * 6 * (1 + i)) % (W + 160)) - 80 + sway * k, y = hz + 14 + i * 12, sz = 24 + i * 6; c.fillStyle = '#e9f7ff'; c.beginPath(); c.moveTo(x - sz, y); c.lineTo(x - sz * 0.4, y - sz * 0.8); c.lineTo(x + sz * 0.1, y - sz * 0.5); c.lineTo(x + sz * 0.6, y - sz * 1.0); c.lineTo(x + sz, y); c.closePath(); c.fill(); c.fillStyle = 'rgba(30,90,150,0.5)'; ell(c, x, y + 2, sz, 4); c.fill(); }
  }
  function drawSnow(c, front) { c.fillStyle = '#fff'; for (const s of snow) { if ((s.z > 0.65) !== front) continue; c.globalAlpha = 0.35 + s.z * 0.5; c.beginPath(); c.arc(s.x, s.y, 1 + s.z * 2.2, 0, TAU); c.fill(); } c.globalAlpha = 1; }
  function drawSlab(c, L, disp, tint) {
    // shadow in the sea
    const a = pp(0, L.h), b = pp(L.w, L.h), cc = pp(L.w, 0), d = pp(0, 0), th = 0.55;
    c.fillStyle = 'rgba(4,20,50,0.35)'; quad(c, { x: a.x - 10, y: a.y + a.s * th + 12 }, { x: b.x + 10, y: b.y + b.s * th + 12 }, { x: cc.x + 14, y: cc.y + 8 }, { x: d.x - 14, y: d.y + 8 }); c.fill();
    // front face
    let g = c.createLinearGradient(0, a.y, 0, a.y + a.s * th); g.addColorStop(0, '#9fd8f5'); g.addColorStop(1, '#3d86bd');
    c.fillStyle = g; quad(c, a, b, { x: b.x, y: b.y + b.s * th }, { x: a.x, y: a.y + a.s * th }); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(a.x, a.y + 2); c.lineTo(b.x, b.y + 2); c.stroke();
    c.fillStyle = '#cdeeff'; for (let i = 0; i < L.w; i++) { const p0 = pp(i + 0.15, L.h), p1 = pp(i + 0.15 + 0.2 + hash(i, 5) * 0.15, L.h), hh = (0.18 + hash(i, 4) * 0.35) * p0.s; c.beginPath(); c.moveTo(p0.x, p0.y + p0.s * th - 1); c.lineTo(p1.x, p1.y + p1.s * th - 1); c.lineTo((p0.x + p1.x) / 2, p0.y + p0.s * th + hh); c.closePath(); c.fill(); }
    // tiles back to front
    for (let r = 0; r < L.h; r++) for (let x = 0; x < L.w; x++) {
      const ch = L.cells[r * L.w + x], A = pp(x, r), B = pp(x + 1, r), C = pp(x + 1, r + 1), D = pp(x, r + 1), far = 1 - r / L.h;
      if (ch === 'o') {
        c.fillStyle = '#0b3a6b'; quad(c, A, B, C, D); c.fill();
        const wg = c.createLinearGradient(0, A.y, 0, D.y); wg.addColorStop(0, '#0e5a9b'); wg.addColorStop(1, '#1383c9'); c.fillStyle = wg; quad(c, A, B, C, D); c.fill();
        c.fillStyle = '#5aa6d6'; quad(c, A, B, { x: B.x, y: B.y + B.s * 0.32 }, { x: A.x, y: A.y + A.s * 0.32 }); c.fill();
        c.fillStyle = 'rgba(0,30,70,0.35)'; quad(c, { x: A.x, y: A.y + A.s * 0.32 }, { x: B.x, y: B.y + B.s * 0.32 }, { x: B.x, y: B.y + B.s * 0.5 }, { x: A.x, y: A.y + A.s * 0.5 }); c.fill();
        c.strokeStyle = 'rgba(190,235,255,0.5)'; c.lineWidth = 1.5; for (let k = 0; k < 2; k++) { const ph = (S.t * 0.6 + k * 0.5 + hash(x, r)) % 1, m = pp(x + 0.5, r + 0.5); ell(c, m.x, m.y + m.s * 0.12, m.s * (0.1 + ph * 0.28), m.s * (0.04 + ph * 0.1)); c.globalAlpha = 1 - ph; c.stroke(); c.globalAlpha = 1; }
        continue;
      }
      const base = (x + r) % 2 ? '#e4f8ff' : '#d3effc'; c.fillStyle = PG.mix(base, '#8fc3e6', far * 0.38); quad(c, A, B, C, D); c.fill();
      const lg = c.createLinearGradient(0, A.y, 0, D.y); lg.addColorStop(0, 'rgba(255,255,255,0.0)'); lg.addColorStop(1, 'rgba(255,255,255,0.28)'); c.fillStyle = lg; quad(c, A, B, C, D); c.fill();
      c.strokeStyle = 'rgba(120,180,220,0.55)'; c.lineWidth = 1.5; quad(c, A, B, C, D); c.stroke();
      if (hash(x, r) < 0.5) { const m = pp(x + 0.25 + hash(r, x) * 0.3, r + 0.3 + hash(x, x + r) * 0.3), m2 = pp(x + 0.5 + hash(r, x) * 0.3, r + 0.2 + hash(x, x + r) * 0.3); c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(m.x, m.y); c.lineTo(m2.x + 4, m2.y - 3); c.stroke(); }
      if (ARR[ch] !== undefined) {
        const d = ARR[ch], m = pp(x + 0.5, r + 0.5), dv = DIRS[d], pv = [-dv[1], dv[0]], ph = (S.t * 1.5) % 1;
        c.fillStyle = 'rgba(40,150,230,0.35)'; quad(c, pp(x + 0.08, r + 0.08), pp(x + 0.92, r + 0.08), pp(x + 0.92, r + 0.92), pp(x + 0.08, r + 0.92)); c.fill();
        for (let k = 0; k < 2; k++) { const o = ((ph + k * 0.5) % 1 - 0.5) * 0.5, cx = x + 0.5 + dv[0] * o, cy = r + 0.5 + dv[1] * o; const pts = [[0.28, 0], [-0.1, 0.32], [-0.1, -0.32]].map((q) => pp(cx + dv[0] * q[0] + pv[0] * q[1], cy + dv[1] * q[0] + pv[1] * q[1])); c.fillStyle = k ? '#bfe9ff' : '#fff'; c.globalAlpha = 0.95 - Math.abs(o) * 1.2; c.beginPath(); c.moveTo(pts[0].x, pts[0].y); c.lineTo(pts[1].x, pts[1].y); c.lineTo(pts[2].x, pts[2].y); c.closePath(); c.fill(); c.globalAlpha = 1; }
      }
    }
  }
  function drawRock(c, x, y, s, seed) {
    const r = s * 0.4; c.fillStyle = 'rgba(10,40,80,0.3)'; ell(c, x + r * 0.2, y + r * 0.1, r * 1.1, r * 0.4); c.fill();
    c.save(); c.translate(x, y); const pts = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, rr = r * (0.85 + hash(seed, i) * 0.3); pts.push([Math.cos(a) * rr * 1.05, -r * 0.7 + Math.sin(a) * rr * 0.85]); }
    c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath();
    const g = c.createLinearGradient(-r, -r * 1.5, r, 0); g.addColorStop(0, '#b4bccb'); g.addColorStop(1, '#5a6378'); c.fillStyle = g; c.fill(); c.lineWidth = Math.max(2, s * 0.035); c.strokeStyle = '#2b3145'; c.lineJoin = 'round'; c.stroke();
    c.fillStyle = '#f4fbff'; c.beginPath(); c.ellipse(-r * 0.05, -r * 1.3, r * 0.75, r * 0.28, -0.05, 0, TAU); c.fill(); c.strokeStyle = 'rgba(43,49,69,0.6)'; c.lineWidth = 1.5; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-r * 0.6, -r * 0.8); c.lineTo(-r * 0.3, -r * 0.5); c.stroke(); c.restore();
  }
  function drawSnowBank(c, x, y, s) {
    const r = s * 0.3; c.fillStyle = 'rgba(10,40,80,0.25)'; ell(c, x, y + r * 0.1, r * 1.5, r * 0.5); c.fill();
    [[-0.7, -0.25, 0.7], [0.65, -0.2, 0.62], [0, -0.55, 0.9]].forEach((b) => { const g = c.createRadialGradient(x + b[0] * r - r * 0.2, y + b[1] * r - r * 0.4, 1, x + b[0] * r, y + b[1] * r, b[2] * r * 1.1); g.addColorStop(0, '#fff'); g.addColorStop(1, '#bcdcf2'); c.fillStyle = g; c.beginPath(); c.arc(x + b[0] * r, y + b[1] * r, b[2] * r, 0, TAU); c.fill(); c.strokeStyle = '#7ea8c9'; c.lineWidth = 2; c.stroke(); });
    c.fillStyle = '#fff'; c.globalAlpha = 0.5 + 0.5 * Math.sin(S.t * 4 + x); c.fillRect(x - r * 0.1, y - r * 1.1, 3, 3); c.globalAlpha = 1;
  }
  function drawFish(c, x, y, s, ph) {
    const r = s * 0.26, bob = Math.sin(S.t * 3 + ph) * s * 0.04 - s * 0.16, wig = Math.sin(S.t * 8 + ph) * 0.25;
    c.fillStyle = 'rgba(10,40,80,0.25)'; ell(c, x, y + 2, r * 1.1, r * 0.3); c.fill();
    c.save(); c.translate(x, y + bob - r * 0.6); const gl = c.createRadialGradient(0, 0, 2, 0, 0, r * 1.9); gl.addColorStop(0, 'rgba(255,220,120,0.5)'); gl.addColorStop(1, 'rgba(255,220,120,0)'); c.fillStyle = gl; c.beginPath(); c.arc(0, 0, r * 1.9, 0, TAU); c.fill();
    c.lineWidth = Math.max(2, s * 0.03); c.strokeStyle = '#7a2e0a'; c.lineJoin = 'round';
    c.save(); c.translate(-r * 0.85, 0); c.rotate(wig); c.fillStyle = '#ff8a3d'; c.beginPath(); c.moveTo(r * 0.2, 0); c.lineTo(-r * 0.7, -r * 0.6); c.lineTo(-r * 0.7, r * 0.6); c.closePath(); c.fill(); c.stroke(); c.restore();
    const g = c.createLinearGradient(0, -r * 0.6, 0, r * 0.6); g.addColorStop(0, '#ffc15a'); g.addColorStop(1, '#ff7a2a'); c.fillStyle = g; ell(c, 0, 0, r, r * 0.62); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-r * 0.2, -r * 0.4); c.quadraticCurveTo(-r * 0.4, 0, -r * 0.2, r * 0.4); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(r * 0.5, -r * 0.12, r * 0.17, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(r * 0.55, -r * 0.12, r * 0.08, 0, TAU); c.fill(); c.restore();
  }
  function drawIgloo(c, x, y, s, open, left) {
    const r = s * 0.5; c.fillStyle = 'rgba(10,40,80,0.3)'; ell(c, x, y + r * 0.08, r * 1.2, r * 0.4); c.fill();
    c.save(); c.translate(x, y);
    if (open) { const gl = c.createRadialGradient(0, -r * 0.4, 5, 0, -r * 0.4, r * 1.7); gl.addColorStop(0, 'rgba(255,230,120,' + (0.55 + 0.2 * Math.sin(S.t * 5)) + ')'); gl.addColorStop(1, 'rgba(255,230,120,0)'); c.fillStyle = gl; c.beginPath(); c.arc(0, -r * 0.4, r * 1.7, 0, TAU); c.fill(); }
    c.lineWidth = Math.max(2.5, s * 0.04); c.strokeStyle = '#4b7aa3'; c.lineJoin = 'round';
    const g = c.createLinearGradient(-r, -r * 1.2, r, 0); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#bfdcf0'); c.fillStyle = g;
    c.beginPath(); c.moveTo(-r, 0); c.arc(0, 0, r, Math.PI, TAU); c.closePath(); c.fill(); c.stroke();
    c.lineWidth = 1.5; c.strokeStyle = 'rgba(75,122,163,0.7)'; for (let i = 1; i < 4; i++) { c.beginPath(); c.arc(0, 0, r * i / 4 + 0.1, Math.PI, TAU); c.stroke(); }
    for (let i = 0; i < 5; i++) { const a = Math.PI + (i + 0.5) / 5 * Math.PI; c.beginPath(); c.moveTo(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); c.stroke(); }
    c.fillStyle = '#e8f5ff'; c.lineWidth = Math.max(2.5, s * 0.04); c.strokeStyle = '#4b7aa3'; c.beginPath(); c.moveTo(-r * 0.4, 0); c.lineTo(-r * 0.4, -r * 0.35); c.arc(0, -r * 0.35, r * 0.4, Math.PI, TAU); c.lineTo(r * 0.4, 0); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = open ? '#ffdf6e' : '#14243f'; c.beginPath(); c.moveTo(-r * 0.26, 0); c.lineTo(-r * 0.26, -r * 0.33); c.arc(0, -r * 0.33, r * 0.26, Math.PI, TAU); c.lineTo(r * 0.26, 0); c.closePath(); c.fill();
    c.strokeStyle = '#5a3a1a'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(r * 0.7, -r * 0.45); c.lineTo(r * 0.7, -r * 1.25); c.stroke(); c.fillStyle = open ? '#ff4d6d' : '#8a97a8'; c.beginPath(); c.moveTo(r * 0.7, -r * 1.25); c.lineTo(r * 1.15, -r * 1.08 + Math.sin(S.t * 6) * 3); c.lineTo(r * 0.7, -r * 0.92); c.closePath(); c.fill();
    const by = -r * 1.5 - (open ? Math.abs(Math.sin(S.t * 4)) * 6 : 0); PG.ui.text(c, open ? 'GO!' : String(left), 0, by, { size: Math.max(14, s * 0.26), color: open ? '#ffe066' : '#fff', stroke: open ? '#7a4a00' : '#1b3a60' });
    if (!open) { c.fillStyle = '#ff9f1c'; c.beginPath(); c.ellipse(-s * 0.22, by, s * 0.1, s * 0.06, 0, 0, TAU); c.fill(); }
    c.restore();
  }
  function drawSeal(c, x, y, s, o) {
    const r = s * 0.36, fall = o.fall || 0, enter = o.enter || 0, sc = (1 - fall * 0.95) * (1 - enter * 0.9); if (sc <= 0.02) return;
    const sq = o.sq || 0, sl = o.slide || 0, hop = o.hop || 0;
    c.save(); c.translate(x, y); c.fillStyle = 'rgba(10,40,80,0.32)'; ell(c, 0, 0, r * 1.4 * sc, r * 0.45 * sc); c.fill();
    c.translate(0, -r * 0.62 * sc - hop * r * 0.5 + fall * r * 0.4); c.scale(o.face * sc, sc);
    const wob = Math.sin(S.t * 2.2) * 0.03, sx = 1 + sl * 0.22 + Math.sin(sq * Math.PI) * 0.25, sy = 1 - sl * 0.12 - Math.sin(sq * Math.PI) * 0.22;
    c.scale(sx, sy); c.rotate(wob - sl * 0.07 - fall * 0.6); c.lineJoin = 'round'; c.lineWidth = Math.max(2.5, s * 0.04); c.strokeStyle = '#243659';
    c.fillStyle = '#6f88b2'; ell(c, -r * 1.2, r * 0.3, r * 0.5, r * 0.22, -0.5 + Math.sin(S.t * 6) * 0.2 * (sl + 0.2)); c.fill(); c.stroke();
    let g = c.createLinearGradient(0, -r * 0.9, 0, r * 0.9); g.addColorStop(0, '#b3c6e6'); g.addColorStop(1, '#6f88b2'); c.fillStyle = g; ell(c, 0, 0, r * 1.2, r * 0.85, 0); c.fill(); c.stroke();
    c.fillStyle = 'rgba(235,244,255,0.9)'; c.beginPath(); c.ellipse(r * 0.1, r * 0.35, r * 0.85, r * 0.38, 0, 0, Math.PI); c.fill();
    c.fillStyle = g; c.beginPath(); c.arc(r * 0.8, -r * 0.3, r * 0.68, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#6f88b2'; ell(c, r * 0.25, r * 0.62, r * 0.4, r * 0.18, 0.5 + Math.sin(S.t * 6) * 0.2 * sl); c.fill(); c.stroke();
    const ex = r * 0.95, ey = -r * 0.5;
    if (sl > 0.3 || o.cool) { c.fillStyle = '#10131f'; c.beginPath(); c.roundRect ? c.roundRect(r * 0.5, -r * 0.72, r * 0.85, r * 0.38, r * 0.12) : c.rect(r * 0.5, -r * 0.72, r * 0.85, r * 0.38); c.fill(); c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(r * 0.62, -r * 0.68, r * 0.18, r * 0.06); }
    else { const bl = (S.t % 3.2) < 0.12; c.fillStyle = '#fff'; ell(c, ex, ey, r * 0.2, bl ? r * 0.03 : r * 0.23); c.fill(); c.lineWidth = 1.5; c.stroke(); if (!bl) { c.fillStyle = '#111'; c.beginPath(); c.arc(ex + r * 0.06, ey, r * 0.1, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.fillRect(ex + r * 0.02, ey - r * 0.08, 2, 2); } }
    c.fillStyle = '#1a1f33'; ell(c, r * 1.4, -r * 0.2, r * 0.17, r * 0.12); c.fill();
    c.strokeStyle = '#f3f8ff'; c.lineWidth = 1.5; for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(r * 1.25, -r * 0.05 + i * r * 0.07); c.lineTo(r * 1.75, -r * 0.1 + i * r * 0.16); c.stroke(); }
    c.strokeStyle = '#243659'; c.lineWidth = 2; c.beginPath(); c.arc(r * 1.22, -r * 0.05, r * 0.2, 0.2, 1.9); c.stroke();
    if (o.happy) { c.fillStyle = '#e8566e'; c.beginPath(); c.arc(r * 1.2, r * 0.02, r * 0.14, 0, Math.PI); c.fill(); }
    c.restore();
  }
  function drawGary(c, x, y, sc, t) {
    c.save(); c.translate(x, y); c.scale(sc, sc); c.lineWidth = 2.5; c.strokeStyle = '#111'; c.lineJoin = 'round';
    const b = Math.sin(t * 3) * 2; c.fillStyle = 'rgba(0,0,0,0.25)'; ell(c, 0, 4, 20, 6); c.fill();
    c.fillStyle = '#ff9f1c'; ell(c, -9, 2, 8, 4); c.fill(); c.stroke(); ell(c, 9, 2, 8, 4); c.fill(); c.stroke();
    c.fillStyle = '#1a1f2e'; ell(c, 0, -20 + b, 17, 22); c.fill(); c.stroke(); c.fillStyle = '#fff'; ell(c, 0, -17 + b, 11, 16); c.fill();
    c.fillStyle = '#1a1f2e'; ell(c, -18, -20 + b, 5, 12, 0.3 + Math.sin(t * 5) * 0.1); c.fill(); c.stroke(); ell(c, 18, -20 + b, 5, 12, -0.3); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(-6, -34 + b, 5, 0, TAU); c.arc(6, -34 + b, 5, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(-5, -34 + b, 2, 0, TAU); c.arc(7, -34 + b, 2, 0, TAU); c.fill();
    c.fillStyle = '#ff9f1c'; c.beginPath(); c.moveTo(-4, -29 + b); c.lineTo(4, -29 + b); c.lineTo(0, -23 + b); c.closePath(); c.fill(); c.stroke(); c.restore();
  }
  function drawWorld(c) {
    drawBackground(c); drawSnow(c, false);
    let V = null;
    if (S.mode === 'play' && P) V = { L: P.L, disp: P.disp, gx: P.gx, gy: P.gy, face: P.face, sq: P.squash, slide: P.slideT, fall: P.fall ? clamp(P.fall.t / 0.7, 0, 1) : 0, enter: P.win ? clamp((P.win.t - 0.1) / 0.5, 0, 1) : 0, happy: !!P.win, hop: P.win ? Math.abs(Math.sin(P.win.t * 8)) * (P.win.t < 0.1 ? 1 : 0) : Math.max(0, Math.sin(S.t * 2.2)) * 0.15, cool: false, left: P.L.fish.length - bitc(P.disp) };
    else if (S.mode === 'title' || S.mode === 'map' || S.mode === 'end') {
      const L = getLevel(S.mode === 'title' ? 5 : S.mode === 'end' ? 20 : 2); if (!CAM || CAM.w !== L.w || CAM.h !== L.h) setCam(L); CAM.sway = Math.sin(S.t * 0.5) * 5; CAM.bob = Math.sin(S.t * 1.1) * 2;
      const k = (S.t * 0.35) % 2, row = 1.5, gx = k < 1 ? 0 + k * (L.w - 1) : (L.w - 1) - (k - 1) * (L.w - 1);
      V = { L: L, disp: 0, gx: gx, gy: L.h - 1, face: k < 1 ? 1 : -1, sq: 0, slide: 1, fall: 0, enter: 0, happy: false, hop: 0, cool: true, left: L.fish.length, title: true };
    }
    if (!V) { drawSnow(c, true); return; }
    const L = V.L; drawSlab(c, L, V.disp, 0);
    const ents = [];
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const ch = L.cells[y * L.w + x]; if (ch === '#') ents.push({ k: 'rock', x: x, y: y, d: y + 0.5 }); else if (ch === 's') ents.push({ k: 'snow', x: x, y: y, d: y + 0.5 }); else if (ch === 'G') ents.push({ k: 'igloo', x: x, y: y, d: y + 0.5 });
      const fi = L.fishAt[y * L.w + x]; if (fi >= 0 && !(V.disp & (1 << fi))) ents.push({ k: 'fish', x: x, y: y, d: y + 0.52, i: fi });
    }
    ents.push({ k: 'seal', d: V.gy + 0.55 }); ents.sort((a, b) => a.d - b.d);
    for (const e of ents) {
      if (e.k === 'seal') { const q = pp(V.gx + 0.5, V.gy + 0.5); drawSeal(c, q.x, q.y + q.s * 0.08, q.s, V); continue; }
      const q = pp(e.x + 0.5, e.y + 0.5), by = q.y + q.s * 0.1;
      if (e.k === 'rock') drawRock(c, q.x, by, q.s, e.x * 31 + e.y * 7); else if (e.k === 'snow') drawSnowBank(c, q.x, by, q.s); else if (e.k === 'igloo') drawIgloo(c, q.x, by, q.s, V.left === 0, V.left); else drawFish(c, q.x, by, q.s, e.i * 1.7);
    }
    if (P && S.mode === 'play' && P.hintDir >= 0 && !P.anim) { const q = pp(P.x + 0.5, P.y + 0.5), dv = DIRS[P.hintDir], o = 0.55 + Math.sin(S.t * 8) * 0.08, ax = q.x + dv[0] * q.s * o * 1.1, ay = q.y - q.s * 0.3 + dv[1] * q.s * o * 0.8; c.save(); c.translate(ax, ay); c.rotate(Math.atan2(dv[1], dv[0])); c.fillStyle = '#ffe066'; c.strokeStyle = '#7a4a00'; c.lineWidth = 3; c.beginPath(); c.moveTo(q.s * 0.28, 0); c.lineTo(-q.s * 0.1, -q.s * 0.2); c.lineTo(-q.s * 0.1, q.s * 0.2); c.closePath(); c.fill(); c.stroke(); c.restore(); }
    if (V.title) drawGary(c, W / 2 + 330, 436 + Math.sin(S.t * 2) * 2, 1.6, S.t);
    for (const p of parts) { const a = 1 - p.life / p.max; c.globalAlpha = Math.max(0, a); c.fillStyle = p.col; if (p.conf) c.fillRect(p.x, p.y, p.size, p.size * 0.6); else { c.beginPath(); c.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, TAU); c.fill(); } } c.globalAlpha = 1;
    drawSnow(c, true);
  }

  /* ---------------- UI ---------------- */
  function mapBtn(i) { const col = i % 10, row = Math.floor(i / 10); return { x: 58 + col * 83, y: 168 + row * 108, w: 72, h: 78 }; }
  function drawStars(c, x, y, n, size, gap) { for (let i = 0; i < 3; i++) PG.ui.star ? PG.ui.star(c, x + (i - 1) * gap, y - (i === 1 ? 4 : 0), size, i < n ? '#ffd23f' : 'rgba(30,50,80,0.55)') : 0; }
  function star(c, x, y, r, col, lit) { c.save(); c.translate(x, y); c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.closePath(); c.fillStyle = col; c.fill(); c.lineWidth = Math.max(1.5, r * 0.15); c.strokeStyle = lit ? '#8a5a00' : 'rgba(10,25,50,0.7)'; c.lineJoin = 'round'; c.stroke(); c.restore(); }
  const stars3 = (c, x, y, n, r, gap) => { for (let i = 0; i < 3; i++) star(c, x + (i - 1) * gap, y - (i === 1 ? r * 0.25 : 0), r, i < n ? '#ffd23f' : '#2c4468', i < n); };
  function drawHUD(c) {
    S.btn = {};
    PG.ui.panel(c, 12, 10, 250, 66, { color: 'rgba(8,28,60,0.78)', stroke: '#6fc3f2', lineWidth: 3 });
    PG.ui.text(c, 'LEVEL ' + (P.n + 1), 28, 30, { size: 20, align: 'left', color: '#fff', stroke: '#0b2a4a' });
    PG.ui.text(c, WORLDS[Math.floor(P.n / 10)], 28, 54, { size: 13, align: 'left', color: '#9fd8f5' });
    PG.ui.text(c, 'MOVES ' + P.moves, 250, 30, { size: 20, align: 'right', color: P.moves > P.L.par + 3 ? '#ff9a9a' : P.moves > P.L.par ? '#ffe066' : '#9bf6a0', stroke: '#0b2a4a' });
    PG.ui.text(c, 'PAR ' + P.L.par, 250, 54, { size: 14, align: 'right', color: '#d5ecff' });
    PG.ui.panel(c, W / 2 - 120, 10, 240, 46, { color: 'rgba(8,28,60,0.78)', stroke: '#ffb703', lineWidth: 3 });
    const nf = P.L.fish.length; for (let i = 0; i < nf; i++) { const got = P.disp & (1 << i); c.globalAlpha = got ? 1 : 0.28; drawFish(c, W / 2 - (nf - 1) * 24 + i * 48, 56, 76, i); } c.globalAlpha = 1;
    PG.ui.panel(c, W - 150, 10, 138, 66, { color: 'rgba(8,28,60,0.78)', stroke: '#6fc3f2', lineWidth: 3 });
    PG.ui.text(c, 'TOTAL', W - 81, 28, { size: 13, color: '#9fd8f5' }); PG.ui.text(c, totalPts().toLocaleString(), W - 81, 52, { size: 24, color: '#ffe066', stroke: '#3b2200' });
    const bt = [['undo', 'UNDO (U)', '#4aa8e8'], ['reset', 'RESET (R)', '#ef8354'], ['hint', 'HINT (H)', '#f2c14e'], ['map', 'LEVELS (Q)', '#7bc67b']];
    bt.forEach((b, i) => { const o = { x: W / 2 - 252 + i * 130, y: 492, w: 122, h: 38, label: b[1], color: (P.stuck && b[0] === 'undo') ? '#ff5d73' : b[2], size: 15 }; if (P.win) return; S.btn[b[0]] = o; PG.ui.button(game, c, o); });
    if (P.stuck && !P.win && !P.anim && !P.fall) PG.ui.text(c, 'DEAD END! UNDO (U)', W / 2, 466, { size: 22, color: '#ff8fa3', stroke: '#3a0a16', scale: 1 + Math.sin(S.t * 6) * 0.04 });
    if (P.tutT > 0 && P.tut) { const a = Math.min(1, P.tutT); PG.ui.panel(c, W / 2 - 330, 84, 660, 44, { color: 'rgba(8,28,60,' + 0.82 * a + ')', stroke: 'rgba(255,224,102,' + a + ')', lineWidth: 3 }); PG.ui.text(c, P.tut, W / 2, 107, { size: 16, color: '#fff', alpha: a }); }
    else if (S.quipT > 0) { const a = Math.min(1, S.quipT); PG.ui.panel(c, W / 2 - 250, 84, 500, 38, { color: 'rgba(8,28,60,' + 0.82 * a + ')', stroke: 'rgba(159,216,245,' + a + ')', lineWidth: 2 }); PG.ui.text(c, S.quip, W / 2, 103, { size: 16, color: '#e8f6ff', alpha: a }); }
    for (const t of texts) PG.ui.text(c, t.str, t.x, t.y, { size: t.size, color: t.col, stroke: '#3b2200', alpha: Math.max(0, 1 - t.t / 0.9), scale: 0.6 + Math.min(1, t.t * 5) * 0.4 });
    c.fillStyle = 'rgba(255,255,255,0.7)';
  }
  function drawWin(c) {
    const w = P.win, k = clamp((w.t - 0.5) * 3, 0, 1); if (k <= 0) return; c.fillStyle = 'rgba(6,20,45,' + 0.55 * k + ')'; c.fillRect(0, 0, W, H);
    const y0 = 70 + (1 - k) * -40; c.globalAlpha = k; PG.ui.panel(c, W / 2 - 240, y0, 480, 330, { color: 'rgba(10,36,74,0.96)', stroke: '#ffd23f', lineWidth: 4 });
    PG.ui.text(c, 'LEVEL CLEARED!', W / 2, y0 + 48, { size: 40, color: '#ffe066', stroke: '#6b3a00', rotate: Math.sin(S.t * 2) * 0.02 });
    for (let i = 0; i < 3; i++) { const pop = clamp((w.t - 0.9 - i * 0.25) * 5, 0, 1); if (pop > 0) { const lit = i < w.st; star(c, W / 2 + (i - 1) * 84, y0 + 118 - (i === 1 ? 10 : 0), (lit ? 36 : 30) * (0.5 + 0.5 * pop), lit ? '#ffd23f' : '#2c4468', lit); } }
    PG.ui.text(c, 'Moves ' + P.moves + '  /  Par ' + P.L.par + (P.hinted ? '   (hint used: max 2 stars)' : ''), W / 2, y0 + 176, { size: 18, color: '#d5ecff' });
    PG.ui.text(c, '+' + w.pts + ' pts' + (w.rec ? '  NEW BEST' : ''), W / 2, y0 + 208, { size: 22, color: '#9bf6a0', stroke: '#0e3a1a' });
    PG.ui.text(c, S.quip, W / 2, y0 + 240, { size: 14, color: '#9fd8f5' });
    if (w.t > 0.9) { const b = { x: W / 2 - 205, y: y0 + 262, w: 130, h: 46, label: 'RETRY', color: '#ef8354', size: 20 }, n = { x: W / 2 - 60, y: y0 + 262, w: 150, h: 46, label: P.n + 1 >= NL ? 'FINISH' : 'NEXT', color: '#2fbf71', size: 24 }, m = { x: W / 2 + 105, y: y0 + 262, w: 100, h: 46, label: 'LEVELS', color: '#4aa8e8', size: 18 }; S.btn.retry = b; S.btn.next = n; S.btn.map2 = m; PG.ui.button(game, c, b); PG.ui.button(game, c, n); PG.ui.button(game, c, m); }
    c.globalAlpha = 1;
  }
  function drawTitle(c) {
    S.btn = {}; c.fillStyle = 'rgba(5,15,40,0.25)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'SLIPPERY', W / 2 - 10, 100, { size: 92, color: '#bff0ff', stroke: '#0d3b6b', shadow: 'rgba(0,0,0,0.4)', rotate: -0.04 + Math.sin(S.t * 1.3) * 0.012 });
    PG.ui.text(c, 'SEAL', W / 2 + 120, 180, { size: 100, color: '#ffd23f', stroke: '#7a3a00', shadow: 'rgba(0,0,0,0.4)', rotate: 0.03 + Math.sin(S.t * 1.1) * 0.012 });
    PG.ui.text(c, 'Slide. Snack. Don\'t sink.', W / 2, 236, { size: 20, color: '#fff', stroke: '#0d3b6b' });
    const b1 = { x: W / 2 - 150, y: 262, w: 300, h: 60, label: S.stars.some((v) => v > 0) ? 'CONTINUE' : 'PLAY', color: '#2fbf71', size: 28 }, b2 = { x: W / 2 - 110, y: 334, w: 220, h: 44, label: 'LEVELS', color: '#4aa8e8', size: 20 };
    S.btn.play = b1; S.btn.levels = b2; PG.ui.button(game, c, b1); PG.ui.button(game, c, b2);
    PG.ui.text(c, 'Stars ' + totalStars() + '/' + NL * 3 + '   ' + rankOf(totalStars()), 20, 520, { size: 16, align: 'left', color: '#fff', stroke: '#0d3b6b' });
    PG.ui.text(c, 'Arrows / swipe to slide', W - 20, 520, { size: 16, align: 'right', color: '#fff', stroke: '#0d3b6b' });
  }
  function drawMap(c) {
    S.btn = {}; c.fillStyle = 'rgba(5,15,40,0.72)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'PICK A LEVEL', W / 2, 44, { size: 40, color: '#bff0ff', stroke: '#0d3b6b' });
    PG.ui.text(c, 'Stars ' + totalStars() + '/' + NL * 3 + '  -  "' + rankOf(totalStars()) + '"', W / 2, 84, { size: 20, color: '#ffe066', stroke: '#3b2200' });
    for (let w = 0; w < 3; w++) PG.ui.text(c, WORLDS[w], 58, 150 + w * 108, { size: 15, align: 'left', color: '#9fd8f5', stroke: '#0b2a4a' });
    for (let i = 0; i < NL; i++) {
      const b = mapBtn(i), sel = S.cur === i, lk = !unlocked(i), lift = sel ? 6 : 0, st = S.stars[i] || 0;
      c.fillStyle = 'rgba(5,20,50,0.4)'; PG.ui.roundRect(c, b.x + 3, b.y + 10, b.w, b.h, 12); c.fill();
      const g = c.createLinearGradient(0, b.y - lift, 0, b.y + b.h - lift); g.addColorStop(0, lk ? '#7c8ea3' : st ? '#eaffff' : '#cdeeff'); g.addColorStop(1, lk ? '#566578' : st ? '#8fd4f2' : '#6fb4de'); c.fillStyle = g; PG.ui.roundRect(c, b.x, b.y - lift, b.w, b.h, 12); c.fill();
      c.lineWidth = sel ? 4 : 2.5; c.strokeStyle = sel ? '#ffe066' : lk ? '#3e4b5c' : '#3d86bd'; c.stroke();
      PG.ui.text(c, String(i + 1), b.x + b.w / 2, b.y - lift + 26, { size: 28, color: lk ? '#2e3a4a' : '#0d3b6b' });
      if (lk) { c.fillStyle = '#2e3a4a'; PG.ui.roundRect(c, b.x + b.w / 2 - 9, b.y - lift + 50, 18, 14, 3); c.fill(); c.strokeStyle = '#2e3a4a'; c.lineWidth = 3; c.beginPath(); c.arc(b.x + b.w / 2, b.y - lift + 50, 6, Math.PI, TAU); c.stroke(); }
      else stars3(c, b.x + b.w / 2, b.y - lift + 58, st, 9, 20);
    }
    const bb = { x: 20, y: 486, w: 130, h: 40, label: 'BACK (Q)', color: '#ef8354', size: 18 }; S.btn.back = bb; PG.ui.button(game, c, bb);
    PG.ui.text(c, 'Click / arrows + Enter', W - 20, 506, { size: 16, align: 'right', color: '#fff', stroke: '#0d3b6b' });
    if (S.quipT > 0) PG.ui.text(c, S.quip, W / 2, 462, { size: 20, color: '#ff9a9a', stroke: '#3a0a16' });
  }
  function drawEnd(c) {
    S.btn = {}; const k = clamp(S.endT * 1.5, 0, 1); c.fillStyle = 'rgba(5,15,40,' + 0.7 * k + ')'; c.fillRect(0, 0, W, H);
    PG.ui.panel(c, W / 2 - 270, 50, 540, 420, { color: 'rgba(10,36,74,0.97)', stroke: '#ffd23f', lineWidth: 4 });
    PG.ui.text(c, 'ALL 30 LEVELS DONE!', W / 2, 100, { size: 38, color: '#ffe066', stroke: '#6b3a00' });
    PG.ui.text(c, 'Sheldon has eaten every fish in the Arctic.', W / 2, 140, { size: 16, color: '#9fd8f5' });
    PG.ui.text(c, totalPts().toLocaleString(), W / 2, 210, { size: 70, color: '#ffe066', stroke: '#3b2200' });
    PG.ui.text(c, 'points', W / 2, 256, { size: 16, color: '#d5ecff' });
    PG.ui.text(c, '"' + rankOf(totalStars()) + '"', W / 2, 306, { size: 34, color: '#9bf6a0', stroke: '#10331a' });
    PG.ui.text(c, 'Stars ' + totalStars() + ' / ' + NL * 3 + (totalStars() < NL * 3 ? '  -  replay levels for 3 stars!' : '  -  PERFECT!'), W / 2, 350, { size: 18, color: '#fff' });
    PG.ui.text(c, 'Gary: "I did all of this." (He did not.)', W / 2, 392, { size: 15, color: '#9fd8f5' });
    const b = { x: W / 2 - 110, y: 410, w: 220, h: 48, label: 'LEVELS', color: '#4aa8e8', size: 22 }; S.btn.endmap = b; PG.ui.button(game, c, b);
  }
  function drawUI(c) {
    if (S.mode === 'title') drawTitle(c); else if (S.mode === 'map') drawMap(c); else if (S.mode === 'end') drawEnd(c);
    else if (S.mode === 'play' && P) { drawHUD(c); if (P.win) drawWin(c); }
  }
  window.__ss = { S: S, P: () => P, getLevel: getLevel, solve: solve, setAuto: (v) => { S.auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
