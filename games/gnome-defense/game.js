/* GNOME DEFENSE  -  PreGames
 * Tower defense: protect the Prize Tomato from snails, squirrels, raccoons, crows, moles and a very rude goose.
 * Mouse / touch: pick a tower (or keys 1-5), click a free lawn tile. Click a tower to upgrade / sell.
 * SPACE start wave early, X fast-forward, Q Hose Armageddon (big ability), right-click or C cancels. P pause, M mute, F fullscreen.
 */
(function () {
  'use strict';

  const W = 960, H = 540, TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'gnome-defense', title: 'Gnome Defense', width: W, height: H, bg: '#2f5d34' });
  const audio = game.audio, input = game.input, fx = game.fx;

  const CELL = 48, GY = 48, COLS = 16, ROWS = 10, PX = COLS * CELL;
  const WP = [[-1, 2], [3, 2], [3, 7], [8, 7], [8, 2], [12, 2], [12, 7], [14, 7]];
  const PT = WP.map((p) => ({ x: p[0] * CELL + CELL / 2, y: GY + p[1] * CELL + CELL / 2 }));
  const SEG = []; let TOTAL = 0;
  for (let i = 1; i < PT.length; i++) { const l = Math.hypot(PT[i].x - PT[i - 1].x, PT[i].y - PT[i - 1].y); SEG.push({ a: PT[i - 1], b: PT[i], l: l, s: TOTAL }); TOTAL += l; }
  function pathPos(d) {
    d = clamp(d, 0, TOTAL);
    for (const s of SEG) if (d <= s.s + s.l) { const u = (d - s.s) / s.l; return { x: s.a.x + (s.b.x - s.a.x) * u, y: s.a.y + (s.b.y - s.a.y) * u, a: Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x) }; }
    const s = SEG[SEG.length - 1]; return { x: s.b.x, y: s.b.y, a: Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x) };
  }

  /* ---------------------------------------------------------------- */
  /* Data                                                              */
  /* ---------------------------------------------------------------- */
  const TOWERS = {
    slinger: { name: 'Gnome Slinger', desc: 'Throws rocks. Rude ones.', cost: 50, range: 118, dmg: 11, rate: 0.62, color: '#e63946', air: true },
    sprinkler: { name: 'Soggy Sprinkler', desc: 'Slows & splashes. Ground only.', cost: 75, range: 100, dmg: 3, rate: 1.0, color: '#4cc9f0', air: false, splash: 36 },
    flamingo: { name: 'Flamingo Sniper', desc: 'Long range. Hits the biggest.', cost: 125, range: 235, dmg: 46, rate: 1.7, color: '#ff7eb6', air: true },
    pinecone: { name: 'Pinecone Cannon', desc: 'Splash boom. Ground only.', cost: 150, range: 175, dmg: 30, rate: 2.1, color: '#8a5a2b', air: false, splash: 58 },
    hive: { name: 'Angry Beehive', desc: 'Fast bees. Hits air too.', cost: 95, range: 106, dmg: 4.2, rate: 0.2, color: '#ffd23f', air: true },
  };
  const TAGS = { slinger: 'rocks', sprinkler: 'slows', flamingo: 'sniper', pinecone: 'splash', hive: 'bees' };
  const TKEYS = ['slinger', 'sprinkler', 'flamingo', 'pinecone', 'hive'];
  const ENEMIES = {
    snail: { name: 'Gerald the Snail', hp: 55, spd: 26, bounty: 4, cost: 8, leak: 1, r: 11, col: '#c9a66b' },
    squirrel: { name: 'Caffeinated Squirrel', hp: 28, spd: 90, bounty: 3, cost: 7, leak: 1, r: 8, col: '#b5651d' },
    raccoon: { name: 'Raccoon Bandit', hp: 120, spd: 46, bounty: 7, cost: 20, leak: 2, r: 12, col: '#7d8597' },
    crow: { name: 'Judgmental Crow', hp: 48, spd: 72, bounty: 6, cost: 14, leak: 1, r: 10, col: '#2b2d42', fly: true },
    mole: { name: 'Sneaky Mole', hp: 100, spd: 54, bounty: 10, cost: 26, leak: 2, r: 11, col: '#8d6e63' },
    goose: { name: 'Rude Goose', hp: 300, spd: 38, bounty: 16, cost: 55, leak: 3, r: 14, col: '#f8f9fa' },
    mega: { name: 'MEGA RACCOON (3 in a trenchcoat)', hp: 1250, spd: 30, bounty: 110, cost: 0, leak: 10, r: 20, col: '#5c677d', boss: true },
    king: { name: 'THE GOOSE KING', hp: 3200, spd: 27, bounty: 200, cost: 0, leak: 15, r: 22, col: '#ffffff', boss: true },
  };
  const WAVE_NAMES = ['Warm-up Weeds', 'Snail Mail', 'Nut Job', 'Bandits at Dusk', 'TRENCHCOAT TUESDAY', 'Caw Caw Caw', 'Mole Patrol', 'Honk If You Hate Me', 'The Slow & The Furious', 'THE GOOSE KING', 'Garden Gala Gone Wrong', 'Everyone Is Mad'];
  const SONG = (function () {
    const ch = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
    const bass = [], arp = [], lead = [], r = PG.seeded(9), sc = [72, 74, 76, 79, 81, 84];
    ch.forEach((c) => {
      [1, 0, 0, 1, 0, 1, 0, 0].forEach((on) => bass.push(on ? c[0] - 12 : 0));
      for (let i = 0; i < 8; i++) arp.push(i % 2 ? c[(i >> 1) % 3] + 12 : 0);
      for (let i = 0; i < 8; i++) lead.push(r() < 0.45 ? sc[Math.floor(r() * sc.length)] : 0);
    });
    return { bpm: 118, bass: bass, arp: arp, lead: lead, leadType: 'triangle', drums: 'k...h...s...h.h.' };
  })();
  const RANKS = [[0, 'Weed Whacker'], [3, 'Lawn Ornament'], [6, 'Gnome Apprentice'], [10, 'Tomato Guardian'], [15, 'Garden Warlord'], [20, 'Goose Whisperer'], [25, 'Legend of the Lawn'], [32, 'Supreme Gnome Overlord']];
  const rankOf = (w) => { let r = RANKS[0][1]; for (const q of RANKS) if (w >= q[0]) r = q[1]; return r; };

  /* ---------------------------------------------------------------- */
  /* Map                                                               */
  /* ---------------------------------------------------------------- */
  const pathCells = new Set(), blocked = new Set();
  const key = (c, r) => c + ',' + r;
  for (let i = 1; i < WP.length; i++) {
    const a = WP[i - 1], b = WP[i], n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    for (let k = 0; k <= n; k++) pathCells.add(key(a[0] + Math.sign(b[0] - a[0]) * k, a[1] + Math.sign(b[1] - a[1]) * k));
  }
  const decor = [];
  (function () {
    const r = PG.seeded(77);
    for (let k = 0, t = 0; k < 14 && t < 200; t++) {
      const c = Math.floor(r() * COLS), rr = Math.floor(r() * ROWS), kk = key(c, rr);
      if (pathCells.has(kk) || blocked.has(kk) || (c === 15 && rr >= 6 && rr <= 8)) continue;
      blocked.add(kk); decor.push({ c: c, r: rr, kind: r() < 0.6 ? 'tree' : 'rock', v: r() }); k++;
    }
    blocked.add(key(15, 7)); blocked.add(key(15, 6)); blocked.add(key(15, 8));
  })();
  let mapArt;
  function renderMap() {
    mapArt = PG.offscreen(PX, ROWS * CELL, (c) => {
      const r = PG.seeded(5);
      for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) { c.fillStyle = (i + j) % 2 ? '#6fbf5c' : '#68b756'; c.fillRect(i * CELL, j * CELL, CELL, CELL); }
      for (let k = 0; k < 260; k++) { c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(10,70,20,0.10)'; c.fillRect(r() * PX, r() * ROWS * CELL, 2 + r() * 3, 2 + r() * 3); }
      const fl = ['#ffd6e0', '#fff3a8', '#ffffff', '#ffb5a7', '#cdb4ff'];
      for (let k = 0; k < 70; k++) { const x = r() * PX, y = r() * ROWS * CELL; if (pathCells.has(key(Math.floor(x / CELL), Math.floor(y / CELL)))) continue; c.fillStyle = fl[Math.floor(r() * fl.length)]; c.beginPath(); c.arc(x, y, 2.4, 0, TAU); c.fill(); c.fillStyle = '#ffe066'; c.beginPath(); c.arc(x, y, 0.9, 0, TAU); c.fill(); }
      // dirt path
      const pts = PT.map((p) => ({ x: p.x, y: p.y - GY }));
      pts[0].x = -30;
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.strokeStyle = '#8d6a45'; c.lineWidth = CELL + 6; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke();
      c.strokeStyle = '#c9a26b'; c.lineWidth = CELL - 6; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke();
      c.strokeStyle = 'rgba(120,80,40,0.35)'; c.lineWidth = 2; c.setLineDash([6, 14]); c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke(); c.setLineDash([]);
      for (let k = 0; k < 120; k++) { c.fillStyle = 'rgba(90,60,30,0.25)'; const x = r() * PX, y = r() * ROWS * CELL; if (pathCells.has(key(Math.floor(x / CELL), Math.floor(y / CELL)))) c.fillRect(x, y, 3, 2); }
      // decor
      for (const d of decor) {
        const x = d.c * CELL + CELL / 2, y = d.r * CELL + CELL / 2;
        if (d.kind === 'tree') {
          c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(x + 4, y + 14, 18, 8, 0, 0, TAU); c.fill();
          c.fillStyle = '#6b4226'; c.fillRect(x - 4, y + 2, 8, 14);
          c.fillStyle = '#2f8f46'; c.beginPath(); c.arc(x, y - 4, 19, 0, TAU); c.fill();
          c.fillStyle = '#43b05c'; c.beginPath(); c.arc(x - 4, y - 8, 12, 0, TAU); c.fill();
          c.fillStyle = '#e63946'; c.beginPath(); c.arc(x + 8, y - 2, 2.5, 0, TAU); c.arc(x - 9, y + 2, 2.5, 0, TAU); c.fill();
        } else {
          c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(x + 3, y + 10, 16, 6, 0, 0, TAU); c.fill();
          c.fillStyle = '#8d99ae'; c.beginPath(); c.ellipse(x, y + 2, 15, 11, 0, 0, TAU); c.fill();
          c.fillStyle = '#b8c0d0'; c.beginPath(); c.ellipse(x - 3, y - 1, 9, 6, -0.3, 0, TAU); c.fill();
        }
      }
      // picket fence along bottom + top edges
      c.fillStyle = '#f4efe2';
      for (let x = 4; x < PX; x += 16) { c.fillRect(x, ROWS * CELL - 10, 10, 10); c.fillRect(x, 0, 10, 8); }
    }, 2);
  }

  /* ---------------------------------------------------------------- */
  /* State                                                             */
  /* ---------------------------------------------------------------- */
  const S = { mode: 'title', t: 0, money: 0, lives: 20, wave: 0, phase: 'build', timer: 0, score: 0, kills: 0, ff: false, sel: null, place: null, abil: 0, bannerT: 0, banner: null, newBest: false, endT: 0, won: false, leaked: 0, shake: 0, spawnQ: [], speedStep: 0, msg: null, seen: {}, earned: 0 };
  let best = PG.save.get('gnome-best', 0);
  let towers = [], enemies = [], projs = [], parts = [], texts = [], grid = {};
  let autoplay = /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : '');

  function reset() {
    towers = []; enemies = []; projs = []; parts = []; texts = []; grid = {};
    Object.assign(S, { money: 260, lives: 20, wave: 0, phase: 'build', timer: 18, score: 0, kills: 0, ff: false, sel: null, place: null, abil: 10, banner: null, bannerT: 0, newBest: false, endT: 0, won: false, leaked: 0, spawnQ: [], seen: {}, earned: 0 });
  }
  function burst(x, y, o) {
    const n = o.count || 8, cols = Array.isArray(o.color) ? o.color : [o.color || '#fff'];
    for (let i = 0; i < n; i++) {
      const a = o.angle !== undefined ? o.angle + rand(-1, 1) * (o.spread === undefined ? 0.6 : o.spread) : rand(0, TAU), sp = rand((o.speed || 120) * 0.2, o.speed || 120);
      if (parts.length > 700) parts.shift();
      parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, max: rand(0.6, 1.2) * (o.life || 0.5), s0: o.size || 4, s1: o.grow !== undefined ? o.grow : 0.5, color: pick(cols), drag: o.drag === undefined ? 3 : o.drag, a0: o.alpha === undefined ? 1 : o.alpha, sq: !!o.square });
    }
  }
  function ftext(x, y, str, o) { o = o || {}; texts.push({ x: x, y: y, str: str, t: 0, max: o.life || 0.9, vy: o.vy === undefined ? -36 : o.vy, color: o.color || '#fff', size: o.size || 16 }); if (texts.length > 60) texts.shift(); }

  /* ---------------------------------------------------------------- */
  /* Towers                                                            */
  /* ---------------------------------------------------------------- */
  function tstats(t) {
    const d = TOWERS[t.kind], l = t.lvl - 1;
    return { range: d.range * (1 + 0.07 * l), dmg: d.dmg * (1 + 0.6 * l), rate: d.rate * (1 - 0.1 * l), splash: d.splash ? d.splash * (1 + 0.08 * l) : 0, slow: t.kind === 'sprinkler' ? 0.4 + 0.1 * l : 0, air: d.air };
  }
  function upCost(t) { return t.lvl >= 3 ? 0 : Math.round(TOWERS[t.kind].cost * (t.lvl === 1 ? 0.75 : 1.2)); }
  function cellFree(c, r) { return c >= 0 && r >= 0 && c < COLS && r < ROWS && !pathCells.has(key(c, r)) && !blocked.has(key(c, r)) && !grid[key(c, r)]; }
  function placeTower(kind, c, r) {
    const d = TOWERS[kind];
    if (S.money < d.cost || !cellFree(c, r)) return false;
    S.money -= d.cost;
    const t = { kind: kind, c: c, r: r, x: c * CELL + CELL / 2, y: GY + r * CELL + CELL / 2, lvl: 1, cd: 0.3, ang: -Math.PI / 2, stun: 0, spent: d.cost, kills: 0, pop: 0, rec: 0 };
    towers.push(t); grid[key(c, r)] = t;
    audio.sfx('plop', 1.2); audio.sfx('chime', 4);
    burst(t.x, t.y + 10, { count: 12, color: ['#6fbf5c', '#a3e08e', '#8d6a45'], speed: 110, life: 0.4, size: 4, square: true });
    t.pop = 1;
    return true;
  }
  function upgradeTower(t) {
    const cst = upCost(t);
    if (!cst || S.money < cst) { if (cst) audio.sfx('hurt', 1.5); return; }
    S.money -= cst; t.spent += cst; t.lvl++; t.pop = 1;
    audio.sfx('powerup'); burst(t.x, t.y, { count: 16, color: ['#ffe066', '#fff'], speed: 150, life: 0.5, size: 4 });
    ftext(t.x, t.y - 26, 'LEVEL ' + t.lvl + '!', { color: '#ffe066', size: 18 });
  }
  function sellTower(t) {
    const v = Math.round(t.spent * 0.65);
    S.money += v; delete grid[key(t.c, t.r)]; towers = towers.filter((q) => q !== t);
    if (S.sel === t) S.sel = null;
    audio.sfx('coin'); ftext(t.x, t.y - 20, '+$' + v, { color: '#9bf6a0', size: 18 });
    burst(t.x, t.y, { count: 10, color: ['#fff', '#cde'], speed: 120, life: 0.4, size: 3 });
  }
  function targetable(e, st, t) {
    if (e.dead || e.burrowed || e.leaked) return false;
    if (e.fly && !st.air) return false;
    return true;
  }
  function findTarget(t, st) {
    let bestE = null, bs = -1;
    const r2 = st.range * st.range;
    for (const e of enemies) {
      if (!targetable(e, st, t)) continue;
      const dx = e.x - t.x, dy = e.y - t.y;
      if (dx * dx + dy * dy > r2) continue;
      if (t.kind === 'pinecone' && dx * dx + dy * dy < 40 * 40) continue;
      const sc = t.kind === 'flamingo' ? e.hp + e.d * 0.01 : e.d;
      if (sc > bs) { bs = sc; bestE = e; }
    }
    return bestE;
  }
  function fire(t, e, st) {
    const a = Math.atan2(e.y - t.y, e.x - t.x);
    t.ang = a; t.rec = 1;
    const mx = t.x + Math.cos(a) * 16, my = t.y + Math.sin(a) * 16;
    if (t.kind === 'slinger') { projs.push({ k: 'rock', x: mx, y: my, e: e, sp: 470, dmg: st.dmg, tx: e.x, ty: e.y }); audio.sfx('shoot', 1.3); }
    else if (t.kind === 'sprinkler') { projs.push({ k: 'water', x: mx, y: my, e: e, sp: 300, dmg: st.dmg, splash: st.splash, slow: st.slow, tx: e.x, ty: e.y }); audio.sfx('spit', 1.2); }
    else if (t.kind === 'flamingo') { projs.push({ k: 'dart', x: mx, y: my, e: e, sp: 1100, dmg: st.dmg, tx: e.x, ty: e.y, trail: true }); audio.sfx('shoot', 0.7); }
    else if (t.kind === 'pinecone') {
      const d = Math.hypot(e.x - t.x, e.y - t.y), tt = d / 250, lead = pathPos(e.d + e.spd * e.slowMul * tt);
      projs.push({ k: 'pine', x: mx, y: my, sx: mx, sy: my, tx: lead.x, ty: lead.y, t: 0, dur: Math.max(0.35, tt), dmg: st.dmg, splash: st.splash }); audio.sfx('pop', 0.7);
    } else if (t.kind === 'hive') { projs.push({ k: 'bee', x: t.x + rand(-8, 8), y: t.y + rand(-8, 8), e: e, sp: 340, dmg: st.dmg, tx: e.x, ty: e.y, ph: rand(0, 6) }); audio.sfx('tick', rand(1.6, 2.4)); }
  }
  function updateTowers(dt) {
    for (const t of towers) {
      if (t.pop > 0) t.pop = Math.max(0, t.pop - dt * 4);
      if (t.rec > 0) t.rec = Math.max(0, t.rec - dt * 6);
      if (t.stun > 0) { t.stun -= dt; continue; }
      const st = tstats(t);
      t.cd -= dt;
      const e = findTarget(t, st);
      if (e) { t.ang = Math.atan2(e.y - t.y, e.x - t.x); if (t.cd <= 0) { fire(t, e, st); t.cd = st.rate; } }
    }
  }

  /* ---------------------------------------------------------------- */
  /* Enemies                                                           */
  /* ---------------------------------------------------------------- */
  function hpScale(w) { return 1 + 0.13 * (w - 1) + 0.0055 * (w - 1) * (w - 1); }
  function spawnEnemy(type, d0, hpMul, extra) {
    const def = ENEMIES[type], p = pathPos(d0 || 0);
    const e = { type: type, def: def, hp: def.hp * (hpMul || 1), maxhp: def.hp * (hpMul || 1), d: d0 || 0, spd: def.spd * rand(0.95, 1.05), x: p.x, y: p.y, a: p.a, fly: !!def.fly, slowMul: 1, slowT: 0, dead: false, burrowed: false, bt: rand(0, 3), hurt: 0, ph: rand(0, 6), honk: rand(2, 4), bonus: 1 + 0.025 * S.wave, mul: hpMul || 1, off: rand(-9, 9) };
    if (extra) Object.assign(e, extra);
    enemies.push(e);
    if (!S.seen[type] && S.mode === 'play') { S.seen[type] = true; S.msg = { t: 3, text: def.name + ' has entered the lawn!' }; if (def.boss) { audio.sfx('blep'); fx.flash('#ff4d6d', 0.3); } }
    return e;
  }
  function damage(e, dmg, tower) {
    if (e.dead) return;
    e.hp -= dmg; e.hurt = 0.12;
    if (dmg >= 1) ftext(e.x + rand(-8, 8), e.y - e.def.r - 4, String(Math.round(dmg)), { size: dmg > 30 ? 20 : 13, color: dmg > 30 ? '#ffd166' : '#fff', life: 0.6, vy: -50 });
    if (e.hp <= 0) killEnemy(e, tower);
  }
  function killEnemy(e, tower) {
    e.dead = true; S.kills++;
    const b = Math.round(e.def.bounty * e.bonus * (e.type === 'mega' || e.type === 'king' ? 1 : 1));
    S.money += b; S.score += b * 2; S.earned += b;
    if (tower) tower.kills++;
    ftext(e.x, e.y - 14, '+$' + b, { color: '#ffe066', size: e.def.boss ? 26 : 15, life: 0.9 });
    burst(e.x, e.y, { count: e.def.boss ? 36 : 9, color: [e.def.col, '#fff', '#ffd166'], speed: e.def.boss ? 260 : 130, life: 0.5, size: e.def.boss ? 6 : 4 });
    audio.sfx(e.def.boss ? 'explode' : 'pop', e.def.boss ? 1 : rand(1.2, 1.7));
    if (e.def.boss) { fx.shake(10); game.hitstop(0.12); }
    if (e.type === 'mega') for (let k = 0; k < 3; k++) spawnEnemy('raccoon', Math.max(0, e.d - k * 14), e.mul * 0.6);
  }
  function updateEnemies(dt) {
    for (const e of enemies) {
      if (e.dead) continue;
      if (e.hurt > 0) e.hurt -= dt;
      e.ph += dt * 8;
      e.slowT -= dt; e.slowMul = e.slowT > 0 ? e.slowMul : 1;
      if (e.type === 'mole') { e.bt += dt; e.burrowed = (e.bt % 5) > 3.3; if (e.burrowed && Math.random() < 0.2) burst(e.x, e.y, { count: 1, color: '#6d4c41', size: 5, speed: 40, life: 0.4 }); }
      if (e.type === 'goose' || e.type === 'king') {
        e.honk -= dt;
        if (e.honk <= 0) {
          e.honk = e.type === 'king' ? 3.2 : 4.5;
          const rad = e.type === 'king' ? 130 : 78;
          let hit = 0;
          for (const t of towers) if (Math.hypot(t.x - e.x, t.y - e.y) < rad) { t.stun = e.type === 'king' ? 1.8 : 1.1; hit++; }
          if (hit) { audio.sfx('honk', e.type === 'king' ? 0.7 : 1.2); ftext(e.x, e.y - 26, 'HONK!', { color: '#fff', size: 22, life: 0.8 }); burst(e.x, e.y, { count: 14, color: ['#fff', '#ffd23f'], speed: rad * 2.2, life: 0.35, size: 3, drag: 4 }); }
        }
      }
      e.d += e.spd * e.slowMul * dt * (e.fly ? 1.0 : 1);
      const p = pathPos(e.d); e.x = p.x - Math.sin(p.a) * e.off * (e.fly ? 0.4 : 0.6) * 0 + 0; e.y = p.y; e.a = p.a;
      if (e.fly) { e.y += Math.sin(e.ph * 0.5) * 6; }
      if (e.d >= TOTAL) leak(e);
    }
    enemies = enemies.filter((e) => !e.dead && !e.leaked);
  }
  function leak(e) {
    e.leaked = true;
    S.lives -= e.def.leak; S.leaked += e.def.leak;
    audio.sfx('hurt', 0.9); fx.shake(6 + e.def.leak); fx.flash('#ff4d6d', 0.25);
    ftext(PT[PT.length - 1].x + 30, PT[PT.length - 1].y - 20, '-' + e.def.leak + ' TOMATO!', { color: '#ff6b6b', size: 22, life: 1.1 });
    burst(PT[PT.length - 1].x + 30, PT[PT.length - 1].y, { count: 12, color: ['#e63946', '#ff8fa3', '#ffd6e0'], speed: 160, life: 0.5, size: 4 });
    if (S.lives <= 0) { S.lives = 0; endGame(); }
  }

  /* ---------------------------------------------------------------- */
  /* Projectiles                                                       */
  /* ---------------------------------------------------------------- */
  function splashDmg(x, y, r, dmg, slow) {
    for (const e of enemies) {
      if (e.dead || e.fly || e.burrowed) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < r + e.def.r) { damage(e, dmg * (1 - 0.4 * d / (r + e.def.r))); if (slow) { e.slowMul = Math.min(e.slowMul, 1 - slow); e.slowT = 2.2; } }
    }
  }
  function updateProjs(dt) {
    for (const p of projs) {
      if (p.k === 'pine') {
        p.t += dt; const u = Math.min(1, p.t / p.dur);
        p.x = p.sx + (p.tx - p.sx) * u; p.y = p.sy + (p.ty - p.sy) * u; p.h = Math.sin(u * Math.PI) * 70;
        if (u >= 1) { p.done = true; splashDmg(p.tx, p.ty, p.splash, p.dmg); burst(p.tx, p.ty, { count: 16, color: ['#8a5a2b', '#ffb347', '#6b4226'], speed: 200, life: 0.5, size: 5 }); audio.sfx('explode', 1.6); fx.shake(2); }
        continue;
      }
      if (p.e && !p.e.dead && !p.e.burrowed) { p.tx = p.e.x; p.ty = p.e.y; }
      else if (p.e && (p.e.dead || p.e.burrowed)) { p.e = null; }
      if (p.k === 'bee') { p.ph += dt * 20; }
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), step = p.sp * dt;
      if (p.trail) burst(p.x, p.y, { count: 1, color: '#ffd6e0', size: 3, speed: 5, life: 0.2 });
      if (d <= step + 4) {
        p.done = true;
        if (p.e) {
          if (p.k === 'water') { splashDmg(p.tx, p.ty, p.splash, p.dmg, p.slow); burst(p.tx, p.ty, { count: 10, color: ['#9bdcff', '#fff', '#4cc9f0'], speed: 130, life: 0.4, size: 4 }); audio.sfx('splat', 1.8); }
          else { damage(p.e, p.dmg, null); burst(p.tx, p.ty, { count: p.k === 'bee' ? 2 : 5, color: p.k === 'dart' ? ['#ff7eb6', '#fff'] : ['#cfcfcf', '#fff', '#ffd23f'], speed: 100, life: 0.25, size: 3 }); if (p.k === 'rock') audio.sfx('hit', 1.6); }
        } else if (p.k === 'water') burst(p.tx, p.ty, { count: 6, color: ['#9bdcff', '#fff'], speed: 90, life: 0.3, size: 3 });
      } else { p.x += dx / d * step; p.y += dy / d * step; }
    }
    projs = projs.filter((p) => !p.done);
  }

  /* ---------------------------------------------------------------- */
  /* Waves                                                             */
  /* ---------------------------------------------------------------- */
  function buildWave(w) {
    const q = [];
    const types = [['snail', 1], ['squirrel', 2], ['raccoon', 4], ['crow', 5], ['mole', 7], ['goose', 9]].filter((t) => w >= t[1]).map((t) => t[0]);
    let budget = 36 + w * 26 + w * w * 1.7;
    const r = PG.seeded(w * 13 + 7);
    const interval = clamp(1.0 - w * 0.02, 0.38, 1.0);
    let t = 0;
    if (w % 5 === 0) { q.push({ t: 2, type: w % 10 === 0 ? 'king' : 'mega' }); budget *= 0.55; if (w >= 15) q.push({ t: 5 + 3, type: w % 10 === 0 ? 'king' : 'mega' }); }
    const focus = types[Math.floor(r() * types.length)];
    while (budget > 6) {
      const ty = r() < 0.4 ? focus : types[Math.floor(r() * types.length)];
      const c = ENEMIES[ty].cost; if (c > budget + 6) { if (types.length === 1) break; continue; }
      q.push({ t: t, type: ty }); budget -= c; t += interval * (0.6 + r() * 0.8) * (ENEMIES[ty].cost > 30 ? 1.6 : 1);
      if (q.length > 160) break;
    }
    q.sort((a, b) => a.t - b.t);
    return q;
  }
  function startWave() {
    if (S.phase !== 'build') return;
    S.wave++; S.phase = 'wave';
    S.spawnQ = buildWave(S.wave); S.waveT = 0;
    if (S.timer > 0 && S.wave > 1) { const bonus = Math.round(S.timer * 1.2); if (bonus > 0) { S.money += bonus; ftext(PX / 2, 70, 'Early call bonus +$' + bonus, { color: '#9bf6a0', size: 20, life: 1.4 }); } }
    S.banner = { text: 'WAVE ' + S.wave, sub: WAVE_NAMES[(S.wave - 1) % WAVE_NAMES.length] + (S.wave > WAVE_NAMES.length ? ' II' : ''), t: 2.6 };
    audio.sfx('honk', 1.4);
  }
  function updateWave(dt) {
    if (S.phase === 'build') {
      S.timer -= dt;
      if (S.timer <= 0) startWave();
    } else {
      S.waveT += dt;
      while (S.spawnQ.length && S.spawnQ[0].t <= S.waveT) { const s = S.spawnQ.shift(); spawnEnemy(s.type, 0, hpScale(S.wave)); }
      if (!S.spawnQ.length && !enemies.length) {
        S.phase = 'build'; S.timer = 14;
        const bonus = 25 + S.wave * 8; S.money += bonus; S.score += S.wave * 40 + S.leaked * 0;
        ftext(PX / 2, 120, 'Wave clear! +$' + bonus, { color: '#ffe066', size: 26, life: 1.6 });
        audio.sfx('win');
        if (S.wave === 25 && !S.won) { S.won = true; S.banner = { text: 'TOMATO SAVED!', sub: 'Wave 25 done. The lawn is yours. Keep going?', t: 4 }; fx.flash('#fff3a8', 0.5); }
      }
    }
  }

  function endGame() {
    S.mode = 'ending'; S.endT = 0; audio.music.stop(); audio.sfx('lose'); fx.shake(14); game.hitstop(0.1);
  }
  function finish() {
    S.mode = 'over'; S.endT = 0;
    const sc = S.wave * 100 + S.kills;
    S.final = sc;
    S.newBest = sc > best; if (S.newBest) { best = sc; PG.save.set('gnome-best', best); }
    game.report('gameover', { score: sc, best: best, wave: S.wave, kills: S.kills });
  }
  function startGame() {
    reset(); S.mode = 'play'; S.t = 0;
    audio.unlock(); audio.sfx('honk', 1.3); audio.music.start(SONG); game.report('start');
    S.banner = { text: 'GNOME DEFENSE', sub: 'Protect the Prize Tomato! Build gnomes on the lawn.', t: 3 };
  }
  function ability() {
    if (S.abil < 45 || S.mode !== 'play') return;
    S.abil = 0;
    audio.sfx('splat', 0.6); audio.sfx('whoosh', 0.6); fx.flash('#9bdcff', 0.45); fx.shake(5);
    for (const e of enemies) if (!e.dead) { damage(e, 30 + S.wave * 5); e.slowMul = 0.35; e.slowT = 3; }
    for (let k = 0; k < 90; k++) burst(rand(0, PX), rand(GY, GY + ROWS * CELL), { count: 1, color: ['#9bdcff', '#ffffff', '#4cc9f0'], speed: 60, life: 0.9, size: 5 });
    S.banner = { text: 'HOSE ARMAGEDDON!', sub: 'Everything is wet. Everyone is mad.', t: 1.6 };
  }

  /* ---------------------------------------------------------------- */
  /* Input / UI                                                        */
  /* ---------------------------------------------------------------- */
  const PANEL = { x: PX + 8, w: W - PX - 16 };
  const shopRect = (i) => ({ x: PANEL.x, y: 54 + i * 50, w: PANEL.w, h: 46 });
  const btnStart = { x: 470, y: 6, w: 150, h: 36, label: 'START WAVE', color: '#2a9d8f', size: 17 };
  const btnFF = { x: 628, y: 6, w: 60, h: 36, label: 'x1', color: '#6c5ce7', size: 18 };
  const btnAbil = { x: 696, y: 6, w: 64, h: 36, label: 'HOSE', color: '#4cc9f0', size: 15 };
  const selPanel = { x: PANEL.x, y: 312, w: PANEL.w, h: 216 };
  const btnUp = { x: PANEL.x + 8, y: 470, w: PANEL.w - 16, h: 26, label: '', color: '#ffb703', size: 15 };
  const btnSell = { x: PANEL.x + 8, y: 500, w: PANEL.w - 16, h: 24, label: '', color: '#ef476f', size: 14 };

  function cellAt(x, y) { return [Math.floor(x / CELL), Math.floor((y - GY) / CELL)]; }

  function handleInput() {
    const p = input.pointer;
    if (input.pressed('Digit1')) S.place = 'slinger'; if (input.pressed('Digit2')) S.place = 'sprinkler'; if (input.pressed('Digit3')) S.place = 'flamingo'; if (input.pressed('Digit4')) S.place = 'pinecone'; if (input.pressed('Digit5')) S.place = 'hive';
    if (input.pressed('Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5')) S.sel = null;
    if (input.pressed('KeyC')) { S.place = null; S.sel = null; }
    if (input.pressed('Space')) { if (S.phase === 'build') startWave(); }
    if (input.pressed('KeyX')) S.ff = !S.ff;
    if (input.pressed('KeyQ')) ability();
    if (input.pressed('KeyU') && S.sel) upgradeTower(S.sel);
    if (input.pressed('KeyS') && S.sel) sellTower(S.sel);
    if (p.pressedRight) { S.place = null; S.sel = null; }
    if (!p.pressed) return;
    if (PG.ui.hit(p.x, p.y, btnStart) && S.phase === 'build') { startWave(); return; }
    if (PG.ui.hit(p.x, p.y, btnFF)) { S.ff = !S.ff; audio.sfx('click'); return; }
    if (PG.ui.hit(p.x, p.y, btnAbil)) { ability(); return; }
    for (let i = 0; i < TKEYS.length; i++) if (PG.ui.hit(p.x, p.y, shopRect(i))) { S.place = S.place === TKEYS[i] ? null : TKEYS[i]; S.sel = null; audio.sfx('click'); return; }
    if (S.sel) {
      if (PG.ui.hit(p.x, p.y, btnUp)) { upgradeTower(S.sel); return; }
      if (PG.ui.hit(p.x, p.y, btnSell)) { sellTower(S.sel); return; }
    }
    if (p.x < PX && p.y >= GY) {
      const [c, r] = cellAt(p.x, p.y);
      const t = grid[key(c, r)];
      if (S.place && !t) { if (placeTower(S.place, c, r)) { if (!input.down('ShiftLeft', 'ShiftRight') && S.money < TOWERS[S.place].cost) S.place = null; } else if (cellFree(c, r)) { audio.sfx('hurt', 1.6); ftext(c * CELL + CELL / 2, GY + r * CELL, 'Need $' + TOWERS[S.place].cost, { color: '#ff8a8a' }); } else audio.sfx('tick', 0.6); }
      else if (t) { S.sel = t; S.place = null; audio.sfx('click'); }
      else { S.sel = null; }
    }
  }

  /* ---------------------------------------------------------------- */
  /* Drawing                                                           */
  /* ---------------------------------------------------------------- */
  function drawTower(c, t, preview) {
    const d = TOWERS[t.kind], sc = 1 + t.pop * 0.25, rec = t.rec * 4;
    c.save(); c.translate(t.x, t.y); c.scale(sc, sc);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(2, 14, 18, 7, 0, 0, TAU); c.fill();
    // base
    c.fillStyle = '#8d99ae'; PG.ui.roundRect(c, -17, -3, 34, 20, 6); c.fill();
    c.fillStyle = '#b8c0d0'; PG.ui.roundRect(c, -15, -3, 30, 10, 5); c.fill();
    if (t.stun > 0) c.globalAlpha = 0.6 + Math.sin(S.t * 30) * 0.2;
    c.save(); c.rotate(t.ang); c.translate(-rec, 0);
    if (t.kind === 'slinger') {
      c.fillStyle = '#f2c9a5'; c.beginPath(); c.arc(0, 0, 11, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(-2, 0, 9, Math.PI * 0.6, Math.PI * 1.4); c.fill(); // beard behind
      c.fillStyle = d.color; c.beginPath(); c.moveTo(-6, -7); c.lineTo(-6, 7); c.lineTo(14, 0); c.closePath(); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(6, 0, 3.5, 0, TAU); c.fill();
      c.strokeStyle = '#6b4226'; c.lineWidth = 2; c.beginPath(); c.moveTo(8, -6); c.lineTo(15, -2); c.moveTo(8, 6); c.lineTo(15, 2); c.stroke();
    } else if (t.kind === 'sprinkler') {
      c.fillStyle = '#2a9d8f'; c.beginPath(); c.arc(0, 0, 11, 0, TAU); c.fill();
      c.strokeStyle = '#1f6f66'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 7, 0, TAU); c.stroke();
      c.fillStyle = '#4cc9f0'; PG.ui.roundRect(c, 4, -4, 16, 8, 3); c.fill();
      c.fillStyle = '#e63946'; c.fillRect(18, -3, 3, 6);
    } else if (t.kind === 'flamingo') {
      c.restore(); c.save(); c.translate(0, -2);
      c.strokeStyle = '#ff9fc7'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 14); c.lineTo(0, 2); c.stroke();
      c.fillStyle = '#ff7eb6'; c.beginPath(); c.ellipse(0, -2, 10, 8, 0, 0, TAU); c.fill();
      c.rotate(t.ang); c.translate(-rec, 0);
      c.strokeStyle = '#ff7eb6'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(10, -10, 17, -2); c.stroke();
      c.fillStyle = '#ffe3ef'; c.beginPath(); c.arc(17, -2, 5, 0, TAU); c.fill();
      c.fillStyle = '#2b2d42'; c.beginPath(); c.moveTo(21, -4); c.lineTo(31, -1); c.lineTo(21, 1); c.closePath(); c.fill();
      c.fillStyle = '#111'; c.fillRect(17, -4, 2, 2);
      c.fillStyle = '#4cc9f0'; c.fillRect(14, -3, 4, 1.5); // sunglasses
    } else if (t.kind === 'pinecone') {
      c.fillStyle = '#6b4226'; PG.ui.roundRect(c, -8, -9, 28, 18, 5); c.fill();
      c.fillStyle = '#3d2314'; c.beginPath(); c.arc(20, 0, 8, 0, TAU); c.fill();
      c.fillStyle = '#8a5a2b'; c.beginPath(); c.arc(-2, 0, 10, 0, TAU); c.fill();
      c.fillStyle = '#a97142'; for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(-6 + k * 4, 0, 3.5, 0, TAU); c.fill(); }
    } else if (t.kind === 'hive') {
      c.restore(); c.save(); c.translate(0, -2);
      c.fillStyle = '#ffd23f'; for (let k = 0; k < 4; k++) { c.beginPath(); c.ellipse(0, 7 - k * 6, 13 - k * 2, 5, 0, 0, TAU); c.fill(); c.strokeStyle = '#c99a1c'; c.lineWidth = 1.5; c.stroke(); }
      c.fillStyle = '#3a2a10'; c.beginPath(); c.ellipse(0, 2, 5, 3.6, 0, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(-2.5, -9, 1.6, 0, TAU); c.arc(2.5, -9, 1.6, 0, TAU); c.fill();
      c.fillStyle = '#111'; c.beginPath(); c.arc(-2.5, -9, 0.7, 0, TAU); c.arc(2.5, -9, 0.7, 0, TAU); c.fill();
      c.strokeStyle = '#111'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-5, -12); c.lineTo(-1, -10.5); c.moveTo(5, -12); c.lineTo(1, -10.5); c.stroke();
    }
    c.restore();
    c.restore();
    if (!preview) {
      // level pips
      c.save(); c.translate(t.x, t.y + 22);
      for (let k = 0; k < t.lvl; k++) PG.ui.star(c, (k - (t.lvl - 1) / 2) * 10, 0, 4.5, '#ffe066');
      c.restore();
      if (t.stun > 0) { c.save(); c.translate(t.x, t.y - 22); c.fillStyle = '#fff'; c.font = '700 13px sans-serif'; c.textAlign = 'center'; c.fillText('*  *  *', Math.sin(S.t * 14) * 3, 0); c.restore(); }
    }
  }

  function drawEnemy(c, e) {
    const def = e.def, hurt = e.hurt > 0;
    c.save(); c.translate(e.x, e.y);
    if (e.burrowed) { c.fillStyle = '#6d4c41'; c.beginPath(); c.ellipse(0, 4, 14, 5, 0, 0, TAU); c.fill(); c.fillStyle = '#4e342e'; c.beginPath(); c.ellipse(0, 3, 8, 3, 0, 0, TAU); c.fill(); c.restore(); return; }
    const sq = 1 + Math.sin(e.ph) * 0.06;
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(1, e.fly ? 22 : def.r * 0.8, def.r * 0.9, def.r * 0.4, 0, 0, TAU); c.fill();
    if (e.fly) c.translate(0, -16);
    const face = Math.cos(e.a) >= 0 ? 1 : -1;
    c.scale(face * sq, 1 / sq);
    const col = hurt ? '#ffffff' : def.col, r = def.r;
    if (e.slowT > 0) { c.fillStyle = 'rgba(100,200,255,0.35)'; c.beginPath(); c.arc(0, 0, r + 5, 0, TAU); c.fill(); }
    if (e.type === 'snail') {
      c.fillStyle = hurt ? '#fff' : '#e8c99b'; c.beginPath(); c.ellipse(1, 5, 12, 5, 0, 0, TAU); c.fill();
      c.fillStyle = hurt ? '#fff' : '#d96c3b'; c.beginPath(); c.arc(-2, -1, 9, 0, TAU); c.fill();
      c.strokeStyle = '#8a3b1d'; c.lineWidth = 1.6; c.beginPath(); c.arc(-2, -1, 5, 0, 4.7); c.stroke();
      c.strokeStyle = e.hurt > 0 ? '#fff' : '#e8c99b'; c.lineWidth = 2; c.beginPath(); c.moveTo(9, 2); c.lineTo(11, -7); c.moveTo(12, 3); c.lineTo(15, -6); c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(11, -8, 2, 0, TAU); c.arc(15, -7, 2, 0, TAU); c.fill(); c.fillStyle = '#111'; c.fillRect(11, -8, 1.5, 1.5); c.fillRect(15, -7, 1.5, 1.5);
    } else if (e.type === 'squirrel') {
      c.fillStyle = hurt ? '#fff' : '#d08a4e'; c.beginPath(); c.ellipse(-9, -4, 8, 11, -0.5, 0, TAU); c.fill();
      c.fillStyle = col; c.beginPath(); c.ellipse(0, 1, 9, 7, 0, 0, TAU); c.fill();
      c.beginPath(); c.arc(8, -3, 6, 0, TAU); c.fill(); c.beginPath(); c.arc(6, -9, 2.4, 0, TAU); c.arc(10, -9, 2.4, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(10, -4, 2.2, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(10.6, -4, 1.2, 0, TAU); c.fill();
      c.fillStyle = '#f1c27d'; c.beginPath(); c.arc(-6 + Math.sin(e.ph) * 2, 8, 2.5, 0, TAU); c.fill();
    } else if (e.type === 'raccoon' || e.type === 'mega') {
      const s = e.type === 'mega' ? 1.7 : 1; c.scale(s, s);
      if (e.type === 'mega') { c.fillStyle = hurt ? '#fff' : '#8d6e63'; PG.ui.roundRect(c, -12, -8, 24, 22, 6); c.fill(); c.fillStyle = '#6d4c41'; c.fillRect(-12, 0, 24, 3); }
      c.strokeStyle = hurt ? '#fff' : '#4a4e5a'; c.lineWidth = 4; c.beginPath(); c.moveTo(-8, 4); c.lineTo(-17, 2 + Math.sin(e.ph) * 2); c.stroke();
      c.fillStyle = col; c.beginPath(); c.ellipse(0, 3, 11, 9, 0, 0, TAU); c.fill();
      c.beginPath(); c.arc(4, -5, 9, 0, TAU); c.fill();
      c.beginPath(); c.moveTo(-1, -11); c.lineTo(2, -17); c.lineTo(5, -11); c.moveTo(7, -11); c.lineTo(11, -16); c.lineTo(12, -9); c.fill();
      c.fillStyle = '#222'; PG.ui.roundRect(c, -1, -9, 16, 6, 3); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(3, -6, 1.8, 0, TAU); c.arc(10, -6, 1.8, 0, TAU); c.fill();
      c.fillStyle = '#111'; c.beginPath(); c.arc(3.5, -6, 0.9, 0, TAU); c.arc(10.5, -6, 0.9, 0, TAU); c.fill();
      c.fillStyle = '#222'; c.beginPath(); c.arc(14, -3, 2, 0, TAU); c.fill();
      if (e.type === 'mega') { c.fillStyle = '#ffd23f'; c.fillRect(-4, 6, 3, 3); c.fillRect(2, 6, 3, 3); }
    } else if (e.type === 'crow') {
      const fl = Math.sin(e.ph * 1.6) * 8;
      c.fillStyle = hurt ? '#fff' : '#3a3d55'; c.beginPath(); c.moveTo(-2, 0); c.lineTo(-10, -12 - fl); c.lineTo(4, -2); c.closePath(); c.fill();
      c.fillStyle = col; c.beginPath(); c.ellipse(0, 1, 11, 7, 0, 0, TAU); c.fill(); c.beginPath(); c.arc(9, -3, 6, 0, TAU); c.fill();
      c.fillStyle = '#ffa62b'; c.beginPath(); c.moveTo(13, -4); c.lineTo(21, -2); c.lineTo(13, -1); c.closePath(); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(10, -4, 1.7, 0, TAU); c.fill(); c.fillStyle = '#111'; c.fillRect(10, -4.5, 1.3, 1.5);
      c.strokeStyle = '#111'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(7, -7.5); c.lineTo(12, -5.8); c.stroke();
      c.fillStyle = hurt ? '#fff' : '#3a3d55'; c.beginPath(); c.moveTo(-2, 2); c.lineTo(-10, 10 + fl * 0.4); c.lineTo(3, 3); c.closePath(); c.fill();
    } else if (e.type === 'mole') {
      c.fillStyle = hurt ? '#fff' : '#8d6e63'; c.beginPath(); c.ellipse(0, 2, 12, 9, 0, 0, TAU); c.fill(); c.beginPath(); c.arc(8, -2, 7, 0, TAU); c.fill();
      c.fillStyle = '#ff9aa8'; c.beginPath(); c.arc(15, 0, 3.6, 0, TAU); c.fill();
      c.fillStyle = '#ffcf86'; c.beginPath(); c.arc(-8, 9, 3.5, 0, TAU); c.arc(2, 11, 3.5, 0, TAU); c.fill();
      c.fillStyle = '#111'; c.beginPath(); c.arc(10, -4, 1.4, 0, TAU); c.fill();
      c.strokeStyle = '#111'; c.lineWidth = 1; c.beginPath(); c.arc(8, -3, 4.8, -0.6, 0.6); c.stroke();
    } else if (e.type === 'goose' || e.type === 'king') {
      const s = e.type === 'king' ? 1.6 : 1; c.scale(s, s);
      c.fillStyle = hurt ? '#fff' : '#f8f9fa'; c.beginPath(); c.ellipse(-2, 4, 13, 9, 0, 0, TAU); c.fill();
      c.strokeStyle = hurt ? '#fff' : '#f8f9fa'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(6, 0); c.quadraticCurveTo(14, -6, 12, -16); c.stroke();
      c.fillStyle = '#f8f9fa'; c.beginPath(); c.arc(12, -17, 6, 0, TAU); c.fill();
      c.fillStyle = '#ff9f1c'; c.beginPath(); c.moveTo(16, -19); c.lineTo(26, -15); c.lineTo(16, -13); c.closePath(); c.fill();
      c.fillStyle = '#111'; c.beginPath(); c.arc(12, -19, 1.6, 0, TAU); c.fill();
      c.strokeStyle = '#111'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(8, -23); c.lineTo(14, -20.5); c.stroke();
      c.fillStyle = '#dde3ea'; c.beginPath(); c.ellipse(-8, 3, 8, 5, -0.4, 0, TAU); c.fill();
      if (e.type === 'king') { c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(6, -22); c.lineTo(7, -31); c.lineTo(10, -25); c.lineTo(13, -33); c.lineTo(16, -25); c.lineTo(19, -31); c.lineTo(19, -22); c.closePath(); c.fill(); c.strokeStyle = '#a87b00'; c.lineWidth = 1; c.stroke(); }
    }
    c.restore();
    // health bar
    if (e.hp < e.maxhp) {
      const w = def.boss ? 48 : 24, yy = e.y - (e.fly ? 16 : 0) - def.r - (def.boss ? 22 : 8);
      c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(e.x - w / 2 - 1, yy - 1, w + 2, 5);
      c.fillStyle = e.hp / e.maxhp > 0.5 ? '#9bf6a0' : e.hp / e.maxhp > 0.25 ? '#ffd166' : '#ff6b6b'; c.fillRect(e.x - w / 2, yy, w * clamp(e.hp / e.maxhp, 0, 1), 3);
    }
  }

  function drawTomato(c) {
    const x = PT[PT.length - 1].x + 34, y = PT[PT.length - 1].y, k = S.lives / 20, wob = Math.sin(S.t * 3) * 0.03 + (S.shake || 0);
    c.save(); c.translate(x, y); c.rotate(wob);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(2, 24, 26, 8, 0, 0, TAU); c.fill();
    c.fillStyle = k > 0.5 ? '#e63946' : k > 0.25 ? '#d1495b' : '#a63446'; c.beginPath(); c.ellipse(0, 0, 26, 23, 0, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.22)'; c.beginPath(); c.ellipse(-9, -9, 8, 5, -0.6, 0, TAU); c.fill();
    c.fillStyle = '#2f9e44'; for (let a = 0; a < 5; a++) { c.save(); c.rotate(a * 1.26); c.beginPath(); c.ellipse(0, -21, 4, 9, 0, 0, TAU); c.fill(); c.restore(); }
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-8, -2, 5.5, 6.5, 0, 0, TAU); c.ellipse(8, -2, 5.5, 6.5, 0, 0, TAU); c.fill();
    const lx = Math.sin(S.t * 1.7) * 1.5; c.fillStyle = '#111'; c.beginPath(); c.arc(-8 + lx, -1, 2.6, 0, TAU); c.arc(8 + lx, -1, 2.6, 0, TAU); c.fill();
    c.strokeStyle = '#111'; c.lineWidth = 2; c.beginPath();
    if (k > 0.5) { c.arc(0, 8, 8, 0.2, Math.PI - 0.2); } else { c.moveTo(-7, 13); c.quadraticCurveTo(0, 6, 7, 13); }
    c.stroke();
    if (k <= 0.7) { c.fillStyle = '#f4efe2'; c.beginPath(); c.arc(18, 12, 6, 0, TAU); c.arc(22, 5, 5, 0, TAU); c.fill(); }
    c.restore();
  }

  function drawWorld(c) {
    c.drawImage(mapArt, 0, GY, mapArt.logicalW, mapArt.logicalH);
    drawTomato(c);
    // placement preview
    const p = input.pointer;
    if (S.mode === 'play' && p.x < PX && p.y >= GY) {
      const [cc, rr] = cellAt(p.x, p.y);
      if (S.place) {
        const ok = cellFree(cc, rr), d = TOWERS[S.place], x = cc * CELL + CELL / 2, y = GY + rr * CELL + CELL / 2;
        c.fillStyle = ok ? 'rgba(255,255,255,0.22)' : 'rgba(255,60,60,0.3)'; c.fillRect(cc * CELL, GY + rr * CELL, CELL, CELL);
        c.strokeStyle = ok ? 'rgba(255,255,255,0.7)' : 'rgba(255,90,90,0.7)'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, d.range, 0, TAU); c.stroke(); c.fillStyle = ok ? 'rgba(255,255,255,0.07)' : 'rgba(255,60,60,0.07)'; c.fill();
        c.globalAlpha = 0.7; drawTower(c, { kind: S.place, x: x, y: y, lvl: 1, ang: -Math.PI / 4, pop: 0, rec: 0, stun: 0 }, true); c.globalAlpha = 1;
      }
    }
    if (S.sel) { const st = tstats(S.sel); c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 2; c.beginPath(); c.arc(S.sel.x, S.sel.y, st.range, 0, TAU); c.stroke(); c.fillStyle = 'rgba(255,255,255,0.08)'; c.fill(); c.strokeStyle = '#ffe066'; c.lineWidth = 3; c.strokeRect(S.sel.c * CELL + 2, GY + S.sel.r * CELL + 2, CELL - 4, CELL - 4); }
    for (const t of towers) drawTower(c, t);
    const sorted = enemies.slice().sort((a, b) => a.y - b.y);
    for (const e of sorted) if (!e.fly) drawEnemy(c, e);
    for (const e of sorted) if (e.fly) drawEnemy(c, e);
    for (const q of projs) {
      c.save();
      if (q.k === 'rock') { c.fillStyle = '#8d99ae'; c.beginPath(); c.arc(q.x, q.y, 4, 0, TAU); c.fill(); c.fillStyle = '#cfd6e4'; c.beginPath(); c.arc(q.x - 1, q.y - 1, 1.8, 0, TAU); c.fill(); }
      else if (q.k === 'water') { c.fillStyle = '#4cc9f0'; c.beginPath(); c.arc(q.x, q.y, 5, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(q.x - 1.5, q.y - 1.5, 1.8, 0, TAU); c.fill(); }
      else if (q.k === 'dart') { const a = Math.atan2(q.ty - q.y, q.tx - q.x); c.translate(q.x, q.y); c.rotate(a); c.fillStyle = '#ff7eb6'; c.fillRect(-9, -1.5, 14, 3); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(5, -3); c.lineTo(11, 0); c.lineTo(5, 3); c.closePath(); c.fill(); }
      else if (q.k === 'pine') { c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(q.x, q.y + 2, 6, 3, 0, 0, TAU); c.fill(); c.translate(q.x, q.y - q.h); c.fillStyle = '#8a5a2b'; c.beginPath(); c.ellipse(0, 0, 6, 8, 0.4, 0, TAU); c.fill(); c.strokeStyle = '#5a3a1c'; c.lineWidth = 1; c.beginPath(); c.moveTo(-4, -2); c.lineTo(4, 2); c.moveTo(-3, 2); c.lineTo(3, -3); c.stroke(); }
      else if (q.k === 'bee') { c.translate(q.x, q.y + Math.sin(q.ph) * 2); c.fillStyle = '#ffd23f'; c.beginPath(); c.ellipse(0, 0, 3.6, 2.6, 0, 0, TAU); c.fill(); c.fillStyle = '#222'; c.fillRect(-1, -2.6, 1.4, 5.2); c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.ellipse(-1, -3, 2.4, 1.4, 0.4, 0, TAU); c.fill(); }
      c.restore();
    }
    for (const q of parts) { const u = q.t / q.max, s = Math.max(0.4, q.s0 + (q.s1 - q.s0) * u); c.globalAlpha = Math.max(0, (1 - u) * q.a0); c.fillStyle = q.color; if (q.sq) c.fillRect(q.x - s / 2, q.y - s / 2, s, s); else { c.beginPath(); c.arc(q.x, q.y, s / 2, 0, TAU); c.fill(); } }
    c.globalAlpha = 1;
    for (const t of texts) PG.ui.text(c, t.str, t.x, t.y, { size: t.size, color: t.color, stroke: '#26233a', alpha: clamp((1 - t.t / t.max) * 2, 0, 1) });
  }

  function drawHUD(c) {
    c.fillStyle = '#26343a'; c.fillRect(0, 0, W, GY);
    c.fillStyle = 'rgba(255,255,255,0.06)'; c.fillRect(0, GY - 3, W, 3);
    // lives
    c.fillStyle = '#e63946'; c.beginPath(); c.ellipse(26, 25, 11, 10, 0, 0, TAU); c.fill(); c.fillStyle = '#2f9e44'; c.fillRect(24, 12, 4, 5);
    PG.ui.text(c, String(S.lives), 46, 26, { size: 26, align: 'left', color: S.lives <= 6 ? '#ff9aa2' : '#fff', stroke: '#1b1b2f' });
    PG.ui.text(c, '$' + S.money, 112, 26, { size: 26, align: 'left', color: '#ffe066', stroke: '#1b1b2f' });
    PG.ui.text(c, 'WAVE ' + S.wave, 220, 26, { size: 24, align: 'left', color: '#bde0fe', stroke: '#1b1b2f' });
    const nm = S.phase === 'build' ? (S.wave === 0 ? 'Build your gnomes!' : 'Next wave in ' + Math.ceil(S.timer) + 's') : (S.spawnQ.length + enemies.length) + ' enemies left';
    PG.ui.text(c, nm, 330, 26, { size: 15, align: 'left', color: '#d8e2dc' });
    btnStart.label = S.phase === 'build' ? (S.wave === 0 ? 'START!' : 'CALL WAVE') : 'IN PROGRESS'; btnStart.color = S.phase === 'build' ? '#2a9d8f' : '#555b66';
    PG.ui.button(game, c, btnStart);
    btnFF.label = S.ff ? 'x2' : 'x1'; btnFF.color = S.ff ? '#ff9f1c' : '#6c5ce7'; PG.ui.button(game, c, btnFF);
    const ready = S.abil >= 45; btnAbil.color = ready ? '#4cc9f0' : '#4a5560'; PG.ui.button(game, c, btnAbil);
    if (!ready) { c.fillStyle = 'rgba(0,0,0,0.45)'; PG.ui.roundRect(c, btnAbil.x, btnAbil.y, btnAbil.w * (1 - S.abil / 45), btnAbil.h, 8); c.fill(); }
    // panel
    c.fillStyle = '#26343a'; c.fillRect(PX, GY, W - PX, H - GY);
    TKEYS.forEach((k, i) => {
      const r = shopRect(i), d = TOWERS[k], can = S.money >= d.cost, on = S.place === k;
      const hover = PG.ui.hit(input.pointer.x, input.pointer.y, r);
      c.fillStyle = on ? '#4a6a58' : hover ? '#3a4c52' : '#33444a'; PG.ui.roundRect(c, r.x, r.y, r.w, r.h, 9); c.fill();
      c.strokeStyle = on ? '#ffe066' : 'rgba(255,255,255,0.12)'; c.lineWidth = on ? 3 : 1.5; c.stroke();
      c.save(); c.translate(r.x + 4, r.y + 2); c.scale(0.8, 0.8); drawTower(c, { kind: k, x: 24, y: 24, lvl: 1, ang: -Math.PI / 5, pop: 0, rec: 0, stun: 0 }, true); c.restore();
      PG.ui.text(c, d.name, r.x + 50, r.y + 14, { size: 12.5, align: 'left', color: can ? '#fff' : '#8d99ae' });
      PG.ui.text(c, '$' + d.cost, r.x + 50, r.y + 32, { size: 15, align: 'left', color: can ? '#ffe066' : '#c9733a' });
      PG.ui.text(c, TAGS[k], r.x + r.w - 8, r.y + 32, { size: 11, align: 'right', color: '#9fb3bd', weight: 600 });
      PG.ui.text(c, String(i + 1), r.x + 8, r.y + 10, { size: 10, align: 'left', color: '#7f9aa6' });
    });
    // selected info
    c.fillStyle = 'rgba(0,0,0,0.18)'; PG.ui.roundRect(c, selPanel.x, selPanel.y, selPanel.w, selPanel.h, 10); c.fill();
    if (S.sel) {
      const t = S.sel, d = TOWERS[t.kind], st = tstats(t);
      PG.ui.text(c, d.name, selPanel.x + selPanel.w / 2, selPanel.y + 18, { size: 16, color: '#fff' });
      PG.ui.text(c, 'Level ' + t.lvl + (t.lvl >= 3 ? ' (MAX)' : ''), selPanel.x + selPanel.w / 2, selPanel.y + 38, { size: 13, color: '#ffe066' });
      const rows = [['Damage', Math.round(st.dmg * 10) / 10], ['Range', Math.round(st.range)], ['Rate', (1 / st.rate).toFixed(1) + '/s'], ['Kills', t.kills]];
      if (t.kind === 'sprinkler') rows.splice(3, 0, ['Slow', Math.round(st.slow * 100) + '%']);
      rows.forEach((r, i) => { PG.ui.text(c, r[0], selPanel.x + 12, selPanel.y + 64 + i * 22, { size: 13, align: 'left', color: '#9fb3bd' }); PG.ui.text(c, String(r[1]), selPanel.x + selPanel.w - 12, selPanel.y + 64 + i * 22, { size: 14, align: 'right', color: '#fff' }); });
      const uc = upCost(t);
      btnUp.label = uc ? 'UPGRADE $' + uc + '  (U)' : 'MAX LEVEL'; btnUp.color = uc && S.money >= uc ? '#ffb703' : '#5a6068'; PG.ui.button(game, c, btnUp);
      btnSell.label = 'SELL +$' + Math.round(t.spent * 0.65) + '  (S)'; PG.ui.button(game, c, btnSell);
    } else if (S.place) {
      const d = TOWERS[S.place];
      PG.ui.text(c, d.name, selPanel.x + selPanel.w / 2, selPanel.y + 20, { size: 16, color: '#fff' });
      PG.ui.text(c, 'Click a free lawn tile', selPanel.x + selPanel.w / 2, selPanel.y + 48, { size: 13, color: '#bde0fe' });
      PG.ui.text(c, 'Press C to cancel', selPanel.x + selPanel.w / 2, selPanel.y + 68, { size: 12, color: '#9fb3bd' });
      PG.ui.text(c, d.desc, selPanel.x + selPanel.w / 2, selPanel.y + 86, { size: 11, color: '#d8e2dc' });
      PG.ui.text(c, 'Range ' + d.range + '   Dmg ' + d.dmg, selPanel.x + selPanel.w / 2, selPanel.y + 110, { size: 13, color: '#fff' });
      PG.ui.text(c, d.air ? 'Hits ground + air' : 'Ground only', selPanel.x + selPanel.w / 2, selPanel.y + 132, { size: 12, color: d.air ? '#9bf6a0' : '#ffb4a2' });
    } else {
      PG.ui.text(c, 'Pick a gnome (1-5)', selPanel.x + selPanel.w / 2, selPanel.y + 28, { size: 14, color: '#bde0fe' });
      PG.ui.text(c, 'or click a tower to', selPanel.x + selPanel.w / 2, selPanel.y + 52, { size: 12, color: '#9fb3bd' });
      PG.ui.text(c, 'upgrade / sell it.', selPanel.x + selPanel.w / 2, selPanel.y + 70, { size: 12, color: '#9fb3bd' });
      PG.ui.text(c, 'SPACE call wave', selPanel.x + selPanel.w / 2, selPanel.y + 110, { size: 12, color: '#9fb3bd' });
      PG.ui.text(c, 'X speed   Q hose', selPanel.x + selPanel.w / 2, selPanel.y + 128, { size: 12, color: '#9fb3bd' });
    }
    if (S.banner) {
      const b = S.banner, al = clamp(b.t * 1.5, 0, 1);
      PG.ui.text(c, b.text, PX / 2, 200, { size: 56, color: '#fff', stroke: '#26343a', alpha: al, scale: 1 + Math.max(0, b.t - 2.1) * 0.4, shadow: 'rgba(0,0,0,0.25)' });
      PG.ui.text(c, b.sub, PX / 2, 246, { size: 20, color: '#ffe5ec', stroke: '#26343a', alpha: al });
    }
    if (S.msg) PG.ui.text(c, S.msg.text, PX / 2, GY + 460 - 8, { size: 17, color: '#ffe066', stroke: '#26233a', alpha: clamp(S.msg.t, 0, 1) });
    if (S.won && S.wave === 25) { /* banner handles it */ }
  }

  function drawTitle(c) {
    c.fillStyle = 'rgba(15,40,25,0.45)'; c.fillRect(0, 0, W, H);
    const t = S.t;
    PG.ui.text(c, 'GNOME', W / 2, 110, { size: 110, color: '#ffd6e0', stroke: '#6b1d3a', shadow: 'rgba(0,0,0,0.3)', rotate: -0.03 + Math.sin(t * 1.3) * 0.012 });
    PG.ui.text(c, 'DEFENSE', W / 2, 205, { size: 92, color: '#b7f5c2', stroke: '#1f4d2c', shadow: 'rgba(0,0,0,0.3)', rotate: 0.025 + Math.sin(t * 1.1) * 0.01 });
    PG.ui.text(c, 'Protect the Prize Tomato from literally everything.', W / 2, 270, { size: 22, color: '#fff', stroke: '#26343a' });
    const b = { x: W / 2 - 130, y: 304, w: 260, h: 68, label: 'PLAY', color: '#ff7aa8', size: 38 };
    S.btn = b; PG.ui.button(game, c, b);
    PG.ui.panel(c, W / 2 - 330, 404, 660, 100, { color: 'rgba(25,40,45,0.88)' });
    PG.ui.text(c, 'Pick a gnome (1-5), click the lawn to build, click a tower to upgrade.', W / 2, 430, { size: 17, color: '#fff' });
    PG.ui.text(c, 'SPACE calls the next wave early for bonus cash.  X = fast forward.', W / 2, 454, { size: 15, color: '#bde0fe' });
    PG.ui.text(c, 'Q = Hose Armageddon (hits everything).  Geese honk and stun your towers!', W / 2, 478, { size: 15, color: '#ffd6a5' });
    PG.ui.text(c, 'BEST ' + best, W - 20, 24, { size: 20, align: 'right', color: '#ffe066', stroke: '#26343a' });
  }

  function drawOver(c) {
    c.fillStyle = 'rgba(15,10,25,' + clamp(S.endT * 1.5, 0, 0.75) + ')'; c.fillRect(0, 0, W, H);
    PG.ui.panel(c, W / 2 - 270, 56, 540, 430, { color: 'rgba(30,22,48,0.95)', stroke: '#ff9ccf', lineWidth: 4 });
    PG.ui.text(c, 'TOMATO EATEN', W / 2, 106, { size: 50, color: '#ff9aa2', stroke: '#5a1f2a' });
    PG.ui.text(c, 'It was a good tomato. It had dreams.', W / 2, 146, { size: 18, color: '#d9c7ff' });
    PG.ui.text(c, 'Wave ' + S.wave, W / 2, 206, { size: 66, color: '#ffe066', stroke: '#3b2230' });
    PG.ui.text(c, '"' + rankOf(S.wave) + '"', W / 2, 256, { size: 28, color: '#b7f5c2', stroke: '#1f4d2c' });
    if (S.newBest) PG.ui.text(c, 'NEW BEST!', W / 2 + 180, 196, { size: 24, color: '#ff9ff3', stroke: '#3b1a4a', rotate: 0.2 });
    const rows = [['Pests defeated', S.kills], ['Towers built', towers.length], ['Cash earned', '$' + S.earned], ['Score', S.final]];
    rows.forEach((r, i) => { const x = W / 2 + (i % 2 ? 14 : -230), y = 310 + Math.floor(i / 2) * 32; PG.ui.text(c, r[0], x, y, { size: 16, align: 'left', color: '#bfb3dd' }); PG.ui.text(c, String(r[1]), x + 214, y, { size: 18, align: 'right', color: '#fff' }); });
    PG.ui.text(c, 'BEST SCORE ' + best, W / 2, 392, { size: 18, color: '#ffe066' });
    const b = { x: W / 2 - 120, y: 414, w: 240, h: 54, label: 'AGAIN!', color: '#ff7aa8', size: 28 };
    S.btn = b; PG.ui.button(game, c, b);
  }

  /* ---------------------------------------------------------------- */
  /* Autoplay (bot for balance testing)                               */
  /* ---------------------------------------------------------------- */
  let botCells = null;
  function bot() {
    if (!botCells) {
      botCells = [];
      for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
        if (pathCells.has(key(c, r)) || blocked.has(key(c, r))) continue;
        let n = 0; for (let dc = -2; dc <= 2; dc++) for (let dr = -2; dr <= 2; dr++) if (pathCells.has(key(c + dc, r + dr))) n++;
        if (n > 0) botCells.push({ c: c, r: r, n: n });
      }
      botCells.sort((a, b) => b.n - a.n);
    }
    if (S.phase === 'build' && S.wave === 0 && S.timer < 15) startWave();
    if (S.phase === 'build' && S.timer < 8) startWave();
    const mix = ['slinger', 'pinecone', 'flamingo', 'sprinkler', 'hive', 'flamingo', 'pinecone'];
    const want = mix[towers.length % mix.length];
    const free = botCells.find((q) => cellFree(q.c, q.r));
    const cost = TOWERS[want].cost;
    // prefer upgrading when affordable and many towers exist
    const up = towers.filter((t) => t.lvl < 3).sort((a, b) => a.lvl - b.lvl)[0];
    if (up && towers.length >= 5 && S.money >= upCost(up) && S.money - upCost(up) >= 0 && (up.lvl === 1 || towers.length >= 9)) { upgradeTower(up); return; }
    if (free && S.money >= cost) placeTower(want, free.c, free.r);
    else if (up && S.money >= upCost(up) && !free) upgradeTower(up);
    if (S.abil >= 45 && enemies.length > 6) ability();
  }

  /* ---------------------------------------------------------------- */
  /* Scene                                                             */
  /* ---------------------------------------------------------------- */
  function tick(dt) {
    S.t += dt;
    if (autoplay && S.mode === 'play' && game.frame % 20 === 0) bot();
    updateWave(dt); updateTowers(dt); updateEnemies(dt); updateProjs(dt);
    S.abil = Math.min(45, S.abil + dt);
    if (S.banner) { S.banner.t -= dt; if (S.banner.t <= 0) S.banner = null; }
    if (S.msg) { S.msg.t -= dt; if (S.msg.t <= 0) S.msg = null; }
  }
  function fxTick(dt) {
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; if (p.t > p.max) { parts.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
    for (let i = texts.length - 1; i >= 0; i--) { const t = texts[i]; t.t += dt; t.y += t.vy * dt; if (t.t > t.max) texts.splice(i, 1); }
  }
  const scene = {
    enter() { S.mode = 'title'; reset(); },
    update(dt) {
      if (S.mode === 'title') { S.t += dt; fxTick(dt); if (input.confirm() || (S.btn && PG.ui.clicked(game, S.btn))) startGame(); }
      else if (S.mode === 'play') {
        handleInput();
        const n = S.ff ? 2 : 1;
        for (let i = 0; i < n && S.mode === 'play'; i++) tick(dt);
        fxTick(dt * n);
      } else if (S.mode === 'ending') {
        S.endT += dt; S.t += dt; updateEnemies(0); fxTick(dt);
        if (S.endT > 1.4) finish();
      } else { S.endT += dt; S.t += dt; fxTick(dt); if (S.endT > 0.8 && (input.confirm() || (S.btn && PG.ui.clicked(game, S.btn)))) startGame(); }
    },
    draw(c) { drawWorld(c); },
    drawUI(c) {
      if (S.mode === 'title') drawTitle(c);
      else { drawHUD(c); if (S.mode === 'over') drawOver(c); }
    },
  };
  renderMap();
  window.__td = { S: S, get towers() { return towers; }, get enemies() { return enemies; }, setAuto: (v) => { autoplay = !!v; }, sim: (n) => { for (let i = 0; i < n && S.mode === 'play'; i++) { game.frame++; tick(1 / 60); fxTick(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
