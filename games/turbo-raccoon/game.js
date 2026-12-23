/* TURBO RACCOON - PreGames
 * Pseudo-3D arcade racer. A raccoon on a scooter delivers a (stolen) pizza across 5 stages before time runs out.
 * Arrow keys / WASD steer + gas/brake, SPACE or SHIFT = nitro. Mouse/touch: hold to drive, steer toward the pointer, tap the top strip for nitro.
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'turbo-raccoon', title: 'Turbo Raccoon', width: W, height: H, bg: '#101020' });
  const audio = game.audio, input = game.input, fx = game.fx;

  const SEG = 200, RW = 2000, LANES = 3, CAMH = 1000, DRAW = 170, HOR = 215, RUMBLE = 3;
  const CAMD = 1 / Math.tan((100 / 2) * Math.PI / 180), PZ = CAMH * CAMD;
  const MAXS = SEG / (1 / 60), ACC = MAXS / 5, BRK = -MAXS, DEC = -MAXS / 5.5, OFFDEC = -MAXS / 2, OFFLIM = MAXS / 4, CENT = 0.3, PW = 0.3;
  const RANKS = [[0, 'Learner\'s Permit'], [6000, 'Speed Bump'], [14000, 'Pizza Pilot'], [26000, 'Tire Shredder'], [42000, 'Cheese Racer'], [62000, 'Crust Commander'], [90000, 'Turbo Raccoon Legend']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };

  const STAGES = [
    { n: 'Downtown Dash', len: 2200, curve: 2.2, hill: 25, cars: 38, theme: 'city', allow: 58, sky: ['#5db8ff', '#d9f2ff'], road: ['#6b6b73', '#62626a'], grass: ['#3fae5a', '#37a051'], rum: ['#ffffff', '#e63946'], lane: '#ffffff', far: 'city', near: '#7fb8d8' },
    { n: 'Sunset Desert', len: 2500, curve: 3, hill: 40, cars: 44, theme: 'desert', allow: 64, sky: ['#ff7a4a', '#ffe3a8'], road: ['#7a675b', '#715f53'], grass: ['#e4b068', '#d6a05a'], rum: ['#ffffff', '#d9480f'], lane: '#ffe9c2', far: 'mesa', near: '#c9794a' },
    { n: 'Snowy Pass', len: 2700, curve: 4, hill: 55, cars: 46, theme: 'snow', allow: 70, sky: ['#9cc9ec', '#f2fbff'], road: ['#59626f', '#515a67'], grass: ['#f2fafe', '#dcecf5'], rum: ['#ffffff', '#3b82f6'], lane: '#ffffff', far: 'peaks', near: '#a9c8de' },
    { n: 'Neon Night', len: 2900, curve: 4.5, hill: 45, cars: 58, theme: 'night', allow: 76, sky: ['#0a0530', '#5a1f9a'], road: ['#2d2a4d', '#272444'], grass: ['#171233', '#120e2b'], rum: ['#ff3ea5', '#00e5ff'], lane: '#ffe066', far: 'neon', near: '#2a1a5a' },
    { n: 'Volcano Run', len: 3300, curve: 5.5, hill: 70, cars: 60, theme: 'lava', allow: 86, sky: ['#2a0707', '#ff6a1a'], road: ['#3f3744', '#383040'], grass: ['#3d1c14', '#32160f'], rum: ['#ffb703', '#7a1f0a'], lane: '#ffcf70', far: 'volcano', near: '#4a1810' },
  ];
  const SIGNS = ['SLOW DOWN... NAH', 'PIZZA 3 MIN AGO', 'HONK IF HUNGRY', 'BEWARE OF GRANNY', 'EAT MORE CHEESE', 'RACCOONS HAVE RIGHTS', 'NEXT EXIT: CARBS', 'DRIVE LIKE YOU STOLE IT'];
  const CARCOLS = ['#e63946', '#2a9d8f', '#f4a261', '#4361ee', '#9b5de5', '#f1c40f', '#c0c0c8', '#2ec4b6'];

  const SONG = (function () {
    const ch = [[45, 48, 52], [41, 45, 48], [43, 47, 50], [40, 44, 47]];
    const bass = [], arp = [], lead = [], r = PG.seeded(77), sc = [69, 72, 74, 76, 79, 81];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 2 === 0 ? c[0] - 12 : (i % 4 === 3 ? c[0] : 0)); arp.push(i % 4 === 1 ? c[2] + 12 : (i % 4 === 3 ? c[1] + 12 : 0)); lead.push(i % 2 === 0 && r() < 0.7 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 150, bass: bass, arp: arp, lead: lead, leadType: 'square', drums: 'k.hhs.hhk.hhskhh' };
  })();

  /* ------------------------------------------------------------ state */
  const S = { mode: 'title', t: 0, stage: 0, score: 0, hi: PG.save.get('tr-hi', 0), slices: 3, time: 0, nitro: 60, btn: {}, msg: '', msgT: 0, count: 0, clearT: 0, endT: 0, win: false, newHi: false, combo: 0, comboT: 0, coins: 0, passes: 0, crashes: 0, closeCalls: 0, topSpeed: 0, stageBonus: 0, cleared: false, cpHit: false, inv: 0 };
  let segs = [], trackLen = 0, cars = [], P = null, bgOff = [0, 0], parts = [], texts = [], auto = /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : ''), attract = true;
  let eng = null, shake = 0;

  const ease = { i: (a, b, p) => a + (b - a) * p * p, o: (a, b, p) => a + (b - a) * (1 - Math.pow(1 - p, 2)), io: (a, b, p) => a + (b - a) * (-Math.cos(p * Math.PI) / 2 + 0.5) };
  const wrap = (v, m) => ((v % m) + m) % m;
  const segAt = (z) => segs[Math.floor(wrap(z, trackLen) / SEG) % segs.length];
  function say(m, t, col) { S.msg = m; S.msgT = t || 1.6; S.msgCol = col || '#fff'; }
  function ptext(str, x, y, col, size) { texts.push({ str: str, x: x, y: y, col: col || '#fff', size: size || 28, t: 0, max: 1 }); }
  function puff(x, y, o) { const n = o.count || 10, cols = Array.isArray(o.color) ? o.color : [o.color || '#fff']; for (let i = 0; i < n; i++) { const a = rand(0, TAU), sp = rand((o.speed || 200) * 0.3, o.speed || 200); if (parts.length > 300) parts.shift(); parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up || 0), t: 0, max: rand(0.4, 0.9), s: o.size || 4, c: pick(cols), g: o.g === undefined ? 400 : o.g }); } }

  /* ------------------------------------------------------------ track generation */
  function addSeg(curve, y) {
    const n = segs.length, prevY = n ? segs[n - 1].p2.y : 0;
    segs.push({ i: n, p1: { y: prevY, z: n * SEG, c: {}, s: {} }, p2: { y: y, z: (n + 1) * SEG, c: {}, s: {} }, curve: curve, spr: [], cars: [], dark: Math.floor(n / RUMBLE) % 2 === 1, clip: 0 });
  }
  const lastY = () => (segs.length ? segs[segs.length - 1].p2.y : 0);
  function addRoad(enter, hold, leave, curve, y) {
    const sy = lastY(), ey = sy + (y || 0) * SEG, tot = enter + hold + leave;
    for (let n = 0; n < enter; n++) addSeg(ease.i(0, curve, n / enter), ease.io(sy, ey, n / tot));
    for (let n = 0; n < hold; n++) addSeg(curve, ease.io(sy, ey, (enter + n) / tot));
    for (let n = 0; n < leave; n++) addSeg(ease.io(curve, 0, n / leave), ease.io(sy, ey, (enter + hold + n) / tot));
  }
  function buildStage(si) {
    const st = STAGES[si], r = PG.seeded(1000 + si * 77); segs = []; cars = [];
    addRoad(25, 25, 25, 0, 0); // start straight
    let guard = 0;
    const rr = (a, b) => Math.floor(a + r() * (b - a)), sg = () => (r() < 0.5 ? -1 : 1);
    while (segs.length < st.len && guard++ < 400) {
      const k = r();
      if (k < 0.2) addRoad(rr(15, 30), rr(15, 50), rr(15, 30), 0, rr(-st.hill, st.hill) * (r() < 0.5 ? 0.4 : 0.9));
      else if (k < 0.5) addRoad(rr(20, 35), rr(30, 70), rr(20, 35), sg() * (st.curve * (0.4 + r() * 0.6)), 0);
      else if (k < 0.65) { const c = st.curve * (0.4 + r() * 0.6) * sg(); addRoad(rr(15, 25), rr(20, 40), rr(15, 25), c, rr(-st.hill, st.hill) * 0.7); addRoad(rr(15, 25), rr(20, 40), rr(15, 25), -c, rr(-st.hill, st.hill) * 0.7); }
      else if (k < 0.8) addRoad(rr(20, 40), rr(10, 30), rr(20, 40), 0, 0);
      else addRoad(rr(25, 40), rr(30, 60), rr(25, 40), sg() * st.curve * 0.55, rr(-st.hill, st.hill));
    }
    // end: settle y to 0, finish straight
    const ey = lastY(); addRoad(40, 60, 40, 0, -ey / SEG);
    const finishIdx = segs.length - 10; for (let k = 0; k < DRAW + 20; k++) addSeg(0, lastY());
    trackLen = segs.length * SEG; S.finishZ = finishIdx * SEG; S.cpZ = Math.floor(finishIdx * 0.5) * SEG;
    segs.forEach((s) => { s.dark = Math.floor(s.i / RUMBLE) % 2 === 1; });
    // roadside sprites
    const th = st.theme;
    for (let n = 6; n < finishIdx + 20; n += rr(3, 7)) {
      for (const side of [-1, 1]) {
        if (r() < 0.25) continue; const off = side * (1.3 + r() * 2.6), kind = pickSprite(th, r);
        segs[n].spr.push({ kind: kind, off: off, hw: spriteHW(kind), z: n * SEG });
      }
    }
    for (let n = 30; n < finishIdx; n += rr(60, 110)) { const side = r() < 0.5 ? -1 : 1; segs[n].spr.push({ kind: 'sign', off: side * 1.5, hw: 0.2, text: pick(SIGNS), z: n * SEG, big: r() < 0.5 }); }
    // cp + finish
    const cpi = Math.floor(S.cpZ / SEG); segs[cpi].spr.push({ kind: 'arch', off: 0, hw: 0, text: 'CHECKPOINT', z: cpi * SEG }); segs[finishIdx].spr.push({ kind: 'arch', off: 0, hw: 0, text: 'PIZZERIA!', fin: 1, z: finishIdx * SEG });
    // pickups
    const pk = []; for (let n = 40; n < finishIdx - 20; n += rr(18, 40)) { const lane = [-0.62, 0, 0.62][rr(0, 3)], len = rr(5, 10); for (let q = 0; q < len; q++) segs[Math.min(finishIdx, n + q * 2)].spr.push({ kind: 'coin', off: lane, hw: 0.14, pick: 1, z: (n + q * 2) * SEG }); }
    for (let n = 150; n < finishIdx - 30; n += rr(260, 420)) { const lane = [-0.62, 0, 0.62][rr(0, 3)]; segs[n].spr.push({ kind: r() < 0.55 ? 'box' : 'clock', off: lane, hw: 0.17, pick: 1, z: n * SEG }); }
    if (si >= 1) for (let n = 60; n < finishIdx - 20; n += rr(34, 70)) { const lane = [-0.7, 0, 0.7][rr(0, 3)] + rand(-0.1, 0.1); segs[n].spr.push({ kind: 'cone', off: lane, hw: 0.14, hazard: 1, z: n * SEG }); }
    // traffic
    for (let i = 0; i < st.cars; i++) {
      const type = r() < 0.18 ? 'truck' : 'car', z = rr(70, finishIdx - 10) * SEG, off = [-0.66, 0, 0.66][rr(0, 3)] + (r() - 0.5) * 0.15;
      const c = { offset: off, z: z, type: type, col: pick(CARCOLS), speed: MAXS * (type === 'truck' ? 0.16 + r() * 0.1 : 0.22 + r() * 0.3) * (1 + si * 0.05), w: type === 'truck' ? 0.4 : 0.3, rel: 0, passed: false, seg: null };
      cars.push(c); const s = segAt(z); s.cars.push(c); c.seg = s;
    }
  }
  function pickSprite(th, r) {
    const lists = { city: ['building', 'building', 'building', 'lamp', 'tree'], desert: ['cactus', 'cactus', 'rock', 'rock', 'dtree'], snow: ['pine', 'pine', 'pine', 'snowman', 'rock'], night: ['nbuilding', 'nbuilding', 'nlamp', 'nlamp', 'palm'], lava: ['lrock', 'lrock', 'geyser', 'dtree', 'lrock'] };
    const a = lists[th]; return a[Math.floor(r() * a.length)];
  }
  function spriteHW(k) { return { building: 0.5, nbuilding: 0.5, lamp: 0.06, nlamp: 0.06, tree: 0.2, cactus: 0.12, rock: 0.2, dtree: 0.14, pine: 0.2, snowman: 0.16, palm: 0.12, lrock: 0.22, geyser: 0.14 }[k] || 0.2; }

  /* ------------------------------------------------------------ run flow */
  function newRun() {
    S.score = 0; S.stage = 0; S.slices = 3; S.nitro = 60; S.win = false; S.newHi = false; S.coins = 0; S.passes = 0; S.crashes = 0; S.closeCalls = 0; S.topSpeed = 0; S.time = 0;
    attract = false; audio.unlock(); audio.music.start(SONG); game.report('start'); startStage(0);
  }
  function startStage(si) {
    S.stage = si; const st = STAGES[si]; buildStage(si);
    P = { x: 0, pos: 0, speed: 0, spin: 0, inv: 0, steer: 0, bounce: 0, y: 0, offroad: 0, boost: 0, lean: 0, stun: 0 };
    S.time = Math.round(st.allow * 0.55 + Math.min(S.carry || 0, 12)); S.carry = 0; S.cpHit = false; S.mode = 'count'; S.count = 3.6; S.cleared = false; parts = []; texts = [];
    S.stageStartScore = S.score; bgOff = [0, 0];
  }
  function endRun(win) {
    S.win = win; S.mode = 'over'; S.endT = 0; audio.music.stop(); audio.sfx(win ? 'win' : 'lose'); if (eng) eng.g.gain.value = 0;
    S.newHi = S.score > S.hi; if (S.newHi) { S.hi = S.score; PG.save.set('tr-hi', S.hi); }
    game.report('gameover', { score: S.score, best: S.hi, stage: S.stage + 1, win: win });
  }
  function stageClear() {
    S.mode = 'clear'; S.clearT = 0; audio.sfx('win'); fx.flash('#ffe066', 0.4);
    S.timeBonus = Math.round(S.time * 100); S.sliceBonus = S.slices * 500; S.score += S.timeBonus + S.sliceBonus + 2000; S.carry = S.time;
  }
  function crash(why, sev) {
    if (P.inv > 0 || P.spin > 0) return;
    S.slices--; S.crashes++; P.spin = 0.9; P.inv = 2.2; P.speed *= sev || 0.3; shake = 14; fx.shake(12); audio.sfx('explode', 0.8); audio.sfx('hurt');
    puff(W / 2, H - 120, { count: 22, color: ['#ffd23f', '#e63946', '#fff', '#f4a261'], speed: 380, up: 200, size: 5 });
    S.combo = 0; say(S.slices > 0 ? pick(['OUCH! -1 SLICE', 'THAT\'S NOT A SHORTCUT!', 'PIZZA DAMAGE!']) : 'PIZZA RUINED!', 1.8, '#ff6b6b');
    if (S.slices <= 0) { S.mode = 'dying'; S.endT = 0; }
  }

  /* ------------------------------------------------------------ simulation */
  function updateCars(dt) {
    for (const c of cars) {
      const old = c.seg; c.z = wrap(c.z + dt * c.speed, trackLen);
      // simple avoidance of cars ahead + player
      const here = segAt(c.z); let dir = 0;
      for (let k = 1; k < 18 && dir === 0; k++) {
        const s = segs[(here.i + k) % segs.length];
        for (const o of s.cars) { if (o === c || o.speed >= c.speed) continue; if (Math.abs(o.offset - c.offset) < (o.w + c.w) * 0.95) { dir = (c.offset > 0.5 ? -1 : c.offset < -0.5 ? 1 : o.offset > c.offset ? -1 : 1) / k * 1.4; break; } }
        if (dir === 0 && s === segAt(P.pos + PZ) && P.speed < c.speed && Math.abs(P.x - c.offset) < (PW + c.w)) dir = (c.offset > P.x ? 1 : -1) / k;
      }
      c.offset = clamp(c.offset + dir * dt * 0.9 * (c.speed / MAXS) * 3, -0.9, 0.9);
      if (here !== old) { old.cars.splice(old.cars.indexOf(c), 1); here.cars.push(c); c.seg = here; }
    }
  }
  function botDrive() {
    const here = segAt(P.pos + PZ), k = { gas: true, left: false, right: false, nitro: false };
    const L = [-0.66, 0, 0.66], thr = [99, 99, 99], cone = [99, 99, 99]; let pk = null, pkn = 99;
    for (let n = 1; n < 55; n++) {
      const s = segs[(here.i + n) % segs.length];
      for (const c of s.cars) { if (c.speed > P.speed * 0.95) continue; L.forEach((l, i) => { if (thr[i] === 99 && Math.abs(c.offset - l) < 0.5) thr[i] = n; }); }
      for (const sp of s.spr) { if (sp.hazard && !sp.done) L.forEach((l, i) => { if (cone[i] === 99 && Math.abs(sp.off - l) < 0.4) cone[i] = n; }); if (sp.pick && !sp.done && n < 16 && pkn > n && sp.kind !== 'coin') { pk = sp.off; pkn = n; } }
    }
    let cur = 0; L.forEach((l, i) => { if (Math.abs(l - P.x) < Math.abs(L[cur] - P.x)) cur = i; });
    const score = (i) => Math.min(thr[i], cone[i]) - Math.abs(i - cur) * 6;
    let best = cur; for (let i = 0; i < 3; i++) if (score(i) > score(best)) best = i;
    if (Math.min(thr[cur], cone[cur]) >= 50) best = cur;
    let target = L[best]; if (pk !== null && Math.min(thr[best], cone[best]) > 40) { let bi = 0; L.forEach((l, i) => { if (Math.abs(l - pk) < Math.abs(L[bi] - pk)) bi = i; }); if (Math.min(thr[bi], cone[bi]) > 30) target = L[bi]; }
    const want = clamp((target - P.x) * 2.6 + here.curve * 0.1 * (P.speed / MAXS), -1, 1);
    k.steer = want; if (Math.min(thr[best], cone[best]) < 9 && Math.abs(L[best] - P.x) > 0.25) k.gas = false; if (S.nitro > 70 && Math.abs(want) < 0.25) k.nitro = true;
    return k;
  }
  function updateRace(dt, drive) {
    const seg = segAt(P.pos + PZ), pct = (wrap(P.pos + PZ, trackLen) % SEG) / SEG, spd = P.speed / MAXS;
    const prevPos = P.pos;
    let steer = drive.steer || 0, gas = drive.gas, brake = drive.brake, nit = drive.nitro && S.nitro > 0 && gas;
    if (!(S.mode === 'race' || S.mode === 'finish') || P.spin > 0) { gas = false; steer *= 0.2; nit = false; }
    if (S.mode === 'finish') { gas = false; brake = true; }
    // nitro
    if (nit) { S.nitro = Math.max(0, S.nitro - 40 * dt); P.boost = Math.min(1, P.boost + dt * 4); } else P.boost = Math.max(0, P.boost - dt * 2.5);
    const maxs = MAXS * (1 + P.boost * 0.35);
    P.pos = wrap(P.pos + dt * P.speed, trackLen); if (P.pos < prevPos - trackLen / 2) P.pos = trackLen - 1;
    const dx = dt * 2.1 * clamp(P.speed / MAXS, 0.15, 1.2);
    P.steer += (steer - P.steer) * Math.min(1, dt * 12);
    P.x += P.steer * dx * (P.spin > 0 ? 0 : 1);
    P.x -= dx * (P.speed / MAXS) * seg.curve * CENT;
    if (gas) P.speed += (ACC * (1 + P.boost * 1.2)) * dt; else if (brake) P.speed += BRK * dt; else P.speed += DEC * dt;
    if (P.x < -1 || P.x > 1) { P.offroad = Math.min(1, P.offroad + dt * 4); if (P.speed > OFFLIM) P.speed += OFFDEC * dt; shakeRough(); } else P.offroad = Math.max(0, P.offroad - dt * 4);
    // roadside + pickups
    for (const sp of seg.spr) {
      if (sp.done) continue; const near = Math.abs(sp.z - wrap(P.pos + PZ, trackLen)) < SEG * 1.2 || Math.abs(sp.z - wrap(P.pos + PZ, trackLen)) > trackLen - SEG;
      if (!near) continue;
      if (sp.pick) { if (Math.abs(P.x - sp.off) < PW / 2 + sp.hw + 0.04) { sp.done = true; pickup(sp); } }
      else if (sp.hw > 0 && Math.abs(P.x - sp.off) < PW / 2 + sp.hw * 0.8 && P.speed > MAXS * 0.1) { if (sp.hazard) { sp.done = true; crash('cone', 0.55); } else crash('tree', 0.18); }
    }
    for (const c of seg.cars) { if (P.speed > c.speed * 0.9 && Math.abs(P.x - c.offset) < (PW + c.w) * 0.5 + 0.02) { P.pos = wrap(c.z - PZ - 20, trackLen); crash('car', 0.25); P.speed = Math.min(P.speed, c.speed * 0.6); } }
    // near misses
    for (const c of cars) {
      let rel = wrap(c.z - (P.pos + PZ), trackLen); if (rel > trackLen / 2) rel -= trackLen;
      if (c.prevRel !== undefined && c.prevRel > 0 && rel <= 0 && c.prevRel < SEG * 6) { const d = Math.abs(P.x - c.offset); S.passes++; if (d < (PW + c.w) * 0.5 + 0.38 && P.spin <= 0 && P.speed > c.speed) { S.combo++; S.comboT = 3; S.closeCalls++; const pts = 100 * Math.min(S.combo, 8); S.score += pts; S.nitro = Math.min(100, S.nitro + 12); ptext('CLOSE CALL +' + pts, W / 2 + (c.offset - P.x) * 200, 300, '#ffe066', 26); audio.sfx('chime', 4 + Math.min(S.combo, 8)); } }
      c.prevRel = rel;
    }
    P.x = clamp(P.x, -2.2, 2.2); P.speed = clamp(P.speed, 0, maxs);
    if (P.spin > 0) { P.spin -= dt; } if (P.inv > 0) P.inv -= dt;
    S.topSpeed = Math.max(S.topSpeed, P.speed);
    P.lean += ((P.steer * 0.18) - P.lean) * Math.min(1, dt * 10); P.bounce += dt * (4 + spd * 26);
    // score + combo
    S.score += Math.round(P.speed / MAXS * 140 * dt); if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }
    // timer
    if (S.mode === 'race') {
      S.time -= dt; if (S.time <= 5.5 && Math.floor(S.time) !== S.lastTick) { S.lastTick = Math.floor(S.time); if (S.time > 0) audio.sfx('tick', 1.6); }
      if (S.time <= 0) { S.time = 0; S.mode = 'dying'; S.endT = 0; say('TIME UP! The pizza is cold!', 2, '#ff6b6b'); }
      const z = wrap(P.pos + PZ, trackLen);
      if (!S.cpHit && z >= S.cpZ && z < S.cpZ + SEG * 40) { S.cpHit = true; const add = Math.round(STAGES[S.stage].allow * 0.5); S.time += add; say('CHECKPOINT!  +' + add + 's', 2, '#7bffb0'); audio.sfx('powerup'); fx.flash('#7bffb0', 0.25); ptext('+' + add + 's', W / 2, 240, '#7bffb0', 44); }
      if (z >= S.finishZ && z < S.finishZ + SEG * 40) { S.mode = 'finish'; S.finT = 0; say('DELIVERED!', 2.5, '#ffe066'); }
    }
    if (S.mode === 'finish') { S.finT += dt; if (S.finT > 2.2 || P.speed < 200) stageClear(); }
    // engine sound
    if (eng) { eng.o.frequency.value = 58 + spd * 150 + P.boost * 40; eng.g.gain.value = (S.mode === 'race' || S.mode === 'finish') ? 0.045 + spd * 0.03 : 0.0; }
    // bg scroll
    bgOff[0] += 0.00045 * seg.curve * (P.speed * dt / SEG * 1); bgOff[1] += 0.0009 * seg.curve * (P.speed * dt / SEG * 1);
    P.y = ease.io(seg.p1.y, seg.p2.y, pct);
    // dust
    if (P.offroad > 0.3 && Math.random() < 0.5) puff(W / 2 + rand(-60, 60), H - 80, { count: 1, color: ['#c9a36b', '#8a6a3a'], speed: 80, up: 120, size: 6 });
    if (P.boost > 0.3 && Math.random() < 0.7) puff(W / 2 + rand(-20, 20), H - 60, { count: 1, color: ['#ffb703', '#ff6b1a', '#fff'], speed: 120, up: -60, g: 200, size: 5 });
  }
  function shakeRough() { shake = Math.max(shake, 2.5); }
  function pickup(sp) {
    if (sp.kind === 'coin') { S.score += 50; S.nitro = Math.min(100, S.nitro + 3); S.coins++; audio.sfx('coin', 1 + Math.min(S.coins % 8, 7) * 0.06); puff(W / 2, H - 150, { count: 4, color: ['#ffd23f', '#fff'], speed: 160, up: 100 }); }
    else if (sp.kind === 'box') { if (S.slices < 3) { S.slices++; say('PIZZA SLICE RESTORED!', 1.6, '#7bffb0'); } else { S.score += 500; say('SPARE PIZZA! +500', 1.4, '#ffe066'); } audio.sfx('powerup'); }
    else if (sp.kind === 'clock') { S.time += 6; say('+6 SECONDS', 1.4, '#9bd1ff'); audio.sfx('chime', 8); ptext('+6s', W / 2, 250, '#9bd1ff', 36); }
  }

  /* ------------------------------------------------------------ input + scene */
  function readDrive() {
    const p = input.pointer; const d = { steer: input.axisX(), gas: input.down('ArrowUp', 'KeyW'), brake: input.down('ArrowDown', 'KeyS'), nitro: input.down('Space', 'ShiftLeft', 'ShiftRight') };
    if (p.down && (p.touch || !d.steer)) { if (!(S.btn.pause && PG.ui.hit(p.x, p.y, S.btn.pause))) { d.gas = true; if (p.y < 110) d.nitro = true; else d.steer = clamp((p.x - W / 2) / 230, -1, 1); } }
    return d;
  }
  const scene = {
    enter() { S.mode = 'title'; attract = true; startStageAttract(); },
    update(dt) {
      S.t += dt; if (S.msgT > 0) S.msgT -= dt; shake = Math.max(0, shake - dt * 30);
      for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; } parts = parts.filter((p) => p.t < p.max);
      for (const t of texts) { t.t += dt; t.y -= 40 * dt; } texts = texts.filter((t) => t.t < t.max);
      if (S.mode === 'title') {
        updateCars(dt); updateRace(dt, botDrive()); if (P.pos > trackLen - SEG * 400 || S.mode !== 'title') startStageAttract(); S.mode = 'title';
        if (input.confirm() || (S.btn.start && PG.ui.clicked(game, S.btn.start))) newRun();
      } else if (S.mode === 'count') {
        S.count -= dt; P.speed = 0; updateCars(dt * 0.0); const n = Math.ceil(S.count);
        if (n !== S.lastN) { S.lastN = n; if (n >= 1 && n <= 3) audio.sfx('tick', 0.8 + (3 - n) * 0.2); if (n <= 0) { audio.sfx('chime', 12); } }
        if (S.count <= 0.6 && S.mode === 'count') { S.mode = 'race'; say('GO GO GO!', 1.2, '#7bffb0'); }
        if (eng) eng.g.gain.value = 0;
      } else if (S.mode === 'race' || S.mode === 'finish' || S.mode === 'dying') {
        updateCars(dt);
        const drive = auto ? botDrive() : readDrive();
        if (S.mode === 'dying') { S.endT += dt; drive.gas = false; drive.brake = true; if (S.endT > 1.8) { endRun(false); return; } }
        updateRace(dt, drive);
        if (input.pressed('KeyM2')) { }
      } else if (S.mode === 'clear') {
        S.clearT += dt; P.speed = 0; if (eng) eng.g.gain.value = 0;
        if (S.clearT > 1.2 && (auto || input.confirm() || (S.btn.next && PG.ui.clicked(game, S.btn.next)))) { if (S.stage >= STAGES.length - 1) endRun(true); else startStage(S.stage + 1); }
      } else if (S.mode === 'over') { S.endT += dt; if (S.endT > 0.8 && (auto || input.confirm() || (S.btn.again && PG.ui.clicked(game, S.btn.again)))) newRun(); }
    },
    draw: drawWorld, drawUI: drawUI,
  };
  function startStageAttract() { const si = Math.floor(rand(0, STAGES.length)); buildStage(si); S.stage = si; P = { x: 0, pos: 0, speed: MAXS * 0.5, spin: 0, inv: 0, steer: 0, bounce: 0, y: 0, offroad: 0, boost: 0, lean: 0, stun: 0 }; S.time = 999; S.nitro = 60; S.cpHit = true; S.mode = 'title'; }
  function mkEngine() {
    if (eng || !audio.ctx) return; try { const c = audio.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 520; g.gain.value = 0; o.connect(f); f.connect(g); g.connect(audio.sfxGain || audio.master); o.start(); eng = { o: o, g: g }; } catch (e) { eng = null; }
  }
  const origUnlock = audio.unlock; audio.unlock = function () { origUnlock.apply(audio, arguments); mkEngine(); };

  /* ------------------------------------------------------------ drawing */
  function project(p, camX, camY, camZ) { p.c.x = -camX; p.c.y = p.y - camY; p.c.z = p.z - camZ; p.s.k = CAMD / p.c.z; p.s.x = Math.round(W / 2 + p.s.k * p.c.x * W / 2); p.s.y = Math.round(HOR - p.s.k * p.c.y * H / 2); p.s.w = Math.round(p.s.k * RW * W / 2); }
  function poly(c, x1, y1, x2, y2, x3, y3, x4, y4, col) { c.fillStyle = col; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.lineTo(x4, y4); c.closePath(); c.fill(); }

  function drawBGLayers(c, st) {
    const sk = c.createLinearGradient(0, 0, 0, HOR + 30); sk.addColorStop(0, st.sky[0]); sk.addColorStop(1, st.sky[1]); c.fillStyle = sk; c.fillRect(0, 0, W, HOR + 40);
    if (st.theme === 'night') { c.fillStyle = '#fff'; const r = PG.seeded(5); for (let k = 0; k < 60; k++) { c.globalAlpha = 0.4 + r() * 0.6; c.fillRect(((r() * 1920 + bgOff[0] * 1920 * 0.2) % 960 + 960) % 960, r() * HOR * 0.8, 2, 2); } c.globalAlpha = 1; c.fillStyle = '#f5f0ff'; c.beginPath(); c.arc(730, 70, 30, 0, TAU); c.fill(); }
    else if (st.theme === 'lava') { const g = c.createRadialGradient(480, HOR + 20, 20, 480, HOR + 20, 500); g.addColorStop(0, 'rgba(255,190,60,0.6)'); g.addColorStop(1, 'rgba(255,100,20,0)'); c.fillStyle = g; c.fillRect(0, 0, W, HOR + 40); }
    else { c.fillStyle = 'rgba(255,255,230,0.9)'; c.beginPath(); c.arc(((200 + bgOff[0] * 1500) % 1300 + 1300) % 1300 - 150, 70, 34, 0, TAU); c.fill(); }
    const ox0 = bgOff[0] * 1920, ox1 = bgOff[1] * 1920, P0 = 1920;
    // far layer
    c.fillStyle = st.theme === 'night' ? '#1a0e45' : st.theme === 'lava' ? '#2a0c0c' : st.theme === 'snow' ? '#c4dcee' : st.theme === 'desert' ? '#b5603a' : '#9ec0d8';
    c.beginPath(); c.moveTo(0, HOR + 2);
    for (let x = 0; x <= W; x += 8) { const u = (x + ox0) / P0 * TAU; let h; if (st.far === 'city' || st.far === 'neon') h = 20 + 38 * (Math.floor(((x + ox0) % P0 + P0) % P0 / 56) * 97 % 7) / 7 + 12; else if (st.far === 'mesa') h = 40 + 30 * Math.max(0, Math.sin(u * 3)) + 22 * Math.sin(u * 5 + 1); else if (st.far === 'peaks') h = 50 + 50 * Math.abs(Math.sin(u * 3.5)) + 14 * Math.sin(u * 9); else h = 30 + 28 * Math.abs(Math.sin(u * 2.5)) ** 0.6 * (Math.sin(u * 2.5) > 0 ? 1.5 : 0.7) + 10 * Math.sin(u * 7); if (st.far === 'city' || st.far === 'neon') { const bx = Math.floor((((x + ox0) % P0 + P0) % P0) / 56) * 56 - (((x + ox0) % P0 + P0) % P0); c.lineTo(x, HOR + 2 - h); } else c.lineTo(x, HOR + 2 - h); }
    c.lineTo(W, HOR + 2); c.closePath(); c.fill();
    if (st.far === 'neon') { c.fillStyle = 'rgba(255,62,165,0.55)'; for (let x = 0; x < W; x += 56) { const k = Math.floor(((x + ox0) % P0 + P0) % P0 / 56); if (k % 3 === 0) c.fillRect(x + 6, HOR - 44 + (k * 13) % 20, 6, 3); if (k % 2 === 0) { c.fillStyle = 'rgba(0,229,255,0.55)'; c.fillRect(x + 28, HOR - 30 + (k * 7) % 14, 8, 3); c.fillStyle = 'rgba(255,62,165,0.55)'; } } }
    if (st.far === 'volcano') { c.fillStyle = 'rgba(255,140,30,0.8)'; for (let x = 0; x <= W; x += 8) { const u = (x + ox0) / P0 * TAU, s = Math.sin(u * 2.5); if (s > 0.96) c.fillRect(x, HOR - 70 - s * 8, 8, 10); } }
    if (st.far === 'peaks') { c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.moveTo(0, HOR); for (let x = 0; x <= W; x += 8) { const u = (x + ox0) / P0 * TAU, h = 50 + 50 * Math.abs(Math.sin(u * 3.5)) + 14 * Math.sin(u * 9); c.lineTo(x, HOR + 2 - h); } for (let x = W; x >= 0; x -= 8) { const u = (x + ox0) / P0 * TAU, h = 50 + 50 * Math.abs(Math.sin(u * 3.5)) + 14 * Math.sin(u * 9); c.lineTo(x, HOR + 2 - h * 0.78); } c.closePath(); c.fill(); }
    // near hills
    c.fillStyle = st.near; c.beginPath(); c.moveTo(0, HOR + 4);
    for (let x = 0; x <= W; x += 8) { const u = (x + ox1) / P0 * TAU; c.lineTo(x, HOR + 4 - (16 + 14 * Math.sin(u * 4 + 1) + 8 * Math.sin(u * 9))); } c.lineTo(W, HOR + 4); c.closePath(); c.fill();
  }

  function spriteDraw(c, k, u, x, y, sp, t) {
    // u = px per world unit. (x,y) = bottom center.
    const R = (cx, cy, w, h, col) => { c.fillStyle = col; c.fillRect(x + cx * u, y + cy * u, w * u, h * u); };
    const E = (cx, cy, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x + cx * u, y + cy * u, rx * u, ry * u, 0, 0, TAU); c.fill(); };
    switch (k) {
      case 'tree': R(-60, -700, 120, 700, '#6b4423'); E(0, -1000, 420, 420, '#2f8f46'); E(-160, -850, 300, 260, '#3aa357'); E(170, -880, 280, 240, '#27803c'); break;
      case 'lamp': R(-30, -1400, 60, 1400, '#4a4f5c'); R(-30, -1440, 300, 50, '#4a4f5c'); E(250, -1380, 80, 40, '#fff2a8'); break;
      case 'building': { const h = 1500 + (sp.z % 7) * 260, col = ['#e76f51', '#457b9d', '#e9c46a', '#8d99ae', '#6d597a'][Math.floor(sp.z / SEG) % 5]; R(-500, -h, 1000, h, col); R(-520, -h - 70, 1040, 80, '#333a4a'); c.fillStyle = 'rgba(255,245,170,0.85)'; for (let wy = 140; wy < h - 120; wy += 260) for (let wx = -400; wx < 400; wx += 260) R(wx, -h + wy, 130, 150, 'rgba(255,245,170,0.85)'); break; }
      case 'cactus': R(-70, -1100, 140, 1100, '#2f8f46'); R(-330, -800, 260, 100, '#2f8f46'); R(-330, -1000, 100, 300, '#2f8f46'); R(70, -650, 260, 100, '#2f8f46'); R(230, -850, 100, 300, '#2f8f46'); break;
      case 'rock': E(0, -250, 420, 300, '#9a7b5f'); E(-150, -400, 220, 180, '#b0906f'); break;
      case 'dtree': R(-50, -900, 100, 900, '#5a4630'); R(-300, -700, 260, 60, '#5a4630'); R(60, -950, 280, 60, '#5a4630'); R(-260, -900, 60, 240, '#5a4630'); break;
      case 'pine': R(-50, -300, 100, 300, '#5a3b23'); for (let q = 0; q < 3; q++) { c.fillStyle = '#1f6b4a'; c.beginPath(); c.moveTo(x - (520 - q * 110) * u, y - (300 + q * 380) * u); c.lineTo(x + (520 - q * 110) * u, y - (300 + q * 380) * u); c.lineTo(x, y - (800 + q * 380) * u); c.fill(); c.fillStyle = '#f4fbff'; c.beginPath(); c.moveTo(x - (260 - q * 55) * u, y - (550 + q * 380) * u); c.lineTo(x + (260 - q * 55) * u, y - (550 + q * 380) * u); c.lineTo(x, y - (800 + q * 380) * u); c.fill(); } break;
      case 'snowman': E(0, -230, 300, 230, '#fff'); E(0, -640, 220, 190, '#fff'); E(0, -990, 160, 150, '#fff'); R(-30, -1000, 60, 30, '#ff7a1a'); E(-55, -1030, 18, 18, '#111'); E(55, -1030, 18, 18, '#111'); R(-190, -1170, 380, 40, '#222'); R(-110, -1370, 220, 220, '#222'); break;
      case 'nbuilding': { const h = 1800 + (sp.z % 5) * 300; R(-480, -h, 960, h, '#1e1546'); c.fillStyle = '#ff3ea5'; R(-480, -h, 960, 40, '#ff3ea5'); for (let wy = 160; wy < h - 120; wy += 280) for (let wx = -380; wx < 380; wx += 250) R(wx, -h + wy, 120, 140, (Math.floor(wy / 280) + Math.floor(wx / 250)) % 3 ? 'rgba(0,229,255,0.7)' : 'rgba(255,224,102,0.8)'); break; }
      case 'nlamp': R(-25, -1500, 50, 1500, '#443a7a'); E(0, -1520, 130, 130, 'rgba(0,229,255,0.35)'); E(0, -1520, 70, 70, '#00e5ff'); break;
      case 'palm': R(-50, -1000, 100, 1000, '#4a3a80'); c.strokeStyle = '#ff3ea5'; c.lineWidth = Math.max(2, 50 * u); for (let q = 0; q < 6; q++) { const a = q * 1.05; c.beginPath(); c.moveTo(x, y - 1000 * u); c.quadraticCurveTo(x + Math.cos(a) * 300 * u, y - 1300 * u, x + Math.cos(a) * 520 * u, y - (900 - Math.sin(a) * 100) * u); c.stroke(); } break;
      case 'lrock': E(0, -300, 380, 320, '#3a2a2a'); E(-120, -480, 200, 160, '#4a3434'); c.fillStyle = 'rgba(255,120,20,0.8)'; c.fillRect(x - 40 * u, y - 400 * u, 80 * u, 12 * u); c.fillRect(x + 90 * u, y - 260 * u, 90 * u, 10 * u); break;
      case 'geyser': { const hh = 900 + Math.sin(t * 6 + sp.z) * 300; R(-120, -160, 240, 160, '#3a2a2a'); c.fillStyle = '#ff6a1a'; c.beginPath(); c.moveTo(x - 100 * u, y - 140 * u); c.quadraticCurveTo(x, y - (hh + 300) * u, x + 100 * u, y - 140 * u); c.fill(); c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(x - 50 * u, y - 140 * u); c.quadraticCurveTo(x, y - hh * u, x + 50 * u, y - 140 * u); c.fill(); break; }
      case 'cone': c.fillStyle = '#ff7a1a'; c.beginPath(); c.moveTo(x - 160 * u, y); c.lineTo(x + 160 * u, y); c.lineTo(x + 50 * u, y - 520 * u); c.lineTo(x - 50 * u, y - 520 * u); c.fill(); R(-110, -300, 220, 70, '#fff'); R(-200, -40, 400, 40, '#d96510'); break;
      case 'coin': { const sq = Math.abs(Math.sin(t * 5 + sp.z * 0.01)); c.fillStyle = '#c0392b'; c.beginPath(); c.ellipse(x, y - 230 * u, 230 * u * (0.4 + sq * 0.6), 230 * u, 0, 0, TAU); c.fill(); c.fillStyle = '#e8502f'; c.beginPath(); c.ellipse(x, y - 230 * u, 190 * u * (0.4 + sq * 0.6), 190 * u, 0, 0, TAU); c.fill(); c.fillStyle = '#ffd1a0'; c.beginPath(); c.arc(x - 50 * u * sq, y - 280 * u, 28 * u, 0, TAU); c.arc(x + 70 * u * sq, y - 200 * u, 24 * u, 0, TAU); c.fill(); break; }
      case 'box': { const bob = Math.sin(t * 4) * 40; R(-240, -480 + bob, 480, 340, '#f4e4c1'); R(-240, -480 + bob, 480, 80, '#e63946'); c.fillStyle = '#e63946'; c.beginPath(); c.moveTo(x - 90 * u, y + (-300 + bob) * u); c.lineTo(x + 90 * u, y + (-300 + bob) * u); c.lineTo(x, y + (-160 + bob) * u); c.fill(); E(0, -600 + bob, 120, 40, 'rgba(255,224,102,0.7)'); break; }
      case 'clock': { const bob = Math.sin(t * 4) * 40; E(0, -330 + bob, 250, 250, '#4fa3ff'); E(0, -330 + bob, 205, 205, '#fff'); c.strokeStyle = '#123'; c.lineWidth = Math.max(1.5, 26 * u); c.beginPath(); c.moveTo(x, y + (-330 + bob) * u); c.lineTo(x, y + (-460 + bob) * u); c.moveTo(x, y + (-330 + bob) * u); c.lineTo(x + 90 * u, y + (-300 + bob) * u); c.stroke(); break; }
      case 'sign': { const bw = sp.big ? 1500 : 1100, bh = sp.big ? 820 : 620; R(-30, -bh - 300, 60, bh + 300, '#555'); R(bw * -0.5 + (sp.off > 0 ? 0 : 0), -bh - 700, bw, bh, '#2d3e55'); R(bw * -0.5 + 40, -bh - 660, bw - 80, bh - 80, '#ffe066'); if (u * bw > 70) { c.save(); c.translate(x, y - (bh + 700 - bh / 2) * u); const lines = sp.text.split(' '), n = lines.length > 2 ? 2 : 1; const half = Math.ceil(lines.length / 2); const L = n === 2 ? [lines.slice(0, half).join(' '), lines.slice(half).join(' ')] : [sp.text]; L.forEach((l, i) => PG.ui.text(c, l, 0, (i - (L.length - 1) / 2) * bh * u * 0.34, { size: Math.min(bh * u * 0.3, (bw * u * 0.86) / Math.max(4, l.length * 0.62)), color: '#222' })); c.restore(); } break; }
      case 'arch': { const aw = 2200, ah = 1500; R(-aw / 2 - 80, -ah, 120, ah, sp.fin ? '#e63946' : '#2a9d8f'); R(aw / 2 - 40, -ah, 120, ah, sp.fin ? '#e63946' : '#2a9d8f'); R(-aw / 2 - 80, -ah - 380, aw + 200, 380, sp.fin ? '#e63946' : '#2a9d8f'); c.fillStyle = '#fff'; for (let q = 0; q < 12; q++) c.fillRect(x + (-aw / 2 - 80 + q * ((aw + 200) / 12)) * u, y + (-ah - 380 + (q % 2) * 190) * u, ((aw + 200) / 12) * u, 190 * u); if (u * aw > 60) PG.ui.text(c, sp.text, x, y - (ah + 190) * u, { size: Math.max(8, 150 * u), color: '#ffe066', stroke: '#222' }); break; }
    }
  }
  function drawCarBack(c, u, x, y, col, type, t, boost) {
    const w = type === 'truck' ? 760 : 600, h = type === 'truck' ? 760 : 400;
    const R = (cx, cy, ww, hh, cc) => { c.fillStyle = cc; c.fillRect(x + cx * u, y + cy * u, ww * u, hh * u); };
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(x, y, w * 0.55 * u, 50 * u, 0, 0, TAU); c.fill();
    R(-w / 2 + 20, -80, 90, 80, '#111'); R(w / 2 - 110, -80, 90, 80, '#111');
    if (type === 'truck') { R(-w / 2, -h, w, h - 90, '#e8e8ec'); R(-w / 2, -h, w, 60, '#b8b8c2'); R(-w / 2 + 40, -h + 120, w - 80, h - 330, col); R(-w / 2 + 60, -190, 120, 70, '#ff3b3b'); R(w / 2 - 180, -190, 120, 70, '#ff3b3b'); R(-w / 2 + 20, -110, w - 40, 40, '#555'); }
    else { c.fillStyle = col; PG.ui.roundRect(c, x - w / 2 * u, y - 250 * u, w * u, 210 * u, 40 * u); c.fill(); c.fillStyle = PG.shade(col, -0.2); PG.ui.roundRect(c, x - (w / 2 - 70) * u, y - h * u, (w - 140) * u, 190 * u, 50 * u); c.fill(); R(-w / 2 + 110, -h + 40, w - 220, 120, '#1c2433'); R(-w / 2 + 30, -190, 110, 60, '#ff2b2b'); R(w / 2 - 140, -190, 110, 60, '#ff2b2b'); R(-w / 2 + 160, -110, w - 320, 50, '#333'); R(-60, -170, 120, 36, '#f5f5f5'); }
  }
  function drawPlayer(c, ss) {
    const bob = Math.sin(P.bounce) * (1 + P.speed / MAXS * 2) * (P.offroad > 0.2 ? 3 : 1), spin = P.spin > 0 ? (1 - P.spin / 0.9) * TAU : 0;
    if (P.inv > 0 && Math.floor(S.t * 18) % 2 === 0 && P.spin <= 0) return;
    c.save(); c.translate(W / 2, H - 78 + bob); c.rotate(P.lean + spin); const s = 1.35; c.scale(s, s);
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(0, 52, 70, 12, 0, 0, TAU); c.fill();
    // wheel
    c.fillStyle = '#16161c'; PG.ui.roundRect(c, -18, 8, 36, 52, 12); c.fill(); c.fillStyle = '#2d2d38'; for (let k = 0; k < 4; k++) c.fillRect(-14, 14 + ((k * 12 + P.bounce * 8) % 44), 28, 4);
    // scooter body
    c.fillStyle = '#e63946'; PG.ui.roundRect(c, -40, -14, 80, 42, 14); c.fill(); c.fillStyle = '#ff8591'; PG.ui.roundRect(c, -34, -12, 68, 10, 6); c.fill();
    c.fillStyle = '#ff3b3b'; c.fillRect(-34, 22, 16, 8); c.fillRect(18, 22, 16, 8); c.fillStyle = 'rgba(255,60,60,0.35)'; c.beginPath(); c.arc(-26, 26, 15, 0, TAU); c.arc(26, 26, 15, 0, TAU); c.fill();
    if (P.boost > 0.05) { c.fillStyle = 'rgba(255,160,30,' + P.boost + ')'; c.beginPath(); c.moveTo(-14, 56); c.lineTo(0, 56 + 50 * P.boost + Math.random() * 14); c.lineTo(14, 56); c.fill(); c.fillStyle = 'rgba(255,240,150,' + P.boost + ')'; c.beginPath(); c.moveTo(-6, 56); c.lineTo(0, 56 + 24 * P.boost); c.lineTo(6, 56); c.fill(); }
    // pizza box on back
    c.fillStyle = '#d4322f'; PG.ui.roundRect(c, -34, -64, 68, 54, 6); c.fill(); c.fillStyle = '#fff'; c.fillRect(-26, -56, 52, 8); PG.ui.text(c, 'PIZZA', 0, -37, { size: 15, color: '#fff' }); c.strokeStyle = '#8c1a18'; c.lineWidth = 3; c.strokeRect(-34, -64, 68, 54);
    // raccoon
    c.fillStyle = '#7b8089'; PG.ui.roundRect(c, -22, -96, 44, 46, 16); c.fill();
    const tw = Math.sin(S.t * 8 + P.speed * 0.0006) * 8; c.fillStyle = '#9ba1ab'; c.beginPath(); c.ellipse(36 + tw * 0.3, -50, 22, 11, 0.5 + tw * 0.02, 0, TAU); c.fill(); c.fillStyle = '#333'; for (let k = 0; k < 3; k++) c.fillRect(24 + k * 9 + tw * 0.3, -58 + k * 2, 4, 16);
    c.fillStyle = '#7b8089'; c.beginPath(); c.arc(0, -108, 24, 0, TAU); c.fill(); c.beginPath(); c.arc(-18, -128, 9, 0, TAU); c.arc(18, -128, 9, 0, TAU); c.fill();
    c.fillStyle = '#e63946'; c.beginPath(); c.arc(0, -114, 25, Math.PI, TAU); c.fill(); c.fillRect(-25, -116, 50, 6); c.fillStyle = '#fff'; c.fillRect(-4, -139, 8, 22);
    c.fillStyle = '#222'; c.fillRect(-23, -104, 46, 12); // mask visible from behind? ear side
    c.fillStyle = '#4a4f59'; c.beginPath(); c.arc(-18, -128, 5, 0, TAU); c.arc(18, -128, 5, 0, TAU); c.fill();
    c.restore();
  }
  function drawWorld(c) {
    const st = STAGES[S.stage] || STAGES[0];
    c.save(); if (shake > 0) c.translate(rand(-shake, shake) * 0.4, rand(-shake, shake) * 0.4);
    drawBGLayers(c, st);
    if (!P) { c.restore(); return; }
    const base = segAt(P.pos), basePct = (wrap(P.pos, trackLen) % SEG) / SEG, pSeg = segAt(P.pos + PZ), pPct = (wrap(P.pos + PZ, trackLen) % SEG) / SEG, pY = ease.io(pSeg.p1.y, pSeg.p2.y, pPct);
    let maxy = H, x = 0, dx = -(base.curve * basePct);
    const camX = P.x * RW, camY = pY + CAMH, drawn = [];
    for (let n = 0; n < DRAW; n++) {
      const s = segs[(base.i + n) % segs.length], looped = s.i < base.i, tz = looped ? trackLen : 0;
      s.p1.z = s.i * SEG; s.p2.z = (s.i + 1) * SEG;
      const camZ = P.pos - (looped ? trackLen : 0);
      project(s.p1, camX - x, camY, camZ); project(s.p2, camX - x - dx, camY, camZ);
      x += dx; dx += s.curve; s.clip = maxy; s.n = n; s.looped = looped;
      if (s.p1.c.z <= CAMD || s.p2.s.y >= s.p1.s.y || s.p2.s.y >= maxy) continue;
      const a = s.p1.s, b = s.p2.s, pal = (k) => s.dark ? k[1] : k[0];
      c.fillStyle = pal(st.grass); c.fillRect(0, b.y, W, a.y - b.y);
      const r1 = a.w / Math.max(6, 2 * LANES), r2 = b.w / Math.max(6, 2 * LANES), l1 = a.w / Math.max(32, 8 * LANES), l2 = b.w / Math.max(32, 8 * LANES), rc = pal(st.rum);
      poly(c, a.x - a.w - r1, a.y, a.x - a.w, a.y, b.x - b.w, b.y, b.x - b.w - r2, b.y, rc); poly(c, a.x + a.w + r1, a.y, a.x + a.w, a.y, b.x + b.w, b.y, b.x + b.w + r2, b.y, rc);
      poly(c, a.x - a.w, a.y, a.x + a.w, a.y, b.x + b.w, b.y, b.x - b.w, b.y, pal(st.road));
      if (!s.dark) { const lw1 = a.w * 2 / LANES, lw2 = b.w * 2 / LANES; let lx1 = a.x - a.w + lw1, lx2 = b.x - b.w + lw2; for (let ln = 1; ln < LANES; ln++, lx1 += lw1, lx2 += lw2) poly(c, lx1 - l1 / 2, a.y, lx1 + l1 / 2, a.y, lx2 + l2 / 2, b.y, lx2 - l2 / 2, b.y, st.lane); }
      if (S.stage === 3 && !s.dark) { c.fillStyle = 'rgba(0,229,255,0.08)'; c.fillRect(0, b.y, W, 1); }
      maxy = a.y;
    }
    // haze
    const hz = c.createLinearGradient(0, HOR - 6, 0, HOR + 70); hz.addColorStop(0, st.sky[1] + 'ff'); hz.addColorStop(1, st.sky[1] + '00'); c.globalAlpha = 0.55; c.fillStyle = hz; c.fillRect(0, HOR - 6, W, 76); c.globalAlpha = 1;
    // sprites far->near
    for (let n = DRAW - 1; n > 0; n--) {
      const s = segs[(base.i + n) % segs.length]; if (!s.p1.s.k || s.p1.c.z <= CAMD) continue;
      const k = s.p1.s.k, u = k * W / 2, sx = s.p1.s.x, sy = s.p1.s.y, clipY = s.clip;
      for (const cr of s.cars) {
        const pc = (wrap(cr.z, trackLen) % SEG) / SEG, cu = u, cx = s.p1.s.x + (s.p2.s.x - s.p1.s.x) * pc + cu * cr.offset * RW, cy = s.p1.s.y + (s.p2.s.y - s.p1.s.y) * pc;
        if (cy > clipY && false) continue; if (clipY < cy) { c.save(); c.beginPath(); c.rect(0, 0, W, clipY); c.clip(); drawCarBack(c, cu * 1, cx, cy, cr.col, cr.type, S.t); c.restore(); } else drawCarBack(c, cu, cx, cy, cr.col, cr.type, S.t);
      }
      for (const sp of s.spr) {
        if (sp.done) continue; if (u * 400 < 1.2) continue; const px = sx + u * sp.off * RW;
        const clip = clipY < sy;
        if (clip) { c.save(); c.beginPath(); c.rect(0, 0, W, clipY); c.clip(); }
        spriteDraw(c, sp.kind, u, px, sy, sp, S.t);
        if (clip) c.restore();
      }
    }
    c.restore();
    if (S.mode !== 'title') drawPlayer(c);
    // speed lines
    if (P.boost > 0.1) { c.strokeStyle = 'rgba(255,255,255,' + P.boost * 0.35 + ')'; c.lineWidth = 2; for (let k = 0; k < 26; k++) { const a = rand(0, TAU), r0 = rand(220, 320), r1 = r0 + rand(40, 120); c.beginPath(); c.moveTo(W / 2 + Math.cos(a) * r0 * 1.5, HOR + 40 + Math.sin(a) * r0 * 0.8); c.lineTo(W / 2 + Math.cos(a) * r1 * 1.5, HOR + 40 + Math.sin(a) * r1 * 0.8); c.stroke(); } }
    for (const p of parts) { c.globalAlpha = Math.max(0, 1 - p.t / p.max); c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.fill(); } c.globalAlpha = 1;
    if (S.stage === 3) { const v = c.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 640); v.addColorStop(0, 'rgba(0,0,30,0)'); v.addColorStop(1, 'rgba(0,0,30,0.45)'); c.fillStyle = v; c.fillRect(0, 0, W, H); }
  }
  function drawHUD(c) {
    const lowT = S.time < 10;
    PG.ui.panel(c, W / 2 - 80, 8, 160, 62, { color: 'rgba(10,12,28,0.78)', radius: 14, shadow: false, stroke: lowT ? '#ff6b6b' : undefined });
    PG.ui.text(c, 'TIME', W / 2, 22, { size: 13, color: '#9fb4d0' }); PG.ui.text(c, String(Math.max(0, Math.ceil(S.time))), W / 2, 50, { size: 40, color: lowT ? (Math.floor(S.t * 4) % 2 ? '#ff6b6b' : '#fff') : '#ffe066', stroke: '#20160a' });
    PG.ui.panel(c, 12, 8, 210, 62, { color: 'rgba(10,12,28,0.78)', radius: 14, shadow: false });
    PG.ui.text(c, 'STAGE ' + (S.stage + 1) + '/5', 24, 24, { size: 14, align: 'left', color: '#9fb4d0' }); PG.ui.text(c, S.score.toLocaleString(), 24, 50, { size: 28, align: 'left', color: '#fff', stroke: '#101830' });
    PG.ui.panel(c, W - 222, 8, 210, 62, { color: 'rgba(10,12,28,0.78)', radius: 14, shadow: false });
    for (let i = 0; i < 3; i++) { c.save(); c.translate(W - 196 + i * 34, 38); c.globalAlpha = i < S.slices ? 1 : 0.22; c.fillStyle = '#ffcf40'; c.beginPath(); c.moveTo(0, 18); c.lineTo(-13, -12); c.quadraticCurveTo(0, -20, 13, -12); c.closePath(); c.fill(); c.strokeStyle = '#d9822b'; c.lineWidth = 4; c.beginPath(); c.moveTo(-13, -12); c.quadraticCurveTo(0, -20, 13, -12); c.stroke(); c.fillStyle = '#c0392b'; c.beginPath(); c.arc(-2, -3, 3.2, 0, TAU); c.arc(3, 6, 2.6, 0, TAU); c.fill(); c.restore(); }
    PG.ui.text(c, 'SPEED', W - 86, 22, { size: 12, align: 'left', color: '#9fb4d0' });
    PG.ui.text(c, String(Math.round(P.speed / MAXS * 260)), W - 86, 46, { size: 19, align: 'left', color: '#fff' });
    // nitro
    c.fillStyle = 'rgba(10,12,28,0.78)'; PG.ui.roundRect(c, 12, H - 34, 220, 22, 8); c.fill(); c.fillStyle = P.boost > 0.1 ? '#ffb703' : '#4cc9f0'; PG.ui.roundRect(c, 15, H - 31, Math.max(6, 214 * S.nitro / 100), 16, 6); c.fill(); PG.ui.text(c, 'NITRO  (SPACE)', 122, H - 22, { size: 11, color: '#fff', stroke: '#123' });
    // progress
    const z = wrap(P.pos, trackLen), pr = clamp(z / S.finishZ, 0, 1); c.fillStyle = 'rgba(10,12,28,0.78)'; PG.ui.roundRect(c, W - 232, H - 34, 220, 22, 8); c.fill(); c.fillStyle = '#7bffb0'; PG.ui.roundRect(c, W - 229, H - 31, Math.max(6, 214 * pr), 16, 6); c.fill(); c.fillStyle = '#fff'; c.fillRect(W - 229 + 214 * (S.cpZ / S.finishZ) - 1, H - 33, 3, 20);
    PG.ui.text(c, 'PIZZERIA', W - 122, H - 22, { size: 11, color: '#fff', stroke: '#123' });
    if (S.combo > 1) PG.ui.text(c, 'x' + S.combo + ' COMBO', W / 2, 96, { size: 22, color: '#ffe066', stroke: '#3b2200', alpha: clamp(S.comboT, 0, 1) });
    if (S.msgT > 0) PG.ui.text(c, S.msg, W / 2, 150, { size: 34, color: S.msgCol, stroke: '#101830', alpha: clamp(S.msgT * 2, 0, 1), scale: 1 + Math.max(0, S.msgT - 1.3) * 0.5 });
    for (const t of texts) PG.ui.text(c, t.str, t.x, t.y, { size: t.size, color: t.col, stroke: '#101830', alpha: 1 - t.t / t.max });
  }
  function drawUI(c) {
    if (S.mode === 'title') { drawTitle(c); return; }
    drawHUD(c);
    if (S.mode === 'count') {
      const n = Math.ceil(S.count - 0.6); PG.ui.panel(c, W / 2 - 230, 120, 460, 80, { color: 'rgba(10,12,28,0.7)', radius: 16, shadow: false });
      PG.ui.text(c, 'STAGE ' + (S.stage + 1) + ': ' + STAGES[S.stage].n.toUpperCase(), W / 2, 160, { size: 28, color: '#fff', stroke: '#101830' });
      PG.ui.text(c, n > 0 ? String(n) : 'GO!', W / 2, 270, { size: 110, color: n > 0 ? '#ffe066' : '#7bffb0', stroke: '#3b2200', scale: 1 + (S.count % 1) * 0.3 });
    }
    if (S.mode === 'clear') drawClear(c);
    if (S.mode === 'over') drawOver(c);
  }
  function drawTitle(c) {
    c.fillStyle = 'rgba(8,10,28,0.38)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'TURBO', W / 2 - 150, 108, { size: 104, color: '#ffe066', stroke: '#8a2a00', shadow: 'rgba(0,0,0,0.4)', rotate: -0.05 + Math.sin(S.t * 1.4) * 0.012 });
    PG.ui.text(c, 'RACCOON', W / 2 + 60, 188, { size: 90, color: '#fff', stroke: '#c0272d', shadow: 'rgba(0,0,0,0.4)', rotate: 0.03 + Math.sin(S.t * 1.2) * 0.01 });
    PG.ui.text(c, 'Deliver the (stolen) pizza. Beat the clock. Respect no traffic laws.', W / 2, 250, { size: 18, color: '#fff', stroke: '#101830' });
    const b = { x: W / 2 - 130, y: 330, w: 260, h: 64, label: 'START ENGINE', color: '#ff7aa8', size: 28 }; S.btn.start = b; PG.ui.button(game, c, b);
    PG.ui.text(c, 'Arrows / WASD: drive    SPACE: nitro    Mouse: hold to drive', W / 2, 428, { size: 15, color: '#fff', stroke: '#101830' });
    PG.ui.text(c, 'Press SPACE or click      BEST ' + S.hi.toLocaleString(), W / 2, 462, { size: 15, color: '#ffe066', stroke: '#101830' });
  }
  function drawClear(c) {
    c.fillStyle = 'rgba(8,10,28,' + clamp(S.clearT * 1.5, 0, 0.7) + ')'; c.fillRect(0, 0, W, H);
    const k = clamp(S.clearT * 2.5, 0, 1); c.save(); c.translate(W / 2, 270); c.scale(k, k);
    PG.ui.panel(c, -230, -190, 460, 380, { color: 'rgba(20,28,52,0.96)', stroke: '#ffe066', lineWidth: 4 });
    PG.ui.text(c, S.stage >= STAGES.length - 1 ? 'PIZZA DELIVERED!' : 'STAGE CLEAR!', 0, -148, { size: 38, color: '#ffe066', stroke: '#3b2200' });
    PG.ui.text(c, STAGES[S.stage].n, 0, -108, { size: 17, color: '#9fb4d0' });
    const rows = [['Clear bonus', 2000], ['Time left ' + Math.ceil(S.time) + 's', S.timeBonus], ['Slices ' + S.slices + '/3', S.sliceBonus]];
    rows.forEach((r, i) => { PG.ui.text(c, r[0], -190, -55 + i * 40, { size: 19, align: 'left', color: '#d9ecff' }); PG.ui.text(c, '+' + r[1].toLocaleString(), 190, -55 + i * 40, { size: 22, align: 'right', color: '#9bf6a0' }); });
    PG.ui.text(c, 'SCORE', 0, 80, { size: 15, color: '#9fb4d0' }); PG.ui.text(c, S.score.toLocaleString(), 0, 115, { size: 44, color: '#fff', stroke: '#101830' });
    c.restore(); if (S.clearT > 1.2) { const b = { x: W / 2 - 110, y: 420, w: 220, h: 52, label: S.stage >= STAGES.length - 1 ? 'FINISH' : 'NEXT STAGE', color: '#ff7aa8', size: 24 }; S.btn.next = b; PG.ui.button(game, c, b); }
  }
  function drawOver(c) {
    c.fillStyle = 'rgba(8,10,28,' + clamp(S.endT * 1.4, 0, 0.88) + ')'; c.fillRect(0, 0, W, H);
    PG.ui.panel(c, W / 2 - 260, 40, 520, 460, { color: 'rgba(20,28,52,0.97)', stroke: S.win ? '#7bffb0' : '#ff8a8a', lineWidth: 4 });
    PG.ui.text(c, S.win ? 'YOU WIN!' : S.slices <= 0 ? 'PIZZA RUINED' : 'TOO SLOW', W / 2, 92, { size: 54, color: S.win ? '#7bffb0' : '#ff8a8a', stroke: '#0b1020' });
    PG.ui.text(c, S.win ? 'Every slice delivered. The raccoon is now legally a chef.' : S.slices <= 0 ? 'It is now a pizza smoothie. Customers are not thrilled.' : 'The pizza arrived cold. And a raccoon showed up with it.', W / 2, 130, { size: 14, color: '#cfe6f5' });
    PG.ui.text(c, S.score.toLocaleString(), W / 2, 200, { size: 64, color: '#ffe066', stroke: '#3b2200' }); if (S.newHi) PG.ui.text(c, 'NEW BEST!', W / 2 + 190, 180, { size: 22, color: '#ff9ff3', stroke: '#3b1a4a', rotate: 0.2 });
    PG.ui.text(c, '"' + rankOf(S.score) + '"', W / 2, 256, { size: 28, color: '#9bf6a0', stroke: '#10331a' });
    const rows = [['Stage reached', (S.stage + 1) + '/5'], ['Cars passed', S.passes], ['Close calls', S.closeCalls], ['Pepperoni', S.coins], ['Crashes', S.crashes], ['Top speed', Math.round(S.topSpeed / MAXS * 260) + ' km/h']];
    rows.forEach((r, i) => { const x = W / 2 + (i % 2 ? 20 : -230), y = 308 + Math.floor(i / 2) * 34; PG.ui.text(c, r[0], x, y, { size: 16, align: 'left', color: '#9fb4d0' }); PG.ui.text(c, String(r[1]), x + 210, y, { size: 18, align: 'right', color: '#fff' }); });
    PG.ui.text(c, 'BEST ' + S.hi.toLocaleString(), W / 2, 414, { size: 18, color: '#ffe066' });
    const b = { x: W / 2 - 120, y: 432, w: 240, h: 54, label: 'AGAIN!', color: '#ff7aa8', size: 28 }; S.btn.again = b; PG.ui.button(game, c, b);
  }

  window.__tr = { S: S, get P() { return P; }, get segs() { return segs; }, setAuto: (v) => { auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
