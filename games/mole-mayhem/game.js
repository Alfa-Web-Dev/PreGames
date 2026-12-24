/* MOLE MAYHEM - PreGames
 * Whack-a-mole with attitude. Gardener Gladys defends her carrots on a perspective lawn.
 * Mouse/touch: click or tap a mole.  Keyboard: arrows move the cursor, SPACE / Z / ENTER whacks.
 * Rules: moles that stay up steal a carrot. Bomb moles and Granny = DON'T whack. Golden mole = power-up. Every 5th wave: the Mole King.
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'mole-mayhem', title: 'Mole Mayhem', width: W, height: H, bg: '#2c7a2f' });
  const audio = game.audio, input = game.input, fx = game.fx;

  const VPY = 176;
  const ROWS = [{ y: 246, s: 0.5 }, { y: 312, s: 0.66 }, { y: 392, s: 0.86 }, { y: 486, s: 1.1 }];
  const COLS = 5, SP = 156;
  const RANKS = [[0, 'Dirt Dabbler'], [3000, 'Mallet Apprentice'], [8000, 'Gopher Grinder'], [16000, 'Mole Menace'], [30000, 'Whack Wizard'], [50000, 'Garden Guardian'], [80000, 'Moleocalypse Survivor']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };
  const BONK = ['BONK!', 'WHAM!', 'THWACK!', 'BOINK!', 'SMACK!', 'KABONK!'];
  const SONG = (function () {
    const ch = [[48, 52, 55], [53, 57, 60], [55, 59, 62], [48, 52, 55]];
    const bass = [], arp = [], lead = [], r = PG.seeded(5), sc = [72, 74, 76, 79, 81];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 4 === 0 ? c[0] - 12 : i % 4 === 2 ? c[2] - 12 : 0); arp.push(i % 2 ? c[(i >> 1) % 3] + 12 : 0); lead.push(i % 2 === 0 && r() < 0.55 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 132, bass: bass, arp: arp, lead: lead, leadType: 'square', drums: 'k.h.s.h.k.hks.h.' };
  })();
  const SONG_BOSS = (function () {
    const ch = [[45, 48, 52], [41, 45, 48], [43, 47, 50], [40, 44, 47]];
    const bass = [], arp = [], lead = [], r = PG.seeded(9), sc = [69, 72, 74, 76];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 2 === 0 ? c[0] - 12 : 0); arp.push(c[i % 3] + 12); lead.push(i % 4 === 0 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 156, bass: bass, arp: arp, lead: lead, leadType: 'sawtooth', drums: 'k.hhs.hhk.hhskhh' };
  })();

  const holes = []; ROWS.forEach((R, ri) => { for (let c = 0; c < COLS; c++) holes.push({ x: W / 2 + (c - (COLS - 1) / 2) * SP * R.s, y: R.y, s: R.s, ri: ri, ci: c, mole: null, dirt: 0 }); });
  const S = { mode: 'title', t: 0, score: 0, hi: PG.save.get('mm-hi', 0), lives: 5, wave: 1, combo: 0, maxCombo: 0, mult: 1, whacks: 0, misses: 0, golds: 0, spawned: 0, quota: 0, spawnT: 1, state: 'banner', stateT: 0, lost: 0, btn: {}, msg: '', msgT: 0, power: null, powerT: 0, endT: 0, newHi: false, cur: 17, slow: 0, boss: null, lostWave: 0, hits: 0, kings: 0, whackAnim: 0, mx: W / 2, my: 380, shakeV: 0, dirtSplats: [] };
  let parts = [], texts = [], auto = /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : ''), botT = 0;
  const mallet = { x: W / 2, y: 380, swing: 0, vis: false };

  function say(m, t, col) { S.msg = m; S.msgT = t || 1.4; S.msgCol = col || '#fff'; }
  function ptext(str, x, y, col, size) { texts.push({ str: str, x: x, y: y, col: col || '#fff', size: size || 26, t: 0, max: 0.9 }); }
  function puff(x, y, o) { const n = o.count || 8, cols = Array.isArray(o.color) ? o.color : [o.color || '#fff']; for (let i = 0; i < n; i++) { const a = rand(-Math.PI, 0) + (o.all ? rand(0, Math.PI) : 0), sp = rand((o.speed || 200) * 0.3, o.speed || 200); if (parts.length > 400) parts.shift(); parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, max: rand(0.4, 0.9), s: o.size || 4, c: pick(cols), g: o.g === undefined ? 700 : o.g }); } }
  const waveParams = (w) => ({ n: 9 + w * 3, interval: Math.max(0.36, 1.05 - 0.06 * w), up: Math.max(0.7, 1.7 - 0.07 * w), conc: Math.min(6, 2 + Math.floor(w / 2)), boss: w % 5 === 0 });

  /* ------------------------------------------------ flow */
  function newGame() {
    S.score = 0; S.lives = 5; S.wave = 1; S.combo = 0; S.maxCombo = 0; S.whacks = 0; S.misses = 0; S.golds = 0; S.hits = 0; S.kings = 0; S.newHi = false; S.power = null; S.slow = 0; S.dirtSplats = [];
    holes.forEach((h) => { h.mole = null; }); audio.unlock(); audio.music.start(SONG); game.report('start'); startWave();
  }
  function startWave() {
    const p = waveParams(S.wave); S.mode = 'play'; S.state = 'banner'; S.stateT = 2.2; S.spawned = 0; S.quota = p.n; S.lostWave = 0; S.boss = null; S.spawnT = 1.2;
    say(p.boss ? 'WAVE ' + S.wave + ': THE MOLE KING!' : 'WAVE ' + S.wave, 2, p.boss ? '#ff6b6b' : '#ffe066'); audio.sfx(p.boss ? 'honk' : 'chime', p.boss ? 0.6 : 8); if (p.boss) audio.music.start(SONG_BOSS); else audio.music.start(SONG);
  }
  function gameOver() { S.mode = 'over'; S.endT = 0; audio.music.stop(); audio.sfx('lose'); S.newHi = S.score > S.hi; if (S.newHi) { S.hi = S.score; PG.save.set('mm-hi', S.hi); } game.report('gameover', { score: S.score, best: S.hi, wave: S.wave }); }
  function loseCarrot(h) {
    S.lives--; S.lostWave++; S.combo = 0; S.mult = 1; fx.shake(8); fx.flash('#ff6b00', 0.2); audio.sfx('hurt'); ptext('-1 CARROT!', h.x, h.y - 90 * h.s, '#ffa94d', 28);
    if (S.lives <= 0) { S.lives = 0; S.mode = 'dying'; S.endT = 0; }
  }

  function pickType(w) {
    const opts = [['normal', 60]]; if (w >= 2) opts.push(['helmet', 16]); if (w >= 3) { opts.push(['golden', 4]); opts.push(['bomb', 10]); } if (w >= 4) opts.push(['granny', 8]); if (w >= 6) opts.push(['sneaky', 12]);
    let tot = 0; opts.forEach((o) => { tot += o[1]; }); let r = Math.random() * tot; for (const o of opts) { r -= o[1]; if (r <= 0) return o[0]; } return 'normal';
  }
  function spawnMole(type, hole) {
    const p = waveParams(S.wave); const up = p.up * (type === 'sneaky' ? 0.55 : type === 'golden' ? 0.8 : 1) * (1 + (S.slow > 0 ? 0.6 : 0));
    hole.mole = { type: type, h: 0, state: 'rise', t: 0, up: up, hp: type === 'helmet' ? 2 : 1, hitT: 0, blink: rand(1, 3), seed: Math.random() * 9, king: false, stole: false, sx: 0 };
    audio.sfx(type === 'bomb' ? 'tick' : 'pop', 0.8 + Math.random() * 0.5);
  }
  function freeHoles() { return holes.filter((h) => !h.mole); }
  function moleCount() { return holes.filter((h) => h.mole && !h.mole.king).length; }

  /* ------------------------------------------------ whack */
  function moleHit(h, px, py) {
    const m = h.mole; if (!m) return false; const hh = m.state === 'hit' ? 0.7 : m.h; if (hh < 0.3 || m.state === 'fall' && m.h < 0.4) return false; if (m.state === 'hit') return false;
    const s = h.s * (m.king ? 1.7 : 1), cy = h.y + (1 - m.h) * 70 * s - 34 * s, rx = 48 * s, ry = 54 * s;
    return ((px - h.x) / rx) ** 2 + ((py - cy) / ry) ** 2 <= 1;
  }
  function whack(px, py) {
    if (S.mode !== 'play') return; mallet.x = px; mallet.y = py; mallet.swing = 1; S.whackAnim = 1; audio.sfx('whoosh', 1.4);
    const sorted = holes.slice().sort((a, b) => b.ri - a.ri); let hitAny = false;
    const mega = S.power === 'mega';
    if (mega) { const r = 130; for (const h of sorted) if (h.mole && Math.hypot(h.x - px, h.y - py) < r * h.s + 40 && h.mole.state !== 'hit' && h.mole.h > 0.2) { hit(h); hitAny = true; } puff(px, py, { count: 16, color: ['#6b4a2a', '#8a6a3a', '#fff'], speed: 380, size: 5, all: true }); }
    else for (const h of sorted) if (moleHit(h, px, py)) { hit(h); hitAny = true; break; }
    if (!hitAny) { S.misses++; S.combo = Math.max(0, S.combo - 0); if (S.combo > 0) { S.combo = 0; S.mult = 1; } puff(px, py, { count: 8, color: ['#6b4a2a', '#8a6a3a'], speed: 220, size: 4, all: true }); audio.sfx('thud', 1.2); ptext('miss', px, py - 20, '#d9e8d0', 16); const hh = nearestHole(px, py); if (hh) hh.dirt = 1; fx.shake(2); }
  }
  function nearestHole(px, py) { let b = null, bd = 1e9; for (const h of holes) { const d = Math.hypot(h.x - px, (h.y - py) * 1.5); if (d < bd) { bd = d; b = h; } } return bd < 110 ? b : null; }
  function hit(h) {
    const m = h.mole, p = waveParams(S.wave), px = h.x, py = h.y - 60 * h.s; S.hits++; fx.shake(m.king ? 9 : 4); audio.sfx('hit', 0.9 + Math.random() * 0.3);
    puff(px, h.y, { count: 14, color: ['#6b4a2a', '#8a6a3a', '#b08850'], speed: 330, size: 5, all: true }); h.dirt = 1;
    ptext(pick(BONK), px, py - 40 * h.s, '#fff', 30 + h.s * 8); game.hitstop && game.hitstop(0.05);
    if (m.type === 'bomb') { m.state = 'hit'; m.hitT = 0; m.boom = true; S.combo = 0; S.mult = 1; fx.shake(16); fx.flash('#ffb703', 0.4); audio.sfx('explode'); puff(px, py, { count: 40, color: ['#ffb703', '#ff6b00', '#333'], speed: 500, size: 6, all: true }); ptext('BOOM!', px, py - 70, '#ffb703', 44); loseCarrot(h); say('Bomb moles bite back.', 1.4, '#ffb703'); return; }
    if (m.type === 'granny') { m.state = 'hit'; m.hitT = 0; S.combo = 0; S.mult = 1; S.score = Math.max(0, S.score - 200); audio.sfx('honk', 1.4); ptext('GRANNY!!  -200', px, py - 70, '#ff8a8a', 30); loseCarrot(h); say('You whacked Granny. She is not amused.', 1.8, '#ff8a8a'); return; }
    m.hp--; if (m.hp > 0) { m.flash = 1; ptext('DONK!', px, py - 70, '#ffe066', 24); audio.sfx('thud'); m.state = m.king ? 'dodge' : m.state; m.t = 0; if (m.king) { m.dodgeT = 0; } return; }
    // kill
    m.state = 'hit'; m.hitT = 0; S.whacks++; S.combo++; S.maxCombo = Math.max(S.maxCombo, S.combo); S.mult = Math.min(5, 1 + Math.floor(S.combo / 5));
    let pts = m.type === 'golden' ? 500 : m.king ? 3000 : m.type === 'helmet' ? 200 : m.type === 'sneaky' ? 180 : 100; pts *= S.mult; S.score += pts; ptext('+' + pts, px + 30, py, m.type === 'golden' ? '#ffd23f' : '#9bf6a0', 24);
    if (S.combo > 0 && S.combo % 5 === 0) { say('COMBO x' + S.combo + '!', 1.0, '#ffe066'); audio.sfx('chime', 4 + S.combo / 5); }
    if (m.type === 'golden') { S.golds++; givePower(); }
    if (m.king) { S.kings++; kingDown(h); }
  }
  function givePower() {
    const k = pick(['mega', 'freeze', 'sprinkler']); audio.sfx('powerup'); fx.flash('#ffe066', 0.3);
    if (k === 'sprinkler') { say('SPRINKLER! Everything gets wet.', 1.6, '#7bd8ff'); for (const h of holes) if (h.mole && h.mole.state !== 'hit' && !h.mole.king && h.mole.type !== 'bomb' && h.mole.type !== 'granny') { const m = h.mole; m.hp = 1; m.state = 'hit'; m.hitT = 0; S.whacks++; S.score += 50 * S.mult; ptext('SPLASH!', h.x, h.y - 80 * h.s, '#7bd8ff', 22); puff(h.x, h.y - 60 * h.s, { count: 12, color: ['#7bd8ff', '#fff'], speed: 260, all: true }); } }
    else { S.power = k; S.powerT = k === 'mega' ? 9 : 7; if (k === 'freeze') S.slow = 7; say(k === 'mega' ? 'MEGA MALLET! Big smash zone' : 'MOLE NAP! Everyone slows down', 1.6, k === 'mega' ? '#ffb703' : '#9bd1ff'); }
  }
  function kingDown(h) { S.score += 2000; say('THE MOLE KING IS DOWN!', 2.5, '#ffe066'); fx.flash('#fff', 0.5); fx.shake(18); audio.sfx('win'); puff(h.x, h.y - 100, { count: 60, color: ['#ffd23f', '#fff', '#8a6a3a'], speed: 560, size: 6, all: true }); S.boss = null; S.lives = Math.min(7, S.lives + 1); }

  /* ------------------------------------------------ update */
  function updateMoles(dt) {
    const sc = S.slow > 0 ? 0.55 : 1;
    for (const h of holes) {
      h.dirt = Math.max(0, h.dirt - dt * 3); const m = h.mole; if (!m) continue; m.blink -= dt; if (m.blink < -0.12) m.blink = rand(1.5, 3.5);
      if (m.flash) m.flash = Math.max(0, m.flash - dt * 4);
      const dts = dt * sc;
      if (m.state === 'rise') { m.t += dts; m.h = Math.min(1, m.t / (m.king ? 0.45 : 0.22)); if (m.h >= 1) { m.state = 'up'; m.t = 0; } }
      else if (m.state === 'up') { m.t += dts; if (m.king) { m.kt = (m.kt || 0) + dts; if (m.kt > 2.4) { m.kt = 0; kingAction(h, m); } } if (m.t >= m.up && !m.king) { if (m.type === 'bomb' || m.type === 'granny') { m.state = 'fall'; m.t = 0; if (m.type === 'granny') { S.score += 50; ptext('+50 she waves', h.x, h.y - 90 * h.s, '#ffd1e8', 16); } } else { m.stole = true; m.state = 'fall'; m.t = 0; loseCarrot(h); audio.sfx('blep', 0.7); } } }
      else if (m.state === 'dodge') { m.t += dts; m.h = Math.max(0, 1 - m.t / 0.25); if (m.h <= 0) { h.mole = null; relocateKing(m); } }
      else if (m.state === 'fall') { m.t += dts; m.h = Math.max(0, 1 - m.t / 0.2); if (m.h <= 0) h.mole = null; }
      else if (m.state === 'hit') { m.hitT += dt; m.h = Math.max(0, 1 - Math.max(0, m.hitT - 0.28) / 0.2); if (m.hitT > 0.5) h.mole = null; }
    }
  }
  function kingAction(h, m) {
    const r = Math.random();
    if (r < 0.5) { // throw dirt at the screen
      for (let k = 0; k < 3; k++) S.dirtSplats.push({ x: rand(120, 840), y: rand(160, 470), r: rand(50, 100), t: 0, max: 2.6 }); audio.sfx('splat'); fx.shake(5); say('DIRT BOMBS!', 1, '#d9a35f');
    } else { // summon minions
      const fh = freeHoles(); for (let k = 0; k < 2 && fh.length; k++) { const x = fh.splice(Math.floor(Math.random() * fh.length), 1)[0]; spawnMole('normal', x); } say('MINIONS!', 1, '#ff8a8a');
    }
  }
  function relocateKing(m) { const fh = freeHoles().filter((h) => h.ri <= 2 && h.ri >= 1); if (!fh.length) return; const nh = pick(fh); m.state = 'rise'; m.t = 0; m.h = 0; nh.mole = m; }
  function updatePlay(dt) {
    S.t += dt; if (S.powerT > 0) { S.powerT -= dt; if (S.powerT <= 0) S.power = null; } if (S.slow > 0) S.slow -= dt; if (S.msgT > 0) S.msgT -= dt;
    for (const d of S.dirtSplats) d.t += dt; S.dirtSplats = S.dirtSplats.filter((d) => d.t < d.max);
    updateMoles(dt); const p = waveParams(S.wave);
    if (S.state === 'banner') { S.stateT -= dt; if (S.stateT <= 0) S.state = 'fight'; return; }
    if (S.state === 'fight') {
      S.spawnT -= dt * (S.slow > 0 ? 0.7 : 1);
      const bossWave = p.boss;
      if (bossWave && !S.boss && S.spawned === 0) { const hs = holes.filter((h) => h.ri === 1 && h.ci === 2)[0]; spawnMole('normal', hs); const m = hs.mole; m.king = true; m.type = 'normal'; m.hp = 8 + 4 * Math.floor(S.wave / 5); m.up = 99; m.state = 'rise'; S.boss = m; S.spawned = 1; audio.sfx('honk', 0.5); fx.shake(10); }
      if (S.spawnT <= 0 && !(bossWave && S.boss === null && S.spawned > 0 && S.spawned >= S.quota)) {
        if (S.spawned < S.quota && moleCount() < p.conc && (!bossWave || S.boss)) { const fh = freeHoles(); if (fh.length) { spawnMole(pickType(S.wave), pick(fh)); S.spawned++; S.spawnT = p.interval * rand(0.7, 1.3) * (bossWave ? 1.5 : 1); } }
        else S.spawnT = 0.15;
      }
      const alive = holes.some((h) => h.mole);
      if (!bossWave && S.spawned >= S.quota && !alive) waveClear();
      if (bossWave && S.spawned > 0 && !S.boss && !alive) waveClear();
    } else if (S.state === 'clear') { S.stateT -= dt; if (S.stateT <= 0) { S.wave++; startWave(); } }
  }
  function waveClear() {
    S.state = 'clear'; S.stateT = 2.4; const perfect = S.lostWave === 0, bonus = 200 * S.wave + (perfect ? 500 : 0); S.score += bonus; if (perfect && S.lives < 5) S.lives++;
    say('WAVE CLEAR!' + (perfect ? '  PERFECT +500' : ''), 2.2, '#7bffb0'); audio.sfx('win'); fx.flash('#7bffb0', 0.2);
  }
  function botAct(dt) {
    botT -= dt; if (botT > 0) return; botT = rand(0.32, 0.55);
    const sorted = holes.slice().sort((a, b) => b.ri - a.ri); for (const h of sorted) { const m = h.mole; if (!m || m.state === 'hit' || m.h < 0.85) continue; if (m.type === 'bomb' || m.type === 'granny') continue; if (m.t < 0.15) continue; const jitter = Math.random() < 0.12 ? 60 : 0; whack(h.x + rand(-8, 8) + jitter, h.y - 40 * h.s * (m.king ? 1.7 : 1) + rand(-6, 6)); return; }
  }

  const scene = {
    enter() { S.mode = 'title'; },
    update(dt) {
      S.t += dt; for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= 0.99; } parts = parts.filter((p) => p.t < p.max);
      for (const t of texts) { t.t += dt; t.y -= 40 * dt; } texts = texts.filter((t) => t.t < t.max);
      mallet.swing = Math.max(0, mallet.swing - dt * 5); S.whackAnim = Math.max(0, S.whackAnim - dt * 4);
      const p = input.pointer; if (p.moved || p.down || p.pressed) { mallet.vis = true; if (!auto) { mallet.x += (p.x - mallet.x) * 0.9; if (mallet.swing <= 0) mallet.y = p.y; } }
      if (S.mode === 'title') { if (input.confirm() || (S.btn.start && PG.ui.clicked(game, S.btn.start))) newGame(); }
      else if (S.mode === 'play') {
        updatePlay(dt);
        if (auto) botAct(dt); else {
          if (p.pressed && !(S.btn.pause && PG.ui.hit(p.x, p.y, S.btn.pause))) { whack(p.x, p.y); }
          let moved = false; if (input.pressed('ArrowLeft') || input.pressed('KeyA')) { if (S.cur % COLS > 0) S.cur--; moved = true; } if (input.pressed('ArrowRight') || input.pressed('KeyD')) { if (S.cur % COLS < COLS - 1) S.cur++; moved = true; } if (input.pressed('ArrowUp') || input.pressed('KeyW')) { if (S.cur >= COLS) S.cur -= COLS; moved = true; } if (input.pressed('ArrowDown') || input.pressed('KeyS')) { if (S.cur < COLS * (ROWS.length - 1)) S.cur += COLS; moved = true; }
          if (moved) { const h = holes[S.cur]; mallet.vis = true; mallet.x = h.x; mallet.y = h.y - 30 * h.s; S.kb = true; }
          if (input.pressed('Space') || input.pressed('Enter') || input.pressed('KeyZ')) { const h = holes[S.cur]; whack(h.x, h.y - 38 * h.s); }
        }
      } else if (S.mode === 'dying') { S.endT += dt; updateMoles(dt); if (S.endT > 1.4) gameOver(); }
      else if (S.mode === 'over') { S.endT += dt; if (S.endT > 0.8 && (auto || input.confirm() || (S.btn.again && PG.ui.clicked(game, S.btn.again)))) newGame(); }
    },
    draw: drawWorld, drawUI: drawUI,
  };

  /* ------------------------------------------------ drawing */
  function skyCols() { const k = Math.floor((S.wave - 1) / 1) % 4; return [['#7fd0ff', '#d9f4ff'], ['#4fb4f5', '#cdeeff'], ['#ff8a5c', '#ffd9a8'], ['#11163a', '#4a3a7a']][S.mode === 'title' ? 0 : k]; }
  function drawLawn(c) {
    const k = S.mode === 'title' ? 0 : (S.wave - 1) % 4, sk = skyCols(); const g = c.createLinearGradient(0, 0, 0, VPY + 30); g.addColorStop(0, sk[0]); g.addColorStop(1, sk[1]); c.fillStyle = g; c.fillRect(0, 0, W, VPY + 40);
    if (k === 3) { c.fillStyle = '#fff'; const r = PG.seeded(3); for (let q = 0; q < 50; q++) { c.globalAlpha = 0.4 + r() * 0.6; c.fillRect(r() * W, r() * 150, 2, 2); } c.globalAlpha = 1; c.fillStyle = '#f5f0ff'; c.beginPath(); c.arc(790, 70, 28, 0, TAU); c.fill(); } else { c.fillStyle = k === 2 ? '#fff0a8' : '#fffbd0'; c.beginPath(); c.arc(k === 2 ? 800 : 170, k === 2 ? 130 : 70, 34, 0, TAU); c.fill(); }
    c.fillStyle = 'rgba(255,255,255,0.85)'; for (let q = 0; q < 4; q++) { const x = ((q * 290 + S.t * (6 + q * 2)) % 1200) - 120, y = 40 + q * 26; c.beginPath(); c.arc(x, y, 24, 0, TAU); c.arc(x + 26, y + 6, 20, 0, TAU); c.arc(x - 26, y + 8, 18, 0, TAU); c.fill(); }
    // hills + trees
    c.fillStyle = k === 3 ? '#1b3a3a' : '#6dbb6a'; c.beginPath(); c.moveTo(0, VPY + 6); for (let x = 0; x <= W; x += 10) c.lineTo(x, VPY - 34 - 20 * Math.sin(x / 120) - 12 * Math.sin(x / 47)); c.lineTo(W, VPY + 6); c.fill();
    c.fillStyle = k === 3 ? '#16302f' : '#4fa356'; c.beginPath(); c.moveTo(0, VPY + 6); for (let x = 0; x <= W; x += 10) c.lineTo(x, VPY - 14 - 12 * Math.sin(x / 80 + 2)); c.lineTo(W, VPY + 6); c.fill();
    // farmhouse
    c.fillStyle = '#b5472f'; c.fillRect(110, VPY - 64, 90, 56); c.fillStyle = '#7a2a1c'; c.beginPath(); c.moveTo(100, VPY - 64); c.lineTo(155, VPY - 98); c.lineTo(210, VPY - 64); c.fill(); c.fillStyle = k === 3 ? '#ffe066' : '#bfe6ff'; c.fillRect(130, VPY - 50, 20, 20); c.fillRect(162, VPY - 50, 20, 20);
    // lawn with perspective stripes
    const lg = c.createLinearGradient(0, VPY, 0, H); lg.addColorStop(0, k === 3 ? '#1f6b3a' : '#5ac45f'); lg.addColorStop(1, k === 3 ? '#134a28' : '#2d8a3a'); c.fillStyle = lg; c.fillRect(0, VPY, W, H - VPY);
    for (let i = -10; i < 12; i++) { if (i % 2) continue; const x0 = W / 2 + i * 150, x1 = W / 2 + (i + 1) * 150; c.fillStyle = 'rgba(255,255,255,0.07)'; c.beginPath(); c.moveTo(W / 2 + (x0 - W / 2) * 0.08, VPY); c.lineTo(W / 2 + (x1 - W / 2) * 0.08, VPY); c.lineTo(W / 2 + (x1 - W / 2) * 2.2, H); c.lineTo(W / 2 + (x0 - W / 2) * 2.2, H); c.fill(); }
    // fence
    for (let x = -20; x < W + 40; x += 34) { c.fillStyle = '#f1e6cf'; c.fillRect(x, VPY - 26, 20, 40); c.fillStyle = '#d6c7a8'; c.fillRect(x + 14, VPY - 26, 6, 40); c.fillStyle = '#f1e6cf'; c.beginPath(); c.moveTo(x, VPY - 26); c.lineTo(x + 10, VPY - 38); c.lineTo(x + 20, VPY - 26); c.fill(); }
    c.fillStyle = '#e4d7bb'; c.fillRect(0, VPY - 14, W, 7); c.fillRect(0, VPY + 2, W, 7);
    // scarecrow
    c.fillStyle = '#7a5230'; c.fillRect(838, VPY - 120, 8, 120); c.fillRect(812, VPY - 96, 60, 7); c.fillStyle = '#c0392b'; c.fillRect(826, VPY - 96, 32, 42); c.fillStyle = '#f0c27a'; c.beginPath(); c.arc(842, VPY - 114, 14, 0, TAU); c.fill(); c.fillStyle = '#4a3320'; c.fillRect(826, VPY - 130, 32, 6); c.fillRect(832, VPY - 146, 20, 18);
  }
  function drawCarrotRow(c) { for (let i = 0; i < 7; i++) { const x = 70 + i * 40, on = i < S.lives; c.save(); c.translate(x, 40); c.globalAlpha = on ? 1 : 0.18; c.fillStyle = '#ff9f1c'; c.beginPath(); c.moveTo(-9, -6); c.quadraticCurveTo(0, 28, 9, -6); c.closePath(); c.fill(); c.fillStyle = '#e07b00'; c.fillRect(-4, 4, 8, 2); c.fillRect(-3, 12, 6, 2); c.fillStyle = '#4caf50'; c.beginPath(); c.moveTo(-8, -6); c.lineTo(-10, -16); c.lineTo(-3, -9); c.lineTo(0, -20); c.lineTo(3, -9); c.lineTo(10, -16); c.lineTo(8, -6); c.fill(); c.restore(); } }
  function drawMole(c, h) {
    const m = h.mole, king = m.king, s = h.s * (king ? 1.7 : 1), hh = m.h, sq = m.state === 'hit' ? Math.max(0.5, 1 - m.hitT * 2.2) : 1, st = m.state === 'rise' ? 1 + (1 - hh) * 0.15 : 1;
    const cx = h.x, base = h.y + 4 * s;
    c.save(); c.beginPath(); c.rect(0, 0, W, h.y + 6 * h.s); c.clip();
    const lift = (1 - hh) * 82 * s, y = base + lift;
    c.translate(cx, y); c.scale(1.0 + (1 - sq) * 0.5, sq * st);
    const type = m.type, golden = type === 'golden', furA = golden ? '#ffd23f' : type === 'bomb' ? '#3a3a44' : type === 'granny' ? '#cfc7c0' : king ? '#5a3a24' : '#8b5a33', furB = golden ? '#ffee88' : type === 'bomb' ? '#55555f' : type === 'granny' ? '#e8e2dc' : king ? '#7a5234' : '#a9743f';
    if (golden) { const g = c.createRadialGradient(0, -40 * s, 5, 0, -40 * s, 90 * s); g.addColorStop(0, 'rgba(255,240,120,0.6)'); g.addColorStop(1, 'rgba(255,240,120,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, -40 * s, 90 * s, 0, TAU); c.fill(); }
    if (king) { c.fillStyle = '#c0272d'; c.beginPath(); c.moveTo(-60 * s, -20 * s); c.lineTo(60 * s, -20 * s); c.lineTo(80 * s, 40 * s); c.lineTo(-80 * s, 40 * s); c.fill(); }
    // body + head
    c.fillStyle = furA; c.beginPath(); c.ellipse(0, -10 * s, 40 * s, 50 * s, 0, 0, TAU); c.fill();
    c.fillStyle = furB; c.beginPath(); c.ellipse(0, -52 * s, 38 * s, 34 * s, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,0.16)'; c.beginPath(); c.ellipse(-12 * s, -66 * s, 16 * s, 8 * s, -0.4, 0, TAU); c.fill();
    // ears
    c.fillStyle = furA; c.beginPath(); c.arc(-30 * s, -76 * s, 9 * s, 0, TAU); c.arc(30 * s, -76 * s, 9 * s, 0, TAU); c.fill(); c.fillStyle = '#e8a0a0'; c.beginPath(); c.arc(-30 * s, -76 * s, 5 * s, 0, TAU); c.arc(30 * s, -76 * s, 5 * s, 0, TAU); c.fill();
    // snout + nose
    c.fillStyle = type === 'granny' ? '#f2d4c4' : '#e8c6a4'; c.beginPath(); c.ellipse(0, -42 * s, 20 * s, 15 * s, 0, 0, TAU); c.fill(); c.fillStyle = '#e87a8e'; c.beginPath(); c.ellipse(0, -50 * s, 8 * s, 6 * s, 0, 0, TAU); c.fill();
    // eyes
    const blink = m.blink < 0 && m.blink > -0.1, ex = 15 * s, ey = -62 * s;
    if (m.state === 'hit') { c.strokeStyle = '#222'; c.lineWidth = 3 * s; c.beginPath(); c.moveTo(-ex - 6 * s, ey - 5 * s); c.lineTo(-ex + 6 * s, ey + 5 * s); c.moveTo(-ex + 6 * s, ey - 5 * s); c.lineTo(-ex - 6 * s, ey + 5 * s); c.moveTo(ex - 6 * s, ey - 5 * s); c.lineTo(ex + 6 * s, ey + 5 * s); c.moveTo(ex + 6 * s, ey - 5 * s); c.lineTo(ex - 6 * s, ey + 5 * s); c.stroke(); }
    else if (blink) { c.strokeStyle = '#222'; c.lineWidth = 3 * s; c.beginPath(); c.moveTo(-ex - 6 * s, ey); c.lineTo(-ex + 6 * s, ey); c.moveTo(ex - 6 * s, ey); c.lineTo(ex + 6 * s, ey); c.stroke(); }
    else { c.fillStyle = type === 'bomb' || king ? '#ffcccc' : '#fff'; c.beginPath(); c.ellipse(-ex, ey, 9 * s, 10 * s, 0, 0, TAU); c.ellipse(ex, ey, 9 * s, 10 * s, 0, 0, TAU); c.fill(); c.fillStyle = type === 'bomb' ? '#d00' : '#111'; c.beginPath(); c.arc(-ex + 1.5 * s, ey + 2 * s, 4.5 * s, 0, TAU); c.arc(ex + 1.5 * s, ey + 2 * s, 4.5 * s, 0, TAU); c.fill(); }
    // brows for angry
    if (type !== 'granny' && m.state !== 'hit') { c.strokeStyle = '#222'; c.lineWidth = 3 * s; c.beginPath(); c.moveTo(-ex - 9 * s, ey - 14 * s); c.lineTo(-ex + 7 * s, ey - 8 * s); c.moveTo(ex + 9 * s, ey - 14 * s); c.lineTo(ex - 7 * s, ey - 8 * s); c.stroke(); }
    // teeth
    c.fillStyle = '#fff'; c.fillRect(-5 * s, -36 * s, 4.5 * s, 9 * s); c.fillRect(0.5 * s, -36 * s, 4.5 * s, 9 * s); c.strokeStyle = '#999'; c.lineWidth = 1; c.strokeRect(-5 * s, -36 * s, 4.5 * s, 9 * s);
    // accessories
    if (type === 'helmet') { c.fillStyle = m.hp >= 2 ? '#ffd23f' : '#c9a227'; c.beginPath(); c.arc(0, -76 * s, 34 * s, Math.PI, TAU); c.fill(); c.fillRect(-40 * s, -78 * s, 80 * s, 8 * s); if (m.hp < 2) { c.strokeStyle = '#333'; c.lineWidth = 2; c.beginPath(); c.moveTo(-10 * s, -108 * s); c.lineTo(0, -92 * s); c.lineTo(8 * s, -100 * s); c.stroke(); } if (m.flash) { c.fillStyle = 'rgba(255,255,255,' + m.flash + ')'; c.beginPath(); c.arc(0, -76 * s, 34 * s, Math.PI, TAU); c.fill(); } }
    if (type === 'bomb') { c.fillStyle = '#222'; c.beginPath(); c.arc(0, -90 * s, 22 * s, 0, TAU); c.fill(); c.strokeStyle = '#a8794a'; c.lineWidth = 3 * s; c.beginPath(); c.moveTo(0, -110 * s); c.quadraticCurveTo(8 * s, -122 * s, 16 * s, -116 * s); c.stroke(); const sp = (Math.floor(S.t * 20) % 2); c.fillStyle = sp ? '#ffd23f' : '#ff6b00'; c.beginPath(); c.arc(16 * s, -116 * s, 6 * s, 0, TAU); c.fill(); PG.ui.text(c, '!', 0, -90 * s, { size: 22 * s, color: '#ff4d4d' }); }
    if (type === 'granny') { c.fillStyle = '#e8e2dc'; c.beginPath(); c.arc(0, -90 * s, 20 * s, 0, TAU); c.fill(); c.fillStyle = '#e87a8e'; c.beginPath(); c.arc(-24 * s, -88 * s, 10 * s, 0, TAU); c.fill(); c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(-24 * s, -88 * s, 4 * s, 0, TAU); c.fill(); c.strokeStyle = '#6b4a2a'; c.lineWidth = 2.5 * s; c.beginPath(); c.arc(-ex, ey, 11 * s, 0, TAU); c.arc(ex, ey, 11 * s, 0, TAU); c.moveTo(-ex + 11 * s, ey); c.lineTo(ex - 11 * s, ey); c.stroke(); }
    if (king) { c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(-30 * s, -80 * s); c.lineTo(-30 * s, -108 * s); c.lineTo(-15 * s, -92 * s); c.lineTo(0, -114 * s); c.lineTo(15 * s, -92 * s); c.lineTo(30 * s, -108 * s); c.lineTo(30 * s, -80 * s); c.fill(); c.fillStyle = '#e63946'; c.beginPath(); c.arc(0, -100 * s, 4 * s, 0, TAU); c.fill(); }
    if (type === 'sneaky') { c.fillStyle = '#222'; c.fillRect(-ex - 12 * s, ey - 5 * s, 56 * s, 10 * s); c.fillStyle = '#fff'; c.beginPath(); c.arc(-ex, ey, 4 * s, 0, TAU); c.arc(ex, ey, 4 * s, 0, TAU); c.fill(); }
    // claws on rim
    c.fillStyle = furB; c.beginPath(); c.ellipse(-36 * s, 4 * s, 12 * s, 8 * s, -0.3, 0, TAU); c.ellipse(36 * s, 4 * s, 12 * s, 8 * s, 0.3, 0, TAU); c.fill(); c.fillStyle = '#fff'; for (let q = -1; q <= 1; q += 2) for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(q * 36 * s + (k - 1) * 5 * s * q, -2 * s, 1.8 * s, 0, TAU); c.fill(); }
    c.restore();
    // stars when hit
    if (m.state === 'hit' && !m.boom) { for (let q = 0; q < 4; q++) { const a = S.t * 8 + q * 1.57; PG.ui.star(c, h.x + Math.cos(a) * 36 * s, h.y - 90 * s + Math.sin(a) * 10 * s, 7 * s, '#ffe066', 5); } }
    if (m.king) { const w = 90 * s; c.fillStyle = 'rgba(0,0,0,0.5)'; PG.ui.roundRect(c, h.x - w / 2, h.y - 190 * s, w, 10, 5); c.fill(); c.fillStyle = '#ff5a5a'; PG.ui.roundRect(c, h.x - w / 2, h.y - 190 * s, w * m.hp / (8 + 4 * Math.floor(S.wave / 5)), 10, 5); c.fill(); }
  }
  function drawHoleBack(c, h) { const s = h.s; c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(h.x + 4 * s, h.y + 12 * s, 78 * s, 24 * s, 0, 0, TAU); c.fill(); c.fillStyle = '#7a5230'; c.beginPath(); c.ellipse(h.x, h.y + 4 * s, 70 * s, 24 * s, 0, 0, TAU); c.fill(); c.fillStyle = '#9a6a3c'; c.beginPath(); c.ellipse(h.x, h.y, 68 * s, 22 * s, 0, 0, TAU); c.fill(); c.fillStyle = '#1e120a'; c.beginPath(); c.ellipse(h.x, h.y + 2 * s, 50 * s, 15 * s, 0, 0, TAU); c.fill(); }
  function drawHoleFront(c, h) { const s = h.s; c.fillStyle = '#9a6a3c'; c.beginPath(); c.ellipse(h.x, h.y + 4 * s, 64 * s, 20 * s, 0, 0.02 * TAU, 0.48 * TAU); c.lineTo(h.x + 50 * s, h.y + 2 * s); c.ellipse(h.x, h.y + 2 * s, 50 * s, 15 * s, 0, 0.48 * TAU, 0.02 * TAU, true); c.fill(); c.fillStyle = '#b3814f'; c.beginPath(); c.ellipse(h.x, h.y + 9 * s, 62 * s, 12 * s, 0, 0.05 * TAU, 0.45 * TAU); c.fill(); if (h.dirt > 0) { c.fillStyle = 'rgba(90,60,30,' + h.dirt * 0.8 + ')'; c.beginPath(); c.ellipse(h.x, h.y + 6 * s, 78 * s, 26 * s, 0, 0, TAU); c.fill(); } }
  function drawMallet(c) {
    if (!mallet.vis && !auto) return; const y = mallet.y, s = clamp(0.5 + (y - 200) / 300 * 0.65, 0.5, 1.2) * 1.15, sw = mallet.swing, rot = -0.9 + (1 - sw) * 0.0 + (sw > 0 ? -0.9 * Math.pow(sw, 1.5) + 1.0 * (1 - sw) * 0 : 0) * 0;
    const ang = -0.95 + (1 - sw) * 0.0; const a = sw > 0.55 ? -0.95 - (sw - 0.55) * 1.2 : -0.95 + (0.55 - sw) * 1.6 * (sw > 0.01 ? 1 : 0.0);
    c.save(); c.translate(mallet.x, y); const mega = S.power === 'mega'; c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(6 * s, 14 * s, 54 * s * (mega ? 1.5 : 1), 14 * s, 0, 0, TAU); c.fill();
    if (mega) { c.strokeStyle = 'rgba(255,183,3,0.6)'; c.setLineDash([8, 6]); c.lineWidth = 3; c.beginPath(); c.ellipse(0, 6, 130 * s * 0.8, 50 * s * 0.8, 0, 0, TAU); c.stroke(); c.setLineDash([]); }
    c.rotate(a); c.scale(s * (mega ? 1.3 : 1), s * (mega ? 1.3 : 1));
    c.fillStyle = '#a0612b'; c.fillRect(-7, -10, 14, 150); c.fillStyle = '#c98048'; c.fillRect(-7, -10, 5, 150); c.fillStyle = '#6b3d17'; c.fillRect(-9, 118, 18, 10);
    c.fillStyle = mega ? '#ffb703' : '#e63946'; PG.ui.roundRect(c, -52, -66, 104, 66, 12); c.fill(); c.fillStyle = mega ? '#ffd86a' : '#ff6b73'; PG.ui.roundRect(c, -52, -66, 104, 22, 10); c.fill(); c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(-52, -14, 104, 14); c.fillStyle = '#d9d9de'; c.fillRect(-56, -66, 8, 66); c.fillRect(48, -66, 8, 66);
    c.restore();
  }
  function drawWorld(c) {
    c.save(); drawLawn(c);
    if (S.mode === 'title') { for (const h of holes) drawHoleBack(c, h), drawHoleFront(c, h); c.restore(); return; }
    for (let r = 0; r < ROWS.length; r++) { for (const h of holes) if (h.ri === r) { drawHoleBack(c, h); if (h.mole) drawMole(c, h); drawHoleFront(c, h); } }
    if (S.kb && !auto && S.mode === 'play') { const h = holes[S.cur]; c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 3; c.setLineDash([6, 5]); c.beginPath(); c.ellipse(h.x, h.y - 20 * h.s, 70 * h.s, 70 * h.s, 0, 0, TAU); c.stroke(); c.setLineDash([]); }
    // fog band + dirt splats + haze
    const hz = c.createLinearGradient(0, VPY, 0, VPY + 90); hz.addColorStop(0, 'rgba(220,240,255,0.5)'); hz.addColorStop(1, 'rgba(220,240,255,0)'); c.fillStyle = hz; c.fillRect(0, VPY, W, 90);
    for (const p of parts) { c.globalAlpha = Math.max(0, 1 - p.t / p.max); c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.fill(); } c.globalAlpha = 1;
    for (const d of S.dirtSplats) { const a = d.t < 0.2 ? d.t / 0.2 : clamp((d.max - d.t) / 0.8, 0, 1); c.fillStyle = 'rgba(80,52,28,' + a * 0.92 + ')'; c.beginPath(); c.ellipse(d.x, d.y, d.r, d.r * 0.8, 0.3, 0, TAU); c.fill(); c.beginPath(); for (let q = 0; q < 6; q++) { const aa = q * 1.05; c.arc(d.x + Math.cos(aa) * d.r * 0.9, d.y + Math.sin(aa) * d.r * 0.7, d.r * 0.25, 0, TAU); } c.fill(); }
    if (S.slow > 0) { c.fillStyle = 'rgba(150,210,255,0.16)'; c.fillRect(0, 0, W, H); }
    if (S.wave % 4 === 0 && S.mode !== 'title') { c.fillStyle = 'rgba(10,10,40,0.28)'; c.fillRect(0, 0, W, H); }
    drawMallet(c);
    for (const t of texts) PG.ui.text(c, t.str, t.x, t.y, { size: t.size, color: t.col, stroke: '#2a1a08', alpha: 1 - t.t / t.max, rotate: Math.sin(t.t * 10) * 0.08 });
    c.restore();
  }
  function drawHUD(c) {
    PG.ui.panel(c, 12, 8, 300, 54, { color: 'rgba(20,40,20,0.72)', radius: 14, shadow: false }); drawCarrotRow(c);
    PG.ui.panel(c, W / 2 - 120, 8, 240, 56, { color: 'rgba(20,40,20,0.72)', radius: 14, shadow: false }); PG.ui.text(c, 'SCORE', W / 2, 21, { size: 12, color: '#bfe6b4' }); PG.ui.text(c, S.score.toLocaleString(), W / 2, 45, { size: 30, color: '#fff', stroke: '#16301a' });
    PG.ui.panel(c, W - 212, 8, 200, 54, { color: 'rgba(20,40,20,0.72)', radius: 14, shadow: false }); PG.ui.text(c, 'WAVE ' + S.wave, W - 112, 24, { size: 20, color: '#ffe066' });
    const p = waveParams(S.wave); const prog = p.boss ? (S.boss ? 0.4 : 1) : S.spawned / S.quota; c.fillStyle = 'rgba(0,0,0,0.4)'; PG.ui.roundRect(c, W - 192, 40, 160, 10, 5); c.fill(); c.fillStyle = p.boss ? '#ff6b6b' : '#7bffb0'; PG.ui.roundRect(c, W - 192, 40, Math.max(6, 160 * prog), 10, 5); c.fill();
    if (S.combo >= 2) { PG.ui.text(c, 'x' + S.mult + '  COMBO ' + S.combo, 168, 86, { size: 20, color: '#ffe066', stroke: '#3b2a00' }); }
    if (S.power) { const mx = S.power === 'mega' ? 9 : 7; c.fillStyle = 'rgba(0,0,0,0.5)'; PG.ui.roundRect(c, W / 2 - 100, 74, 200, 22, 8); c.fill(); c.fillStyle = S.power === 'mega' ? '#ffb703' : '#9bd1ff'; PG.ui.roundRect(c, W / 2 - 97, 77, Math.max(5, 194 * S.powerT / mx), 16, 6); c.fill(); PG.ui.text(c, S.power === 'mega' ? 'MEGA MALLET' : 'MOLE NAP', W / 2, 86, { size: 12, color: '#fff', stroke: '#222' }); }
    if (S.msgT > 0) PG.ui.text(c, S.msg, W / 2, 132, { size: 34, color: S.msgCol, stroke: '#16301a', alpha: clamp(S.msgT * 2, 0, 1), scale: 1 + Math.max(0, S.msgT - 1.7) * 0.4 });
  }
  function drawTitle(c) {
    c.fillStyle = 'rgba(10,30,12,0.28)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'MOLE', W / 2 - 150, 100, { size: 100, color: '#ffd23f', stroke: '#6b3a00', shadow: 'rgba(0,0,0,0.35)', rotate: -0.05 + Math.sin(S.t * 1.4) * 0.012 });
    PG.ui.text(c, 'MAYHEM', W / 2 + 70, 182, { size: 100, color: '#fff', stroke: '#c0272d', shadow: 'rgba(0,0,0,0.35)', rotate: 0.03 + Math.sin(S.t * 1.2) * 0.012 });
    PG.ui.text(c, 'Whack the moles. Protect the carrots. Never whack Granny.', W / 2, 248, { size: 19, color: '#fff', stroke: '#16301a' });
    const b = { x: W / 2 - 130, y: 316, w: 260, h: 64, label: 'GRAB THE MALLET', color: '#ff7aa8', size: 24 }; S.btn.start = b; PG.ui.button(game, c, b);
    PG.ui.text(c, 'Click / tap moles    Keyboard: arrows + SPACE      BEST ' + S.hi.toLocaleString(), W / 2, 420, { size: 15, color: '#fff', stroke: '#16301a' });
    const t = S.t % 6; const x = W / 2 + Math.sin(S.t) * 200; // peeking title mole
    c.save(); c.translate(x, 470 + Math.sin(S.t * 3) * 3); c.restore();
  }
  function drawOver(c) {
    c.fillStyle = 'rgba(10,20,10,' + clamp(S.endT * 1.4, 0, 0.86) + ')'; c.fillRect(0, 0, W, H);
    PG.ui.panel(c, W / 2 - 250, 40, 500, 460, { color: 'rgba(24,44,26,0.97)', stroke: '#ffb703', lineWidth: 4 });
    PG.ui.text(c, 'GARDEN DESTROYED', W / 2, 92, { size: 42, color: '#ff8a8a', stroke: '#3a0a0a' }); PG.ui.text(c, 'The moles hold a victory picnic on your lawn.', W / 2, 130, { size: 15, color: '#bfe6b4' });
    PG.ui.text(c, S.score.toLocaleString(), W / 2, 196, { size: 64, color: '#ffe066', stroke: '#3b2200' }); if (S.newHi) PG.ui.text(c, 'NEW BEST!', W / 2 + 185, 176, { size: 22, color: '#ff9ff3', stroke: '#3b1a4a', rotate: 0.2 });
    PG.ui.text(c, '"' + rankOf(S.score) + '"', W / 2, 252, { size: 28, color: '#9bf6a0', stroke: '#10331a' });
    const acc = S.hits + S.misses ? Math.round(S.hits / (S.hits + S.misses) * 100) : 0;
    const rows = [['Wave reached', S.wave], ['Moles whacked', S.whacks], ['Best combo', S.maxCombo], ['Accuracy', acc + '%'], ['Golden moles', S.golds], ['Kings dethroned', S.kings]];
    rows.forEach((r, i) => { const x = W / 2 + (i % 2 ? 20 : -220), y = 304 + Math.floor(i / 2) * 34; PG.ui.text(c, r[0], x, y, { size: 16, align: 'left', color: '#bfe6b4' }); PG.ui.text(c, String(r[1]), x + 200, y, { size: 18, align: 'right', color: '#fff' }); });
    PG.ui.text(c, 'BEST ' + S.hi.toLocaleString(), W / 2, 412, { size: 18, color: '#ffe066' });
    const b = { x: W / 2 - 120, y: 432, w: 240, h: 54, label: 'AGAIN!', color: '#ff7aa8', size: 28 }; S.btn.again = b; PG.ui.button(game, c, b);
  }
  function drawUI(c) {
    if (S.mode === 'title') { drawTitle(c); return; }
    drawHUD(c); if (S.mode === 'over') drawOver(c);
  }
  window.__mm = { S: S, setAuto: (v) => { auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
