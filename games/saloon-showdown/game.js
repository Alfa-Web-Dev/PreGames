/* SALOON SHOWDOWN - PreGames
 * Sheriff Cluck (a chicken, obviously) guards Dusty Gulch. Outlaws pop out of windows, doors, roofs and barrels.
 * Shoot them BEFORE the red "!" ends or they shoot you. Do NOT shoot the mayor or granny. TNT barrels blow up neighbours.
 * Aim: mouse / touch / WASD or arrows. Shoot: click / tap / SPACE. Reload: R (or shoot with an empty gun). Dead Eye slow-mo: E / SHIFT.
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU, rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'saloon-showdown', title: 'Saloon Showdown', width: W, height: H, bg: '#2a1020' });
  const audio = game.audio, input = game.input, fx = game.fx;
  const K = 1.2, HY = 230, CH = 180;
  const P3 = (x, y, d) => [W / 2 + x * K / d, HY + (CH - y) * K / d];
  const RANKS = [[0, 'Tumbleweed Tourist'], [5000, 'Rookie Deputy'], [15000, 'Quick Hen'], [30000, 'Dust Devil'], [50000, 'Cluck Norris'], [80000, 'Sheriff of Cluckville'], [120000, 'Legend of the Wild Wing']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };
  const SONG = (function () {
    const ch = [[38, 41, 45], [38, 41, 45], [34, 38, 41], [36, 40, 43]], bass = [], arp = [], lead = [], r = PG.seeded(12), sc = [62, 65, 67, 69, 72];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 4 === 0 ? c[0] : i % 4 === 2 ? c[0] + 7 : 0); arp.push(i % 4 === 1 || i % 4 === 3 ? c[(i >> 1) % 3] + 12 : 0); lead.push(i % 8 === 4 && r() < 0.8 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 132, bass: bass, arp: arp, lead: lead, leadType: 'square', drums: 'k.h.s.h.k.hks.h.' };
  })();
  const WAVETXT = ['The bandits are just raccoons in hats.', 'Granny is out for a stroll. Do not shoot Granny.', 'Somebody put armour on a trash panda.', 'Snipers on the roof. Look up, Sheriff.', 'THE BIG BAD ROOSTER RIDES IN.', 'Even the barrels look nervous.', 'The mayor has been elected. Again.', 'More hats. Same raccoons.', 'Dust. Tension. A suspicious tumbleweed.', 'THE ROOSTER IS BACK. HE BROUGHT A BIGGER HAT.'];
  const HITQ = ['Not the hat!', 'Trash day came early', 'I regret everything', 'Tell my bin I love it', 'Ow! My dignity!', 'Rude!'];
  const PERKS = [
    { k: 'ammo', name: 'Bigger Cylinder', desc: '+2 bullets', f: (P) => { P.maxAmmo += 2; } }, { k: 'rel', name: 'Quick Hands', desc: 'Reload 25% faster', f: (P) => { P.relK *= 0.75; } },
    { k: 'heart', name: 'Tin Star', desc: '+1 max heart, heal 1', f: (P) => { P.maxH++; P.hearts = Math.min(P.maxH, P.hearts + 1); } }, { k: 'de', name: 'Dead Eye Boost', desc: 'Longer, faster Dead Eye', f: (P) => { P.deLen += 1.5; P.deK += 0.4; } },
    { k: 'hit', name: 'Steady Aim', desc: 'Bigger hit area', f: (P) => { P.hitK *= 1.18; } }, { k: 'bty', name: 'Bounty Hunter', desc: '+25% score', f: (P) => { P.scoreK += 0.25; } }
  ];

  /* ---------- static street layout ---------- */
  const rnd = PG.seeded(5), SIGNS = ['SALOON', 'BANK', 'HOTEL', 'JAIL', 'BARBER', 'STORE', 'DINER', 'BOOTS'], BCOL = ['#9a6a45', '#7d5a8a', '#4f7f8a', '#a8553f', '#8a7a45', '#5f8a55'];
  const bldgs = [], slots = [];
  [[-1, [1.0, 2.1, 3.5, 5.3]], [1, [1.45, 2.75, 4.3, 6.3]]].forEach((sd) => sd[1].forEach((d, i) => {
    const b = { side: sd[0], d: d, h: 215 + rnd() * 60, sign: SIGNS[(i * 2 + (sd[0] > 0 ? 1 : 0)) % SIGNS.length], col: BCOL[Math.floor(rnd() * BCOL.length)], front: 36 + rnd() * 22 }; bldgs.push(b);
    [[70, 'win', 95, 80, 90], [190, 'door', 0, 90, 140], [310, 'win', 95, 80, 90], [190, 'roof', b.h + b.front, 120, 160]].forEach((o) => { const x = sd[0] * (250 + o[0]), sxc = P3(x, 0, d)[0]; if (sxc > 50 && sxc < 910 && !(o[1] === 'roof' && P3(x, o[2], d)[1] < 130)) slots.push({ kind: o[1], x: x, yb: o[2], w: o[3], h: o[4], d: d, b: b, occ: null }); });
  }));
  [[-120, 1.5], [140, 2.0], [-60, 2.8], [90, 3.6], [-150, 4.4], [40, 5.4]].forEach((p) => slots.push({ kind: 'barrel', x: p[0], yb: 0, w: 60, h: 70, d: p[1], b: null, occ: null }));
  const slotScr = (s) => { const p = P3(s.x, s.yb, s.d); return { x: p[0], y: p[1], sc: K / s.d }; };

  /* ---------- state ---------- */
  const S = { mode: 'title', t: 0, btn: {}, hi: PG.save.get('ss-hi', 0), auto: /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : ''), started: false, score: 0, ptr: false, freeze: 0, bot: { tgt: null, delay: 0, ox: 0, oy: 0, cd: 0 }, flashR: 0, wave: 1, endT: 0 };
  let P = null, T = [], WV = null, parts = [], texts = [], ann = null, tumble = [], dust = [];
  function say(s, col, t, size) { ann = { s: s, c: col || '#fff', t: t || 1.5, max: t || 1.5, size: size || 54 }; }
  function ptext(s, x, y, col, size) { texts.push({ s: s, x: x, y: y, c: col || '#fff', size: size || 22, t: 0 }); }
  function puff(x, y, n, col, spd) { for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(20, spd || 160); parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, g: 160, life: 0, max: rand(0.3, 0.8), col: col, r: rand(2, 5) }); } }
  function newPlayer() { return { hearts: 5, maxH: 5, ammo: 6, maxAmmo: 6, reload: 0, relK: 1, meter: 0, dead: 0, deLen: 3, deK: 1, hitK: 1, scoreK: 1, perks: {}, cx: W / 2, cy: 300, recoil: 0, flash: 0, combo: 0, best: 0 }; }
  function startRun() { S.score = 0; S.wave = 1; P = newPlayer(); S.started || (S.started = true, game.report('start')); audio.music.start(SONG); startWave(); }
  function startWave() {
    const n = S.wave, boss = n % 5 === 0; slots.forEach((s) => { s.occ = null; }); T = []; parts = []; texts = [];
    WV = { n: n, boss: boss, total: boss ? 4 + n : Math.min(44, Math.round(5 + 2.6 * n)), spawned: 0, t: 0, nextT: 1.2, shots: 0, hits: 0, dmg: 0, kills: 0, civ: 0, phase: 'intro', pt: 0, bossDone: !boss, expose: Math.max(0.75, 2.3 - 0.15 * n), aim: Math.max(0.32, 0.6 - 0.025 * n), conc: Math.min(6, 2 + Math.floor(n / 2)) };
    const nb = slots.filter((s) => s.kind === 'barrel'); for (let i = 0; i < Math.min(3, 1 + (n >> 2)); i++) { const s = pick(nb.filter((q) => !q.occ)); if (s) spawnT('tnt', s); }
    P.ammo = P.maxAmmo; P.reload = 0; S.mode = 'wave'; say('WAVE ' + n, '#ffe066', 2.4, 72);
  }
  function spawnT(type, slot) {
    const t = { type: type, slot: slot, st: 'rise', t: 0, p: 0, hp: type === 'armor' ? 2 : type === 'boss' ? 10 + 4 * (S.wave / 5 | 0) : 1, expose: WV.expose * rand(0.9, 1.15), aimT: WV.aim, dir: slot.x < 0 ? 1 : -1, hitT: 0, fired: false, quip: '', stg: 0, bx: 0, stun: 0, hat: true };
    if (type === 'tnt') { t.st = 'up'; t.p = 1; } if (type === 'sniper') { t.expose = WV.expose * 0.9; t.aimT = WV.aim * 0.8; } if (type === 'gold') t.expose = 1.1; if (type === 'boss') { t.st = 'up'; t.p = 1; t.cd = 2; t.mv = 0; slot = t.slot = { kind: 'boss', x: 0, yb: 0, w: 200, h: 200, d: 3.3, b: null, occ: t }; }
    slot.occ = t; T.push(t); return t;
  }
  function spawnNext() {
    const n = WV.n, r = Math.random(); let type = 'bandit', free = slots.filter((s) => !s.occ && s.kind !== 'barrel' || (!s.occ && s.kind === 'barrel'));
    if (r < 0.14 + 0.01 * n && n >= 2) type = Math.random() < 0.5 ? 'pig' : 'sheep'; else if (r < 0.2 + 0.01 * n && n >= 2) type = 'gold'; else if (n >= 4 && r < 0.45) type = 'sniper'; else if (n >= 3 && r < 0.6) type = 'armor';
    if (type === 'sniper') free = free.filter((s) => s.kind === 'roof'); else if (type !== 'gold' && type !== 'pig' && type !== 'sheep') free = free.filter((s) => s.d < 6 || Math.random() < 0.5);
    if (!free.length) return false; const w = free.map((s) => s.d > 4 ? 0.6 : 1); let tot = 0; w.forEach((x) => { tot += x; }); let q = Math.random() * tot, s = free[0]; for (let i = 0; i < free.length; i++) { q -= w[i]; if (q <= 0) { s = free[i]; break; } }
    spawnT(type, s); return true;
  }

  /* ---------- combat ---------- */
  const isFoe = (t) => t.type === 'bandit' || t.type === 'armor' || t.type === 'sniper' || t.type === 'boss';
  const hitboxOf = (t) => {
    const s = t.slot, o = slotScr(s), sc = o.sc, kb = P.hitK; let fw = s.yb - (1 - t.p) * 110 + (s.kind === 'win' ? -55 : 0) + (s.kind === 'barrel' ? 0 : 0), big = t.type === 'boss' ? 2.4 : t.type === 'sniper' ? 0.8 : 1;
    if (s.kind === 'boss') { const bp = P3(t.bx, 0, s.d); return { hx: bp[0], hy: bp[1] - 92 * sc * big, hr: 16 * sc * big * kb, bx: bp[0], by: bp[1] - 92 * sc * big, bw: 24 * sc * big * kb, bh: 80 * sc * big, vis: true }; }
    const fy = HY + (CH - fw) * K / s.d, hy = fy - 92 * sc * big; let bot = fy; if (s.kind === 'win' || s.kind === 'door' || s.kind === 'roof') bot = Math.min(bot, o.y);
    return { hx: o.x, hy: hy, hr: 16 * sc * big * kb, bx: o.x, by: hy, bw: 23 * sc * big * kb, bh: Math.max(0, bot - hy), vis: t.p > 0.45 };
  };
  function addScore(v, x, y, crit) { const m = Math.min(3, 1 + 0.1 * P.combo), pts = Math.round(v * m * P.scoreK * (crit ? 1.5 : 1)); S.score += pts; ptext('+' + pts, x, y, crit ? '#ffe066' : '#fff', crit ? 30 : 22); }
  function killT(t, crit, hb) {
    t.st = 'dead'; t.t = 0; P.combo++; P.best = Math.max(P.best, P.combo); WV.hits++; const v = t.type === 'armor' ? 200 : t.type === 'sniper' ? 250 : t.type === 'gold' ? 500 : t.type === 'boss' ? 3000 : 100;
    if (isFoe(t)) { WV.kills++; P.meter = Math.min(100, P.meter + (crit ? 22 : 13) * P.deK); } addScore(v + (t.st === 'dead' && t.aimFlash ? 50 : 0), hb.hx, hb.hy - 24, crit);
    ptext(t.type === 'gold' ? 'GOLD!' : t.type === 'boss' ? 'ROOSTER DOWN!' : pick(HITQ), hb.hx, hb.hy - 52, '#ffd8a8', 14); audio.sfx(t.type === 'gold' ? 'coin' : 'hit'); puff(hb.hx, hb.hy, 14, t.type === 'gold' ? '#ffd23f' : '#8a7a9a', 220); if (t.type === 'boss') { fx.shake(16); S.freeze = 0.25; }
  }
  function hurtP(d) {
    P.hearts -= d; WV.dmg += d; P.combo = 0; S.flashR = 0.4; fx.shake(12); audio.sfx('hurt'); S.freeze = 0.08; if (P.hearts <= 0) { P.hearts = 0; S.mode = 'dying'; S.endT = 0; audio.sfx('lose'); audio.music.stop(); }
  }
  function explode(t) {
    const hb = hitboxOf(t), s = t.slot; audio.sfx('explode'); fx.shake(18); S.freeze = 0.1; puff(hb.hx, hb.hy + 40, 50, '#ff9f1c', 380); puff(hb.hx, hb.hy + 40, 20, '#444', 200); t.st = 'dead'; t.t = 0; t.boom = true; let k = 0;
    for (const o of T) if (o !== t && isFoe(o) && o.type !== 'boss' && o.st !== 'dead' && o.st !== 'hide' && Math.abs(o.slot.d - s.d) < 1.9 && Math.abs(o.slot.x - s.x) < 420) { const hb2 = hitboxOf(o); killT(o, false, hb2); k++; }
    for (const o of T) if (o !== t && o.type === 'tnt' && o.st === 'up' && Math.abs(o.slot.d - s.d) < 1.9 && Math.abs(o.slot.x - s.x) < 300) o.chain = 0.25;
    if (k) { ptext(k + ' BANDITS BLOWN UP!', hb.hx, hb.hy - 20, '#ff9f1c', 28); S.score += k * 150; } WV.hits++;
  }
  function shootAt(x, y) {
    if (P.reload > 0 || S.mode !== 'play') return; if (P.ammo <= 0) { startReload(); return; }
    P.ammo--; WV.shots++; P.recoil = 1; P.flash = 0.08; audio.sfx('shoot', 1.1); fx.shake(3); let best = null, bd = 1e9, bhb = null, crit = false;
    for (const t of T) { if (t.st !== 'up' && t.st !== 'aim' && t.st !== 'fire' && t.st !== 'rise') continue; if (t.type === 'tnt' || t.st === 'rise' && t.p < 0.5) { } const hb = hitboxOf(t); if (!hb.vis && t.type !== 'tnt') continue;
      if (t.type === 'tnt') { const o = slotScr(t.slot), cx = o.x, cy = o.y - 28 * o.sc; if (Math.abs(x - cx) < 28 * o.sc * P.hitK && Math.abs(y - cy) < 34 * o.sc * P.hitK && t.slot.d < bd) { best = t; bd = t.slot.d; bhb = { hx: cx, hy: cy }; crit = false; } continue; }
      const dh = Math.hypot(x - hb.hx, y - hb.hy), inBody = Math.abs(x - hb.bx) < hb.bw && y > hb.by && y < hb.by + hb.bh;
      if ((dh < hb.hr || inBody) && t.slot.d < bd) { best = t; bd = t.slot.d; bhb = hb; crit = dh < hb.hr; } }
    if (!best) { P.combo = 0; puff(x, y, 6, '#d9b27a', 120); audio.sfx('tick', 0.6); return; }
    if (best.type === 'tnt') { explode(best); return; }
    if (best.type === 'pig' || best.type === 'sheep') { P.combo = 0; WV.civ++; best.st = 'dead'; best.t = 0; S.score = Math.max(0, S.score - 300); ptext('-300', bhb.hx, bhb.hy - 20, '#ff6b6b', 28); ptext(best.type === 'pig' ? 'MAYOR: I\'M ELECTED!!' : 'GRANNY: BACK IN MY DAY...', bhb.hx, bhb.hy - 52, '#ff9aa2', 15); audio.sfx('lose', 1.5); hurtP(1); return; }
    if (best.type === 'boss') { best.hp -= crit ? 3 : 1; best.hitT = 0.15; puff(bhb.hx, bhb.hy, 8, '#fff', 200); audio.sfx('hit', 0.7); if (best.st === 'aim') { best.stg += crit ? 3 : 1; if (best.stg >= 4) { best.st = 'stun'; best.t = 0; best.stg = 0; ptext('STAGGERED!', bhb.hx, bhb.hy - 60, '#9bf6a0', 30); } } addScore(60, bhb.hx, bhb.hy - 30, crit); P.combo++; WV.hits++; P.meter = Math.min(100, P.meter + 4); if (best.hp <= 0) killT(best, crit, bhb); return; }
    best.hp--; if (best.hp > 0) { best.hitT = 0.2; best.hat = false; audio.sfx('thud', 1.4); ptext('CLANG!', bhb.hx, bhb.hy - 20, '#b0c4de', 20); return; } best.aimFlash = best.st === 'aim' || best.st === 'fire'; killT(best, crit, bhb);
  }
  function startReload() { if (P.reload > 0 || P.ammo >= P.maxAmmo) return; P.reload = 1.0 * P.relK; audio.sfx('tick', 0.5); }
  function useDeadEye() { if (P.meter >= 100 && P.dead <= 0) { P.dead = P.deLen; P.meter = 0; audio.sfx('whoosh', 0.5); audio.sfx('powerup'); say('DEAD EYE!', '#ff6b6b', 1, 46); } }

  /* ---------- update ---------- */
  function updateTargets(dt) {
    for (let i = T.length - 1; i >= 0; i--) {
      const t = T[i], s = t.slot; t.t += dt; t.hitT = Math.max(0, t.hitT - dt); if (t.chain) { t.chain -= dt; if (t.chain <= 0 && t.st === 'up') { t.chain = 0; explode(t); continue; } }
      if (t.type === 'boss') { updateBoss(t, dt); continue; }
      if (t.st === 'rise') { t.p = Math.min(1, t.t / 0.24); if (t.t >= 0.24) { t.st = 'up'; t.t = 0; } }
      else if (t.st === 'up') { if (t.type === 'tnt') continue; if (t.t >= t.expose) { if (isFoe(t)) { t.st = 'aim'; t.t = 0; audio.sfx('tick', 2.2); } else { t.st = 'hide'; t.t = 0; } } }
      else if (t.st === 'aim') { if (t.t >= t.aimT) { t.st = 'fire'; t.t = 0; audio.sfx('shoot', 0.7); hurtP(1); puff(slotScr(s).x, slotScr(s).y - 60 * slotScr(s).sc, 8, '#ffd166', 140); } }
      else if (t.st === 'fire') { if (t.t > 0.35) { t.st = 'hide'; t.t = 0; } }
      else if (t.st === 'hide') { t.p = Math.max(0, 1 - t.t / 0.25); if (t.t >= 0.25) { s.occ = null; T.splice(i, 1); } }
      else if (t.st === 'dead') { if (t.t > 0.7) { s.occ = null; T.splice(i, 1); } }
    }
  }
  function updateBoss(t, dt) {
    const s = t.slot; if (t.st === 'dead') { if (t.t > 1.4) { T.splice(T.indexOf(t), 1); WV.bossDone = true; } return; }
    if (S.mode !== 'play') return; t.stun -= dt;
    if (t.st === 'up') { t.mv += dt; t.bx = Math.sin(t.mv * 0.9) * 160; t.cd -= dt; if (t.cd <= 0) { t.st = 'aim'; t.t = 0; t.stg = 0; audio.sfx('honk', 0.8); } }
    else if (t.st === 'aim') { if (t.t >= 0.95 - 0.02 * (S.wave / 5)) { t.st = 'fire'; t.t = 0; audio.sfx('explode', 1.4); fx.shake(10); hurtP(1); } }
    else if (t.st === 'fire') { if (t.t > 0.5) { t.st = 'up'; t.cd = Math.max(1.2, 2.6 - 0.2 * S.wave / 5); } }
    else if (t.st === 'stun') { if (t.t > 1.6) { t.st = 'up'; t.cd = 1.5; } }
  }
  function ctl(dt) {
    const k = input, pt = k.pointer; let ax = 0, ay = 0; if (k.down('ArrowLeft', 'KeyA')) ax--; if (k.down('ArrowRight', 'KeyD')) ax++; if (k.down('ArrowUp', 'KeyW')) ay--; if (k.down('ArrowDown', 'KeyS')) ay++;
    if (ax || ay) { S.ptr = false; P.cx = clamp(P.cx + ax * 620 * dt, 0, W); P.cy = clamp(P.cy + ay * 620 * dt, 60, H - 10); } else if (pt.pressed || pt.moved) S.ptr = true; if (S.ptr) { P.cx = pt.x; P.cy = pt.y; }
    let shot = k.pressed('Space', 'KeyX', 'KeyJ'); const bR = S.btn.rel, bD = S.btn.de; let ui = false;
    if (pt.pressed) { if (bR && PG.ui.hit(pt.x, pt.y, bR)) { startReload(); ui = true; } else if (bD && PG.ui.hit(pt.x, pt.y, bD)) { useDeadEye(); ui = true; } else shot = true; }
    if (k.pressed('KeyR')) startReload(); if (k.pressed('KeyE', 'ShiftLeft', 'ShiftRight')) useDeadEye(); if (shot && !ui) shootAt(P.cx, P.cy);
  }
  function botPlay(dt) {
    const b = S.bot; b.cd -= dt; let best = null, bs = -1e9;
    for (const t of T) { if (!(t.st === 'aim' || t.st === 'up' || (t.st === 'rise' && t.p > 0.6)) || !(isFoe(t))) continue; const hb = hitboxOf(t); if (!hb.vis) continue; const u = (t.st === 'aim' ? 200 - t.t * 100 : t.st === 'up' ? 50 + t.t * 60 : 0) + (t.type === 'boss' ? 150 : 0) - Math.hypot(hb.hx - P.cx, hb.hy - P.cy) * 0.05; if (u > bs) { bs = u; best = t; } }
    if (best !== b.tgt) { b.tgt = best; b.delay = rand(0.4, 0.75); b.ox = rand(-1.3, 1.3); b.oy = rand(-0.8, 1.3); }
    if (P.dead <= 0 && P.meter >= 100 && T.filter((t) => isFoe(t) && t.st !== 'dead' && t.st !== 'hide').length >= 3) useDeadEye();
    if (P.ammo <= 0 || (!best && P.ammo < P.maxAmmo - 2)) startReload();
    if (best && P.reload <= 0) { b.delay -= dt; const hb = hitboxOf(best), tx = hb.hx + b.ox * hb.hr * 0.75, ty = hb.hy + b.oy * hb.hr * 0.75, d = Math.hypot(tx - P.cx, ty - P.cy), sp = 850 * dt; if (b.delay <= 0) { if (d < sp) { P.cx = tx; P.cy = ty; } else { P.cx += (tx - P.cx) / d * sp; P.cy += (ty - P.cy) / d * sp; } if (d < hb.hr * 0.9 && b.cd <= 0) { shootAt(P.cx, P.cy); b.cd = 0.16; if (best.st !== 'dead') b.delay = 0.05; } } }
  }
  function drawGun(c) {}
  const scene = {
    enter() { }, update(dtR) {
      S.t += dtR; for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life += dtR; q.vy += q.g * dtR; q.x += q.vx * dtR; q.y += q.vy * dtR; if (q.life > q.max) parts.splice(i, 1); }
      for (let i = texts.length - 1; i >= 0; i--) { texts[i].t += dtR; texts[i].y -= 32 * dtR; if (texts[i].t > 1.2) texts.splice(i, 1); } if (ann) { ann.t -= dtR; if (ann.t <= 0) ann = null; } S.flashR = Math.max(0, S.flashR - dtR);
      if (S.freeze > 0) { S.freeze -= dtR; return; }
      if (S.mode === 'title') { if (!P) P = newPlayer(); if (!WV) { WV = { n: 1, expose: 9, aim: 0.5, boss: false, total: 0, spawned: 0, kills: 0, civ: 0, hits: 0, shots: 0, dmg: 0, t: 0 }; const pk = (k, i) => slots.filter((q) => q.kind === k)[i]; [['bandit', 'win', 2], ['pig', 'win', 5], ['armor', 'door', 1], ['sniper', 'roof', 3], ['tnt', 'barrel', 2], ['bandit', 'barrel', 4]].forEach((a) => { const sl = pk(a[1], a[2]); if (sl) { const t = spawnT(a[0], sl); t.st = 'up'; t.p = 1; t.t = 0; t.expose = 999; } }); }  if (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.play || {}) || (S.auto && S.t > 0.3)) { audio.unlock(); audio.sfx('click'); startRun(); } return; }
      if (S.mode === 'wave') { WV.pt += dtR; if (WV.pt > 2.2) { S.mode = 'play'; } return; }
      if (S.mode === 'play' || S.mode === 'dying') {
        const ts = P.dead > 0 ? 0.35 : 1, dt = dtR * ts; if (P.dead > 0) { P.dead -= dtR; }
        P.recoil = Math.max(0, P.recoil - dtR * 6); P.flash = Math.max(0, P.flash - dtR);
        if (S.mode === 'play') { if (P.reload > 0) { P.reload -= dtR; if (P.reload <= 0) { P.ammo = P.maxAmmo; audio.sfx('click', 1.5); } } if (S.auto) botPlay(dtR); else ctl(dtR); }
        WV.t += dt; if (S.mode === 'play' && WV.spawned < WV.total) { WV.nextT -= dt; const alive = T.filter((t) => t.st !== 'dead' && t.type !== 'tnt' && t.type !== 'boss').length; if (WV.nextT <= 0 && alive < WV.conc) { if (spawnNext()) { WV.spawned++; WV.nextT = Math.max(0.3, 1.3 - 0.08 * WV.n) * rand(0.7, 1.2); } else WV.nextT = 0.3; } }
        if (WV.boss && S.mode === 'play' && !T.some((t) => t.type === 'boss') && !WV.bossDone && WV.t > 3) { spawnT('boss', {}); say('THE BIG BAD ROOSTER', '#ff6b6b', 2, 44); audio.sfx('honk', 0.5); }
        updateTargets(dt);
        if (S.mode === 'dying') { S.endT += dtR; if (S.endT > 1.3) gameOver(); }
        else if (WV.spawned >= WV.total && WV.bossDone && !T.some((t) => t.type !== 'tnt' && t.st !== 'dead' || (t.type === 'boss'))) endWave();
        return;
      }
      if (S.mode === 'clear') { WV.pt += dtR; if (WV.pt > 1.2 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.go || {}) || S.auto)) { audio.sfx('click'); S.mode = 'perk'; WV.perks = shuffle(PERKS.slice()).slice(0, 3); } return; }
      if (S.mode === 'perk') { for (let i = 0; i < 3; i++) if (input.pressed('Digit' + (i + 1)) || (S.btn['p' + i] && PG.ui.clicked(game, S.btn['p' + i])) || (S.auto && i === (S.wave % 3))) { pickPerk(WV.perks[i]); break; } return; }
      if (S.mode === 'over') { S.endT += dtR; if (S.endT > 0.8 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.again || {}) || S.auto)) { audio.sfx('click'); startRun(); } }
    }, draw(c) { drawWorld(c); }, drawUI(c) { drawUI(c); }
  };
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function pickPerk(p) { p.f(P); audio.sfx('powerup'); S.wave++; startWave(); }
  function endWave() {
    const acc = WV.shots ? WV.hits / WV.shots : 0, accB = Math.round(acc * 400), flawless = WV.dmg === 0 ? 500 : 0; WV.accB = accB; WV.flawless = flawless; WV.acc = acc; S.score += accB + flawless + 100 * S.wave;
    S.mode = 'clear'; WV.pt = 0; audio.sfx('win'); P.hearts = Math.min(P.maxH, P.hearts + (WV.dmg === 0 ? 1 : 0)); say('WAVE CLEARED!', '#9bf6a0', 1.4, 56);
  }
  function gameOver() { S.mode = 'over'; S.endT = 0; if (S.score > S.hi) { S.hi = S.score; PG.save.set('ss-hi', S.hi); S.newHi = true; } else S.newHi = false; game.report('gameover', { score: S.score, best: S.hi, wave: S.wave }); }

  /* ---------- drawing: characters ---------- */
  const OUT = '#1d1226';
  function E2(c, x, y, rx, ry, fill, rot) { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU); c.fill(); c.stroke(); }
  function R2(c, x, y, w, h, fill) { c.fillStyle = fill; c.beginPath(); c.rect(x, y, w, h); c.fill(); c.stroke(); }
  function drawGunArm(c, t, big) {
    const aim = t.st === 'aim' || t.st === 'fire';
    if (aim) { R2(c, 12, -66, 7, 20, '#6a5a7a'); E2(c, 17, -64, 8, 8, '#2a2a34'); E2(c, 17, -64, 4, 4, '#050508'); if (t.st === 'fire') { c.fillStyle = '#fff2a0'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, r = i % 2 ? 14 : 30; c.lineTo(17 + Math.cos(a) * r, -64 + Math.sin(a) * r); } c.closePath(); c.fill(); c.fillStyle = '#ff9f1c'; c.beginPath(); c.arc(17, -64, 10, 0, TAU); c.fill(); } }
    else { R2(c, 15, -66, 7, 26, '#6a5a7a'); R2(c, 16, -42, 14, 6, '#2a2a34'); }
    R2(c, -22, -66, 7, 26, '#6a5a7a');
  }
  function drawBandit(c, t, kind) {
    const dead = t.st === 'dead', big = kind === 'sniper' ? 0.85 : 1;
    R2(c, -12, -30, 9, 30, '#3b2f4a'); R2(c, 3, -30, 9, 30, '#3b2f4a'); R2(c, -5, -4, 12, 4, '#222');
    R2(c, -17, -72, 34, 46, kind === 'sniper' ? '#6a5a3a' : '#7a4a2a'); R2(c, -5, -72, 10, 44, '#d9d0c0'); drawGunArm(c, t);
    if (kind === 'sniper') { R2(c, 2, -64, 5, 34, '#444'); R2(c, 2, -62, 7, 8, '#222'); c.fillStyle = '#9ff3ff'; c.beginPath(); c.arc(5, -60, 3 + Math.sin(S.t * 8), 0, TAU); c.fill(); }
    c.fillStyle = '#c0392b'; c.beginPath(); c.moveTo(-14, -78); c.lineTo(14, -78); c.lineTo(0, -64); c.closePath(); c.fill(); c.stroke();
    const hc = kind === 'sniper' ? '#8a6a4a' : '#9aa0b0'; E2(c, -12, -108, 6, 8, hc, -0.3); E2(c, 12, -108, 6, 8, hc, 0.3); E2(c, 0, -92, 17, 15, hc); E2(c, 0, -94, 17, 6.5, '#2a2438');
    const ang = t.st === 'aim' || t.st === 'fire'; E2(c, -7, -94, 4, 3.6, ang ? '#fff' : '#fff'); E2(c, 7, -94, 4, 3.6, '#fff'); c.fillStyle = ang ? '#d00' : OUT; c.beginPath(); c.arc(-6, -94, 1.8, 0, TAU); c.arc(8, -94, 1.8, 0, TAU); c.fill(); E2(c, 0, -85, 8, 6, '#eaeaf2'); E2(c, 0, -87, 3, 2, OUT);
    if (kind === 'armor') { if (t.hat) { c.fillStyle = '#aab4c4'; c.beginPath(); c.ellipse(0, -104, 20, 17, 0, Math.PI, 0); c.fill(); c.stroke(); R2(c, -21, -105, 42, 6, '#8a94a6'); c.fillStyle = '#fff'; c.beginPath(); c.arc(-9, -112, 2, 0, TAU); c.arc(9, -112, 2, 0, TAU); c.fill(); } }
    else { E2(c, 0, -104, 26, 6, '#5a3a1e'); R2(c, -13, -124, 26, 20, '#6b4423'); R2(c, -13, -110, 26, 5, '#c0392b'); }
  }
  function drawCiv(c, t, pig) {
    R2(c, -12, -30, 9, 30, '#333'); R2(c, 3, -30, 9, 30, '#333'); R2(c, -17, -72, 34, 46, pig ? '#2a2a3a' : '#b48ad8'); R2(c, -4, -72, 8, 44, pig ? '#fff' : '#e8d0f8'); R2(c, -22, -66, 7, 26, pig ? '#2a2a3a' : '#b48ad8'); R2(c, 15, -66, 7, 26, pig ? '#2a2a3a' : '#b48ad8');
    if (pig) { E2(c, 0, -92, 18, 16, '#ffb3c7'); E2(c, 0, -86, 9, 7, '#ff8fab'); E2(c, -3, -86, 1.5, 2, OUT); E2(c, 3, -86, 1.5, 2, OUT); E2(c, -12, -106, 5, 7, '#ffb3c7', -0.4); E2(c, 12, -106, 5, 7, '#ffb3c7', 0.4); E2(c, -7, -95, 3.5, 3.5, '#fff'); E2(c, 7, -95, 3.5, 3.5, '#fff'); E2(c, 7, -95, 6, 6, 'rgba(180,230,255,0.4)'); E2(c, 0, -106, 22, 4.5, '#111'); R2(c, -13, -130, 26, 25, '#111'); R2(c, -13, -112, 26, 5, '#ffd23f'); }
    else { for (const p of [[-12, -96, 10], [12, -96, 10], [0, -104, 11], [-8, -86, 9], [8, -86, 9]]) E2(c, p[0], p[1], p[2], p[2], '#f7f4ff'); E2(c, 0, -92, 11, 12, '#4a3a4a'); E2(c, -4, -94, 3.5, 3.5, '#fff'); E2(c, 4, -94, 3.5, 3.5, '#fff'); c.fillStyle = OUT; c.beginPath(); c.arc(-4, -94, 1.2, 0, TAU); c.arc(4, -94, 1.2, 0, TAU); c.fill(); E2(c, 0, -112, 15, 8, '#ff9ebd'); c.strokeStyle = '#f5d742'; c.beginPath(); c.moveTo(-14, -112); c.lineTo(-14, -96); c.stroke(); c.strokeStyle = OUT; }
  }
  function drawGold(c) { E2(c, 0, -34, 26, 30, '#a67c3d'); R2(c, -10, -66, 20, 10, '#8a6a30'); c.fillStyle = '#ffd23f'; c.font = 'bold 36px sans-serif'; c.textAlign = 'center'; c.fillText('$', 0, -24); c.strokeText('$', 0, -24); c.fillStyle = 'rgba(255,255,200,' + (0.5 + 0.5 * Math.sin(S.t * 10)) + ')'; c.beginPath(); c.arc(14, -52, 4, 0, TAU); c.fill(); }
  function drawRooster(c, t) {
    const aim = t.st === 'aim', fire = t.st === 'fire', stun = t.st === 'stun'; if (stun) c.rotate(Math.sin(S.t * 20) * 0.05);
    R2(c, -22, -34, 14, 34, '#ffb703'); R2(c, 8, -34, 14, 34, '#ffb703'); E2(c, 0, -52, 40, 34, '#fff'); E2(c, 0, -46, 26, 20, '#f1e6d0'); E2(c, -42, -56, 16, 28, '#c0392b', 0.4); E2(c, -46, -62, 10, 24, '#ff6b35', 0.6);
    R2(c, -54, -64, 14, 26, '#7a4a2a'); R2(c, 40, -64, 14, 26, '#7a4a2a'); E2(c, 47, -68, 8, 8, '#2a2a34'); E2(c, -47, -68, 8, 8, '#2a2a34');
    if (aim || fire) { E2(c, 47, -70, 5, 5, '#050508'); if (fire) { c.fillStyle = '#fff2a0'; c.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = i % 2 ? 20 : 44; c.lineTo(47 + Math.cos(a) * r, -70 + Math.sin(a) * r); } c.closePath(); c.fill(); } }
    E2(c, 0, -96, 28, 25, '#fff'); for (let i = 0; i < 3; i++) E2(c, -12 + i * 12, -122 - (i === 1 ? 6 : 0), 8, 12, '#c0392b'); E2(c, 8, -88, 4, 12, '#c0392b'); c.fillStyle = '#ffb703'; c.beginPath(); c.moveTo(20, -98); c.lineTo(46, -92); c.lineTo(20, -84); c.closePath(); c.fill(); c.stroke();
    E2(c, 8, -102, 7, 7, '#fff'); c.fillStyle = aim ? '#e00' : OUT; c.beginPath(); c.arc(10, -102, 3.2, 0, TAU); c.fill(); c.strokeStyle = OUT; c.beginPath(); c.moveTo(0, -112); c.lineTo(18, -108); c.stroke();
    E2(c, 0, -118, 42, 8, '#4a2c15'); R2(c, -22, -146, 44, 28, '#5a3a1e'); R2(c, -22, -126, 44, 7, '#ffd23f'); if (stun) { c.fillStyle = '#ffe066'; for (let i = 0; i < 3; i++) { const a = S.t * 6 + i * 2.1; c.beginPath(); c.arc(Math.cos(a) * 30, -150 + Math.sin(a) * 6, 4, 0, TAU); c.fill(); } }
  }
  function drawBarrel(c, x, y, sc, tnt, t) {
    c.save(); c.translate(x, y); c.scale(sc, sc); c.lineWidth = Math.max(2.5, 1.4 / sc); c.strokeStyle = OUT; c.lineJoin = 'round';
    const g = c.createLinearGradient(-26, 0, 26, 0); g.addColorStop(0, tnt ? '#a01c1c' : '#6b4423'); g.addColorStop(0.4, tnt ? '#e0443a' : '#9a6a3a'); g.addColorStop(1, tnt ? '#7a1010' : '#4a2c15'); c.fillStyle = g; c.beginPath(); c.moveTo(-24, 0); c.quadraticCurveTo(-30, -30, -24, -62); c.lineTo(24, -62); c.quadraticCurveTo(30, -30, 24, 0); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#2a2a34'; c.fillRect(-27, -50, 54, 5); c.fillRect(-27, -16, 54, 5); E2(c, 0, -62, 24, 6, tnt ? '#c0392b' : '#8a5a2c');
    if (tnt) { c.fillStyle = '#fff'; c.font = 'bold 16px sans-serif'; c.textAlign = 'center'; c.fillText('TNT', 0, -29); c.strokeText('TNT', 0, -29); c.strokeStyle = '#555'; c.beginPath(); c.moveTo(0, -66); c.quadraticCurveTo(8, -78, 14, -74); c.stroke(); c.fillStyle = (Math.floor(S.t * 14) % 2) ? '#ffd23f' : '#ff6b35'; c.beginPath(); c.arc(14, -74, 5, 0, TAU); c.fill(); if (t && t.chain) { c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(-27, -62, 54, 62); } }
    c.restore();
  }
  function drawTarget(c, t) {
    const s = t.slot, o = slotScr(s), sc = o.sc; let big = t.type === 'boss' ? 2.4 : t.type === 'sniper' ? 0.85 : 1, bx = o.x, by = o.y;
    if (s.kind === 'boss') { const p = P3(t.bx, 0, s.d); bx = p[0]; by = p[1]; }
    let feet = s.yb - (1 - t.p) * 115 - (s.kind === 'win' ? 55 : 0), fy = s.kind === 'boss' ? by : HY + (CH - feet) * K / s.d, dead = t.st === 'dead', lean = 0;
    if (dead) { const k = Math.min(1, t.t * 2.2); fy += k * k * 120 * sc; lean = k * 0.9 * t.dir; }
    c.save(); if (s.kind === 'win' || s.kind === 'door' || s.kind === 'roof') { const top = P3(0, s.yb + s.h, s.d)[1]; c.beginPath(); if (s.kind === 'roof') c.rect(o.x - 90 * sc, top, 180 * sc, o.y - top); else c.rect(o.x - s.w / 2 * sc, top, s.w * sc, o.y - top); c.clip(); }
    if (t.type === 'tnt') { c.restore(); return; }
    c.translate(bx + (t.hitT > 0 ? rand(-3, 3) : 0), fy); c.scale(sc * big, sc * big); c.rotate(lean); const lw = Math.max(2.4, 1.4 / (sc * big)); c.lineWidth = lw; c.strokeStyle = OUT; c.lineJoin = 'round'; if (dead && t.t > 0.4) c.globalAlpha = Math.max(0, 1 - (t.t - 0.4) / 0.3);
    if (t.hitT > 0 && t.type !== 'boss') c.filter = 'none';
    switch (t.type) { case 'bandit': drawBandit(c, t, 'bandit'); break; case 'armor': drawBandit(c, t, 'armor'); break; case 'sniper': drawBandit(c, t, 'sniper'); break; case 'pig': drawCiv(c, t, true); break; case 'sheep': drawCiv(c, t, false); break; case 'gold': drawGold(c); break; case 'boss': drawRooster(c, t); break; }
    c.restore();
    if ((t.st === 'aim') && isFoe(t)) { const hb = hitboxOf(t), k = 1 - t.t / (t.type === 'boss' ? 0.95 : t.aimT), pul = 0.6 + 0.4 * Math.sin(S.t * 30); PG.ui.text(c, t.type === 'boss' ? '!!!' : '!', hb.hx, hb.hy - 34 * sc * big - 14, { size: 26 + 26 * sc * big, color: '#ff3b3b', stroke: '#fff', alpha: pul }); c.strokeStyle = 'rgba(255,60,60,0.8)'; c.lineWidth = 3; c.beginPath(); c.arc(hb.hx, hb.hy, hb.hr * 1.6 + 6, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(1 - k, 0, 1)); c.stroke(); }
  }

  /* ---------- drawing: world ---------- */
  function drawBuilding(c, b) {
    const sd = b.side, d = b.d, e = 250, wid = 390, h = b.h, sc = K / d, gap = 0.9, haze = clamp((d - 1) / 7, 0, 0.6), hx = parseInt(b.col.slice(1), 16), br = hx >> 16, bg = (hx >> 8) & 255, bb = hx & 255, FG = [217, 139, 106], tone = (amt, base) => { const q = base ? [parseInt(base.slice(1, 3), 16), parseInt(base.slice(3, 5), 16), parseInt(base.slice(5, 7), 16)] : [br, bg, bb], t = amt >= 0 ? 255 : 0, a = Math.abs(amt); return 'rgb(' + q.map((v, i) => Math.round((v + (t - v) * a) * (1 - haze * 0.8) + FG[i] * haze * 0.8)).join(',') + ')'; };
    const a = P3(sd * e, 0, d), a2 = P3(sd * e, h, d), b2 = P3(sd * e, h, d + gap), b1 = P3(sd * e, 0, d + gap);
    c.fillStyle = tone(-0.45); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(a2[0], a2[1]); c.lineTo(b2[0], b2[1]); c.lineTo(b1[0], b1[1]); c.closePath(); c.fill();
    const p1 = P3(sd * e, h, d), p2 = P3(sd * (e + wid), 0, d), L = Math.min(p1[0], p2[0]), Rr = Math.max(p1[0], p2[0]), top = p1[1], bot = p2[1];
    const g = c.createLinearGradient(0, top, 0, bot); g.addColorStop(0, tone(0.12)); g.addColorStop(1, tone(-0.18)); c.fillStyle = g; c.fillRect(L, top, Rr - L, bot - top);
    const ft = P3(0, h + b.front, d)[1]; c.fillStyle = tone(0.05); c.fillRect(L + 4 * sc, ft, Rr - L - 8 * sc, top - ft); c.fillStyle = tone(-0.3); c.fillRect(L, top - 5 * sc, Rr - L, 8 * sc); c.fillRect(L + 4 * sc, ft - 4 * sc, Rr - L - 8 * sc, 6 * sc);
    c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = Math.max(1, sc); for (let y = 0; y < h + b.front; y += 22) { const yy = P3(0, y, d)[1]; if (yy > ft && yy < bot) { c.beginPath(); c.moveTo(L, yy); c.lineTo(Rr, yy); c.stroke(); } }
    const sg = P3(sd * (e + 195), h + b.front * 0.55, d); PG.ui.text(c, b.sign, sg[0], sg[1], { size: Math.max(8, 30 * sc), color: '#ffe9b0', stroke: '#2a1408', align: 'center' });
    for (const s of slots) { if (s.b !== b || s.kind === 'roof') continue; const o = slotScr(s), top2 = P3(0, s.yb + s.h, d)[1], x0 = o.x - s.w / 2 * sc; c.fillStyle = '#150a14'; c.fillRect(x0, top2, s.w * sc, o.y - top2); c.strokeStyle = '#e9d6a8'; c.lineWidth = Math.max(2, 5 * sc); c.strokeRect(x0, top2, s.w * sc, o.y - top2); if (s.kind === 'win') { c.beginPath(); c.moveTo(o.x, top2); c.lineTo(o.x, o.y); c.stroke(); } }
    c.fillStyle = tone(0, '#5a3d28'); const w0 = P3(sd * (e - 40), 0, d), w1 = P3(sd * (e + wid), 0, d + 0), by2 = P3(0, -4, d)[1]; c.fillRect(Math.min(w0[0], w1[0]), bot, Math.abs(w1[0] - w0[0]), Math.max(1, by2 - bot));
  }
  function drawOverlays(c, b) {
    const sc = K / b.d; for (const s of slots) { if (s.b !== b) continue; const o = slotScr(s);
      if (s.kind === 'win') { c.fillStyle = '#5a3d28'; c.strokeStyle = OUT; c.lineWidth = Math.max(1.5, 2.5 * sc); c.beginPath(); c.rect(o.x - (s.w / 2 + 8) * sc, o.y - 4 * sc, (s.w + 16) * sc, 9 * sc); c.fill(); c.stroke(); }
      else if (s.kind === 'door' && b.sign === 'SALOON' || (s.kind === 'door' && s.x * 7 % 3 < 1)) { const dd = P3(0, 70, b.d)[1]; c.fillStyle = '#7a4a2a'; c.strokeStyle = OUT; c.lineWidth = Math.max(1.5, 2.5 * sc); for (const sd of [-1, 1]) { c.beginPath(); c.rect(o.x + (sd < 0 ? -s.w / 2 : 0) * sc, dd, s.w / 2 * sc, o.y - dd); c.fill(); c.stroke(); } }
    }
  }
  function drawSky(c) {
    let g = c.createLinearGradient(0, 0, 0, HY + 20); g.addColorStop(0, '#3a2060'); g.addColorStop(0.5, '#d95f6a'); g.addColorStop(1, '#ffb36b'); c.fillStyle = g; c.fillRect(0, 0, W, HY + 20);
    const sx0 = W / 2, sy0 = HY - 10; g = c.createRadialGradient(sx0, sy0, 10, sx0, sy0, 200); g.addColorStop(0, 'rgba(255,240,170,0.95)'); g.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = g; c.fillRect(sx0 - 220, sy0 - 220, 440, 440); c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(sx0, sy0 - 4, 38, 0, TAU); c.fill();
    c.fillStyle = '#8a3a5a'; c.beginPath(); c.moveTo(0, HY + 10); for (let x = 0; x <= W; x += 40) c.lineTo(x, HY - 20 - Math.abs(Math.sin(x * 0.011 + 1)) * 40 - (x % 280 < 100 ? 22 : 0)); c.lineTo(W, HY + 10); c.fill();
    c.fillStyle = '#6a2c4c'; c.beginPath(); c.moveTo(0, HY + 10); for (let x = 0; x <= W; x += 30) c.lineTo(x, HY - 6 - Math.abs(Math.sin(x * 0.02 + 3)) * 18); c.lineTo(W, HY + 10); c.fill();
  }
  function drawStreet(c) {
    let g = c.createLinearGradient(0, HY, 0, H); g.addColorStop(0, '#c9875a'); g.addColorStop(1, '#8a5a3a'); c.fillStyle = g; c.fillRect(0, HY, W, H - HY);
    c.strokeStyle = 'rgba(70,40,25,0.35)'; c.lineWidth = 3; for (const x of [-60, 60, -170, 170]) { c.beginPath(); const a = P3(x, 0, 12), z = P3(x * 1.1, 0, 0.45); c.moveTo(a[0], a[1]); c.lineTo(z[0], z[1]); c.stroke(); }
    c.fillStyle = 'rgba(70,40,25,0.25)'; for (let i = 0; i < 26; i++) { const d = 1 + (i * 0.37) % 8, x = ((i * 137) % 500) - 250, p = P3(x, 0, d), sc = K / d; c.beginPath(); c.ellipse(p[0], p[1], 14 * sc, 4 * sc, 0, 0, TAU); c.fill(); }
  }
  function drawWorld(c) {
    c.save(); drawSky(c); drawStreet(c); const hz = c.createLinearGradient(0, HY - 10, 0, HY + 120); hz.addColorStop(0, 'rgba(255,170,110,0.45)'); hz.addColorStop(1, 'rgba(255,170,110,0)'); c.fillStyle = hz; c.fillRect(0, HY - 10, W, 130);
    const items = []; bldgs.forEach((b) => items.push({ d: b.d, b: b })); slots.filter((s) => s.kind === 'barrel').forEach((s) => items.push({ d: s.d, s: s })); const boss = T.find((t) => t.type === 'boss'); if (boss) items.push({ d: boss.slot.d, boss: boss }); items.push({ d: 1.25, tw: 1 });
    items.sort((a, b) => b.d - a.d);
    for (const it of items) {
      if (it.b) { drawBuilding(c, it.b); for (const t of T) if (t.slot.b === it.b && t.slot.kind !== 'roof' && t.type !== 'tnt') drawTarget(c, t); drawOverlays(c, it.b); for (const t of T) if (t.slot.b === it.b && t.slot.kind === 'roof') drawTarget(c, t); }
      else if (it.s) { const s = it.s, o = slotScr(s), occ = s.occ; c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(o.x, o.y + 2, 30 * o.sc, 7 * o.sc, 0, 0, TAU); c.fill(); if (occ && occ.type !== 'tnt') drawTarget(c, occ); if (occ && occ.type === 'tnt') { if (occ.st !== 'dead') drawBarrel(c, o.x, o.y, o.sc, true, occ); } else drawBarrel(c, o.x, o.y, o.sc, false); }
      else if (it.boss) { const t = it.boss, p = P3(t.bx, 0, t.slot.d); c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(p[0], p[1], 70 * K / t.slot.d, 14 * K / t.slot.d, 0, 0, TAU); c.fill(); drawTarget(c, t); }
      else if (it.tw) { const x = ((S.t * 150) % 1500) - 540, p = P3(x * 0.6, 0, 1.25), sc = K / 1.25, r = 22 * sc; c.save(); c.translate(p[0], p[1] - r); c.rotate(S.t * 6); c.strokeStyle = 'rgba(120,80,40,0.75)'; c.lineWidth = 2.2; for (let i = 0; i < 7; i++) { c.beginPath(); c.ellipse(0, 0, r, r * (0.4 + 0.07 * i), i, 0, TAU); c.stroke(); } c.restore(); }
    }
    for (const q of parts) { c.globalAlpha = Math.max(0, 1 - q.life / q.max); c.fillStyle = q.col; c.beginPath(); c.arc(q.x, q.y, q.r, 0, TAU); c.fill(); } c.globalAlpha = 1; c.restore();
    if (P && P.dead > 0) { c.fillStyle = 'rgba(110,20,20,0.2)'; c.fillRect(0, 0, W, H); const g = c.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 600); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(60,0,0,0.65)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    if (S.flashR > 0) { const g = c.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 600); g.addColorStop(0, 'rgba(255,0,30,0)'); g.addColorStop(1, 'rgba(255,0,30,' + S.flashR * 1.4 + ')'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  }

  /* ---------- drawing: UI ---------- */
  function heart(c, x, y, s, full) { c.save(); c.translate(x, y); c.scale(s, s); c.beginPath(); c.moveTo(0, 6); c.bezierCurveTo(-14, -4, -8, -14, 0, -7); c.bezierCurveTo(8, -14, 14, -4, 0, 6); c.closePath(); c.fillStyle = full ? '#ff4d6d' : 'rgba(20,10,30,0.6)'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#2a0a18'; c.stroke(); c.restore(); }
  function drawRevolver(c) {
    const bx = W - 120, by = H + 30, ang = Math.atan2(P.cy - by, P.cx - bx), rc = P.recoil; c.save(); c.translate(bx - Math.cos(ang) * rc * 22, by - Math.sin(ang) * rc * 22); c.rotate(ang - rc * 0.18); c.lineJoin = 'round'; c.lineWidth = 3; c.strokeStyle = OUT;
    c.fillStyle = '#6b4423'; c.save(); c.rotate(-0.9); c.fillRect(-20, -6, 18, 56); c.strokeRect(-20, -6, 18, 56); c.restore(); const g = c.createLinearGradient(0, -14, 0, 14); g.addColorStop(0, '#d8dde8'); g.addColorStop(1, '#6a7088'); c.fillStyle = g; c.fillRect(0, -9, 170, 18); c.strokeRect(0, -9, 170, 18); c.fillRect(160, -13, 14, 6); E2(c, 22, 0, 22, 20, '#9aa3b8'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + P.reload * 6; c.fillStyle = '#444'; c.beginPath(); c.arc(22 + Math.cos(a) * 11, Math.sin(a) * 11, 4, 0, TAU); c.fill(); }
    if (P.flash > 0) { c.fillStyle = '#fff2a0'; c.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = i % 2 ? 16 : 46; c.lineTo(180 + Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill(); } c.restore();
  }
  function drawHUD(c) {
    for (let i = 0; i < P.maxH; i++) heart(c, 30 + i * 32, 30, 1.5, i < P.hearts);
    PG.ui.text(c, 'WAVE ' + WV.n, W / 2, 22, { size: 24, color: '#ffe9b0', stroke: '#2a1408' }); const left = WV.total - WV.kills - WV.civ; PG.ui.text(c, WV.boss ? 'BOSS WAVE' : Math.max(0, WV.total - WV.spawned) + ' to come', W / 2, 46, { size: 13, color: '#fff', stroke: '#2a1408' });
    PG.ui.text(c, S.score.toLocaleString(), W - 20, 24, { size: 32, align: 'right', color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, 'BEST ' + Math.max(S.hi, S.score).toLocaleString(), W - 20, 50, { size: 12, align: 'right', color: '#fff', stroke: '#2a1408' });
    if (P.combo > 1) PG.ui.text(c, 'COMBO x' + Math.min(3, 1 + 0.1 * P.combo).toFixed(1), 30, 66, { size: 20, align: 'left', color: '#ffb703', stroke: '#3b2200' });
    for (let i = 0; i < P.maxAmmo; i++) { const x = 26 + i * 15, y = H - 66, on = i < P.ammo; c.fillStyle = on ? '#e8b64a' : 'rgba(30,20,30,0.6)'; c.strokeStyle = OUT; c.lineWidth = 2; c.beginPath(); c.rect(x, y, 10, 28); c.fill(); c.stroke(); if (on) { c.fillStyle = '#c47a2a'; c.fillRect(x, y, 10, 9); } }
    const br = { x: 20, y: H - 32, w: 120, h: 26 }; S.btn.rel = br; c.fillStyle = P.reload > 0 ? '#ff9f1c' : 'rgba(30,20,50,0.75)'; c.fillRect(br.x, br.y, br.w, br.h); PG.ui.text(c, P.reload > 0 ? 'RELOADING' : P.ammo === 0 ? 'RELOAD! (R)' : 'RELOAD (R)', br.x + br.w / 2, br.y + br.h / 2, { size: 12, color: '#fff' });
    if (P.reload > 0) { c.fillStyle = '#ffe066'; c.fillRect(br.x, br.y + br.h - 4, br.w * (1 - P.reload / (1.0 * P.relK)), 4); }
    const dw = 260, dx = W / 2 - dw / 2, dy = H - 30, full = P.meter >= 100; S.btn.de = { x: dx, y: dy - 6, w: dw, h: 26 }; c.fillStyle = 'rgba(20,10,30,0.7)'; c.fillRect(dx - 2, dy - 2, dw + 4, 18); c.fillStyle = P.dead > 0 ? '#ff6b6b' : full ? ((Math.floor(S.t * 6) % 2) ? '#ffe066' : '#ff9f1c') : '#c0392b'; c.fillRect(dx, dy, dw * (P.dead > 0 ? P.dead / P.deLen : P.meter / 100), 14);
    PG.ui.text(c, P.dead > 0 ? 'DEAD EYE' : full ? 'DEAD EYE READY (E)' : 'DEAD EYE', W / 2, dy + 7, { size: 11, color: '#fff', stroke: '#000' });
  }
  function drawCross(c) {
    const x = P.cx, y = P.cy, r = P.dead > 0 ? 26 : 20; c.save(); c.translate(x, y); c.strokeStyle = P.reload > 0 ? '#ff9f1c' : P.dead > 0 ? '#ff4d4d' : '#fff'; c.lineWidth = 3; c.shadowColor = '#000'; c.shadowBlur = 4; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.moveTo(-r - 8, 0); c.lineTo(-r + 8, 0); c.moveTo(r - 8, 0); c.lineTo(r + 8, 0); c.moveTo(0, -r - 8); c.lineTo(0, -r + 8); c.moveTo(0, r - 8); c.lineTo(0, r + 8); c.stroke();
    if (P.reload > 0) { c.strokeStyle = '#ffe066'; c.beginPath(); c.arc(0, 0, r + 8, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - P.reload / P.relK)); c.stroke(); } c.restore();
  }
  function panelBox(c, x, y, w, h, stroke) { PG.ui.panel(c, x, y, w, h, { color: 'rgba(48,20,30,0.97)', stroke: stroke, lineWidth: 4 }); }
  function drawTitle(c) {
    c.fillStyle = 'rgba(30,8,30,0.3)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'SALOON', W / 2 - 120, 92, { size: 96, color: '#ffe9b0', stroke: '#2a1408', shadow: 'rgba(0,0,0,0.5)', rotate: -0.03 + Math.sin(S.t * 1.3) * 0.01 }); PG.ui.text(c, 'SHOWDOWN', W / 2 + 70, 170, { size: 84, color: '#ff7b54', stroke: '#2a1408', shadow: 'rgba(0,0,0,0.5)', rotate: 0.03 + Math.sin(S.t * 1.1) * 0.01 });
    PG.ui.text(c, 'Sheriff Cluck vs. the raccoons. Spare the mayor.', W / 2, 218, { size: 17, color: '#fff', stroke: '#2a1408' });
    const b = { x: W / 2 - 150, y: 440, w: 300, h: 62, label: 'DRAW!', color: '#2fbf71', size: 30 }; S.btn.play = b; PG.ui.button(game, c, b); PG.ui.text(c, 'BEST ' + S.hi.toLocaleString(), W - 20, 24, { size: 16, align: 'right', color: '#ffe066', stroke: '#3b2200' });
  }
  function drawClear(c) {
    S.btn = {}; c.fillStyle = 'rgba(20,6,20,0.8)'; c.fillRect(0, 0, W, H); panelBox(c, W / 2 - 280, 70, 560, 380, '#9bf6a0'); PG.ui.text(c, 'WAVE ' + WV.n + ' CLEARED', W / 2, 118, { size: 46, color: '#9bf6a0', stroke: '#10331a' });
    const L = [['Outlaws down', WV.kills], ['Accuracy', Math.round(WV.acc * 100) + '%   +' + WV.accB], ['No damage', WV.flawless ? 'FLAWLESS +500' : 'no'], ['Wave bonus', '+' + 100 * WV.n]]; L.forEach((l, i) => { PG.ui.text(c, l[0], W / 2 - 200, 186 + i * 36, { size: 20, align: 'left', color: '#d9c8ff' }); PG.ui.text(c, String(l[1]), W / 2 + 200, 186 + i * 36, { size: 20, align: 'right', color: '#fff' }); });
    PG.ui.text(c, 'SCORE ' + S.score.toLocaleString(), W / 2, 356, { size: 34, color: '#ffe066', stroke: '#3b2200' }); if (WV.pt > 1.2) { const b = { x: W / 2 - 120, y: 384, w: 240, h: 52, label: 'CONTINUE', color: '#2fbf71', size: 26 }; S.btn.go = b; PG.ui.button(game, c, b); }
  }
  function drawPerk(c) {
    S.btn = {}; c.fillStyle = 'rgba(20,6,20,0.85)'; c.fillRect(0, 0, W, H); PG.ui.text(c, 'PICK A PERK', W / 2, 80, { size: 50, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, 'click a card or press 1-3', W / 2, 118, { size: 15, color: '#d9c8ff' });
    WV.perks.forEach((p, i) => { const b = { x: 70 + i * 288, y: 160, w: 260, h: 250 }; S.btn['p' + i] = b; panelBox(c, b.x, b.y, b.w, b.h, '#ffb703'); PG.ui.text(c, String(i + 1), b.x + 28, b.y + 30, { size: 30, color: '#ffb703', stroke: '#2a1408' }); PG.ui.text(c, p.name, b.x + b.w / 2, b.y + 100, { size: 26, color: '#fff', stroke: '#14062b' }); PG.ui.text(c, p.desc, b.x + b.w / 2, b.y + 150, { size: 16, color: '#d9c8ff' }); });
  }
  function drawOver(c) {
    S.btn = {}; const k = clamp(S.endT * 2, 0, 1); c.fillStyle = 'rgba(20,6,20,' + 0.88 * k + ')'; c.fillRect(0, 0, W, H); panelBox(c, W / 2 - 270, 56, 540, 408, '#ff5d73');
    PG.ui.text(c, 'YOU\'RE CHICKEN FEED', W / 2, 108, { size: 44, color: '#ff8fa3', stroke: '#14062b' }); PG.ui.text(c, 'Fell on wave ' + S.wave + '. The raccoons demand a rematch.', W / 2, 148, { size: 15, color: '#d9c8ff' });
    PG.ui.text(c, S.score.toLocaleString(), W / 2, 238, { size: 72, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, '"' + rankOf(S.score) + '"', W / 2, 304, { size: 30, color: '#9bf6a0', stroke: '#10331a' }); PG.ui.text(c, (S.newHi ? 'NEW BEST! ' : 'BEST ') + S.hi.toLocaleString() + '    best combo ' + P.best, W / 2, 346, { size: 17, color: '#ffe066' });
    const b = { x: W / 2 - 120, y: 384, w: 240, h: 54, label: 'REMATCH!', color: '#2fbf71', size: 28 }; S.btn.again = b; PG.ui.button(game, c, b);
  }
  function drawUI(c) {
    if (S.mode === 'title') { S.btn = {}; drawTitle(c); return; }
    if (S.mode === 'play' || S.mode === 'wave' || S.mode === 'dying') { drawHUD(c); drawRevolver(c); }
    for (const t of texts) PG.ui.text(c, t.s, t.x, t.y, { size: t.size, color: t.c, stroke: '#14062b', alpha: Math.max(0, 1 - t.t / 1.2) });
    if (ann) { const k = Math.min(1, (ann.max - ann.t) * 6, ann.t * 3); PG.ui.text(c, ann.s, W / 2, 220, { size: ann.size, color: ann.c, stroke: '#14062b', shadow: 'rgba(0,0,0,0.5)', scale: 0.6 + 0.4 * k, alpha: k }); }
    if (S.mode === 'wave') PG.ui.text(c, WAVETXT[(WV.n - 1) % WAVETXT.length], W / 2, 290, { size: 18, color: '#fff', stroke: '#2a1408', alpha: Math.min(1, WV.pt * 2) });
    if (S.mode === 'play' || S.mode === 'wave') drawCross(c);
    if (S.mode === 'clear') drawClear(c); else if (S.mode === 'perk') drawPerk(c); else if (S.mode === 'over') drawOver(c);
  }
  window.__ss = { S: S, P: () => P, WV: () => WV, T: () => T, setAuto: (v) => { S.auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
