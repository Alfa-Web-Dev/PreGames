/* PILLOW FIGHT CLUB - PreGames
 * Punch-Out style timing fighter. Watch the tell, then DODGE (A/D or arrows) to the opposite side, or BLOCK (S/Down).
 * Punch with Z / X (left / right pillow). A perfect dodge stuns the opponent and earns a star; SPACE = star smash.
 * Mouse/touch: use the on-screen buttons, or click the left/right half of the opponent to punch.
 * Six opponents; three knockdowns of yours ends the run.
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU, rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'pillow-fight', title: 'Pillow Fight Club', width: W, height: H, bg: '#14062b' });
  const audio = game.audio, input = game.input, fx = game.fx;

  const FIGHTERS = [
    { id: 'pigeon', name: 'Pete the Pigeon', bio: 'Steals fries. Fights dirty. Coos aggressively.', hp: 55, col: '#9aa3b5', col2: '#d9deea', shorts: '#e63946', tellK: 1, gap: [1.1, 1.9], open: 1.1, pats: [[['L', 0.75, 8]], [['R', 0.75, 8]], [['L', 0.7, 8], ['R', 0.6, 8]]] },
    { id: 'hamster', name: 'Big Mama Hamster', bio: 'Two cheeks of fury. Cannot see her own feet.', hp: 80, col: '#e8c38a', col2: '#fff0d6', shorts: '#2a9d8f', tellK: 1, gap: [1.0, 1.7], open: 1.5, pats: [[['L', 0.9, 14]], [['R', 0.9, 14]], [['C', 1.0, 16]], [['L', 0.85, 12], ['R', 0.7, 12]]] },
    { id: 'granny', name: 'Granny Smasher', bio: 'Knits sweaters. Breaks noses. Mostly knits.', hp: 80, col: '#f2c6a0', col2: '#c77dff', shorts: '#9b5de5', tellK: 1, gap: [0.8, 1.4], open: 1.0, fake: 0.18, pats: [[['L', 0.55, 9], ['R', 0.4, 9]], [['R', 0.55, 9], ['L', 0.4, 9], ['R', 0.4, 9]], [['C', 0.8, 13]], [['L', 0.5, 9]]] },
    { id: 'cat', name: 'Whiskers the Ninja', bio: 'Has nine lives. Used six on this fight.', hp: 85, col: '#3a3a4a', col2: '#6b6b80', shorts: '#ff6b6b', tellK: 1, gap: [0.8, 1.3], open: 1.0, evade: 0.42, pats: [[['L', 0.5, 10], ['R', 0.4, 10]], [['C', 0.65, 12]], [['R', 0.5, 10], ['R', 0.4, 10]], [['L', 0.45, 10], ['C', 0.5, 12]]] },
    { id: 'robot', name: 'Mecha-Mattress 3000', bio: 'Built in a garage. Firmware: angry.', hp: 100, col: '#8fa7c7', col2: '#c9d7ea', shorts: '#ffd23f', tellK: 1, gap: [0.9, 1.4], open: 1.7, pats: [[['B', 0.95, 12]], [['L', 0.55, 11], ['R', 0.5, 11]], [['B', 0.9, 12], ['C', 0.7, 14]], [['R', 0.55, 12]]] },
    { id: 'goose', name: 'The Golden Goose', bio: 'Undefeated. Unbothered. Unreasonably shiny.', hp: 120, col: '#ffd23f', col2: '#fff2a8', shorts: '#06d6a0', tellK: 1, gap: [0.6, 1.1], open: 0.95, fake: 0.12, evade: 0.2, pats: [[['L', 0.5, 11], ['R', 0.4, 11], ['L', 0.4, 11]], [['B', 0.8, 13], ['C', 0.55, 14]], [['C', 0.7, 15]], [['R', 0.45, 11], ['L', 0.4, 11]], [['B', 0.7, 13]]] }
  ];
  const RANKS = [[0, 'Pillow Pup'], [1500, 'Feather Fighter'], [4000, 'Down Duvet'], [8000, 'Snooze Slugger'], [13000, 'Goose Basher'], [19000, 'Heavyweight Mattress'], [27000, 'Undisputed Sleepover Champ']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };
  const SONG = (function () {
    const ch = [[45, 48, 52], [45, 48, 52], [43, 47, 50], [41, 45, 48]], bass = [], arp = [], lead = [], r = PG.seeded(91), sc = [69, 72, 74, 76, 79];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 4 === 0 ? c[0] - 12 : i % 4 === 3 ? c[2] - 12 : 0); arp.push(i % 2 ? c[(i >> 1) % 3] + 12 : 0); lead.push(i % 8 === 6 && r() < 0.7 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 124, bass: bass, arp: arp, lead: lead, leadType: 'sawtooth', drums: 'k.h.s.hhk.h.s.hh' };
  })();

  /* ---------- state ---------- */
  const S = { mode: 'title', t: 0, btn: {}, hi: PG.save.get('pf-hi', 0), auto: /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : ''), started: false, botT: 0, score: 0, fi: 0, shake: 0, flashR: 0, lean: 0, leanV: 0 };
  let P = null, O = null, parts = [], texts = [], crowd = [], ann = null, fight = null;
  for (let i = 0; i < 70; i++) crowd.push({ x: rand(0, W), row: Math.floor(i / 24), ph: rand(0, TAU), col: pick(['#3a1f6e', '#4b2a8a', '#2b1650', '#5c2a7a', '#6b3a2a']), hat: pick(['#ff4d6d', '#ffd23f', '#4cc9f0', '#06d6a0', null, null]), s: rand(0.8, 1.2) });
  function say(s, col, t, size) { ann = { s: s, c: col || '#fff', t: t || 1.4, max: t || 1.4, size: size || 54 }; }
  function ptext(s, x, y, col, size) { texts.push({ s: s, x: x, y: y, c: col || '#fff', size: size || 26, t: 0 }); }
  function feathers(x, y, n, big) { for (let i = 0; i < n; i++) { const a = rand(0, TAU), sp = rand(60, big ? 520 : 320); parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, g: 160, life: 0, max: rand(0.8, 1.8), rot: rand(0, TAU), vr: rand(-8, 8), w: rand(8, 16), h: rand(3, 6), col: pick(['#fff', '#f4f4ff', '#ffe9f3', '#e8f4ff']) }); } }
  function newPlayer() { return { hp: 100, max: 100, st: 'neutral', t: 0, dir: 0, side: 0, stam: 100, stars: 0, combo: 0, comboT: 0, inv: 0, downs: 0, hit: false, punchDone: false, dodgeAge: 9, flinch: 0, cnt: 0, rise: 0, need: 0, damageTaken: 0 }; }
  function newOpp(i) { const d = FIGHTERS[i]; return { d: d, i: i, hp: d.hp, max: d.hp, st: 'intro', t: 0, timer: 1.5, pat: [], atk: null, downs: 0, lastOut: '', hitDone: false, flash: 0, hurt: 0, openType: '', cnt: 0, standAt: 8, evadeT: 0, fake: false, clock: 0, enrage: false, bounce: 0 };
  }
  function startRun() { S.score = 0; S.fi = 0; S.started || (S.started = true, game.report('start')); audio.music.start(SONG); startFight(0); }
  function startFight(i) { S.fi = i; P = newPlayer(); O = newOpp(i); parts = []; texts = []; S.mode = 'fight'; fight = { intro: 2.8, over: null, t: 0, flawless: true }; ann = null; S.lean = 0; }

  /* ---------- opponent AI ---------- */
  function startPattern() {
    const d = O.d; O.pat = pick(d.pats).map((a) => a.slice()); O.fake = Math.random() < (d.fake || 0); beginAtk();
  }
  function beginAtk() {
    const a = O.pat.shift(); if (!a) { O.st = 'idle'; O.timer = rand(O.d.gap[0], O.d.gap[1]); return; }
    O.atk = { s: a[0], dmg: a[2] * (O.enrage ? 1.15 : 1) }; O.st = 'tell'; O.timer = a[1] * (O.enrage ? 0.78 : 1); O.tellMax = O.timer; O.hitDone = false;
    if (O.atk.s === 'B') say('BLOCK!', '#ff6b6b', 0.8, 40);
  }
  function resolveStrike() {
    const a = O.atk, p = P; let out = 'hit', perfect = false;
    if (p.inv > 0) out = 'inv';
    else if (p.st === 'dodge' && a.s !== 'B') { const ok = a.s === 'C' || (a.s === 'L' && p.dir > 0) || (a.s === 'R' && p.dir < 0); if (ok) { out = 'dodged'; perfect = p.dodgeAge <= 0.2; } }
    if (out === 'hit' && p.st === 'block' && a.s !== 'C') out = 'blocked';
    O.lastOut = out;
    if (out === 'dodged') { audio.sfx('whoosh', 1.6); ptext(perfect ? 'PERFECT!' : 'DODGE!', W / 2, 250, perfect ? '#ffe066' : '#9bf6a0', perfect ? 40 : 30); S.score += perfect ? 150 : 50; if (perfect) { if (p.stars < 3) p.stars++; audio.sfx('powerup'); fx.flash('#ffe066', 0.12); O.perfect = true; } else O.perfect = false; }
    else if (out === 'blocked') { audio.sfx('thud', 1.2); fx.shake(4); ptext('BLOCKED', W / 2, 420, '#8ecae6', 26); p.stam = Math.max(0, p.stam - 14); p.hp -= a.dmg * 0.25; fight.flawless = false; feathers(W / 2, 420, 8); S.flashR = 0.2; if (p.hp <= 0) playerDown(); }
    else if (out === 'hit') { hurtPlayer(a.dmg); }
  }
  function hurtPlayer(d) { const p = P; p.hp -= d; p.damageTaken += d; fight.flawless = false; p.st = 'hurt'; p.t = 0; p.inv = 0.9; p.combo = 0; audio.sfx('hit', 0.8); audio.sfx('hurt', 1.1); fx.shake(12); fx.flash('#ff2e63', 0.25); S.flashR = 0.5; feathers(W / 2, 400, 34, true); ptext('-' + Math.round(d), W / 2, 380, '#ff6b6b', 34); if (p.hp <= 0) playerDown(); }
  function playerDown() { const p = P; p.hp = 0; p.downs++; p.st = 'down'; p.t = 0; p.cnt = 0; p.rise = 0; p.need = 5 + p.downs * 3; say('YOU ARE DOWN!', '#ff6b6b', 1.4, 48); audio.sfx('lose'); fx.shake(14); if (O.st !== 'down') { O.st = 'idle'; O.timer = 3; } }
  function afterStrike() {
    if (O.perfect && O.lastOut === 'dodged') { O.pat = []; O.st = 'stunned'; O.timer = 1.9; O.perfect = false; say('STUNNED!', '#ffe066', 0.9, 36); return; }
    if (O.pat.length) { beginAtk(); if (O.st === 'tell') O.timer *= 0.85; return; }
    if (O.lastOut === 'dodged') { O.st = 'open'; O.timer = O.d.open; O.openT = O.timer; } else { O.st = 'idle'; O.timer = rand(O.d.gap[0], O.d.gap[1]) * 0.8; }
  }
  function updateOpp(dt) {
    const o = O; o.t += dt; o.clock += dt; o.flash = Math.max(0, o.flash - dt); o.hurt = Math.max(0, o.hurt - dt); o.bounce = Math.max(0, o.bounce - dt); if (!o.enrage && o.hp < o.max * 0.4 && o.i >= 2 && o.downs < 3) { o.enrage = true; say('ENRAGED!', '#ff6b6b', 1, 40); audio.sfx('honk', 0.7); }
    if (o.st === 'intro') { o.timer -= dt; if (o.timer <= 0 && fight.intro <= 0) { o.st = 'idle'; o.timer = 1.0; } return; }
    if (P.st === 'down') { return; }
    if (o.st === 'idle') { o.timer -= dt; if (o.timer <= 0) startPattern(); }
    else if (o.st === 'tell') { o.timer -= dt; if (o.timer <= 0) { if (o.fake) { o.fake = false; o.pat = []; o.st = 'taunt'; o.timer = 1.0; ptext('Just kidding!', W / 2 + 120, 190, '#fff', 20); audio.sfx('blep'); } else { o.st = 'strike'; o.timer = 0.3; o.hitDone = false; audio.sfx('whoosh', 0.8); } } }
    else if (o.st === 'strike') { o.timer -= dt; if (!o.hitDone && o.timer <= 0.22) { o.hitDone = true; resolveStrike(); } if (o.timer <= 0) afterStrike(); }
    else if (o.st === 'open' || o.st === 'stunned' || o.st === 'taunt') { o.timer -= dt; if (o.timer <= 0) { o.st = 'idle'; o.timer = rand(0.5, 1.0); } }
    else if (o.st === 'evade') { o.timer -= dt; if (o.timer <= 0) { o.st = 'idle'; o.timer = 0.5; } }
    else if (o.st === 'down') { o.cnt += dt; if (o.downs >= 3) { if (o.cnt >= 7.5 && !fight.over) winFight(); } else if (o.cnt >= o.standAt * 0.75) { o.st = 'idle'; o.timer = 1.3; o.hp = Math.round(o.max * (o.downs === 1 ? 0.45 : 0.35)); say('HE\'S UP!', '#fff', 0.9, 36); audio.sfx('honk', 0.9); } }
  }
  function oppDamage(d, kind) {
    const o = O; o.hp -= d; o.hurt = 0.25; o.flash = 0.18; S.score += Math.round(d * 10); audio.sfx('hit', 1 + Math.random() * 0.3); audio.sfx('pop', 0.8); fx.shake(kind === 'super' ? 14 : 6); feathers(W / 2 + rand(-40, 40), 250, kind === 'super' ? 40 : 16, kind === 'super');
    if (o.hp <= 0 && o.st !== 'down') { o.downs++; o.st = 'down'; o.cnt = 0; o.hp = 0; o.pat = []; o.standAt = rand(8, 9.5); say(o.downs >= 3 ? 'K.O.!!' : 'KNOCKDOWN!', '#ffe066', 1.6, 70); audio.sfx('win'); fx.flash('#fff', 0.4); fx.shake(18); S.score += 300; feathers(W / 2, 260, 80, true); }
  }
  function winFight() {
    const t = fight.t, tb = Math.max(0, Math.round((70 - t) * 8)), fl = fight.flawless ? 600 : 0; fight.over = { win: true, t: 0, tb: tb, fl: fl, pts: 500 + tb + fl }; S.score += 500 + tb + fl; audio.sfx('win'); audio.music.stop(); if (S.score > S.hi) { S.hi = S.score; PG.save.set('pf-hi', S.hi); fight.newHi = true; }
    game.report('gameover', { score: S.score, best: S.hi, fight: O.i + 1, win: true });
  }
  function loseFight() { fight.over = { win: false, t: 0 }; audio.music.stop(); if (S.score > S.hi) { S.hi = S.score; PG.save.set('pf-hi', S.hi); fight.newHi = true; } game.report('gameover', { score: S.score, best: S.hi, fight: O.i + 1, win: false }); }

  /* ---------- player ---------- */
  function pDodge(dir) { const p = P; if (p.st === 'hurt' || p.st === 'down' || p.st === 'punch' || fight.over || O.st === 'intro') return; if (p.st === 'down') return; p.st = 'dodge'; p.dir = dir; p.t = 0; p.dodgeAge = 0; audio.sfx('whoosh', 1.4 + dir * 0.1); }
  function pPunch(side) { const p = P; if (p.st !== 'neutral' && p.st !== 'dodge') { return; } if (O.st === 'intro' || fight.over) return; if (p.stam < 8) { say('TIRED!', '#ffb36b', 0.5, 28); audio.sfx('hurt', 1.4); return; } p.st = 'punch'; p.side = side; p.t = 0; p.punchDone = false; p.stam -= 8; audio.sfx('whoosh', 1.1); }
  function pSuper() { const p = P; if (p.stars < 1 || (p.st !== 'neutral' && p.st !== 'dodge') || O.st === 'down' || O.st === 'intro' || fight.over) return; p.stars--; p.st = 'super'; p.t = 0; p.punchDone = false; audio.sfx('powerup', 1.2); }
  function punchLands(side, sup) {
    const o = O, p = P; if (sup) { if (o.st === 'down') return; o.st = 'stunned'; o.timer = 1.4; o.pat = []; oppDamage(26 + p.stars * 0, 'super'); ptext('STAR SMASH!', W / 2, 220, '#ffe066', 44); fx.flash('#ffe066', 0.3); return; }
    if (o.st === 'open' || o.st === 'stunned' || o.st === 'taunt') { p.combo++; p.comboT = 1.3; const mult = Math.min(1.7, 1 + 0.1 * p.combo) * (o.st === 'stunned' ? 1.5 : 1.15), d = 5.5 * mult; oppDamage(d, 'punch'); if (p.combo >= 3) ptext(p.combo + ' HITS!', W / 2 + 110, 300, '#ff9f1c', 24); if (o.st === 'stunned') o.timer = Math.max(o.timer, 0.35); }
    else if (o.st === 'down' || o.st === 'intro') { /* nothing */ }
    else if (o.st === 'idle' && o.d.evade && Math.random() < o.d.evade) { o.st = 'evade'; o.timer = 0.55; ptext('WHIFF!', W / 2, 260, '#fff', 28); p.st = 'hurt'; p.t = 0.1; p.flinch = 0.4; audio.sfx('blep', 1.3); }
    else { o.bounce = 0.25; p.stam = Math.max(0, p.stam - 12); p.st = 'hurt'; p.t = 0.12; p.flinch = 0.32; p.combo = 0; audio.sfx('thud', 1.4); ptext('GUARDED', W / 2 + (side ? 100 : -100), 300, '#8ecae6', 20); parts.push({ x: W / 2, y: 260, vx: 0, vy: 0, g: 0, life: 0, max: 0.2, ring: true, rot: 0, vr: 0, w: 0, h: 0, col: '#8ecae6' }); }
  }
  function updatePlayer(dt) {
    const p = P; p.t += dt; p.dodgeAge += dt; p.inv = Math.max(0, p.inv - dt); p.comboT -= dt; if (p.comboT <= 0) p.combo = 0; p.flinch = Math.max(0, p.flinch - dt);
    if (p.st !== 'down' && p.st !== 'block') p.stam = Math.min(100, p.stam + (p.st === 'neutral' ? 26 : 12) * dt);
    if (p.st === 'dodge' && p.t > 0.42) { p.st = 'neutral'; p.dir = 0; }
    if (p.st === 'hurt' && p.t > (p.flinch > 0 ? 0.32 : 0.45)) { p.st = 'neutral'; }
    if (p.st === 'punch') { if (!p.punchDone && p.t >= 0.11) { p.punchDone = true; punchLands(p.side, false); } if (p.t > 0.3) p.st = 'neutral'; }
    if (p.st === 'super') { if (!p.punchDone && p.t >= 0.25) { p.punchDone = true; punchLands(0, true); } if (p.t > 0.6) p.st = 'neutral'; }
    if (p.st === 'down') { p.cnt += dt * 1.15; if (p.rise >= p.need) { p.st = 'neutral'; p.hp = 40; p.stam = 100; p.inv = 1.2; say('BACK UP!', '#9bf6a0', 0.9, 40); audio.sfx('powerup'); if (O.st !== 'down') { O.st = 'idle'; O.timer = 1.5; } } else if (p.cnt >= 9 || p.downs >= 3 && p.cnt >= 3.5 && p.rise < p.need - 3) { if (!fight.over) { if (p.downs >= 3 || p.cnt >= 9) loseFight(); } } }
    if (p.st === 'block') { p.stam = Math.max(0, p.stam - 6 * dt); }
    S.lean += ((p.st === 'dodge' ? p.dir : 0) - S.lean) * Math.min(1, dt * 14);
  }
  function handleInput(dt) {
    const p = P; if (S.auto) return botPlay(dt); if (fight.over || O.st === 'intro') return;
    if (p.st === 'down') { if (input.pressed('Space', 'KeyZ', 'KeyX', 'KeyJ', 'KeyK', 'ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD') || input.pointer.pressed) { p.rise++; audio.sfx('tick', 1 + p.rise * 0.05); } return; }
    if (input.pressed('ArrowLeft', 'KeyA')) pDodge(-1); if (input.pressed('ArrowRight', 'KeyD')) pDodge(1);
    const blk = input.down('ArrowDown') || input.down('KeyS') || S.btnBlock; if (blk && (p.st === 'neutral' || p.st === 'block')) { if (p.st !== 'block') { p.st = 'block'; p.t = 0; } } else if (p.st === 'block') p.st = 'neutral';
    if (input.pressed('KeyZ', 'KeyJ')) pPunch(0); if (input.pressed('KeyX', 'KeyK')) pPunch(1); if (input.pressed('Space')) pSuper();
    const pt = input.pointer; S.btnBlock = false; if (pt.down) { for (const k in S.btn) if (k === 'block' && PG.ui.hit(pt.x, pt.y, S.btn[k])) S.btnBlock = true; }
    if (pt.pressed) { const b = S.btn; if (b.dl && PG.ui.hit(pt.x, pt.y, b.dl)) pDodge(-1); else if (b.dr && PG.ui.hit(pt.x, pt.y, b.dr)) pDodge(1); else if (b.pl && PG.ui.hit(pt.x, pt.y, b.pl)) pPunch(0); else if (b.pr && PG.ui.hit(pt.x, pt.y, b.pr)) pPunch(1); else if (b.sp && PG.ui.hit(pt.x, pt.y, b.sp)) pSuper(); else if (pt.y > 80 && pt.y < 440) pPunch(pt.x < W / 2 ? 0 : 1); }
  }
  function botPlay(dt) {
    const p = P, o = O; S.botT -= dt; if (S.botT > 0 || fight.over || o.st === 'intro') return; if (p.st === 'down') { p.rise += 1; S.botT = 0.12; return; }
    if (o.st === 'tell' && o.atk) { const a = o.atk, rem = o.timer; if (a.s === 'B') { if (p.st !== 'block') { p.st = 'block'; p.t = 0; } S.botT = 0.05; return; } if (rem < 0.2 + Math.random() * 0.05 && p.st !== 'dodge') { pDodge(a.s === 'L' ? 1 : a.s === 'R' ? -1 : (Math.random() < 0.5 ? -1 : 1)); S.botT = 0.1; return; } }
    if (o.st === 'strike' && o.atk && o.atk.s === 'B' && p.st !== 'block') { p.st = 'block'; p.t = 0; }
    if (p.st === 'block' && o.st !== 'tell' && o.st !== 'strike') p.st = 'neutral';
    if (o.st === 'open' || o.st === 'stunned' || o.st === 'taunt') { if (p.stars > 0 && o.st === 'stunned') { pSuper(); S.botT = 0.5; return; } if (p.st === 'neutral' || p.st === 'dodge') { pPunch(Math.random() < 0.5 ? 0 : 1); S.botT = 0.2; } }
  }
  const scene = {
    enter() { }, update(dt) {
      S.t += dt; for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life += dt; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt; if (q.life > q.max) parts.splice(i, 1); } for (let i = texts.length - 1; i >= 0; i--) { texts[i].t += dt; texts[i].y -= 36 * dt; if (texts[i].t > 1) texts.splice(i, 1); } if (ann) { ann.t -= dt; if (ann.t <= 0) ann = null; } S.flashR = Math.max(0, S.flashR - dt);
      if (S.mode === 'title') { if (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.play || {}) || (S.auto && S.t > 0.3)) { audio.unlock(); audio.sfx('click'); startRun(); } }
      else if (S.mode === 'fight') {
        fight.t += dt; if (fight.intro > 0) { fight.intro -= dt; if (fight.intro <= 0) { say('FIGHT!', '#ffe066', 1, 64); audio.sfx('chime', 14); } }
        if (!fight.over) { handleInput(dt); updatePlayer(dt); updateOpp(dt); }
        else { fight.over.t += dt; updatePlayer(dt * 0.3); O.t += dt; const f = fight.over; if (f.t > 1.2 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.go || {}) || (S.auto && f.t > 2))) { audio.sfx('click'); if (f.win) { if (O.i + 1 < FIGHTERS.length) { audio.music.start(SONG); startFight(O.i + 1); } else { S.mode = 'champ'; S.endT = 0; } } else { S.mode = 'over'; S.endT = 0; } } }
      } else if (S.mode === 'over' || S.mode === 'champ') { S.endT += dt; if (S.endT > 0.8 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.again || {}) || S.auto)) { audio.sfx('click'); startRun(); } }
    }, draw(c) { drawWorld(c); }, drawUI(c) { drawUI(c); }
  };

  /* ---------- drawing ---------- */
  function rr(c, x, y, w, h, r) { PG.ui.roundRect(c, x, y, w, h, r); }
  function drawBackdrop(c, lean) {
    const t = S.t; let g = c.createLinearGradient(0, 0, 0, 330); g.addColorStop(0, '#0c0420'); g.addColorStop(1, '#3a1566'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const px = -lean * 40; // far parallax
    for (let i = 0; i < 4; i++) { const x = 140 + i * 230 + px * 0.4; c.fillStyle = 'rgba(255,255,220,0.07)'; c.beginPath(); c.moveTo(x - 6, 0); c.lineTo(x + 6, 0); c.lineTo(x + 130 * (i % 2 ? 1 : -1) + 60, 340); c.lineTo(x - 90, 340); c.fill(); }
    for (let row = 0; row < 3; row++) { c.fillStyle = ['#190a33', '#22103f', '#2d1650'][row]; c.fillRect(0, 150 + row * 44, W, 60); for (const q of crowd) { if (q.row !== row) continue; const bob = Math.sin(t * (3 + row) + q.ph) * (4 - row), x = (q.x + px * (0.3 + row * 0.15) + W * 2) % W, y = 168 + row * 44 + bob; c.fillStyle = q.col; c.beginPath(); c.arc(x, y, 14 * q.s, 0, TAU); c.fill(); c.fillRect(x - 12 * q.s, y + 8, 24 * q.s, 20); if (q.hat) { c.fillStyle = q.hat; c.beginPath(); c.moveTo(x - 9, y - 8); c.lineTo(x + 9, y - 8); c.lineTo(x, y - 24); c.fill(); } } }
    if (Math.random() < 0.05) { const fx2 = rand(0, W), fy2 = rand(150, 290); parts.push({ x: fx2, y: fy2, vx: 0, vy: 0, g: 0, life: 0, max: 0.12, ring: false, flash: true, rot: 0, vr: 0, w: 0, h: 0, col: '#fff' }); }
    // ring floor
    const cx = W / 2 + px * 1.2; g = c.createLinearGradient(0, 318, 0, H); g.addColorStop(0, '#7a1d3a'); g.addColorStop(1, '#c1355e'); c.fillStyle = g; c.beginPath(); c.moveTo(cx - 330, 318); c.lineTo(cx + 330, 318); c.lineTo(cx + 700, H); c.lineTo(cx - 700, H); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 2; for (let i = -6; i <= 6; i++) { c.beginPath(); c.moveTo(cx + i * 55, 318); c.lineTo(cx + i * 115, H); c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,0.75)'; c.beginPath(); c.ellipse(cx, 432, 130, 28, 0, 0, TAU); c.fill(); c.fillStyle = '#ffd23f'; c.beginPath(); c.ellipse(cx, 432, 100, 20, 0, 0, TAU); c.fill();
    // ropes
    for (let k = 0; k < 3; k++) { const y0 = 250 + k * 22, y1 = 360 + k * 62; c.strokeStyle = ['#ff4d6d', '#fff', '#4cc9f0'][k]; c.lineWidth = 6 + k * 1.5; c.beginPath(); c.moveTo(cx - 340 + k * 3, y0); c.lineTo(cx - 520 - k * 30, y1 + 60); c.moveTo(cx + 340 - k * 3, y0); c.lineTo(cx + 520 + k * 30, y1 + 60); c.stroke(); c.lineWidth = 5; c.beginPath(); c.moveTo(cx - 340, y0); c.lineTo(cx + 340, y0); c.stroke(); }
    c.fillStyle = '#2d1b4e'; c.fillRect(cx - 352, 236, 14, 90); c.fillRect(cx + 338, 236, 14, 90);
  }
  function pillow(c, x, y, s, rot, col, glow) {
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); c.lineWidth = 4; c.strokeStyle = '#2d1b4e'; c.lineJoin = 'round';
    if (glow) { c.shadowColor = glow; c.shadowBlur = 24; }
    const g = c.createLinearGradient(-45, -32, 45, 32); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#d9dcf5'); c.fillStyle = g; rr(c, -48, -34, 96, 68, 24); c.fill(); c.shadowBlur = 0; c.stroke();
    c.fillStyle = col || '#ff8fb3'; c.fillRect(-48, -6, 96, 12); c.strokeRect(-48, -6, 96, 12); c.strokeStyle = 'rgba(45,27,78,0.35)'; c.lineWidth = 2; c.setLineDash([5, 5]); rr(c, -40, -26, 80, 52, 18); c.stroke(); c.setLineDash([]);
    c.fillStyle = col || '#ff8fb3'; c.beginPath(); c.arc(-52, -36, 6, 0, TAU); c.arc(52, -36, 6, 0, TAU); c.arc(-52, 36, 6, 0, TAU); c.arc(52, 36, 6, 0, TAU); c.fill(); c.restore();
  }
  function oppPose(o) {
    const d = o.d, t = o.clock, base = { L: { x: -78, y: -255, s: 1, r: -0.25 }, R: { x: 78, y: -255, s: 1, r: 0.25 }, dx: 0, lean: 0, sq: 1, head: 0, glow: null };
    const bob = Math.sin(t * 5) * 4; base.by = bob; const a = o.atk;
    if (o.st === 'tell' && a) { const k = 1 - o.timer / o.tellMax; const e = Math.min(1, k * 1.4); base.glow = a.s === 'B' ? '#ff3b3b' : '#fff7a8'; if (a.s === 'L') { base.L = { x: -150, y: -360 + e * 20, s: 1.15, r: -1.0 }; base.dx = -26 * e; base.lean = -0.12 * e; } else if (a.s === 'R') { base.R = { x: 150, y: -360 + e * 20, s: 1.15, r: 1.0 }; base.dx = 26 * e; base.lean = 0.12 * e; } else if (a.s === 'C') { base.L = { x: -70, y: -400, s: 1.2, r: -0.4 }; base.R = { x: 70, y: -400, s: 1.2, r: 0.4 }; base.sq = 1 + 0.08 * e; } else { base.L = { x: -60, y: -280, s: 1.3, r: -0.1 }; base.R = { x: 60, y: -280, s: 1.3, r: 0.1 }; base.sq = 1 - 0.05 * Math.sin(t * 40); } }
    else if (o.st === 'strike' && a) { const k = 1 - o.timer / 0.3, e = Math.min(1, k * 2.5); if (a.s === 'L') { base.L = { x: -150 + e * 110, y: -360 + e * 160, s: 1.15 + e * 1.5, r: -1.0 + e * 1.0 }; base.dx = -26 + e * 50; } else if (a.s === 'R') { base.R = { x: 150 - e * 110, y: -360 + e * 160, s: 1.15 + e * 1.5, r: 1.0 - e * 1.0 }; base.dx = 26 - e * 50; } else { base.L = { x: -70 + e * 40, y: -400 + e * 220, s: 1.2 + e * 1.6, r: -0.4 }; base.R = { x: 70 - e * 40, y: -400 + e * 220, s: 1.2 + e * 1.6, r: 0.4 }; base.sq = 1.1 - 0.12 * e; } base.glow = '#fff7a8'; }
    else if (o.st === 'open') { base.L = { x: -85, y: -130, s: 0.9, r: -0.6 }; base.R = { x: 85, y: -130, s: 0.9, r: 0.6 }; base.head = Math.sin(t * 8) * 0.1; base.sq = 0.96; }
    else if (o.st === 'stunned') { base.L = { x: -90, y: -110, s: 0.85, r: -0.8 }; base.R = { x: 90, y: -110, s: 0.85, r: 0.8 }; base.head = Math.sin(t * 6) * 0.25; base.sq = 0.94; }
    else if (o.st === 'taunt') { base.L = { x: -120, y: -300, s: 1, r: -0.6 }; base.R = { x: 120, y: -300, s: 1, r: 0.6 }; base.dx = Math.sin(t * 14) * 14; }
    else if (o.st === 'evade') { base.dx = (Math.sin(t * 30) > 0 ? 1 : -1) * 90; base.glow = null; }
    else if (o.st === 'idle' || o.st === 'intro') { base.dx = Math.sin(t * 2.2) * 12; base.L.y += Math.sin(t * 7) * 6; base.R.y += Math.sin(t * 7 + 1.5) * 6; if (o.bounce > 0) { base.L.y -= 30; base.R.y -= 30; base.head = -0.08; } }
    if (o.hurt > 0) { base.sq = 1.1; base.head = (o.i % 2 ? 1 : -1) * 0.25; base.dx = Math.sin(t * 60) * 10; }
    void d; return base;
  }
  function drawFighter(c, o, lean) {
    const d = o.d, pose = oppPose(o); let fall = 0;
    if (o.st === 'down') fall = clamp(o.cnt * 4, 0, 1); const getup = o.st === 'down' && o.downs < 3 && o.cnt > o.standAt * 0.75 - 0.5 ? (o.cnt - (o.standAt * 0.75 - 0.5)) : 0;
    const sc = 0.9, ox = W / 2 + lean * -70 + pose.dx * 0.6, oy = 470 + fall * 70;
    c.save(); c.translate(ox, oy); c.scale(sc, sc); c.rotate(pose.lean - fall * 1.35 * (o.i % 2 ? 1 : -1) * (1 - Math.min(1, getup * 2)));
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(0, 10, 120, 24, 0, 0, TAU); c.fill();
    if (o.st === 'open' || o.st === 'stunned') { c.strokeStyle = 'rgba(255,230,100,' + (0.5 + 0.4 * Math.sin(S.t * 14)) + ')'; c.lineWidth = 10; c.beginPath(); c.ellipse(0, -200, 120, 170, 0, 0, TAU); c.stroke(); }
    c.translate(0, pose.by || 0); c.scale(1 / pose.sq, pose.sq); c.lineWidth = 5; c.strokeStyle = '#2d1b4e'; c.lineJoin = 'round'; c.lineCap = 'round';
    const belly = d.id === 'hamster' ? 1.35 : d.id === 'robot' ? 1.1 : 1;
    c.fillStyle = d.col; rr(c, -62, -118, 44, 118, 14); c.fill(); c.stroke(); rr(c, 18, -118, 44, 118, 14); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-40, 4, 36, 14, 0, 0, TAU); c.ellipse(40, 4, 36, 14, 0, 0, TAU); c.fill(); c.stroke();
    const tg = c.createLinearGradient(-70, 0, 70, 0); tg.addColorStop(0, PG.shade(d.col, -0.18)); tg.addColorStop(0.4, d.col); tg.addColorStop(1, PG.shade(d.col, -0.25)); c.fillStyle = tg; c.beginPath(); c.ellipse(0, -200, 70 * belly, 86, 0, 0, TAU); c.fill(); c.stroke();
    if (d.id !== 'robot') { c.fillStyle = d.col2; c.beginPath(); c.ellipse(0, -190, 42 * belly, 58, 0, 0, TAU); c.fill(); } else { c.fillStyle = '#3a4a66'; rr(c, -40, -230, 80, 70, 8); c.fill(); c.fillStyle = '#4cc9f0'; c.fillRect(-28, -214, 56, 14); c.fillStyle = '#ff6b6b'; c.fillRect(-28, -190, 56, 10); }
    c.fillStyle = d.shorts; c.beginPath(); c.moveTo(-72, -122); c.lineTo(72, -122); c.lineTo(80, -64); c.lineTo(8, -70); c.lineTo(0, -88); c.lineTo(-8, -70); c.lineTo(-80, -64); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.fillRect(-72, -132, 144, 12); c.strokeRect(-72, -132, 144, 12);
    // arms (behind head)
    for (const side of ['L', 'R']) { const a = pose[side], sx = side === 'L' ? -64 : 64; c.strokeStyle = '#2d1b4e'; c.lineWidth = 34; c.beginPath(); c.moveTo(sx, -238); c.lineTo(a.x, a.y + 24); c.stroke(); c.strokeStyle = d.col; c.lineWidth = 24; c.beginPath(); c.moveTo(sx, -238); c.lineTo(a.x, a.y + 24); c.stroke(); }
    // head
    c.save(); c.translate(0, -300); c.rotate(pose.head); head(c, d, o); c.restore();
    for (const side of ['L', 'R']) { const a = pose[side]; pillow(c, a.x, a.y, a.s * 0.95, a.r, d.shorts, pose.glow); }
    if (o.st === 'stunned') { for (let i = 0; i < 4; i++) { const an = S.t * 5 + i * TAU / 4; c.fillStyle = '#ffe066'; c.beginPath(); for (let k = 0; k < 10; k++) { const aa = k * Math.PI / 5, rr2 = k % 2 ? 6 : 14; c.lineTo(Math.cos(an) * 70 + Math.cos(aa) * rr2, -360 + Math.sin(an) * 18 + Math.sin(aa) * rr2); } c.closePath(); c.fill(); } }
    if (o.flash > 0) { c.globalAlpha = o.flash * 3; c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, -200, 100, 170, 0, 0, TAU); c.fill(); c.globalAlpha = 1; }
    c.restore();
  }
  function head(c, d, o) {
    const hurt = o.hurt > 0 || o.st === 'down', stun = o.st === 'stunned', open = o.st === 'open'; c.lineWidth = 5; c.strokeStyle = '#2d1b4e'; const g = c.createRadialGradient(-14, -14, 6, 0, 0, 58); g.addColorStop(0, PG.shade(d.col, 0.25)); g.addColorStop(1, d.col); c.fillStyle = g;
    if (d.id === 'cat') { c.beginPath(); c.moveTo(-44, -30); c.lineTo(-40, -86); c.lineTo(-10, -50); c.closePath(); c.moveTo(44, -30); c.lineTo(40, -86); c.lineTo(10, -50); c.closePath(); c.fill(); c.stroke(); }
    if (d.id === 'goose') { c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(-34, -52); c.lineTo(-40, -92); c.lineTo(-18, -70); c.lineTo(0, -100); c.lineTo(18, -70); c.lineTo(40, -92); c.lineTo(34, -52); c.closePath(); c.fill(); c.stroke(); c.fillStyle = g; }
    if (d.id === 'robot') { c.fillStyle = '#c9d7ea'; rr(c, -52, -54, 104, 100, 14); c.fill(); c.stroke(); c.fillStyle = '#ff6b6b'; c.beginPath(); c.arc(0, -66, 8, 0, TAU); c.fill(); c.stroke(); c.fillStyle = g; }
    else { c.beginPath(); c.arc(0, 0, d.id === 'hamster' ? 62 : 54, 0, TAU); c.fill(); c.stroke(); }
    if (d.id === 'hamster') { c.fillStyle = '#ffb3a0'; c.beginPath(); c.arc(-44, 14, 20, 0, TAU); c.arc(44, 14, 20, 0, TAU); c.fill(); c.fillStyle = d.col; c.beginPath(); c.arc(-40, -52, 16, 0, TAU); c.arc(40, -52, 16, 0, TAU); c.fill(); c.stroke(); }
    if (d.id === 'granny') { c.fillStyle = '#e8e8f0'; c.beginPath(); c.arc(0, -52, 24, 0, TAU); c.arc(-40, -28, 16, 0, TAU); c.arc(40, -28, 16, 0, TAU); c.fill(); c.stroke(); }
    if (d.id === 'cat') { c.fillStyle = '#1a1a26'; rr(c, -50, -22, 100, 28, 10); c.fill(); }
    if (d.id === 'pigeon') { c.fillStyle = '#6a7388'; c.beginPath(); c.ellipse(0, -52, 22, 12, 0, 0, TAU); c.fill(); }
    const ey = d.id === 'robot' ? -10 : -8;
    c.fillStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.ellipse(-20, ey, 13, hurt ? 4 : 15, 0, 0, TAU); c.ellipse(20, ey, 13, hurt ? 4 : 15, 0, 0, TAU); c.fill(); c.stroke(); if (!hurt) { c.fillStyle = d.id === 'robot' ? '#ff3b3b' : '#111'; const sx = clamp(-S.lean * 4, -5, 5); c.beginPath(); c.arc(-20 + sx, ey + 2, 6, 0, TAU); c.arc(20 + sx, ey + 2, 6, 0, TAU); c.fill(); } if (stun) { c.strokeStyle = '#2d1b4e'; c.lineWidth = 3; for (const sx of [-20, 20]) { c.beginPath(); c.moveTo(sx - 8, ey - 8); c.lineTo(sx + 8, ey + 8); c.moveTo(sx + 8, ey - 8); c.lineTo(sx - 8, ey + 8); c.stroke(); } }
    c.lineWidth = 4; c.strokeStyle = '#2d1b4e'; if (o.st === 'tell' || o.st === 'strike') { c.beginPath(); c.moveTo(-34, ey - 22); c.lineTo(-8, ey - 12); c.moveTo(34, ey - 22); c.lineTo(8, ey - 12); c.stroke(); }
    if (d.id === 'pigeon' || d.id === 'goose') { c.fillStyle = '#ffa31a'; c.beginPath(); c.moveTo(-14, 14); c.lineTo(14, 14); c.lineTo(0, 40); c.closePath(); c.fill(); c.stroke(); } else if (d.id !== 'robot') { c.fillStyle = '#2d1b4e'; c.beginPath(); c.ellipse(0, 12, 8, 6, 0, 0, TAU); c.fill(); }
    c.beginPath(); if (hurt || stun) c.ellipse(0, 42, 10, 12, 0, 0, TAU); else if (open) c.arc(0, 38, 14, 0.1 * Math.PI, 0.9 * Math.PI); else if (o.st === 'tell') { c.moveTo(-14, 42); c.lineTo(14, 42); } else c.arc(0, 36, 12, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    if (d.id === 'granny') { c.strokeStyle = '#2d1b4e'; c.lineWidth = 3; c.beginPath(); c.arc(-20, ey, 18, 0, TAU); c.arc(20, ey, 18, 0, TAU); c.moveTo(-2, ey); c.lineTo(2, ey); c.stroke(); }
  }
  function drawPlayerLayer(c) {
    const p = P, lean = S.lean; c.save(); c.translate(W / 2 + lean * 90, 0); c.translate(-W / 2, 0); c.rotate(lean * 0.05);
    const hurtShake = p.st === 'hurt' && p.flinch === 0 ? Math.sin(S.t * 60) * 8 : 0; c.translate(hurtShake, 0);
    function arm(side) { // side 0 left 1 right
      const sx = side ? 1 : -1; let x = W / 2 + sx * 300, y = 560, s = 1.7, r = sx * 0.5, glow = null;
      if (p.st === 'block') { x = W / 2 + sx * 100; y = 440; s = 2.1; r = -sx * 0.25; }
      else if (p.st === 'down') { y = 640; }
      else if (p.st === 'punch' && p.side === side) { const k = clamp(p.t / 0.3, 0, 1), e = k < 0.4 ? k / 0.4 : 1 - (k - 0.4) / 0.6; x = x + (W / 2 + sx * 40 - x) * e; y = y + (270 - y) * e; s = 1.7 - e * 0.85; r = r - sx * 0.5 * e; }
      else if (p.st === 'super') { const k = clamp(p.t / 0.6, 0, 1), e = k < 0.45 ? k / 0.45 : 1 - (k - 0.45) / 0.55; x = x + (W / 2 + sx * 30 - x) * e; y = y + (260 - y) * e; s = 1.7 - e * 0.5; r = 0; glow = '#ffe066'; }
      else { y += Math.sin(S.t * 3 + side) * 6; if (p.st === 'neutral' && p.stam < 8) y += 16; }
      pillow(c, x, y, s, r, '#4cc9f0', glow);
    }
    arm(0); arm(1); c.restore();
    if (p.st === 'super') { c.fillStyle = 'rgba(255,230,100,0.18)'; c.fillRect(0, 0, W, H); }
  }
  function drawWorld(c) {
    c.save(); const lean = S.mode === 'fight' ? S.lean : 0; if (S.mode === 'fight') { c.translate(W / 2, H / 2); c.rotate(-lean * 0.03); c.translate(-W / 2, -H / 2); }
    drawBackdrop(c, lean);
    if (S.mode === 'fight' && O) drawFighter(c, O, lean); else if (S.mode === 'title') { const o = newOpp(Math.floor(S.t / 3) % 6); o.st = 'idle'; o.clock = S.t; drawFighter(c, o, 0); }
    else if (S.mode === 'over' || S.mode === 'champ') { /* backdrop only */ }
    for (const q of parts) { const a = 1 - q.life / q.max; c.save(); c.globalAlpha = Math.max(0, a); if (q.flash) { c.fillStyle = '#fff'; c.beginPath(); c.arc(q.x, q.y, 10, 0, TAU); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(q.x - 18, q.y); c.lineTo(q.x + 18, q.y); c.moveTo(q.x, q.y - 18); c.lineTo(q.x, q.y + 18); c.stroke(); } else if (q.ring) { c.strokeStyle = q.col; c.lineWidth = 6; c.beginPath(); c.arc(q.x, q.y, 20 + q.life * 300, 0, TAU); c.stroke(); } else { c.translate(q.x, q.y); c.rotate(q.rot); c.fillStyle = q.col; c.beginPath(); c.ellipse(0, 0, q.w / 2, q.h / 2, 0, 0, TAU); c.fill(); } c.restore(); }
    if (S.mode === 'fight' && P) drawPlayerLayer(c);
    c.restore();
    if (S.flashR > 0) { const g = c.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 560); g.addColorStop(0, 'rgba(255,0,60,0)'); g.addColorStop(1, 'rgba(255,0,60,' + S.flashR * 1.1 + ')'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  }

  /* ---------- UI ---------- */
  function bar(c, x, y, w, h, k, col, bg) { c.fillStyle = bg || 'rgba(0,0,0,0.55)'; rr(c, x, y, w, h, h / 2); c.fill(); c.fillStyle = col; rr(c, x, y, Math.max(h, w * clamp(k, 0, 1)), h, h / 2); if (k > 0.01) c.fill(); c.strokeStyle = '#2d1b4e'; c.lineWidth = 2; rr(c, x, y, w, h, h / 2); c.stroke(); }
  function star(c, x, y, r, lit) { c.save(); c.translate(x, y); c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.fillStyle = lit ? '#ffd23f' : 'rgba(40,20,70,0.7)'; c.fill(); c.lineWidth = 2; c.strokeStyle = lit ? '#8a5a00' : '#14062b'; c.stroke(); c.restore(); }
  function drawHUD(c) {
    S.btn = {}; const p = P, o = O;
    PG.ui.text(c, 'YOU', 20, 20, { size: 16, align: 'left', color: '#4cc9f0', stroke: '#14062b' }); bar(c, 20, 32, 330, 20, p.hp / p.max, p.hp / p.max > 0.35 ? '#4ade80' : '#ff4d6d'); bar(c, 20, 58, 220, 10, p.stam / 100, p.stam < 8 ? '#ff9f1c' : '#ffd23f'); for (let i = 0; i < 3; i++) star(c, 266 + i * 30, 63, 12, i < p.stars);
    for (let i = 0; i < 3; i++) { c.fillStyle = i < p.downs ? '#ff4d6d' : 'rgba(255,255,255,0.2)'; c.beginPath(); c.arc(32 + i * 22, 84, 7, 0, TAU); c.fill(); }
    PG.ui.text(c, o.d.name.toUpperCase(), W - 20, 20, { size: 16, align: 'right', color: '#ff8fa3', stroke: '#14062b' }); bar(c, W - 350, 32, 330, 20, o.hp / o.max, o.hp / o.max > 0.35 ? '#ff9f1c' : '#ff4d6d'); for (let i = 0; i < 3; i++) { c.fillStyle = i < o.downs ? '#ff4d6d' : 'rgba(255,255,255,0.2)'; c.beginPath(); c.arc(W - 32 - i * 22, 66, 7, 0, TAU); c.fill(); }
    PG.ui.text(c, 'FIGHT ' + (o.i + 1) + '/6', W / 2, 24, { size: 16, color: '#fff', stroke: '#14062b' }); PG.ui.text(c, S.score.toLocaleString(), W / 2, 50, { size: 24, color: '#ffe066', stroke: '#3b2200' });
    const btns = [['dl', '< DODGE', 20, '#4aa8e8'], ['block', 'BLOCK', 150, '#7bc67b'], ['dr', 'DODGE >', 280, '#4aa8e8'], ['pl', 'LEFT (Z)', 530, '#ef8354'], ['pr', 'RIGHT (X)', 660, '#ef8354'], ['sp', 'SMASH', 800, '#ffd23f']];
    btns.forEach((b) => { const r = { x: b[2], y: 490, w: b[0] === 'sp' ? 140 : 120, h: 40, label: b[1], color: b[0] === 'sp' && P.stars < 1 ? '#7a6a3a' : b[3], size: 15 }; S.btn[b[0]] = r; PG.ui.button(game, c, r); });
    PG.ui.text(c, 'A / D dodge   S block   Z / X punch   SPACE star smash', W / 2, 470, { size: 12, color: 'rgba(255,255,255,0.6)' });
    if (O.st === 'tell' && O.atk && O.atk.s !== 'B') { const s = O.atk.s; PG.ui.text(c, s === 'L' ? '<<<' : s === 'R' ? '>>>' : '! ! !', W / 2 + (s === 'L' ? -170 : s === 'R' ? 170 : 0), 330, { size: 36, color: '#ffe066', stroke: '#3b2200', alpha: 0.5 + 0.5 * Math.sin(S.t * 30) }); }
    if (P.st === 'down') { const n = Math.min(10, Math.floor(P.cnt) + 1); PG.ui.text(c, String(n), W / 2, 240, { size: 120, color: '#ff6b6b', stroke: '#14062b' }); PG.ui.text(c, 'MASH to get up!  ' + P.rise + '/' + P.need, W / 2, 330, { size: 24, color: '#fff', stroke: '#14062b' }); bar(c, W / 2 - 150, 350, 300, 16, P.rise / P.need, '#4ade80'); }
    if (O.st === 'down') { const n = Math.min(10, Math.floor(O.cnt * 1.2) + 1); PG.ui.text(c, String(n), W / 2, 200, { size: 100, color: '#ffe066', stroke: '#14062b', alpha: 0.9 }); }
    for (const t of texts) PG.ui.text(c, t.s, t.x, t.y, { size: t.size, color: t.c, stroke: '#14062b', alpha: Math.max(0, 1 - t.t) });
    if (ann) { const k = Math.min(1, ann.t * 3, (ann.max - ann.t) * 8 + 0.2); PG.ui.text(c, ann.s, W / 2, 160, { size: ann.size, color: ann.c, stroke: '#14062b', shadow: 'rgba(0,0,0,0.5)', alpha: Math.max(0, k), scale: 0.8 + 0.2 * Math.max(0, k) }); }
    if (fight.intro > 0) { const k = Math.min(1, fight.intro * 2); c.fillStyle = 'rgba(10,3,24,' + 0.6 * k + ')'; c.fillRect(0, 100, W, 150); PG.ui.text(c, 'FIGHT ' + (o.i + 1), W / 2, 130, { size: 20, color: '#cdb4ff', alpha: k }); PG.ui.text(c, o.d.name.toUpperCase(), W / 2, 176, { size: 48, color: '#ffe066', stroke: '#3b2200', alpha: k }); PG.ui.text(c, o.d.bio, W / 2, 222, { size: 16, color: '#fff', alpha: k }); }
  }
  function drawResult(c) {
    const f = fight.over, k = clamp(f.t * 2, 0, 1); c.fillStyle = 'rgba(10,3,24,' + 0.65 * k + ')'; c.fillRect(0, 0, W, H); PG.ui.panel(c, W / 2 - 250, 70, 500, 360, { color: 'rgba(36,12,66,0.98)', stroke: f.win ? '#ffd23f' : '#ff5d73', lineWidth: 4 });
    PG.ui.text(c, f.win ? 'YOU WIN!' : 'YOU LOSE', W / 2, 122, { size: 54, color: f.win ? '#ffe066' : '#ff8fa3', stroke: '#14062b' });
    if (f.win) { PG.ui.text(c, 'Defeated ' + O.d.name, W / 2, 168, { size: 18, color: '#d9c8ff' }); PG.ui.text(c, 'KO bonus +500', W / 2, 214, { size: 20, color: '#fff' }); PG.ui.text(c, 'Speed bonus +' + f.tb, W / 2, 244, { size: 20, color: '#fff' }); PG.ui.text(c, fight.flawless ? 'FLAWLESS +600' : 'Flawless +0', W / 2, 274, { size: 20, color: fight.flawless ? '#9bf6a0' : '#8a7aa8' }); PG.ui.text(c, 'SCORE ' + S.score.toLocaleString() + (fight.newHi ? '  NEW BEST!' : ''), W / 2, 326, { size: 30, color: '#ffe066', stroke: '#3b2200' }); }
    else { PG.ui.text(c, 'Knocked out by ' + O.d.name + '.', W / 2, 170, { size: 18, color: '#d9c8ff' }); PG.ui.text(c, S.score.toLocaleString(), W / 2, 250, { size: 64, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, '"' + rankOf(S.score) + '"', W / 2, 308, { size: 26, color: '#9bf6a0', stroke: '#10331a' }); PG.ui.text(c, 'BEST ' + S.hi.toLocaleString(), W / 2, 346, { size: 16, color: '#ffe066' }); }
    if (f.t > 1.2) { const b = { x: W / 2 - 120, y: 366, w: 240, h: 50, label: f.win ? (O.i + 1 < FIGHTERS.length ? 'NEXT FIGHT' : 'FINISH') : 'CONTINUE', color: '#2fbf71', size: 24 }; S.btn.go = b; PG.ui.button(game, c, b); }
  }
  function drawTitle(c) {
    S.btn = {}; c.fillStyle = 'rgba(10,3,24,0.35)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'PILLOW FIGHT', W / 2 - 8, 92, { size: 92, color: '#ff8fb3', stroke: '#2d1b4e', shadow: 'rgba(0,0,0,0.5)', rotate: -0.03 + Math.sin(S.t * 1.3) * 0.01 });
    PG.ui.text(c, 'CLUB', W / 2 + 160, 164, { size: 80, color: '#ffe066', stroke: '#4a2a00', shadow: 'rgba(0,0,0,0.5)', rotate: 0.03 + Math.sin(S.t * 1.1) * 0.01 });
    const b = { x: W / 2 - 150, y: 440, w: 300, h: 60, label: 'ENTER THE RING', color: '#2fbf71', size: 26 }; S.btn.play = b; PG.ui.button(game, c, b); PG.ui.text(c, 'BEST ' + S.hi.toLocaleString(), W - 20, 24, { size: 16, align: 'right', color: '#ffe066', stroke: '#3b2200' });
  }
  function drawEnd(c, champ) {
    S.btn = {}; const k = clamp(S.endT * 2, 0, 1); c.fillStyle = 'rgba(10,3,24,' + 0.85 * k + ')'; c.fillRect(0, 0, W, H); PG.ui.panel(c, W / 2 - 260, 60, 520, 400, { color: 'rgba(36,12,66,0.98)', stroke: champ ? '#ffd23f' : '#ff5d73', lineWidth: 4 });
    PG.ui.text(c, champ ? 'CHAMPION!' : 'DOWN FOR THE COUNT', W / 2, 118, { size: champ ? 56 : 40, color: champ ? '#ffe066' : '#ff8fa3', stroke: '#14062b' }); PG.ui.text(c, champ ? 'Every pillow has been punched. The goose weeps glitter.' : 'Reached fight ' + (O.i + 1) + ' of 6.', W / 2, 158, { size: 15, color: '#d9c8ff' });
    PG.ui.text(c, S.score.toLocaleString(), W / 2, 236, { size: 70, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, '"' + rankOf(S.score) + '"', W / 2, 300, { size: 30, color: '#9bf6a0', stroke: '#10331a' }); PG.ui.text(c, 'BEST ' + S.hi.toLocaleString(), W / 2, 344, { size: 18, color: '#ffe066' });
    const b = { x: W / 2 - 120, y: 380, w: 240, h: 54, label: 'AGAIN!', color: '#2fbf71', size: 28 }; S.btn.again = b; PG.ui.button(game, c, b);
  }
  function drawUI(c) {
    if (S.mode === 'title') drawTitle(c); else if (S.mode === 'fight' && P) { drawHUD(c); if (fight.over) drawResult(c); } else if (S.mode === 'over') drawEnd(c, false); else if (S.mode === 'champ') drawEnd(c, true);
  }
  window.__pf = { S: S, P: () => P, O: () => O, fight: () => fight, setAuto: (v) => { S.auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
