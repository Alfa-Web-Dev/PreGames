/* NUGGET RUN - PreGames
 * Pseudo-3D endless runner. Nigel the Nugget flees Chef Gus along a giant kitchen counter, through the freezer, the grill and the dishwasher.
 * Left/Right (A/D): lane.  Up/W/Space: jump.  Down/S: slide.   Touch/mouse: swipe, tap = jump.
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'nugget-run', title: 'Nugget Run', width: W, height: H, bg: '#2a1a10' });
  const audio = game.audio, input = game.input, fx = game.fx;

  const SEG = 200, RW = 1500, CAMH = 1000, DRAW = 150, HOR = 205, RUMBLE = 3, ROW = 34, LANEX = 0.6;
  const CAMD = 1 / Math.tan(50 * Math.PI / 180), PZ = CAMH * CAMD, LANES = 3;
  const RANKS = [[0, 'Raw Nugget'], [700, 'Soggy Fry'], [1800, 'Crispy Cadet'], [3500, 'Golden Nugget'], [6000, 'Sauce Sprinter'], [9500, 'Fowl Fugitive'], [14000, 'Legend of the Fryer']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };

  const BIOMES = [
    { n: 'Cutting Board Canyon', road: ['#dca36b', '#d19a62'], side: ['#f4ead7', '#eadfc9'], rum: ['#ffffff', '#c0392b'], lane: '#b67a3c', sky: ['#ffd9a0', '#fff4de'], wall: '#e8c9a0', trim: '#b9783a', far: 'jars', skin: ['butter', 'pan', 'pots'], low: '#ffd95a', props: ['jar', 'pot', 'toaster'] },
    { n: 'Freezer Frenzy', road: ['#a9d6f0', '#9ccbe8'], side: ['#eaf7ff', '#d7edfa'], rum: ['#ffffff', '#4aa8e0'], lane: '#ffffff', sky: ['#6fa8d8', '#dff3ff'], wall: '#b9dcf2', trim: '#7fb3d6', far: 'ice', skin: ['icecube', 'icicles', 'freezerdoor'], low: '#8fe3ff', props: ['icestack', 'peas', 'icestack'] },
    { n: 'Grill Gauntlet', road: ['#4c3c3c', '#443535'], side: ['#2d2121', '#261b1b'], rum: ['#ffb703', '#d62828'], lane: '#ff7a1a', sky: ['#3a0c0c', '#ff7a2a'], wall: '#5a2a1a', trim: '#ff7a1a', far: 'flames', skin: ['coals', 'skewers', 'drum'], low: '#ff6a1a', props: ['flame', 'skewer', 'flame'] },
    { n: 'Dishwasher Dash', road: ['#9fe3e0', '#92d8d6'], side: ['#e2fcfb', '#cff1ef'], rum: ['#ffffff', '#2ec4b6'], lane: '#e6ffff', sky: ['#4cc0d6', '#d9fffb'], wall: '#8ed8d2', trim: '#3aa8a2', far: 'bubbles', skin: ['sponge', 'rack', 'soap'], low: '#ffe14a', props: ['bubble', 'plates', 'bubble'] },
  ];
  const BIOME_LEN = 1250;
  const OOPS = ['BUTTER FINGERS!', 'NOT THE FACE!', 'OUCH, MY CRUST!', 'THAT WAS A WALL!', 'MAMMA MIA!'];
  const SONG = (function () {
    const ch = [[48, 52, 55], [43, 47, 50], [45, 48, 52], [41, 45, 48]];
    const bass = [], arp = [], lead = [], r = PG.seeded(91), sc = [72, 74, 76, 79, 81, 84];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 4 === 0 ? c[0] - 12 : i % 4 === 2 ? c[0] : 0); arp.push(i % 2 ? c[(i >> 1) % 3] + 12 : 0); lead.push(i % 2 === 0 && r() < 0.65 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 144, bass: bass, arp: arp, lead: lead, leadType: 'square', drums: 'k.hhs.hhk.hhskhh' };
  })();

  /* ---------------------------------------------------- state */
  const S = { mode: 'title', t: 0, score: 0, hi: PG.save.get('nr-hi', 0), fries: PG.save.get('nr-fries', 0), runFries: 0, gap: 1, mult: 1, btn: {}, msg: '', msgT: 0, endT: 0, newHi: false, magnet: 0, shield: 0, x2: 0, combo: 0, hits: 0, jumps: 0, best: 0, overlay: null, hint: 0, earned: 0, stumble: 0 };
  const UPG = [{ k: 'mag', n: 'MAGNET TIME', d: (l) => (8 + l * 3) + ' s of magnet', base: 80 }, { k: 'shd', n: 'BUN SHIELD', d: (l) => l ? 'Start with a ' + (4 + l * 2) + ' s shield' : 'No starting shield', base: 120 }, { k: 'x2', n: 'SAUCE BOOST', d: (l) => (8 + l * 3) + ' s of x2 score', base: 100 }];
  const upl = (k) => PG.save.get('nr-up-' + k, 0);
  let P = null, dist = 0, segMap = new Map(), ents = new Map(), genRow = 0, parts = [], texts = [], auto = /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : ''), attract = true, shake = 0, bgOff = 0;

  const hsh = (a, b) => { const x = Math.sin(a * 127.1 + (b || 0) * 311.7 + 17.3) * 43758.5453; return x - Math.floor(x); };
  const lvl = () => Math.floor(dist / 100 / 600);
  const ramp = (gi) => 0.35 + 0.65 * Math.min(1, gi / 4000);
  const Y = (gi) => (330 * Math.sin(gi / 58) + 190 * Math.sin(gi / 25 + 2)) * ramp(gi);
  const CURVE = (gi) => 2.3 * Math.sin(gi / 74) * Math.sin(gi / 181 + 1) * ramp(gi) * 1.2;
  const ease = (a, b, p) => a + (b - a) * p;
  const biomeAt = (gi) => Math.floor(gi / BIOME_LEN) % BIOMES.length;
  function pal(gi) {
    const k = biomeAt(gi), b = BIOMES[k], nb = BIOMES[(k + 1) % BIOMES.length], w = clamp(((gi % BIOME_LEN) - (BIOME_LEN - 90)) / 90, 0, 1);
    if (w <= 0) return b; const m = (x, y) => PG.mix(x, y, w);
    return { road: [m(b.road[0], nb.road[0]), m(b.road[1], nb.road[1])], side: [m(b.side[0], nb.side[0]), m(b.side[1], nb.side[1])], rum: [m(b.rum[0], nb.rum[0]), m(b.rum[1], nb.rum[1])], lane: m(b.lane, nb.lane), sky: b.sky, wall: m(b.wall, nb.wall), trim: m(b.trim, nb.trim), skin: b.skin, low: b.low, props: b.props, far: b.far };
  }
  function getSeg(gi) {
    let s = segMap.get(gi);
    if (!s) { s = { gi: gi, p1: { y: Y(gi), z: gi * SEG, c: {}, s: {} }, p2: { y: Y(gi + 1), z: (gi + 1) * SEG, c: {}, s: {} }, curve: CURVE(gi), pal: pal(gi), dark: Math.floor(gi / RUMBLE) % 2 === 1, clip: 0, deco: null }; segMap.set(gi, s); }
    return s;
  }
  function decoOf(s) {
    if (s.deco) return s.deco; const gi = s.gi, d = []; const bi = biomeAt(gi), b = BIOMES[bi];
    if (gi % 4 === 0) { d.push({ kind: 'cab', off: -3.1, hw: 0 }); d.push({ kind: 'cab', off: 3.1, hw: 0 }); }
    if (gi % 9 === 0) for (const side of [-1, 1]) if (hsh(gi, side) < 0.75) d.push({ kind: b.props[Math.floor(hsh(gi, side + 5) * 3)], off: side * (1.35 + hsh(gi, side + 9) * 0.5), hw: 0, z: gi });
    s.deco = d; return d;
  }

  /* ---------------------------------------------------- generation of rows */
  const E = (kind, lane, gi, extra) => { const e = Object.assign({ kind: kind, lane: lane, x: lane * LANEX, gi: gi, done: false }, extra || {}); if (!ents.has(gi)) ents.set(gi, []); ents.get(gi).push(e); return e; };
  function genRows(upTo) {
    while (genRow * ROW < upTo) { makeRow(genRow); genRow++; }
  }
  function makeRow(r) {
    if (r < 3) return; const gi = r * ROW, L = lvl(), rnd = (k) => hsh(r, k), lanes = [-1, 0, 1];
    const opts = [['A', 3], ['B', 3], ['C', 3]]; if (L >= 1) opts.push(['D', 3]); if (L >= 2) opts.push(['E', 2.5]); if (L >= 3) { opts.push(['F', 2]); opts.push(['G', 2]); }
    let tot = 0; opts.forEach((o) => { tot += o[1]; }); let q = rnd(1) * tot, pat = 'A'; for (const o of opts) { q -= o[1]; if (q <= 0) { pat = o[0]; break; } }
    const safe = lanes[Math.floor(rnd(2) * 3)], occupied = [];
    const others = lanes.filter((l) => l !== safe);
    if (pat === 'A') { const l = lanes[Math.floor(rnd(3) * 3)]; E('block', l, gi); occupied.push(l); }
    else if (pat === 'B') { others.forEach((l) => { E('block', l, gi); occupied.push(l); }); }
    else if (pat === 'C') { lanes.forEach((l) => { E('low', l, gi); }); }
    else if (pat === 'D') { lanes.forEach((l) => { E('high', l, gi); }); }
    else if (pat === 'E') { others.forEach((l, i) => E(i ? 'block' : 'low', l, gi)); E('low', safe, gi + 0); ents.get(gi).pop(); occupied.push(others[1]); }
    else if (pat === 'F') { lanes.forEach((l) => E('low', l, gi)); lanes.forEach((l) => E('high', l, gi + 16)); }
    else if (pat === 'G') { others.forEach((l) => E('block', l, gi)); const s2 = lanes.filter((l) => l !== safe && rnd(7) < 0.5)[0]; const nl = lanes.filter((l) => l !== s2 && l !== undefined); if (s2 !== undefined) { lanes.filter((l) => l !== s2).forEach((l) => E('block', l, gi + 14)); } }
    // coins: line in the safe lane in the gap before this row
    const cl = pat === 'G' ? safe : safe;
    for (let k = 0; k < 8; k++) E('coin', cl, gi - 30 + k * 3 - 0, { h: 0 });
    if ((pat === 'C' || pat === 'F') && r % 2 === 0) for (let k = 0; k < 7; k++) { const h = Math.sin(k / 6 * Math.PI) * 480; E('coin', 0, gi - 9 + k * 2, { h: h }); }
    if (r % 11 === 5) { const kind = ['magnet', 'shield', 'x2'][Math.floor(rnd(11) * 3)]; E(kind, safe, gi - 12); }
    if (r % 17 === 8 && L >= 1) E('fry', safe, gi - 18, { h: 0 });
  }
  const entKind = (k) => k === 'block' || k === 'low' || k === 'high';

  /* ---------------------------------------------------- run flow */
  function resetWorld() { segMap = new Map(); ents = new Map(); genRow = 0; dist = 0; parts = []; texts = []; }
  function mkP() { return { lane: 0, x: 0, jy: 0, vy: 0, slide: 0, run: 0, stun: 0, inv: 0, air: false, lean: 0, spd: 7000, tilt: 0 }; }
  function newRun() {
    resetWorld(); P = mkP(); attract = false; S.score = 0; S.gap = 1; S.mult = 1; S.runFries = 0; S.combo = 0; S.hits = 0; S.jumps = 0; S.best = 0; S.newHi = false; S.endT = 0; S.stumble = 0; S.hint = 6;
    S.magnet = 0; S.x2 = 0; const sh = upl('shd'); S.shield = sh ? 4 + sh * 2 : 0; S.mode = 'count'; S.count = 3.5; S.dmax = 0; S.lastBiome = 0;
    audio.unlock(); audio.music.start(SONG); game.report('start'); say('RUN, NIGEL!', 1.5, '#ffe066');
  }
  function say(m, t, col) { S.msg = m; S.msgT = t || 1.4; S.msgCol = col || '#fff'; }
  function ptext(str, x, y, col, size) { texts.push({ str: str, x: x, y: y, col: col || '#fff', size: size || 26, t: 0, max: 0.9 }); }
  function puff(x, y, o) { const n = o.count || 8, cols = Array.isArray(o.color) ? o.color : [o.color || '#fff']; for (let i = 0; i < n; i++) { const a = rand(0, TAU), sp = rand((o.speed || 160) * 0.3, o.speed || 160); if (parts.length > 300) parts.shift(); parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up || 0), t: 0, max: rand(0.35, 0.8), s: o.size || 4, c: pick(cols), g: o.g === undefined ? 500 : o.g }); } }
  function endRun() {
    S.mode = 'over'; S.endT = 0; audio.music.stop(); audio.sfx('lose'); S.earned = S.runFries; S.fries += S.runFries; PG.save.set('nr-fries', S.fries);
    S.newHi = S.score > S.hi; if (S.newHi) { S.hi = S.score; PG.save.set('nr-hi', S.hi); } game.report('gameover', { score: S.score, best: S.hi, meters: Math.round(dist / 100) });
  }
  function hit(e) {
    if (P.inv > 0) return;
    if (S.shield > 0) { S.shield = 0; P.inv = 1.0; audio.sfx('pop', 0.8); fx.flash('#ffe066', 0.25); say('BUN SHIELD POPPED!', 1.2, '#ffe066'); puff(W / 2, H - 140, { count: 16, color: ['#f2c27a', '#fff'], speed: 300, up: 150 }); e.done = true; return; }
    e.done = true; P.inv = 1.4; P.stun = 0.5; S.gap -= 0.5; S.hits++; S.combo = 0; shake = 14; fx.shake(12); audio.sfx('hit'); audio.sfx('hurt', 1.1); say(pick(OOPS), 1.2, '#ff8a8a');
    puff(W / 2 + P.x * 150, H - 130, { count: 20, color: ['#f2c27a', '#c98a3a', '#fff', '#ff6b6b'], speed: 380, up: 200, size: 5 });
    if (S.gap <= 0) { S.gap = 0; S.mode = 'caught'; S.endT = 0; audio.sfx('honk', 0.6); }
  }

  /* ---------------------------------------------------- update */
  function readCtl() {
    const c = { lane: 0, jump: false, slide: false }, p = input.pointer;
    if (input.pressed('ArrowLeft') || input.pressed('KeyA')) c.lane = -1; if (input.pressed('ArrowRight') || input.pressed('KeyD')) c.lane = 1;
    if (input.pressed('ArrowUp') || input.pressed('KeyW') || input.pressed('Space')) c.jump = true; if (input.pressed('ArrowDown') || input.pressed('KeyS')) c.slide = true;
    if (p.pressed) { S.sw = { x: p.x, y: p.y, done: false }; }
    if (p.down && S.sw && !S.sw.done) { const dx = p.x - S.sw.x, dy = p.y - S.sw.y; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) { c.lane = dx > 0 ? 1 : -1; S.sw.done = true; } else if (dy < -45) { c.jump = true; S.sw.done = true; } else if (dy > 45) { c.slide = true; S.sw.done = true; } }
    if (p.released && S.sw && !S.sw.done) { c.jump = true; S.sw.done = true; }
    return c;
  }
  function botCtl() {
    const c = { lane: 0, jump: false, slide: false }, v = P.spd, g0 = Math.floor((dist + PZ) / SEG), look = Math.floor(v * 1.0 / SEG) + 4;
    const first = { '-1': null, '0': null, '1': null }, coinL = { '-1': 0, '0': 0, '1': 0 }; let power = null;
    for (let n = 0; n < look; n++) for (const e of (ents.get(g0 + n) || [])) { if (e.done) continue; if (entKind(e.kind)) { const k = String(e.lane); if (!first[k] || first[k].n > n) first[k] = { n: n, kind: e.kind }; } else if (e.kind === 'coin' && n < 25) coinL[String(e.lane)]++; else if (n < 25 && !power) power = e; }
    const cur = P.lane, curT = first[String(cur)];
    const cost = (l) => { const t = first[String(l)]; return !t ? 0 : t.kind === 'block' ? 100 - t.n : t.kind === 'low' ? 3 : 3; };
    if (curT && curT.kind === 'block' && curT.n < look - 4) { let best = cur, bc = 1e9; [-1, 0, 1].forEach((l) => { if (Math.abs(l - cur) > 1) return; const cc = cost(l) + Math.abs(l - cur) * 2 - coinL[String(l)] * 0.1; if (cc < bc) { bc = cc; best = l; } }); if (best !== cur) c.lane = Math.sign(best - cur); }
    else if (!curT || curT.kind !== 'block') { const want = power ? power.lane : [-1, 0, 1].sort((a, b) => coinL[String(b)] - coinL[String(a)])[0]; if (want !== cur && Math.abs(want - cur) === 1 && (!first[String(want)] || first[String(want)].kind !== 'block' || first[String(want)].n > 14) && (!curT || curT.n > 10)) c.lane = Math.sign(want - cur); }
    if (curT && !P.air && P.slide <= 0) { const t = v * 0.27 / SEG; if (curT.kind === 'low' && curT.n < t + 2 && curT.n > 0) c.jump = true; if (curT.kind === 'high' && curT.n < v * 0.2 / SEG + 2 && curT.n > 0) c.slide = true; }
    return c;
  }
  function updateWorld(dt, ctl, live) {
    // speed
    const m = dist / 100; let tv = Math.min(14500, 7000 + m * 1.6); if (S.mode === 'caught') tv = 0; if (P.stun > 0) tv *= 0.55; P.spd += (tv - P.spd) * Math.min(1, dt * 2.4);
    const prevG = Math.floor((dist + PZ) / SEG); dist += P.spd * dt; const curG = Math.floor((dist + PZ) / SEG);
    genRows(dist + DRAW * SEG + 3000);
    if (live) {
      if (ctl.lane && P.stun <= 0) { P.lane = clamp(P.lane + ctl.lane, -1, 1); audio.sfx('tick', 1.5); P.tilt = ctl.lane * 0.05; }
      if (ctl.jump && !P.air && P.slide <= 0) { P.vy = 2150; P.air = true; S.jumps++; audio.sfx('jump', 1.1); puff(W / 2 + P.x * 150, H - 90, { count: 6, color: ['#fff', '#e8d6b3'], speed: 140, g: 200 }); }
      if (ctl.slide) { if (P.air) P.vy = -3000; else if (P.slide <= 0) { P.slide = 0.62; audio.sfx('whoosh', 1.2); } }
    }
    P.x += (P.lane * LANEX - P.x) * Math.min(1, dt * 14); P.tilt *= Math.max(0, 1 - dt * 6);
    if (P.air) { P.jy += P.vy * dt; P.vy -= 5400 * dt; if (P.jy <= 0) { P.jy = 0; P.vy = 0; P.air = false; puff(W / 2 + P.x * 150, H - 88, { count: 5, color: ['#fff', '#e8d6b3'], speed: 120, g: 150 }); } }
    if (P.slide > 0) P.slide -= dt; if (P.inv > 0) P.inv -= dt; if (P.stun > 0) P.stun -= dt;
    P.run += dt * (6 + P.spd / 1800);
    // powerup timers
    if (S.magnet > 0) S.magnet -= dt; if (S.x2 > 0) S.x2 -= dt; S.mult = S.x2 > 0 ? 2 : 1;
    // gap regen
    if (S.mode === 'run' && S.gap < 1) S.gap = Math.min(1, S.gap + dt * 0.035);
    // collisions over crossed segments
    if (live && S.mode === 'run') for (let g = prevG; g <= curG; g++) {
      for (const e of (ents.get(g) || [])) {
        if (e.done) continue; const dx = Math.abs(e.x - P.x);
        if (e.kind === 'coin' || e.kind === 'fry' || e.kind === 'magnet' || e.kind === 'shield' || e.kind === 'x2') {
          const rng = (S.magnet > 0 && e.kind === 'coin') ? 1.4 : 0.3; if (dx < rng && Math.abs((e.h || 0) - P.jy) < 360) collect(e);
        } else if (dx < 0.3) {
          if (e.kind === 'block') { if (P.jy < 800) hit(e); }
          else if (e.kind === 'low') { if (P.jy < 280) hit(e); }
          else if (e.kind === 'high') { if (P.slide <= 0) hit(e); else if (!e.cs) { e.cs = 1; S.combo++; S.score += 25 * S.mult; ptext('SLICK! +25', W / 2 + P.x * 150, 300, '#9bd1ff', 20); } }
          if (e.kind === 'low' && P.jy >= 280 && !e.cs) { e.cs = 1; S.score += 25 * S.mult; ptext('HOP! +25', W / 2 + P.x * 150, 300, '#ffe066', 20); }
        }
      }
    }
    // magnet pull for coins ahead handled in collect range; score by distance
    if (S.mode === 'run') { S.score += Math.round(P.spd / 100 * dt * 1.0 * S.mult); }
    if (S.mode === 'run') { const b = Math.floor(dist / SEG / BIOME_LEN); if (b !== S.lastBiome) { S.lastBiome = b; say(BIOMES[b % 4].n.toUpperCase(), 2.2, '#fff'); audio.sfx('chime', 7); fx.flash('#ffffff', 0.25); } }
    bgOff += (CURVE(Math.floor((dist + PZ) / SEG)) * P.spd * dt / SEG) * 0.0006;
    // prune
    const base = Math.floor(dist / SEG); if (segMap.size > 500) for (const k of segMap.keys()) if (k < base - 10) segMap.delete(k); if (ents.size > 400) for (const k of ents.keys()) if (k < base - 20) ents.delete(k);
    // engine-ish run steps
  }
  function collect(e) {
    e.done = true; const k = e.kind, px = W / 2 + P.x * 150;
    if (k === 'coin') { S.score += 10 * S.mult; S.runFries++; S.combo++; audio.sfx('coin', 1 + (S.combo % 10) * 0.05); puff(px, H - 150 - e.h * 0.27, { count: 4, color: ['#ffd23f', '#fff'], speed: 150, up: 80, size: 3 }); }
    else if (k === 'fry') { S.runFries += 10; S.score += 100 * S.mult; audio.sfx('win', 1.2); ptext('FRY BUCKET! +10', px, 280, '#ffd23f', 24); }
    else if (k === 'magnet') { S.magnet = 8 + upl('mag') * 3; audio.sfx('powerup'); say('MAGNET!  Coins fly to you', 1.4, '#ff8a8a'); }
    else if (k === 'shield') { S.shield = 12; audio.sfx('powerup'); say('BUN SHIELD!', 1.2, '#f2c27a'); }
    else if (k === 'x2') { S.x2 = 8 + upl('x2') * 3; audio.sfx('powerup'); say('SAUCE BOOST x2!', 1.4, '#ff9ff3'); }
  }

  const scene = {
    enter() { resetWorld(); P = mkP(); S.mode = 'title'; attract = true; auto = auto || false; },
    update(dt) {
      S.t += dt; if (S.msgT > 0) S.msgT -= dt; shake = Math.max(0, shake - dt * 30);
      for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; } parts = parts.filter((p) => p.t < p.max);
      for (const t of texts) { t.t += dt; t.y -= 40 * dt; } texts = texts.filter((t) => t.t < t.max);
      if (S.mode === 'title') {
        if (!P.bot) { P.bot = true; resetWorld(); P = mkP(); P.bot = true; }
        S.gap = 1; updateWorldBot(dt);
        if (S.overlay) { updateUpgrades(); return; }
        if (input.confirm() || (S.btn.start && PG.ui.clicked(game, S.btn.start))) newRun();
        else if (S.btn.up && PG.ui.clicked(game, S.btn.up)) S.overlay = 'up';
      } else if (S.mode === 'count') {
        S.count -= dt; updateWorld(dt * 0, { lane: 0 }, false); const n = Math.ceil(S.count - 0.5); if (n !== S.lastN) { S.lastN = n; if (n >= 1 && n <= 3) audio.sfx('tick', 0.8 + (3 - n) * 0.2); } P.run += dt * 4; genRows(DRAW * SEG + 3000);
        if (S.count <= 0.5) { S.mode = 'run'; P.spd = 7000; say('GO GO GO!', 1.0, '#7bffb0'); audio.sfx('chime', 12); }
      } else if (S.mode === 'run') {
        const ctl = auto ? botCtl() : readCtl(); updateWorld(dt, ctl, true); S.hint = Math.max(0, S.hint - dt);
        if (!P) return;
      } else if (S.mode === 'caught') {
        S.endT += dt; updateWorld(dt, { lane: 0 }, false); if (S.endT > 1.6) endRun();
      } else if (S.mode === 'over') {
        S.endT += dt; if (S.overlay) { updateUpgrades(); return; }
        if (S.endT > 0.7 && (auto || input.confirm() || (S.btn.again && PG.ui.clicked(game, S.btn.again)))) newRun(); else if (S.btn.up && S.endT > 0.7 && PG.ui.clicked(game, S.btn.up)) S.overlay = 'up';
      }
    },
    draw: drawWorld, drawUI: drawUI,
  };
  function updateWorldBot(dt) { const saveM = S.mode, ctl = botCtl(); updateWorld(dt, ctl, false); P.lane = P.lane; if (ctl.lane) P.lane = clamp(P.lane + ctl.lane, -1, 1); if (ctl.jump && !P.air) { P.vy = 2150; P.air = true; } if (ctl.slide && !P.air && P.slide <= 0) P.slide = 0.62; }
  function updateUpgrades() {
    const p = input.pointer; if (input.pressed('Escape')) S.overlay = null;
    if (p.pressed) for (const b of (S.upBtns || [])) if (PG.ui.hit(p.x, p.y, b)) {
      if (b.act === 'close') { S.overlay = null; return; }
      const l = upl(b.k), cost = Math.round(UPG.find((u) => u.k === b.k).base * Math.pow(1.9, l)); if (l >= 3 || S.fries < cost) { audio.sfx('blep', 0.6); return; } S.fries -= cost; PG.save.set('nr-fries', S.fries); PG.save.set('nr-up-' + b.k, l + 1); audio.sfx('powerup');
    }
  }

  /* ---------------------------------------------------- rendering */
  function project(p, camX, camY, camZ) { p.c.x = -camX; p.c.y = p.y - camY; p.c.z = p.z - camZ; p.s.k = CAMD / p.c.z; p.s.x = Math.round(W / 2 + p.s.k * p.c.x * W / 2); p.s.y = Math.round(HOR - p.s.k * p.c.y * H / 2); p.s.w = Math.round(p.s.k * RW * W / 2); }
  function poly(c, x1, y1, x2, y2, x3, y3, x4, y4, col) { c.fillStyle = col; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.lineTo(x4, y4); c.closePath(); c.fill(); }
  function drawFar(c, b) {
    const sk = c.createLinearGradient(0, 0, 0, HOR + 30); sk.addColorStop(0, b.sky[0]); sk.addColorStop(1, b.sky[1]); c.fillStyle = sk; c.fillRect(0, 0, W, HOR + 40);
    const P0 = 1920, ox = bgOff * 1920, r = PG.seeded(3);
    const col = b.far === 'flames' ? '#240808' : b.far === 'ice' ? '#a8d0ea' : b.far === 'bubbles' ? '#7dd3d8' : '#c9a070';
    c.fillStyle = col; c.beginPath(); c.moveTo(0, HOR + 2);
    for (let x = 0; x <= W; x += 6) { const u = (((x + ox) % P0) + P0) % P0; let h; if (b.far === 'jars') { const k = Math.floor(u / 64); h = 30 + 46 * hsh(k, 1); } else if (b.far === 'ice') { const k = Math.floor(u / 48), f = (u % 48) / 48; h = 20 + 70 * hsh(k, 2) * (1 - Math.abs(f - 0.5) * 1.6); } else if (b.far === 'flames') { h = 34 + 26 * Math.abs(Math.sin(u / 40 + S.t * 3)) + 20 * Math.abs(Math.sin(u / 17 - S.t * 5)); } else h = 26 + 22 * Math.abs(Math.sin(u / 52)) + 12 * Math.sin(u / 19); c.lineTo(x, HOR + 2 - h); }
    c.lineTo(W, HOR + 2); c.closePath(); c.fill();
    if (b.far === 'flames') { c.fillStyle = 'rgba(255,140,30,0.5)'; c.fillRect(0, HOR - 20, W, 22); }
    c.fillStyle = 'rgba(255,255,255,0.14)'; for (let k = 0; k < 8; k++) { const x = (((k * 211 + ox * 0.3) % 1100) + 1100) % 1100 - 70; c.beginPath(); c.arc(x, 60 + (k % 3) * 28, 30 + (k % 4) * 8, 0, TAU); c.fill(); }
  }
  function spr(c, k, u, x, y, e, t, sk) {
    const R = (cx, cy, w, h, col) => { c.fillStyle = col; c.fillRect(x + cx * u, y + cy * u, w * u, h * u); };
    const El = (cx, cy, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x + cx * u, y + cy * u, rx * u, ry * u, 0, 0, TAU); c.fill(); };
    const b = e.b || BIOMES[0];
    switch (k) {
      case 'cab': { const h = 2600, w = 1700; R(-w / 2, -h, w, h, b.wall); R(-w / 2, -h, w, 90, b.trim); R(-w / 2 + 120, -h + 220, w - 240, h - 700, 'rgba(0,0,0,0.12)'); R(-w / 2 + 160, -h + 260, w - 320, h - 780, PG.shade(b.wall, 0.08)); R((e.off > 0 ? -w / 2 + 220 : w / 2 - 300), -h * 0.45, 80, 380, '#d9dde4'); R(-w / 2, -300, w, 300, PG.shade(b.wall, -0.2)); break; }
      case 'jar': R(-200, -700, 400, 700, 'rgba(255,255,255,0.55)'); R(-230, -770, 460, 90, '#c0392b'); El(0, -250, 160, 170, '#e8a33d'); break;
      case 'pot': R(-300, -520, 600, 520, '#9aa3b0'); R(-340, -560, 680, 70, '#c3cad4'); R(-420, -440, 120, 50, '#555'); R(300, -440, 120, 50, '#555'); R(-260, -480, 80, 400, 'rgba(255,255,255,0.3)'); break;
      case 'toaster': R(-330, -520, 660, 520, '#cfd5dc'); R(-250, -560, 200, 50, '#333'); R(50, -560, 200, 50, '#333'); R(-330, -140, 660, 40, '#9aa3ae'); R(250, -400, 50, 120, '#e63946'); break;
      case 'icestack': R(-300, -380, 600, 380, 'rgba(160,230,255,0.9)'); R(-220, -760, 440, 380, 'rgba(190,240,255,0.9)'); R(-300, -380, 600, 60, 'rgba(255,255,255,0.55)'); R(-140, -1050, 280, 290, 'rgba(210,245,255,0.95)'); break;
      case 'peas': R(-300, -640, 600, 640, '#3aa05a'); R(-260, -560, 520, 260, '#e8fff0'); for (let q = 0; q < 6; q++) El(-180 + q * 70, -430, 36, 36, '#7be07a'); R(-300, -700, 600, 70, '#2e8a49'); break;
      case 'flame': { const h = 800 + Math.sin(t * 7 + e.gi) * 240; c.fillStyle = '#ff5a1a'; c.beginPath(); c.moveTo(x - 280 * u, y); c.quadraticCurveTo(x - 340 * u, y - h * 0.6 * u, x, y - h * u); c.quadraticCurveTo(x + 340 * u, y - h * 0.6 * u, x + 280 * u, y); c.fill(); c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(x - 150 * u, y); c.quadraticCurveTo(x - 170 * u, y - h * 0.4 * u, x, y - h * 0.65 * u); c.quadraticCurveTo(x + 170 * u, y - h * 0.4 * u, x + 150 * u, y); c.fill(); break; }
      case 'skewer': R(-18, -1300, 36, 1300, '#cfa66a'); El(0, -1100, 150, 95, '#b5533c'); El(0, -880, 150, 95, '#6aa84f'); El(0, -660, 150, 95, '#e8c46a'); break;
      case 'bubble': for (let q = 0; q < 5; q++) { c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = Math.max(1, 14 * u); c.fillStyle = 'rgba(200,255,255,0.28)'; c.beginPath(); c.arc(x + (q - 2) * 190 * u, y - (260 + q * 170 + Math.sin(t * 2 + q + e.gi) * 40) * u, (130 + q % 2 * 60) * u, 0, TAU); c.fill(); c.stroke(); } break;
      case 'plates': for (let q = 0; q < 6; q++) El(0, -60 - q * 70, 360, 70, q % 2 ? '#fff' : '#e8f4ff'); R(-360, -60, 720, 20, 'rgba(0,0,0,0.12)'); break;
      case 'coin': { const sq = Math.abs(Math.sin(t * 6 + e.gi)); const hh = (e.h || 0) + 260; c.fillStyle = '#ffd23f'; c.beginPath(); c.ellipse(x, y - hh * u, 150 * u * (0.35 + 0.65 * sq), 190 * u, 0, 0, TAU); c.fill(); c.fillStyle = '#ffb703'; c.beginPath(); c.ellipse(x, y - hh * u, 100 * u * (0.35 + 0.65 * sq), 140 * u, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(x - 22 * u * sq, y - (hh + 60) * u, 20 * u * sq, 90 * u); break; }
      case 'fry': { const bob = Math.sin(t * 4) * 40; R(-240, -400 + bob, 480, 400, '#e63946'); for (let q = 0; q < 6; q++) R(-190 + q * 70, -640 + bob - (q % 2) * 60, 50, 280, '#ffd23f'); R(-240, -250 + bob, 480, 90, '#fff'); break; }
      case 'magnet': { const bob = Math.sin(t * 4) * 40; c.strokeStyle = '#e63946'; c.lineWidth = Math.max(2, 120 * u); c.beginPath(); c.arc(x, y - (400 + bob) * u, 190 * u, Math.PI, TAU); c.moveTo(x - 190 * u, y - (400 + bob) * u); c.lineTo(x - 190 * u, y - (230 + bob) * u); c.moveTo(x + 190 * u, y - (400 + bob) * u); c.lineTo(x + 190 * u, y - (230 + bob) * u); c.stroke(); R(-250, -280 + bob, 120, 70, '#eee'); R(130, -280 + bob, 120, 70, '#eee'); break; }
      case 'shield': { const bob = Math.sin(t * 4) * 40; El(0, -330 + bob, 280, 130, '#f2c27a'); R(-280, -330 + bob, 560, 60, '#7a9f35'); El(0, -250 + bob, 280, 100, '#e8b565'); El(-90, -400 + bob, 24, 12, '#fff'); El(70, -420 + bob, 24, 12, '#fff'); break; }
      case 'x2': { const bob = Math.sin(t * 4) * 40; R(-170, -700 + bob, 340, 600, '#e63946'); R(-110, -820 + bob, 220, 130, '#ff8a8a'); PG.ui.text(c, 'x2', x, y - (400 - bob) * u, { size: Math.max(8, 190 * u), color: '#fff', stroke: '#701' }); break; }
      case 'low': { const col = b.low; R(-300, -320, 600, 320, col); R(-300, -320, 600, 70, PG.shade(col, 0.25)); R(-300, -90, 600, 90, PG.shade(col, -0.2)); if (b.skin[0] === 'coals') { El(-130, -330, 60, 40, '#ffd23f'); El(120, -330, 50, 36, '#ff3b1a'); } if (b.skin[0] === 'icecube') { R(-220, -270, 80, 160, 'rgba(255,255,255,0.5)'); } break; }
      case 'high': { const sp = e.lane === -1 || e.lane === 1 ? 0 : 0; R(-30, -2200, 60, 1500, '#555'); R(-380, -760, 760, 140, PG.shade(b.trim, -0.1)); R(-380, -760, 760, 40, PG.shade(b.trim, 0.25)); if (b.skin[1] === 'pan') { El(0, -640, 300, 55, '#2e2e36'); R(300, -680, 260, 40, '#2e2e36'); } else if (b.skin[1] === 'icicles') { for (let q = 0; q < 5; q++) { c.fillStyle = '#d8f4ff'; c.beginPath(); c.moveTo(x + (-300 + q * 150) * u, y - 640 * u); c.lineTo(x + (-220 + q * 150) * u, y - 640 * u); c.lineTo(x + (-260 + q * 150) * u, y - 360 * u); c.fill(); } } else if (b.skin[1] === 'skewers') { for (let q = 0; q < 4; q++) R(-300 + q * 160, -640, 30, 300, '#cfa66a'); } else { R(-330, -640, 660, 50, '#cfd5dc'); for (let q = 0; q < 5; q++) R(-300 + q * 140, -640, 20, 260, '#cfd5dc'); } break; }
      case 'block': { const h = 1150, w = 600, col = b.skin[2] === 'freezerdoor' ? '#cfe8f8' : b.skin[2] === 'drum' ? '#b03a2e' : b.skin[2] === 'soap' ? '#7be3d8' : '#9aa3b0'; R(-w / 2, -h, w, h, col); R(-w / 2, -h, w, 90, PG.shade(col, 0.25)); R(-w / 2, -140, w, 140, PG.shade(col, -0.25)); R(-w / 2 + 70, -h + 200, 110, h - 520, 'rgba(255,255,255,0.28)'); if (b.skin[2] === 'pots') { R(-w / 2 - 70, -h + 300, 90, 50, '#444'); R(w / 2 - 20, -h + 300, 90, 50, '#444'); } if (b.skin[2] === 'drum') { R(-w / 2, -h * 0.5, w, 40, '#ffb703'); } break; }
    }
  }
  function drawNugget(c) {
    const run = P.run, bob = P.air ? 0 : Math.abs(Math.sin(run)) * 7, sl = P.slide > 0 ? 1 : 0, px = W / 2 + (P.x * RW - camXv) * (CAMD / PZ) * W / 2, py = H - 74 - P.jy * (CAMD / PZ) * H / 2 * 0.62;
    if (P.inv > 0 && Math.floor(S.t * 20) % 2 === 0 && S.mode === 'run') return;
    c.save(); c.translate(px, py - bob); c.rotate(P.tilt * 2 + (P.stun > 0 ? Math.sin(S.t * 40) * 0.1 : 0));
    c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.ellipse(0, 40 + bob + P.jy * 0.2, 46 - P.jy * 0.03, 11, 0, 0, TAU); c.fill();
    if (S.shield > 0) { const a = 0.35 + Math.sin(S.t * 8) * 0.1; c.fillStyle = 'rgba(255,225,130,' + a + ')'; c.beginPath(); c.ellipse(0, -30, 78, 82, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(255,240,170,0.8)'; c.lineWidth = 3; c.stroke(); }
    c.scale(1, sl ? 0.55 : 1); c.translate(0, sl ? 36 : 0);
    // legs
    const lp = Math.sin(run * 2) * 14; c.fillStyle = '#f2c27a'; c.fillRect(-20, 18 + (P.air ? 0 : Math.max(0, lp)) * 0.3, 12, 24 - (P.air ? 6 : lp * 0.4)); c.fillRect(8, 18 + (P.air ? 0 : Math.max(0, -lp)) * 0.3, 12, 24 - (P.air ? 6 : -lp * 0.4)); c.fillStyle = '#e63946'; c.fillRect(-24, 38 + (P.air ? -6 : -lp * 0.3 + 4), 20, 8); c.fillRect(4, 38 + (P.air ? -6 : lp * 0.3 + 4), 20, 8);
    // cape napkin
    c.fillStyle = '#e63946'; c.beginPath(); c.moveTo(-26, -40); c.quadraticCurveTo(-46 + Math.sin(run * 2) * 8, 0 + P.spd * 0.0004, -34, 30 + Math.sin(run * 2 + 1) * 6); c.lineTo(34, 30 + Math.sin(run * 2) * 6); c.quadraticCurveTo(46 - Math.sin(run * 2) * 8, 0, 26, -40); c.closePath(); c.fill(); c.fillStyle = '#fff'; for (let k = 0; k < 4; k++) c.fillRect(-26 + k * 17, -40 + (k % 2) * 10, 8, 8);
    // body nugget (back view)
    c.fillStyle = '#c98a3a'; c.beginPath(); c.moveTo(-40, 10); c.quadraticCurveTo(-52, -56, -14, -76); c.quadraticCurveTo(22, -90, 42, -52); c.quadraticCurveTo(52, -10, 30, 18); c.quadraticCurveTo(-10, 30, -40, 10); c.fill();
    c.fillStyle = '#e0a550'; c.beginPath(); c.moveTo(-32, 4); c.quadraticCurveTo(-42, -48, -10, -66); c.quadraticCurveTo(20, -78, 34, -48); c.quadraticCurveTo(40, -12, 22, 8); c.quadraticCurveTo(-8, 18, -32, 4); c.fill();
    c.fillStyle = 'rgba(160,100,30,0.55)'; [[-12, -30, 5], [14, -50, 4], [20, -10, 4], [-24, -52, 3], [4, -8, 4]].forEach((q) => { c.beginPath(); c.arc(q[0], q[1], q[2], 0, TAU); c.fill(); });
    c.fillStyle = 'rgba(255,255,255,0.28)'; c.beginPath(); c.ellipse(-12, -58, 14, 6, -0.5, 0, TAU); c.fill();
    // arms
    c.strokeStyle = '#c98a3a'; c.lineWidth = 8; c.lineCap = 'round'; const as = Math.sin(run * 2) * 14; c.beginPath(); c.moveTo(-36, -24); c.lineTo(-52, -14 + as); c.moveTo(38, -24); c.lineTo(54, -14 - as); c.stroke();
    // side glance eye + chef hat peek
    c.fillStyle = '#fff'; c.beginPath(); c.arc(36, -58, 7, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(38, -58, 3, 0, TAU); c.fill();
    c.restore();
  }
  let camXv = 0;
  function drawChef(c) {
    const k = 1 - S.gap; if (k <= 0.02) return; const cg = S.mode === 'caught' ? Math.min(1, S.endT * 1.2) : 0, rise = Math.min(0.8, k * k * 1.1), sc = 0.5 + rise * 0.3 + cg * 1.2, y0 = H + 100 - rise * 170 - cg * 220;
    c.save(); c.translate(W / 2 + Math.sin(S.t * 6) * 6, y0); c.scale(sc, sc);
    c.fillStyle = '#f2b894'; c.beginPath(); c.ellipse(0, 0, 230, 210, 0, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(-100, -190, 78, 0, TAU); c.arc(0, -225, 92, 0, TAU); c.arc(100, -190, 78, 0, TAU); c.fill(); c.fillRect(-160, -190, 320, 60);
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-80, -60, 46, 54, 0, 0, TAU); c.ellipse(80, -60, 46, 54, 0, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(-74, -50, 18, 0, TAU); c.arc(74, -50, 18, 0, TAU); c.fill();
    c.strokeStyle = '#3b2412'; c.lineWidth = 14; c.lineCap = 'round'; c.beginPath(); c.moveTo(-140, -130); c.lineTo(-30, -96); c.moveTo(140, -130); c.lineTo(30, -96); c.stroke();
    c.fillStyle = '#3b2412'; c.beginPath(); c.moveTo(-150, 30); c.quadraticCurveTo(0, 70, 150, 30); c.quadraticCurveTo(100, 110, 0, 90); c.quadraticCurveTo(-100, 110, -150, 30); c.fill();
    c.fillStyle = '#7a1a1a'; c.beginPath(); c.ellipse(0, 110, 90, 40 + Math.sin(S.t * 10) * 8, 0, 0, TAU); c.fill(); c.fillStyle = '#fff'; for (let q = 0; q < 6; q++) c.fillRect(-70 + q * 24, 80, 16, 22);
    c.restore();
  }
  function drawWorld(c) {
    const base = Math.floor(dist / SEG); if (!P) return; const b0 = BIOMES[biomeAt(base)];
    c.save(); if (shake > 0) c.translate(rand(-shake, shake) * 0.4, rand(-shake, shake) * 0.4);
    if (S.mode === 'run') { c.translate(W / 2, H / 2); c.rotate(P.tilt * 0.5); c.translate(-W / 2, -H / 2); }
    drawFar(c, b0);
    genRows(dist + DRAW * SEG + 3000);
    const s0 = getSeg(base), basePct = (dist % SEG) / SEG, pg = Math.floor((dist + PZ) / SEG), ps = getSeg(pg), pPct = ((dist + PZ) % SEG) / SEG, pY = ease(ps.p1.y, ps.p2.y, pPct);
    camXv = P.x * RW * 0.72; const camX = camXv, camY = pY + CAMH;
    let maxy = H, x = 0, dx = -(s0.curve * basePct);
    const vis = [];
    for (let n = 0; n < DRAW; n++) {
      const s = getSeg(base + n); project(s.p1, camX - x, camY, dist); project(s.p2, camX - x - dx, camY, dist);
      x += dx; dx += s.curve; s.clip = maxy; vis.push(s);
      if (s.p1.c.z <= CAMD || s.p2.s.y >= s.p1.s.y || s.p2.s.y >= maxy) continue;
      const a = s.p1.s, bb = s.p2.s, pl = s.pal, k = s.dark ? 1 : 0;
      c.fillStyle = pl.side[k]; c.fillRect(0, bb.y, W, a.y - bb.y);
      const r1 = a.w / 6, r2 = bb.w / 6, l1 = a.w / 32, l2 = bb.w / 32, rc = pl.rum[k];
      poly(c, a.x - a.w - r1, a.y, a.x - a.w, a.y, bb.x - bb.w, bb.y, bb.x - bb.w - r2, bb.y, rc); poly(c, a.x + a.w + r1, a.y, a.x + a.w, a.y, bb.x + bb.w, bb.y, bb.x + bb.w + r2, bb.y, rc);
      poly(c, a.x - a.w, a.y, a.x + a.w, a.y, bb.x + bb.w, bb.y, bb.x - bb.w, bb.y, pl.road[k]);
      if (!s.dark) { const lw1 = a.w * 2 / LANES, lw2 = bb.w * 2 / LANES; let lx1 = a.x - a.w + lw1, lx2 = bb.x - bb.w + lw2; for (let ln = 1; ln < LANES; ln++, lx1 += lw1, lx2 += lw2) poly(c, lx1 - l1 / 2, a.y, lx1 + l1 / 2, a.y, lx2 + l2 / 2, bb.y, lx2 - l2 / 2, bb.y, pl.lane); }
      maxy = a.y;
    }
    const hz = c.createLinearGradient(0, HOR - 4, 0, HOR + 80); hz.addColorStop(0, b0.sky[1]); hz.addColorStop(1, 'rgba(255,255,255,0)'); c.globalAlpha = 0.6; c.fillStyle = hz; c.fillRect(0, HOR - 4, W, 84); c.globalAlpha = 1;
    // sprites far->near
    for (let n = DRAW - 1; n >= 0; n--) {
      const s = vis[n]; if (!s || s.p1.c.z <= CAMD) continue; const k = s.p1.s.k, u = k * W / 2, sx = s.p1.s.x, sy = s.p1.s.y, clipY = s.clip, fog = clamp(1 - n / DRAW * 0.0, 0, 1);
      const list = [];
      for (const d of decoOf(s)) list.push({ d: d, kind: d.kind, off: d.off, e: { b: s.pal, off: d.off, gi: s.gi } });
      for (const e of (ents.get(s.gi) || [])) if (!e.done) list.push({ kind: e.kind, off: e.x, e: Object.assign(e, { b: s.pal }) });
      for (const it of list) {
        if (u * 500 < 1) continue; const px = sx + u * it.off * RW, clip = clipY < sy;
        if (clip) { c.save(); c.beginPath(); c.rect(0, 0, W, clipY); c.clip(); }
        const fade = n > DRAW * 0.8 ? 1 - (n - DRAW * 0.8) / (DRAW * 0.2) : 1; if (fade < 1) c.globalAlpha = Math.max(0, fade);
        // soft shadow under objects
        if (it.kind !== 'cab' && it.kind !== 'coin' && it.kind !== 'bubble') { c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(px, sy, 330 * u, 60 * u, 0, 0, TAU); c.fill(); }
        spr(c, it.kind, u, px, sy, it.e, S.t);
        c.globalAlpha = 1; if (clip) c.restore();
      }
    }
    c.restore();
    c.save(); if (shake > 0) c.translate(rand(-shake, shake) * 0.3, rand(-shake, shake) * 0.3);
    drawChef(c); if (S.mode !== 'title') drawNugget(c);
    // speed streaks
    if (S.mode === 'run' && P.spd > 10500) { c.strokeStyle = 'rgba(255,255,255,' + clamp((P.spd - 10500) / 8000, 0, 0.3) + ')'; c.lineWidth = 2; for (let k = 0; k < 14; k++) { const a = rand(0, TAU), r0 = rand(260, 340); c.beginPath(); c.moveTo(W / 2 + Math.cos(a) * r0 * 1.5, HOR + 60 + Math.sin(a) * r0 * 0.7); c.lineTo(W / 2 + Math.cos(a) * (r0 + 70) * 1.5, HOR + 60 + Math.sin(a) * (r0 + 70) * 0.7); c.stroke(); } }
    for (const p of parts) { c.globalAlpha = Math.max(0, 1 - p.t / p.max); c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.fill(); } c.globalAlpha = 1;
    // vignette
    const v = c.createRadialGradient(W / 2, H / 2, 260, W / 2, H / 2, 650); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.32)'); c.fillStyle = v; c.fillRect(0, 0, W, H);
    c.restore();
  }
  function drawHUD(c) {
    PG.ui.panel(c, 12, 8, 220, 62, { color: 'rgba(30,18,10,0.78)', radius: 14, shadow: false });
    PG.ui.text(c, 'SCORE', 24, 24, { size: 13, align: 'left', color: '#d9b98c' }); PG.ui.text(c, S.score.toLocaleString(), 24, 50, { size: 29, align: 'left', color: '#fff', stroke: '#2a1a10' });
    PG.ui.text(c, Math.round(dist / 100) + ' m', 218, 50, { size: 18, align: 'right', color: '#ffe066' });
    PG.ui.panel(c, W - 192, 8, 180, 62, { color: 'rgba(30,18,10,0.78)', radius: 14, shadow: false });
    c.fillStyle = '#ffd23f'; for (let q = 0; q < 4; q++) c.fillRect(W - 176 + q * 7, 24 - (q % 2) * 3, 5, 24); c.fillStyle = '#e63946'; c.fillRect(W - 180, 40, 38, 14);
    PG.ui.text(c, String(S.runFries), W - 130, 40, { size: 28, align: 'left', color: '#ffe066', stroke: '#2a1a10' });
    // chef gap
    const g = S.gap; c.fillStyle = 'rgba(30,18,10,0.78)'; PG.ui.roundRect(c, W / 2 - 110, 12, 220, 26, 10); c.fill(); c.fillStyle = g > 0.6 ? '#7bffb0' : g > 0.3 ? '#ffd23f' : '#ff5a5a'; PG.ui.roundRect(c, W / 2 - 106, 16, Math.max(8, 212 * g), 18, 7); c.fill(); PG.ui.text(c, g > 0.99 ? 'CHEF GUS IS FAR' : g > 0.45 ? 'CHEF GUS IS CLOSE!' : 'HE IS RIGHT BEHIND YOU!', W / 2, 25, { size: 12, color: '#fff', stroke: '#2a1a10' });
    let yy = 82; const bar = (label, v, mx, col) => { c.fillStyle = 'rgba(30,18,10,0.75)'; PG.ui.roundRect(c, 12, yy, 150, 20, 8); c.fill(); c.fillStyle = col; PG.ui.roundRect(c, 15, yy + 3, Math.max(5, 144 * v / mx), 14, 6); c.fill(); PG.ui.text(c, label, 87, yy + 10, { size: 11, color: '#fff', stroke: '#222' }); yy += 26; };
    if (S.magnet > 0) bar('MAGNET', S.magnet, 14, '#ff6b6b'); if (S.x2 > 0) bar('SAUCE x2', S.x2, 14, '#ff9ff3'); if (S.shield > 0) bar('BUN SHIELD', S.shield, 12, '#f2c27a');
    if (S.msgT > 0) PG.ui.text(c, S.msg, W / 2, 130, { size: 34, color: S.msgCol, stroke: '#2a1a10', alpha: clamp(S.msgT * 2, 0, 1), scale: 1 + Math.max(0, S.msgT - 1.1) * 0.5 });
    for (const t of texts) PG.ui.text(c, t.str, t.x, t.y, { size: t.size, color: t.col, stroke: '#2a1a10', alpha: 1 - t.t / t.max });
    if (S.hint > 0 && S.mode === 'run') PG.ui.text(c, '\u2190 \u2192 lane      \u2191 jump (butter)      \u2193 slide (pans)', W / 2, H - 20, { size: 16, color: '#fff', stroke: '#2a1a10', alpha: clamp(S.hint, 0, 1) });
  }
  function drawUpgrades(c) {
    c.fillStyle = 'rgba(15,8,4,0.9)'; c.fillRect(0, 0, W, H); S.upBtns = [];
    PG.ui.text(c, 'FRY SHOP', W / 2, 60, { size: 44, color: '#ffe066', stroke: '#5a3500' }); PG.ui.text(c, 'Fries: ' + S.fries.toLocaleString(), W / 2, 104, { size: 24, color: '#fff' });
    UPG.forEach((u, i) => {
      const l = upl(u.k), y = 150 + i * 104, cost = Math.round(u.base * Math.pow(1.9, l)), max = l >= 3, can = !max && S.fries >= cost;
      PG.ui.panel(c, 130, y, 700, 90, { color: 'rgba(50,30,16,0.95)', stroke: can ? '#7bffb0' : '#6b4a2a' });
      PG.ui.text(c, u.n, 150, y + 26, { size: 22, align: 'left', color: '#fff' }); PG.ui.text(c, u.d(l) + (max ? '' : '   \u2192   ' + u.d(l + 1)), 150, y + 58, { size: 15, align: 'left', color: '#d9b98c' });
      for (let q = 0; q < 3; q++) { c.fillStyle = q < l ? '#ffd23f' : 'rgba(0,0,0,0.4)'; c.beginPath(); c.arc(540 + q * 22, y + 26, 8, 0, TAU); c.fill(); }
      const b = { x: 690, y: y + 18, w: 120, h: 54, k: u.k, act: 'buy' }; S.upBtns.push(b); PG.ui.button(game, c, { x: b.x, y: b.y, w: b.w, h: b.h, label: max ? 'MAX' : cost + ' fries', color: can ? '#2ec4b6' : '#7a6a5a', size: 17 });
    });
    const cb = { x: W / 2 - 100, y: 466, w: 200, h: 50, act: 'close' }; S.upBtns.push(cb); PG.ui.button(game, c, { x: cb.x, y: cb.y, w: cb.w, h: cb.h, label: 'BACK', color: '#ff7aa8', size: 22 });
  }
  function drawTitle(c) {
    c.fillStyle = 'rgba(30,14,6,0.4)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'NUGGET', W / 2 - 100, 96, { size: 100, color: '#ffd23f', stroke: '#7a3a00', shadow: 'rgba(0,0,0,0.4)', rotate: -0.04 + Math.sin(S.t * 1.4) * 0.012 });
    PG.ui.text(c, 'RUN', W / 2 + 190, 176, { size: 100, color: '#fff', stroke: '#c0272d', shadow: 'rgba(0,0,0,0.4)', rotate: 0.04 + Math.sin(S.t * 1.2) * 0.012 });
    PG.ui.text(c, 'Escape the Hangry Chef. Hop the butter. Duck the pans.', W / 2, 246, { size: 19, color: '#fff', stroke: '#2a1a10' });
    const b = { x: W / 2 - 130, y: 312, w: 260, h: 62, label: 'RUN, NIGEL!', color: '#ff7aa8', size: 28 }; S.btn.start = b; PG.ui.button(game, c, b);
    const ub = { x: W / 2 - 100, y: 392, w: 200, h: 46, label: 'FRY SHOP', color: '#f59e0b', size: 20 }; S.btn.up = ub; PG.ui.button(game, c, ub);
    PG.ui.text(c, 'Arrows / WASD    Swipe on touch    SPACE to start      BEST ' + S.hi.toLocaleString() + '   FRIES ' + S.fries, W / 2, 478, { size: 14, color: '#fff', stroke: '#2a1a10' });
  }
  function drawOver(c) {
    c.fillStyle = 'rgba(15,8,4,' + clamp(S.endT * 1.4, 0, 0.88) + ')'; c.fillRect(0, 0, W, H);
    PG.ui.panel(c, W / 2 - 250, 40, 500, 460, { color: 'rgba(40,24,12,0.97)', stroke: '#ffb703', lineWidth: 4 });
    PG.ui.text(c, 'CAUGHT!', W / 2, 92, { size: 58, color: '#ff8a8a', stroke: '#3a0a0a' }); PG.ui.text(c, 'Chef Gus says: "Perfectly golden."', W / 2, 132, { size: 15, color: '#d9b98c' });
    PG.ui.text(c, S.score.toLocaleString(), W / 2, 198, { size: 64, color: '#ffe066', stroke: '#3b2200' }); if (S.newHi) PG.ui.text(c, 'NEW BEST!', W / 2 + 180, 176, { size: 22, color: '#ff9ff3', stroke: '#3b1a4a', rotate: 0.2 });
    PG.ui.text(c, '"' + rankOf(S.score) + '"', W / 2, 254, { size: 28, color: '#9bf6a0', stroke: '#10331a' });
    const rows = [['Distance', Math.round(dist / 100) + ' m'], ['Fries earned', '+' + S.earned], ['Jumps', S.jumps], ['Hits taken', S.hits], ['Total fries', S.fries], ['Best', S.hi.toLocaleString()]];
    rows.forEach((r, i) => { const x = W / 2 + (i % 2 ? 20 : -220), y = 306 + Math.floor(i / 2) * 34; PG.ui.text(c, r[0], x, y, { size: 16, align: 'left', color: '#d9b98c' }); PG.ui.text(c, String(r[1]), x + 200, y, { size: 18, align: 'right', color: '#fff' }); });
    const b = { x: W / 2 - 230, y: 420, w: 220, h: 54, label: 'RUN AGAIN', color: '#ff7aa8', size: 24 }; S.btn.again = b; PG.ui.button(game, c, b);
    const ub = { x: W / 2 + 10, y: 420, w: 220, h: 54, label: 'FRY SHOP', color: '#f59e0b', size: 24 }; S.btn.up = ub; PG.ui.button(game, c, ub);
  }
  function drawUI(c) {
    if (S.overlay === 'up') { drawUpgrades(c); return; }
    if (S.mode === 'title') { drawTitle(c); return; }
    drawHUD(c);
    if (S.mode === 'count') { const n = Math.ceil(S.count - 0.5); PG.ui.text(c, n > 0 ? String(n) : 'GO!', W / 2, 250, { size: 120, color: n > 0 ? '#ffe066' : '#7bffb0', stroke: '#3b2200', scale: 1 + ((S.count - 0.5) % 1) * 0.3 }); }
    if (S.mode === 'caught') PG.ui.text(c, 'CHOMP!', W / 2, 220, { size: 90, color: '#ff6b6b', stroke: '#3a0a0a', scale: 1 + S.endT * 0.3 });
    if (S.mode === 'over') drawOver(c);
  }
  window.__nr = { S: S, get P() { return P; }, get dist() { return dist; }, setAuto: (v) => { auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
