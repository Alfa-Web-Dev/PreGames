/* COW SNATCHERS - PreGames
 * You are a very small alien with a very large saucer. Hover over the herd and hold the tractor beam to lift cows (and
 * sheep, chickens, farmers, tractors...) into the mothership. Meet each night's quota before the timer ends.
 * Move: WASD / arrows (or mouse / touch drag).  Beam: SPACE (or hold mouse / touch).  ENTER: leave early when quota is met.
 * Farmers shoot back (watch the red aiming laser), army jeeps fire homing missiles, night 5 and 10 bring the Combine.
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU, rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'cow-snatchers', title: 'Cow Snatchers', width: W, height: H, bg: '#070b24' });
  const audio = game.audio, input = game.input, fx = game.fx;
  const HOR = 175, ZMAX = 300, A = 150;
  const RANKS = [[0, 'Space Calf'], [2500, 'Cow Poke'], [7000, 'Beam Intern'], [15000, 'Udder Menace'], [28000, 'Herd Hijacker'], [45000, 'Barn Raider'], [70000, 'Intergalactic Dairy Baron']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };
  const SONG = (function () {
    const ch = [[40, 43, 47], [36, 40, 43], [38, 42, 45], [33, 36, 40]], bass = [], arp = [], lead = [], r = PG.seeded(7), sc = [64, 67, 69, 71, 74, 76];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 8 === 0 ? c[0] : i % 8 === 4 ? c[0] + 7 : 0); arp.push(i % 2 === 0 ? c[(i >> 1) % 3] + 24 : 0); lead.push(i % 4 === 2 && r() < 0.6 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 104, bass: bass, arp: arp, lead: lead, leadType: 'square', drums: 'k...s...k.k.s...' };
  })();
  const KD = {
    cow: { w: 1.25, pts: 100, q: 1, t: 2, sp: 26, s: 1.1 }, gold: { w: 1.8, pts: 500, q: 3, t: 8, sp: 34, s: 1.15 }, sheep: { w: 0.8, pts: 60, q: 0, t: 1, sp: 30, s: 0.85 },
    chicken: { w: 0.45, pts: 50, q: 0, t: 1, sp: 70, s: 0.55 }, farmer: { w: 2.0, pts: 400, q: 0, t: 0, sp: 34, s: 1, foe: 1 }, dog: { w: 0.6, pts: 150, q: 0, t: 1, sp: 90, s: 0.8 },
    tractor: { w: 3.4, pts: 700, q: 0, t: 3, sp: 50, s: 1.5 }, jeep: { w: 3.8, pts: 900, q: 0, t: 3, sp: 60, s: 1.4, foe: 1 }, combine: { w: 6, pts: 2500, q: 8, t: 0, sp: 26, s: 2.5, foe: 1, boss: 1 }
  };
  const UPG = [
    { k: 'pow', name: 'Beam Power', desc: 'Lift 30% faster', cost: [30, 55, 90, 140, 210] }, { k: 'wid', name: 'Wide Beam', desc: 'Bigger beam circle', cost: [30, 55, 90, 140, 210] },
    { k: 'bat', name: 'Battery', desc: 'More beam energy', cost: [25, 50, 80, 120, 180] }, { k: 'eng', name: 'Engines', desc: 'Fly faster', cost: [25, 50, 80, 120, 180] },
    { k: 'hull', name: 'Hull Plating', desc: '+25 hull, repairs', cost: [30, 60, 95, 140, 200] }, { k: 'shd', name: 'Shield', desc: 'Absorbs a hit / night', cost: [45, 100, 180] }
  ];
  const NIGHTS = ['The farmers are asleep. Mostly.', 'Somebody installed a porch light.', 'A dog has joined the fight. Good boy.', 'Farmer Dave bought a tractor. For hobby reasons.', 'THE COMBINE HARVESTER AWAKENS.', 'The army heard a rumour about cows.', 'Farmers now carry thermos AND shotgun.', 'The scarecrow looks suspiciously real.', 'Even the chickens are filing complaints.', 'FARMER DAVE IS BACK. WITH A BIGGER COMBINE.'];
  const QUIPS = ['Moo-ve over!', 'Udderly abducted!', 'Cow-abunga!', 'Holy cow!', 'Beam me up, Bessie', 'Milk run!', 'Space steak? Space cow.', 'Herd you were leaving'];
  const FQUIPS = ['I SAW A LIGHT!', 'Not again!', 'Tell the sheriff!', 'My overalls!', 'Dave? DAVE!!'];

  const S = { mode: 'title', t: 0, btn: {}, hi: PG.save.get('cs-hi', 0), auto: /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : ''), started: false, score: 0, night: 1, moolah: 0, up: {}, ptr: false, bot: { dodge: 0, dir: 0 }, endT: 0, cam: 0 };
  let U = null, N = null, E = [], B = [], parts = [], texts = [], ann = null, stars = [], gold = 0;
  for (let i = 0; i < 110; i++) stars.push({ x: rand(0, W), y: rand(0, 170), r: rand(0.5, 1.7), ph: rand(0, TAU) });
  const camX = () => S.cam;
  const sc = (z) => 1 / (1 + (1 - z / ZMAX) * 1.5), sy = (z) => HOR + 330 * (sc(z) - 0.4) / 0.6, sx = (x, z) => W / 2 + (x - camX()) * sc(z);
  const unproj = (px, py) => { const s = clamp(0.4 + 0.6 * (py - HOR) / 330, 0.4, 1); return { x: (px - W / 2) / s + camX(), z: clamp(ZMAX * (1 - (1 / s - 1) / 1.5), 20, 292) }; };
  const upv = { pow: () => 1 + 0.3 * S.up.pow, wid: () => 46 + 7 * S.up.wid, bat: () => 100 + 18 * S.up.bat, eng: () => 235 + 26 * S.up.eng, hull: () => 100 + 25 * S.up.hull };
  const quotaOf = (n) => (n % 5 === 0 ? 12 + n : Math.min(24, 3 + 2 * n));
  function say(s, col, t, size) { ann = { s: s, c: col || '#fff', t: t || 1.5, max: t || 1.5, size: size || 54 }; }
  function ptext(s, x, y, col, size) { texts.push({ s: s, x: x, y: y, c: col || '#fff', size: size || 22, t: 0 }); }
  function spark(x, y, n, col, spd, g) { for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(20, spd || 160); parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, g: g === undefined ? 120 : g, life: 0, max: rand(0.4, 1.0), col: col, r: rand(1.5, 3.5) }); } }

  /* ---------- run / night setup ---------- */
  function newUFO() { return { x: 0, z: 200, vx: 0, vz: 0, hull: upv.hull(), en: upv.bat(), heat: false, iframes: 0, shield: S.up.shd, beam: false, beamK: 0, regenD: 0, tilt: 0, t: 0, crash: 0 }; }
  function startRun() {
    S.score = 0; S.night = 1; S.moolah = 0; S.up = { pow: 0, wid: 0, bat: 0, eng: 0, hull: 0, shd: 0 }; S.started || (S.started = true, game.report('start'));
    U = newUFO(); audio.music.start(SONG); startNight();
  }
  function mk(k, x, z) { return { k: k, d: KD[k], x: x, z: z, vx: 0, vz: 0, dir: Math.random() < 0.5 ? -1 : 1, lift: 0, cap: 0, ph: rand(0, TAU), wt: rand(0.5, 2.5), panic: 0, skit: Math.random() < Math.min(0.9, 0.25 + 0.09 * S.night), cd: rand(1.2, 3), st: 'walk', aim: 0, moving: false, gone: false, bark: rand(2, 4) }; }
  function startNight() {
    const n = S.night, q = quotaOf(n), boss = n % 5 === 0; E = []; B = []; parts = []; texts = []; ann = null;
    const herds = Math.ceil((q * 1.4 + 4 - (boss ? 6 : 0)) / 3);
    for (let h = 0; h < herds; h++) { const cx = rand(-480, 480), cz = rand(40, 280), m = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < m; i++) E.push(mk('cow', clamp(cx + rand(-55, 55), -570, 570), clamp(cz + rand(-22, 22), 12, 288))); }
    if (n >= 2) for (let i = 0; i < (n >= 7 ? 2 : 1); i++) E.push(mk('gold', rand(-450, 450), rand(50, 270)));
    for (let i = 0; i < Math.min(6, 2 + (n >> 1)); i++) E.push(mk('sheep', rand(-500, 500), rand(40, 280)));
    if (n >= 2) for (let i = 0; i < 3; i++) E.push(mk('chicken', rand(-500, 500), rand(40, 280)));
    const nf = boss ? 2 : Math.min(6, 1 + Math.ceil(n / 2)); for (let i = 0; i < nf; i++) E.push(mk('farmer', rand(-500, 500), rand(40, 270)));
    if (n >= 3) for (let i = 0; i < (n >= 8 ? 2 : 1); i++) E.push(mk('dog', rand(-400, 400), rand(60, 260)));
    if (n >= 4) E.push(mk('tractor', rand(-400, 400), rand(80, 250)));
    if (n >= 6 && n % 2 === 0) for (let i = 0; i < (n >= 9 ? 2 : 1); i++) { const j = mk('jeep', rand(-300, 300), 36); j.dir = Math.random() < 0.5 ? -1 : 1; E.push(j); }
    if (boss) E.push(mk('combine', rand(-300, 300), 70));
    U.x = 0; U.z = 210; U.vx = U.vz = 0; U.en = upv.bat(); U.heat = false; U.shield = S.up.shd; U.iframes = 1.2; U.beam = false;
    N = { t: 0, time: 62 + (boss ? 10 : 0), quota: q, qdone: 0, combo: 0, comboT: 0, caught: 0, bossDown: false, phase: 'intro', pt: 0, over: null, leave: false, early: 0, qmet: false, dmg: 0 };
    S.mode = 'intro'; S.t0 = S.t; game.fx.flash && 0;
  }
  function endNight(reason) {
    if (N.phase === 'end') return; N.phase = 'end'; N.over = reason; N.pt = 0;
    if (reason === 'time' || reason === 'leave') { audio.sfx('win'); say(reason === 'leave' ? 'LIFTOFF!' : 'NIGHT COMPLETE!', '#9bf6a0', 1.6, 56); }
    else { audio.sfx('lose'); audio.music.stop(); say(reason === 'crash' ? 'MAYDAY!' : 'QUOTA MISSED!', '#ff6b6b', 1.8, 56); }
  }
  function finishNight() {
    const bonus = 20 + 6 * S.night + Math.round(N.time), pts = N.early * 8; S.score += pts; S.moolah += bonus; N.bonus = bonus; N.earlyPts = pts; N.hull0 = U.hull;
    U.hull = Math.min(upv.hull(), U.hull + upv.hull() * 0.4); S.mode = 'results'; S.btn = {};
  }
  function gameOver(reason) {
    S.mode = 'over'; S.endT = 0; S.reason = reason; if (S.score > S.hi) { S.hi = S.score; PG.save.set('cs-hi', S.hi); S.newHi = true; } else S.newHi = false;
    audio.music.stop(); game.report('gameover', { score: S.score, best: S.hi, night: S.night });
  }

  /* ---------- gameplay helpers ---------- */
  function inBeam(e, k) {
    if (!U.beam && k !== 'f') return false; const s = sc(U.z), rx = upv.wid() * s * (k === 'f' || !k ? 1 : k), ry = rx * 0.42, ex = sx(e.x, e.z), ey = sy(e.z), bx = sx(U.x, U.z), by = sy(U.z);
    return ((ex - bx) / rx) ** 2 + ((ey - by) / ry) ** 2 < 1;
  }
  function capture(e) {
    e.cap = 0.001; const d = e.d; N.combo++; N.comboT = 3.4; const mult = Math.min(3, 1 + 0.25 * (N.combo - 1)), pts = Math.round(d.pts * mult); S.score += pts; S.moolah += Math.round(d.pts / 10); N.qdone += d.q; N.time += d.t; N.caught++;
    const x = sx(e.x, e.z), y = sy(e.z) - A * sc(e.z) * 0.9; ptext('+' + pts + (mult > 1 ? ' x' + mult.toFixed(2).replace(/0$/, '') : ''), x, y - 20, d.boss ? '#ffe066' : '#bdf6ff', d.boss ? 38 : 24);
    ptext(e.k === 'farmer' ? pick(FQUIPS) : e.k === 'cow' || e.k === 'gold' ? pick(QUIPS) : e.k === 'combine' ? 'DAVE: NOOOO!' : e.k === 'tractor' ? 'Vroom... away' : e.k === 'dog' ? 'Good boy, in space' : e.k === 'sheep' ? 'Baaa-ye!' : 'Bawk!', x, y - 46, '#fff', 16);
    audio.sfx('chime', Math.min(12, N.combo)); audio.sfx(e.k === 'cow' || e.k === 'gold' ? 'honk' : 'pop', e.k === 'cow' || e.k === 'gold' ? 0.5 : 1.2); spark(x, y, d.boss ? 40 : 14, e.k === 'gold' ? '#ffe066' : '#9ff3ff', 200, 0); fx.shake(d.boss ? 14 : d.foe ? 5 : 2);
    if (d.boss) { N.bossDown = true; say('COMBINE CAPTURED!', '#ffe066', 2, 46); B = B.filter((b) => b.k !== 'm'); }
    if (!N.qmet && N.qdone >= N.quota) { N.qmet = true; say('QUOTA MET!', '#9bf6a0', 1.8, 50); audio.sfx('powerup'); }
  }
  function hurtU(d) {
    if (U.iframes > 0 || N.phase !== 'play') return;
    if (U.shield > 0) { U.shield--; U.iframes = 0.7; ptext('SHIELD!', sx(U.x, U.z), sy(U.z) - A * sc(U.z) - 40, '#8ecae6', 26); audio.sfx('thud', 1.4); fx.shake(5); return; }
    U.hull -= d; U.iframes = 0.65; N.dmg += d; fx.shake(9); fx.flash && fx.flash('#ff2244', 0.18); audio.sfx('hurt'); spark(sx(U.x, U.z), sy(U.z) - A * sc(U.z), 14, '#ffb703', 220);
    if (U.hull <= 0) { U.hull = 0; U.crash = 0.01; spark(sx(U.x, U.z), sy(U.z) - A * sc(U.z), 50, '#ff9f1c', 300); audio.sfx('explode'); endNight('crash'); }
  }
  function shoot(e, tx, tz, ty, n, spread, speed, dmg, kind) {
    const oy = e.k === 'combine' ? 70 : e.k === 'jeep' ? 40 : 46;
    for (let i = 0; i < n; i++) {
      const a = (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread), dx = tx - e.x, dz = (tz - e.z) * 3, dy = ty - oy, dd = Math.hypot(dx, dz, dy) || 1, ca = Math.cos(a), sa = Math.sin(a);
      B.push({ k: kind || 'p', x: e.x, z: e.z, y: oy, vx: (dx * ca - dz * sa) / dd * speed, vz: (dx * sa + dz * ca) / dd * speed, vy: dy / dd * speed, t: 0, dmg: dmg });
    }
  }

  /* ---------- update ---------- */
  function ctlPlayer() {
    const k = input, p = k.pointer; let ax = 0, az = 0; if (k.down('ArrowLeft', 'KeyA')) ax--; if (k.down('ArrowRight', 'KeyD')) ax++; if (k.down('ArrowUp', 'KeyW')) az--; if (k.down('ArrowDown', 'KeyS')) az++;
    let beam = k.down('Space', 'KeyZ', 'KeyJ', 'ShiftLeft', 'ShiftRight');
    if (ax || az) S.ptr = false; else if (p.pressed || p.moved) S.ptr = true;
    if (S.ptr) { const t = unproj(p.x, p.y); ax = clamp((t.x - U.x) / 30, -1, 1); az = clamp((t.z - U.z) / 14, -1, 1); beam = beam || p.down; }
    return { ax: ax, az: az, beam: beam, leave: k.pressed('Enter') };
  }
  function ctlBot(dt) {
    const bt = S.bot; bt.dodge -= dt; let ax = 0, az = 0, beam = false;
    for (const b of B) { const dx = b.x - U.x, dz = (b.z - U.z) * 3, dy = b.y - A, d = Math.hypot(dx, dz, dy); if (d < 230 && (dx * b.vx + dz * b.vz + dy * b.vy) < 0 && bt.dodge <= 0) { const sp = Math.hypot(b.vx, b.vz) || 1; bt.dir = Math.random() < 0.5 ? 1 : -1; bt.vx = -b.vz / sp * bt.dir; bt.vz = b.vx / sp * bt.dir; bt.dodge = 0.32; } }
    if (bt.dodge > 0) { ax = bt.vx; az = bt.vz * 0.6; }
    let best = null, bs = -1e9;
    for (const e of E) { if (e.gone || e.cap || e.d.foe && e.k !== 'farmer' || e.k === 'dog' || e.k === 'tractor' || e.k === 'chicken') continue; if (e.k === 'farmer' && U.hull > 60) continue; let nb = 0; for (const o of E) if (!o.gone && !o.cap && (o.k === 'cow' || o.k === 'gold') && Math.hypot(o.x - e.x, (o.z - e.z) * 2.5) < 60) nb++; const dist = Math.hypot(e.x - U.x, (e.z - U.z) * 2.2), s = nb * 45 - dist * 0.12 + (e.k === 'gold' ? 80 : 0) + e.lift * 120; if (s > bs) { bs = s; best = e; } }
    if (best && bt.dodge <= 0) { ax = clamp((best.x - U.x) / 25, -1, 1); az = clamp((best.z - U.z) / 12, -1, 1); }
    if (U.heat) beam = false; else for (const e of E) if (!e.gone && !e.cap && (e.k === 'cow' || e.k === 'gold' || e.k === 'sheep') && inBeam(e, 'f') === true && Math.hypot(e.x - U.x, (e.z - U.z) * 2.5) < upv.wid() * 0.6) { beam = true; break; }
    if (U.en < 15 && !beam) beam = false;
    return { ax: ax, az: az, beam: beam, leave: N.qmet && (N.time < 28 || N.caught >= N.quota + 5) };
  }
  function updateFoe(e, dt) {
    const d = e.d, dx = U.x - e.x, dz = (U.z - e.z) * 3, dist = Math.hypot(dx, dz);
    if (e.k === 'farmer') {
      e.cd -= dt; if (e.st === 'walk') { e.moving = e.vx !== 0 || e.vz !== 0; if (e.cd <= 0 && dist < 400 && N.phase === 'play') { e.st = 'aim'; e.aim = Math.max(0.5, 0.95 - 0.03 * S.night); e.vx = e.vz = 0; audio.sfx('tick', 1.8); } }
      else if (e.st === 'aim') { e.aim -= dt; e.dir = dx >= 0 ? 1 : -1; if (e.aim <= 0) { shoot(e, U.x, U.z, A, 3, 0.16, 400, 6, 'p'); audio.sfx('shoot', 0.7); fx.shake(1.5); spark(sx(e.x, e.z), sy(e.z) - 46 * sc(e.z), 6, '#ffd166', 120, 0); e.st = 'walk'; e.cd = Math.max(1.3, 3.2 - 0.18 * S.night) + rand(0, 0.9); } }
    } else if (e.k === 'jeep') {
      e.vx = e.dir * d.sp; e.cd -= dt; if (e.x > 560) e.dir = -1; if (e.x < -560) e.dir = 1;
      if (e.cd <= 0 && N.phase === 'play') { shoot(e, U.x, U.z, A, 1, 0, 150, 22, 'm'); B[B.length - 1].t = 0; audio.sfx('whoosh', 0.8); e.cd = 4.5 - Math.min(1.5, S.night * 0.15); }
    } else if (e.k === 'combine') {
      e.cd -= dt; if (e.st === 'walk') { e.vx = clamp(dx, -1, 1) * d.sp; e.vz = clamp(U.z - e.z, -1, 1) * d.sp * 0.25; e.moving = true; if (e.cd <= 0 && N.phase === 'play') { e.st = 'aim'; e.aim = 0.8; e.vx = e.vz = 0; audio.sfx('tick', 0.8); } }
      else { e.aim -= dt; if (e.aim <= 0) { shoot(e, U.x, U.z, A, 5, 0.7, 330, 7, 'p'); audio.sfx('explode', 1.3); fx.shake(5); e.st = 'walk'; e.cd = 2.4; } }
    }
  }
  function updateEnt(e, dt) {
    const d = e.d; if (e.cap) { e.cap += dt * 3; if (e.cap >= 1) e.gone = true; return; }
    if (e.lift > 0.001) { /* being lifted or dangling */ }
    const inb = U.beam && inBeam(e);
    if (inb) { e.lift += dt * upv.pow() / d.w; if (!d.boss) { e.x += (U.x - e.x) * dt * 1.6; e.z += (U.z - e.z) * dt * 1.6; } e.vx = e.vz = 0; if (e.lift >= 1) { capture(e); return; } if (e.st === 'aim') e.st = 'walk'; if (e.k === 'farmer' || d.boss) e.cd = Math.max(e.cd, 0.8); }
    else if (e.lift > 0) { e.lift = Math.max(0, e.lift - dt * 0.7); }
    if (e.lift > 0.05) return;
    const k = e.k; e.panic -= dt;
    if (k === 'cow' || k === 'gold' || k === 'sheep') {
      if (U.beam && e.skit && inBeam(e, 1.9)) e.panic = 1.1;
      if (e.panic > 0) { const a = Math.atan2((e.z - U.z) * 2.2, e.x - U.x); e.vx = Math.cos(a) * d.sp * 3.2; e.vz = Math.sin(a) * d.sp * 1.6; e.moving = true; }
      else { e.wt -= dt; if (e.wt <= 0) { e.wt = rand(1, 3.5); if (Math.random() < 0.45) { e.vx = e.vz = 0; e.moving = false; } else { const a = rand(0, TAU); e.vx = Math.cos(a) * d.sp; e.vz = Math.sin(a) * d.sp * 0.5; e.moving = true; } } }
    } else if (k === 'chicken') { e.wt -= dt; if (e.wt <= 0) { e.wt = rand(0.2, 0.9); const a = rand(0, TAU); e.vx = Math.cos(a) * d.sp; e.vz = Math.sin(a) * d.sp * 0.5; e.moving = true; } }
    else if (k === 'farmer') { if (e.st === 'walk') { e.wt -= dt; if (e.wt <= 0) { e.wt = rand(1.5, 3.5); const a = rand(0, TAU); e.vx = Math.cos(a) * d.sp; e.vz = Math.sin(a) * d.sp * 0.5; if (Math.random() < 0.3) e.vx = e.vz = 0; } } }
    else if (k === 'dog') {
      e.wt -= dt; e.bark -= dt; if (e.wt <= 0) { e.wt = rand(1, 2); let tgt = null, bd = 1e9; for (const o of E) if ((o.k === 'cow' || o.k === 'sheep') && !o.gone) { const dd = Math.hypot(o.x - e.x, o.z - e.z); if (dd < bd) { bd = dd; tgt = o; } } if (tgt) { const a = Math.atan2((tgt.z - e.z) * 2, tgt.x - e.x); e.vx = Math.cos(a) * d.sp; e.vz = Math.sin(a) * d.sp * 0.5; } e.moving = true; }
      if (e.bark <= 0 && N.phase === 'play') { e.bark = rand(3.5, 5.5); audio.sfx('blep', 1.4); ptext('WOOF!', sx(e.x, e.z), sy(e.z) - 40 * sc(e.z), '#ffd8a8', 20); for (const o of E) if ((o.k === 'cow' || o.k === 'sheep' || o.k === 'gold') && !o.gone && Math.hypot(o.x - e.x, (o.z - e.z) * 2) < 230) o.panic = 1.3; }
    } else if (k === 'tractor') { e.vx = e.dir * d.sp; e.moving = true; if (e.x > 540) e.dir = -1; if (e.x < -540) e.dir = 1; }
    if (d.foe) updateFoe(e, dt);
    e.x += e.vx * dt; e.z += e.vz * dt; if (e.vx > 3) e.dir = 1; else if (e.vx < -3) e.dir = -1; if (k === 'jeep') e.z = 36;
    if (e.x < -590 || e.x > 590) { e.x = clamp(e.x, -590, 590); e.vx *= -1; } if (e.z < 12 || e.z > 288) { e.z = clamp(e.z, 12, 288); e.vz *= -1; }
  }
  function updateBullets(dt) {
    for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i]; b.t += dt;
      if (b.k === 'm') { const dx = U.x - b.x, dz = (U.z - b.z) * 3, dy = A - b.y, dd = Math.hypot(dx, dz, dy) || 1, sp = 150, tt = Math.min(1, 1.7 * dt); b.vx += (dx / dd * sp - b.vx) * tt; b.vz += (dz / dd * sp - b.vz) * tt; b.vy += (dy / dd * sp - b.vy) * tt; if (Math.random() < 0.7) parts.push({ x: sx(b.x, b.z), y: sy(b.z) - b.y * sc(b.z), vx: rand(-10, 10), vy: rand(-10, 10), g: -10, life: 0, max: 0.6, col: '#cfd3e6', r: rand(2, 4) }); }
      b.x += b.vx * dt; b.z += b.vz * dt / 3; b.y += b.vy * dt;
      const dx = b.x - U.x, dz = (b.z - U.z) * 3, dy = b.y - A, r = b.k === 'm' ? 36 : 30;
      if (dx * dx + dz * dz + dy * dy < r * r && N.phase === 'play') { hurtU(b.dmg); if (b.k === 'm') { spark(sx(b.x, b.z), sy(b.z) - b.y * sc(b.z), 24, '#ff9f1c', 240); audio.sfx('explode', 1.2); } B.splice(i, 1); continue; }
      if (b.y < -5 || b.z > 340 || b.z < -30 || b.t > (b.k === 'm' ? 6 : 3.2) || Math.abs(b.x) > 900) { if (b.k === 'm') spark(sx(b.x, b.z), sy(b.z) - b.y * sc(b.z), 10, '#cfd3e6', 120); B.splice(i, 1); }
    }
  }
  function updateNight(dt) {
    N.t += dt; U.t += dt; S.cam += (U.x * 0.4 - S.cam) * Math.min(1, dt * 3);
    if (N.phase === 'intro') { N.pt += dt; for (const e of E) { if (e.cap) continue; } if (N.pt > 2.4 || (N.pt > 0.5 && input.pressed('Enter', 'Space'))) { N.phase = 'play'; say('GO!', '#9ff3ff', 0.9, 60); } U.t += 0; return; }
    if (N.phase === 'end') { N.pt += dt; if (U.crash) { U.crash += dt; } for (const e of E) { if (e.cap) { e.cap += dt * 3; if (e.cap >= 1) e.gone = true; } } if (N.pt > 1.9) { if (N.over === 'time' || N.over === 'leave') finishNight(); else gameOver(N.over); } return; }
    const c = S.auto ? ctlBot(dt) : ctlPlayer(); const spd = upv.eng();
    U.vx += (c.ax * spd - U.vx) * Math.min(1, dt * 7); U.vz += (c.az * spd * 0.45 - U.vz) * Math.min(1, dt * 7); U.x = clamp(U.x + U.vx * dt, -600, 600); U.z = clamp(U.z + U.vz * dt, 20, 292); U.tilt += (U.vx / 300 - U.tilt) * Math.min(1, dt * 8); U.iframes -= dt;
    const maxE = upv.bat(), drain = 24, regen = 38 + S.up.bat * 4;
    if (c.beam && !U.heat && U.en > 0) { U.beam = true; U.en -= drain * dt; U.regenD = 0.45; if (U.en <= 0) { U.en = 0; U.heat = true; audio.sfx('lose', 2); ptext('OVERHEAT!', sx(U.x, U.z), sy(U.z) - A * sc(U.z) - 50, '#ff9f1c', 24); } }
    else { U.beam = false; U.regenD -= dt; if (U.regenD <= 0) U.en = Math.min(maxE, U.en + regen * dt); if (U.heat && U.en > maxE * 0.35) U.heat = false; }
    U.beamK += ((U.beam ? 1 : 0) - U.beamK) * Math.min(1, dt * 12);
    let mx = 0; for (const e of E) mx = Math.max(mx, e.lift); if (U.beam && mx > 0.02 && game.frame % 6 === 0) audio.sfx('tick', 0.5 + mx * 1.6);
    for (const e of E) updateEnt(e, dt); E = E.filter((e) => !e.gone); updateBullets(dt);
    N.time -= dt; N.comboT -= dt; if (N.comboT <= 0) N.combo = 0;
    if (c.leave && N.qmet) { N.early = Math.max(0, Math.round(N.time)); endNight('leave'); }
    else if (N.time <= 0) { N.time = 0; if (N.qdone >= N.quota) endNight('time'); else endNight('quota'); }
    else if (!N.qmet && !E.some((e) => (e.k === 'cow' || e.k === 'gold' || e.k === 'combine') && !e.cap) && N.qdone < N.quota) endNight('quota');
  }
  function buy(i) {
    const u = UPG[i], lv = S.up[u.k]; if (lv >= u.cost.length || S.moolah < u.cost[lv]) { audio.sfx('lose', 1.5); return false; } S.moolah -= u.cost[lv]; S.up[u.k]++; audio.sfx('coin'); audio.sfx('powerup');
    if (u.k === 'hull') U.hull += 25; return true;
  }
  function botShop() { for (let g = 0; g < 30; g++) { let bi = -1, bl = 99; for (let i = 0; i < UPG.length; i++) { const u = UPG[i], lv = S.up[u.k]; if (lv < u.cost.length && lv < bl && S.moolah >= u.cost[lv]) { bl = lv; bi = i; } } if (bi < 0) break; buy(bi); } }

  const scene = {
    enter() { }, update(dt) {
      S.t += dt; for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life += dt; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.life > q.max) parts.splice(i, 1); }
      for (let i = texts.length - 1; i >= 0; i--) { texts[i].t += dt; texts[i].y -= 34 * dt; if (texts[i].t > 1.2) texts.splice(i, 1); } if (ann) { ann.t -= dt; if (ann.t <= 0) ann = null; }
      if (S.mode === 'title') {
        if (!U) { U = newUFO(); } S.up = S.up.pow === undefined ? { pow: 0, wid: 0, bat: 0, eng: 0, hull: 0, shd: 0 } : S.up; U.x = Math.sin(S.t * 0.6) * 40; U.z = 190; U.beam = true; U.beamK = 1; U.t = S.t; S.cam = 0;
        if (!E.length || E[0].gone) { E = [mk('cow', U.x, 190)]; E[0].d = KD.cow; } const e = E[0]; e.x = U.x; e.lift = (S.t % 3.2) / 2.6; e.moving = false; if (e.lift > 1) e.lift = 0; if (!N) N = { time: 60, combo: 0 };
        if (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.play || {}) || (S.auto && S.t > 0.3)) { audio.unlock(); audio.sfx('click'); E = []; N = null; startRun(); }
      } else if (S.mode === 'intro' || S.mode === 'play') { updateNight(dt); if (S.mode === 'intro' && N.phase !== 'intro') S.mode = 'play'; }
      else if (S.mode === 'results') {
        if (S.auto) botShop();
        if (input.pressed('Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6')) for (let i = 0; i < 6; i++) if (input.pressed('Digit' + (i + 1))) buy(i);
        for (let i = 0; i < UPG.length; i++) if (S.btn['u' + i] && PG.ui.clicked(game, S.btn['u' + i])) buy(i);
        if (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.next || {}) || S.auto) { audio.sfx('click'); S.night++; startNight(); }
      } else if (S.mode === 'over') { S.endT += dt; if (S.endT > 0.8 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.again || {}) || S.auto)) { audio.sfx('click'); startRun(); } }
    },
    draw(c) { drawWorld(c); }, drawUI(c) { drawUI(c); }
  };

  /* ---------- drawing: entities ---------- */
  const OUT = '#1b1730';
  function el(c, x, y, rx, ry, fill, rot) { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU); c.fill(); c.stroke(); }
  function drawCow(c, x, y, u, e) {
    const t = S.t, l = e.lift > 0.02, mv = e.moving && !l, gold = e.k === 'gold', body = gold ? '#ffd23f' : '#ffffff', patch = gold ? '#e09b00' : '#2a2a3a';
    c.save(); c.translate(x, y); c.scale(e.dir * u, u); if (l) c.rotate(Math.sin(t * 6 + e.ph) * 0.14); c.lineWidth = 2.4; c.strokeStyle = OUT; c.lineJoin = 'round';
    const leg = (lx, ph, col) => { const sw = l ? Math.sin(t * 12 + ph) * 0.6 : mv ? Math.sin(t * 9 + ph) * 0.45 : 0; c.save(); c.translate(lx, -16); c.rotate(sw); c.fillStyle = col; c.beginPath(); c.rect(-3.5, 0, 7, 17); c.fill(); c.stroke(); c.fillStyle = '#3b2a2a'; c.fillRect(-3.5, 13, 7, 4); c.restore(); };
    leg(-14, 0, gold ? '#d6a21d' : '#c9c9d8'); leg(12, 2, gold ? '#d6a21d' : '#c9c9d8');
    c.beginPath(); c.moveTo(-25, -32); c.quadraticCurveTo(-34, -30 + Math.sin(t * 5 + e.ph) * 4, -32, -18); c.stroke(); el(c, -32, -17, 3, 4, '#2a2a3a');
    el(c, 0, -28, 26, 15, body); c.save(); c.beginPath(); c.ellipse(0, -28, 26, 15, 0, 0, TAU); c.clip(); c.fillStyle = patch; c.beginPath(); c.ellipse(-9, -33, 9, 7, 0.4, 0, TAU); c.fill(); c.beginPath(); c.ellipse(11, -21, 8, 6, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(0,0,40,0.18)'; c.fillRect(-30, -22, 60, 12); c.restore();
    leg(-6, 1, gold ? '#ffe27a' : '#fff'); leg(18, 3, gold ? '#ffe27a' : '#fff');
    el(c, 2, -14, 7, 4, '#ff9ebd');
    c.save(); c.translate(27, -33 + (mv ? 0 : Math.sin(t * 2 + e.ph) * 1.5)); el(c, 0, 0, 11, 9, body); el(c, 7, 3, 6, 5, '#ffb3cc'); c.fillStyle = OUT; c.beginPath(); c.arc(8, 3, 1, 0, TAU); c.fill(); c.beginPath(); c.arc(11, 3, 1, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(-1, -3, l ? 3.6 : 2.6, 0, TAU); c.fill(); c.stroke(); c.fillStyle = OUT; c.beginPath(); c.arc(-0.3, -3, l ? 1.8 : 1.3, 0, TAU); c.fill();
    c.fillStyle = '#f2e2b3'; c.beginPath(); c.moveTo(-5, -7); c.lineTo(-8, -15); c.lineTo(-1, -9); c.fill(); c.stroke(); el(c, -9, -3, 5, 3, body, -0.5);
    if (l) { c.fillStyle = OUT; c.beginPath(); c.ellipse(9, 8, 2.5, 3, 0, 0, TAU); c.fill(); }
    c.restore(); c.restore();
  }
  function drawSheep(c, x, y, u, e) {
    const t = S.t, l = e.lift > 0.02; c.save(); c.translate(x, y); c.scale(e.dir * u, u); c.lineWidth = 2.2; c.strokeStyle = OUT; c.lineJoin = 'round';
    for (const lx of [-9, 8]) { c.fillStyle = '#3a3a4a'; c.fillRect(lx - 2, -14 + (l ? Math.sin(t * 12 + lx) * 2 : 0), 4, 14); }
    for (const p of [[-11, -22, 11], [10, -22, 11], [0, -30, 12], [-4, -20, 12], [6, -18, 10]]) el(c, p[0], p[1], p[2], p[2] * 0.9, '#f7f4ff');
    el(c, 20, -25, 7, 7, '#3a3a4a'); c.fillStyle = '#fff'; c.beginPath(); c.arc(22, -27, 2, 0, TAU); c.fill(); c.fillStyle = OUT; c.beginPath(); c.arc(22.5, -27, 1, 0, TAU); c.fill(); c.restore();
  }
  function drawChicken(c, x, y, u, e) {
    const t = S.t, l = e.lift > 0.02; c.save(); c.translate(x, y); c.scale(e.dir * u, u); c.lineWidth = 2.4; c.strokeStyle = OUT; c.lineJoin = 'round'; if (l) c.rotate(Math.sin(t * 20) * 0.3);
    c.strokeStyle = '#d98324'; c.beginPath(); c.moveTo(-3, -12); c.lineTo(-3 + Math.sin(t * 14 + e.ph) * 3, 0); c.moveTo(4, -12); c.lineTo(4 - Math.sin(t * 14 + e.ph) * 3, 0); c.stroke(); c.strokeStyle = OUT;
    el(c, 0, -20, 14, 11, '#fff'); el(c, -6, -20, 7, 5, '#e9e9f5', 0.3); el(c, 12, -30, 6.5, 6.5, '#fff'); c.fillStyle = '#ff4d6d'; c.beginPath(); c.arc(11, -37, 3, 0, TAU); c.arc(14, -36, 2.5, 0, TAU); c.fill(); c.fillStyle = '#ffb703'; c.beginPath(); c.moveTo(17, -31); c.lineTo(23, -29); c.lineTo(17, -27); c.fill(); c.stroke();
    c.fillStyle = OUT; c.beginPath(); c.arc(13, -32, 1.2, 0, TAU); c.fill(); c.restore();
  }
  function drawDog(c, x, y, u, e) {
    const t = S.t; c.save(); c.translate(x, y); c.scale(e.dir * u, u); c.lineWidth = 2.4; c.strokeStyle = OUT; c.lineJoin = 'round';
    for (const lx of [-12, -5, 8, 14]) { c.fillStyle = '#7a4a24'; c.fillRect(lx - 2.5, -12, 5, 12 + (e.moving ? Math.sin(t * 16 + lx) * 2 : 0)); }
    c.beginPath(); c.moveTo(-18, -22); c.quadraticCurveTo(-30, -30 + Math.sin(t * 18) * 6, -26, -36); c.stroke(); el(c, 0, -20, 19, 10, '#a86a35'); el(c, 20, -28, 9, 8, '#b97a40'); el(c, 28, -26, 5, 4, '#e8c9a0'); el(c, 14, -36, 4, 7, '#6b3d1a', 0.4);
    c.fillStyle = OUT; c.beginPath(); c.arc(21, -30, 1.5, 0, TAU); c.arc(31, -27, 2, 0, TAU); c.fill(); c.restore();
  }
  function drawFarmer(c, x, y, u, e) {
    const t = S.t, l = e.lift > 0.02, aim = e.st === 'aim', f = e.dir; c.save(); c.translate(x, y); c.scale(u, u); c.lineWidth = 2.4; c.strokeStyle = OUT; c.lineJoin = 'round';
    const w = e.moving && !l ? Math.sin(t * 9 + e.ph) * 5 : 0; if (l) c.rotate(Math.sin(t * 7) * 0.15);
    c.fillStyle = '#2f4f9a'; c.fillRect(-9 + w * 0.3, -24, 8, 24); c.strokeRect(-9 + w * 0.3, -24, 8, 24); c.fillRect(1 - w * 0.3, -24, 8, 24); c.strokeRect(1 - w * 0.3, -24, 8, 24); c.fillStyle = '#4a3320'; c.fillRect(-10 + w * 0.3, -4, 10, 5); c.fillRect(1 - w * 0.3, -4, 10, 5);
    c.fillStyle = '#c0392b'; c.fillRect(-12, -52, 24, 30); c.strokeRect(-12, -52, 24, 30); c.fillStyle = '#3f6fd1'; c.fillRect(-9, -42, 18, 22); c.strokeRect(-9, -42, 18, 22); c.fillStyle = '#ffd23f'; c.fillRect(-6, -52, 3, 12); c.fillRect(3, -52, 3, 12);
    el(c, 0, -62, 9, 9, '#f2c6a0'); c.fillStyle = OUT; c.beginPath(); c.arc(-3.5 + f * 1.5, -63, 1.4, 0, TAU); c.arc(3.5 + f * 1.5, -63, 1.4, 0, TAU); c.fill(); c.strokeStyle = '#c4672f'; c.lineWidth = 2; c.beginPath(); c.arc(0, -59, 5, 0.2, Math.PI - 0.2); c.stroke(); c.strokeStyle = OUT; c.lineWidth = 2.4;
    if (l) { c.fillStyle = OUT; c.beginPath(); c.ellipse(0, -58, 3, 4, 0, 0, TAU); c.fill(); }
    el(c, 0, -70, 16, 4.5, '#e8c46a'); c.fillStyle = '#e8c46a'; c.beginPath(); c.ellipse(0, -73, 9, 6, 0, Math.PI, 0); c.fill(); c.stroke();
    const dx = U.x - e.x, ang = aim ? Math.atan2(-(A * 0.5 + 10), Math.abs(dx) + 30) * 0.6 : 0.15; c.save(); c.translate(0, -44); if (l) c.rotate(Math.sin(t * 9) * 0.9); else c.scale(f, 1); c.rotate(-ang * (l ? 0 : 1)); if (!l) { c.fillStyle = '#5a3b22'; c.fillRect(2, -3, 30, 5); c.strokeRect(2, -3, 30, 5); c.fillStyle = '#444'; c.fillRect(30, -2.5, 12, 3.5); c.fillStyle = '#c0392b'; c.fillRect(-2, -3, 8, 7); } else { c.fillStyle = '#c0392b'; c.fillRect(0, -3, 16, 6); } c.restore(); c.restore();
  }
  function drawTractor(c, x, y, u, e) {
    const t = S.t; c.save(); c.translate(x, y); c.scale(e.dir * u, u); c.lineWidth = 2.6; c.strokeStyle = OUT; c.lineJoin = 'round'; if (e.lift > 0.02) c.rotate(Math.sin(t * 6) * 0.1);
    c.fillStyle = '#d63a2f'; c.beginPath(); c.rect(-8, -34, 38, 18); c.fill(); c.stroke(); c.fillStyle = '#e85a4f'; c.fillRect(-4, -30, 28, 5); c.fillStyle = '#c0392b'; c.beginPath(); c.rect(-26, -50, 26, 34); c.fill(); c.stroke(); c.fillStyle = '#8ecae6'; c.fillRect(-23, -47, 20, 15); c.strokeRect(-23, -47, 20, 15);
    c.fillStyle = '#333'; c.fillRect(24, -46, 4, 14); el(c, 26, -50 - ((t * 20 + e.ph * 5) % 12), 3 + ((t * 20) % 12) * 0.3, 2.5, 'rgba(200,200,220,0.5)');
    for (const w of [[-14, -16, 17, 1], [24, -9, 10, 2]]) { el(c, w[0], w[1], w[2], w[2], '#222'); c.fillStyle = '#8b8fa8'; c.beginPath(); c.arc(w[0], w[1], w[2] * 0.5, 0, TAU); c.fill(); c.stroke(); c.save(); c.translate(w[0], w[1]); c.rotate(t * 5 * e.dir * (e.moving ? 1 : 0)); c.fillStyle = '#555'; c.fillRect(-1.5, -w[2] * 0.5, 3, w[2]); c.restore(); }
    c.restore();
  }
  function drawJeep(c, x, y, u, e) {
    const t = S.t; c.save(); c.translate(x, y); c.scale(e.dir * u, u); c.lineWidth = 2.6; c.strokeStyle = OUT; c.lineJoin = 'round';
    c.fillStyle = '#5b7a3a'; c.beginPath(); c.roundRect ? c.roundRect(-34, -34, 68, 20, 5) : c.rect(-34, -34, 68, 20); c.fill(); c.stroke(); c.fillStyle = '#6b8c44'; c.fillRect(-20, -46, 30, 13); c.strokeRect(-20, -46, 30, 13); c.fillStyle = '#8ecae6'; c.fillRect(-16, -43, 22, 8);
    c.fillStyle = '#ffe066'; c.font = 'bold 12px sans-serif'; c.textAlign = 'center'; c.fillText('★', 18, -22); c.fillStyle = '#444'; c.fillRect(2, -58, 3, 14); c.fillRect(-8, -60, 18, 4); c.fillStyle = '#6a6a7a'; c.fillRect(26, -26, 14, 4);
    for (const wx of [-21, 21]) { el(c, wx, -12, 9, 9, '#222'); c.fillStyle = '#9aa'; c.beginPath(); c.arc(wx, -12, 4, 0, TAU); c.fill(); } c.restore();
  }
  function drawCombine(c, x, y, u, e) {
    const t = S.t, aim = e.st === 'aim'; c.save(); c.translate(x, y); c.scale(u * (aim ? 1 + Math.sin(t * 40) * 0.01 : 1), u); c.lineWidth = 2.2; c.strokeStyle = OUT; c.lineJoin = 'round';
    c.fillStyle = '#3aa655'; c.beginPath(); c.rect(-34, -42, 66, 26); c.fill(); c.stroke(); c.fillStyle = '#ffd23f'; c.fillRect(-34, -22, 66, 6); c.fillStyle = '#2d8a45'; c.fillRect(-10, -50, 36, 8); c.strokeRect(-10, -50, 36, 8);
    c.fillStyle = '#ffd23f'; c.beginPath(); c.rect(-18, -68, 28, 20); c.fill(); c.stroke(); c.fillStyle = '#8ecae6'; c.fillRect(-15, -65, 22, 14); el(c, -4, -58, 5, 5, '#f2c6a0'); c.fillStyle = '#c0392b'; c.fillRect(-9, -64, 10, 4);
    c.fillStyle = '#d9b800'; c.fillRect(-52, -30, 20, 14); c.strokeRect(-52, -30, 20, 14);
    c.save(); c.translate(-48, -22); for (let i = 0; i < 5; i++) { const a = t * 8 + i * TAU / 5; c.fillStyle = i % 2 ? '#ff6b6b' : '#fff'; c.fillRect(-3 + Math.cos(a) * 6, -16 + Math.sin(a) * 16, 6, 5); } c.restore();
    el(c, 14, -10, 14, 14, '#222'); el(c, -20, -8, 10, 10, '#222'); c.fillStyle = '#9aa'; c.beginPath(); c.arc(14, -10, 6, 0, TAU); c.fill(); c.restore();
  }
  function drawEnt(c, e, x, y, u) {
    switch (e.k) { case 'cow': case 'gold': drawCow(c, x, y, u, e); break; case 'sheep': drawSheep(c, x, y, u, e); break; case 'chicken': drawChicken(c, x, y, u, e); break; case 'dog': drawDog(c, x, y, u, e); break; case 'farmer': drawFarmer(c, x, y, u, e); break; case 'tractor': drawTractor(c, x, y, u, e); break; case 'jeep': drawJeep(c, x, y, u, e); break; case 'combine': drawCombine(c, x, y, u, e); break; }
  }
  function drawUFO(c, x, y, s, tilt, flash) {
    const t = S.t; c.save(); c.translate(x, y); c.rotate(tilt * 0.35); c.scale(s * 1.25, s * 1.25); c.lineWidth = 2.6; c.strokeStyle = OUT; c.lineJoin = 'round';
    if (flash) c.globalAlpha = 0.45 + 0.4 * Math.sin(t * 50);
    const dg = c.createRadialGradient(-6, -26, 2, 0, -18, 24); dg.addColorStop(0, 'rgba(210,255,255,0.95)'); dg.addColorStop(1, 'rgba(110,200,230,0.8)'); c.fillStyle = dg; c.beginPath(); c.ellipse(0, -10, 21, 21, 0, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
    el(c, 0, -14, 7, 8, '#6fe07a'); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-3, -15, 2.4, 3.4, 0.3, 0, TAU); c.ellipse(3, -15, 2.4, 3.4, -0.3, 0, TAU); c.fill(); c.fillStyle = OUT; c.beginPath(); c.arc(-2.6, -14.5, 1.1, 0, TAU); c.arc(3.4, -14.5, 1.1, 0, TAU); c.fill(); c.strokeStyle = '#6fe07a'; c.beginPath(); c.moveTo(0, -22); c.lineTo(Math.sin(t * 6) * 3, -30); c.stroke(); el(c, Math.sin(t * 6) * 3, -31, 2.2, 2.2, '#ff4d9a'); c.strokeStyle = OUT;
    const bg = c.createLinearGradient(0, -6, 0, 12); bg.addColorStop(0, '#d7dcf0'); bg.addColorStop(0.5, '#8c93b8'); bg.addColorStop(1, '#4d5380'); c.fillStyle = bg; c.beginPath(); c.ellipse(0, 0, 50, 13, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#5a6196'; c.beginPath(); c.ellipse(0, 6, 26, 7, 0, 0, Math.PI); c.fill(); c.stroke();
    for (let i = 0; i < 7; i++) { const a = i / 6 * Math.PI, lx = -Math.cos(a) * 38, ly = Math.sin(a) * 6 + 1, on = Math.floor(t * 8 + i) % 3 === 0; c.fillStyle = on ? '#ffe066' : '#c28a2a'; c.beginPath(); c.arc(lx, ly, 2.6, 0, TAU); c.fill(); }
    c.restore();
  }

  /* ---------- drawing: world ---------- */
  function hill(c, base, amp, freq, ph, off, col) { c.fillStyle = col; c.beginPath(); c.moveTo(0, HOR + 4); for (let x = 0; x <= W; x += 16) c.lineTo(x, base - (Math.sin((x + off) * freq + ph) * amp + Math.sin((x + off) * freq * 2.7 + ph) * amp * 0.4)); c.lineTo(W, HOR + 4); c.closePath(); c.fill(); }
  function drawSky(c) {
    const t = S.t, cx = camX(); let g = c.createLinearGradient(0, 0, 0, HOR + 10); g.addColorStop(0, '#04061a'); g.addColorStop(0.55, '#1a1350'); g.addColorStop(1, '#7a3585'); c.fillStyle = g; c.fillRect(0, 0, W, HOR + 10);
    for (const s of stars) { c.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + s.ph)); c.fillStyle = '#fff'; c.fillRect(((s.x - cx * 0.02) % W + W) % W, s.y, s.r, s.r); } c.globalAlpha = 1;
    const mx = 770 - cx * 0.03; g = c.createRadialGradient(mx, 82, 20, mx, 82, 120); g.addColorStop(0, 'rgba(255,245,200,0.5)'); g.addColorStop(1, 'rgba(255,245,200,0)'); c.fillStyle = g; c.fillRect(mx - 130, -50, 260, 260);
    c.fillStyle = '#fff4cf'; c.beginPath(); c.arc(mx, 82, 44, 0, TAU); c.fill(); c.fillStyle = 'rgba(200,180,140,0.45)'; for (const q of [[-12, -10, 9], [14, 8, 12], [-6, 18, 6], [16, -18, 5]]) { c.beginPath(); c.arc(mx + q[0], 82 + q[1], q[2], 0, TAU); c.fill(); }
    hill(c, HOR - 8, 22, 0.006, 1, cx * 0.05, '#2a1d5c'); hill(c, HOR + 2, 14, 0.01, 3, cx * 0.12, '#1b1347');
    const bx = 170 - cx * 0.12; c.fillStyle = '#2b1236'; c.fillRect(bx, HOR - 30, 64, 32); c.beginPath(); c.moveTo(bx - 6, HOR - 30); c.lineTo(bx + 32, HOR - 56); c.lineTo(bx + 70, HOR - 30); c.fill(); c.fillRect(bx + 72, HOR - 54, 18, 56); c.beginPath(); c.arc(bx + 81, HOR - 54, 9, Math.PI, 0); c.fill(); c.fillStyle = '#ffd166'; c.fillRect(bx + 22, HOR - 20, 12, 18);
    const wx = 640 - cx * 0.12; c.fillStyle = '#2b1236'; c.beginPath(); c.moveTo(wx - 8, HOR + 2); c.lineTo(wx - 3, HOR - 50); c.lineTo(wx + 3, HOR - 50); c.lineTo(wx + 8, HOR + 2); c.fill(); c.save(); c.translate(wx, HOR - 50); c.rotate(t * 0.8); c.fillStyle = '#3b1b4a'; for (let i = 0; i < 4; i++) { c.rotate(TAU / 4); c.fillRect(-2, -34, 4, 34); c.fillRect(-9, -34, 11, 12); } c.restore();
  }
  function drawGround(c) {
    const cx = camX(); let g = c.createLinearGradient(0, HOR, 0, H); g.addColorStop(0, '#3a3a78'); g.addColorStop(0.18, '#23584a'); g.addColorStop(1, '#0d2a20'); c.fillStyle = g; c.fillRect(0, HOR, W, H - HOR);
    c.lineWidth = 2; for (let k = -30; k <= 30; k++) { const xw = k * 62, x0 = W / 2 + (xw - cx) * 0.4, x1 = W / 2 + (xw - cx) * 1.0, sl = (x1 - x0) / (505 - HOR); c.strokeStyle = k % 2 ? 'rgba(10,40,30,0.5)' : 'rgba(80,140,90,0.18)'; c.beginPath(); c.moveTo(x0, HOR); c.lineTo(x0 + sl * (H - HOR), H); c.stroke(); }
    c.lineWidth = 1; c.strokeStyle = 'rgba(10,30,24,0.12)'; for (let z = 0; z <= ZMAX; z += 25) { c.beginPath(); c.moveTo(0, sy(z)); c.lineTo(W, sy(z)); c.stroke(); }
    const fs = sc(4); c.strokeStyle = '#3a2a4a'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, sy(4) - 10 * fs); c.lineTo(W, sy(4) - 10 * fs); c.moveTo(0, sy(4) - 18 * fs); c.lineTo(W, sy(4) - 18 * fs); c.stroke(); c.lineWidth = 3; for (let k = -16; k <= 16; k++) { const x = sx(k * 70, 4); c.beginPath(); c.moveTo(x, sy(4)); c.lineTo(x, sy(4) - 24 * fs); c.stroke(); }
    g = c.createLinearGradient(0, HOR - 6, 0, HOR + 90); g.addColorStop(0, 'rgba(150,90,190,0.45)'); g.addColorStop(1, 'rgba(150,90,190,0)'); c.fillStyle = g; c.fillRect(0, HOR - 6, W, 96);
  }
  function drawBeam(c, ux, uy, ugy, s) {
    const R = upv.wid(), rx = R * s, ry = rx * 0.42, k = U.beamK; if (k < 0.02) return; const t = S.t, tw = 12 * s; c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = k * (U.heat ? 0.5 : 1);
    let g = c.createLinearGradient(0, uy, 0, ugy); g.addColorStop(0, 'rgba(120,255,200,0.75)'); g.addColorStop(1, 'rgba(90,200,255,0.28)'); c.fillStyle = g; c.beginPath(); c.moveTo(ux - tw, uy + 8 * s); c.lineTo(ux - rx, ugy); c.ellipse(ux, ugy, rx, ry, 0, Math.PI, 0, true); c.lineTo(ux + tw, uy + 8 * s); c.closePath(); c.fill();
    g = c.createRadialGradient(ux, ugy, 2, ux, ugy, rx); g.addColorStop(0, 'rgba(200,255,240,0.7)'); g.addColorStop(1, 'rgba(120,255,220,0.15)'); c.fillStyle = g; c.beginPath(); c.ellipse(ux, ugy, rx, ry, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(220,255,250,0.8)'; c.lineWidth = 2; c.stroke();
    for (let i = 0; i < 5; i++) { const f = ((t * 1.1 + i / 5) % 1), yy = ugy + (uy - ugy) * f, r2 = rx + (tw - rx) * f; c.strokeStyle = 'rgba(210,255,250,' + (0.55 * (1 - f)) + ')'; c.lineWidth = 1.6; c.beginPath(); c.ellipse(ux, yy, r2, r2 * 0.42, 0, 0, TAU); c.stroke(); }
    c.restore();
  }
  function drawWorld(c) {
    c.save(); const sh = fx.offset ? fx.offset() : null; drawSky(c); drawGround(c);
    if (!U) { c.restore(); return; }
    const us = sc(U.z), ugy = sy(U.z), ux = sx(U.x, U.z), crash = U.crash || 0, uyy = ugy - A * us - Math.sin(S.t * 3) * 3 * us + crash * crash * 200 * us;
    c.fillStyle = 'rgba(0,0,0,0.38)'; c.beginPath(); c.ellipse(ux, ugy, 44 * us * (1 - crash * 0.2), 11 * us, 0, 0, TAU); c.fill();
    const list = E.filter((e) => !e.gone).sort((a, b) => a.z - b.z);
    for (const e of list) { if (e.cap) continue; const s = sc(e.z), u = s * e.d.s, gx = sx(e.x, e.z), gy = sy(e.z); c.fillStyle = 'rgba(0,0,0,' + 0.38 * (1 - e.lift * 0.6) + ')'; c.beginPath(); c.ellipse(gx, gy, 24 * u * (1 - e.lift * 0.4), 7 * u, 0, 0, TAU); c.fill(); }
    if (U.beamK > 0.02) drawBeam(c, ux, uyy, ugy, us);
    for (const e of list) {
      const s = sc(e.z), u = s * e.d.s, gx = sx(e.x, e.z), gy = sy(e.z); let x = gx, y = gy - e.lift * A * s * 0.9;
      if (e.cap) { const k = Math.min(1, e.cap); x = gx + (ux - gx) * k; y = (gy - A * s * 0.9) + (uyy - (gy - A * s * 0.9)) * k; drawEnt(c, e, x, y, u * (1 - k * 0.85)); continue; }
      drawEnt(c, e, x, y, u);
      if (e.k === 'farmer' && e.st === 'aim') { const p = Math.min(1, 1 - e.aim / 0.9), ax = ux, ay = uyy; c.save(); c.strokeStyle = 'rgba(255,60,60,' + (0.25 + 0.5 * p) + ')'; c.lineWidth = 1 + 2 * p; c.setLineDash([8, 6]); c.beginPath(); c.moveTo(gx, gy - 46 * s); c.lineTo(ax, ay); c.stroke(); c.restore(); PG.ui.text(c, '!', gx, gy - 96 * s, { size: 30 * s + 8, color: '#ff4d4d', stroke: '#2a0000' }); }
      if (e.k === 'combine' && e.st === 'aim') PG.ui.text(c, '!!!', gx, gy - 130 * s, { size: 36, color: '#ff4d4d', stroke: '#2a0000' });
      if (e.lift > 0.03 && e.lift < 1) { c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(gx - 20, y - 78 * u - 4, 40, 5); c.fillStyle = e.lift > 0.66 ? '#9bf6a0' : '#ffe066'; c.fillRect(gx - 19, y - 78 * u - 3, 38 * e.lift, 3); }
    }
    for (const b of B) { const s = sc(b.z), x = sx(b.x, b.z), y = sy(b.z) - b.y * s; if (b.k === 'm') { c.save(); c.translate(x, y); c.rotate(Math.atan2(-b.vy * s + 0.001, b.vx * s)); c.fillStyle = '#e8e8f2'; c.fillRect(-9 * s - 2, -3 * s - 1, 18 * s + 4, 6 * s + 2); c.fillStyle = '#ff3b3b'; c.fillRect(7 * s, -3 * s - 1, 5 * s + 2, 6 * s + 2); c.fillStyle = '#ffb703'; c.fillRect(-14 * s - 2, -2 * s, 6 * s, 4 * s); c.restore(); } else { c.fillStyle = 'rgba(255,220,120,0.35)'; c.beginPath(); c.arc(x, y, 9 * s + 2, 0, TAU); c.fill(); c.fillStyle = '#fff3b0'; c.beginPath(); c.arc(x, y, 3.8 * s + 1, 0, TAU); c.fill(); } }
    if (!(crash > 0.9)) { drawUFO(c, ux, uyy, Math.max(us, 0.68), U.tilt + crash * 2, U.iframes > 0 && N && N.phase === 'play'); if (U.shield > 0 && !crash) { c.strokeStyle = 'rgba(140,210,255,' + (0.5 + 0.2 * Math.sin(S.t * 6)) + ')'; c.lineWidth = 3; for (let i = 0; i < U.shield; i++) { c.beginPath(); c.ellipse(ux, uyy - 4 * us, (66 + i * 9) * Math.max(us, 0.68), (34 + i * 6) * Math.max(us, 0.68), 0, 0, TAU); c.stroke(); } } }
    for (const q of parts) { c.globalAlpha = Math.max(0, 1 - q.life / q.max); c.fillStyle = q.col; c.beginPath(); c.arc(q.x, q.y, q.r, 0, TAU); c.fill(); } c.globalAlpha = 1;
    if (U.beam && U.beamK > 0.5 && game.frame % 3 === 0) parts.push({ x: ux + rand(-upv.wid(), upv.wid()) * us * 0.8, y: ugy + rand(-6, 6) * us, vx: rand(-8, 8), vy: -rand(60, 180), g: 0, life: 0, max: 0.7, col: '#c9fff2', r: rand(1, 2.4) });
    const ds = (1 - Math.min(1, (U.hull || 100) / 35)); c.restore();
    if (S.mode !== 'title' && ds > 0 && U.hull > 0) { const g = c.createRadialGradient(W / 2, H / 2, 260, W / 2, H / 2, 560); g.addColorStop(0, 'rgba(255,0,40,0)'); g.addColorStop(1, 'rgba(255,0,40,' + (0.25 + 0.2 * Math.sin(S.t * 8)) * ds + ')'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  }

  /* ---------- drawing: UI ---------- */
  function bar(c, x, y, w, h, k, col, label) { c.fillStyle = 'rgba(8,6,30,0.7)'; c.fillRect(x - 2, y - 2, w + 4, h + 4); c.fillStyle = col; c.fillRect(x, y, w * clamp(k, 0, 1), h); c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(x, y, w * clamp(k, 0, 1), h * 0.4); if (label) PG.ui.text(c, label, x + 6, y + h / 2, { size: 11, align: 'left', color: '#fff', stroke: '#000' }); }
  function drawHUD(c) {
    bar(c, 20, 18, 220, 16, U.hull / upv.hull(), U.hull / upv.hull() > 0.35 ? '#5ee07a' : '#ff5d5d', 'HULL ' + Math.ceil(U.hull)); bar(c, 20, 42, 220, 12, U.en / upv.bat(), U.heat ? ((Math.floor(S.t * 8) % 2) ? '#ff9f1c' : '#a35a00') : '#4cc9f0', U.heat ? 'OVERHEAT' : 'BEAM');
    for (let i = 0; i < U.shield; i++) { c.fillStyle = '#8ecae6'; c.beginPath(); c.arc(30 + i * 20, 70, 7, 0, TAU); c.fill(); c.strokeStyle = '#1b3a5c'; c.lineWidth = 2; c.stroke(); }
    PG.ui.text(c, 'NIGHT ' + S.night, W / 2, 20, { size: 18, color: '#d9c8ff', stroke: '#14062b' }); PG.ui.text(c, Math.ceil(N.time) + 's', W / 2, 48, { size: 34, color: N.time < 10 ? '#ff6b6b' : '#fff', stroke: '#14062b' });
    const qk = clamp(N.qdone / N.quota, 0, 1); bar(c, W / 2 - 100, 72, 200, 14, qk, N.qmet ? '#ffd23f' : '#9b5de5'); PG.ui.text(c, (N.qmet ? 'QUOTA MET ' : 'COWS ') + Math.min(N.qdone, 99) + '/' + N.quota, W / 2, 80, { size: 12, color: '#fff', stroke: '#000' });
    PG.ui.text(c, S.score.toLocaleString(), W - 20, 22, { size: 28, align: 'right', color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, 'BEST ' + Math.max(S.hi, S.score).toLocaleString() + '   MOOLAH $' + S.moolah, W - 20, 48, { size: 12, align: 'right', color: '#d9c8ff', stroke: '#14062b' });
    if (N.combo > 1) PG.ui.text(c, 'COMBO x' + Math.min(3, 1 + 0.25 * (N.combo - 1)).toFixed(2).replace(/0$/, ''), 20, 104, { size: 22, align: 'left', color: '#ffb703', stroke: '#3b2200' });
    if (N.qmet && N.phase === 'play') PG.ui.text(c, 'ENTER: leave early (+8/s)', W / 2, 104, { size: 13, color: '#9bf6a0', stroke: '#10331a', alpha: 0.7 + 0.3 * Math.sin(S.t * 5) });
    if (S.night === 1 && N.t < 12) PG.ui.text(c, 'WASD / arrows / mouse: fly      SPACE / click: tractor beam', W / 2, H - 16, { size: 14, color: '#fff', stroke: '#000', alpha: 0.85 });
  }
  function drawTitle(c) {
    c.fillStyle = 'rgba(8,4,30,0.3)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'COW', W / 2 - 150, 92, { size: 100, color: '#ffffff', stroke: '#1b1730', shadow: 'rgba(0,0,0,0.5)', rotate: -0.04 + Math.sin(S.t * 1.4) * 0.012 });
    PG.ui.text(c, 'SNATCHERS', W / 2 + 70, 100, { size: 84, color: '#6fe07a', stroke: '#0e3a1c', shadow: 'rgba(0,0,0,0.5)', rotate: 0.03 + Math.sin(S.t * 1.2) * 0.01 });
    PG.ui.text(c, 'Beam up the herd. Dodge the farmers. Be home before sunrise.', W / 2, 148, { size: 17, color: '#e6d9ff', stroke: '#14062b' });
    const b = { x: W / 2 - 150, y: 448, w: 300, h: 62, label: 'ABDUCT!', color: '#2fbf71', size: 30 }; S.btn.play = b; PG.ui.button(game, c, b); PG.ui.text(c, 'BEST ' + S.hi.toLocaleString(), W - 20, 24, { size: 16, align: 'right', color: '#ffe066', stroke: '#3b2200' });
  }
  function drawIntro(c) {
    const k = Math.min(1, N.pt * 3); c.fillStyle = 'rgba(6,3,24,' + 0.55 * k + ')'; c.fillRect(0, 0, W, H); c.globalAlpha = k;
    PG.ui.text(c, 'NIGHT ' + S.night, W / 2, 150, { size: 80, color: '#ffe066', stroke: '#3b2200', shadow: 'rgba(0,0,0,0.5)' }); PG.ui.text(c, NIGHTS[(S.night - 1) % NIGHTS.length], W / 2, 214, { size: 20, color: '#e6d9ff', stroke: '#14062b' });
    PG.ui.text(c, 'QUOTA: ' + N.quota + ' cows' + (S.night % 5 === 0 ? '   (the Combine counts as 8!)' : ''), W / 2, 270, { size: 26, color: '#9bf6a0', stroke: '#10331a' }); PG.ui.text(c, N.time + ' seconds on the clock', W / 2, 304, { size: 18, color: '#fff', stroke: '#000' }); c.globalAlpha = 1;
  }
  function drawResults(c) {
    S.btn = {}; c.fillStyle = 'rgba(8,4,30,0.88)'; c.fillRect(0, 0, W, H); PG.ui.panel(c, 50, 24, 860, 492, { color: 'rgba(30,14,64,0.97)', stroke: '#6fe07a', lineWidth: 4 });
    PG.ui.text(c, 'NIGHT ' + S.night + ' COMPLETE', W / 2, 62, { size: 40, color: '#9bf6a0', stroke: '#10331a' });
    PG.ui.text(c, 'Abducted ' + N.caught + '   |   Hull damage ' + Math.round(N.dmg) + '   |   Early liftoff +' + (N.earlyPts || 0) + '   |   Night bonus $' + N.bonus, W / 2, 104, { size: 15, color: '#d9c8ff' });
    PG.ui.text(c, 'SCORE ' + S.score.toLocaleString() + '      MOOLAH $' + S.moolah, W / 2, 146, { size: 30, color: '#ffe066', stroke: '#3b2200' });
    PG.ui.text(c, 'UPGRADE THE SAUCER   (click or press 1-6)', W / 2, 186, { size: 14, color: '#bda8e8' });
    for (let i = 0; i < UPG.length; i++) {
      const u = UPG[i], lv = S.up[u.k], max = u.cost.length, cost = lv < max ? u.cost[lv] : 0, can = lv < max && S.moolah >= cost, col = i % 3, row = (i / 3) | 0, b = { x: 73 + col * 276, y: 204 + row * 98, w: 262, h: 86 }; S.btn['u' + i] = b;
      PG.ui.panel(c, b.x, b.y, b.w, b.h, { color: can ? 'rgba(52,32,100,0.98)' : 'rgba(30,20,60,0.95)', stroke: can ? '#9bf6a0' : '#4a3a7a', lineWidth: can ? 3 : 2 });
      PG.ui.text(c, (i + 1) + '. ' + u.name, b.x + 12, b.y + 22, { size: 18, align: 'left', color: '#fff', stroke: '#14062b' }); PG.ui.text(c, u.desc, b.x + 12, b.y + 44, { size: 12, align: 'left', color: '#c9b8ee' });
      for (let p = 0; p < max; p++) { c.fillStyle = p < lv ? '#6fe07a' : '#3a2a66'; c.fillRect(b.x + 12 + p * 18, b.y + 58, 14, 10); }
      PG.ui.text(c, lv >= max ? 'MAX' : '$' + cost, b.x + b.w - 12, b.y + 24, { size: 22, align: 'right', color: lv >= max ? '#9bf6a0' : can ? '#ffe066' : '#8a7aa8', stroke: '#14062b' });
    }
    const nb = { x: W / 2 - 140, y: 420, w: 280, h: 62, label: 'NIGHT ' + (S.night + 1) + ' >', color: '#2fbf71', size: 28 }; S.btn.next = nb; PG.ui.button(game, c, nb); PG.ui.text(c, 'Hull repaired +40% free', W / 2, 500, { size: 12, color: '#bda8e8' });
  }
  function drawOver(c) {
    S.btn = {}; const k = clamp(S.endT * 2, 0, 1); c.fillStyle = 'rgba(8,4,30,' + 0.88 * k + ')'; c.fillRect(0, 0, W, H); PG.ui.panel(c, W / 2 - 270, 56, 540, 408, { color: 'rgba(30,14,64,0.98)', stroke: '#ff5d73', lineWidth: 4 });
    PG.ui.text(c, S.reason === 'crash' ? 'UFO DOWN!' : 'QUOTA MISSED!', W / 2, 108, { size: 50, color: '#ff8fa3', stroke: '#14062b' });
    PG.ui.text(c, S.reason === 'crash' ? 'Insurance does not cover cows.' : 'The mothership is deeply disappointed.', W / 2, 148, { size: 15, color: '#d9c8ff' }); PG.ui.text(c, 'Survived ' + (S.night - 1) + ' night' + (S.night === 2 ? '' : 's'), W / 2, 176, { size: 16, color: '#fff' });
    PG.ui.text(c, S.score.toLocaleString(), W / 2, 250, { size: 72, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, '"' + rankOf(S.score) + '"', W / 2, 314, { size: 30, color: '#9bf6a0', stroke: '#10331a' }); PG.ui.text(c, (S.newHi ? 'NEW BEST! ' : 'BEST ') + S.hi.toLocaleString(), W / 2, 352, { size: 18, color: '#ffe066' });
    const b = { x: W / 2 - 120, y: 384, w: 240, h: 54, label: 'AGAIN!', color: '#2fbf71', size: 28 }; S.btn.again = b; PG.ui.button(game, c, b);
  }
  function drawUI(c) {
    if (S.mode === 'title') { S.btn = {}; drawTitle(c); return; }
    if (S.mode === 'intro' || S.mode === 'play') { drawHUD(c); if (N.phase === 'intro') drawIntro(c); }
    for (const t of texts) PG.ui.text(c, t.s, t.x, t.y, { size: t.size, color: t.c, stroke: '#14062b', alpha: Math.max(0, 1 - t.t / 1.2) });
    if (ann) { const k = Math.min(1, (ann.max - ann.t) * 6, ann.t * 3); PG.ui.text(c, ann.s, W / 2, 250, { size: ann.size, color: ann.c, stroke: '#14062b', shadow: 'rgba(0,0,0,0.5)', scale: 0.6 + 0.4 * k, alpha: k }); }
    if (S.mode === 'results') drawResults(c); else if (S.mode === 'over') drawOver(c);
  }
  window.__cs = { S: S, U: () => U, N: () => N, E: () => E, setAuto: (v) => { S.auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
