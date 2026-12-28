/* KOALA CANNON - PreGames
 * The Rude Possums built forts out of crates, stone, glass and TNT. You have a cannon and a pile of koalas.
 * Aim: drag back from the cannon (mouse/touch) or UP/DOWN = angle, LEFT/RIGHT = power, SPACE = fire.
 * In flight: SPACE / click triggers the koala's ability (dash, split, boom).  R: restart level.
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU, rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'koala-cannon', title: 'Koala Cannon', width: W, height: H, bg: '#8fd3ff' });
  const audio = game.audio, input = game.input, fx = game.fx;
  const GY = 440, WORLD = 1320, CX = 150, CY = GY - 46, GK = 1100, GB = 1500;
  const RANKS = [[0, 'Joey Launcher'], [4000, 'Pouch Rocket'], [10000, 'Eucalyptus Engineer'], [20000, 'Outback Artillery'], [34000, 'Demolition Drop-Bear'], [52000, 'Possum Pulveriser'], [75000, 'Grand Marshal Koala']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };
  const LVN = ['Possum Picnic', 'Crate Expectations', 'The Wooden Spoon', 'Bridge Over Troubled Possums', 'Fort Knock', 'Glass House Party', 'Stone Cold Possum', 'TNT: Tiny Nasty Treats', 'Castle of Cards', 'Double Trouble', 'The Big Possum Theory', 'Possum Armageddon'];
  const MAT = {
    crate: { w: 40, h: 40, hp: 26, den: 1, col: '#c98a4a', dk: '#8a5a2a' }, stone: { w: 40, h: 40, hp: 75, den: 2.4, col: '#9a9aa8', dk: '#5e5e70' }, glass: { w: 40, h: 40, hp: 9, den: 0.6, col: 'rgba(170,230,255,0.7)', dk: 'rgba(90,170,210,0.8)' },
    ice: { w: 40, h: 40, hp: 15, den: 0.8, col: '#cfeeff', dk: '#8cc4e8' }, tnt: { w: 40, h: 40, hp: 7, den: 1, col: '#d6402f', dk: '#8a1f14' }, plankH: { w: 110, h: 18, hp: 22, den: 1, col: '#d9a35f', dk: '#8a5a2a' },
    plankV: { w: 18, h: 90, hp: 22, den: 1, col: '#d9a35f', dk: '#8a5a2a' }, slabH: { w: 110, h: 18, hp: 60, den: 2.4, col: '#a8a8b8', dk: '#5e5e70' }
  };
  const KT = { koala: { n: 'Koala', col: '#9aa0b0', dmg: 0.2 }, dash: { n: 'Dash Koala', col: '#e63946', dmg: 0.22 }, split: { n: 'Triple Koala', col: '#ffd23f', dmg: 0.16 }, bomb: { n: 'Boom Koala', col: '#444', dmg: 0.2 } };
  const QUIPS = ["Not my gazebo!", 'Ow, my dignity', 'Play dead? Too late', 'Tell Mum I tried', "I'm a possum, not a pinata!", 'This was a bad fort', 'Rude!'];
  const SONG = (function () {
    const ch = [[43, 47, 50], [40, 43, 47], [45, 48, 52], [38, 42, 45]], bass = [], arp = [], lead = [], r = PG.seeded(31), sc = [67, 69, 71, 74, 76];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 4 === 0 ? c[0] : 0); arp.push(i % 2 === 1 ? c[(i >> 1) % 3] + 12 : 0); lead.push(i % 4 === 2 && r() < 0.65 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 116, bass: bass, arp: arp, lead: lead, leadType: 'square', drums: 'k..hs..hk.khs..h' };
  })();

  const S = { mode: 'title', t: 0, btn: {}, hi: PG.save.get('kc-hi', 0), prog: PG.save.get('kc-prog', []), auto: /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : ''), started: false, level: 1, score: 0, lvScore: 0, base: 0, endT: 0, cam: 0, ang: 0.8, pow: 640, drag: null, kbd: false, shots: 0 };
  let B = [], PS = [], PR = [], Q = [], parts = [], texts = [], ann = null, L = null, bot = { t: 0, plan: null };
  const sfxT = {};
  function say(s, col, t, size) { ann = { s: s, c: col || '#fff', t: t || 1.5, max: t || 1.5, size: size || 54 }; }
  function ptext(s, x, y, col, size) { texts.push({ s: s, x: x, y: y, c: col || '#fff', size: size || 20, t: 0 }); }
  function puff(x, y, n, col, spd, g) { for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(30, spd || 160); parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, g: g === undefined ? 400 : g, life: 0, max: rand(0.3, 0.9), col: col, r: rand(2, 5) }); } }
  function sfx(n, p) { const k = n + (p || 1); if (S.t - (sfxT[k] || -1) > 0.06) { sfxT[k] = S.t; audio.sfx(n, p); } }

  /* ---------- level building ---------- */
  function mkBlock(type, cx, cy) { const m = MAT[type]; return { kind: 'blk', type: type, w: m.w, h: m.h, x: cx, y: cy, vx: 0, vy: 0, hp: m.hp, maxHp: m.hp, mass: m.w * m.h * m.den / 1000, sleep: true, still: 0, flash: 0, rest: false }; }
  function mkPossum(cx, cy, helmet) { return { kind: 'pos', type: 'pos', w: 30, h: 30, x: cx, y: cy, vx: 0, vy: 0, hp: helmet ? 14 : 6, maxHp: helmet ? 14 : 6, mass: 0.9, sleep: true, still: 0, flash: 0, helmet: !!helmet, dead: 0, rest: false }; }
  function stackAt(x, types) { types.forEach((t, i) => { const m = MAT[t]; B.push(mkBlock(t, x, GY - m.h / 2 - i * 40)); }); return types.length; }
  function tower(x, types, helm) { const n = stackAt(x, types); B.push(mkPossum(x, GY - n * 40 - 15, helm)); }
  function house(x, mt, helm) { const p = mt, cen = GY - 45; B.push(mkBlock('plankV', x - 40, cen), mkBlock('plankV', x + 40, cen)); B.push(mkPossum(x, GY - 15)); const top = mt === 'slabH' ? 'slabH' : 'plankH'; B.push(mkBlock(top, x, GY - 90 - 9)); B.push(mkBlock('crate', x - 25, GY - 90 - 18 - 20), mkBlock('crate', x + 25, GY - 90 - 18 - 20)); B.push(mkPossum(x, GY - 90 - 18 - 15, helm)); }
  function bridge(x, mt, helm) { const n = 3; for (let i = 0; i < n; i++) { B.push(mkBlock(mt, x - 55, GY - 20 - i * 40), mkBlock(mt, x + 55, GY - 20 - i * 40)); } B.push(mkBlock('plankH', x, GY - 120 - 9)); B.push(mkPossum(x, GY - 15)); B.push(mkPossum(x - 25, GY - 120 - 18 - 15, helm)); B.push(mkBlock('glass', x + 25, GY - 120 - 18 - 20)); }
  function fort(x, mt, tnt, helm) { for (let c = 0; c < 2; c++) for (let r = 0; r < 3; r++) B.push(mkBlock(mt, x + c * 40, GY - 20 - r * 40)); B.push(mkPossum(x + 70, GY - 15)); B.push(mkBlock(tnt ? 'tnt' : 'crate', x + 100, GY - 20)); B.push(mkPossum(x + 20, GY - 120 - 15, helm)); }
  function build(n) {
    B = []; PR = []; Q = []; parts = []; texts = []; const rng = PG.seeded(500 + n * 17), pickr = (a) => a[Math.floor(rng() * a.length)];
    const mats = n < 3 ? ['crate'] : n < 6 ? ['crate', 'ice', 'glass'] : n < 9 ? ['crate', 'stone', 'glass', 'ice'] : ['crate', 'stone', 'stone', 'glass'];
    const tpls = n < 3 ? ['tower', 'tower', 'house'] : n < 6 ? ['tower', 'house', 'bridge', 'fort'] : ['tower', 'house', 'bridge', 'fort', 'fort'], count = n < 3 ? 2 : n < 7 ? 2 + (n % 2) : 3, helm = n >= 5; let x = 560 + (n < 4 ? 120 : 0);
    for (let i = 0; i < count; i++) {
      const t = pickr(tpls), mt = pickr(mats.filter((m) => m !== 'glass' && m !== 'ice')) || 'crate', hh = helm && rng() < 0.45; if (t === 'tower') { const h = 2 + Math.floor(rng() * 3), ty = []; for (let k = 0; k < h; k++) ty.push(pickr(mats)); tower(x, ty, hh); x += 90; } else if (t === 'house') { house(x, mt === 'stone' && n > 6 ? 'slabH' : 'plankH', hh); x += 130; } else if (t === 'bridge') { bridge(x, mt, hh); x += 170; } else { fort(x, mt, n >= 8 || rng() < 0.4, hh); x += 150; }
      if (n >= 8 && rng() < 0.6) B.push(mkBlock('tnt', x - 40, GY - 20));
    }
    if (n >= 8) { B.push(mkBlock('tnt', 540, GY - 20)); }
    const k = 4 + Math.floor(n / 3), types = ['koala']; if (n >= 2) types.push('dash'); if (n >= 4) types.push('split'); if (n >= 6) types.push('bomb'); for (let i = 0; i < k; i++) Q.push(i === 0 ? 'koala' : pick(types));
    L = { n: n, ks: Q.length, kLeft: Q.length, possums: B.filter((b) => b.kind === 'pos').length, t: 0, state: 'aim', idle: 0, cur: null, endT: 0, win: false, stars: 0, sc0: S.score };
    S.cam = 0; S.ang = 0.75; S.pow = 650; S.drag = null; S.lvScore = 0; S.shots = 0;
  }
  function startLevel(n) { if (!S.started) { S.started = true; game.report('start'); } S.level = n; S.mode = 'play'; S.score = S.base; build(n); audio.music.start(SONG); say('LEVEL ' + n, '#fff', 2, 54); }
  function startRun() { S.base = 0; S.score = 0; S.started || (S.started = true, game.report('start')); startLevel(1); }

  /* ---------- physics ---------- */
  function wake(b) { b.sleep = false; b.still = 0; }
  function wakeAbove(x, y, w) { for (const o of B) if (o.sleep && o.y < y + 5 && Math.abs(o.x - x) < (o.w + w) / 2 + 6 && Math.abs(o.y - y) < 160) wake(o); }
  function damage(b, d, px, py) {
    if (b.dead) return; if (d < 1) return; b.hp -= d; b.flash = 0.12; if (b.hp <= 0) killB(b, px, py);
  }
  function killB(b, px, py) {
    if (b.dead || b.gone) return; if (b.kind === 'pos') { b.dead = 0.01; b.gone = false; S.score += 500; S.lvScore += 500; ptext('+500', b.x, b.y - 30, '#ffe066', 26); ptext(pick(QUIPS), b.x, b.y - 54, '#fff', 14); sfx('blep'); sfx('pop', 0.8); puff(b.x, b.y, 22, '#aab', 240, 500); fx.shake(5); return; }
    b.gone = true; const pts = b.type === 'stone' || b.type === 'slabH' ? 120 : 60; S.score += pts; S.lvScore += pts; ptext('+' + pts, b.x, b.y - 20, '#fff', 15); sfx(b.type === 'glass' || b.type === 'ice' ? 'pop' : 'thud', b.type === 'stone' ? 0.6 : 1.2); puff(b.x, b.y, 12, MAT[b.type].col, 220, 600);
    if (b.type === 'tnt') explode(b.x, b.y, 150, 90); wakeAbove(b.x, b.y, b.w);
  }
  function explode(x, y, r, pw) {
    sfx('explode'); fx.shake(14); puff(x, y, 40, '#ff9f1c', 380, 200); puff(x, y, 18, '#444', 200, 100); parts.push({ x: x, y: y, vx: 0, vy: 0, g: 0, life: 0, max: 0.35, col: 'rgba(255,200,80,0.6)', r: r, ring: true });
    for (const o of B) { if (o.gone || o.dead) continue; const dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy); if (d < r + o.w / 2 && d > 0.01) { const k = 1 - d / (r + o.w / 2); wake(o); o.vx += dx / d * pw * 9 * k / Math.max(0.6, o.mass * 0.6); o.vy += dy / d * pw * 9 * k / Math.max(0.6, o.mass * 0.6) - 150 * k; damage(o, pw * 0.8 * k * (o.kind === 'pos' ? 2 : 1), x, y); } }
    for (const p of PR) { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy); if (d < r && d > 0.01 && !p.fromBomb) { p.vx += dx / d * 300; p.vy += dy / d * 300; } }
  }
  function stepBodies(dt) {
    for (const a of B) { if (a.gone) continue; if (a.dead) { a.dead += dt; if (a.dead > 0.5) a.gone = true; continue; } a.flash = Math.max(0, a.flash - dt); if (a.sleep) continue; a.vy += GB * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.rest = false;
      if (a.y + a.h / 2 > GY) { a.y = GY - a.h / 2; if (a.vy > 160 && a.kind === 'pos') damage(a, (a.vy - 160) * 0.03, a.x, a.y); if (a.vy > 220 && a.kind === 'blk') damage(a, (a.vy - 220) * 0.02, a.x, a.y); a.vy = a.vy > 80 ? -a.vy * 0.1 : 0; a.vx *= 0.8; a.rest = true; }
      if (a.x - a.w / 2 < 520 - 40 && a.kind === 'blk') { /* keep away from cannon area softly */ } }
    for (let i = 0; i < B.length; i++) { const a = B[i]; if (a.gone || a.dead) continue; for (let j = i + 1; j < B.length; j++) { const b = B[j]; if (b.gone || b.dead || (a.sleep && b.sleep)) continue;
      const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2), oy = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2); if (ox <= 0.2 || oy <= 0.2) continue;
      const ia = 1 / a.mass, ib = 1 / b.mass, tot = ia + ib; if (a.sleep) { wake(a); } if (b.sleep) { wake(b); }
      if (ox < oy) { const s = a.x < b.x ? -1 : 1, push = ox; a.x += s * push * ia / tot; b.x -= s * push * ib / tot; const vrel = (a.vx - b.vx); if ((vrel * s) < 0) { const imp = -(1 + 0.1) * vrel / tot; a.vx += imp * ia; b.vx -= imp * ib; if (Math.abs(vrel) > 120) { const d = (Math.abs(vrel) - 120) * 0.05 * Math.min(a.mass, b.mass); damage(a, d * (a.kind === 'pos' ? 2.2 : 1) * 0.6, a.x, a.y); damage(b, d * (b.kind === 'pos' ? 2.2 : 1) * 0.6, b.x, b.y); } } }
      else { const s = a.y < b.y ? -1 : 1; a.y += s * oy * ia / tot; b.y -= s * oy * ib / tot; const vrel = (a.vy - b.vy); if ((vrel * s) < 0) { const imp = -(1 + 0.05) * vrel / tot; a.vy += imp * ia; b.vy -= imp * ib; if (Math.abs(vrel) > 160) { const d = (Math.abs(vrel) - 160) * 0.05 * Math.min(a.mass, b.mass) * 1.5; damage(a, d * (a.kind === 'pos' ? 2.2 : 1), a.x, a.y); damage(b, d * (b.kind === 'pos' ? 2.2 : 1), b.x, b.y); } } const f = 0.86; a.vx *= f; b.vx *= f; if (s < 0) a.rest = true; else b.rest = true; } } }
    for (const a of B) { if (a.gone || a.sleep || a.dead) continue; if (Math.abs(a.vx) + Math.abs(a.vy) < 14) { a.still += dt; if (a.still > 0.5) { a.sleep = true; a.vx = a.vy = 0; } } else a.still = 0; if (a.x < 300 || a.x > WORLD + 80) { if (a.kind === 'pos') killB(a); else a.gone = true; } }
  }
  function stepProj(p, dt) {
    p.t += dt; p.vy += GK * dt * (p.heavy ? 1.3 : 1); p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vx * dt * 0.02; if (p.trail) { p.trail.push([p.x, p.y]); if (p.trail.length > 14) p.trail.shift(); }
    for (const b of B) { if (b.gone || b.dead) continue; const nx = clamp(p.x, b.x - b.w / 2, b.x + b.w / 2), ny = clamp(p.y, b.y - b.h / 2, b.y + b.h / 2), dx = p.x - nx, dy = p.y - ny, d = Math.hypot(dx, dy); if (d >= p.r) continue;
      let nxn, nyn; if (d > 0.001) { nxn = dx / d; nyn = dy / d; } else { nxn = -Math.sign(p.vx) || -1; nyn = 0; } p.x += nxn * (p.r - d); p.y += nyn * (p.r - d); const vn = p.vx * nxn + p.vy * nyn; if (vn >= 0) continue; const sp = Math.hypot(p.vx, p.vy), kd = KT[p.type].dmg;
      wake(b); const mp = 2.6, tot = 1 / mp + 1 / b.mass, imp = -(1 + 0.25) * vn / tot; p.vx += imp / mp * nxn; p.vy += imp / mp * nyn; b.vx -= imp / b.mass * nxn; b.vy -= imp / b.mass * nyn; b.vx = clamp(b.vx, -900, 900); b.vy = clamp(b.vy, -900, 900);
      const dmg = Math.abs(vn) * kd * (b.kind === 'pos' ? 1.5 : 1); if (Math.abs(vn) > 60) { damage(b, dmg, p.x, p.y); sfx('thud', 0.7 + Math.random() * 0.5); fx.shake(Math.min(5, Math.abs(vn) / 200)); puff(p.x, p.y, 4, '#fff', 100, 300); p.hit = true; } wakeAbove(b.x, b.y, b.w); }
    if (p.y + p.r > GY) { p.y = GY - p.r; if (p.vy > 100) { puff(p.x, GY, 6, '#b08a5a', 120, 300); sfx('thud', 0.6); p.hit = true; } p.vy = -p.vy * 0.25; p.vx *= 0.7; if (Math.abs(p.vy) < 40) p.vy = 0; p.rolled = (p.rolled || 0) + dt; }
    if (p.type === 'bomb' && p.armed && p.t > p.fuse) { explodeP(p); }
    if (p.x > WORLD + 200 || p.x < -100) p.dead = true; if (Math.hypot(p.vx, p.vy) < 25 && p.y + p.r >= GY - 2) { p.still = (p.still || 0) + dt; if (p.still > 0.7) p.dead = true; } else p.still = 0; if (p.t > 9) p.dead = true;
  }
  function explodeP(p) { p.dead = true; explode(p.x, p.y, 120, 70); }
  function ability(p) {
    if (!p || p.used || p.dead) return; p.used = true; if (p.type === 'dash') { const sp = Math.hypot(p.vx, p.vy); p.vx = p.vx / sp * (sp + 520); p.vy = p.vy / sp * (sp + 520) * 0.9; sfx('whoosh', 1.5); puff(p.x, p.y, 12, '#ff6b6b', 200, 0); say('ZOOM!', '#ff6b6b', 0.5, 34); }
    else if (p.type === 'split') { sfx('whoosh', 1.1); for (const a of [-0.25, 0.25]) { const sp = Math.hypot(p.vx, p.vy), an = Math.atan2(p.vy, p.vx) + a; PR.push({ type: 'split', x: p.x, y: p.y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, r: 11, t: p.t, rot: 0, used: true, trail: [] }); } p.vy -= 0; puff(p.x, p.y, 10, '#ffe066', 160, 0); say('TRIPLE!', '#ffe066', 0.5, 34); }
    else if (p.type === 'bomb') { explodeP(p); say('BOOM!', '#ff9f1c', 0.5, 40); }
  }
  function fire() {
    if (L.state !== 'aim' || Q.length === 0) return; const type = Q.shift(), v = S.pow, a = S.ang; L.kLeft = Q.length; const p = { type: type, x: CX + Math.cos(a) * 62, y: CY - Math.sin(a) * 62, vx: Math.cos(a) * v, vy: -Math.sin(a) * v, r: type === 'bomb' ? 15 : 14, t: 0, rot: 0, used: false, trail: [], armed: type === 'bomb', fuse: 99 };
    PR.push(p); L.cur = p; L.state = 'fly'; L.idle = 0; S.shots++; sfx('shoot', 0.8); sfx('whoosh', 0.7); fx.shake(6); puff(p.x, p.y, 16, '#ddd', 200, 0); L.recoil = 1; if (type === 'bomb') p.fuse = 99;
  }

  /* ---------- update ---------- */
  function trajectory(a, v, n, dtp) { const pts = []; let x = CX + Math.cos(a) * 62, y = CY - Math.sin(a) * 62, vx = Math.cos(a) * v, vy = -Math.sin(a) * v; for (let i = 0; i < n; i++) { vy += GK * dtp; x += vx * dtp; y += vy * dtp; pts.push([x, y]); if (y > GY) break; } return pts; }
  function botPlan() {
    const alive = B.filter((b) => b.kind === 'pos' && !b.gone && !b.dead); if (!alive.length) return null; const tgt = pick(alive); let best = null, bd = 1e9;
    for (let a = 0.25; a < 1.35; a += 0.02) for (let v = 380; v <= 980; v += 20) { let x = CX + Math.cos(a) * 62, y = CY - Math.sin(a) * 62, vx = Math.cos(a) * v, vy = -Math.sin(a) * v, md = 1e9; for (let i = 0; i < 160; i++) { vy += GK / 60; x += vx / 60; y += vy / 60; const d = Math.hypot(x - tgt.x, y - tgt.y); if (d < md) md = d; if (x > tgt.x + 50 || y > GY) break; } if (md < bd) { bd = md; best = [a, v]; } }
    return best ? [best[0] + rand(-0.03, 0.03), best[1] * rand(0.96, 1.04)] : null;
  }
  function endCheck(dt) {
    const alive = B.filter((b) => b.kind === 'pos' && !b.gone && !b.dead).length;
    if (alive === 0 && L.state !== 'won') { L.state = 'won'; L.endT = 0; L.settleT = 0; return; }
  }
  const scene = {
    enter() { }, update(dt) {
      S.t += dt; dt = Math.min(dt, 1 / 30); for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life += dt; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.life > q.max) parts.splice(i, 1); }
      for (let i = texts.length - 1; i >= 0; i--) { texts[i].t += dt; texts[i].y -= 28 * dt; if (texts[i].t > 1.3) texts.splice(i, 1); } if (ann) { ann.t -= dt; if (ann.t <= 0) ann = null; }
      if (S.mode === 'title') { if (!L) build(1); if (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.play || {}) || (S.auto && S.t > 0.3)) { audio.unlock(); audio.sfx('click'); S.mode = S.auto ? 'play' : 'menu'; if (S.auto) startRun(); } return; }
      if (S.mode === 'menu') { for (let i = 1; i <= 12; i++) if (S.btn['l' + i] && PG.ui.clicked(game, S.btn['l' + i]) && i <= unlocked()) { audio.sfx('click'); S.base = 0; startLevel(i); return; } return; }
      if (S.mode === 'over' || S.mode === 'done') { S.endT += dt; if (S.endT > 0.7 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.again || {}) || S.auto)) { audio.sfx('click'); if (S.mode === 'done' || S.auto && S.mode === 'done') { S.base = 0; startLevel(1); } else startLevel(S.level); } if (S.btn.menu && PG.ui.clicked(game, S.btn.menu)) { S.mode = 'menu'; audio.music.stop(); } return; }
      if (S.mode === 'clear') { S.endT += dt; if (S.endT > 0.8 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.next || {}) || S.auto)) { audio.sfx('click'); if (S.level >= 12) { finishRun(true); } else { S.base = S.score; startLevel(S.level + 1); } } return; }
      L.t += dt; if (L.recoil > 0) L.recoil = Math.max(0, L.recoil - dt * 5);
      if (L.state === 'aim') {
        const k = input, p = k.pointer;
        if (S.auto) { bot.t -= dt; if (bot.t <= 0) { if (!bot.plan) bot.plan = botPlan(); if (bot.plan) { S.ang += (bot.plan[0] - S.ang) * Math.min(1, dt * 6); S.pow += (bot.plan[1] - S.pow) * Math.min(1, dt * 6); if (Math.abs(S.ang - bot.plan[0]) < 0.01 && Math.abs(S.pow - bot.plan[1]) < 8) { S.ang = bot.plan[0]; S.pow = bot.plan[1]; fire(); bot.plan = null; bot.t = 0.2; } } } }
        else {
          if (k.down('ArrowUp', 'KeyW')) { S.ang = clamp(S.ang + dt * 0.9, 0.1, 1.45); S.kbd = true; } if (k.down('ArrowDown', 'KeyS')) { S.ang = clamp(S.ang - dt * 0.9, 0.1, 1.45); S.kbd = true; } if (k.down('ArrowRight', 'KeyD')) { S.pow = clamp(S.pow + dt * 300, 300, 1000); S.kbd = true; } if (k.down('ArrowLeft', 'KeyA')) { S.pow = clamp(S.pow - dt * 300, 300, 1000); S.kbd = true; }
          if (k.pressed('Space', 'Enter')) fire();
          if (p.pressed && Math.hypot(p.x - (CX - S.cam), p.y - CY) < 150) S.drag = true; if (S.drag && p.down) { const dx = (CX - S.cam) - p.x, dy = p.y - CY, d = Math.hypot(dx, dy); if (d > 12) { S.ang = clamp(Math.atan2(dy, dx), 0.1, 1.45); S.pow = clamp(d * 5.2, 300, 1000); } } if (S.drag && p.released) { S.drag = false; if (Math.hypot((CX - S.cam) - p.x, p.y - CY) > 30) fire(); }
        }
        S.cam += (0 - S.cam) * Math.min(1, dt * 3);
      }
      if (L.state === 'fly' || L.state === 'won') {
        const input2 = input; if (L.state === 'fly' && L.cur && !S.auto && (input2.pressed('Space') || input2.pointer.pressed)) ability(L.cur); if (L.state === 'fly' && L.cur && S.auto && L.cur.t > 0.25 && L.cur.type !== 'koala' && !L.cur.used) { const near = B.some((b) => !b.gone && Math.hypot(b.x - L.cur.x, b.y - L.cur.y) < 150 && b.x > L.cur.x - 20); if (near || L.cur.t > 0.9) ability(L.cur); }
        const sub = 3; for (let s = 0; s < sub; s++) { for (const p of PR) if (!p.dead) stepProj(p, dt / sub); stepBodies(dt / sub); }
        PR = PR.filter((p) => !p.dead); B = B.filter((b) => !b.gone);
        const lead = PR.length ? PR.reduce((m, p) => Math.max(m, p.x), 0) : null; const tgtCam = lead !== null ? clamp(lead - 380, 0, WORLD - W) : S.cam; S.cam += (tgtCam - S.cam) * Math.min(1, dt * 3);
        if (L.state === 'fly') { endCheck(dt); const moving = B.some((b) => !b.sleep && !b.dead && b.kind !== 'x'); if (!PR.length) { L.idle += dt; if (L.idle > 1.6 && !moving || L.idle > 3.5) { if (L.state === 'fly') { if (Q.length) { L.state = 'aim'; L.cur = null; } else if (L.idle > 2.2) { loseLevel(); } } } } else L.idle = 0; }
        else if (L.state === 'won') { L.settleT += dt; if (L.settleT > 1.8) winLevel(); }
      }
      if (L.state === 'dead') { }
    }, draw(c) { drawWorld(c); }, drawUI(c) { drawUI(c); }
  };
  const unlocked = () => Math.min(12, (S.prog.length || 0) + 1);
  function winLevel() {
    if (S.mode === 'clear') return; const left = Q.length, bonus = left * 1000; S.score += bonus; L.bonus = bonus; L.stars = left >= Math.ceil(L.ks / 2) ? 3 : left >= 1 ? 2 : 1; S.mode = 'clear'; S.endT = 0; audio.sfx('win'); audio.music.stop(); const pr = S.prog.slice(); pr[S.level - 1] = Math.max(pr[S.level - 1] || 0, L.stars); for (let i = 0; i < pr.length; i++) pr[i] = pr[i] || 1; S.prog = pr; PG.save.set('kc-prog', pr);
    if (S.score > S.hi) { S.hi = S.score; PG.save.set('kc-hi', S.hi); } game.report('gameover', { score: S.score, best: S.hi, level: S.level });
  }
  function loseLevel() { if (S.mode === 'over') return; S.mode = 'over'; S.endT = 0; L.state = 'lost'; audio.sfx('lose'); audio.music.stop(); S.score = S.base; if (S.score > S.hi) { S.hi = S.score; PG.save.set('kc-hi', S.hi); } S.failScore = S.base + S.lvScore; game.report('gameover', { score: S.base + S.lvScore, best: S.hi, level: S.level }); }
  function finishRun(w) { S.mode = 'done'; S.endT = 0; }

  /* ---------- drawing ---------- */
  const OUT = '#2a1a12';
  function E2(c, x, y, rx, ry, fill, rot) { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU); c.fill(); c.stroke(); }
  function drawKoala(c, x, y, r, type, rot, face) {
    c.save(); c.translate(x, y); c.rotate(rot || 0); c.lineWidth = 2.4; c.strokeStyle = OUT; c.lineJoin = 'round'; const col = KT[type].col;
    E2(c, -r * 0.9, -r * 0.8, r * 0.62, r * 0.62, col); E2(c, r * 0.9, -r * 0.8, r * 0.62, r * 0.62, col); E2(c, -r * 0.9, -r * 0.8, r * 0.34, r * 0.34, '#f4c6d4'); E2(c, r * 0.9, -r * 0.8, r * 0.34, r * 0.34, '#f4c6d4');
    E2(c, 0, 0, r, r * 0.95, col); E2(c, 0, r * 0.35, r * 0.62, r * 0.42, '#d9dce6'); E2(c, 0, r * 0.05, r * 0.3, r * 0.4, '#1a1a22'); c.fillStyle = '#fff'; c.beginPath(); c.arc(-r * 0.42, -r * 0.2, r * 0.22, 0, TAU); c.arc(r * 0.42, -r * 0.2, r * 0.22, 0, TAU); c.fill(); c.stroke(); c.fillStyle = OUT; c.beginPath(); c.arc(-r * 0.38, -r * 0.2, r * 0.1, 0, TAU); c.arc(r * 0.46, -r * 0.2, r * 0.1, 0, TAU); c.fill();
    if (type === 'dash') { c.fillStyle = '#e63946'; c.beginPath(); c.moveTo(-r * 0.9, r * 0.5); c.lineTo(r * 0.9, r * 0.5); c.lineTo(r * 1.5, r * 0.9); c.lineTo(r * 0.6, r * 0.8); c.lineTo(-r * 0.9, r * 0.85); c.closePath(); c.fill(); c.stroke(); } else if (type === 'split') { c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(-r * 0.8, -r * 0.6); c.lineTo(0, -r * 1.45); c.lineTo(r * 0.8, -r * 0.6); c.closePath(); c.fill(); c.stroke(); } else if (type === 'bomb') { c.fillStyle = '#222'; c.beginPath(); c.arc(0, -r * 1.05, r * 0.55, 0, TAU); c.fill(); c.stroke(); c.strokeStyle = '#ffb703'; c.beginPath(); c.moveTo(0, -r * 1.6); c.lineTo(r * 0.3, -r * 1.9); c.stroke(); c.fillStyle = (Math.floor(S.t * 12) % 2) ? '#ffd23f' : '#ff6b35'; c.beginPath(); c.arc(r * 0.3, -r * 1.9, 3, 0, TAU); c.fill(); }
    c.restore();
  }
  function drawPossum(c, b) {
    const dead = b.dead > 0; c.save(); c.translate(b.x, b.y); if (dead) { c.rotate(b.dead * 6); c.globalAlpha = Math.max(0, 1 - b.dead * 2); } c.lineWidth = 2.4; c.strokeStyle = OUT; c.lineJoin = 'round'; const f = b.flash > 0 ? '#fff' : '#b9b3c4', bl = Math.sin(S.t * 3 + b.x) > 0.95;
    c.strokeStyle = '#e8a0b0'; c.lineWidth = 3; c.beginPath(); c.moveTo(14, 8); c.quadraticCurveTo(26, 6 + Math.sin(S.t * 4 + b.x) * 3, 24, -6); c.stroke(); c.strokeStyle = OUT; c.lineWidth = 2.4;
    E2(c, -9, -14, 5, 7, f, -0.3); E2(c, 7, -14, 5, 7, f, 0.3); E2(c, 0, 1, 15, 14, f); c.fillStyle = '#f2eef8'; c.beginPath(); c.moveTo(-18, 6); c.lineTo(-4, 0); c.lineTo(-4, 12); c.closePath(); c.fill(); c.stroke(); E2(c, -18, 6, 3.2, 2.8, '#ff8fab');
    c.fillStyle = '#fff'; for (const ex of [-3, 8]) { c.beginPath(); c.arc(ex, -4, 4.4, 0, TAU); c.fill(); c.stroke(); } c.fillStyle = dead ? OUT : '#111'; c.beginPath(); c.arc(-4, -3, 1.9, 0, TAU); c.arc(7, -3, 1.9, 0, TAU); c.fill();
    c.strokeStyle = OUT; c.lineWidth = 2; c.beginPath(); c.moveTo(-1, -9); c.lineTo(-7, -7); c.moveTo(11, -9); c.lineTo(5, -7); c.stroke(); c.fillStyle = '#fff'; c.fillRect(-12, 8, 2.6, 4); c.fillRect(-8, 8, 2.6, 4);
    if (b.helmet) { c.fillStyle = '#b0b8c4'; c.beginPath(); c.ellipse(1, -12, 14, 9, 0, Math.PI, 0); c.fill(); c.stroke(); c.fillRect(-13, -12, 28, 3); }
    if (b.hp < b.maxHp * 0.5 && !dead) { c.strokeStyle = '#7a2a2a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-4, -12); c.lineTo(0, -6); c.stroke(); }
    c.restore();
  }
  function drawBlock(c, b) {
    const m = MAT[b.type], x = b.x - b.w / 2, y = b.y - b.h / 2, ex = 7, ey = 6, dmg = 1 - b.hp / b.maxHp, fl = b.flash > 0;
    c.lineWidth = 2; c.strokeStyle = OUT; c.lineJoin = 'round'; c.fillStyle = fl ? '#fff' : m.dk; c.beginPath(); c.moveTo(x + b.w, y); c.lineTo(x + b.w + ex, y - ey); c.lineTo(x + b.w + ex, y + b.h - ey); c.lineTo(x + b.w, y + b.h); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = fl ? '#fff' : PG.shade(b.type === 'glass' ? '#9fdcf5' : m.col.indexOf('rgba') === 0 ? '#cfeeff' : m.col, 0.25); c.beginPath(); c.moveTo(x, y); c.lineTo(x + ex, y - ey); c.lineTo(x + b.w + ex, y - ey); c.lineTo(x + b.w, y); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = fl ? '#fff' : m.col; c.beginPath(); c.rect(x, y, b.w, b.h); c.fill(); c.stroke();
    c.save(); c.beginPath(); c.rect(x, y, b.w, b.h); c.clip();
    if (b.type === 'crate' || b.type === 'plankH' || b.type === 'plankV') { c.strokeStyle = 'rgba(80,40,10,0.45)'; c.lineWidth = 1.5; if (b.w > b.h) { for (let i = 1; i < 3; i++) { c.beginPath(); c.moveTo(x, y + i * b.h / 3); c.lineTo(x + b.w, y + i * b.h / 3); c.stroke(); } } else { c.beginPath(); c.moveTo(x, y); c.lineTo(x + b.w, y + b.h); c.moveTo(x + b.w, y); c.lineTo(x, y + b.h); c.stroke(); c.strokeRect(x + 4, y + 4, b.w - 8, b.h - 8); } }
    else if (b.type === 'stone' || b.type === 'slabH') { c.fillStyle = 'rgba(0,0,0,0.18)'; for (const q of [[0.2, 0.3], [0.6, 0.6], [0.8, 0.2], [0.35, 0.8]]) { c.beginPath(); c.arc(x + q[0] * b.w, y + q[1] * b.h, 2.5, 0, TAU); c.fill(); } }
    else if (b.type === 'glass' || b.type === 'ice') { c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.moveTo(x + 4, y + b.h - 6); c.lineTo(x + 14, y + 4); c.lineTo(x + 20, y + 4); c.lineTo(x + 10, y + b.h - 6); c.fill(); }
    else if (b.type === 'tnt') { c.fillStyle = '#fff'; c.font = 'bold 14px sans-serif'; c.textAlign = 'center'; c.fillText('TNT', x + b.w / 2, y + b.h / 2 + 5); c.strokeStyle = '#222'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y + 10); c.lineTo(x + b.w, y + 10); c.moveTo(x, y + b.h - 10); c.lineTo(x + b.w, y + b.h - 10); c.stroke(); }
    if (dmg > 0.3) { c.strokeStyle = 'rgba(20,10,0,' + Math.min(0.8, dmg) + ')'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x + b.w * 0.2, y); c.lineTo(x + b.w * 0.4, y + b.h * 0.4); c.lineTo(x + b.w * 0.3, y + b.h * 0.7); c.moveTo(x + b.w * 0.4, y + b.h * 0.4); c.lineTo(x + b.w * 0.8, y + b.h * 0.6); c.stroke(); }
    c.restore();
  }
  function drawCannon(c) {
    const rec = (L && L.recoil) || 0, a = S.ang; c.save(); c.translate(CX, GY - 28); c.lineWidth = 3; c.strokeStyle = OUT; c.lineJoin = 'round';
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(4, 28, 56, 10, 0, 0, TAU); c.fill();
    c.save(); c.translate(0, -18); c.rotate(-a); c.translate(-rec * 12, 0); const g = c.createLinearGradient(0, -20, 0, 20); g.addColorStop(0, '#7a8296'); g.addColorStop(0.5, '#4a5062'); g.addColorStop(1, '#2a2e3a'); c.fillStyle = g; c.beginPath(); c.moveTo(-22, -18); c.lineTo(60, -14); c.lineTo(60, 14); c.lineTo(-22, 18); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#9aa2b8'; c.fillRect(56, -17, 10, 34); c.strokeRect(56, -17, 10, 34); c.fillStyle = '#222'; c.beginPath(); c.ellipse(66, 0, 3, 14, 0, 0, TAU); c.fill(); c.restore();
    c.fillStyle = '#a0612a'; c.beginPath(); c.moveTo(-40, 30); c.lineTo(-20, -8); c.lineTo(34, -8); c.lineTo(52, 30); c.closePath(); c.fill(); c.stroke(); E2(c, 0, 16, 24, 24, '#6a3d18'); E2(c, 0, 16, 9, 9, '#d9a35f'); for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(0, 16); c.lineTo(Math.cos(i * 1.05 + S.t * 0) * 24, 16 + Math.sin(i * 1.05) * 24); c.stroke(); }
    c.restore();
    if (L && L.state === 'aim' && Q.length) { drawKoala(c, CX - 40, GY - 22, 12, Q[0], 0); }
    for (let i = 1; i < Math.min(Q.length, 6); i++) drawKoala(c, CX - 40 - i * 30, GY - 12, 10, Q[i], 0);
  }
  function drawWorld(c) {
    const cam = S.cam; let g = c.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, '#5ab4f0'); g.addColorStop(0.7, '#bfe6ff'); g.addColorStop(1, '#ffe9c4'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const sx = 760 - cam * 0.03; g = c.createRadialGradient(sx, 90, 10, sx, 90, 140); g.addColorStop(0, 'rgba(255,250,200,1)'); g.addColorStop(1, 'rgba(255,240,180,0)'); c.fillStyle = g; c.fillRect(sx - 150, -60, 300, 300); c.fillStyle = '#fff6c8'; c.beginPath(); c.arc(sx, 90, 34, 0, TAU); c.fill();
    for (let i = 0; i < 5; i++) { const cx2 = ((i * 260 - cam * 0.08 + S.t * 6) % 1300 + 1300) % 1300 - 150; c.fillStyle = 'rgba(255,255,255,0.8)'; for (const q of [[0, 0, 40], [38, 8, 32], [-36, 10, 28]]) { c.beginPath(); c.arc(cx2 + q[0], 80 + (i % 3) * 36 + q[1], q[2], 0, TAU); c.fill(); } }
    const hills = (par, base, amp, col, fr, ph) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, GY); for (let x = 0; x <= W + 20; x += 20) c.lineTo(x, base - Math.abs(Math.sin((x + cam * par) * fr + ph)) * amp - Math.sin((x + cam * par) * fr * 2.3) * amp * 0.25); c.lineTo(W, GY); c.closePath(); c.fill(); };
    hills(0.1, 330, 60, '#9ab8d8', 0.006, 1); hills(0.25, 370, 40, '#7fb89a', 0.01, 3); hills(0.5, 405, 24, '#5fa070', 0.016, 5);
    for (let i = 0; i < 8; i++) { const tx = ((i * 190 - cam * 0.5) % 1600 + 1600) % 1600 - 200; c.fillStyle = '#5a3d28'; c.fillRect(tx, GY - 56, 7, 52); c.fillStyle = '#3f8a52'; for (const q of [[0, -62, 22], [-14, -48, 17], [16, -50, 18]]) { c.beginPath(); c.arc(tx + 3 + q[0], GY + q[1], q[2], 0, TAU); c.fill(); } }
    g = c.createLinearGradient(0, GY, 0, H); g.addColorStop(0, '#6bbf4a'); g.addColorStop(0.15, '#4f9a3a'); g.addColorStop(1, '#2f6a26'); c.fillStyle = g; c.fillRect(0, GY, W, H - GY);
    c.strokeStyle = 'rgba(20,60,20,0.35)'; c.lineWidth = 2; const vpx = W / 2 - cam * 0.2; for (let k = -16; k <= 16; k++) { c.beginPath(); c.moveTo(vpx + k * 70 - cam * 0.2 * 0, GY); c.lineTo(vpx + k * 260 - cam * 0.9 + cam * 0.2, H); c.stroke(); } for (let i = 1; i < 6; i++) { const y = GY + Math.pow(i / 5, 1.8) * (H - GY); c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.strokeStyle = 'rgba(20,60,20,0.2)'; c.stroke(); }
    c.fillStyle = '#7a5a30'; c.fillRect(0, GY - 2, W, 6);
    c.save(); c.translate(-cam, 0);
    for (const b of B) if (!b.gone) { c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(b.x + 8, GY + 5, b.w * 0.6, 5, 0, 0, TAU); c.fill(); }
    drawCannon(c);
    for (const b of B) { if (b.gone) continue; if (b.kind === 'pos') drawPossum(c, b); else drawBlock(c, b); }
    for (const p of PR) { if (p.trail) { c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 4; c.beginPath(); p.trail.forEach((t, i) => i ? c.lineTo(t[0], t[1]) : c.moveTo(t[0], t[1])); c.stroke(); } drawKoala(c, p.x, p.y, p.r, p.type, p.rot); }
    if (L && L.state === 'aim' && !S.auto) { const tr = trajectory(S.ang, S.pow, 70, 1 / 30); tr.forEach((q, i) => { if (i % 2) return; c.fillStyle = 'rgba(255,255,255,' + (0.9 - i / 90) + ')'; c.strokeStyle = OUT; c.lineWidth = 1.5; c.beginPath(); c.arc(q[0], q[1], 4, 0, TAU); c.fill(); c.stroke(); }); }
    for (const q of parts) { c.globalAlpha = Math.max(0, 1 - q.life / q.max); if (q.ring) { c.strokeStyle = q.col; c.lineWidth = 8; c.beginPath(); c.arc(q.x, q.y, q.r * (q.life / q.max), 0, TAU); c.stroke(); } else { c.fillStyle = q.col; c.beginPath(); c.arc(q.x, q.y, q.r, 0, TAU); c.fill(); } } c.globalAlpha = 1;
    for (const t of texts) PG.ui.text(c, t.s, t.x, t.y, { size: t.size, color: t.c, stroke: '#2a1a12', alpha: Math.max(0, 1 - t.t / 1.3) });
    c.restore();
    c.strokeStyle = '#2f8a2a'; c.lineWidth = 3; for (let i = 0; i < 44; i++) { const gx = ((i * 47 - cam * 1.3) % (W + 80) + W + 80) % (W + 80) - 40, gh = 12 + (i * 7) % 12; c.beginPath(); c.moveTo(gx, H); c.quadraticCurveTo(gx + Math.sin(S.t * 2 + i) * 4, H - gh * 0.6, gx + 6, H - gh); c.stroke(); }
  }
  function drawUI(c) {
    if (S.mode === 'title') { S.btn = {}; drawTitle(c); return; } if (S.mode === 'menu') { drawMenu(c); return; }
    PG.ui.text(c, 'LEVEL ' + S.level + ': ' + LVN[S.level - 1], 20, 22, { size: 18, align: 'left', color: '#fff', stroke: '#2a1a12' }); PG.ui.text(c, (S.score + (S.mode === 'play' ? 0 : 0)).toLocaleString(), W - 20, 24, { size: 30, align: 'right', color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, 'BEST ' + Math.max(S.hi, S.score).toLocaleString(), W - 20, 50, { size: 12, align: 'right', color: '#fff', stroke: '#2a1a12' });
    PG.ui.text(c, 'Possums left: ' + B.filter((b) => b.kind === 'pos' && !b.gone && !b.dead).length, 20, 48, { size: 13, align: 'left', color: '#fff', stroke: '#2a1a12' }); PG.ui.text(c, 'Koalas: ' + (Q.length + (L.cur && !L.cur.dead ? 1 : 0)), 20, 68, { size: 13, align: 'left', color: '#fff', stroke: '#2a1a12' });
    if (S.mode === 'play' && L.state === 'aim') { const bw = 150; c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(W / 2 - bw / 2, H - 30, bw, 12); c.fillStyle = PG.mix('#7be07a', '#ff5d5d', (S.pow - 300) / 700); c.fillRect(W / 2 - bw / 2 + 1, H - 29, (bw - 2) * (S.pow - 300) / 700, 10); PG.ui.text(c, 'POWER ' + Math.round((S.pow - 300) / 7) + '%   ANGLE ' + Math.round(S.ang * 57.3) + '\u00b0', W / 2, H - 42, { size: 12, color: '#fff', stroke: '#2a1a12' }); if (L.n === 1 || S.shots === 0) PG.ui.text(c, 'Drag back from the cannon and let go  -  or arrows + SPACE', W / 2, 90, { size: 16, color: '#fff', stroke: '#2a1a12' }); }
    if (S.mode === 'play' && L.state === 'fly' && L.cur && !L.cur.used && L.cur.type !== 'koala') PG.ui.text(c, 'SPACE / CLICK: ' + (L.cur.type === 'dash' ? 'DASH' : L.cur.type === 'split' ? 'SPLIT' : 'BOOM'), W / 2, 90, { size: 22, color: '#ffe066', stroke: '#2a1a12', alpha: 0.7 + 0.3 * Math.sin(S.t * 10) });
    if (ann) { const k = Math.min(1, (ann.max - ann.t) * 6, ann.t * 3); PG.ui.text(c, ann.s, W / 2, 200, { size: ann.size, color: ann.c, stroke: '#2a1a12', shadow: 'rgba(0,0,0,0.4)', scale: 0.6 + 0.4 * k, alpha: k }); }
    if (S.mode === 'clear') drawClear(c); else if (S.mode === 'over') drawOver(c); else if (S.mode === 'done') drawDone(c);
  }
  function drawTitle(c) {
    c.fillStyle = 'rgba(20,40,70,0.25)'; c.fillRect(0, 0, W, H); PG.ui.text(c, 'KOALA', W / 2 - 100, 100, { size: 108, color: '#ffffff', stroke: '#2a1a12', shadow: 'rgba(0,0,0,0.5)', rotate: -0.03 + Math.sin(S.t * 1.4) * 0.012 }); PG.ui.text(c, 'CANNON', W / 2 + 80, 196, { size: 96, color: '#ff7b54', stroke: '#3a1408', shadow: 'rgba(0,0,0,0.5)', rotate: 0.03 + Math.sin(S.t * 1.2) * 0.012 });
    PG.ui.text(c, 'Possums built forts. Koalas have opinions.', W / 2, 262, { size: 18, color: '#fff', stroke: '#2a1a12' });
    const b = { x: W / 2 - 150, y: 410, w: 300, h: 62, label: 'FIRE AWAY!', color: '#2fbf71', size: 30 }; S.btn.play = b; PG.ui.button(game, c, b); PG.ui.text(c, 'BEST ' + S.hi.toLocaleString(), W - 20, 24, { size: 16, align: 'right', color: '#ffe066', stroke: '#3b2200' });
  }
  function drawMenu(c) {
    c.fillStyle = 'rgba(15,35,60,0.82)'; c.fillRect(0, 0, W, H); PG.ui.text(c, 'PICK A LEVEL', W / 2, 60, { size: 46, color: '#ffe066', stroke: '#3b2200' }); S.btn = {};
    for (let i = 1; i <= 12; i++) { const col = (i - 1) % 4, row = Math.floor((i - 1) / 4), b = { x: 78 + col * 206, y: 120 + row * 130, w: 190, h: 112 }, ok = i <= unlocked(), st = S.prog[i - 1] || 0; S.btn['l' + i] = b; PG.ui.panel(c, b.x, b.y, b.w, b.h, { color: ok ? 'rgba(40,70,110,0.95)' : 'rgba(25,30,45,0.9)', stroke: ok ? '#ffe066' : '#3a4a60', lineWidth: ok ? 3 : 2 }); PG.ui.text(c, ok ? String(i) : '\u2022', b.x + b.w / 2, b.y + 38, { size: 40, color: ok ? '#fff' : '#566', stroke: '#14213a' }); PG.ui.text(c, ok ? LVN[i - 1] : 'Locked', b.x + b.w / 2, b.y + 74, { size: 12, color: ok ? '#cfe' : '#667' }); for (let k = 0; k < 3; k++) PG.ui.text(c, '\u2605', b.x + b.w / 2 - 24 + k * 24, b.y + 96, { size: 20, color: k < st ? '#ffd23f' : '#3a4a60' }); }
    PG.ui.text(c, 'Clear levels in order. 3 stars: finish with half your koalas left.', W / 2, 520, { size: 13, color: '#bcd' });
  }
  function stars(c, x, y, n) { for (let k = 0; k < 3; k++) PG.ui.text(c, '\u2605', x - 50 + k * 50, y, { size: 56, color: k < n ? '#ffd23f' : '#4a4a5a', stroke: '#3b2200' }); }
  function drawClear(c) {
    S.btn = {}; const k = clamp(S.endT * 2, 0, 1); c.fillStyle = 'rgba(15,35,60,' + 0.8 * k + ')'; c.fillRect(0, 0, W, H); PG.ui.panel(c, W / 2 - 250, 70, 500, 380, { color: 'rgba(30,60,100,0.97)', stroke: '#9bf6a0', lineWidth: 4 });
    PG.ui.text(c, 'LEVEL CLEARED!', W / 2, 120, { size: 46, color: '#9bf6a0', stroke: '#10331a' }); stars(c, W / 2, 190, L.stars * k); PG.ui.text(c, 'Koala bonus +' + L.bonus, W / 2, 246, { size: 20, color: '#fff' }); PG.ui.text(c, S.score.toLocaleString(), W / 2, 306, { size: 56, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, '"' + rankOf(S.score) + '"', W / 2, 358, { size: 24, color: '#9bf6a0', stroke: '#10331a' });
    const b = { x: W / 2 - 110, y: 380, w: 220, h: 54, label: S.level >= 12 ? 'FINISH' : 'NEXT LEVEL', color: '#2fbf71', size: 26 }; S.btn.next = b; PG.ui.button(game, c, b);
  }
  function drawOver(c) {
    S.btn = {}; const k = clamp(S.endT * 2, 0, 1); c.fillStyle = 'rgba(15,35,60,' + 0.82 * k + ')'; c.fillRect(0, 0, W, H); PG.ui.panel(c, W / 2 - 250, 70, 500, 380, { color: 'rgba(60,30,40,0.97)', stroke: '#ff5d73', lineWidth: 4 });
    PG.ui.text(c, 'OUT OF KOALAS!', W / 2, 120, { size: 46, color: '#ff8fa3', stroke: '#14062b' }); PG.ui.text(c, 'The possums are laughing. Rudely.', W / 2, 160, { size: 16, color: '#d9c8ff' }); PG.ui.text(c, (S.failScore || 0).toLocaleString(), W / 2, 250, { size: 64, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, '"' + rankOf(S.failScore || 0) + '"', W / 2, 302, { size: 24, color: '#9bf6a0', stroke: '#10331a' }); PG.ui.text(c, 'BEST ' + S.hi.toLocaleString(), W / 2, 336, { size: 16, color: '#ffe066' });
    const b = { x: W / 2 - 110, y: 362, w: 220, h: 52, label: 'RETRY', color: '#2fbf71', size: 26 }; S.btn.again = b; PG.ui.button(game, c, b); const m = { x: W / 2 - 60, y: 420, w: 120, h: 30, label: 'MENU', color: '#4a6a9a', size: 14 }; S.btn.menu = m; PG.ui.button(game, c, m);
  }
  function drawDone(c) {
    S.btn = {}; c.fillStyle = 'rgba(15,35,60,0.85)'; c.fillRect(0, 0, W, H); PG.ui.panel(c, W / 2 - 250, 70, 500, 380, { color: 'rgba(30,60,100,0.97)', stroke: '#ffe066', lineWidth: 4 }); PG.ui.text(c, 'ALL FORTS FLATTENED!', W / 2, 120, { size: 40, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, S.score.toLocaleString(), W / 2, 220, { size: 64, color: '#fff', stroke: '#14213a' }); PG.ui.text(c, '"' + rankOf(S.score) + '"', W / 2, 280, { size: 28, color: '#9bf6a0', stroke: '#10331a' });
    const b = { x: W / 2 - 110, y: 340, w: 220, h: 54, label: 'PLAY AGAIN', color: '#2fbf71', size: 26 }; S.btn.again = b; PG.ui.button(game, c, b);
  }
  window.__kc = { S: S, B: () => B, Q: () => Q, L: () => L, setAuto: (v) => { S.auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
