/* JELLY JUMP  -  PreGames
 * A wobbly jelly with a huge ego bounces up an endless candy-kitchen tower, escaping a rising, angry sponge.
 * Controls: arrows / A D or mouse / touch-drag to steer. Bounce is automatic. P pause, M mute, F fullscreen.
 */
(function () {
  'use strict';

  const W = 960, H = 540;
  const COL_L = 210, COL_R = 750;            // playable column (wraps)
  const TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'jelly-jump', title: 'Jelly Jump', width: W, height: H, bg: '#ffd9a8' });
  const fx = game.fx, audio = game.audio, input = game.input;

  const GRAV = 1500, JUMP = -820, SPRING = -1300, HONEY = -520;

  /* ------------------------------------------------------------------ */
  /* Zones                                                               */
  /* ------------------------------------------------------------------ */
  const ZONES = [
    { from: 0, name: 'KITCHEN COUNTER', line: 'Smells like crumbs and bad decisions.', top: '#ffe3b8', bot: '#ffb99a', side: '#c98b5e', plat: '#8de07c' },
    { from: 100, name: 'THE PANTRY', line: 'So many cereals. So little hope.', top: '#e9cfa6', bot: '#b98d62', side: '#7a5230', plat: '#ffd166' },
    { from: 250, name: 'THE FRIDGE', line: 'Brrr. Your wobble is freezing.', top: '#d3f1ff', bot: '#8cc9ee', side: '#6aa5cf', plat: '#a5f3fc' },
    { from: 450, name: 'SPACE JAM', line: 'Nobody can hear you wobble.', top: '#3a1d70', bot: '#170a3a', side: '#2a1456', plat: '#ff9ff3' },
  ];
  const MILESTONES = ['Gravity is just a suggestion.', 'Why are you like this?', 'Absolutely wobbling.', 'Mom would be proud. Maybe.', 'Is this even legal?', 'The sponge is shaking.', 'Peak jelly performance.'];
  const RANKS = [[0, 'Sad Puddle'], [40, 'Mild Wobbler'], [120, 'Jelly Cadet'], [260, 'Gelatin Athlete'], [450, 'Space Jam Pilot'], [700, 'Lord of the Wobble'], [1000, 'Absolute Unit of Jelly']];

  function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function lerpHex(a, b, t) { const A = hexRgb(a), B = hexRgb(b); return 'rgb(' + Math.round(A[0] + (B[0] - A[0]) * t) + ',' + Math.round(A[1] + (B[1] - A[1]) * t) + ',' + Math.round(A[2] + (B[2] - A[2]) * t) + ')'; }
  function zoneIndex(alt) { let z = 0; for (let i = 0; i < ZONES.length; i++) if (alt >= ZONES[i].from) z = i; return z; }

  /* ------------------------------------------------------------------ */
  /* State                                                               */
  /* ------------------------------------------------------------------ */
  const S = { mode: 'title', t: 0, cam: 0, alt: 0, maxAlt: 0, startY: 0, genY: 0, dgen: 0, score: 0, shown: 0, sprinkles: 0, stomps: 0, hearts: 3, sponge: 0, spongeV: 40, zone: 0, milestone: 0, timer: 0, newBest: false, bannerT: 0, banner: null, pop: 0 };
  let best = PG.save.get('jelly-best', 0);
  let P, plats = [], enemies = [], items = [], decor = [], bubbles = [], lastSolid = true;

  function newPlayer() {
    return { x: (COL_L + COL_R) / 2, y: 0, vx: 0, vy: 0, px: 0, py: 0, sx: 1, sy: 1, inv: 0, jet: 0, shield: false, face: 'happy', faceT: 0, blink: 0, look: 0, dead: false };
  }

  function addPlat(x, y, type, w) {
    const p = { x: x, y: y, w: w || 88, type: type || 'normal', bx: x, ph: rand(0, TAU), spring: false, broke: 0, used: false, sq: 0 };
    plats.push(p);
    return p;
  }

  function generate() {
    while (S.genY > S.cam - 900) {
      const alt = (S.startY - S.genY) / 10;
      const gapMax = clamp(112 + alt * 0.12, 112, 188);
      S.genY -= rand(72, gapMax);
      const x = clamp(S.lastX + rand(-220, 220), COL_L + 50, COL_R - 50);
      S.lastX = x;
      let type = 'normal';
      const r = Math.random();
      if (lastSolid) {
        if (alt > 200 && r < 0.10) type = 'cloud';
        else if (alt > 120 && r < 0.20) type = 'honey';
        else if (alt > 40 && r < 0.36) type = 'crumble';
        else if (alt > 60 && r < 0.54) type = 'move';
      }
      const p = addPlat(x, S.genY, type, type === 'cloud' ? 96 : 88 - Math.min(24, alt * 0.03));
      lastSolid = type === 'normal' || type === 'move' || type === 'honey';
      if (type === 'normal' && Math.random() < 0.09) p.spring = true;
      if (type === 'move') p.amp = rand(60, 130);
      // sprinkles
      if (Math.random() < 0.4) { const n = PG.randInt(1, 3); const cx = x + rand(-40, 40); for (let i = 0; i < n; i++) items.push({ k: 'spr', x: clamp(cx + i * 26, COL_L + 20, COL_R - 20), y: S.genY - 56 - Math.sin(i * 1.6) * 12, t: rand(0, TAU), c: pick(['#ff6fa5', '#ffd166', '#6fe3ff', '#b5ff6f']) }); }
      // power-ups
      if (alt > 25 && Math.random() < 0.05) items.push({ k: Math.random() < 0.5 ? 'jet' : 'shield', x: x, y: S.genY - 50, t: 0 });
      // enemies
      if (alt > 70 && Math.random() < clamp(0.05 + alt * 0.0003, 0.05, 0.16)) {
        const kind = Math.random() < 0.55 ? 'fork' : 'fly';
        enemies.push({ k: kind, x: rand(COL_L + 60, COL_R - 60), y: S.genY - rand(60, 110), bx: 0, ph: rand(0, TAU), amp: rand(70, 170), dead: 0, sp: rand(0.8, 1.5) });
        enemies[enemies.length - 1].bx = enemies[enemies.length - 1].x;
      }
    }
    while (S.dgen > S.cam * 0.4 - 120) {
      S.dgen -= rand(70, 130);
      const z = zoneIndex(S.alt);
      const kinds = [['jar', 'pot', 'mug'], ['box', 'can', 'box'], ['flake', 'ice', 'flake'], ['star', 'planet', 'star']][z];
      decor.push({ k: pick(kinds), x: rand(20, W - 20), y: S.dgen, s: rand(0.8, 1.5), r: rand(-0.5, 0.5) });
    }
    // cleanup
    const bottom = S.cam + H + 120;
    plats = plats.filter((p) => p.y < bottom && !(p.type === 'crumble' && p.broke > 1.2));
    enemies = enemies.filter((e) => e.y < bottom && e.dead < 1);
    items = items.filter((i) => i.y < bottom);
    decor = decor.filter((d) => d.y - S.cam * 0.4 < H + 100);
  }

  function reset() {
    P = newPlayer();
    plats = []; enemies = []; items = []; decor = []; bubbles = []; lastSolid = true;
    S.cam = 0; S.alt = 0; S.maxAlt = 0; S.score = 0; S.shown = 0; S.sprinkles = 0; S.stomps = 0; S.hearts = 3; S.zone = 0; S.milestone = 0; S.banner = null; S.newBest = false;
    P.y = 380; P.py = 380;
    S.startY = 380; S.genY = 400; S.dgen = 200; S.lastX = (COL_L + COL_R) / 2;
    S.cam = P.y - 230;
    S.sponge = S.cam + H + 160; S.spongeV = 38;
    addPlat((COL_L + COL_R) / 2, 400, 'normal', 220);
    lastSolid = true;
    generate();
    fx.clear();
  }

  const SONG = (function () {
    const chords = [[50, 54, 57], [47, 50, 54], [43, 47, 50], [45, 49, 52]];
    const bass = [], arp = [], lead = [];
    const r = PG.seeded(21);
    const sc = [74, 76, 78, 81, 83, 86, 88];
    chords.forEach((ch) => {
      [1, 0, 1, 1, 0, 1, 0, 1].forEach((on) => bass.push(on ? ch[0] - 12 : 0));
      for (let i = 0; i < 8; i++) arp.push(ch[i % 3] + 12);
      for (let i = 0; i < 8; i++) lead.push(r() < 0.6 ? sc[Math.floor(r() * sc.length)] : 0);
    });
    return { bpm: 138, bass: bass, arp: arp, lead: lead, leadType: 'triangle', drums: 'k.h.s.hhk.hks.hh' };
  })();

  function startGame() {
    reset();
    S.mode = 'play';
    P.vy = JUMP;
    audio.unlock(); audio.sfx('boing'); audio.music.start(SONG);
    game.report('start');
  }

  /* ------------------------------------------------------------------ */
  /* Gameplay                                                            */
  /* ------------------------------------------------------------------ */
  function scr(wy) { return wy - S.cam; }

  function bounce(vy, squash) {
    P.vy = vy; P.sy = squash || 0.62; P.sx = 1.0 + (1 - P.sy) * 0.9; P.face = 'happy'; P.faceT = 0.3;
  }

  function land(p) {
    p.sq = 0.25;
    switch (p.type) {
      case 'honey': bounce(HONEY, 0.55); audio.sfx('plop', 0.7); fx.text(P.x, scr(p.y) - 30, 'sticky...', { size: 18, color: '#ffe082' }); break;
      case 'crumble': bounce(JUMP, 0.62); p.broke = 0.001; audio.sfx('hit', 1.2); fx.burst(P.x, scr(p.y), { count: 10, color: ['#c9a27a', '#8d6e63'], speed: 160, gravity: 500, size: 3, life: 0.5 }); break;
      case 'cloud': bounce(JUMP, 0.7); p.used = true; audio.sfx('pop', 1.3); fx.burst(p.x, scr(p.y), { count: 12, color: ['#ffffff', '#ffd1e8'], speed: 120, gravity: 100, size: 5, life: 0.6 }); break;
      default:
        if (p.spring) { bounce(SPRING, 0.5); audio.sfx('boing', 1.1); fx.shake(3); fx.text(P.x, scr(p.y) - 40, 'BOING!', { size: 26, color: '#fff', stroke: '#e91e63' }); fx.burst(P.x, scr(p.y), { count: 14, color: ['#ffffff', '#ffd1e8'], speed: 240, gravity: 300, size: 4, life: 0.5 }); }
        else { bounce(JUMP, 0.62); audio.sfx('jump', rand(0.95, 1.1)); }
    }
  }

  function hurt(why) {
    if (P.inv > 0 || S.mode !== 'play') return;
    if (P.shield) { P.shield = false; P.inv = 1.0; audio.sfx('pop'); fx.burst(P.x, scr(P.y) - 20, { count: 20, color: ['#80d8ff', '#ffffff'], speed: 280, gravity: 0, size: 5, life: 0.6 }); fx.text(P.x, scr(P.y) - 50, 'SHIELD POP!', { size: 24, color: '#80d8ff' }); return; }
    S.hearts--; P.inv = 1.6; P.vy = -520; P.face = 'hurt'; P.faceT = 0.8;
    audio.sfx('hurt'); fx.shake(10); game.hitstop(0.07); fx.flash('#ff5252', 0.3);
    fx.burst(P.x, scr(P.y) - 20, { count: 16, color: ['#ff6fa5', '#ffb3d1'], speed: 300, gravity: 500, size: 5, life: 0.6 });
    fx.text(P.x, scr(P.y) - 54, why, { size: 26, color: '#ff8a80' });
    if (S.hearts <= 0) die('Ouch!');
  }

  function die(reason) {
    if (S.mode !== 'play') return;
    S.mode = 'dying'; S.timer = 0; P.dead = true;
    audio.music.stop(); audio.sfx('lose'); fx.shake(12);
    S.deathReason = reason;
  }

  function finish() {
    S.mode = 'over'; S.timer = 0;
    S.newBest = S.maxAlt > best;
    if (S.newBest) { best = S.maxAlt; PG.save.set('jelly-best', best); }
    game.report('gameover', { score: S.maxAlt, best: best, sprinkles: S.sprinkles });
  }

  function updatePlay(dt) {
    const p = P;
    // steering
    const ax = input.axisX(), ptr = input.pointer;
    let want = 0;
    if (ax) { p.useKeys = true; want = ax * 430; }
    else if (ptr.moved || ptr.down) p.useKeys = false;
    if (!ax && p.useKeys === false) want = clamp((ptr.x - p.x) * 5, -430, 430);
    p.vx = PG.damp(p.vx, want, 14, dt);
    p.px = p.x; p.py = p.y;
    p.x += p.vx * dt;
    if (p.x < COL_L) p.x += COL_R - COL_L; else if (p.x > COL_R) p.x -= COL_R - COL_L;
    if (p.jet > 0) {
      p.jet -= dt; p.vy = Math.min(p.vy, -780); p.vy = Math.max(p.vy, -900);
      p.sy = PG.damp(p.sy, 1.15, 8, dt); p.sx = PG.damp(p.sx, 0.88, 8, dt);
      fx.burst(p.x, scr(p.y) + 2, { count: 2, color: ['#ffb300', '#ff7043', '#fff59d'], speed: 220, angle: Math.PI / 2, spread: 0.3, gravity: 0, size: 6, life: 0.35 });
      if (p.jet <= 0) fx.text(p.x, scr(p.y) - 50, 'jetpack empty!', { size: 20, color: '#ffe082' });
    } else p.vy += GRAV * dt;
    p.y += p.vy * dt;
    p.sx = PG.damp(p.sx, 1, 10, dt); p.sy = PG.damp(p.sy, p.vy < -300 ? 1.12 : 1, 10, dt);
    if (p.inv > 0) p.inv -= dt;
    if (p.faceT > 0) { p.faceT -= dt; if (p.faceT <= 0) p.face = 'happy'; }
    p.look = PG.damp(p.look, clamp(p.vx / 430, -1, 1), 10, dt);

    // platforms
    for (const q of plats) {
      if (q.type === 'move') { q.ph += dt * 1.6; q.x = clamp(q.bx + Math.sin(q.ph) * q.amp, COL_L + 40, COL_R - 40); }
      if (q.sq > 0) q.sq -= dt;
      if (q.broke > 0) q.broke += dt;
    }
    if (p.vy > 0 && p.jet <= 0) {
      for (const q of plats) {
        if (q.used || (q.type === 'crumble' && q.broke > 0.05)) continue;
        if (p.py <= q.y + 4 && p.y >= q.y && Math.abs(p.x - q.x) < q.w / 2 + 14) { p.y = q.y; land(q); break; }
      }
    }
    // camera + altitude
    if (p.y - 230 < S.cam) S.cam = p.y - 230;
    S.alt = Math.max(0, Math.floor((S.startY - p.y) / 10));
    if (S.alt > S.maxAlt) S.maxAlt = S.alt;
    S.score = S.maxAlt + S.sprinkles * 10 + S.stomps * 50;
    // zones & milestones
    const z = zoneIndex(S.maxAlt);
    if (z !== S.zone) { S.zone = z; S.banner = { text: ZONES[z].name, line: ZONES[z].line, t: 3 }; audio.sfx('powerup'); fx.flash('#ffffff', 0.35); }
    const ms = Math.floor(S.maxAlt / 100);
    if (ms > S.milestone && z === S.zone) { S.milestone = ms; if (!S.banner || S.banner.t < 1) S.banner = { text: ms * 100 + ' METERS!', line: pick(MILESTONES), t: 2.4 }; audio.sfx('chime', 7); }
    // sponge
    S.spongeV = 24 + Math.min(S.maxAlt, 1200) * 0.045;
    S.sponge = Math.min(S.sponge - S.spongeV * dt, S.cam + H + 34);
    if (p.y > S.sponge + 6 || p.y - S.cam > H + 70) die(S.spongeFrom || 'SPONGED!');
    if (Math.random() < dt * 5) bubbles.push({ x: rand(0, W), y: S.sponge + rand(0, 40), r: rand(3, 9), v: rand(30, 90) });
    for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i]; b.y -= b.v * dt; if (b.y < S.sponge - 120) bubbles.splice(i, 1); }
    // scared face
    if (S.sponge - p.y < 220 && p.faceT <= 0) p.face = 'scared'; else if (p.faceT <= 0) p.face = 'happy';
    // items
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i]; it.t += dt;
      if (Math.abs(it.x - p.x) < 28 && Math.abs(it.y - (p.y - 22)) < 34) {
        if (it.k === 'spr') { S.sprinkles++; audio.sfx('coin', 1 + Math.min(S.sprinkles % 8, 7) * 0.05); fx.burst(it.x, scr(it.y), { count: 6, color: [it.c], speed: 150, gravity: 0, size: 3, life: 0.4 }); fx.text(it.x, scr(it.y) - 14, '+10', { size: 16, color: it.c, life: 0.6 }); }
        else if (it.k === 'jet') { p.jet = 2.3; audio.sfx('powerup'); fx.text(p.x, scr(p.y) - 50, 'SODA JETPACK!', { size: 28, color: '#ffb300', life: 1.2 }); fx.flash('#ffe082', 0.25); }
        else { p.shield = true; audio.sfx('powerup', 1.3); fx.text(p.x, scr(p.y) - 50, 'BUBBLE SHIELD!', { size: 26, color: '#80d8ff', life: 1.2 }); }
        items.splice(i, 1);
      }
    }
    // enemies
    for (const e of enemies) {
      if (e.dead) { e.dead += dt * 2; e.y += 300 * dt; continue; }
      e.ph += dt * e.sp * 1.7;
      if (e.k === 'fork') e.x = clamp(e.bx + Math.sin(e.ph) * e.amp, COL_L + 30, COL_R - 30);
      else { e.x = clamp(e.bx + Math.sin(e.ph * 0.8) * e.amp, COL_L + 30, COL_R - 30); e.y += Math.cos(e.ph * 2) * 40 * dt; }
      const dx = e.x - p.x, dy = e.y - (p.y - 22);
      if (Math.abs(dx) < 30 && Math.abs(dy) < 32) {
        if (p.jet > 0 || (p.vy > 100 && p.y < e.y + 10)) {
          e.dead = 0.01; S.stomps++; bounce(-700, 0.6);
          audio.sfx('splat', 1.1); audio.sfx('chime', 5); game.hitstop(0.05); fx.shake(5);
          fx.text(e.x, scr(e.y) - 20, e.k === 'fork' ? 'FORKED UP!' : 'SWATTED! +50', { size: 24, color: '#fff176' });
          fx.burst(e.x, scr(e.y), { count: 14, color: ['#cfd8dc', '#ffffff', '#ffcc80'], speed: 260, gravity: 400, size: 4, life: 0.5 });
        } else hurt(e.k === 'fork' ? 'FORK YOU!' : 'BZZZT!');
      }
    }
  }

  const scene = {
    enter() { S.mode = 'title'; reset(); },
    update(dt) {
      S.t += dt;
      S.shown += (S.score - S.shown) * Math.min(1, dt * 10);
      if (S.banner) { S.banner.t -= dt; if (S.banner.t <= 0) S.banner = null; }
      if (S.mode === 'title') {
        if (input.confirm()) startGame();
      } else if (S.mode === 'play') {
        updatePlay(dt);
        generate();
      } else if (S.mode === 'dying') {
        S.timer += dt;
        P.sy = PG.damp(P.sy, 0.35, 6, dt); P.sx = PG.damp(P.sx, 1.5, 6, dt);
        S.sponge -= 160 * dt;
        if (S.timer > 1.2) finish();
      } else if (S.mode === 'over') {
        S.timer += dt;
        if (S.timer > 0.8 && input.confirm()) startGame();
      }
    },
    draw(c) {
      drawBackground(c);
      drawPlatforms(c);
      drawItems(c);
      for (const e of enemies) drawEnemy(c, e);
      if (S.mode === 'title') drawJelly(c, W / 2, 300 + Math.abs(Math.sin(S.t * 3)) * -110, 1 + Math.sin(S.t * 6) * 0.05, 1 - Math.sin(S.t * 6) * 0.05, 'happy', 0, false, 0);
      else drawJelly(c, P.x, scr(P.y), P.sx, P.sy, P.face, P.look, P.shield, P.inv);
      if (S.mode !== 'title') drawSponge(c);
    },
    drawUI(c) {
      if (S.mode === 'title') drawTitle(c); else drawHUD(c);
      if (S.mode === 'over') drawOver(c);
    },
  };

  /* ------------------------------------------------------------------ */
  /* Drawing                                                             */
  /* ------------------------------------------------------------------ */
  function bgColors() {
    const z = zoneIndex(S.maxAlt), cur = ZONES[z], nxt = ZONES[z + 1];
    if (nxt && S.maxAlt > nxt.from - 30) { const t = (S.maxAlt - (nxt.from - 30)) / 30; return [lerpHex(cur.top, nxt.top, t), lerpHex(cur.bot, nxt.bot, t), nxt]; }
    return [cur.top, cur.bot, cur];
  }

  function drawBackground(c) {
    const cols = bgColors();
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const z = zoneIndex(S.maxAlt);
    for (const d of decor) drawDecor(c, d, z);
    // side walls
    const side = ZONES[z].side;
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0, 0, COL_L - 14, H); c.fillRect(COL_R + 14, 0, W - COL_R - 14, H);
    c.fillStyle = side; c.fillRect(COL_L - 14, 0, 14, H); c.fillRect(COL_R, 0, 14, H);
    c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(COL_L - 14, 0, 4, H); c.fillRect(COL_R, 0, 4, H);
    for (let y = -((S.cam * 0.9) % 120); y < H; y += 120) { c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(0, y, COL_L - 14, 4); c.fillRect(COL_R + 14, y, W - COL_R - 14, 4); }
  }

  function drawDecor(c, d, z) {
    const y = d.y - S.cam * 0.4;
    if (y < -60 || y > H + 60) return;
    c.save(); c.translate(d.x, y); c.rotate(d.r); c.scale(d.s, d.s); c.globalAlpha = 0.5;
    switch (d.k) {
      case 'jar': c.fillStyle = '#bde0fe'; PG.ui.roundRect(c, -18, -26, 36, 52, 8); c.fill(); c.fillStyle = '#e63946'; c.fillRect(-20, -32, 40, 9); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(-12, -18, 5, 34); break;
      case 'pot': c.fillStyle = '#8d99ae'; PG.ui.roundRect(c, -24, -14, 48, 32, 6); c.fill(); c.fillRect(-30, -10, 8, 5); c.fillRect(22, -10, 8, 5); c.fillStyle = '#6c757d'; c.fillRect(-26, -18, 52, 6); break;
      case 'mug': c.fillStyle = '#ffb703'; PG.ui.roundRect(c, -16, -18, 32, 36, 6); c.fill(); c.strokeStyle = '#ffb703'; c.lineWidth = 6; c.beginPath(); c.arc(18, 0, 9, -1.5, 1.5); c.stroke(); break;
      case 'box': c.fillStyle = '#e76f51'; c.fillRect(-18, -30, 36, 60); c.fillStyle = '#ffd166'; c.fillRect(-18, -12, 36, 22); break;
      case 'can': c.fillStyle = '#e5e5e5'; PG.ui.roundRect(c, -15, -24, 30, 48, 5); c.fill(); c.fillStyle = '#d62828'; c.fillRect(-15, -8, 30, 16); break;
      case 'flake': c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.lineCap = 'round'; for (let i = 0; i < 3; i++) { c.save(); c.rotate((i * Math.PI) / 3); c.beginPath(); c.moveTo(-20, 0); c.lineTo(20, 0); c.stroke(); c.restore(); } break;
      case 'ice': c.fillStyle = 'rgba(255,255,255,0.7)'; PG.ui.roundRect(c, -18, -18, 36, 36, 8); c.fill(); break;
      case 'star': c.fillStyle = '#fff6b0'; c.globalAlpha = 0.8; for (let i = 0; i < 4; i++) { c.save(); c.rotate((i * Math.PI) / 4); c.fillRect(-1.5, -10, 3, 20); c.restore(); } break;
      case 'planet': c.fillStyle = '#ff7aa8'; c.beginPath(); c.arc(0, 0, 24, 0, TAU); c.fill(); c.fillStyle = '#3a1d70'; c.beginPath(); c.arc(0, 0, 8, 0, TAU); c.fill(); c.fillStyle = '#fff'; for (let i = 0; i < 5; i++) c.fillRect(Math.cos(i * 1.3) * 17, Math.sin(i * 1.3) * 17, 4, 2); break;
      default: break;
    }
    c.restore(); void z;
  }

  function drawPlatforms(c) {
    const z = ZONES[zoneIndex(S.maxAlt)];
    for (const p of plats) {
      if (S.mode === 'title' && p.y < 399) continue;
      const y = scr(p.y);
      if (y < -40 || y > H + 40 || p.used) continue;
      c.save(); c.translate(p.x, y);
      const sq = p.sq > 0 ? Math.sin((p.sq / 0.25) * Math.PI) * 4 : 0;
      c.translate(0, sq);
      if (p.type === 'crumble' && p.broke > 0) { c.translate(0, p.broke * p.broke * 260); c.rotate(p.broke * 1.5); c.globalAlpha = clamp(1.2 - p.broke, 0, 1); }
      const w = p.w, h = 16;
      if (p.type === 'cloud') {
        c.fillStyle = '#ffd1e8'; [[-30, 2, 14], [-10, -4, 16], [12, -3, 16], [32, 2, 13]].forEach((b) => { c.beginPath(); c.arc(b[0] * (w / 96), b[1], b[2], 0, TAU); c.fill(); });
        c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(-8, -8, 6, 0, TAU); c.fill();
      } else {
        let col = z.plat, edge = PG.shade(z.plat, -0.25);
        if (p.type === 'crumble') { col = '#d9a066'; edge = '#8d5a2b'; }
        else if (p.type === 'move') { col = '#7fb2ff'; edge = '#3b6fd1'; }
        else if (p.type === 'honey') { col = '#ffb300'; edge = '#c77800'; }
        c.fillStyle = 'rgba(0,0,0,0.15)'; PG.ui.roundRect(c, -w / 2, 5, w, h, 8); c.fill();
        c.fillStyle = edge; PG.ui.roundRect(c, -w / 2, 2, w, h, 8); c.fill();
        c.fillStyle = col; PG.ui.roundRect(c, -w / 2, 0, w, h - 4, 8); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.45)'; PG.ui.roundRect(c, -w / 2 + 6, 2, w - 12, 4, 2); c.fill();
        if (p.type === 'crumble') { c.strokeStyle = '#6d4220'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-10, 1); c.lineTo(-4, 8); c.lineTo(-12, 12); c.moveTo(16, 1); c.lineTo(10, 9); c.stroke(); for (let i = -2; i <= 2; i++) { c.fillStyle = '#5d3a1a'; c.beginPath(); c.arc(i * 14, 6, 1.6, 0, TAU); c.fill(); } }
        if (p.type === 'honey') { c.fillStyle = '#ffb300'; for (let i = -2; i <= 2; i += 2) { c.beginPath(); c.ellipse(i * 14, 14, 4, 6 + Math.sin(S.t * 2 + i) * 2, 0, 0, TAU); c.fill(); } }
        if (p.type === 'move') { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-24, 7); c.lineTo(-16, 3); c.lineTo(-16, 11); c.fill(); c.beginPath(); c.moveTo(24, 7); c.lineTo(16, 3); c.lineTo(16, 11); c.fill(); }
        if (p.spring) { c.fillStyle = '#fff'; PG.ui.roundRect(c, -15, -22, 30, 22, 8); c.fill(); c.fillStyle = '#ffc2dc'; PG.ui.roundRect(c, -15, -10, 30, 6, 3); c.fill(); c.fillStyle = '#333'; c.beginPath(); c.arc(-6, -15, 1.6, 0, TAU); c.arc(6, -15, 1.6, 0, TAU); c.fill(); c.strokeStyle = '#333'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, -13, 3, 0.2, Math.PI - 0.2); c.stroke(); }
      }
      c.restore();
    }
  }

  function drawItems(c) {
    for (const it of items) {
      const y = scr(it.y) + Math.sin(it.t * 4) * 4;
      if (y < -30 || y > H + 30) continue;
      c.save(); c.translate(it.x, y);
      if (it.k === 'spr') { c.rotate(it.t * 2); c.fillStyle = it.c; PG.ui.roundRect(c, -7, -3, 14, 6, 3); c.fill(); }
      else if (it.k === 'jet') {
        const g = c.createRadialGradient(0, 0, 4, 0, 0, 34); g.addColorStop(0, 'rgba(255,224,130,0.7)'); g.addColorStop(1, 'rgba(255,224,130,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 34, 0, TAU); c.fill();
        c.fillStyle = '#e53935'; PG.ui.roundRect(c, -9, -16, 18, 32, 6); c.fill(); c.fillStyle = '#fff'; c.fillRect(-9, -4, 18, 8); c.fillStyle = '#ffd54f'; c.fillRect(-5, -22, 10, 7); c.fillStyle = 'rgba(255,255,255,0.4)'; c.fillRect(-6, -12, 3, 22);
      } else {
        c.strokeStyle = '#80d8ff'; c.lineWidth = 3; c.fillStyle = 'rgba(128,216,255,0.28)'; c.beginPath(); c.arc(0, 0, 16, 0, TAU); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(-5, -6, 4, 0, TAU); c.fill();
      }
      c.restore();
    }
  }

  function drawEnemy(c, e) {
    const y = scr(e.y);
    if (y < -60 || y > H + 60) return;
    c.save(); c.translate(e.x, y);
    if (e.dead) { c.rotate(e.dead * 6); c.globalAlpha = clamp(1 - e.dead, 0, 1); }
    if (e.k === 'fork') {
      const wob = Math.sin(S.t * 8 + e.ph) * 0.12; c.rotate(wob);
      c.fillStyle = '#cfd8dc'; PG.ui.roundRect(c, -3, -4, 6, 40, 3); c.fill();
      c.fillStyle = '#b0bec5'; PG.ui.roundRect(c, -15, -20, 30, 18, 6); c.fill();
      for (let i = -1; i <= 1; i++) { c.fillStyle = '#cfd8dc'; c.fillRect(i * 10 - 2, -36, 4, 18); }
      c.fillStyle = '#fff'; c.beginPath(); c.arc(-6, -10, 4.4, 0, TAU); c.arc(6, -10, 4.4, 0, TAU); c.fill();
      c.fillStyle = '#111'; c.beginPath(); c.arc(-5, -9, 2, 0, TAU); c.arc(7, -9, 2, 0, TAU); c.fill();
      c.strokeStyle = '#37474f'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-12, -17); c.lineTo(-2, -13); c.moveTo(12, -17); c.lineTo(2, -13); c.stroke();
    } else {
      const flap = Math.sin(S.t * 40) * 0.5;
      c.fillStyle = 'rgba(255,255,255,0.7)'; c.save(); c.rotate(-0.6 + flap); c.beginPath(); c.ellipse(-8, -14, 12, 6, 0, 0, TAU); c.fill(); c.restore(); c.save(); c.rotate(0.6 - flap); c.beginPath(); c.ellipse(8, -14, 12, 6, 0, 0, TAU); c.fill(); c.restore();
      c.fillStyle = '#ffca28'; c.beginPath(); c.ellipse(0, 0, 15, 12, 0, 0, TAU); c.fill();
      c.fillStyle = '#212121'; c.fillRect(-9, -6, 5, 12); c.fillRect(0, -7, 5, 14);
      c.fillStyle = '#fff'; c.beginPath(); c.arc(-8, -3, 3.6, 0, TAU); c.arc(2, -3, 3.6, 0, TAU); c.fill(); c.fillStyle = '#c00'; c.beginPath(); c.arc(-7, -2, 1.7, 0, TAU); c.arc(3, -2, 1.7, 0, TAU); c.fill();
      c.strokeStyle = '#212121'; c.lineWidth = 2; c.beginPath(); c.moveTo(-13, -9); c.lineTo(-4, -6); c.moveTo(7, -9); c.lineTo(-2, -6); c.stroke();
    }
    c.restore();
  }

  function drawJelly(c, x, y, sx, sy, face, look, shield, inv) {
    if (inv > 0 && Math.floor(inv * 14) % 2 === 0) c.globalAlpha = 0.4;
    c.save(); c.translate(x, y); c.scale(sx, sy);
    const R = 22;
    // jet flame handled by particles
    const g = c.createRadialGradient(-6, -34, 4, 0, -22, 30); g.addColorStop(0, '#ff9ec4'); g.addColorStop(1, '#ff4f93');
    c.fillStyle = 'rgba(0,0,0,0.12)'; c.beginPath(); c.ellipse(0, 1, R * 0.9, 4, 0, 0, TAU); c.fill();
    c.fillStyle = g; c.beginPath(); c.moveTo(-R, 0); c.quadraticCurveTo(-R - 3, -R * 1.5, -R * 0.55, -R * 1.85); c.quadraticCurveTo(0, -R * 2.2, R * 0.55, -R * 1.85); c.quadraticCurveTo(R + 3, -R * 1.5, R, 0); c.quadraticCurveTo(0, 5, -R, 0); c.closePath(); c.fill();
    c.strokeStyle = '#d6336c'; c.lineWidth = 2.2; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.ellipse(-9, -34, 5, 9, -0.4, 0, TAU); c.fill();
    // eyes
    const ey = -24, lx = look * 3;
    const open = face !== 'hurt';
    if (open) {
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-8, ey, 6.4, face === 'scared' ? 8 : 7, 0, 0, TAU); c.ellipse(8, ey, 6.4, face === 'scared' ? 8 : 7, 0, 0, TAU); c.fill();
      c.fillStyle = '#212121'; c.beginPath(); c.arc(-8 + lx, ey + 1, face === 'scared' ? 2.2 : 3.2, 0, TAU); c.arc(8 + lx, ey + 1, face === 'scared' ? 2.2 : 3.2, 0, TAU); c.fill();
    } else { c.strokeStyle = '#212121'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-12, ey - 4); c.lineTo(-4, ey + 4); c.moveTo(-4, ey - 4); c.lineTo(-12, ey + 4); c.moveTo(4, ey - 4); c.lineTo(12, ey + 4); c.moveTo(12, ey - 4); c.lineTo(4, ey + 4); c.stroke(); }
    // mouth
    c.strokeStyle = '#7a1740'; c.fillStyle = '#7a1740'; c.lineWidth = 2.4;
    if (face === 'happy') { c.beginPath(); c.arc(0, -15, 6, 0.1, Math.PI - 0.1); c.closePath(); c.fill(); }
    else if (face === 'scared') { c.beginPath(); c.ellipse(0, -12, 4, 5, 0, 0, TAU); c.fill(); }
    else { c.beginPath(); c.moveTo(-6, -11); c.quadraticCurveTo(0, -17, 6, -11); c.stroke(); }
    c.restore();
    if (shield) { c.strokeStyle = 'rgba(128,216,255,0.9)'; c.lineWidth = 3; c.fillStyle = 'rgba(128,216,255,0.2)'; c.beginPath(); c.arc(x, y - 22 * sy, 36, 0, TAU); c.fill(); c.stroke(); }
    if (P && P.jet > 0 && S.mode === 'play') { /* flame via particles */ }
    c.globalAlpha = 1;
  }

  function drawSponge(c) {
    const y = scr(S.sponge);
    if (y > H + 40) return;
    for (const b of bubbles) { const by = scr(b.y); c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1.6; c.beginPath(); c.arc(b.x, by, b.r, 0, TAU); c.stroke(); }
    const g = c.createLinearGradient(0, y, 0, y + 80); g.addColorStop(0, '#ffe34d'); g.addColorStop(1, '#f5c400');
    c.fillStyle = g; c.beginPath(); c.moveTo(0, H + 5);
    for (let x = 0; x <= W; x += 24) c.lineTo(x, y + Math.sin(x * 0.05 + S.t * 3) * 6);
    c.lineTo(W, H + 5); c.closePath(); c.fill();
    c.fillStyle = 'rgba(190,140,0,0.55)';
    for (let i = 0; i < 26; i++) { const hx = (i * 97) % W, hy = y + 14 + ((i * 53) % 90); c.beginPath(); c.ellipse(hx, hy, 6 + (i % 4) * 2, 4 + (i % 3) * 2, 0, 0, TAU); c.fill(); }
    // foam
    c.fillStyle = '#ffffff';
    for (let x = 0; x < W; x += 30) { c.beginPath(); c.arc(x + Math.sin(S.t * 2 + x) * 6, y - 2 + Math.sin(x * 0.05 + S.t * 3) * 6, 10 + (x % 3) * 3, 0, TAU); c.fill(); }
    // angry eyes
    for (const ex of [W * 0.3, W * 0.7]) { const ey = y + 40; c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ex, ey, 24, 28, 0, 0, TAU); c.fill(); c.fillStyle = '#212121'; const lookx = clamp((P ? P.x : W / 2) - ex, -1, 1) * 0 + clamp(((P ? P.x : W / 2) - ex) * 0.04, -8, 8); c.beginPath(); c.arc(ex + lookx, ey - 6, 9, 0, TAU); c.fill(); c.strokeStyle = '#7a4e00'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(ex - 28, ey - 38); c.lineTo(ex + 20 * (ex < W / 2 ? 1 : -1), ey - 18); c.stroke(); }
    c.fillStyle = '#7a1740'; c.beginPath(); c.arc(W / 2, y + 96, 26, Math.PI + 0.3, TAU - 0.3); c.lineWidth = 6; c.strokeStyle = '#7a1740'; c.stroke();
  }

  function drawHUD(c) {
    PG.ui.text(c, S.maxAlt + ' m', 22, 40, { size: 44, align: 'left', color: '#fff', stroke: '#6b2c4f', scale: 1 });
    PG.ui.text(c, 'BEST ' + best + ' m    sprinkles ' + S.sprinkles, 24, 76, { size: 16, align: 'left', color: '#fff', stroke: '#6b2c4f' });
    for (let i = 0; i < 3; i++) PG.ui.heart(c, W - 34 - i * 40, 34, 15, i < S.hearts ? '#ff4f93' : 'rgba(60,20,40,0.4)', '#6b2c4f');
    if (P && P.jet > 0) PG.ui.text(c, 'JETPACK ' + P.jet.toFixed(1), W - 40, 74, { size: 18, align: 'right', color: '#ffe082', stroke: '#6b2c4f' });
    if (S.banner) {
      const b = S.banner, k = PG.ease.outBack(clamp((3 - b.t) / 0.4 + 0.01, 0, 1)), al = clamp(b.t / 0.4, 0, 1);
      PG.ui.text(c, b.text, W / 2, 120, { size: 44, color: '#fff', stroke: '#6b2c4f', scale: k, alpha: al, shadow: 'rgba(0,0,0,0.25)' });
      PG.ui.text(c, b.line, W / 2, 160, { size: 20, color: '#fff', stroke: '#6b2c4f', alpha: al });
    }
    if (S.mode === 'play' && S.maxAlt < 6) PG.ui.text(c, 'Arrows / mouse to steer - you bounce by yourself!', W / 2, H - 24, { size: 20, color: '#fff', stroke: '#6b2c4f' });
  }

  function drawTitle(c) {
    const t = S.t;
    PG.ui.text(c, 'JELLY', W / 2, 96, { size: 104, color: '#ff6fa5', stroke: '#6b2c4f', shadow: 'rgba(0,0,0,0.25)', rotate: -0.04 + Math.sin(t * 1.5) * 0.012 });
    PG.ui.text(c, 'JUMP', W / 2, 184, { size: 84, color: '#fff3b0', stroke: '#6b2c4f', shadow: 'rgba(0,0,0,0.25)', rotate: 0.03 + Math.sin(t * 1.3) * 0.01 });
    PG.ui.text(c, 'Escape the sponge. Wobble responsibly.', W / 2, 244, { size: 24, color: '#fff', stroke: '#6b2c4f' });
    PG.ui.button(game, c, { x: W / 2 - 110, y: 400 + Math.sin(t * 5) * 2, w: 220, h: 64, label: 'PLAY', color: '#ff4f93', size: 36 });
    PG.ui.panel(c, 8, 296, 196, 160, { color: 'rgba(60,20,40,0.7)', radius: 14 });
    PG.ui.text(c, 'Steer: arrows / A D', 108, 328, { size: 16, color: '#fff' });
    PG.ui.text(c, 'or mouse / touch', 108, 352, { size: 16, color: '#fff' });
    PG.ui.text(c, 'Stomp enemies from above', 108, 384, { size: 13, color: '#ffe082' });
    PG.ui.text(c, 'Grab jetpacks + bubbles', 108, 408, { size: 13, color: '#80d8ff' });
    PG.ui.text(c, 'Marshmallow = mega bounce', 108, 432, { size: 13, color: '#ffc2dc' });
    if (best > 0) PG.ui.text(c, 'BEST ' + best + ' m', W - 30, 34, { size: 24, align: 'right', color: '#fff', stroke: '#6b2c4f' });
  }

  function drawOver(c) {
    const k = PG.ease.outBack(clamp(S.timer / 0.5, 0, 1));
    c.fillStyle = 'rgba(40,10,30,' + 0.5 * clamp(S.timer / 0.4, 0, 1) + ')'; c.fillRect(0, 0, W, H);
    c.save(); c.translate(W / 2, H / 2); c.scale(k, k);
    PG.ui.panel(c, -250, -165, 500, 330, { color: 'rgba(70,24,52,0.96)', stroke: '#ff9ec4', radius: 24 });
    PG.ui.text(c, 'SPONGED!', 0, -120, { size: 58, color: '#ffe34d', stroke: '#4a1a33' });
    let rank = RANKS[0][1]; RANKS.forEach((r) => { if (S.maxAlt >= r[0]) rank = r[1]; });
    PG.ui.text(c, '"' + rank + '"', 0, -72, { size: 26, color: '#ff9ec4' });
    PG.ui.text(c, S.maxAlt + ' m', 0, -22, { size: 70, color: '#fff', stroke: '#4a1a33' });
    if (S.newBest) PG.ui.text(c, 'NEW BEST!', 0, 26, { size: 26, color: '#b5ff6f', stroke: '#4a1a33', scale: 1 + Math.sin(S.t * 8) * 0.06 });
    else PG.ui.text(c, 'Best ' + best + ' m', 0, 26, { size: 22, color: '#e6b3cc' });
    PG.ui.text(c, 'Sprinkles ' + S.sprinkles + '    Enemies squashed ' + S.stomps + '    Score ' + S.score, 0, 66, { size: 18, color: '#ffd1e8' });
    if (S.timer > 0.8) PG.ui.text(c, 'Press SPACE or tap to bounce again', 0, 120, { size: 24, color: '#fff', scale: 1 + Math.sin(S.t * 6) * 0.03 });
    c.restore();
  }

  if (typeof window !== 'undefined') window.__jelly = { S: S, get P() { return P; }, get plats() { return plats; } };
  game.setScene(scene);
  game.start();
})();
