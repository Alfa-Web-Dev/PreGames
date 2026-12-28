/* GNOME SWEET GNOME - PreGames
 * Tower defense. Squirrels, snails, crows, moles and a raccoon king want the Prize Tomato. Garden gnomes disagree.
 * Mouse/touch: pick a tower in the bottom bar, click the grass to build, click a tower to upgrade/sell.
 * Keys: 1-4 towers, U upgrade, X sell, B gnome bomb, SPACE call next wave, F speed, Q/ESC cancel.
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU, rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'gnome-sweet-gnome', title: 'Gnome Sweet Gnome', width: W, height: H, bg: '#4d9a3a' });
  const audio = game.audio, input = game.input, fx = game.fx;
  const COLS = 16, ROWS = 9, TOP = 100, BOT = 500, TW = 58, NW = 15, OUT = '#2a1a12';
  const RANKS = [[0, 'Garden Gnoob'], [2500, 'Weed Whacker'], [6000, 'Compost Captain'], [10000, 'Hedge Knight'], [14000, 'Squirrel Sergeant'], [18000, 'Lawn Legend'], [24000, 'Gnome Supreme Overlord']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };
  const WNAMES = ['Squirrel Scouts', 'Nutty Nibblers', 'Slow Roll Snails', 'Crows Over Cabbage', 'RACCOON RUMBLE!', 'Nut Job', 'Whack-A-Mole-Rama', 'Shell Shocked', 'Dirt Devils', 'TRASH PANDA PRIME', 'Nutty Professors', 'Mole Mayhem', 'Flock Off', 'Snail Mail Rush', 'THE RACCOON KING'];
  const BOSSN = ['Sir Trashcan', 'Baron Bin-Dipper', 'The Raccoon King'];
  const GQUIPS = ['Gnome sweet gnome!', "I'm gnot afraid", 'Gnome more squirrels!', "Hat's off to you", 'Garden variety hero', 'Gnome-body move!'];
  const TD = {
    gnome: { n: 'Gnome Slinger', key: 1, cost: 60, range: 2.7, dmg: 10, rate: 1.1, col: '#e63946', info: 'Throws rocks. Cheap and cheerful.' },
    sprinkler: { n: 'Sprinkler Sprite', key: 2, cost: 80, range: 2.3, dmg: 3, rate: 0.9, splash: 1.05, slow: 1, col: '#38b6ff', info: 'Splash + slows. Wet squirrels are sad.' },
    flamingo: { n: 'Sniper Flamingo', key: 3, cost: 130, range: 5.0, dmg: 48, rate: 0.5, col: '#ff6fa8', info: 'Huge range, hits the toughest.' },
    zapper: { n: 'Bug Zapper', key: 4, cost: 150, range: 2.5, dmg: 11, rate: 1.5, chain: 3, col: '#a77bff', info: 'Chain lightning. Bzzzt!' }
  };
  const TKEYS = ['gnome', 'sprinkler', 'flamingo', 'zapper'];
  const ET = {
    squirrel: { hp: 22, spd: 1.35, rw: 8, pts: 10, leak: 1 }, snail: { hp: 75, spd: 0.55, rw: 14, pts: 20, leak: 1 },
    crow: { hp: 20, spd: 1.9, rw: 12, pts: 15, leak: 1, fly: 1 }, mole: { hp: 50, spd: 1.0, rw: 14, pts: 20, leak: 1 },
    raccoon: { hp: 600, spd: 0.5, rw: 150, pts: 500, leak: 5, boss: 1 }
  };
  const SONG = (function () {
    const ch = [[48, 52, 55], [43, 47, 50], [45, 48, 52], [41, 45, 48]], bass = [], arp = [], lead = [], r = PG.seeded(77), sc5 = [72, 74, 76, 79, 81];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 4 === 0 ? c[0] - 12 : 0); arp.push(i % 2 === 1 ? c[(i >> 1) % 3] + 12 : 0); lead.push(i % 4 === 2 && r() < 0.6 ? sc5[Math.floor(r() * sc5.length)] : 0); } });
    return { bpm: 108, bass: bass, arp: arp, lead: lead, leadType: 'triangle', drums: 'k..hs..hk.khs..h' };
  })();

  /* ---------- projection (pseudo-3D field) ---------- */
  const sc = (y) => 0.72 + 0.28 * y / ROWS;
  const FN = (y) => (0.72 * y + 0.14 * y * y / ROWS) / (0.86 * ROWS);
  const PY = (y) => TOP + (BOT - TOP) * FN(y);
  const PX = (x, y) => 480 + (x - 8) * TW * sc(y);
  function cellAt(px, py) {
    if (py < PY(0) || py >= BOT) return null; let lo = 0, hi = ROWS; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (PY(m) < py) lo = m; else hi = m; }
    const y = lo, x = (px - 480) / (TW * sc(y)) + 8; if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return null; return { c: Math.floor(x), r: Math.floor(y), x: x, y: y };
  }
  function scr(x, y, h) { const s = sc(y); return [PX(x, y), PY(y) - (h || 0) * s, s]; }

  /* ---------- map ---------- */
  const WP = [[-0.5, 1.5], [3.5, 1.5], [3.5, 4.5], [1.5, 4.5], [1.5, 7.5], [6.5, 7.5], [6.5, 3.5], [9.5, 3.5], [9.5, 6.5], [12.5, 6.5], [12.5, 2.5], [15, 2.5]];
  const SEG = []; let PLEN = 0; for (let i = 1; i < WP.length; i++) { const l = Math.hypot(WP[i][0] - WP[i - 1][0], WP[i][1] - WP[i - 1][1]); SEG.push(l); PLEN += l; }
  function pathPos(d) { d = clamp(d, 0, PLEN); for (let i = 0; i < SEG.length; i++) { if (d <= SEG[i] || i === SEG.length - 1) { const f = SEG[i] ? d / SEG[i] : 0; return [WP[i][0] + (WP[i + 1][0] - WP[i][0]) * f, WP[i][1] + (WP[i + 1][1] - WP[i][1]) * f]; } d -= SEG[i]; } return WP[WP.length - 1]; }
  const pathCell = []; for (let r = 0; r < ROWS; r++) pathCell.push(new Array(COLS).fill(false));
  for (let d = 0; d <= PLEN; d += 0.05) { const p = pathPos(d), c = Math.floor(p[0]), r = Math.floor(p[1]); if (c >= 0 && c < COLS && r >= 0 && r < ROWS) pathCell[r][c] = true; }
  const PSAMP = []; for (let d = 0; d <= PLEN; d += 0.5) { const p = pathPos(d); PSAMP.push([p[0], p[1], d / PLEN]); }
  const TOMATO = { c: 15, r: 2 };
  const decor = []; for (let r = 0; r < ROWS; r++) decor.push(new Array(COLS).fill(null));
  (function () { const rg = PG.seeded(19); let n = 0, tries = 0; while (n < 17 && tries++ < 400) { const c = Math.floor(rg() * COLS), r = Math.floor(rg() * ROWS); if (pathCell[r][c] || decor[r][c] || (c === TOMATO.c && r === TOMATO.r)) continue; decor[r][c] = ['tree', 'tree', 'rock', 'bush', 'pond', 'bush'][Math.floor(rg() * 6)]; n++; } })();

  /* ---------- state ---------- */
  const S = { mode: 'title', t: 0, btn: {}, hi: PG.save.get('gsg-hi', 0), auto: /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : ''), started: false, speed: 1, cash: 200, lives: 20, maxLives: 20, score: 0, build: null, sel: null, bomb: false, bombCd: 0, endT: 0, shake: 0, hover: null, bt: 0, flashRed: 0, kills: 0, win: false, demoT: 0 };
  const WV = { n: 0, state: 'build', timer: 35, list: [], idx: 0, t: 0 };
  let T = [], E = [], PR = [], bolts = [], parts = [], texts = [], ann = null, eid = 0; const sfxT = {};
  const FLYSTART = -0.5;
  function say(s, col, t, size) { ann = { s: s, c: col || '#fff', t: t || 2, max: t || 2, size: size || 44 }; }
  function sfx(n, p) { const k = n + (p || 1); if (S.t - (sfxT[k] || -1) > 0.07) { sfxT[k] = S.t; audio.sfx(n, p); } }
  function ptext(s, x, y, col, size) { texts.push({ s: s, x: x, y: y, c: col || '#fff', size: size || 16, t: 0 }); }
  function puff(x, y, n, col, spd, g) { for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(20, spd || 120); parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, g: g === undefined ? 300 : g, life: 0, max: rand(0.3, 0.8), col: Array.isArray(col) ? pick(col) : col, r: rand(2, 4.5) }); } }
  function ring(x, y, r, col) { parts.push({ x: x, y: y, vx: 0, vy: 0, g: 0, life: 0, max: 0.45, col: col, r: r, ring: true }); }

  function stat(tw) { const d = TD[tw.type], l = tw.lv - 1; return { dmg: d.dmg * (1 + 0.6 * l), rate: d.rate * (1 + 0.2 * l), range: d.range + 0.25 * l, chain: (d.chain || 0) + l, splash: d.splash, slow: d.slow }; }
  const upCost = (tw) => Math.round(TD[tw.type].cost * (tw.lv === 1 ? 0.8 : 1.3));
  const buildable = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS && !pathCell[r][c] && !decor[r][c] && !(c === TOMATO.c && r === TOMATO.r) && !T.some((t) => t.c === c && t.r === r);

  function placeTower(type, c, r, free) {
    const d = TD[type]; if (!buildable(c, r) || (!free && S.cash < d.cost)) return false;
    if (!free) S.cash -= d.cost; const tw = { type: type, c: c, r: r, lv: 1, cd: 0.3, kick: 0, face: 1, spent: d.cost, t0: S.t, aim: 0 }; T.push(tw);
    const p = scr(c + 0.5, r + 0.5, 0); puff(p[0], p[1], 14, ['#8bd35a', '#c8b077', '#ffffff'], 130); ring(p[0], p[1], 22 * p[2], 'rgba(255,255,255,0.8)'); if (!free) { sfx('plop'); if (Math.random() < 0.5) ptext(pick(GQUIPS), p[0], p[1] - 70 * p[2], '#fff', 14); } return tw;
  }
  function upgradeTower(tw) { if (!tw || tw.lv >= 3) return false; const c = upCost(tw); if (S.cash < c) return false; S.cash -= c; tw.spent += c; tw.lv++; const p = scr(tw.c + 0.5, tw.r + 0.5, 20); puff(p[0], p[1], 18, ['#ffe066', '#fff'], 150, 100); ring(p[0], p[1], 30 * p[2], '#ffe066'); ptext('LEVEL ' + tw.lv + '!', p[0], p[1] - 40 * p[2], '#ffe066', 18); audio.sfx('powerup'); return true; }
  function sellTower(tw) { if (!tw) return; const v = Math.round(tw.spent * 0.6); S.cash += v; T.splice(T.indexOf(tw), 1); if (S.sel === tw) S.sel = null; const p = scr(tw.c + 0.5, tw.r + 0.5, 20); puff(p[0], p[1], 12, '#c8b077', 100); ptext('+$' + v, p[0], p[1] - 30, '#ffe066', 18); sfx('coin'); }

  /* ---------- enemies ---------- */
  function genWave(n) {
    const L = [], boss = n % 5 === 0; const grp = (type, cnt, gap, off) => { for (let i = 0; i < cnt; i++) L.push({ t: off + i * gap, type: type }); };
    grp('squirrel', Math.round((6 + n * 2) * (boss ? 0.5 : 1)), Math.max(0.42, 1.0 - n * 0.04), 0);
    if (n >= 3) grp('snail', Math.floor(n / 2) + 1, 1.7, 2); if (n >= 4) grp('crow', Math.floor(n / 2), 1.1, 3); if (n >= 7) grp('mole', Math.floor((n - 4) / 1.5), 1.4, 1);
    if (boss) L.push({ t: 5, type: 'raccoon' }); L.sort((a, b) => a.t - b.t); return L;
  }
  function spawn(type, d0) {
    const t = ET[type], n = Math.max(1, WV.n), hm = Math.pow(1.27, n - 1); let hp = t.hp * hm; if (t.boss) hp = [1200, 4500, 14000][Math.max(0, Math.min(2, n / 5 - 1))];
    const e = { id: ++eid, type: type, d: d0 || 0, hp: hp, max: hp, slowT: 0, flash: 0, age: 0, ph: rand(0, 4), burrow: false, dead: false, x: 0, y: 0, face: 1, fly: !!t.fly, boss: !!t.boss, spawnT: 5, wob: rand(0, 6) };
    if (e.fly) { e.sy = rand(0.8, 8.2); e.len = Math.hypot(15 - FLYSTART, 2.5 - e.sy); } else e.len = PLEN; setPos(e); E.push(e); return e;
  }
  function setPos(e) { if (e.fly) { const f = e.d / e.len; e.x = FLYSTART + (15 - FLYSTART) * f; e.y = e.sy + (2.5 - e.sy) * f; } else { const p = pathPos(e.d); e.x = p[0]; e.y = p[1]; } }
  function damage(e, dmg, col) {
    if (e.dead) return; e.hp -= dmg; e.flash = 0.1; const p = scr(e.x, e.y, 22);
    if (dmg >= 3 && Math.random() < 0.7) ptext(String(Math.round(dmg)), p[0] + rand(-8, 8), p[1] - 6, col || '#fff', e.boss ? 16 : 12);
    if (e.hp <= 0) kill(e);
  }
  function kill(e) {
    e.dead = true; const t = ET[e.type]; S.cash += t.rw; S.score += t.pts; S.kills++; const p = scr(e.x, e.y, 14);
    puff(p[0], p[1], e.boss ? 60 : 12, e.type === 'crow' ? ['#222', '#445'] : ['#c58a52', '#fff', '#e8c9a0'], e.boss ? 260 : 130); ptext('+$' + t.rw, p[0], p[1] - 24, '#ffe066', e.boss ? 26 : 14);
    if (e.boss) { S.shake = 18; fx.shake(14); fx.flash('#fff', 0.2); say(BOSSN[Math.max(0, Math.min(2, WV.n / 5 - 1))] + ' IS TRASH!', '#ffe066', 2.4, 36); audio.sfx('explode'); } else sfx('pop', rand(0.9, 1.3));
  }
  const LEAKQ = { squirrel: 'A squirrel stole a tomato slice!', snail: 'Snail mail: tomato delivered (slowly)', crow: 'Crow-bar! Tomato gone', mole: 'Mole hole! Tomato vanished', raccoon: 'THE RACCOON GOT THE TOMATO!' };
  function leak(e) {
    e.dead = true; if (S.mode === 'title') return; const l = ET[e.type].leak; S.lives = Math.max(0, S.lives - l); S.flashRed = 0.4; fx.shake(l > 1 ? 16 : 7); audio.sfx('hurt'); const p = scr(15.3, 2.5, 30); ptext('-' + l, p[0], p[1] - 20, '#ff5d5d', 26); puff(p[0], p[1], 14, ['#e63946', '#ff8a8a'], 160);
    say(LEAKQ[e.type], '#ff8a8a', 1.4, 24); if (S.lives <= 0 && S.mode === 'play') endRun(false);
  }
  function bombAt(x, y) {
    if (S.bombCd > 0) return false; S.bombCd = 22; S.bomb = false; const p = scr(x, y, 0); fx.shake(14); fx.flash('#ffd27a', 0.15); audio.sfx('explode'); ring(p[0], p[1], 90 * p[2], '#ffb703'); ring(p[0], p[1], 55 * p[2], '#fff'); puff(p[0], p[1], 40, ['#ffb703', '#e63946', '#fff', '#5a3a1a'], 300);
    ptext('GNOME-B!', p[0], p[1] - 40, '#ffe066', 28); for (const e of E) if (!e.dead && Math.hypot(e.x - x, e.y - y) <= 1.7) damage(e, 140, '#ffb703'); return true;
  }

  /* ---------- waves ---------- */
  function startWave() {
    WV.n++; WV.list = genWave(WV.n); WV.idx = 0; WV.t = 0; WV.state = 'wave'; if (!S.started) { S.started = true; game.report('start'); }
    say('WAVE ' + WV.n + ': ' + WNAMES[WV.n - 1], WV.n % 5 === 0 ? '#ff8a5c' : '#fff', 2.2, WV.n % 5 === 0 ? 40 : 34); audio.sfx(WV.n % 5 === 0 ? 'honk' : 'whoosh');
  }
  function callEarly() { if (WV.state !== 'build' || S.mode !== 'play') return false; const b = Math.floor(Math.max(0, WV.timer) * 0.8); if (b > 0) { S.cash += b; ptext('+$' + b + ' early bonus', 480, 140, '#ffe066', 16); } WV.timer = 0; startWave(); return true; }
  function endWave() {
    const bonus = 30 + 4 * WV.n; S.cash += bonus; S.score += 100 * WV.n; ptext('WAVE CLEAR  +$' + bonus, 480, 160, '#9bf6a0', 22); audio.sfx('chime', 7);
    if (WV.n >= NW) { endRun(true); return; } WV.state = 'build'; WV.timer = 16; S.sel = S.sel;
  }
  function endRun(won) {
    if (S.mode !== 'play') return; S.mode = won ? 'win' : 'over'; S.win = won; S.endT = 0; if (won) S.score += S.lives * 200 + Math.floor(S.cash / 2); S.bomb = false; S.build = null; audio.music.stop(); audio.sfx(won ? 'win' : 'lose');
    if (S.score > S.hi) { S.hi = S.score; PG.save.set('gsg-hi', S.hi); } game.report('gameover', { score: S.score, best: S.hi, wave: WV.n, won: won });
  }

  /* ---------- simulation ---------- */
  function findTarget(tw, st) {
    const tx = tw.c + 0.5, ty = tw.r + 0.5; let best = null, bv = -1;
    for (const e of E) { if (e.dead || e.burrow) continue; if (Math.hypot(e.x - tx, e.y - ty) > st.range) continue; const v = tw.type === 'flamingo' ? e.hp + (e.boss ? 1e5 : 0) : e.d / e.len; if (v > bv) { bv = v; best = e; } }
    return best;
  }
  function fire(tw, st, tg) {
    const tx = tw.c + 0.5, ty = tw.r + 0.5, D = Math.max(0.3, Math.hypot(tg.x - tx, tg.y - ty)); tw.kick = 1; tw.face = tg.x < tx - 0.05 ? -1 : 1;
    if (tw.type === 'gnome') { PR.push({ k: 'rock', x: tx, y: ty, tgt: tg, gx: tg.x, gy: tg.y, dmg: st.dmg, spd: 9, D0: D, h0: 36, arc: 22, prog: 0 }); sfx('shoot', rand(1, 1.3)); }
    else if (tw.type === 'sprinkler') { PR.push({ k: 'water', x: tx, y: ty, tgt: tg, gx: tg.x, gy: tg.y, dmg: st.dmg, spd: 6.5, D0: D, h0: 30, arc: 10, prog: 0, splash: st.splash }); sfx('blep', rand(1.2, 1.6)); }
    else if (tw.type === 'flamingo') { PR.push({ k: 'dart', x: tx, y: ty, tgt: tg, gx: tg.x, gy: tg.y, dmg: st.dmg, spd: 18, D0: D, h0: 56, arc: 0, prog: 0 }); sfx('spit', 0.8); }
    else { const list = [tg]; let last = tg, dm = st.dmg; const pts = [[tx, ty, 40], [tg.x, tg.y, 14]]; damage(tg, dm, '#d9c2ff'); for (let k = 0; k < st.chain; k++) { let nb = null, nd = 1.8; for (const e of E) { if (e.dead || e.burrow || list.indexOf(e) >= 0) continue; const dd = Math.hypot(e.x - last.x, e.y - last.y); if (dd < nd) { nd = dd; nb = e; } } if (!nb) break; dm *= 0.8; list.push(nb); pts.push([nb.x, nb.y, 14]); damage(nb, dm, '#d9c2ff'); last = nb; } bolts.push({ pts: pts, t: 0 }); sfx('tick', rand(1.4, 2)); }
  }
  function hitProj(p, gx, gy) {
    const sp = scr(gx, gy, 8);
    if (p.k === 'rock' || p.k === 'dart') { if (p.tgt && !p.tgt.dead && !p.tgt.burrow) { damage(p.tgt, p.dmg, p.k === 'dart' ? '#ff9ec8' : '#fff'); puff(sp[0], sp[1], p.k === 'dart' ? 8 : 6, p.k === 'dart' ? ['#ff6fa8', '#fff'] : ['#bba17a', '#fff'], 90); sfx('hit', rand(0.9, 1.2)); } }
    else { puff(sp[0], sp[1], 10, ['#7fd3ff', '#fff'], 110); ring(sp[0], sp[1], p.splash * 30 * sp[2], 'rgba(120,210,255,0.8)'); for (const e of E) if (!e.dead && Math.hypot(e.x - gx, e.y - gy) <= p.splash) { damage(e, p.dmg, '#8fdcff'); e.slowT = 1.8; } }
  }
  function sim(dt) {
    if (S.mode === 'play') {
      if (WV.state === 'build') { WV.timer -= dt; if (WV.timer <= 0) startWave(); }
      else { WV.t += dt; while (WV.idx < WV.list.length && WV.list[WV.idx].t <= WV.t) { spawn(WV.list[WV.idx].type, 0); WV.idx++; } if (WV.idx >= WV.list.length && !E.some((e) => !e.dead)) endWave(); }
      if (S.bombCd > 0) S.bombCd -= dt;
    }
    for (const e of E) {
      if (e.dead) continue; e.age += dt; e.flash = Math.max(0, e.flash - dt); e.slowT -= dt; if (e.type === 'mole') e.burrow = ((e.age + e.ph) % 4) < 1.4;
      const sp = ET[e.type].spd * (e.slowT > 0 ? 0.55 : 1) * (e.burrow ? 1.7 : 1); e.d += sp * dt; const ox = e.x;
      if (e.boss) { e.spawnT -= dt; if (e.spawnT <= 0) { e.spawnT = 5; spawn('squirrel', Math.max(0, e.d - 0.6)); const p = scr(e.x, e.y, 60); ptext('Minions, assemble!', p[0], p[1], '#ffb08a', 14); } }
      if (e.d >= e.len) { leak(e); continue; } setPos(e); if (Math.abs(e.x - ox) > 1e-4) e.face = e.x > ox ? 1 : -1;
    }
    for (const tw of T) {
      tw.cd -= dt; tw.kick = Math.max(0, tw.kick - dt * 4); const st = stat(tw); if (tw.cd <= 0) { const tg = findTarget(tw, st); if (tg) { fire(tw, st, tg); tw.cd = 1 / st.rate; } }
    }
    for (let i = PR.length - 1; i >= 0; i--) {
      const p = PR[i]; if (p.tgt && !p.tgt.dead) { p.gx = p.tgt.x; p.gy = p.tgt.y; } const dx = p.gx - p.x, dy = p.gy - p.y, dist = Math.hypot(dx, dy), step = p.spd * dt;
      if (dist <= step + 0.05) { hitProj(p, p.gx, p.gy); PR.splice(i, 1); continue; } p.x += dx / dist * step; p.y += dy / dist * step; p.prog = clamp(1 - dist / p.D0, 0, 1);
    }
    for (let i = bolts.length - 1; i >= 0; i--) { bolts[i].t += dt; if (bolts[i].t > 0.18) bolts.splice(i, 1); }
    for (let i = E.length - 1; i >= 0; i--) if (E[i].dead) E.splice(i, 1);
  }
  function updateFX(dt) {
    for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life += dt; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.life > q.max) parts.splice(i, 1); }
    for (let i = texts.length - 1; i >= 0; i--) { texts[i].t += dt; texts[i].y -= 26 * dt; if (texts[i].t > 1.2) texts.splice(i, 1); } if (ann) { ann.t -= dt; if (ann.t <= 0) ann = null; } S.flashRed = Math.max(0, S.flashRed - dt);
  }

  /* ---------- drawing helpers ---------- */
  let cx = null;
  function ell(x, y, rx, ry, f, s, rot) { cx.beginPath(); cx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU); if (f) { cx.fillStyle = f; cx.fill(); } if (s !== 0) { cx.strokeStyle = s || OUT; cx.lineWidth = 2.5; cx.stroke(); } }
  function poly(pts, f, s) { cx.beginPath(); pts.forEach((q, i) => i ? cx.lineTo(q[0], q[1]) : cx.moveTo(q[0], q[1])); cx.closePath(); if (f) { cx.fillStyle = f; cx.fill(); } if (s !== 0) { cx.strokeStyle = s || OUT; cx.lineWidth = 2.5; cx.lineJoin = 'round'; cx.stroke(); } }
  function line(x0, y0, x1, y1, col, w) { cx.strokeStyle = col; cx.lineWidth = w; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(x0, y0); cx.lineTo(x1, y1); cx.stroke(); }
  function at(x, y, h, fn, k) { const s = sc(y) * (k || 1); cx.save(); cx.translate(PX(x, y), PY(y) - (h || 0) * sc(y)); cx.scale(s, s); fn(); cx.restore(); }
  function shadow(x, y, r) { at(x, y, 0, () => { ell(0, 0, r, r * 0.38, 'rgba(0,30,0,0.3)', 0); }); }
  const cellPts = (c, r) => [[PX(c, r), PY(r)], [PX(c + 1, r), PY(r)], [PX(c + 1, r + 1), PY(r + 1)], [PX(c, r + 1), PY(r + 1)]];

  function sTree() { line(0, 0, 0, -22, '#5a3a1a', 9); ell(0, -38, 20, 17, '#2f8a3a'); ell(-11, -28, 12, 10, '#3a9a44'); ell(11, -28, 12, 10, '#2a7a34'); ell(-5, -44, 9, 7, '#58bb55', 0); }
  function sRock() { poly([[-16, 0], [-13, -14], [-2, -20], [11, -15], [17, 0]], '#9a9aa8'); poly([[-13, -14], [-2, -20], [4, -9], [-6, -4]], '#b8b8c6', 0); }
  function sBush() { ell(-9, -9, 11, 9, '#3a9a44'); ell(9, -9, 11, 9, '#2f8a3a'); ell(0, -15, 12, 10, '#48aa50'); [[-8, -12], [5, -17], [10, -8], [-2, -7]].forEach((q) => { cx.fillStyle = '#e63946'; cx.beginPath(); cx.arc(q[0], q[1], 2.4, 0, TAU); cx.fill(); }); }
  function sPond() { ell(0, -2, 25, 11, '#2a6aa8'); ell(0, -3, 22, 9, '#4aa3e0', 0); ell(-6, -4, 6, 2.4, '#d6f1ff', 0); ell(8, -2, 6, 3, '#4fb04a'); }
  function sDecor(t) { if (t === 'tree') sTree(); else if (t === 'rock') sRock(); else if (t === 'bush') sBush(); else sPond(); }

  let bg = null;
  function buildBG() {
    if (typeof document === 'undefined') return; bg = document.createElement('canvas'); bg.width = W; bg.height = H; const c = bg.getContext('2d'); const old = cx; cx = c;
    let g = c.createLinearGradient(0, 0, 0, TOP + 20); g.addColorStop(0, '#7fc4ff'); g.addColorStop(1, '#d9f0ff'); c.fillStyle = g; c.fillRect(0, 0, W, TOP + 30);
    c.fillStyle = '#9ccf9a'; c.beginPath(); c.moveTo(0, 90); for (let x = 0; x <= W; x += 40) c.lineTo(x, 70 + Math.sin(x * 0.011) * 14 + Math.sin(x * 0.03) * 5); c.lineTo(W, 110); c.lineTo(0, 110); c.fill();
    c.fillStyle = '#7fb97d'; c.beginPath(); c.moveTo(0, 100); for (let x = 0; x <= W; x += 40) c.lineTo(x, 88 + Math.sin(x * 0.017 + 2) * 9); c.lineTo(W, 112); c.lineTo(0, 112); c.fill();
    g = c.createLinearGradient(0, PY(0), 0, H); g.addColorStop(0, '#4f9a3c'); g.addColorStop(1, '#67b94a'); c.fillStyle = g; c.fillRect(0, PY(0), W, H - PY(0));
    const rg = PG.seeded(5);
    for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) {
      const p = cellPts(q, r); poly(p, pathCell[r][q] ? ((q + r) % 2 ? '#c99d63' : '#c0935a') : ((q + r) % 2 ? '#62b347' : '#5aa940'), 0);
      if (pathCell[r][q]) { for (let i = 0; i < 4; i++) { const px = q + rg(), py = r + rg(); c.fillStyle = 'rgba(90,60,30,0.35)'; c.beginPath(); c.arc(PX(px, py), PY(py), 1.6 * sc(py), 0, TAU); c.fill(); } }
      else for (let i = 0; i < 3; i++) { const px = q + 0.1 + rg() * 0.8, py = r + 0.1 + rg() * 0.8, s = sc(py); c.strokeStyle = 'rgba(40,110,40,0.5)'; c.lineWidth = 1.6 * s; c.beginPath(); c.moveTo(PX(px, py), PY(py)); c.lineTo(PX(px, py) - 2 * s, PY(py) - 6 * s); c.moveTo(PX(px, py) + 2 * s, PY(py)); c.lineTo(PX(px, py) + 4 * s, PY(py) - 5 * s); c.stroke(); }
    }
    for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) if (pathCell[r][q]) {
      const edge = (nc, nr, a, b) => { if (nc >= 0 && nc < COLS && nr >= 0 && nr < ROWS && pathCell[nr][nc]) return; const p = cellPts(q, r); c.strokeStyle = 'rgba(70,40,15,0.55)'; c.lineWidth = 3 * sc(r + 0.5); c.beginPath(); c.moveTo(p[a][0], p[a][1]); c.lineTo(p[b][0], p[b][1]); c.stroke(); };
      edge(q, r - 1, 0, 1); edge(q + 1, r, 1, 2); edge(q, r + 1, 3, 2); edge(q - 1, r, 0, 3);
    }
    c.strokeStyle = 'rgba(255,255,255,0.06)'; c.lineWidth = 1; for (let r = 0; r <= ROWS; r++) { c.beginPath(); c.moveTo(PX(0, r), PY(r)); c.lineTo(PX(COLS, r), PY(r)); c.stroke(); } for (let q = 0; q <= COLS; q++) { c.beginPath(); c.moveTo(PX(q, 0), PY(0)); c.lineTo(PX(q, ROWS), PY(ROWS)); c.stroke(); }
    // margin flowers and trees
    const fr = PG.seeded(33); for (let i = 0; i < 70; i++) { const y = fr() * ROWS, x = fr() < 0.5 ? -0.1 - fr() * 2.6 : COLS + 0.1 + fr() * 2.6; if (y < 0.1) continue; const s = sc(y); c.fillStyle = pick(['#fff', '#ffd23f', '#ff8fb0', '#b69cff']); c.beginPath(); c.arc(PX(x, y), PY(y), 2.6 * s, 0, TAU); c.fill(); }
    for (let i = 0; i < 6; i++) { const y = 0.6 + i * 1.5; at(-1.4, y, 0, sTree, 1.1); at(COLS + 1.4, y + 0.5, 0, sTree, 1.1); }
    // back fence
    const fy = PY(0); c.fillStyle = '#d9b27a'; c.fillRect(0, fy - 20, W, 5); c.fillRect(0, fy - 10, W, 4); for (let x = 6; x < W; x += 26) { c.fillStyle = '#e6c590'; c.fillRect(x, fy - 26, 12, 30); c.fillStyle = '#9a7040'; c.fillRect(x + 9, fy - 26, 3, 30); c.fillStyle = '#e6c590'; c.beginPath(); c.moveTo(x, fy - 26); c.lineTo(x + 6, fy - 33); c.lineTo(x + 12, fy - 26); c.fill(); }
    cx = old;
  }

  /* ---------- tower sprites ---------- */
  function drawTowerSprite(tw, ghost) {
    const lv = tw.lv, t = S.t, k = tw.kick || 0; cx.save(); cx.scale(tw.face || 1, 1); cx.lineJoin = 'round';
    if (!ghost) { ell(0, -1, 17, 7, '#8a8a98'); ell(0, -3, 14, 5, '#b4b4c2', 0); }
    cx.save(); cx.scale(1, 1 - 0.1 * k);
    if (tw.type === 'gnome') {
      poly([[-11, -4], [-9, -26], [9, -26], [11, -4]], '#2f6fe0'); poly([[-8, -25], [8, -25], [0, -6]], '#fff'); ell(0, -29, 4, 3.6, '#ffb3a0');
      ell(-2.4, -31, 1.1, 1.3, '#222', 0); ell(2.4, -31, 1.1, 1.3, '#222', 0);
      poly([[-10, -31], [10, -31], [1, -62 + k * 3]], lv >= 3 ? '#ffc233' : '#e63946'); ell(0, -31, 11, 3, lv >= 3 ? '#e09a10' : '#b82a36');
      ell(9 + k * 4, -20 - k * 4, 3.6, 3.6, '#ffb3a0'); if (k < 0.5) ell(11, -24, 4, 3.5, '#9c8a6a');
    } else if (tw.type === 'sprinkler') {
      poly([[-3, -4], [-3, -32], [3, -32], [3, -4]], '#9aa4b2'); ell(0, -35, 8, 7, '#38b6ff'); ell(-2, -38, 3, 2, '#bfe9ff', 0);
      const a = t * 5 + (k > 0 ? 3 : 0); line(0, -35, Math.cos(a) * 14, -35 + Math.sin(a) * 3, '#1d86c8', 4);
      for (let i = 0; i < 5; i++) { const q = (t * 1.5 + i / 5) % 1; ell(Math.cos(a + i) * (8 + q * 14), -35 - 6 * Math.sin(q * Math.PI) + q * 10, 2.2, 2.2, 'rgba(150,225,255,0.9)', 0); }
      ell(0, 0, 15, 4, 'rgba(60,160,230,0.45)', 0);
    } else if (tw.type === 'flamingo') {
      line(-3, -2, -3, -26, '#e8527f', 3); line(4, -2, 8, -16, '#e8527f', 3); line(8, -16, 3, -22, '#e8527f', 3);
      ell(0, -32, 14, 9, '#ff6fa8'); ell(-6, -34, 6, 5, '#ff97c0', 0);
      const nx = 12 + k * 6; cx.strokeStyle = OUT; cx.lineWidth = 7; cx.beginPath(); cx.moveTo(8, -34); cx.bezierCurveTo(16 + Math.sin(t * 2) * 2, -44, 2, -52, nx, -62); cx.stroke(); cx.strokeStyle = '#ff6fa8'; cx.lineWidth = 4; cx.stroke();
      ell(nx + 2, -64, 5.5, 4.8, '#ff6fa8'); poly([[nx + 6, -66], [nx + 16, -62], [nx + 6, -60]], '#ffb703'); poly([[nx + 11, -64], [nx + 16, -62], [nx + 11, -60.5]], '#222', 0); ell(nx + 3, -65, 1.4, 1.5, '#fff', 0); ell(nx + 3.4, -65, 0.7, 0.8, '#222', 0);
      if (lv >= 2) { ell(nx - 2, -69, 4, 2, '#7be07a', 0); }
    } else {
      poly([[-3, -4], [-3, -26], [3, -26], [3, -4]], '#6a5a8a'); const fl = 0.7 + 0.3 * Math.sin(t * 20) * (k + 0.3);
      poly([[-11, -28], [11, -28], [9, -54], [-9, -54]], '#2a2250'); ell(0, -41, 7.5 + 2 * fl, 10 + 2 * fl, 'rgba(190,150,255,' + (0.55 + 0.4 * fl) + ')', 0); ell(0, -41, 3, 5, '#fff', 0);
      line(-5, -28, -5, -54, '#5a4a8a', 1.6); line(5, -28, 5, -54, '#5a4a8a', 1.6); poly([[-12, -54], [12, -54], [0, -64]], '#5a4a8a');
      for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.1; ell(Math.cos(a) * 15, -41 + Math.sin(a * 1.3) * 10, 1.6, 1.6, '#222', 0); }
    }
    cx.restore();
    if (!ghost) for (let i = 0; i < lv; i++) { cx.fillStyle = '#ffd23f'; cx.strokeStyle = OUT; cx.lineWidth = 1.5; cx.beginPath(); cx.arc((i - (lv - 1) / 2) * 9, 5, 3.2, 0, TAU); cx.fill(); cx.stroke(); }
    cx.restore();
  }

  /* ---------- enemy sprites ---------- */
  function drawEnemySprite(e) {
    const t = e.age * 1 + e.wob, f = e.face; cx.save(); cx.scale(f, 1); cx.lineJoin = 'round'; const wet = e.slowT > 0;
    if (e.type === 'squirrel') {
      const b = Math.abs(Math.sin(t * 12)) * 3, leg = Math.sin(t * 12) * 3; cx.translate(0, -b);
      ell(-13, -16, 7, 13, '#a8642c', undefined, -0.5); ell(-13, -20, 3, 6, '#d99a5a', 0, -0.5); ell(0, -10, 11, 8, '#b8743a'); ell(9, -16, 6.5, 6, '#c58a52'); ell(7, -22, 2.6, 3.6, '#b8743a'); ell(10, -17, 1.6, 1.8, '#fff', 0); ell(10.4, -17, 0.8, 0.9, '#222', 0); ell(14, -14, 2, 1.6, '#222', 0);
      ell(12, -11, 3.5, 3, '#d9b36a'); ell(-4 + leg, -2, 3.5, 2.6, '#8a5224'); ell(5 - leg, -2, 3.5, 2.6, '#8a5224');
    } else if (e.type === 'snail') {
      const sq = Math.sin(t * 3) * 1.5; ell(0, -4, 16 + sq, 5.5, '#c9d86b'); ell(11, -12, 4, 6, '#c9d86b'); line(11, -14, 15, -24, '#c9d86b', 2.4); line(7, -14, 8, -24, '#c9d86b', 2.4); ell(15, -25, 2.6, 2.6, '#fff'); ell(8, -25, 2.6, 2.6, '#fff'); ell(15.6, -25, 1, 1, '#222', 0); ell(8.6, -25, 1, 1, '#222', 0);
      ell(-3, -14, 11, 11, '#d98a4a'); cx.strokeStyle = '#8a4a1a'; cx.lineWidth = 2; cx.beginPath(); cx.arc(-3, -14, 6.5, 0, 4.7); cx.stroke(); cx.beginPath(); cx.arc(-3, -14, 2.8, 0, 4.7); cx.stroke();
    } else if (e.type === 'crow') {
      const fl = Math.sin(t * 16); ell(0, 0, 11, 7, '#272a3c'); ell(-3, -3 - fl * 3, 12, 4.5, '#3a3e58', undefined, -0.6 - fl * 0.5); ell(9, -3, 5.4, 5, '#272a3c'); poly([[13, -5], [20, -2], [13, -1]], '#ffb703'); ell(10, -5, 1.8, 1.8, '#fff', 0); ell(10.4, -5, 0.8, 0.8, '#000', 0); poly([[-10, 0], [-19, 3], [-10, 4]], '#1c1e2c');
    } else if (e.type === 'mole') {
      if (e.burrow) { ell(0, -3, 14, 5, '#6a4a2a'); ell(0, -6, 9, 4, '#8a6a42', 0); for (let i = 0; i < 3; i++) ell(-8 + i * 8, -9 - Math.abs(Math.sin(t * 9 + i)) * 4, 2, 2, '#8a6a42', 0); }
      else { const b = Math.abs(Math.sin(t * 8)) * 2; cx.translate(0, -b); ell(0, -10, 12, 10, '#6b4a3a'); ell(12, -9, 4, 3.8, '#ff6fa8'); ell(8, -15, 1.6, 1.6, '#fff', 0); ell(8.3, -15, 0.8, 0.8, '#000', 0); ell(7, -3, 5, 3, '#f2d6b0'); ell(-5, -3, 5, 3, '#f2d6b0'); ell(-6, -18, 4, 3, '#5a3a2a'); }
    } else {
      cx.scale(1.7, 1.7); const b = Math.abs(Math.sin(t * 5)) * 2; cx.translate(0, -b);
      ell(-14, -14, 7, 12, '#7a7a88', undefined, -0.5); for (let i = 0; i < 3; i++) ell(-15 - i * 0.8, -8 - i * 5.5, 6.5, 2.2, '#2a2a34', 0, -0.5);
      ell(0, -14, 13, 12, '#8e8e9c'); ell(0, -10, 8, 8, '#c8c8d4', 0); ell(7, -26, 9, 8, '#9a9aa8'); poly([[1, -33], [3, -40], [8, -33]], '#7a7a88'); poly([[10, -33], [14, -39], [16, -31]], '#7a7a88');
      poly([[0, -29], [17, -29], [17, -23], [0, -23]], '#23232c', 0); ell(5, -26, 2.4, 2.2, '#fff', 0); ell(12, -26, 2.4, 2.2, '#fff', 0); ell(5.6, -26, 1, 1, '#000', 0); ell(12.6, -26, 1, 1, '#000', 0); ell(16, -22, 2, 1.8, '#222', 0);
      ell(-3, -3, 4, 2.6, '#6a6a78'); ell(7, -3, 4, 2.6, '#6a6a78'); ell(13, -14, 6, 6, '#c8c8d4'); ell(13, -14, 3.6, 3.6, '#9a9aa8', 0);
    }
    if (wet) { ell(0, -10, 14, 12, 'rgba(90,190,255,0.28)', 0); }
    if (e.flash > 0) { ell(0, -11, 15, 13, 'rgba(255,255,255,' + Math.min(0.85, e.flash * 9) + ')', 0); }
    cx.restore();
  }
  function drawHP(e) {
    if (e.hp >= e.max) return; const bw = e.boss ? 62 : 26, hh = e.boss ? 92 : (e.type === 'crow' ? 30 : 30) + (e.fly ? 26 : 0);
    at(e.x, e.y, hh, () => { cx.fillStyle = 'rgba(0,0,0,0.6)'; cx.fillRect(-bw / 2 - 1, -4, bw + 2, 7); cx.fillStyle = e.hp / e.max > 0.5 ? '#7be07a' : e.hp / e.max > 0.25 ? '#ffd23f' : '#ff5d5d'; cx.fillRect(-bw / 2, -3, bw * Math.max(0, e.hp / e.max), 5); });
  }
  function drawTomato() {
    const x = 15.5, y = 2.5, hit = S.flashRed > 0; shadow(x, y, 24);
    at(x, y, 0, () => { const w = Math.sin(S.t * 2) * 0.03; cx.rotate(w); const r = 22 + (hit ? 3 : 0); ell(0, -r, r, r * 0.92, hit ? '#ff8a8a' : '#e6392f'); ell(-8, -r - 8, 7, 4, 'rgba(255,255,255,0.45)', 0, -0.5); cx.fillStyle = '#3c9a3a'; cx.strokeStyle = OUT; cx.lineWidth = 2; cx.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * TAU / 5 - 0.3; cx.moveTo(0, -r * 1.7); cx.lineTo(Math.cos(a) * 15, -r * 1.7 + Math.sin(a) * 8 + 4); cx.lineTo(Math.cos(a + 0.5) * 6, -r * 1.7 + 2); } cx.fill(); cx.stroke(); ell(-5, -r - 2, 1.8, 2.4, '#222', 0); ell(5, -r - 2, 1.8, 2.4, '#222', 0); cx.strokeStyle = '#222'; cx.lineWidth = 2; cx.beginPath(); cx.arc(0, -r + 4, 5, 0.2, Math.PI - 0.2, S.lives < 7); cx.stroke(); });
  }
  function ringWorld(x, y, r, fill, stroke) { cx.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, px = PX(x + Math.cos(a) * r, y + Math.sin(a) * r), py = PY(y + Math.sin(a) * r); i ? cx.lineTo(px, py) : cx.moveTo(px, py); } cx.closePath(); if (fill) { cx.fillStyle = fill; cx.fill(); } if (stroke) { cx.strokeStyle = stroke; cx.lineWidth = 2; cx.stroke(); } }

  function drawWorld(c) {
    cx = c; if (!bg) buildBG(); if (bg) c.drawImage(bg, 0, 0); else { c.fillStyle = '#5aa940'; c.fillRect(0, 0, W, H); }
    // selection / hover helpers on the ground
    if (S.sel) { const st = stat(S.sel); ringWorld(S.sel.c + 0.5, S.sel.r + 0.5, st.range, 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0.8)'); }
    const hv = S.hover; if (hv && S.mode === 'play' && !S.auto && !S.bomb) { if (S.build) { const ok = buildable(hv.c, hv.r) && S.cash >= TD[S.build].cost; poly(cellPts(hv.c, hv.r), ok ? 'rgba(120,255,120,0.35)' : 'rgba(255,90,90,0.35)', 0); ringWorld(hv.c + 0.5, hv.r + 0.5, TD[S.build].range, 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0.45)'); } else if (T.some((q) => q.c === hv.c && q.r === hv.r)) poly(cellPts(hv.c, hv.r), 'rgba(255,255,255,0.25)', 0); }
    if (S.bomb && S.hover) ringWorld(S.hover.x, S.hover.y, 1.7, 'rgba(255,120,40,0.25)', '#ffb703');
    const items = [];
    for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) if (decor[r][q]) { const d = decor[r][q]; items.push({ y: r + 0.85, f: () => { shadow(q + 0.5, r + 0.7, d === 'pond' ? 0 : 17); at(q + 0.5, r + 0.7, 0, () => sDecor(d)); } }); }
    items.push({ y: 2.9, f: drawTomato });
    for (const tw of T) items.push({ y: tw.r + 0.8, f: () => { shadow(tw.c + 0.5, tw.r + 0.7, 18); at(tw.c + 0.5, tw.r + 0.7, 0, () => drawTowerSprite(tw)); if (S.sel === tw) at(tw.c + 0.5, tw.r + 0.7, 0, () => { ell(0, -1, 22, 9, null, '#ffe066'); }); } });
    for (const e of E) { if (e.dead) continue; items.push({ y: e.y + (e.fly ? 3 : 0), f: () => { const big = e.boss ? 1.1 : 1; shadow(e.x, e.y, (e.boss ? 30 : e.type === 'snail' ? 16 : 12) * (e.fly ? 0.8 : 1)); const h = e.fly ? 28 + Math.sin(e.age * 6 + e.wob) * 3 : 0; at(e.x, e.y, h, () => drawEnemySprite(e), big); drawHP(e); } }); }
    for (const p of PR) items.push({ y: p.y + 0.5, f: () => { const h = p.h0 + (6 - p.h0) * p.prog + Math.sin(Math.PI * p.prog) * p.arc; shadow(p.x, p.y, 5); at(p.x, p.y, h, () => { if (p.k === 'rock') ell(0, 0, 5, 4.4, '#9c8a6a'); else if (p.k === 'water') ell(0, 0, 4, 4.6, '#6fd0ff'); else { line(-9, 0, 5, 0, '#ff6fa8', 3.2); poly([[5, -3], [11, 0], [5, 3]], '#fff'); } }); } });
    items.sort((a, b) => a.y - b.y); for (const it of items) it.f();
    for (const b of bolts) { cx.strokeStyle = 'rgba(210,180,255,' + (1 - b.t / 0.18) + ')'; cx.lineWidth = 4; cx.lineJoin = 'round'; cx.beginPath(); b.pts.forEach((q, i) => { const p = scr(q[0], q[1], q[2]); const jx = i ? rand(-5, 5) : 0, jy = i ? rand(-5, 5) : 0; i ? cx.lineTo(p[0] + jx, p[1] + jy) : cx.moveTo(p[0], p[1]); }); cx.stroke(); cx.strokeStyle = '#fff'; cx.lineWidth = 1.5; cx.stroke(); }
    let g = c.createLinearGradient(0, PY(0), 0, PY(0) + 120); g.addColorStop(0, 'rgba(215,235,255,0.42)'); g.addColorStop(1, 'rgba(215,235,255,0)'); c.fillStyle = g; c.fillRect(0, PY(0), W, 120);
    g = c.createRadialGradient(W / 2, H / 2, 260, W / 2, H / 2, 620); g.addColorStop(0, 'rgba(0,20,0,0)'); g.addColorStop(1, 'rgba(0,20,0,0.35)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (const q of parts) { c.globalAlpha = Math.max(0, 1 - q.life / q.max); if (q.ring) { c.strokeStyle = q.col; c.lineWidth = 6; c.beginPath(); c.arc(q.x, q.y, Math.max(1, q.r * (q.life / q.max)), 0, TAU); c.stroke(); } else { c.fillStyle = q.col; c.beginPath(); c.arc(q.x, q.y, q.r, 0, TAU); c.fill(); } } c.globalAlpha = 1;
    if (S.flashRed > 0) { c.fillStyle = 'rgba(255,40,40,' + S.flashRed * 0.5 + ')'; c.fillRect(0, 0, W, H); }
  }

  /* ---------- run control ---------- */
  function resetWorld() { T = []; E = []; PR = []; bolts = []; parts = []; texts = []; ann = null; WV.n = 0; WV.state = 'build'; WV.timer = 35; WV.list = []; WV.idx = 0; WV.t = 0; S.sel = null; S.build = null; S.bomb = false; S.bombCd = 0; S.speed = 1; }
  function startRun() {
    resetWorld(); S.mode = 'play'; S.cash = 210; S.lives = S.maxLives; S.score = 0; S.kills = 0; S.endT = 0; S.win = false; S.bt = 0.5; audio.music.start(SONG); say('PROTECT THE TOMATO!', '#fff', 2.2, 40);
  }
  function demoSetup() { resetWorld(); S.mode = 'title'; ['gnome', 'flamingo', 'sprinkler', 'zapper', 'gnome'].forEach((t) => { const c = bestCell(t); if (c) placeTower(t, c.c, c.r, true); }); S.demoT = 0; }

  /* ---------- bot (also drives the ?auto flag) ---------- */
  function bestCell(type) {
    const rg = TD[type].range; let best = null, bv = -1;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { if (!buildable(c, r)) continue; let v = 0; for (const q of PSAMP) if (Math.hypot(q[0] - c - 0.5, q[1] - r - 0.5) <= rg) v += 1 + q[2] * 0.6; v += Math.random() * 0.8; if (v > bv) { bv = v; best = { c: c, r: r }; } }
    return best;
  }
  const ORDER = ['gnome', 'gnome', 'flamingo', 'sprinkler', 'zapper', 'flamingo', 'gnome', 'zapper', 'sprinkler', 'flamingo'];
  function botThink() {
    if (S.bombCd <= 0) { let best = null, bn = 0; for (const e of E) { if (e.dead || e.burrow) continue; let n = 0; for (const o of E) if (!o.dead && Math.hypot(o.x - e.x, o.y - e.y) <= 1.6) n++; if (e.boss) n += 3; if (n > bn) { bn = n; best = e; } } if (best && bn >= 5 && best.d / best.len > 0.3) bombAt(best.x, best.y); }
    let did = false; const wantPlace = T.length < 4 + WV.n * 0.8;
    if (wantPlace) { const type = ORDER[T.length % ORDER.length]; if (S.cash >= TD[type].cost) { const c = bestCell(type); if (c && placeTower(type, c.c, c.r)) did = true; } }
    if (!did) { let cand = T.filter((t) => t.lv < 3 && upCost(t) <= S.cash).sort((a, b) => a.lv - b.lv || (a.type === 'flamingo' ? -1 : 1)); if (cand.length && upgradeTower(cand[0])) did = true; }
    if (!did && WV.state === 'build' && S.cash < 150 && WV.timer < 14) callEarly();
  }

  /* ---------- input ---------- */
  function handleInput() {
    const p = input.pointer; S.hover = cellAt(p.x, p.y);
    for (let i = 0; i < 4; i++) if (input.pressed('Digit' + (i + 1), 'Numpad' + (i + 1))) { S.build = S.build === TKEYS[i] ? null : TKEYS[i]; S.sel = null; S.bomb = false; audio.sfx('tick'); }
    if (input.pressed('KeyQ', 'Escape')) { S.build = null; S.sel = null; S.bomb = false; }
    if (input.pressed('KeyU') && S.sel) upgradeTower(S.sel); if (input.pressed('KeyX') && S.sel) sellTower(S.sel);
    if (input.pressed('KeyB')) { if (S.bombCd <= 0) { S.bomb = !S.bomb; S.build = null; S.sel = null; } }
    if (input.pressed('Space', 'Enter')) callEarly(); if (input.pressed('KeyF')) S.speed = S.speed === 1 ? 2 : 1;
    if (!p.pressed) return; const B = S.btn;
    for (let i = 0; i < 4; i++) if (B['t' + i] && PG.ui.clicked(game, B['t' + i])) { S.build = S.build === TKEYS[i] ? null : TKEYS[i]; S.sel = null; S.bomb = false; audio.sfx('click'); return; }
    if (B.bomb && PG.ui.clicked(game, B.bomb)) { if (S.bombCd <= 0) { S.bomb = !S.bomb; S.build = null; S.sel = null; audio.sfx('click'); } return; }
    if (B.speed && PG.ui.clicked(game, B.speed)) { S.speed = S.speed === 1 ? 2 : 1; audio.sfx('click'); return; }
    if (B.wave && PG.ui.clicked(game, B.wave)) { callEarly(); return; }
    if (B.upg && S.sel && PG.ui.clicked(game, B.upg)) { upgradeTower(S.sel); return; }
    if (B.sell && S.sel && PG.ui.clicked(game, B.sell)) { sellTower(S.sel); return; }
    if (p.y >= BOT) return; const cl = cellAt(p.x, p.y); if (!cl) return;
    if (S.bomb) { bombAt(cl.x, cl.y); return; }
    const tw = T.find((q) => q.c === cl.c && q.r === cl.r); if (tw) { S.sel = tw; S.build = null; audio.sfx('tick'); return; }
    if (S.build) { if (buildable(cl.c, cl.r)) { if (S.cash >= TD[S.build].cost) placeTower(S.build, cl.c, cl.r); else { audio.sfx('blep', 0.6); ptext('Not enough $', p.x, p.y - 20, '#ff8a8a', 14); } } return; }
    S.sel = null;
  }

  /* ---------- UI ---------- */
  function panelTxt(c, s, x, y, o) { PG.ui.text(c, s, x, y, Object.assign({ stroke: '#14240f' }, o)); }
  function drawHUD(c) {
    PG.ui.panel(c, 8, 6, 262, 58, { color: 'rgba(20,40,20,0.82)', radius: 12 }); panelTxt(c, 'WAVE ' + Math.max(1, WV.state === 'build' ? WV.n + 1 : WV.n) + ' / ' + NW, 20, 24, { size: 20, align: 'left', color: '#ffe066' });
    const nm = WNAMES[Math.min(NW, (WV.state === 'build' ? WV.n + 1 : WV.n)) - 1] || ''; panelTxt(c, nm, 20, 48, { size: 13, align: 'left', color: '#d9f5d0' });
    if (WV.state === 'wave') { const left = E.filter((e) => !e.dead).length + (WV.list.length - WV.idx); panelTxt(c, left + ' pests', 258, 24, { size: 14, align: 'right', color: '#ffb08a' }); }
    PG.ui.panel(c, W / 2 - 80, 6, 160, 40, { color: 'rgba(20,40,20,0.82)', radius: 12 }); c.fillStyle = S.lives < 7 && Math.floor(S.t * 4) % 2 ? '#ff8a8a' : '#e6392f'; c.strokeStyle = OUT; c.lineWidth = 2; c.beginPath(); c.arc(W / 2 - 52, 26, 12, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#3c9a3a'; c.fillRect(W / 2 - 55, 11, 6, 4); panelTxt(c, 'x ' + S.lives, W / 2 - 24, 28, { size: 22, align: 'left', color: '#fff' });
    PG.ui.panel(c, W - 250, 6, 242, 58, { color: 'rgba(20,40,20,0.82)', radius: 12 }); c.fillStyle = '#ffd23f'; c.strokeStyle = OUT; c.lineWidth = 2; c.beginPath(); c.arc(W - 232, 25, 10, 0, TAU); c.fill(); c.stroke(); panelTxt(c, '$' + S.cash, W - 216, 26, { size: 24, align: 'left', color: '#ffe066' });
    panelTxt(c, S.score.toLocaleString(), W - 18, 26, { size: 22, align: 'right', color: '#fff' }); panelTxt(c, 'BEST ' + Math.max(S.hi, S.score).toLocaleString(), W - 18, 48, { size: 12, align: 'right', color: '#bfe8b0' });
  }
  function drawBar(c) {
    c.fillStyle = 'rgba(18,32,16,0.94)'; c.fillRect(0, BOT, W, H - BOT); c.fillStyle = '#5a8a40'; c.fillRect(0, BOT, W, 2); S.btn = {};
    TKEYS.forEach((k, i) => { const d = TD[k], can = S.cash >= d.cost; const b = { x: 6 + i * 116, y: BOT + 4, w: 110, h: 32, label: (i + 1) + ' ' + d.n.split(' ')[1] + ' $' + d.cost, color: can ? (S.build === k ? '#ffb703' : d.col) : '#555a66', size: 13 }; S.btn['t' + i] = b; PG.ui.button(game, c, b); if (S.build === k) { c.strokeStyle = '#fff'; c.lineWidth = 2; PG.ui.roundRect(c, b.x - 2, b.y - 2, b.w + 4, b.h + 4, 11); c.stroke(); } });
    const rdy = S.bombCd <= 0, bb = { x: 472, y: BOT + 4, w: 96, h: 32, label: rdy ? 'B GNOME BOMB' : 'BOMB ' + Math.ceil(S.bombCd) + 's', color: rdy ? (S.bomb ? '#ffb703' : '#ff7b2e') : '#555a66', size: 12 }; S.btn.bomb = bb; PG.ui.button(game, c, bb);
    const sb = { x: 574, y: BOT + 4, w: 50, h: 32, label: S.speed === 1 ? 'x1' : 'x2', color: S.speed === 2 ? '#ffb703' : '#4a6a9a', size: 15 }; S.btn.speed = sb; PG.ui.button(game, c, sb);
    const bu = WV.state === 'build'; const wb = { x: 630, y: BOT + 4, w: 124, h: 32, label: bu ? 'GO! ' + Math.max(0, Math.ceil(WV.timer)) + 's' : 'WAVE ON...', color: bu ? '#2fbf71' : '#555a66', size: 13 }; S.btn.wave = wb; PG.ui.button(game, c, wb);
    if (S.sel) { const tw = S.sel, can = tw.lv < 3 && S.cash >= upCost(tw); const ub = { x: 762, y: BOT + 4, w: 122, h: 32, label: tw.lv >= 3 ? 'MAX LEVEL' : 'U UPGRADE $' + upCost(tw), color: tw.lv >= 3 ? '#555a66' : can ? '#2fbf71' : '#7a6a3a', size: 12 }; S.btn.upg = ub; PG.ui.button(game, c, ub); const sb2 = { x: 890, y: BOT + 4, w: 64, h: 32, label: 'X SELL', color: '#b84a4a', size: 12 }; S.btn.sell = sb2; PG.ui.button(game, c, sb2); }
    else { const d = S.build ? TD[S.build] : null; panelTxt(c, d ? d.info : (T.length ? 'Click a tower to upgrade or sell it.' : 'Pick a tower, then click the grass!'), 762, BOT + 21, { size: 11, align: 'left', color: '#d9f5d0' }); }
    if (S.sel) { const tw = S.sel, st = stat(tw), p = scr(tw.c + 0.5, tw.r + 0.5, 74); const s = TD[tw.type].n + '  Lv' + tw.lv; PG.ui.panel(c, p[0] - 78, p[1] - 30, 156, 34, { color: 'rgba(20,20,40,0.88)', radius: 8 }); panelTxt(c, s, p[0], p[1] - 20, { size: 13, color: '#fff' }); panelTxt(c, 'dmg ' + Math.round(st.dmg) + '  rate ' + st.rate.toFixed(1) + '/s  rng ' + st.range.toFixed(1), p[0], p[1] - 6, { size: 10, color: '#bfe8b0' }); }
  }
  function drawTitle(c) {
    c.fillStyle = 'rgba(10,30,10,0.35)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'GNOME', W / 2 - 150, 120, { size: 112, color: '#ff4d5a', stroke: '#2a0a0e', shadow: 'rgba(0,0,0,0.5)', rotate: -0.04 + Math.sin(S.t * 1.5) * 0.012 }); PG.ui.text(c, 'SWEET', W / 2 + 190, 90, { size: 70, color: '#fff', stroke: '#14240f', shadow: 'rgba(0,0,0,0.5)', rotate: 0.04 + Math.sin(S.t * 1.3) * 0.012 });
    PG.ui.text(c, 'GNOME', W / 2 + 190, 160, { size: 70, color: '#ffe066', stroke: '#3b2200', shadow: 'rgba(0,0,0,0.5)', rotate: 0.03 + Math.sin(S.t * 1.7) * 0.012 });
    PG.ui.text(c, 'Defend the Prize Tomato from squirrels, snails, crows and one very rude raccoon.', W / 2, 238, { size: 18, color: '#fff', stroke: '#14240f' });
    const b = { x: W / 2 - 170, y: 400, w: 340, h: 64, label: 'DEFEND THE GARDEN!', color: '#2fbf71', size: 28 }; S.btn.play = b; PG.ui.button(game, c, b);
    PG.ui.text(c, '1-4 build   U upgrade   X sell   B gnome bomb   SPACE next wave   F speed', W / 2, 500, { size: 14, color: '#fff', stroke: '#14240f' }); PG.ui.text(c, 'BEST ' + S.hi.toLocaleString(), W - 20, 24, { size: 16, align: 'right', color: '#ffe066', stroke: '#3b2200' });
  }
  function drawEnd(c) {
    c.fillStyle = 'rgba(10,25,10,0.7)'; c.fillRect(0, 0, W, H); const won = S.win;
    PG.ui.text(c, won ? 'TOMATO SAVED!' : 'SALAD DISASTER', W / 2, 96, { size: 58, color: won ? '#9bf6a0' : '#ff8fa3', stroke: '#14240f' }); PG.ui.text(c, won ? 'The raccoon king has been composted.' : 'The squirrels held a victory picnic. On your tomato.', W / 2, 142, { size: 16, color: '#d9f5d0' });
    PG.ui.text(c, S.score.toLocaleString(), W / 2, 238, { size: 72, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, '"' + rankOf(S.score) + '"', W / 2, 296, { size: 26, color: '#9bf6a0', stroke: '#10331a' });
    PG.ui.text(c, 'BEST ' + S.hi.toLocaleString() + '    WAVE ' + WV.n + '/' + NW + '    PESTS ' + S.kills, W / 2, 334, { size: 15, color: '#ffe066' }); const b = { x: W / 2 - 110, y: 372, w: 220, h: 54, label: 'AGAIN', color: '#2fbf71', size: 26 }; S.btn.again = b; PG.ui.button(game, c, b);
  }

  const scene = {
    enter() { demoSetup(); },
    update(dt) {
      S.t += dt; dt = Math.min(dt, 1 / 30); updateFX(dt);
      if (S.mode === 'title') {
        S.demoT -= dt; if (S.demoT <= 0) { S.demoT = 1.1; spawn(pick(['squirrel', 'squirrel', 'snail', 'crow']), 0); } WV.n = 3; sim(dt);
        if (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.play || {}) || (S.auto && S.t > 0.3)) { audio.unlock(); audio.sfx('click'); startRun(); } return;
      }
      if (S.mode === 'over' || S.mode === 'win') { S.endT += dt; sim(dt * 0.4); if (S.endT > 0.8 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.again || {}) || S.auto)) { audio.sfx('click'); startRun(); } return; }
      S.shake = Math.max(0, S.shake - dt * 30); if (!S.auto) handleInput(); else S.hover = null;
      if (S.auto) { S.bt -= dt; if (S.bt <= 0) { S.bt = 0.35 + Math.random() * 0.4; botThink(); } S.speed = 1; }
      for (let i = 0; i < S.speed; i++) sim(dt);
    },
    draw(c) { drawWorld(c); },
    drawUI(c) {
      if (S.mode === 'title') { S.btn = {}; drawTitle(c); return; }
      drawHUD(c); drawBar(c);
      for (const t of texts) PG.ui.text(c, t.s, t.x, t.y, { size: t.size, color: t.c, stroke: '#14240f', alpha: Math.max(0, 1 - t.t / 1.2) });
      if (ann) { const a = Math.min(1, ann.t / 0.4, (ann.max - ann.t) / 0.2 + 0.2); PG.ui.text(c, ann.s, W / 2, 190, { size: ann.size, color: ann.c, stroke: '#14240f', alpha: a, shadow: 'rgba(0,0,0,0.5)' }); }
      if (S.mode === 'play' && !S.auto && T.length === 0 && !S.build) PG.ui.text(c, 'Pick a tower below, then click the grass next to the path', W / 2, 140, { size: 16, color: '#fff', stroke: '#14240f', alpha: 0.7 + 0.3 * Math.sin(S.t * 4) });
      if (S.bomb) PG.ui.text(c, 'CLICK THE GARDEN TO DROP THE GNOME BOMB', W / 2, 140, { size: 18, color: '#ffb703', stroke: '#3b2200' });
      if (S.mode === 'over' || S.mode === 'win') { S.btn = S.btn || {}; drawEnd(c); }
    }
  };
  window.__gs = { S: S, WV: WV, T: () => T, E: () => E, setAuto: (v) => { S.auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
