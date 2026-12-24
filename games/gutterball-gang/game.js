/* GUTTERBALL GANG - PreGames
 * Arcade bowling with real 10-frame scoring and circle-physics pins, drawn in perspective.
 * Flow: 1) place the ball (mouse X / arrows, click or SPACE)  2) aim (mouse / arrows, click or SPACE)  3) stop the power meter (click or SPACE).
 * Curve: Q / E (or the HOOK buttons). Strike = your next ball is on FIRE (heavier). Beat 3 opponents on 3 nastier lanes.
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU, rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'gutterball-gang', title: 'Gutterball Gang', width: W, height: H, bg: '#1a0b33' });
  const audio = game.audio, input = game.input, fx = game.fx;

  /* ---------- constants ---------- */
  const LANE = 52.5, GUT = 68, PIN_Z = 1800, PIT_Z = 1885, BR = 11, PR = 6.5, D0 = 380, F = 1500, HOR = 96, EH = 115;
  const OPP = [
    { name: 'Granny Gertrude', short: 'GRANNY', strike: 0.07, spare: 0.34, avg: 0.5, col: '#ff9ff3', intro: ['"Back in my day, we bowled uphill."', 'Gertrude cracks her knuckles. Audibly.'], lane: 'Beginner Lane', oil: null, ducks: [], ramp: false },
    { name: 'Tony the Tortoise', short: 'TONY', strike: 0.17, spare: 0.5, avg: 0.62, col: '#7bd88f', intro: ['"I am not slow. I am... dramatic."', 'Tony arrives 40 minutes early. Still late.'], lane: 'Slick Lane', oil: [150, 1050], ducks: [], ramp: true },
    { name: 'Count Spareula', short: 'COUNT', strike: 0.28, spare: 0.64, avg: 0.7, col: '#c77dff', intro: ['"I vant to bowl... ze last frame."', 'The Count hates daylight and gutter balls.'], lane: 'Duck Pond Lane', oil: [150, 1150], ducks: [[-34, 820], [34, 1180], [-36, 1450]], ramp: false }
  ];
  const RANKS = [[0, 'Gutter Gremlin'], [300, 'Lane Lurker'], [500, 'Spare Sorcerer'], [700, 'Strike Hound'], [900, 'Pin Assassin'], [1100, 'Alley Legend'], [1300, 'Bowling Deity']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };
  const Q = {
    strike: ['STRIKE!', 'KABOOM!', 'PIN-ocalypse!', 'ALL OF THEM!', 'TIMBER!'], spare: ['SPARE!', 'Clean sweep!', 'Cleanup crew!'],
    gutter: ['Gutter ball. Classic.', 'The gutter calls. You answered.', 'Bertha chose violence... against the gutter.', 'Wah wah wahhh.'],
    few: ['The pins are unimpressed.', 'A gentle nudge.', 'The pins are laughing.'], mid: ['Solid.', 'Not bad!', 'Pins fall. Dignity stays.'],
    turkey: 'TURKEY! 3 strikes!', fire: 'Bertha is ON FIRE!'
  };
  const SONG = (function () {
    const ch = [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]], bass = [], arp = [], lead = [], r = PG.seeded(33), sc = [69, 72, 74, 76, 81];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 4 === 0 ? c[0] - 12 : i % 4 === 2 ? c[2] - 12 : 0); arp.push(i % 2 ? c[(i >> 1) % 3] + 12 : 0); lead.push(i % 4 === 3 && r() < 0.6 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 118, bass: bass, arp: arp, lead: lead, leadType: 'square', drums: 'k.h.s.h.k.hks.h.' };
  })();

  /* ---------- projection ---------- */
  const cam = { z: -120, x: 0, shake: 0 };
  function pj(x, z, y) { const d = z - cam.z + D0, s = F / d; return { x: W / 2 + (x - cam.x) * s, y: HOR + (EH - (y || 0)) * s, s: s }; }

  /* ---------- scoring ---------- */
  function frames(rolls) {
    const out = []; let i = 0, run = 0;
    for (let f = 0; f < 10; f++) {
      const fr = { r: [], t: null };
      if (f < 9) {
        if (rolls[i] === undefined) { out.push(fr); continue; }
        if (rolls[i] === 10) { fr.r = [10]; if (rolls[i + 1] !== undefined && rolls[i + 2] !== undefined) { run += 10 + rolls[i + 1] + rolls[i + 2]; fr.t = run; } i += 1; }
        else { fr.r.push(rolls[i]); if (rolls[i + 1] !== undefined) { fr.r.push(rolls[i + 1]); if (rolls[i] + rolls[i + 1] === 10) { if (rolls[i + 2] !== undefined) { run += 10 + rolls[i + 2]; fr.t = run; } } else { run += rolls[i] + rolls[i + 1]; fr.t = run; } } i += 2; }
      } else {
        for (let k = 0; k < 3; k++) if (rolls[i + k] !== undefined) fr.r.push(rolls[i + k]);
        const a = fr.r[0], b = fr.r[1], need = a === 10 || (a !== undefined && b !== undefined && a + b === 10) ? 3 : 2;
        if (fr.r.length >= need) { run += fr.r.reduce((x, y) => x + y, 0); fr.t = run; }
      }
      out.push(fr);
    }
    return out;
  }
  const total = (rolls) => { const fs = frames(rolls); let t = 0; fs.forEach((f) => { if (f.t !== null) t = f.t; }); return t; };
  function mark(fr, k, f) { const v = fr.r[k]; if (v === undefined) return ''; if (f < 9) { if (v === 10 && k === 0) return 'X'; if (k === 1 && fr.r[0] + v === 10) return '/'; return v === 0 ? '-' : String(v); } if (v === 10) return 'X'; if (k > 0 && fr.r[k - 1] !== 10 && fr.r[k - 1] + v === 10) return '/'; return v === 0 ? '-' : String(v); }
  function newPlayer() { return { rolls: [], f: 0, r: 0, n: 10, done: false, reset: false }; }
  function progress(p, k) {
    p.rolls.push(k); p.n -= k; p.reset = false; const f = p.f;
    if (f < 9) { if (p.n === 0 || p.r === 1) { p.f++; p.r = 0; p.n = 10; p.reset = true; } else p.r = 1; }
    else {
      const a = p.rolls[p.rolls.length - 1 - p.r];
      if (p.r === 0) { p.r = 1; if (p.n === 0) { p.n = 10; p.reset = true; } }
      else if (p.r === 1) { const first = p.rolls[p.rolls.length - 2]; if (first === 10 || first + k === 10) { p.r = 2; if (p.n === 0) { p.n = 10; p.reset = true; } } else p.done = true; }
      else p.done = true; void a;
    }
  }

  /* ---------- physics ---------- */
  const HOME = []; for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) HOME.push({ x: (i - row / 2) * 30.5, z: PIN_Z + row * 26.4 });
  let pins = [], ball = null, M = null;
  const LANECFG = () => OPP[M ? M.opp : 0];
  function makePins(stand) { pins = HOME.map((h, i) => ({ id: i, hx: h.x, hz: h.z, x: h.x, z: h.z, vx: 0, vz: 0, up: !!stand[i], fall: false, out: false, wob: 0, wobT: 0, ang: 0, side: 1, fallT: 0, shock: 0, vis: !!stand[i], sweep: 0 })); }
  function ballSim(b, dt, cfg, hitCb) {
    const gutter = b.gut;
    if (!gutter) {
      let grip = clamp((b.z - 250) / 1100, 0.15, 1.2);
      if (cfg.oil) { if (b.z > cfg.oil[0] && b.z < cfg.oil[1]) grip = 0; else if (b.z >= cfg.oil[1]) grip = 1.25; }
      b.vx += b.spin * 150 * grip * dt;
      if (cfg.ramp && !b.rampd && b.z > 700 && b.z < 800) { b.vz *= 1.28; b.rampd = true; b.boost = 1; }
      if (Math.abs(b.x) > LANE) { b.gut = true; b.vx = 0; b.x = Math.sign(b.x) * 60; if (hitCb) hitCb('gutter'); }
    }
    for (const d of cfg.ducks) { const dx = b.x - d[0], dz = b.z - d[1], dd = Math.hypot(dx, dz); if (dd < BR + 7 && dd > 0) { const nx = dx / dd, nz = dz / dd, vn = b.vx * nx + b.vz * nz; if (vn < 0) { b.vx -= 1.8 * vn * nx; b.vz -= 1.8 * vn * nz; b.x = d[0] + nx * (BR + 7); b.z = d[1] + nz * (BR + 7); if (hitCb) hitCb('duck', d); } } }
    b.x += b.vx * dt; b.z += b.vz * dt; b.rot += b.vz * dt / BR;
  }
  function previewPath(bx, ang, power, spin) {
    const cfg = LANECFG(), sp = 620 + power * 560, b = { x: bx, z: 0, vx: Math.sin(ang) * sp, vz: Math.cos(ang) * sp, spin: spin, gut: false, rot: 0 }, pts = [];
    for (let i = 0; i < 900 && b.z < PIN_Z - 20; i++) { ballSim(b, 1 / 120, cfg); if (i % 6 === 0) pts.push({ x: b.x, z: b.z }); }
    return pts;
  }
  function collide(a, b, ra, rb, ma, mb, e) {
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d >= ra + rb || d === 0) return -1;
    const nx = dx / d, nz = dz / d, pen = ra + rb - d, rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    return { nx: nx, nz: nz, pen: pen, rel: rel, e: e, ma: ma, mb: mb };
  }
  function resolve(a, b, c, mA, mB) {
    const tot = mA + mB; a.x -= c.nx * c.pen * mB / tot; a.z -= c.nz * c.pen * mB / tot; b.x += c.nx * c.pen * mA / tot; b.z += c.nz * c.pen * mA / tot;
    if (c.rel > 0) { const j = (1 + c.e) * c.rel / (1 / mA + 1 / mB); a.vx -= j / mA * c.nx; a.vz -= j / mA * c.nz; b.vx += j / mB * c.nx; b.vz += j / mB * c.nz; }
  }
  function knock(p, nx, nz, rel) { if (!p.fall) { p.fall = true; p.up = false; p.fallT = 0; p.side = (nx >= 0 ? 1 : -1) * (Math.random() < 0.15 ? -1 : 1); p.ang = Math.atan2(nx, nz); p.shock = 1.2; M.hitSfx = Math.min(1, (M.hitSfx || 0) + 0.4); M.knocked++; if (!M.firstHit) { M.firstHit = true; M.ts = 0.4; M.tsT = 0.9; } } }
  function physStep(dt) {
    const cfg = LANECFG();
    if (ball && ball.live) {
      ballSim(ball, dt, cfg, (k) => { if (k === 'gutter') { audio.sfx('thud', 0.7); M.gutterBall = true; } else if (k === 'duck') { audio.sfx('quack', 1 + Math.random() * 0.4); fx.shake(3); ptextW('QUACK!', ball.x, ball.z, '#ffe066'); } });
      if (ball.z > PIT_Z) { ball.live = false; }
      if (ball.live && !ball.gut) for (const p of pins) {
        if (p.out || p.z > PIT_Z) continue;
        const c = collide(ball, p, BR, PR, ball.m, 1.4, 0.5); if (c === -1) continue;
        if (!p.fall && c.rel * 1 < 22) { resolve(ball, p, c, ball.m, 1e4); p.vx = p.vz = 0; p.wob = 0.35; p.wobT = 0; audio.sfx('tick', 0.8); continue; }
        if (!p.fall) { knock(p, c.nx, c.nz, c.rel); } resolve(ball, p, c, ball.m, 1.4); M.impact = true;
        if (c.rel > 40) { audio.sfx('hit', 0.7 + Math.random() * 0.6); }
      }
    }
    for (let i = 0; i < pins.length; i++) {
      const p = pins[i]; if (p.out || !p.vis) continue;
      if (p.fall) { p.vx *= 1 - 1.4 * dt; p.vz *= 1 - 1.4 * dt; const sp = Math.hypot(p.vx, p.vz); if (sp < 6) { p.vx = p.vz = 0; } p.x += p.vx * dt; p.z += p.vz * dt; }
      for (const d of cfg.ducks) { const dx = p.x - d[0], dz = p.z - d[1], dd = Math.hypot(dx, dz); if (dd < PR + 7 && dd > 0 && p.fall) { const nx = dx / dd, nz = dz / dd, vn = p.vx * nx + p.vz * nz; if (vn < 0) { p.vx -= 1.6 * vn * nx; p.vz -= 1.6 * vn * nz; } } }
      if (Math.abs(p.x) > 58 || p.z > PIT_Z + 10 || p.z < 1700) { if (p.fall || Math.abs(p.x) > 58) { p.out = true; } }
      for (let j = i + 1; j < pins.length; j++) {
        const q = pins[j]; if (q.out || !q.vis) continue; if (!p.fall && !q.fall) continue;
        const c = collide(p, q, PR, PR, 1.4, 1.4, 0.55); if (c === -1) continue;
        const target = p.fall ? q : p; if (!target.fall && c.rel < 40) { resolve(p, q, c, p.fall ? 1.4 : 1e4, q.fall ? 1.4 : 1e4); if (!p.fall) p.vx = p.vz = 0; if (!q.fall) q.vx = q.vz = 0; continue; }
        if (!p.fall) knock(p, -c.nx, -c.nz, c.rel); if (!q.fall) knock(q, c.nx, c.nz, c.rel); resolve(p, q, c, 1.4, 1.4);
        if (c.rel > 50 && Math.random() < 0.3) audio.sfx('tick', 0.6 + Math.random() * 0.8);
      }
    }
  }
  const standingNow = () => pins.filter((p) => p.vis && !p.fall && !p.out).length;
  const moving = () => pins.some((p) => p.vis && !p.out && p.fall && (p.vx !== 0 || p.vz !== 0)) || (ball && ball.live);

  /* ---------- state ---------- */
  const S = { mode: 'title', t: 0, btn: {}, hi: PG.save.get('gg-hi', 0), runScore: 0, started: false, auto: /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : ''), msg: '', msgT: 0, msgCol: '#fff', botT: 0 };
  let parts = [], texts = [];
  function say(m, t, col) { S.msg = m; S.msgT = t || 1.8; S.msgCol = col || '#fff'; }
  function ptextW(str, x, z, col) { const q = pj(x, z, 25); texts.push({ str: str, x: q.x, y: q.y, col: col || '#fff', size: 28, t: 0 }); }
  function ptext(str, x, y, col, size) { texts.push({ str: str, x: x, y: y, col: col || '#fff', size: size || 28, t: 0 }); }
  function burst(x, y, o) { for (let i = 0; i < (o.n || 14); i++) { const a = rand(0, TAU), sp = rand(40, o.sp || 260); parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up || 0), g: o.g === undefined ? 400 : o.g, life: 0, max: rand(0.5, 1.1), col: pick(o.cols || ['#fff']), size: rand(3, o.size || 7), conf: !!o.conf }); } }

  function startRun() { S.runScore = 0; M = null; startMatch(0); if (!S.started) { S.started = true; game.report('start'); } audio.music.start(SONG); }
  function startMatch(i) { M = { opp: i, you: newPlayer(), cpu: newPlayer(), turn: 'you', phase: 'intro', pt: 0, bx: 0, tx: 0, power: 0, pdir: 1, spin: 0, ts: 1, tsT: 0, knocked: 0, fire: false, streak: 0, cpuT: 0, cpuMsg: '', result: null, lastKnock: 0, stand: new Array(10).fill(true) }; S.mode = 'play'; makePins(M.stand); cam.z = -120; ball = null; S.msgT = 0; }
  function beginYourRoll() { M.turn = 'you'; M.phase = 'pos'; M.bx = 0; M.tx = 0; M.spin = M.spin; M.power = 0; M.firstHit = false; M.knocked = 0; M.gutterBall = false; M.ts = 1; ball = null; if (M.you.reset || M.you.rolls.length === 0) { M.stand = new Array(10).fill(true); } makePins(M.stand); M.sweepT = 0; if (M.you.done) { return; } if (M.you.n === 10) M.stand = new Array(10).fill(true); makePins(M.stand); }
  function throwBall(power) {
    const sx = Math.sqrt(1), ang = Math.atan2(M.tx - M.bx, 1700), sp = 620 + power * 560, jit = power > 0.93 ? (Math.random() - 0.5) * 0.03 : 0;
    ball = { x: M.bx, z: 0, vx: Math.sin(ang + jit) * sp, vz: Math.cos(ang + jit) * sp, spin: M.spin, gut: false, live: true, rot: 0, m: M.fire ? 8.2 : 6.2, boost: 0, rampd: false }; void sx;
    M.phase = 'roll'; M.rollT = 0; M.firstHit = false; M.knocked = 0; M.impact = false; M.before = standingNow(); audio.sfx('whoosh', 0.8); rumble(true);
  }
  let rum = null;
  function rumble(on) {
    try {
      if (!on) { if (rum) { rum.g.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.05); const o = rum.o; setTimeout(() => { try { o.stop(); } catch (e) { /* */ } }, 300); rum = null; } return; }
      if (!audio.ctx || !audio.sfxGain || rum) return; const o = audio.ctx.createOscillator(), g = audio.ctx.createGain(), f = audio.ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = 48; f.type = 'lowpass'; f.frequency.value = 220; g.gain.value = 0.0001; o.connect(f); f.connect(g); g.connect(audio.sfxGain); o.start(); g.gain.setTargetAtTime(0.13, audio.ctx.currentTime, 0.1); rum = { o: o, g: g };
    } catch (e) { rum = null; }
  }
  function rollDone() {
    rumble(false); const k = M.before - standingNow(), p = M.you, first = p.n === 10 || (p.f === 9 && (p.n === 10)); const wasFirst = M.before === 10;
    // record which pins remain
    const rem = pins.map((q) => q.vis && !q.fall && !q.out); M.stand = rem.map((v, i) => M.stand[i] && v);
    progress(p, k); M.lastKnock = k; M.phase = 'result'; M.pt = 0; void first;
    const strike = wasFirst && k === 10, spare = !wasFirst && p.n === 0 || (!wasFirst && p.reset && k === M.before);
    let msg, col = '#fff';
    if (strike) { msg = pick(Q.strike); col = '#ffd23f'; M.streak++; M.fire = true; audio.sfx('win'); audio.sfx('chime', 12); fx.flash('#ffd23f', 0.35); fx.shake(10); burst(W / 2, 220, { n: 60, cols: ['#ffd23f', '#ff6b9d', '#4cc9f0', '#fff'], conf: true, up: 300, sp: 420 }); if (M.streak === 3) { say(Q.turkey, 2.5, '#ff9f1c'); } else say(msg, 2.2, col); }
    else if (spare) { msg = pick(Q.spare); col = '#7bf1a8'; M.streak = 0; M.fire = false; audio.sfx('powerup'); audio.sfx('chime', 7); fx.flash('#7bf1a8', 0.2); say(msg, 2, col); burst(W / 2, 260, { n: 30, cols: ['#7bf1a8', '#fff'], conf: true, up: 200 }); }
    else { M.streak = 0; M.fire = false; if (k === 0) { say(pick(Q.gutter), 2, '#ff8fa3'); audio.sfx('lose'); } else if (k <= 3) say(k + ' pin' + (k > 1 ? 's' : '') + '. ' + pick(Q.few), 2); else say(k + ' pins. ' + pick(Q.mid), 2); }
    M.resultCol = col;
  }
  function afterResult() {
    const p = M.you; M.sweepT = 0;
    if (p.done || (p.f > M.lastFrame && true)) { /* frame boundary handled below */ }
    // decide next: if player's frame finished (frame index advanced or match done) -> cpu turn
    const frameEnded = (p.f !== M.curFrame) || p.done;
    if (frameEnded) { M.turn = 'cpu'; M.phase = 'cpu'; M.cpuT = 0.8; M.cpuMsg = ''; M.cpuFrame = M.curFrame; } else beginYourRoll();
    sweepFx();
  }
  function sweepFx() { pins.forEach((q) => { if (q.fall && !q.out) q.sweep = 1; }); }
  function cpuRoll() {
    const o = OPP[M.opp], c = M.cpu; let n = c.n, k;
    if (n === 10) { if (Math.random() < o.strike) k = 10; else if (Math.random() < 0.06) k = 0; else k = Math.min(9, Math.round(10 * clamp(o.avg + rand(-0.28, 0.25), 0, 0.95))); }
    else { if (Math.random() < o.spare) k = n; else k = Math.floor(Math.random() * n); }
    const was = c.n; progress(c, k); M.cpuMsg = (k === 10 && was === 10) ? 'STRIKE!' : (k === was && was < 10) ? 'SPARE!' : (k === 0 ? 'gutter!' : String(k)); M.cpuMsgT = 1.1;
    audio.sfx(k === 10 ? 'win' : k === 0 ? 'lose' : 'hit', k === 10 ? 1 : 0.8 + k * 0.05);
    return k;
  }
  function endMatch() {
    const a = total(M.you.rolls), b = total(M.cpu.rolls), win = a >= b; M.phase = 'end'; M.endT = 0; M.result = { a: a, b: b, win: win, pts: a + (win ? 200 : 0) };
    S.runScore += M.result.pts; audio.music.stop(); audio.sfx(win ? 'win' : 'lose');
    if (S.runScore > S.hi) { S.hi = S.runScore; PG.save.set('gg-hi', S.hi); M.newHi = true; }
    if (!win || M.opp === 2) game.report('gameover', { score: S.runScore, best: S.hi, matches: M.opp + (win ? 1 : 0) });
  }

  /* ---------- update ---------- */
  function lockPress() { const p = input.pointer; if (!p.pressed) return input.pressed('Space', 'Enter'); for (const k in S.btn) if (PG.ui.hit(p.x, p.y, S.btn[k])) return false; return true; }
  function updatePlay(dt) {
    const m = M; m.pt += dt; m.msgT = 0;
    if (m.ts < 1) { m.tsT -= dt; if (m.tsT <= 0) m.ts = Math.min(1, m.ts + dt * 2); }
    const p = input.pointer;
    if (m.phase === 'intro') { cam.z = -120; if (m.pt > 2.6 || (m.pt > 0.6 && (input.confirm() || S.auto))) { m.curFrame = 0; beginYourRoll(); } return; }
    if (m.phase === 'pos') {
      cam.z += (-120 - cam.z) * Math.min(1, dt * 6);
      if (!S.auto) {
        const s0 = F / (0 - cam.z + D0); if (p.moved || p.down) m.bx = clamp((p.x - W / 2) / s0, -44, 44); m.bx = clamp(m.bx + input.axisX() * 60 * dt, -44, 44);
        m.curFrame = m.you.f; if (input.pressed('KeyQ')) setSpin(-1); if (input.pressed('KeyE')) setSpin(1);
        if (lockPress()) { m.phase = 'aim'; m.tx = clamp(m.bx * 0.4, -30, 30); audio.sfx('click', 1.2); }
      } else botAct(dt);
    } else if (m.phase === 'aim') {
      if (!S.auto) {
        const s1 = F / (PIN_Z - cam.z + D0); if (p.moved || (p.down && !p.touch)) m.tx = clamp((p.x - W / 2) / s1, -50, 50); m.tx = clamp(m.tx + input.axisX() * 40 * dt, -50, 50);
        if (input.pressed('KeyQ')) setSpin(-1); if (input.pressed('KeyE')) setSpin(1); if (input.pressed('Backspace', 'KeyB')) { m.phase = 'pos'; }
        if (lockPress()) { m.phase = 'power'; m.power = 0; m.pdir = 1; audio.sfx('click', 1.4); }
      } else botAct(dt);
    } else if (m.phase === 'power') {
      m.power += m.pdir * dt * 1.25; if (m.power >= 1) { m.power = 1; m.pdir = -1; } if (m.power <= 0) { m.power = 0; m.pdir = 1; }
      if (input.pressed('KeyQ')) setSpin(-1); if (input.pressed('KeyE')) setSpin(1);
      if (!S.auto) { if (lockPress()) throwBall(m.power); } else botAct(dt);
    } else if (m.phase === 'roll') {
      m.rollT += dt; const sdt = dt * m.ts, n = Math.max(1, Math.ceil(sdt / (1 / 240)));
      for (let i = 0; i < n; i++) physStep(sdt / n);
      for (const q of pins) { if (q.fall) q.fallT = Math.min(1, q.fallT + dt * 3); if (q.wob > 0) { q.wobT += dt * 22; q.wob = Math.max(0, q.wob - dt * 0.9); } q.shock = Math.max(0, q.shock - dt); }
      const tz = clamp(ball ? ball.z * 0.78 - 120 : cam.z, -120, 1180); cam.z += (tz - cam.z) * Math.min(1, dt * 5);
      if (ball && ball.boost > 0) ball.boost -= dt;
      if (ball && ball.live && Math.random() < 0.7 && M.fire) { const q = pj(ball.x, ball.z, 8); parts.push({ x: q.x + rand(-6, 6) * q.s * 0.3, y: q.y - 6 * q.s, vx: rand(-30, 30), vy: rand(-120, -30), g: -40, life: 0, max: rand(0.25, 0.5), col: pick(['#ffb703', '#ff6b00', '#ffd23f']), size: rand(4, 9) * q.s * 0.4 }); }
      if (M.hitSfx) M.hitSfx = Math.max(0, M.hitSfx - dt * 2);
      const settled = !ball.live && !pins.some((q) => q.vis && !q.out && q.fall && Math.hypot(q.vx, q.vz) > 4);
      if (ball && !ball.live && M.settleT === undefined) M.settleT = 0; if (M.settleT !== undefined) M.settleT += dt;
      if ((ball && !ball.live && settled && M.settleT > 0.9) || m.rollT > 9) { M.settleT = undefined; rollDone(); }
    } else if (m.phase === 'result') {
      cam.z += (-120 - cam.z) * Math.min(1, dt * (m.pt > 1.4 ? 3 : 0.3)); m.ts = 1;
      for (const q of pins) if (q.sweep) { q.sweep = Math.max(0, q.sweep - dt * 0.9); if (m.pt > 1.2) { q.z += 900 * dt * (1 - q.sweep + 0.1); } }
      if (m.pt > 2.3 || ((m.pt > 0.9) && (input.confirm() || S.auto))) { m.pt = 0; if (m.you.done) { finishYou(); } else afterResult(); }
    } else if (m.phase === 'cpu') {
      cam.z += (-120 - cam.z) * Math.min(1, dt * 4); m.cpuT -= dt; if (m.cpuMsgT > 0) m.cpuMsgT -= dt;
      if (m.cpuT <= 0) {
        const c = m.cpu, fBefore = c.f; if (!c.done) cpuRoll();
        const ended = c.done || c.f !== fBefore;
        if (ended) { m.cpuT = 1.3; m.phase = 'cpuEnd'; } else m.cpuT = 1.1;
      }
    } else if (m.phase === 'cpuEnd') {
      m.cpuT -= dt; if (m.cpuMsgT > 0) m.cpuMsgT -= dt;
      if (m.cpuT <= 0) { if (m.you.done && m.cpu.done) endMatch(); else { m.curFrame = m.you.f; makePinsFull(); beginYourRoll(); } }
    } else if (m.phase === 'end') { m.endT += dt; const b = S.btn; if (m.endT > 0.8 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, b.go || {}) || S.auto)) { audio.sfx('click'); if (m.result.win) { if (m.opp === 2) { S.mode = 'champ'; S.endT = 0; audio.music.start(SONG); } else { audio.music.start(SONG); startMatch(m.opp + 1); } } else { S.mode = 'over'; S.endT = 0; } } }
    if (S.msgT > 0) S.msgT -= dt;
  }
  function makePinsFull() { M.stand = new Array(10).fill(true); }
  function finishYou() { M.turn = 'cpu'; M.phase = 'cpu'; M.cpuT = 0.7; M.cpuFrame = M.curFrame; sweepFx(); if (M.cpu.done) { M.phase = 'cpuEnd'; M.cpuT = 0.3; } }
  function setSpin(d) { M.spinLv = clamp((M.spinLv || 0) + d, -2, 2); M.spin = M.spinLv * 0.5; audio.sfx('tick', 1 + M.spinLv * 0.1); }
  function botAct(dt) {
    S.botT -= dt; if (S.botT > 0) return; const m = M;
    if (m.phase === 'pos') { const st = m.stand.map((v, i) => v ? i : -1).filter((i) => i >= 0); m.spinLv = 0; m.spin = 0; m.bx = rand(-6, 6); const tgt = st.length ? HOME[st.reduce((a, b) => HOME[b].z < HOME[a].z ? b : a, st[0])] : HOME[0]; m.botT = tgt.x + (st.length === 10 ? 2 : 0); m.phase = 'aim'; m.tx = m.botT + rand(-5, 5); S.botT = 0.2; }
    else if (m.phase === 'aim') { m.phase = 'power'; m.power = 0; m.pdir = 1; S.botT = 0.2; }
    else if (m.phase === 'power') { if (m.power > 0.72 && m.power < 0.88) { throwBall(m.power); S.botT = 0.1; } }
  }
  function finishFrameNote() { }
  const scene = {
    enter() { }, update(dt) {
      S.t += dt; updateParts(dt);
      if (S.mode === 'title') { cam.z = -120 + Math.sin(S.t * 0.5) * 30; if (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.play || {}) || (S.auto && S.t > 0.3)) { audio.unlock(); audio.sfx('click'); startRun(); } }
      else if (S.mode === 'play') updatePlay(dt);
      else if (S.mode === 'over') { S.endT += dt; if (S.endT > 0.8 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.again || {}) || S.auto)) { audio.sfx('click'); startRun(); } }
      else if (S.mode === 'champ') { S.endT += dt; if (S.endT > 1 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.again || {}) || S.auto)) { audio.sfx('click'); startRun(); } }
    }, draw(c) { drawWorld(c); }, drawUI(c) { drawUI(c); }
  };
  function updateParts(dt) { for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.life > p.max) parts.splice(i, 1); } for (let i = texts.length - 1; i >= 0; i--) { texts[i].t += dt; texts[i].y -= 40 * dt; if (texts[i].t > 0.9) texts.splice(i, 1); } }

  /* ---------- drawing ---------- */
  function poly(c, pts) { c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)); c.closePath(); }
  function drawBackdrop(c) {
    let g = c.createLinearGradient(0, 0, 0, HOR + 60); g.addColorStop(0, '#12062a'); g.addColorStop(1, '#3a1366'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const t = S.t; for (let i = 0; i < 7; i++) { const x = 70 + i * 140 + Math.sin(t + i) * 6; c.fillStyle = 'rgba(255,255,255,0.05)'; c.beginPath(); c.moveTo(x - 6, 0); c.lineTo(x + 6, 0); c.lineTo(x + 60, HOR + 40); c.lineTo(x - 60, HOR + 40); c.fill(); }
    PG.ui.text(c, 'GUTTERBALL GANG', W / 2, 36 - cam.z * 0.01, { size: 30, color: '#ff4fd8', stroke: '#2a0a4a', shadow: 'rgba(255,79,216,0.7)', alpha: 0.55 + 0.25 * Math.sin(t * 3) });
    const bz = PIT_Z + 20, a = pj(-62, bz, 0), b = pj(62, bz, 0), a2 = pj(-62, bz, 120), b2 = pj(62, bz, 120);
    c.fillStyle = '#241046'; poly(c, [a2, b2, b, a]); c.fill(); c.fillStyle = '#0c0418'; const m1 = pj(-62, bz, 78), m2 = pj(62, bz, 78); poly(c, [m1, m2, b, a]); c.fill();
    c.strokeStyle = '#7a3dff'; c.lineWidth = 3; c.beginPath(); c.moveTo(a2.x, a2.y); c.lineTo(b2.x, b2.y); c.stroke();
    for (let i = 0; i < 5; i++) { const px = -48 + i * 24, p0 = pj(px, bz, 125), p1 = pj(px, bz, 78); c.strokeStyle = 'rgba(122,61,255,0.5)'; c.lineWidth = 2; c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.stroke(); }
  }
  function drawLane(c) {
    const cfg = LANECFG(), z0 = cam.z + 4, z1 = PIT_Z + 70;
    const side = (sx) => { const pts = [pj(sx * GUT, z0, 0), pj(sx * GUT, z1, 0), pj(sx * (GUT + 40), z1, 0), pj(sx * (GUT + 40), z0, 0)]; return pts; };
    // walls
    [-1, 1].forEach((sx) => { const a = pj(sx * (GUT + 3), z0, 0), b = pj(sx * (GUT + 3), z1, 0), a2 = pj(sx * (GUT + 3), z0, 110), b2 = pj(sx * (GUT + 3), z1, 110); const g = c.createLinearGradient(sx < 0 ? a.x : a.x, 0, sx < 0 ? b.x : b.x, 0); g.addColorStop(0, '#2a1255'); g.addColorStop(1, '#1a0b38'); c.fillStyle = g; poly(c, [a, b, b2, a2]); c.fill(); c.strokeStyle = sx < 0 ? '#00e5ff' : '#ff4fd8'; c.lineWidth = 4; c.globalAlpha = 0.9; const n1 = pj(sx * (GUT + 3), z0, 62), n2 = pj(sx * (GUT + 3), z1, 62); c.beginPath(); c.moveTo(n1.x, n1.y); c.lineTo(n2.x, n2.y); c.stroke(); c.globalAlpha = 1; });
    // gutters
    [-1, 1].forEach((sx) => { const a = pj(sx * LANE, z0, 0), b = pj(sx * LANE, z1, 0), a2 = pj(sx * GUT, z0, -4), b2 = pj(sx * GUT, z1, -4); c.fillStyle = '#0a0612'; poly(c, [a, b, b2, a2]); c.fill(); c.fillStyle = '#1b1230'; const ga = pj(sx * (LANE + 8), z0, -3), gb = pj(sx * (LANE + 8), z1, -3); poly(c, [a, b, gb, ga]); c.fill(); });
    // lane surface strips
    const N = 40; for (let i = 0; i < N; i++) {
      const za = z0 + (z1 - z0) * Math.pow(i / N, 1.8), zb = z0 + (z1 - z0) * Math.pow((i + 1) / N, 1.8), a = pj(-LANE, za, 0), b = pj(LANE, za, 0), d = pj(LANE, zb, 0), e = pj(-LANE, zb, 0), k = clamp((za) / 1900, 0, 1);
      c.fillStyle = PG.mix(i % 2 ? '#d9a35f' : '#d09a56', '#7a4a22', k * 0.55); poly(c, [a, b, d, e]); c.fill();
    }
    c.strokeStyle = 'rgba(110,60,20,0.35)'; c.lineWidth = 1; for (let i = -10; i <= 10; i++) { const x = i * LANE / 10, a = pj(x, z0, 0), b = pj(x, PIT_Z, 0); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
    // shine
    const sh = c.createLinearGradient(0, HOR, 0, H); sh.addColorStop(0, 'rgba(255,255,255,0.0)'); sh.addColorStop(0.6, 'rgba(255,240,200,0.10)'); sh.addColorStop(1, 'rgba(255,255,255,0.0)'); c.fillStyle = sh; poly(c, [pj(-LANE, z0, 0), pj(LANE, z0, 0), pj(LANE, PIT_Z, 0), pj(-LANE, PIT_Z, 0)]); c.fill();
    // arrows + dots
    c.fillStyle = 'rgba(70,35,10,0.8)'; for (let i = -3; i <= 3; i++) { const ax = i * 11, az = 420 + Math.abs(i) * -22 + 60, p0 = pj(ax, az + 36, 0), p1 = pj(ax - 4, az, 0), p2 = pj(ax + 4, az, 0); poly(c, [p0, p1, p2]); c.fill(); }
    for (let i = -3; i <= 3; i++) for (const dz of [150, 190]) { const q = pj(i * 11, dz, 0); c.beginPath(); c.arc(q.x, q.y, Math.max(1, 2.2 * q.s), 0, TAU); c.fill(); }
    // foul line
    if (z0 < 5) { c.strokeStyle = '#ff3b3b'; c.lineWidth = 3; const a = pj(-LANE, 0, 0), b = pj(LANE, 0, 0); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
    // oil
    if (cfg.oil) { const a = pj(-LANE, Math.max(cfg.oil[0], z0), 0), b = pj(LANE, Math.max(cfg.oil[0], z0), 0), d = pj(LANE, cfg.oil[1], 0), e = pj(-LANE, cfg.oil[1], 0); const og = c.createLinearGradient(0, d.y, 0, a.y); og.addColorStop(0, 'rgba(40,120,255,0.38)'); og.addColorStop(1, 'rgba(120,200,255,0.3)'); c.fillStyle = og; poly(c, [a, b, d, e]); c.fill(); c.strokeStyle = 'rgba(190,230,255,' + (0.45 + 0.2 * Math.sin(S.t * 3)) + ')'; c.lineWidth = 2; for (let i = 0; i < 5; i++) { const zz = cfg.oil[0] + ((S.t * 90 + i * 210) % (cfg.oil[1] - cfg.oil[0])), q1 = pj(-30 + i * 14, zz, 0), q2 = pj(-14 + i * 14, zz + 40, 0); if (zz > z0) { c.beginPath(); c.moveTo(q1.x, q1.y); c.lineTo(q2.x, q2.y); c.stroke(); } } }
    if (cfg.ramp) { const a = pj(-LANE + 4, 700, 0), b = pj(LANE - 4, 700, 0), d = pj(LANE - 4, 800, 0), e = pj(-LANE + 4, 800, 0); c.fillStyle = '#ffd23f'; poly(c, [a, b, d, e]); c.fill(); c.fillStyle = '#1a1a1a'; for (let i = 0; i < 4; i++) { const zz = 705 + i * 24, q1 = pj(-30, zz, 0), q2 = pj(0, zz + 14, 0), q3 = pj(30, zz, 0), q4 = pj(30, zz + 8, 0), q5 = pj(0, zz + 22, 0), q6 = pj(-30, zz + 8, 0); poly(c, [q1, q2, q3, q4, q5, q6]); c.fill(); } }
    // pit + pinsetter
    const pa = pj(-LANE, PIT_Z - 10, 0), pb = pj(LANE, PIT_Z - 10, 0), pc = pj(LANE + 10, PIT_Z + 70, 0), pd = pj(-LANE - 10, PIT_Z + 70, 0); c.fillStyle = '#05020c'; poly(c, [pa, pb, pc, pd]); c.fill();
    const sa = pj(-LANE - 14, PIT_Z + 25, 70), sb = pj(LANE + 14, PIT_Z + 25, 70), sc2 = pj(LANE + 14, PIT_Z + 25, 125), sd = pj(-LANE - 14, PIT_Z + 25, 125); c.fillStyle = '#3b2475'; poly(c, [sa, sb, sc2, sd]); c.fill(); c.strokeStyle = '#7a3dff'; c.lineWidth = 2; c.stroke();
    for (const d of cfg.ducks) drawDuck(c, d[0], d[1]);
  }
  function drawDuck(c, x, z) { const q = pj(x, z, 0), r = 9 * q.s; if (q.s <= 0 || q.s > 6) return; c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(q.x, q.y, r * 1.1, r * 0.35, 0, 0, TAU); c.fill(); c.lineWidth = Math.max(2, r * 0.12); c.strokeStyle = '#7a4a00'; const bob = Math.sin(S.t * 3 + x) * r * 0.05; c.fillStyle = '#ffd23f'; c.beginPath(); c.ellipse(q.x, q.y - r * 0.7 + bob, r * 0.95, r * 0.7, 0, 0, TAU); c.fill(); c.stroke(); c.beginPath(); c.arc(q.x, q.y - r * 1.5 + bob, r * 0.55, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#ff7a00'; c.beginPath(); c.ellipse(q.x, q.y - r * 1.4 + bob, r * 0.4, r * 0.18, 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#111'; c.beginPath(); c.arc(q.x - r * 0.2, q.y - r * 1.65 + bob, r * 0.09, 0, TAU); c.arc(q.x + r * 0.2, q.y - r * 1.65 + bob, r * 0.09, 0, TAU); c.fill(); }
  function drawPin(c, p) {
    const q = pj(p.x, p.z, 0), s = q.s; if (s <= 0 || s > 6 || q.y < 0 || q.y > H + 60) return;
    c.save(); c.translate(q.x, q.y);
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(0, 0, PR * s * 1.15, PR * s * 0.4, 0, 0, TAU); c.fill();
    let rot = 0, lift = 0; if (p.fall) { const k = p.fallT; rot = p.side * (1.45 * (1 - Math.pow(1 - k, 2))); if (k >= 1) rot = p.side * 1.5; lift = 0; if (p.fallT >= 1) { c.translate(0, -2 * s); } } else if (p.wob > 0) rot = Math.sin(p.wobT) * p.wob * 0.5;
    c.rotate(rot); c.scale(s, -s); const lw = Math.max(0.5, 1.6 / s) * 1.0; c.lineWidth = lw; c.lineJoin = 'round'; c.strokeStyle = '#2a1840';
    c.beginPath(); c.moveTo(-3.6, 0); c.bezierCurveTo(-5.5, 7, -6.4, 14, -4.4, 20); c.bezierCurveTo(-3, 24, -2.2, 26, -2.4, 29); c.bezierCurveTo(-5.2, 31, -4.6, 38, 0, 38); c.bezierCurveTo(4.6, 38, 5.2, 31, 2.4, 29); c.bezierCurveTo(2.2, 26, 3, 24, 4.4, 20); c.bezierCurveTo(6.4, 14, 5.5, 7, 3.6, 0); c.closePath();
    const g = c.createLinearGradient(-6, 0, 6, 0); g.addColorStop(0, '#d9d4e8'); g.addColorStop(0.35, '#ffffff'); g.addColorStop(1, '#b9b0d6'); c.fillStyle = g; c.fill(); c.stroke();
    c.fillStyle = '#e53946'; c.fillRect(-3.1, 26.2, 6.2, 1.5); c.fillRect(-2.9, 24, 5.8, 1.2);
    c.save(); c.scale(1, -1); const ey = -17; c.fillStyle = '#fff'; c.lineWidth = lw * 0.8; const sh = p.shock > 0 || p.fall; c.beginPath(); c.arc(-2, ey, sh ? 1.9 : 1.6, 0, TAU); c.arc(2, ey, sh ? 1.9 : 1.6, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#111'; const lx = ball && ball.live && !p.fall ? clamp((ball.x - p.x) * 0.03, -0.5, 0.5) : 0; c.beginPath(); c.arc(-2 + lx, ey, sh ? 0.45 : 0.8, 0, TAU); c.arc(2 + lx, ey, sh ? 0.45 : 0.8, 0, TAU); c.fill();
    c.strokeStyle = '#2a1840'; c.lineWidth = lw; c.beginPath(); if (sh || (ball && ball.live && Math.abs(ball.z - p.z) < 400)) { c.ellipse(0, -12, 1.2, 1.6, 0, 0, TAU); } else { c.arc(0, -11.2, 2, 0.2 * Math.PI, 0.8 * Math.PI); } c.stroke(); c.restore();
    c.restore();
  }
  function drawBall(c, b, x, z, idle) {
    const q = pj(x, z, 0), r = BR * q.s, rot = b ? b.rot : 0; if (q.s <= 0 || q.s > 6) return; c.save(); c.translate(q.x, q.y);
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(0, 0, r * 1.05, r * 0.35, 0, 0, TAU); c.fill();
    const fire = M && M.fire; if (fire) { const fg = c.createRadialGradient(0, -r, r * 0.3, 0, -r, r * 2.2); fg.addColorStop(0, 'rgba(255,200,60,0.55)'); fg.addColorStop(1, 'rgba(255,80,0,0)'); c.fillStyle = fg; c.beginPath(); c.arc(0, -r, r * 2.2, 0, TAU); c.fill(); }
    c.translate(0, -r); const g = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.1); g.addColorStop(0, fire ? '#ffb347' : '#9d7bff'); g.addColorStop(0.55, fire ? '#e8590c' : '#5b2fd6'); g.addColorStop(1, fire ? '#6b1f00' : '#1d0b52'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.lineWidth = Math.max(2, r * 0.07); c.strokeStyle = '#12052e'; c.stroke();
    c.save(); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip(); c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = r * 0.12; c.beginPath(); c.arc(0, r * 0.2 * Math.sin(rot), r * 0.9, rot, rot + 1.6); c.stroke(); if (!idle) { c.fillStyle = '#10062a'; for (let i = 0; i < 3; i++) { const a = rot * 1.0 + i * 0.5 + 0.5; c.beginPath(); c.arc(Math.cos(a) * r * 0.25, -r * 0.35 + Math.sin(a) * r * 0.2, r * 0.1, 0, TAU); c.fill(); } } c.restore();
    if (idle) { c.fillStyle = '#fff'; c.beginPath(); c.arc(-r * 0.3, -r * 0.1, r * 0.22, 0, TAU); c.arc(r * 0.3, -r * 0.1, r * 0.22, 0, TAU); c.fill(); c.fillStyle = '#111'; const lk = Math.sin(S.t * 1.7) * r * 0.06; c.beginPath(); c.arc(-r * 0.3 + lk, -r * 0.08, r * 0.1, 0, TAU); c.arc(r * 0.3 + lk, -r * 0.08, r * 0.1, 0, TAU); c.fill(); c.strokeStyle = '#12052e'; c.lineWidth = r * 0.09; c.beginPath(); c.moveTo(-r * 0.55, -r * 0.42); c.lineTo(-r * 0.08, -r * 0.3); c.moveTo(r * 0.55, -r * 0.42); c.lineTo(r * 0.08, -r * 0.3); c.stroke(); c.beginPath(); c.arc(0, r * 0.38, r * 0.2, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,0.65)'; c.beginPath(); c.ellipse(-r * 0.4, -r * 0.52, r * 0.2, r * 0.12, -0.6, 0, TAU); c.fill(); c.restore();
  }
  function drawWorld(c) {
    c.save(); if (cam.shake) c.translate(rand(-cam.shake, cam.shake), rand(-cam.shake, cam.shake));
    drawBackdrop(c);
    if (S.mode === 'title' && !M) { if (!pins.length) { M = { opp: 0, you: newPlayer(), cpu: newPlayer(), stand: new Array(10).fill(true), phase: 'title', spin: 0 }; makePins(M.stand); } }
    drawLane(c);
    const ents = []; for (const p of pins) { if (p.vis && !p.out) ents.push({ z: p.z, p: p }); } if (ball && M && (M.phase === 'roll' || M.phase === 'result') && ball.z < PIT_Z + 30) ents.push({ z: ball.z, b: true });
    ents.sort((a, b) => b.z - a.z); for (const e of ents) { if (e.p) drawPin(c, e.p); else drawBall(c, ball, ball.x, ball.z, false); }
    if (M && S.mode === 'play' && (M.phase === 'pos' || M.phase === 'aim' || M.phase === 'power')) {
      if (M.phase !== 'pos' || true) { const ang = Math.atan2(M.tx - M.bx, 1700), pw = M.phase === 'power' ? M.power : 0.8, pts = previewPath(M.bx, M.phase === 'pos' ? 0 : ang, pw, M.spin); if (M.phase !== 'pos') { c.fillStyle = '#fff'; pts.forEach((pt, i) => { const q = pj(pt.x, pt.z, 0); c.globalAlpha = 0.9 - i / pts.length * 0.55; c.beginPath(); c.arc(q.x, q.y, Math.max(2, 2.6 * q.s), 0, TAU); c.fill(); }); c.globalAlpha = 1; } }
      drawBall(c, null, M.bx, 0, true);
    }
    for (const p of parts) { const a = 1 - p.life / p.max; c.globalAlpha = Math.max(0, a); c.fillStyle = p.col; if (p.conf) c.fillRect(p.x, p.y, p.size, p.size * 0.6); else { c.beginPath(); c.arc(p.x, p.y, p.size * (0.4 + a * 0.6), 0, TAU); c.fill(); } } c.globalAlpha = 1;
    c.restore();
  }

  /* ---------- UI ---------- */
  function drawScore(c) {
    const x0 = 10, y0 = 8, wcell = 66, nameW = 96, rows = [[M.you, 'YOU', '#ffd23f'], [M.cpu, OPP[M.opp].short, OPP[M.opp].col]];
    PG.ui.panel(c, x0, y0, nameW + wcell * 10 + 66, 74, { color: 'rgba(14,6,34,0.86)', stroke: '#7a3dff', lineWidth: 3 });
    rows.forEach((r, ri) => {
      const y = y0 + 6 + ri * 33, fs = frames(r[0].rolls); PG.ui.text(c, r[1], x0 + 12, y + 14, { size: 14, align: 'left', color: r[2], stroke: '#12052e' });
      for (let f = 0; f < 10; f++) {
        const x = x0 + nameW + f * wcell, cur = ri === 0 ? (M.turn === 'you' && r[0].f === f && !r[0].done) : (M.turn === 'cpu' && r[0].f === f && !r[0].done);
        c.fillStyle = cur ? 'rgba(255,210,63,0.22)' : 'rgba(255,255,255,0.06)'; c.fillRect(x + 1, y, wcell - 2, 30); c.strokeStyle = cur ? '#ffd23f' : 'rgba(180,150,255,0.5)'; c.lineWidth = cur ? 2 : 1; c.strokeRect(x + 1, y, wcell - 2, 30);
        const n = f === 9 ? 3 : 2; for (let k = 0; k < n; k++) { const mk = mark(fs[f], k, f); if (mk) PG.ui.text(c, mk, x + wcell - 11 - (n - 1 - k) * 15, y + 8, { size: 12, color: mk === 'X' || mk === '/' ? '#ffd23f' : '#fff' }); }
        if (fs[f].t !== null) PG.ui.text(c, String(fs[f].t), x + wcell / 2 - 6, y + 21, { size: 14, color: '#fff' });
      }
      PG.ui.text(c, String(total(r[0].rolls)), x0 + nameW + wcell * 10 + 33, y + 15, { size: 22, color: r[2], stroke: '#12052e' });
    });
  }
  function drawHUD(c) {
    S.btn = {}; drawScore(c); const o = OPP[M.opp];
    PG.ui.text(c, 'MATCH ' + (M.opp + 1) + '/3 - ' + o.lane, W - 12, 96, { size: 14, align: 'right', color: '#cdb4ff', stroke: '#12052e' });
    PG.ui.text(c, 'RUN ' + (S.runScore + total(M.you.rolls)).toLocaleString(), 12, 96, { size: 14, align: 'left', color: '#ffe066', stroke: '#12052e' });
    if (M.phase === 'pos' || M.phase === 'aim' || M.phase === 'power') {
      const msg = M.phase === 'pos' ? 'Move the ball. Click / SPACE to lock.' : M.phase === 'aim' ? 'Aim with mouse or arrows. Click / SPACE to lock.' : 'Stop the meter in the green! Click / SPACE.'; PG.ui.text(c, msg, W / 2, 500, { size: 18, color: '#fff', stroke: '#12052e' });
      const lv = M.spinLv || 0, b1 = { x: 20, y: 470, w: 74, h: 36, label: '< HOOK', color: '#4aa8e8', size: 14 }, b2 = { x: 190, y: 470, w: 74, h: 36, label: 'HOOK >', color: '#4aa8e8', size: 14 }; S.btn.hl = b1; S.btn.hr = b2; PG.ui.button(game, c, b1); PG.ui.button(game, c, b2);
      PG.ui.text(c, lv === 0 ? 'STRAIGHT' : (lv < 0 ? 'LEFT x' : 'RIGHT x') + Math.abs(lv), 142, 488, { size: 14, color: '#ffe066', stroke: '#12052e' }); PG.ui.text(c, 'Curve: Q / E', 142, 510, { size: 12, color: '#cdb4ff' });
      if (PG.ui.clicked(game, b1)) setSpin(-1); if (PG.ui.clicked(game, b2)) setSpin(1);
      if (M.fire) PG.ui.text(c, 'ON FIRE: heavier ball!', W / 2, 470, { size: 18, color: '#ff9f1c', stroke: '#4a1a00', scale: 1 + Math.sin(S.t * 8) * 0.05 });
    }
    if (M.phase === 'power') { const x = W - 70, y = 150, h = 300; c.fillStyle = 'rgba(14,6,34,0.85)'; PG.ui.roundRect(c, x - 20, y - 12, 40, h + 24, 10); c.fill(); c.strokeStyle = '#7a3dff'; c.lineWidth = 3; c.stroke(); const g = c.createLinearGradient(0, y + h, 0, y); g.addColorStop(0, '#e63946'); g.addColorStop(0.5, '#ffd23f'); g.addColorStop(0.72, '#4ade80'); g.addColorStop(0.9, '#4ade80'); g.addColorStop(1, '#ff7a00'); c.fillStyle = g; c.fillRect(x - 12, y, 24, h); const my = y + h - M.power * h; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x - 20, my); c.lineTo(x - 28, my - 9); c.lineTo(x - 28, my + 9); c.fill(); c.fillRect(x - 14, my - 3, 28, 6); PG.ui.text(c, 'POWER', x, y - 26, { size: 13, color: '#cdb4ff' }); }
    if (M.phase === 'roll' || M.phase === 'result') { if (S.msgT > 0) PG.ui.text(c, S.msg, W / 2, 210, { size: S.msg.length <= 14 ? 64 : 30, color: S.msgCol, stroke: '#1a0b33', shadow: 'rgba(0,0,0,0.5)', scale: 1 + Math.max(0, 0.3 - M.pt) * 1.5, rotate: Math.sin(S.t * 6) * 0.02 }); }
    if (M.phase === 'cpu' || M.phase === 'cpuEnd') { PG.ui.panel(c, W / 2 - 190, 150, 380, 120, { color: 'rgba(14,6,34,0.9)', stroke: OPP[M.opp].col, lineWidth: 4 }); PG.ui.text(c, OPP[M.opp].name + ' bowls...', W / 2, 180, { size: 20, color: OPP[M.opp].col, stroke: '#12052e' }); if (M.cpuMsg) PG.ui.text(c, M.cpuMsg, W / 2, 232, { size: 54, color: M.cpuMsg === 'STRIKE!' ? '#ffd23f' : M.cpuMsg === 'SPARE!' ? '#7bf1a8' : '#fff', stroke: '#12052e', scale: 1 + Math.max(0, M.cpuMsgT - 0.9) * 2 }); }
    if (M.phase === 'intro') { const o2 = OPP[M.opp]; c.fillStyle = 'rgba(10,3,24,0.7)'; c.fillRect(0, 120, W, 260); PG.ui.text(c, 'MATCH ' + (M.opp + 1), W / 2, 160, { size: 22, color: '#cdb4ff' }); PG.ui.text(c, 'YOU  vs  ' + o2.name.toUpperCase(), W / 2, 214, { size: 44, color: o2.col, stroke: '#12052e' }); PG.ui.text(c, o2.lane + (o2.oil ? '  -  oil slick: no hook in the oil!' : '') + (o2.ramp ? '  -  speed ramp' : '') + (o2.ducks.length ? '  -  rubber duck bumpers' : ''), W / 2, 270, { size: 16, color: '#fff' }); PG.ui.text(c, o2.intro[M.opp % 2], W / 2, 320, { size: 18, color: '#ffe066' }); PG.ui.text(c, 'Click / SPACE to start', W / 2, 360, { size: 14, color: '#cdb4ff' }); }
    for (const t of texts) PG.ui.text(c, t.str, t.x, t.y, { size: t.size, color: t.col, stroke: '#12052e', alpha: Math.max(0, 1 - t.t / 0.9) });
  }
  function drawEndPanel(c) {
    const m = M, r = m.result, k = clamp(m.endT * 2, 0, 1); c.fillStyle = 'rgba(8,2,20,' + 0.72 * k + ')'; c.fillRect(0, 0, W, H); const o = OPP[m.opp];
    PG.ui.panel(c, W / 2 - 250, 90, 500, 330, { color: 'rgba(20,8,48,0.97)', stroke: r.win ? '#ffd23f' : '#ff5d73', lineWidth: 4 });
    PG.ui.text(c, r.win ? 'YOU WIN!' : 'YOU LOSE', W / 2, 140, { size: 52, color: r.win ? '#ffe066' : '#ff8fa3', stroke: '#12052e' });
    PG.ui.text(c, 'YOU ' + r.a + '   -   ' + r.b + ' ' + o.short, W / 2, 200, { size: 32, color: '#fff' });
    PG.ui.text(c, r.win ? (m.opp === 2 ? 'The Count crumbles into a pile of pins.' : o.name + ' demands a rematch. She will not get one.') : o.name + ' does a victory lap. Awkwardly.', W / 2, 244, { size: 15, color: '#cdb4ff' });
    PG.ui.text(c, '+' + r.pts + ' pts' + (r.win ? ' (incl. 200 win bonus)' : ''), W / 2, 286, { size: 24, color: '#9bf6a0', stroke: '#0e3a1a' });
    PG.ui.text(c, 'RUN SCORE ' + S.runScore.toLocaleString() + (m.newHi ? '   NEW BEST!' : ''), W / 2, 326, { size: 22, color: '#ffe066' });
    const b = { x: W / 2 - 120, y: 354, w: 240, h: 50, label: r.win ? (m.opp === 2 ? 'FINISH' : 'NEXT MATCH') : 'CONTINUE', color: '#2fbf71', size: 22 }; S.btn.go = b; PG.ui.button(game, c, b);
  }
  function drawTitle(c) {
    S.btn = {}; c.fillStyle = 'rgba(10,3,24,0.35)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'GUTTERBALL', W / 2 - 6, 140, { size: 96, color: '#ffd23f', stroke: '#7a2e00', shadow: 'rgba(0,0,0,0.45)', rotate: -0.03 + Math.sin(S.t * 1.3) * 0.01 });
    PG.ui.text(c, 'GANG', W / 2 + 120, 220, { size: 96, color: '#ff4fd8', stroke: '#3d0a52', shadow: 'rgba(0,0,0,0.45)', rotate: 0.03 + Math.sin(S.t * 1.1) * 0.01 });
    PG.ui.text(c, 'Real bowling. Fake dignity.', W / 2, 282, { size: 22, color: '#fff', stroke: '#12052e' });
    const b = { x: W / 2 - 150, y: 316, w: 300, h: 64, label: 'ROLL!', color: '#2fbf71', size: 32 }; S.btn.play = b; PG.ui.button(game, c, b);
    PG.ui.text(c, 'Beat Granny Gertrude, Tony the Tortoise and Count Spareula.   BEST ' + S.hi.toLocaleString(), W / 2, 420, { size: 16, color: '#cdb4ff', stroke: '#12052e' });
    PG.ui.text(c, 'Mouse / touch or SPACE + arrows.  Q / E = hook', W / 2, 446, { size: 15, color: '#fff', stroke: '#12052e' });
  }
  function drawOver(c) {
    S.btn = {}; const k = clamp(S.endT * 2, 0, 1); c.fillStyle = 'rgba(8,2,20,' + 0.85 * k + ')'; c.fillRect(0, 0, W, H);
    PG.ui.panel(c, W / 2 - 250, 60, 500, 400, { color: 'rgba(20,8,48,0.97)', stroke: '#ff5d73', lineWidth: 4 });
    PG.ui.text(c, 'ELIMINATED', W / 2, 114, { size: 50, color: '#ff8fa3', stroke: '#12052e' }); PG.ui.text(c, 'Lost to ' + OPP[M.opp].name + ' in match ' + (M.opp + 1) + '.', W / 2, 156, { size: 16, color: '#cdb4ff' });
    PG.ui.text(c, S.runScore.toLocaleString(), W / 2, 228, { size: 70, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, '"' + rankOf(S.runScore) + '"', W / 2, 292, { size: 28, color: '#9bf6a0', stroke: '#10331a' });
    PG.ui.text(c, 'BEST ' + S.hi.toLocaleString(), W / 2, 340, { size: 20, color: '#ffe066' }); const b = { x: W / 2 - 120, y: 380, w: 240, h: 54, label: 'AGAIN!', color: '#2fbf71', size: 28 }; S.btn.again = b; PG.ui.button(game, c, b);
  }
  function drawChamp(c) {
    S.btn = {}; const k = clamp(S.endT * 2, 0, 1); c.fillStyle = 'rgba(8,2,20,' + 0.85 * k + ')'; c.fillRect(0, 0, W, H);
    PG.ui.panel(c, W / 2 - 260, 50, 520, 420, { color: 'rgba(20,8,48,0.97)', stroke: '#ffd23f', lineWidth: 4 });
    PG.ui.text(c, 'TOURNAMENT CHAMPION!', W / 2, 106, { size: 42, color: '#ffe066', stroke: '#6b3a00' }); PG.ui.text(c, 'Gertrude, Tony and the Count are all gutter-dwellers now.', W / 2, 148, { size: 15, color: '#cdb4ff' });
    PG.ui.text(c, S.runScore.toLocaleString(), W / 2, 232, { size: 74, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, '"' + rankOf(S.runScore) + '"', W / 2, 300, { size: 32, color: '#9bf6a0', stroke: '#10331a' });
    PG.ui.text(c, 'BEST ' + S.hi.toLocaleString(), W / 2, 346, { size: 20, color: '#ffe066' }); const b = { x: W / 2 - 120, y: 392, w: 240, h: 54, label: 'PLAY AGAIN', color: '#2fbf71', size: 26 }; S.btn.again = b; PG.ui.button(game, c, b);
  }
  function drawUI(c) {
    if (S.mode === 'title') drawTitle(c); else if (S.mode === 'play' && M) { drawHUD(c); if (M.phase === 'end') drawEndPanel(c); } else if (S.mode === 'over') drawOver(c); else if (S.mode === 'champ') drawChamp(c);
  }
  window.__gg = { S: S, M: () => M, setAuto: (v) => { S.auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
