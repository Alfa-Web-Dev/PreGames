/* HAMSTER HELL  -  PreGames
 * Horizontal bullet-hell shmup. A hamster in a space-ball vs the household.
 * Move: arrows / WASD (Shift = focus, slow + shows hitbox). Shooting is automatic. X / B = bomb (Wheel Spin).
 * Mouse / touch: ship follows the pointer. Touch: tap the BOMB button. P pause, M mute, F fullscreen.
 */
(function () {
  'use strict';

  const W = 960, H = 540, TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'hamster-hell', title: 'Hamster Hell', width: W, height: H, bg: '#1d1630' });
  const audio = game.audio, input = game.input, fx = game.fx;

  const POWER_AT = [0, 60, 140, 240, 360], POWER_MAX = 400;
  const STAGES = [
    { name: 'STAGE 1', sub: 'The Kitchen Counter', top: '#3a2c5a', bot: '#7a4f6e', floor: '#c9a27a', wall: '#8d6e63' },
    { name: 'STAGE 2', sub: 'Living Room Carpet', top: '#1f3b5c', bot: '#4a6fa5', floor: '#7d4e57', wall: '#4b3a5a' },
    { name: 'STAGE 3', sub: 'The Cat\'s Territory', top: '#2b1b2e', bot: '#6b2f4a', floor: '#5b4636', wall: '#3a2a3f' },
  ];
  const RANKS = [[0, 'Seed Snacker'], [30000, 'Wheel Warmer'], [90000, 'Crumb Dodger'], [180000, 'Graze Goblin'], [320000, 'Bullet Whisperer'], [500000, 'Hamster Overlord'], [800000, 'Lord of the Cage']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };
  const DEATH_LINES = ['The hamster saw the light. It was a toaster.', 'Squeaked his last squeak.', 'Hamster.exe has stopped responding.', 'Seeds were not enough.'];

  const SONG1 = (function () {
    const ch = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]];
    const bass = [], arp = [], lead = [], r = PG.seeded(3), sc = [69, 72, 74, 76, 79, 81];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 4 === 0 ? c[0] - 24 : i % 4 === 2 ? c[0] - 12 : 0); arp.push(i % 2 ? c[(i >> 1) % 3] : 0); lead.push(r() < 0.35 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 150, bass: bass, arp: arp, lead: lead, leadType: 'square', drums: 'k.h.s.hhk.hks.hh' };
  })();
  const SONG_BOSS = (function () {
    const ch = [[50, 53, 57], [50, 53, 57], [46, 50, 53], [48, 52, 55]];
    const bass = [], arp = [], lead = [], r = PG.seeded(11), sc = [62, 65, 69, 72, 74, 77];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 2 === 0 ? c[0] - 24 : 0); arp.push(c[(i) % 3] + 12); lead.push(r() < 0.5 ? sc[Math.floor(r() * sc.length)] + 12 : 0); } });
    return { bpm: 172, bass: bass, arp: arp, lead: lead, leadType: 'sawtooth', drums: 'k.hhs.hhk.hhskhh' };
  })();

  /* ---------------------------------------------------------------- */
  /* State                                                             */
  /* ---------------------------------------------------------------- */
  const S = { mode: 'title', t: 0, stage: 0, st: 0, score: 0, shown: 0, hi: PG.save.get('hamster-hi', 0), lives: 3, bombs: 3, power: 0, graze: 0, banner: null, endT: 0, newHi: false, nextExtend: 20000, boss: null, bombT: 0, flashT: 0, kills: 0, clear: 0, hits: 0, bombsUsed: 0, bestStage: 0, bg: 0, timeLeft: 0, noMiss: true, bonus: 0, auto: false };
  let P, bullets = [], shots = [], enemies = [], items = [], beams = [], script = [];
  let bot = /[?&#]bot/.test(typeof location !== 'undefined' ? location.search + location.hash : '');

  function newPlayer() { return { x: 120, y: H / 2, inv: 2, fire: 0, dying: 0, focus: false, anim: 0, tx: 120, ty: H / 2, spin: 0 }; }

  function reset() {
    P = newPlayer(); bullets = []; shots = []; enemies = []; items = []; beams = []; script = [];
    Object.assign(S, { score: 0, shown: 0, lives: 3, bombs: 3, power: 60, graze: 0, banner: null, endT: 0, newHi: false, nextExtend: 20000, boss: null, bombT: 0, kills: 0, hits: 0, bombsUsed: 0, noMiss: true });
  }
  function startStage(n) {
    S.stage = n; S.st = 0; S.boss = null; S.noMiss = true; S.bestStage = Math.max(S.bestStage, n);
    bullets = []; enemies = []; items = []; beams = []; shots = [];
    script = genStage(n);
    S.banner = { text: STAGES[n].name, sub: STAGES[n].sub, t: 2.6 };
    audio.music.start(SONG1);
  }
  function startGame() {
    reset(); S.mode = 'play'; S.t = 0;
    const m = /[#&?]stage=(\d)/.exec(typeof location !== 'undefined' ? location.search + location.hash : '');
    audio.unlock(); startStage(m ? clamp(parseInt(m[1], 10) - 1, 0, 2) : 0);
    game.report('start');
  }

  /* ---------------------------------------------------------------- */
  /* Bullets                                                           */
  /* ---------------------------------------------------------------- */
  const CAP = 1100;
  function bul(x, y, ang, spd, o) {
    if (bullets.length >= CAP) return null;
    o = o || {};
    const m = 1 + 0.07 * S.stage;
    const b = { x: x, y: y, vx: Math.cos(ang) * spd * m, vy: Math.sin(ang) * spd * m, r: o.r || 4.5, k: o.k || 'orb', col: o.col || '#ff6b9d', age: 0, ax: o.ax || 0, ay: o.ay || 0, rot: rand(0, TAU), grazed: false, life: o.life || 99, turn: o.turn, ex: o.ex, ang: ang };
    bullets.push(b); return b;
  }
  const aimAng = (x, y) => Math.atan2(P.y - y, P.x - x);
  function ring(x, y, n, spd, off, o) { for (let i = 0; i < n; i++) bul(x, y, off + i * TAU / n, spd, o); }
  function fan(x, y, n, spd, spread, o, base) { const a0 = base === undefined ? aimAng(x, y) : base; for (let i = 0; i < n; i++) bul(x, y, a0 + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread), spd, o); }
  function clearBullets(toScore) {
    let n = 0;
    for (const b of bullets) { n++; if (toScore && n % 5 === 0) fx.burst(b.x, b.y, { count: 2, color: '#fff3a8', speed: 60, life: 0.3, size: 3, gravity: 0 }); }
    if (toScore) addScore(n * 6);
    bullets = []; beams = [];
  }
  function addScore(v) {
    S.score += v;
    if (S.score >= S.nextExtend) { S.nextExtend = S.nextExtend < 60000 ? 60000 : S.nextExtend + 100000; S.lives = Math.min(6, S.lives + 1); fx.text(W / 2, 120, 'EXTEND! +1 HAMSTER', { size: 28, color: '#ffe066', life: 1.6 }); audio.sfx('powerup'); }
  }

  /* ---------------------------------------------------------------- */
  /* Enemies                                                           */
  /* ---------------------------------------------------------------- */
  const DEF = {
    fly: { hp: 3, r: 11, score: 100 }, drone: { hp: 4, r: 11, score: 140 }, mouse: { hp: 5, r: 12, score: 150 },
    toast: { hp: 18, r: 19, score: 600 }, vac: { hp: 34, r: 22, score: 1000 },
  };
  function spawn(kind, x, y, o) {
    const d = DEF[kind], hp = d.hp * (1 + 0.15 * S.stage);
    const e = Object.assign({ kind: kind, x: x, y: y, y0: y, hp: hp, maxhp: hp, r: d.r, t: 0, cd: rand(0.6, 1.4), hurt: 0, drop: 0, a: 0, ph: rand(0, 6) }, o || {});
    enemies.push(e); return e;
  }
  function genStage(n) {
    const r = PG.seeded(40 + n * 7), sc = [];
    let t = 2;
    const T = {
      flies: () => { const y = rand(90, H - 90), amp = rand(40, 90); for (let i = 0; i < 6; i++) sc.push({ t: t + i * 0.5, f: () => spawn('fly', W + 20, y, { amp: amp, drop: i === 5 ? 1 : 0 }) }); t += 6; },
      pairs: () => { for (let i = 0; i < 5; i++) { sc.push({ t: t + i * 0.55, f: () => spawn('fly', W + 20, 110, { amp: 30 }) }); sc.push({ t: t + i * 0.55, f: () => spawn('fly', W + 20, H - 110, { amp: 30, drop: i === 4 ? 1 : 0 }) }); } t += 6; },
      mice: () => { const k = 3 + n; for (let i = 0; i < k; i++) { const y = rand(50, H - 50); sc.push({ t: t + i * 0.9, f: () => spawn('mouse', W + 20, y, { y0: y }) }); } t += 5 + k * 0.4; },
      drones: () => { const y = rand(140, H - 140); for (let i = 0; i < 8; i++) sc.push({ t: t + i * 0.35, f: () => spawn('drone', W + 20, y + Math.abs(i - 3.5) * 22 * (i < 4 ? 1 : -1), { drop: i === 7 ? 1 : 0 }) }); t += 6; },
      toast: () => { const y = r() < 0.5 ? 140 : H - 140; sc.push({ t: t, f: () => spawn('toast', W + 30, y, { tx: 760 - r() * 60, big: 1 }) }); t += 8; },
      toast2: () => { sc.push({ t: t, f: () => spawn('toast', W + 30, 130, { tx: 790, drop: 1 }) }); sc.push({ t: t + 1.2, f: () => spawn('toast', W + 30, H - 130, { tx: 700, drop: 1 }) }); t += 11; },
      vac: () => { const y = rand(150, H - 150); sc.push({ t: t, f: () => spawn('vac', W + 40, y, { tx: 720, drop: 1 }) }); t += 10; },
    };
    const pool = n === 0 ? ['flies', 'pairs', 'mice', 'drones', 'toast', 'flies', 'drones', 'toast', 'mice', 'toast2']
      : n === 1 ? ['pairs', 'drones', 'toast', 'vac', 'mice', 'toast2', 'drones', 'vac', 'flies', 'toast2']
        : ['mice', 'toast2', 'vac', 'drones', 'pairs', 'vac', 'toast', 'mice', 'toast2', 'drones'];
    pool.forEach((k) => T[k]());
    sc.push({ t: t + 4, f: () => startBoss(n) });
    sc.sort((a, b) => a.t - b.t);
    return sc;
  }
  function dropItems(e) {
    const k = e.kind;
    if (e.drop || Math.random() < 0.3) items.push({ k: 'P', x: e.x, y: e.y, vx: 40, vy: rand(-60, 60), big: e.drop && k !== 'fly' && k !== 'drone' });
    if (k === 'toast' || k === 'vac') for (let i = 0; i < 4; i++) items.push({ k: 's', x: e.x + rand(-14, 14), y: e.y + rand(-14, 14), vx: rand(0, 80), vy: rand(-80, 80) });
    if (k === 'vac' && Math.random() < 0.5) items.push({ k: 'B', x: e.x, y: e.y, vx: 30, vy: 0 });
  }
  function killEnemy(e) {
    e.dead = true; S.kills++;
    addScore(DEF[e.kind].score);
    audio.sfx(e.kind === 'toast' || e.kind === 'vac' ? 'explode' : 'pop', e.kind === 'fly' ? 1.6 : 1.1);
    fx.burst(e.x, e.y, { count: e.r > 15 ? 26 : 10, color: ['#ffd166', '#ff9f1c', '#fff', '#ef476f'], speed: e.r > 15 ? 260 : 160, life: 0.5, size: e.r > 15 ? 6 : 4, gravity: 0 });
    if (e.r > 15) { fx.shake(5); game.hitstop(0.04); }
    dropItems(e);
  }
  function updateEnemy(e, dt) {
    e.t += dt; e.cd -= dt; if (e.hurt > 0) e.hurt -= dt;
    switch (e.kind) {
      case 'fly':
        e.x -= 105 * dt; e.y = e.y0 + Math.sin(e.t * 2.4 + e.ph) * e.amp;
        if (e.cd <= 0 && e.x < W - 40 && e.x > 160) { e.cd = rand(1.6, 2.4); bul(e.x, e.y, aimAng(e.x, e.y), 150, { col: '#ffd166' }); }
        break;
      case 'drone':
        e.x -= 135 * dt; e.y += Math.sin(e.t * 3 + e.ph) * 30 * dt;
        if (e.cd <= 0 && e.x < W - 60 && e.x > 200) { e.cd = rand(1.5, 2.6); bul(e.x, e.y, aimAng(e.x, e.y), 175, { col: '#8ecae6' }); }
        break;
      case 'mouse': {
        if (e.t < 0.9) { e.warn = true; e.y = PG.damp(e.y, P.y * 0.5 + e.y0 * 0.5, 4, dt); } else { e.warn = false; e.x -= 400 * dt; }
        break;
      }
      case 'toast':
        if (e.x > e.tx) e.x -= 130 * dt; e.y = e.y0 + Math.sin(e.t * 1.2) * 30;
        if (e.cd <= 0 && e.x <= e.tx + 4) { e.cd = 2.0; e.n = (e.n || 0) + 1; if (e.n % 2) ring(e.x, e.y, 10, 120, rand(0, TAU), { col: '#ffb703', k: 'toast', r: 6 }); else fan(e.x, e.y, 3, 165, 0.5, { col: '#ff6b6b' }); }
        if (e.t > 13) e.x -= 0 - 0, e.y -= 0, e.leave = true;
        if (e.leave) e.x += 140 * dt;
        break;
      case 'vac':
        if (e.x > e.tx) e.x -= 110 * dt; e.y = e.y0 + Math.sin(e.t * 0.9) * 50;
        if (e.x <= e.tx + 4) {
          e.sp = (e.sp || 0) + dt;
          const ph = e.sp % 7;
          if (ph < 4.5) { e.acd = (e.acd || 0) - dt; if (e.acd <= 0) { e.acd = 0.1; e.a += 0.34; bul(e.x - 16, e.y, e.a + Math.PI, 135, { col: '#b8f2e6', r: 4 }); bul(e.x - 16, e.y, e.a, 135, { col: '#b8f2e6', r: 4 }); } }
        }
        if (e.t > 15) e.leave = true;
        if (e.leave) e.x += 120 * dt;
        break;
    }
    if (e.x < -50 || e.x > W + 70 || e.y < -40 || e.y > H + 40) { if (e.t > 1) e.dead = true; }
  }

  /* ---------------------------------------------------------------- */
  /* Bosses                                                            */
  /* ---------------------------------------------------------------- */
  const BOSS = [
    {
      name: 'ROOMBA PRIME', col: '#44475a', phases: [
        { name: 'Dust Bunny Ring', hp: 230, fn(b, dt) { b.c1 -= dt; b.c2 -= dt; if (b.c1 <= 0) { b.c1 = 1.15; b.o = (b.o || 0) + 0.31; ring(b.x, b.y, 15, 125, b.o, { col: '#ffb3c6' }); } if (b.c2 <= 0) { b.c2 = 2.3; fan(b.x, b.y, 3, 175, 0.5, { col: '#ffd166', k: 'rice' }); } move(b, 800, 270 + Math.sin(b.t * 0.7) * 150, dt); } },
        { name: 'Crumb Spiral', hp: 340, fn(b, dt) { b.c1 -= dt; if (b.c1 <= 0) { b.c1 = 0.065; b.o = (b.o || 0) + 0.27 * (b.dir || 1); bul(b.x, b.y, b.o, 145, { col: '#ff9f1c', k: 'rice' }); bul(b.x, b.y, b.o + Math.PI, 145, { col: '#ff9f1c', k: 'rice' }); bul(b.x, b.y, b.o + Math.PI / 2, 125, { col: '#ffd6a5' }); } if (b.t % 6 < 0.05) b.dir = -(b.dir || 1); move(b, 810, 270 + Math.sin(b.t * 0.5) * 120, dt); } },
        { name: 'Mop Tsunami', hp: 400, fn(b, dt) { b.c1 -= dt; b.c2 -= dt; if (b.c1 <= 0) { b.c1 = 1.05; const gap = Math.floor(rand(1, 10)); for (let i = 0; i < 14; i++) if (Math.abs(i - gap) > 1.5) bul(W + 10, 20 + i * 37, Math.PI, 170, { col: '#7bdff2', r: 6, k: 'big' }); } if (b.c2 <= 0) { b.c2 = 2.0; b.o = (b.o || 0) + 0.2; ring(b.x, b.y, 12, 115, b.o, { col: '#f2b5d4' }); } move(b, 800, 270 + Math.sin(b.t) * 170, dt); } },
      ],
    },
    {
      name: 'TOASTER OVERLORD', col: '#b8c0cc', phases: [
        { name: 'Toast Volley', hp: 340, fn(b, dt) { b.c1 -= dt; b.c2 -= dt; if (b.c1 <= 0) { b.c1 = 0.85; fan(b.x, b.y, 5, 175, 0.9, { col: '#ffb703', k: 'toast', r: 7 }); } if (b.c2 <= 0) { b.c2 = 2.6; b.o = (b.o || 0) + 0.2; ring(b.x, b.y, 14, 115, b.o, { col: '#ff6b6b' }); } move(b, 800, 270 + Math.sin(b.t * 0.8) * 160, dt); } },
        { name: 'Pop-Up Pop-Up', hp: 420, fn(b, dt) { b.c1 -= dt; b.c2 -= dt; if (b.c1 <= 0) { b.c1 = 1.7; for (let i = 0; i < 16; i++) bul(b.x, b.y, rand(0, TAU), rand(70, 110), { col: '#ffb703', k: 'toast', r: 7, turn: { t: 0.9 + i * 0.03, spd: 185 } }); audio.sfx('pop', 0.8); } if (b.c2 <= 0) { b.c2 = 0.22; bul(rand(W * 0.3, W), -10, Math.PI / 2 + 0.2, 125, { col: '#c0c8d6', k: 'rice' }); bul(rand(W * 0.3, W), H + 10, -Math.PI / 2 - 0.2, 125, { col: '#c0c8d6', k: 'rice' }); } move(b, 810, 270 + Math.sin(b.t * 0.6) * 100, dt); } },
        { name: 'Burnt Offering', hp: 480, fn(b, dt) { b.c1 -= dt; b.c2 -= dt; if (b.c1 <= 0) { b.c1 = 1.3; bul(b.x, b.y, aimAng(b.x, b.y) + rand(-0.3, 0.3), 95, { col: '#3b2f2f', k: 'big', r: 10, ex: { t: 1.15, n: 11, spd: 135, col: '#ff6b35' } }); } if (b.c2 <= 0) { b.c2 = 0.55; bul(b.x, b.y, aimAng(b.x, b.y), 200, { col: '#ffe066', k: 'rice' }); } move(b, 800, 270 + Math.sin(b.t * 0.9) * 180, dt); } },
      ],
    },
    {
      name: 'SIR FLUFFINGTON', col: '#f4a261', phases: [
        { name: 'Yarn Barrage', hp: 380, fn(b, dt) { b.c1 -= dt; if (b.c1 <= 0) { b.c1 = 0.5; bul(b.x, b.y, Math.PI + rand(-0.9, 0.9), rand(120, 160), { col: '#e63946', k: 'big', r: 9, ex: { t: 0.85, n: 7, spd: 130, col: '#ffb3c6', k: 'rice' } }); } move(b, 800, 270 + Math.sin(b.t * 0.8) * 160, dt); } },
        { name: 'Laser Pointer', hp: 440, fn(b, dt) { b.c1 -= dt; b.c2 -= dt; if (b.c1 <= 0) { b.c1 = 3.2; const ys = [rand(50, 180), rand(220, 320), rand(360, 490)]; ys.forEach((y) => beams.push({ y: y, t: 0, warn: 0.9, on: 0.55 })); audio.sfx('whoosh', 1.4); } if (b.c2 <= 0) { b.c2 = 0.32; bul(b.x, b.y, aimAng(b.x, b.y), 210, { col: '#ff4d6d', k: 'rice' }); } move(b, 810, 270 + Math.sin(b.t * 1.1) * 190, dt); } },
        { name: 'Zoomies', hp: 480, fn(b, dt) { b.c1 -= dt; b.c2 -= dt; b.zs = b.zs || 'home';
            if (b.zs === 'home') { move(b, 800, 270 + Math.sin(b.t) * 120, dt); if (b.c2 <= 0) { b.c2 = 1.1; fan(b.x, b.y, 5, 160, 1.0, { col: '#ffd166', k: 'rice' }); } if (b.c1 <= 0) { b.zs = 'warn'; b.zt = 0; b.zy = clamp(P.y, 60, H - 60); } }
            else if (b.zs === 'warn') { b.zt += dt; b.y = PG.damp(b.y, b.zy, 8, dt); b.x = PG.damp(b.x, 880, 6, dt); if (b.zt > 0.9) { b.zs = 'dash'; audio.sfx('blep', 1.4); fx.shake(4); } }
            else if (b.zs === 'dash') { b.x -= 780 * dt; b.dash = true; if (Math.random() < 0.7) bul(b.x + 30, b.y + rand(-20, 20), rand(-1, 1) > 0 ? Math.PI / 2 : -Math.PI / 2, rand(8, 30), { col: '#f4a261', r: 5, life: 3.2 }); if (b.x < 60) { b.zs = 'back'; b.dash = false; } }
            else if (b.zs === 'back') { move(b, 800, 270, dt, 380); if (Math.abs(b.x - 800) < 12) { b.zs = 'home'; b.c1 = 4.5; b.c2 = 0.8; } } } },
        { name: 'Nine Lives', hp: 560, fn(b, dt) { b.c1 -= dt; b.c2 -= dt; if (b.c1 <= 0) { b.c1 = 0.075; b.o = (b.o || 0) + 0.23; for (let k = 0; k < 3; k++) bul(b.x, b.y, b.o + k * TAU / 3, 150, { col: '#ff9ff3', k: 'rice' }); } if (b.c2 <= 0) { b.c2 = 1.5; ring(b.x, b.y, 16, 118, rand(0, TAU), { col: '#ffe066', k: 'big', r: 6 }); } b.x = 800 + Math.sin(b.t * 7) * 3; move(b, 800, 270 + Math.sin(b.t * 0.7) * 150, dt); } },
      ],
    },
  ];
  function move(b, tx, ty, dt, sp) { const k = sp ? 1 : 1; b.x += clamp(tx - b.x, -(sp || 160) * dt, (sp || 160) * dt); b.y += clamp(ty - b.y, -(sp || 160) * dt, (sp || 160) * dt); }
  function startBoss(n) {
    const def = BOSS[n];
    S.boss = { n: n, def: def, x: W + 80, y: 270, ph: -1, hp: 1, maxhp: 1, t: 0, c1: 1, c2: 1, inv: 2, intro: 2.2, r: 34, hurt: 0, total: def.phases.length };
    audio.music.start(SONG_BOSS);
    S.banner = { text: 'WARNING', sub: def.name + ' approaches!', t: 2.4 };
    audio.sfx('blep', 0.8); fx.flash('#ff4d6d', 0.3);
    nextPhase();
  }
  function nextPhase() {
    const b = S.boss; b.ph++;
    if (b.ph >= b.def.phases.length) { bossDown(); return; }
    const p = b.def.phases[b.ph];
    clearBullets(true);
    b.hp = b.maxhp = p.hp * (1 + 0.1 * (0)); b.t = 0; b.c1 = 1; b.c2 = 1; b.o = 0; b.zs = 'home'; b.dash = false; b.inv = 1.4; b.limit = 55;
    S.spell = { name: p.name, t: 2.2 };
    if (b.ph > 0) { audio.sfx('powerup'); fx.flash('#ffffff', 0.4); items.push({ k: 'P', x: b.x, y: b.y, vx: -60, vy: -50, big: 1 }, { k: 's', x: b.x, y: b.y + 20, vx: -80, vy: 40 }); }
  }
  function bossDown() {
    const b = S.boss;
    S.boss = null; clearBullets(true);
    audio.music.stop(); audio.sfx('explode'); fx.shake(16); fx.flash('#fff3a8', 0.7); game.hitstop(0.2);
    fx.burst(b.x, b.y, { count: 70, color: ['#ffd166', '#ff9f1c', '#fff', '#ef476f'], speed: 380, life: 1.0, size: 8, gravity: 0 });
    addScore(20000 + S.stage * 10000);
    for (let i = 0; i < 12; i++) items.push({ k: 's', x: b.x + rand(-30, 30), y: b.y + rand(-30, 30), vx: rand(-100, 100), vy: rand(-100, 100) });
    items.push({ k: 'L', x: b.x, y: b.y, vx: -40, vy: 0 });
    S.mode = 'clear'; S.clear = 0;
    S.bonus = (S.noMiss ? 30000 : 0) + S.lives * 5000 + S.bombs * 2000;
    addScore(S.bonus);
  }
  function updateBoss(dt) {
    const b = S.boss; if (!b) return;
    b.t += dt; if (b.hurt > 0) b.hurt -= dt;
    if (b.intro > 0) { b.intro -= dt; b.x = PG.damp(b.x, 800, 3, dt); b.y = PG.damp(b.y, 270, 3, dt); b.dash = false; return; }
    if (b.inv > 0) b.inv -= dt;
    const ph = b.def.phases[b.ph];
    b.dash = false;
    if (b.inv <= 0 || true) ph.fn(b, dt);
    if (b.t > b.limit) { nextPhase(); return; }
    if (b.hp <= 0) { fx.shake(8); game.hitstop(0.08); audio.sfx('explode', 1.2); fx.burst(b.x, b.y, { count: 30, color: ['#ffd166', '#fff'], speed: 300, life: 0.5, size: 5, gravity: 0 }); addScore(5000); nextPhase(); }
  }

  /* ---------------------------------------------------------------- */
  /* Player                                                            */
  /* ---------------------------------------------------------------- */
  function shoot() {
    const lv = powerLevel(), x = P.x + 18, y = P.y;
    const mk = (dy, vy, hom) => shots.push({ x: x, y: y + dy, vx: 900, vy: vy, hom: hom, dmg: 1 });
    audio.sfx('tick', 2.4);
    if (lv === 0) mk(0, 0);
    else if (lv === 1) { mk(-7, 0); mk(7, 0); }
    else if (lv === 2) { mk(0, 0); mk(-9, -60); mk(9, 60); }
    else if (lv === 3) { mk(-6, 0); mk(6, 0); mk(-10, -150); mk(10, 150); }
    else { mk(-6, 0); mk(6, 0); mk(-10, -170); mk(10, 170); mk(0, 0, true); }
  }
  const powerLevel = () => { let l = 0; for (let i = 0; i < POWER_AT.length; i++) if (S.power >= POWER_AT[i]) l = i; return l; };

  function bomb() {
    if (S.bombs <= 0 || S.bombT > 0) return false;
    S.bombs--; S.bombT = 2.0; S.bombsUsed++; P.inv = Math.max(P.inv, 2.4); P.dying = 0; S.noMiss = S.noMiss;
    audio.sfx('explode', 0.9); audio.sfx('whoosh', 0.7); fx.flash('#ffe066', 0.5); fx.shake(8);
    S.banner = null; S.spell2 = { t: 1.2 };
    clearBullets(true);
    return true;
  }
  function hitPlayer() {
    if (P.inv > 0 || P.dying > 0 || S.mode !== 'play') return;
    P.dying = 0.14;
  }
  function die() {
    S.lives--; S.noMiss = false; S.hits++;
    fx.burst(P.x, P.y, { count: 30, color: ['#ffd9b3', '#fff', '#ff9f1c'], speed: 300, life: 0.7, size: 5, gravity: 0 });
    audio.sfx('hurt'); fx.shake(12); fx.flash('#ff4d6d', 0.5); game.hitstop(0.12);
    clearBullets(false);
    const lost = Math.min(S.power, 80);
    S.power = Math.max(0, S.power - 120);
    for (let i = 0; i < 3; i++) items.push({ k: 'P', x: P.x + 40, y: P.y + rand(-50, 50), vx: rand(20, 100), vy: rand(-80, 80), big: 0 });
    S.bombs = Math.max(S.bombs, 2);
    if (S.lives <= 0) { S.mode = 'dying'; S.endT = 0; audio.music.stop(); audio.sfx('lose'); return; }
    P.x = 90; P.y = H / 2; P.inv = 3; P.dying = 0;
  }

  /* ---------------------------------------------------------------- */
  /* Update                                                            */
  /* ---------------------------------------------------------------- */
  function controls() {
    const ptr = input.pointer;
    let dx = input.axisX(), dy = input.axisY();
    const focus = input.down('ShiftLeft', 'ShiftRight');
    const spd = focus ? 135 : 300;
    P.focus = focus;
    if (dx || dy) { const l = Math.hypot(dx, dy); P.x += dx / l * spd * game.dt; P.y += dy / l * spd * game.dt; P.mouse = false; }
    else if ((ptr.down || ptr.moved) && !(ptr.touch && PG.ui.hit(ptr.x, ptr.y, BOMB_BTN))) {
      if (ptr.down || (!ptr.touch && P.mouse)) { P.mouse = true; const tx = ptr.x, ty = ptr.y - (ptr.touch ? 56 : 0); const ddx = tx - P.x, ddy = ty - P.y, d = Math.hypot(ddx, ddy), mx = 430 * game.dt; if (d > 1) { P.x += ddx / d * Math.min(d, mx); P.y += ddy / d * Math.min(d, mx); } }
    }
    P.x = clamp(P.x, 16, W - 16); P.y = clamp(P.y, 16, H - 16);
    if (input.pressed('KeyX', 'KeyB') || (ptr.pressed && ptr.touch && PG.ui.hit(ptr.x, ptr.y, BOMB_BTN))) { if (bomb()) {} }
  }
  const BOMB_BTN = { x: W - 120, y: H - 76, w: 100, h: 56 };

  function botControls() {
    // sample candidate moves and pick the safest, biased toward enemies
    const spd = 300 * game.dt, cands = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    let bestC = [0, 0], bestS = -1e9;
    let tgy = H / 2;
    const tgt = S.boss ? S.boss : enemies.filter((e) => e.x > P.x).sort((a, b) => Math.abs(a.y - P.y) - Math.abs(b.y - P.y))[0];
    if (tgt) tgy = tgt.y;
    for (const c of cands) {
      const l = Math.hypot(c[0], c[1]) || 1;
      let x = P.x, y = P.y, score = 0;
      for (let step = 1; step <= 14; step++) {
        x = clamp(P.x + c[0] / l * spd * step * 1.0, 16, W - 16); y = clamp(P.y + c[1] / l * spd * step, 16, H - 16);
        const t = step * 0.0167 * 1;
        for (const b of bullets) {
          const bx = b.x + b.vx * t * 1, by = b.y + b.vy * t * 1;
          const d = Math.hypot(bx - x, by - y), lim = b.r + 14;
          if (d < lim) score -= (lim - d) * 40 / step;
        }
        for (const e of enemies) if (Math.hypot(e.x - x, e.y - y) < e.r + 16) score -= 300;
        for (const bm of beams) if (bm.t > bm.warn - 0.2 && Math.abs(bm.y - y) < 40) score -= 200;
      }
      score -= Math.abs(y - tgy) * 0.05 + Math.abs(x - 140) * 0.02;
      if (x < 40 && c[0] < 0) score -= 5;
      if (score > bestS) { bestS = score; bestC = c; }
    }
    const l = Math.hypot(bestC[0], bestC[1]) || 1;
    P.x = clamp(P.x + bestC[0] / l * spd, 16, W - 16); P.y = clamp(P.y + bestC[1] / l * spd, 16, H - 16);
    if (bestS < -400 && S.bombs > 0 && P.dying > 0) bomb();
    let near = 0; for (const b of bullets) if (Math.hypot(b.x - P.x, b.y - P.y) < 22) near++;
    if (near >= 3 && S.bombs > 0 && Math.random() < 0.3) bomb();
    P.focus = false;
  }

  function updatePlay(dt) {
    game.dt = dt;
    S.st += dt; S.t += dt; S.bg += dt * 60;
    P.anim += dt;
    if (P.inv > 0) P.inv -= dt;
    if (S.bombT > 0) S.bombT -= dt;
    if (S.spell && (S.spell.t -= dt) <= 0) S.spell = null;
    if (S.spell2 && (S.spell2.t -= dt) <= 0) S.spell2 = null;
    if (S.banner && (S.banner.t -= dt) <= 0) S.banner = null;
    if (P.dying > 0) { if (input.pressed('KeyX', 'KeyB')) { if (bomb()) {} } P.dying -= dt; if (P.dying <= 0 && S.mode === 'play') die(); }
    if (bot) botControls(); else controls();
    // fire
    P.fire -= dt;
    if (P.fire <= 0 && P.dying <= 0) { P.fire = 0.075; shoot(); }
    // bomb effect
    if (S.bombT > 0) {
      for (const e of enemies) { e.hp -= 40 * dt; e.hurt = 0.1; if (e.hp <= 0 && !e.dead) killEnemy(e); }
      if (S.boss && S.boss.intro <= 0) { S.boss.hp -= 55 * dt; S.boss.hurt = 0.1; }
      bullets = bullets.filter((b) => { return false; });
      beams = [];
    }
    // script
    while (script.length && script[0].t <= S.st) script.shift().f();
    // enemies
    for (const e of enemies) { updateEnemy(e, dt); }
    updateBoss(dt);
    // shots
    for (const s of shots) {
      if (s.hom) { let tg = null, bd = 1e9; for (const e of enemies) { const d = Math.hypot(e.x - s.x, e.y - s.y); if (d < bd) { bd = d; tg = e; } } if (S.boss && S.boss.intro <= 0) tg = S.boss; if (tg) { const a = Math.atan2(tg.y - s.y, tg.x - s.x), cur = Math.atan2(s.vy, s.vx), diff = ((a - cur + Math.PI * 3) % TAU) - Math.PI; const na = cur + clamp(diff, -6 * dt, 6 * dt); s.vx = Math.cos(na) * 800; s.vy = Math.sin(na) * 800; } }
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.x > W + 20 || s.y < -20 || s.y > H + 20) { s.dead = true; continue; }
      for (const e of enemies) {
        if (e.dead) continue;
        if (Math.abs(e.x - s.x) < e.r + 5 && Math.abs(e.y - s.y) < e.r + 5) { e.hp -= s.dmg; e.hurt = 0.06; s.dead = true; addScore(10); if (e.hp <= 0) killEnemy(e); else fx.burst(s.x, s.y, { count: 1, color: '#fff3a8', speed: 80, life: 0.2, size: 3, gravity: 0 }); break; }
      }
      const b = S.boss;
      if (!s.dead && b && b.intro <= 0 && Math.hypot(b.x - s.x, b.y - s.y) < b.r + 8) { s.dead = true; if (b.inv <= 0) { b.hp -= s.dmg; b.hurt = 0.06; addScore(5); } fx.burst(s.x, s.y, { count: 1, color: '#fff', speed: 80, life: 0.2, size: 3, gravity: 0 }); }
    }
    shots = shots.filter((s) => !s.dead);
    enemies = enemies.filter((e) => !e.dead);
    // bullets
    const px = P.x, py = P.y, hr = 3.2;
    for (const b of bullets) {
      b.age += dt; b.vx += b.ax * dt; b.vy += b.ay * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.turn && b.age >= b.turn.t) { const a = aimAng(b.x, b.y); b.vx = Math.cos(a) * b.turn.spd; b.vy = Math.sin(a) * b.turn.spd; b.turn = null; }
      if (b.ex && b.age >= b.ex.t) { ring(b.x, b.y, b.ex.n, b.ex.spd, rand(0, TAU), { col: b.ex.col, k: b.ex.k || 'orb', r: 4.5 }); b.dead = true; continue; }
      if (b.age > b.life || b.x < -30 || b.x > W + 30 || b.y < -30 || b.y > H + 30) { b.dead = true; continue; }
      if (P.dying > 0 || S.mode !== 'play') continue;
      const dx = b.x - px, dy = b.y - py, d2 = dx * dx + dy * dy, rr = b.r * 0.85 + hr;
      if (d2 < rr * rr) { hitPlayer(); b.dead = true; }
      else if (!b.grazed && d2 < (rr + 11) * (rr + 11)) { b.grazed = true; S.graze++; addScore(15); audio.sfx('tick', 1.8 + Math.min(S.graze % 20, 10) * 0.05); fx.burst(px, py, { count: 1, color: '#fff', speed: 60, life: 0.2, size: 2, gravity: 0 }); if (S.graze % 100 === 0) { S.bombs = Math.min(5, S.bombs + 1); fx.text(P.x, P.y - 30, '+1 BOMB (graze!)', { size: 18, color: '#9bf6a0' }); audio.sfx('powerup'); } }
    }
    bullets = bullets.filter((b) => !b.dead);
    // beams
    for (const bm of beams) { bm.t += dt; if (bm.t > bm.warn + bm.on) bm.dead = true; else if (bm.t > bm.warn && P.dying <= 0 && Math.abs(P.y - bm.y) < 14 && S.mode === 'play') hitPlayer(); }
    beams = beams.filter((b) => !b.dead);
    // body contact
    if (P.dying <= 0 && P.inv <= 0 && S.mode === 'play') {
      for (const e of enemies) if (!e.warn && Math.hypot(e.x - px, e.y - py) < e.r + 3) hitPlayer();
      const b = S.boss; if (b && b.dash && Math.hypot(b.x - px, b.y - py) < b.r + 3) hitPlayer();
    }
    // items
    for (const it of items) {
      const d = Math.hypot(it.x - px, it.y - py);
      if (d < 70 || S.mode === 'clear' || (P.x > W * 0.78 && false)) { const a = Math.atan2(py - it.y, px - it.x); it.vx = Math.cos(a) * 420; it.vy = Math.sin(a) * 420; it.mag = true; }
      else if (!it.mag) { it.vx = PG.damp(it.vx, -30, 1.5, dt); it.vy += 110 * dt * 0.3; it.vy = clamp(it.vy, -90, 90); }
      it.x += it.vx * dt; it.y += it.vy * dt;
      if (d < 18) {
        it.dead = true;
        if (it.k === 'P') { S.power = Math.min(POWER_MAX, S.power + (it.big ? 60 : 14)); const lv = powerLevel(); if (it.big || S.power === POWER_MAX) fx.text(it.x, it.y - 16, S.power >= POWER_MAX ? 'MAX POWER!' : 'POWER UP', { size: 18, color: '#ffb3c6' }); audio.sfx('coin', 1.3); addScore(20); }
        else if (it.k === 's') { addScore(300); audio.sfx('tick', 2.6); }
        else if (it.k === 'B') { S.bombs = Math.min(5, S.bombs + 1); fx.text(it.x, it.y - 16, '+BOMB', { size: 18, color: '#9bf6a0' }); audio.sfx('powerup'); }
        else if (it.k === 'L') { S.lives = Math.min(6, S.lives + 1); fx.text(it.x, it.y - 16, '+1 HAMSTER!', { size: 22, color: '#ffe066' }); audio.sfx('powerup'); }
      }
      if (it.x < -30 || it.y < -30 || it.y > H + 30) it.dead = true;
    }
    items = items.filter((i) => !i.dead);
  }

  /* ---------------------------------------------------------------- */
  /* Drawing                                                           */
  /* ---------------------------------------------------------------- */
  function drawBG(c) {
    const st = STAGES[S.stage] || STAGES[0], sc = S.bg;
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, st.top); g.addColorStop(1, st.bot); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const r = PG.seeded(S.stage * 5 + 1);
    // far layer
    c.save();
    for (let k = 0; k < 14; k++) {
      const w = 90 + r() * 110, h = 60 + r() * 160, x0 = r() * 1400, x = ((x0 - sc * 0.25) % 1400 + 1400) % 1400 - 200, y = H - 60 - h;
      c.fillStyle = PG.rgba(st.wall, 0.55); c.fillRect(x, y, w, h);
      c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(x, y, w, 6);
      if (S.stage === 0) { c.fillStyle = 'rgba(255,240,180,0.25)'; c.fillRect(x + 10, y + 14, w - 20, 26); }
      if (S.stage === 1) { c.fillStyle = 'rgba(255,200,120,0.18)'; c.beginPath(); c.arc(x + w / 2, y + 30, 18, 0, TAU); c.fill(); }
      if (S.stage === 2) { c.fillStyle = 'rgba(255,214,90,0.5)'; c.fillRect(x + w * 0.3, y + 20, 5, 5); c.fillRect(x + w * 0.6, y + 20, 5, 5); }
    }
    c.restore();
    c.fillStyle = 'rgba(12,6,28,0.42)'; c.fillRect(0, 0, W, H);
    // floor & ceiling
    const fy = H - 46;
    c.fillStyle = st.floor; c.fillRect(0, fy, W, 46);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(0, fy, W, 5);
    for (let x = -((sc * 1.0) % 80); x < W; x += 80) { c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(x, fy + 8, 38, 30); c.fillStyle = 'rgba(255,255,255,0.07)'; c.fillRect(x + 40, fy + 8, 38, 30); }
    c.fillStyle = PG.shade(st.wall, -0.2); c.fillRect(0, 0, W, 26);
    for (let x = -((sc * 0.9) % 120); x < W; x += 120) { c.fillStyle = 'rgba(255,255,255,0.06)'; c.fillRect(x + 10, 4, 80, 16); }
    // speed streaks
    c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = 2;
    for (let k = 0; k < 18; k++) { const y = (k * 61 + 17) % H, x = (((k * 197 - sc * (3 + (k % 4))) % (W + 200)) + W + 200) % (W + 200) - 100; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 60 + (k % 3) * 20, y); c.stroke(); }
  }

  function drawHamster(c, x, y, t, inv, focus) {
    c.save(); c.translate(x, y);
    const bob = Math.sin(t * 10) * 1.2;
    // flame
    const f = 10 + Math.sin(t * 40) * 3;
    c.fillStyle = '#ff9f1c'; c.beginPath(); c.moveTo(-20, -4); c.lineTo(-20 - f - 6, 0); c.lineTo(-20, 4); c.fill();
    c.fillStyle = '#fff3a8'; c.beginPath(); c.moveTo(-20, -2); c.lineTo(-20 - f, 0); c.lineTo(-20, 2); c.fill();
    if (inv > 0 && Math.floor(t * 18) % 2) c.globalAlpha = 0.45;
    // ball
    c.fillStyle = 'rgba(190,235,255,0.22)'; c.beginPath(); c.arc(0, 0, 21, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(220,245,255,0.8)'; c.lineWidth = 2; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 16, 3.6, 4.6); c.stroke();
    // hamster
    c.translate(0, bob);
    c.fillStyle = '#f4a460'; c.beginPath(); c.ellipse(-2, 4, 12, 10, 0, 0, TAU); c.fill();
    c.fillStyle = '#fff5e6'; c.beginPath(); c.ellipse(1, 7, 8, 6, 0, 0, TAU); c.fill();
    c.fillStyle = '#f4a460'; c.beginPath(); c.arc(4, -4, 10, 0, TAU); c.fill();
    c.beginPath(); c.arc(-2, -12, 4, 0, TAU); c.arc(9, -11, 4, 0, TAU); c.fill();
    c.fillStyle = '#ffb3c1'; c.beginPath(); c.arc(-2, -12, 2, 0, TAU); c.arc(9, -11, 2, 0, TAU); c.fill();
    c.fillStyle = '#fff5e6'; c.beginPath(); c.ellipse(8, -1, 6, 5, 0, 0, TAU); c.fill();
    c.fillStyle = '#111'; c.beginPath(); c.arc(8, -6, 2, 0, TAU); c.arc(1, -6, 2, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.fillRect(8, -7, 1, 1); c.fillRect(1, -7, 1, 1);
    c.fillStyle = '#ff7b9c'; c.beginPath(); c.arc(12, -2, 1.6, 0, TAU); c.fill();
    // tiny helmet visor
    c.strokeStyle = '#4cc9f0'; c.lineWidth = 2; c.beginPath(); c.arc(4, -4, 11, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    c.restore();
    c.globalAlpha = 1;
    if (focus) { c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(x, y, 6, 0, TAU); c.fill(); c.fillStyle = '#ff2d55'; c.beginPath(); c.arc(x, y, 3.2, 0, TAU); c.fill(); }
  }

  function drawEnemy(c, e) {
    c.save(); c.translate(e.x, e.y);
    const hurt = e.hurt > 0;
    if (e.kind === 'fly') {
      const w = Math.sin(e.t * 40) * 6;
      c.fillStyle = 'rgba(220,240,255,0.7)'; c.beginPath(); c.ellipse(-2, -9, 6, 10 + w * 0.3, 0.5, 0, TAU); c.ellipse(-2, 9, 6, 10 - w * 0.3, -0.5, 0, TAU); c.fill();
      c.fillStyle = hurt ? '#fff' : '#4caf50'; c.beginPath(); c.ellipse(0, 0, 11, 8, 0, 0, TAU); c.fill();
      c.fillStyle = hurt ? '#fff' : '#2e7d32'; c.beginPath(); c.arc(-9, 0, 5, 0, TAU); c.fill();
      c.fillStyle = '#ff5252'; c.beginPath(); c.arc(-4, -3, 3, 0, TAU); c.arc(-4, 3, 3, 0, TAU); c.fill();
    } else if (e.kind === 'drone') {
      c.fillStyle = hurt ? '#fff' : '#6c8ead'; c.beginPath(); c.arc(0, 0, 11, 0, TAU); c.fill();
      c.fillStyle = '#2b3a4a'; c.fillRect(-12, -2, 24, 4); c.fillStyle = '#ff6b6b'; c.beginPath(); c.arc(-4, 0, 3, 0, TAU); c.fill();
      c.strokeStyle = '#9fb3c8'; c.lineWidth = 2; c.beginPath(); c.moveTo(-8, -11); c.lineTo(8, -11); c.moveTo(-8, 11); c.lineTo(8, 11); c.stroke();
    } else if (e.kind === 'mouse') {
      if (e.warn) { c.restore(); c.save(); c.strokeStyle = 'rgba(255,80,80,' + (0.3 + Math.sin(e.t * 30) * 0.2) + ')'; c.lineWidth = 4; c.setLineDash([14, 10]); c.beginPath(); c.moveTo(e.x, e.y); c.lineTo(0, e.y); c.stroke(); c.setLineDash([]); c.translate(e.x, e.y); }
      c.fillStyle = hurt ? '#fff' : '#a0a4b0'; c.beginPath(); c.ellipse(0, 0, 14, 9, 0, 0, TAU); c.fill();
      c.beginPath(); c.arc(-11, 0, 7, 0, TAU); c.fill(); c.fillStyle = '#ffb3c1'; c.beginPath(); c.arc(-9, -6, 4, 0, TAU); c.arc(-9, 6, 4, 0, TAU); c.fill();
      c.fillStyle = '#111'; c.beginPath(); c.arc(-14, -2, 1.6, 0, TAU); c.arc(-14, 2, 1.6, 0, TAU); c.fill(); c.fillStyle = '#ff5c8a'; c.beginPath(); c.arc(-18, 0, 2.2, 0, TAU); c.fill();
      c.strokeStyle = '#ffb3c1'; c.lineWidth = 2; c.beginPath(); c.moveTo(13, 0); c.quadraticCurveTo(24, -6 + Math.sin(e.t * 20) * 4, 28, 3); c.stroke();
    } else if (e.kind === 'toast') {
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(-18, 14, 38, 6);
      c.fillStyle = hurt ? '#fff' : '#c9d1dc'; PG.ui.roundRect(c, -20, -15, 40, 30, 7); c.fill(); c.fillStyle = hurt ? '#fff' : '#a7b1c0'; c.fillRect(-20, 6, 40, 9);
      c.fillStyle = '#3a3f4b'; c.fillRect(-14, -17, 12, 5); c.fillRect(2, -17, 12, 5);
      c.fillStyle = '#ffd08a'; c.fillRect(-12, -22, 8, 7); c.fillRect(4, -22, 8, 7);
      c.fillStyle = '#fff'; c.beginPath(); c.arc(-8, -2, 4, 0, TAU); c.arc(8, -2, 4, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(-9, -2, 2, 0, TAU); c.arc(7, -2, 2, 0, TAU); c.fill();
      c.strokeStyle = '#111'; c.lineWidth = 2; c.beginPath(); c.moveTo(-13, -8); c.lineTo(-4, -5); c.moveTo(13, -8); c.lineTo(4, -5); c.stroke();
    } else if (e.kind === 'vac') {
      c.fillStyle = hurt ? '#fff' : '#e07a5f'; c.beginPath(); c.arc(0, 0, 22, 0, TAU); c.fill();
      c.fillStyle = hurt ? '#fff' : '#f2cc8f'; c.beginPath(); c.arc(0, 0, 15, 0, TAU); c.fill();
      c.fillStyle = '#3d405b'; c.beginPath(); c.arc(-4, 0, 7, 0, TAU); c.fill(); c.fillStyle = '#ff4d6d'; c.beginPath(); c.arc(-4, 0, 3.2, 0, TAU); c.fill();
      c.strokeStyle = '#3d405b'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(-20, 0); c.quadraticCurveTo(-32, 12 + Math.sin(e.t * 3) * 4, -40, 2); c.stroke();
    }
    c.restore();
    if (e.hp < e.maxhp && e.maxhp > 8) { c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(e.x - 18, e.y - e.r - 10, 36, 4); c.fillStyle = '#9bf6a0'; c.fillRect(e.x - 17, e.y - e.r - 9, 34 * clamp(e.hp / e.maxhp, 0, 1), 2); }
  }

  function drawBoss(c, b) {
    c.save(); c.translate(b.x, b.y);
    const hurt = b.hurt > 0, t = S.t;
    if (b.n === 0) {
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(4, 8, 40, 34, 0, 0, TAU); c.fill();
      c.fillStyle = hurt ? '#fff' : '#3f4254'; c.beginPath(); c.arc(0, 0, 38, 0, TAU); c.fill();
      c.fillStyle = hurt ? '#fff' : '#5a5e75'; c.beginPath(); c.arc(0, 0, 31, 0, TAU); c.fill();
      c.strokeStyle = '#2a2c3a'; c.lineWidth = 4; c.beginPath(); c.arc(0, 0, 38, Math.PI * 0.7, Math.PI * 1.3); c.stroke();
      c.fillStyle = '#1a1b25'; c.beginPath(); c.arc(-12, 0, 13, 0, TAU); c.fill();
      const lx = Math.sin(t * 4) * 2; c.fillStyle = '#ff2d55'; c.beginPath(); c.arc(-12 + lx, -4, 4, 0, TAU); c.arc(-12 + lx, 4, 4, 0, TAU); c.fill();
      c.strokeStyle = '#ff2d55'; c.lineWidth = 3; c.beginPath(); c.moveTo(-20, -11); c.lineTo(-6, -7); c.stroke();
      c.fillStyle = '#9bf6a0'; c.beginPath(); c.arc(16, 0, 4, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(200,200,220,0.6)'; c.lineWidth = 3; for (let k = 0; k < 4; k++) { const a = t * 6 + k * 1.57; c.beginPath(); c.moveTo(Math.cos(a) * 34, Math.sin(a) * 34); c.lineTo(Math.cos(a) * 46, Math.sin(a) * 46); c.stroke(); }
    } else if (b.n === 1) {
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(-42, 26, 90, 10);
      c.fillStyle = hurt ? '#fff' : '#d6dbe4'; PG.ui.roundRect(c, -46, -36, 92, 70, 14); c.fill();
      c.fillStyle = hurt ? '#fff' : '#aab3c2'; c.fillRect(-46, 14, 92, 20);
      c.fillStyle = '#2a2d36'; c.fillRect(-32, -42, 26, 10); c.fillRect(6, -42, 26, 10);
      const pop = Math.max(0, Math.sin(t * 4)) * 8; c.fillStyle = '#ffc980'; c.fillRect(-29, -48 - pop, 20, 12); c.fillRect(9, -48 - pop * 0.7, 20, 12);
      c.fillStyle = '#fff'; c.beginPath(); c.arc(-18, -8, 9, 0, TAU); c.arc(18, -8, 9, 0, TAU); c.fill();
      const lx = clamp((P.x - b.x) * 0.02, -3, 0); c.fillStyle = '#111'; c.beginPath(); c.arc(-19 + lx, -8, 4.2, 0, TAU); c.arc(17 + lx, -8, 4.2, 0, TAU); c.fill();
      c.strokeStyle = '#111'; c.lineWidth = 4; c.beginPath(); c.moveTo(-30, -22); c.lineTo(-8, -14); c.moveTo(30, -22); c.lineTo(8, -14); c.stroke();
      c.fillStyle = '#e63946'; c.beginPath(); c.arc(0, 12, 8, 0.1, Math.PI - 0.1, true); c.fill();
      c.fillStyle = '#ffd23f'; c.fillRect(34, 12, 8, 5); c.fillStyle = '#e63946'; c.fillRect(-42, 12, 6, 5);
    } else {
      c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.ellipse(4, 12, 50, 36, 0, 0, TAU); c.fill();
      c.fillStyle = hurt ? '#fff' : '#f4a261'; c.beginPath(); c.ellipse(0, 0, 48, 40, 0, 0, TAU); c.fill();
      c.beginPath(); c.moveTo(-34, -26); c.lineTo(-30, -56); c.lineTo(-10, -34); c.moveTo(34, -26); c.lineTo(30, -56); c.lineTo(10, -34); c.fill();
      c.fillStyle = '#ffb3c1'; c.beginPath(); c.moveTo(-30, -34); c.lineTo(-29, -48); c.lineTo(-18, -37); c.moveTo(30, -34); c.lineTo(29, -48); c.lineTo(18, -37); c.fill();
      c.fillStyle = hurt ? '#fff' : '#e08b4a'; c.fillRect(-4, -38, 3, 14); c.fillRect(-14, -36, 3, 10); c.fillRect(6, -36, 3, 10);
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-18, -4, 11, 12, 0, 0, TAU); c.ellipse(18, -4, 11, 12, 0, 0, TAU); c.fill();
      c.fillStyle = '#7bd389'; c.beginPath(); c.ellipse(-18, -4, 6, 11, 0, 0, TAU); c.ellipse(18, -4, 6, 11, 0, 0, TAU); c.fill();
      c.fillStyle = '#111'; c.fillRect(-19, -13, 3, 18); c.fillRect(17, -13, 3, 18);
      c.fillStyle = '#ff7b9c'; c.beginPath(); c.moveTo(-5, 8); c.lineTo(5, 8); c.lineTo(0, 14); c.fill();
      c.strokeStyle = '#111'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 14); c.lineTo(0, 18); c.moveTo(0, 18); c.quadraticCurveTo(-8, 26, -16, 20); c.moveTo(0, 18); c.quadraticCurveTo(8, 26, 16, 20); c.stroke();
      c.strokeStyle = '#fff'; c.lineWidth = 1.4; for (const sd of [-1, 1]) for (let k = -1; k <= 1; k++) { c.beginPath(); c.moveTo(sd * 8, 12 + k * 3); c.lineTo(sd * 36, 8 + k * 9); c.stroke(); }
      if (b.dash) { c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 3; for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(40, -30 + k * 20); c.lineTo(110, -30 + k * 20); c.stroke(); } }
    }
    if (b.inv > 0 && b.intro <= 0) { c.strokeStyle = 'rgba(160,220,255,' + (0.5 + Math.sin(t * 20) * 0.3) + ')'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, b.r + 24, 0, TAU); c.stroke(); }
    c.restore();
  }

  function drawBullet(c, b) {
    const r = b.r;
    if (b.k === 'rice') {
      c.save(); c.translate(b.x, b.y); c.rotate(Math.atan2(b.vy, b.vx));
      c.fillStyle = 'rgba(20,8,34,0.7)'; c.beginPath(); c.ellipse(0, 0, r * 1.6 + 2, r * 0.8 + 2, 0, 0, TAU); c.fill();
      c.fillStyle = b.col; c.beginPath(); c.ellipse(0, 0, r * 1.6, r * 0.8, 0, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, 0, r * 1.0, r * 0.4, 0, 0, TAU); c.fill(); c.restore();
    } else if (b.k === 'toast') {
      c.save(); c.translate(b.x, b.y); c.rotate(b.rot + b.age * 4);
      c.fillStyle = '#7a4a1e'; c.fillRect(-r, -r, r * 2, r * 2); c.fillStyle = b.col; c.fillRect(-r + 1.5, -r + 1.5, r * 2 - 3, r * 2 - 3); c.fillStyle = '#fff'; c.fillRect(-2, -2, 4, 4); c.restore();
    } else if (b.k === 'big') {
      c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.arc(b.x, b.y, r + 3, 0, TAU); c.fill();
      c.fillStyle = b.col; c.beginPath(); c.arc(b.x, b.y, r, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(b.x, b.y, r * 0.45, 0, TAU); c.fill();
    } else {
      c.fillStyle = 'rgba(20,8,34,0.7)'; c.beginPath(); c.arc(b.x, b.y, r + 2, 0, TAU); c.fill();
      c.fillStyle = b.col; c.beginPath(); c.arc(b.x, b.y, r + 0.6, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(b.x, b.y, r * 0.5, 0, TAU); c.fill();
    }
  }

  function drawItem(c, it) {
    c.save(); c.translate(it.x, it.y);
    const col = it.k === 'P' ? '#ff6b9d' : it.k === 's' ? '#ffe066' : it.k === 'B' ? '#9bf6a0' : '#ff4d6d';
    c.fillStyle = PG.rgba(col, 0.25); c.beginPath(); c.arc(0, 0, it.big ? 16 : 12, 0, TAU); c.fill();
    if (it.k === 'P') { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, 0, it.big ? 9 : 6, it.big ? 6 : 4, 0.6, 0, TAU); c.fill(); c.strokeStyle = '#222'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-3, -2); c.lineTo(3, 2); c.stroke(); c.fillStyle = col; c.beginPath(); c.arc(0, 0, 2, 0, TAU); c.fill(); }
    else if (it.k === 's') PG.ui.star(c, 0, 0, 6, col);
    else if (it.k === 'B') { c.fillStyle = col; c.beginPath(); c.arc(0, 0, 8, 0, TAU); c.fill(); PG.ui.text(c, 'B', 0, 1, { size: 12, color: '#134e24' }); }
    else { PG.ui.heart(c, 0, 0, 10, col, '#fff'); }
    c.restore();
  }

  function drawWorld(c) {
    drawBG(c);
    for (const it of items) drawItem(c, it);
    for (const e of enemies) drawEnemy(c, e);
    if (S.boss) drawBoss(c, S.boss);
    // player shots
    for (const s of shots) { c.fillStyle = s.hom ? '#ff9ff3' : '#ffe9a8'; c.beginPath(); c.ellipse(s.x, s.y, 8, 3, Math.atan2(s.vy, s.vx), 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(s.x + 1, s.y, 4, 1.4, 0, 0, TAU); c.fill(); }
    if (S.mode !== 'dying' || S.endT < 0.1) { if (P.dying <= 0.0 || true) drawHamster(c, P.x, P.y, P.anim, P.inv, P.focus); }
    for (const bm of beams) {
      if (bm.t < bm.warn) { c.strokeStyle = 'rgba(255,60,90,' + (0.25 + (bm.t / bm.warn) * 0.5) + ')'; c.lineWidth = 2 + (bm.t / bm.warn) * 4; c.setLineDash([16, 10]); c.beginPath(); c.moveTo(0, bm.y); c.lineTo(W, bm.y); c.stroke(); c.setLineDash([]); }
      else { c.fillStyle = 'rgba(255,40,80,0.35)'; c.fillRect(0, bm.y - 20, W, 40); c.fillStyle = '#ff2d55'; c.fillRect(0, bm.y - 12, W, 24); c.fillStyle = '#fff'; c.fillRect(0, bm.y - 5, W, 10); }
    }
    for (const b of bullets) drawBullet(c, b);
    if (S.bombT > 0) {
      const u = 1 - S.bombT / 2.0;
      c.save(); c.translate(P.x, P.y);
      c.strokeStyle = 'rgba(255,230,120,' + (1 - u) + ')'; c.lineWidth = 8 * (1 - u) + 2;
      for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(0, 0, Math.max(1, 40 + u * 700 - k * 60), 0, TAU); c.stroke(); }
      c.rotate(S.t * 14); c.fillStyle = 'rgba(255,200,80,' + (0.55 * (1 - u)) + ')';
      for (let k = 0; k < 8; k++) { c.rotate(TAU / 8); c.fillRect(30, -3, 60 + u * 500, 6); }
      c.restore();
    }
  }

  function heartIcon(c, x, y) { PG.ui.heart(c, x, y, 9, '#ff6b9d', '#4a1f3a'); }
  function drawHUD(c) {
    S.shown += (S.score - S.shown) * 0.2;
    PG.ui.text(c, String(Math.round(S.shown)).padStart(8, '0'), 16, 22, { size: 26, align: 'left', color: '#fff', stroke: '#1d1630' });
    PG.ui.text(c, 'HI ' + String(Math.max(S.hi, S.score)).padStart(8, '0') + '   GRAZE ' + S.graze, 16, 46, { size: 13, align: 'left', color: '#d9c7ff', stroke: '#1d1630' });
    for (let i = 0; i < S.lives; i++) heartIcon(c, 22 + i * 24, H - 24);
    for (let i = 0; i < S.bombs; i++) PG.ui.star(c, 22 + i * 24, H - 54, 9, '#9bf6a0');
    const lv = powerLevel();
    PG.ui.text(c, 'POWER ' + (S.power >= POWER_MAX ? 'MAX' : lv + 1), 180, H - 24, { size: 14, align: 'left', color: '#ffb3c6', stroke: '#1d1630' });
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(180, H - 16, 120, 6); c.fillStyle = '#ff6b9d'; c.fillRect(180, H - 16, 120 * S.power / POWER_MAX, 6);
    if (S.boss) {
      const b = S.boss, ph = b.ph >= 0 ? b.def.phases[b.ph] : null;
      PG.ui.text(c, b.def.name, 300, 24, { size: 16, align: 'left', color: '#fff', stroke: '#1d1630' });
      c.fillStyle = 'rgba(0,0,0,0.5)'; PG.ui.roundRect(c, 300, 36, 360, 10, 5); c.fill();
      c.fillStyle = b.inv > 0 ? '#9fd3ff' : '#ff5a7a'; PG.ui.roundRect(c, 300, 36, Math.max(6, 360 * clamp(b.hp / b.maxhp, 0, 1)), 10, 5); c.fill();
      for (let i = 0; i < b.total; i++) { c.fillStyle = i < b.total - b.ph ? '#ffd166' : 'rgba(255,255,255,0.2)'; c.beginPath(); c.arc(672 + i * 14, 41, 4.5, 0, TAU); c.fill(); }
    }
    if (S.spell) PG.ui.text(c, S.spell.name, W - 20, H - 70 + (S.spell.t > 1.8 ? (S.spell.t - 1.8) * -100 : 0), { size: 22, align: 'right', color: '#ffe066', stroke: '#3b1a4a', alpha: clamp(S.spell.t, 0, 1) });
    if (S.spell2) PG.ui.text(c, 'WHEEL SPIN!', W / 2, 160, { size: 44, color: '#fff3a8', stroke: '#7a3b00', alpha: clamp(S.spell2.t * 2, 0, 1) });
    if (S.banner) { const b = S.banner; PG.ui.text(c, b.text, W / 2, 200, { size: 58, color: '#fff', stroke: '#3b1a4a', alpha: clamp(b.t * 1.5, 0, 1), shadow: 'rgba(0,0,0,0.3)' }); PG.ui.text(c, b.sub, W / 2, 248, { size: 22, color: '#ffe5ec', stroke: '#3b1a4a', alpha: clamp(b.t * 1.5, 0, 1) }); }
    if (input.pointer.touch) { PG.ui.button(game, c, { x: BOMB_BTN.x, y: BOMB_BTN.y, w: BOMB_BTN.w, h: BOMB_BTN.h, label: 'BOMB ' + S.bombs, color: '#2a9d8f', size: 18 }); }
    if (S.t < 6 && S.mode === 'play') PG.ui.text(c, 'Arrows/WASD move (Shift = slow + hitbox)    X = bomb    shooting is automatic', W / 2, H - 20, { size: 15, color: '#fff', stroke: '#1d1630', alpha: clamp(6 - S.t, 0, 1) });
  }

  function drawTitle(c) {
    c.fillStyle = 'rgba(20,10,40,0.5)'; c.fillRect(0, 0, W, H);
    const t = S.t;
    PG.ui.text(c, 'HAMSTER', W / 2, 110, { size: 108, color: '#ffd6a5', stroke: '#6b2d00', shadow: 'rgba(0,0,0,0.3)', rotate: -0.03 + Math.sin(t * 1.3) * 0.012 });
    PG.ui.text(c, 'HELL', W / 2, 205, { size: 108, color: '#ff6b6b', stroke: '#4a0f0f', shadow: 'rgba(0,0,0,0.3)', rotate: 0.025 + Math.sin(t * 1.1) * 0.01 });
    PG.ui.text(c, 'One hamster. One space-ball. Zero chill.', W / 2, 268, { size: 22, color: '#fff', stroke: '#1d1630' });
    const b = { x: W / 2 - 130, y: 300, w: 260, h: 68, label: 'LAUNCH!', color: '#ff7aa8', size: 36 };
    S.btn = b; PG.ui.button(game, c, b);
    PG.ui.panel(c, W / 2 - 340, 400, 680, 108, { color: 'rgba(25,16,44,0.88)' });
    PG.ui.text(c, 'Move: arrows / WASD     Shift: slow focus (shows your tiny hitbox)', W / 2, 424, { size: 17, color: '#fff' });
    PG.ui.text(c, 'X: bomb (Wheel Spin).  Shooting is automatic.  Mouse / touch also works.', W / 2, 448, { size: 15, color: '#bde0fe' });
    PG.ui.text(c, 'Graze bullets for points. Every 100 grazes = free bomb. Bosses have spellcards.', W / 2, 472, { size: 15, color: '#ffd6a5' });
    PG.ui.text(c, 'HI ' + S.hi, W - 20, 24, { size: 20, align: 'right', color: '#ffe066', stroke: '#1d1630' });
  }

  function drawClear(c) {
    const u = clamp(S.clear * 1.4, 0, 1);
    c.fillStyle = 'rgba(15,8,30,' + (0.55 * u) + ')'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'STAGE CLEAR!', W / 2, 150, { size: 64, color: '#ffe066', stroke: '#4a2a00', scale: 0.7 + 0.3 * u });
    if (S.clear > 0.8) {
      PG.ui.text(c, 'Clear bonus  +' + S.bonus, W / 2, 230, { size: 24, color: '#fff' });
      PG.ui.text(c, (S.noMiss ? 'NO MISS bonus included!  ' : '') + 'Lives ' + S.lives + '  Bombs ' + S.bombs, W / 2, 262, { size: 17, color: '#9bf6a0' });
      PG.ui.text(c, S.stage >= 2 ? 'The household is defeated... for now.' : 'Next: ' + STAGES[S.stage + 1].sub, W / 2, 310, { size: 20, color: '#d9c7ff' });
      PG.ui.text(c, 'Press SPACE / click', W / 2, 360, { size: 18, color: '#fff', alpha: 0.6 + Math.sin(S.t * 5) * 0.4 });
    }
  }
  function drawOver(c) {
    c.fillStyle = 'rgba(15,8,30,' + clamp(S.endT * 1.4, 0, 0.78) + ')'; c.fillRect(0, 0, W, H);
    PG.ui.panel(c, W / 2 - 270, 50, 540, 440, { color: 'rgba(30,20,50,0.95)', stroke: '#ff9ccf', lineWidth: 4 });
    PG.ui.text(c, S.won ? 'HOUSE CONQUERED!' : 'GAME OVER', W / 2, 100, { size: 46, color: S.won ? '#ffe066' : '#ff9aa2', stroke: '#4a1f2a' });
    PG.ui.text(c, S.won ? 'The hamster rules the kitchen, the sofa and the cat.' : S.deathLine, W / 2, 140, { size: 16, color: '#d9c7ff' });
    PG.ui.text(c, String(S.score), W / 2, 200, { size: 64, color: '#ffe066', stroke: '#3b2230' });
    PG.ui.text(c, '"' + rankOf(S.score) + '"', W / 2, 250, { size: 26, color: '#b7f5c2', stroke: '#1f4d2c' });
    if (S.newHi) PG.ui.text(c, 'NEW HI-SCORE!', W / 2 + 175, 190, { size: 22, color: '#ff9ff3', stroke: '#3b1a4a', rotate: 0.2 });
    const rows = [['Reached', STAGES[S.bestStage].name], ['Pests squished', S.kills], ['Grazes', S.graze], ['Bombs used', S.bombsUsed]];
    rows.forEach((r, i) => { const x = W / 2 + (i % 2 ? 14 : -230), y = 306 + Math.floor(i / 2) * 32; PG.ui.text(c, r[0], x, y, { size: 16, align: 'left', color: '#bfb3dd' }); PG.ui.text(c, String(r[1]), x + 214, y, { size: 18, align: 'right', color: '#fff' }); });
    PG.ui.text(c, 'HI-SCORE ' + S.hi, W / 2, 388, { size: 18, color: '#ffe066' });
    const b = { x: W / 2 - 120, y: 410, w: 240, h: 54, label: 'AGAIN!', color: '#ff7aa8', size: 28 };
    S.btn = b; PG.ui.button(game, c, b);
  }

  /* ---------------------------------------------------------------- */
  /* Scene                                                             */
  /* ---------------------------------------------------------------- */
  function finishGame(won) {
    S.mode = 'over'; S.endT = 0; S.won = !!won; S.deathLine = pick(DEATH_LINES);
    S.newHi = S.score > S.hi; if (S.newHi) { S.hi = S.score; PG.save.set('hamster-hi', S.hi); }
    game.report('gameover', { score: S.score, best: S.hi, stage: S.bestStage + 1, won: !!won });
  }
  const scene = {
    enter() { S.mode = 'title'; reset(); S.stage = 0; script = []; },
    update(dt) {
      game.dt = dt;
      if (S.mode === 'title') { S.t += dt; S.bg += dt * 60; if (input.confirm() || (S.btn && PG.ui.clicked(game, S.btn))) startGame(); }
      else if (S.mode === 'play') updatePlay(dt);
      else if (S.mode === 'clear') {
        S.clear += dt; S.bg += dt * 90; S.t += dt; P.anim += dt;
        for (const it of items) { const a = Math.atan2(P.y - it.y, P.x - it.x); it.x += Math.cos(a) * 500 * dt; it.y += Math.sin(a) * 500 * dt; if (Math.hypot(it.x - P.x, it.y - P.y) < 16) { it.dead = true; if (it.k === 's') addScore(300); if (it.k === 'L') S.lives = Math.min(6, S.lives + 1); if (it.k === 'P') S.power = Math.min(POWER_MAX, S.power + 30); if (it.k === 'B') S.bombs = Math.min(5, S.bombs + 1); } }
        items = items.filter((i) => !i.dead);
        P.x = PG.damp(P.x, 140, 2, dt); P.y = PG.damp(P.y, H / 2, 2, dt);
        if (S.clear > 1.2 && (input.confirm() || bot || S.clear > 8)) { if (S.stage >= 2) finishGame(true); else { startStage(S.stage + 1); S.mode = 'play'; P.inv = 2; } }
      } else if (S.mode === 'dying') { S.endT += dt; S.bg += dt * 20; if (S.endT > 1.6) finishGame(false); }
      else { S.endT += dt; S.bg += dt * 20; if (S.endT > 0.8 && (input.confirm() || (S.btn && PG.ui.clicked(game, S.btn)))) startGame(); }
    },
    draw(c) { drawWorld(c); },
    drawUI(c) {
      if (S.mode === 'title') drawTitle(c);
      else { drawHUD(c); if (S.mode === 'clear') drawClear(c); if (S.mode === 'over') drawOver(c); }
    },
  };
  window.__hh = { S: S, get P() { return P; }, get bullets() { return bullets; }, get enemies() { return enemies; }, setBot: (v) => { bot = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { if (S.mode === 'play' || S.mode === 'clear') { game.frame++; scene.update(1 / 60); } } } };
  game.setScene(scene);
  game.start();
})();
