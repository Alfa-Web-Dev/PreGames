/* PIGEON BOMBARDIER  -  PreGames
 * Fly over the city, rain justice on the unsuspecting public.
 * Chain hits for combos, dodge angry grandpa's flying shoes, beware umbrellas (karma!).
 * Controls: mouse / arrows / WASD to fly, click / Space to drop. P pause, M mute, F fullscreen.
 */
(function () {
  'use strict';

  const W = 960, H = 540, GROUND = 430;
  const TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'pigeon-bombardier', title: 'Pigeon Bombardier', width: W, height: H, bg: '#8fd3ff' });
  const fx = game.fx, audio = game.audio, input = game.input;

  /* ------------------------------------------------------------------ */
  /* Static art (rendered once into offscreen canvases)                  */
  /* ------------------------------------------------------------------ */
  const TILE = 1280;

  const skyArt = PG.offscreen(W, H, (c) => {
    const g = c.createLinearGradient(0, 0, 0, GROUND);
    g.addColorStop(0, '#4aaeff');
    g.addColorStop(0.65, '#b6e3ff');
    g.addColorStop(1, '#eaf8ff');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const sg = c.createRadialGradient(780, 100, 10, 780, 100, 190);
    sg.addColorStop(0, 'rgba(255,250,200,1)');
    sg.addColorStop(0.25, 'rgba(255,240,170,0.85)');
    sg.addColorStop(1, 'rgba(255,240,170,0)');
    c.fillStyle = sg; c.fillRect(580, 0, 400, 320);
    c.fillStyle = '#fff7c2'; c.beginPath(); c.arc(780, 100, 38, 0, TAU); c.fill();
  }, 1);

  function makeSkyline(seed, baseY, minH, maxH, palette, kind) {
    return PG.offscreen(TILE, H, (c) => {
      const r = PG.seeded(seed);
      let x = 0;
      while (x < TILE) {
        let w = 70 + r() * 90;
        if (TILE - x < 160) w = TILE - x;
        const h = minH + r() * (maxH - minH);
        const col = palette[Math.floor(r() * palette.length)];
        const top = baseY - h;
        c.fillStyle = col; c.fillRect(x, top, w, h + (H - baseY));
        c.fillStyle = PG.shade(col, -0.12); c.fillRect(x + w - 7, top, 7, h + (H - baseY));
        c.fillStyle = PG.shade(col, 0.14); c.fillRect(x, top, w, 5);
        if (kind === 'shops') {
          // storefront row + striped awning
          const aw = ['#e63946', '#2a9d8f', '#f4a261', '#7b2cbf', '#118ab2'][Math.floor(r() * 5)];
          const ay = baseY - 66;
          for (let sx = x + 4; sx < x + w - 4; sx += 14) {
            c.fillStyle = ((sx - x) / 14) % 2 < 1 ? aw : '#fff';
            c.beginPath(); c.moveTo(sx, ay); c.lineTo(Math.min(sx + 14, x + w - 4), ay); c.lineTo(Math.min(sx + 14, x + w - 4) + 3, ay + 16); c.lineTo(sx + 3, ay + 16); c.closePath(); c.fill();
          }
          c.fillStyle = 'rgba(30,50,80,0.85)'; c.fillRect(x + 10, baseY - 46, w - 38, 40);
          c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(x + 12, baseY - 44, (w - 38) * 0.35, 36);
          c.fillStyle = PG.shade(col, -0.35); c.fillRect(x + w - 22, baseY - 44, 14, 42);
          c.fillStyle = '#ffd166'; c.beginPath(); c.arc(x + w - 11, baseY - 22, 1.6, 0, TAU); c.fill();
          for (let wx = x + 12; wx < x + w - 24; wx += 24)
            for (let wy = top + 14; wy < baseY - 84; wy += 26) {
              c.fillStyle = r() < 0.3 ? 'rgba(255,240,170,0.8)' : 'rgba(255,255,255,0.35)';
              c.fillRect(wx, wy, 14, 17);
            }
          if (r() < 0.45) { c.fillStyle = PG.shade(col, -0.25); c.fillRect(x + w * 0.5 - 14, top - 16, 28, 16); c.fillRect(x + w * 0.5 - 2, top - 30, 4, 14); }
        } else {
          for (let wx = x + 9; wx < x + w - 12; wx += 15)
            for (let wy = top + 12; wy < baseY - 8; wy += 19) {
              c.fillStyle = r() < 0.22 ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.22)';
              c.fillRect(wx, wy, 9, 11);
            }
          if (r() < 0.4) { c.fillStyle = PG.shade(col, -0.2); c.fillRect(x + w / 2 - 1.5, top - 26, 3, 26); }
          else if (r() < 0.5) { c.fillStyle = PG.shade(col, -0.18); c.fillRect(x + 10, top - 14, 22, 14); }
        }
        x += w;
      }
    }, 1);
  }
  const farArt = makeSkyline(11, 360, 90, 210, ['#b8d4ef', '#a9c8e8', '#c4dcf2'], 'tower');
  const midArt = makeSkyline(23, 405, 80, 175, ['#86abd3', '#7ba1cc', '#90b3d8'], 'tower');
  const nearArt = makeSkyline(37, GROUND - 4, 120, 215, ['#e07a5f', '#f2cc8f', '#81b29a', '#f4a261', '#cdb4db', '#8ecae6'], 'shops');

  const groundArt = PG.offscreen(TILE, H - (GROUND - 14), (c, w, h) => {
    const y0 = 14; // local origin is GROUND-14
    c.fillStyle = '#cfd3da'; c.fillRect(0, 0, w, 54);
    c.fillStyle = '#e6e9ee'; c.fillRect(0, 0, w, 6);
    c.strokeStyle = 'rgba(0,0,0,0.10)'; c.lineWidth = 2;
    for (let x = 0; x < w; x += 80) { c.beginPath(); c.moveTo(x, 6); c.lineTo(x - 14, 54); c.stroke(); }
    c.fillStyle = '#9aa0ab'; c.fillRect(0, 48, w, 12);
    c.fillStyle = '#7d838f'; c.fillRect(0, 58, w, 4);
    c.fillStyle = '#3b3f47'; c.fillRect(0, 62, w, h - 62);
    c.fillStyle = '#f4d35e';
    for (let x = 0; x < w; x += 160) c.fillRect(x, 100, 80, 5);
    void y0;
  }, 1);

  /* ------------------------------------------------------------------ */
  /* Definitions                                                         */
  /* ------------------------------------------------------------------ */
  const DEF = {
    suit: { name: 'Businessman', h: 98, w: 50, pts: 100, walk: 46, skin: '#f1c27d', body: '#455a64', pants: '#263238', shoe: '#111', hair: '#3e2723', stun: 0.9,
      quotes: ['MY SUIT!', 'Not the Armani!', 'MERGER RUINED!', 'I HAD A MEETING!', 'Seriously?!', 'TAXI!!'] },
    tourist: { name: 'Tourist', h: 98, w: 56, pts: 150, walk: 34, skin: '#e0ac69', body: '#ff7043', pants: '#fff3e0', shoe: '#5d4037', hair: '#212121', stun: 1.0,
      quotes: ['MY SELFIE!', 'Mamma mia!', 'Oh no, my hat!', 'Souvenir?!', 'SMILE! ...ew'] },
    vendor: { name: 'Ice-cream man', h: 108, w: 100, hl: 26, hr: 74, pts: 250, walk: 22, skin: '#ffcc9c', body: '#ffffff', pants: '#90caf9', shoe: '#37474f', hair: '#6d4c41', stun: 1.1,
      quotes: ['MY ICE CREAM!', 'Extra topping?!', 'Customer service!', 'Ice SCREAM!'] },
    mayor: { name: 'The Mayor', h: 106, w: 58, pts: 500, walk: 92, scale: 1.08, skin: '#f5c9a0', body: '#ffd54f', pants: '#ffca28', shoe: '#3e2723', hair: '#ffffff', stun: 1.2, golden: true,
      quotes: ['I WILL SUE THE SKY!', 'Re-election ruined!', 'MY GOLDEN SUIT!', 'DEMAND A RECOUNT!'] },
    statue: { name: 'Statue', h: 134, w: 62, pts: 200, walk: 0, stun: 0, quotes: ['*stone silence*', 'Free hat!', 'It is art.', '...'] },
    grandpa: { name: 'Grumpy Grandpa', h: 90, w: 44, pts: 300, walk: 30, hazard: true, skin: '#f1c9a5', body: '#8d6e63', pants: '#757575', shoe: '#4e342e', hair: '#eceff1', stun: 1.6,
      quotes: ['GET OFF MY LAWN!', 'Back in my day!', 'KIDS THESE DAYS!', 'BAH!'] },
    umbrella: { name: 'Umbrella lady', h: 98, w: 56, pts: 0, walk: 36, hazard: true, deflect: true, skin: '#f1c27d', body: '#7e57c2', pants: '#4527a0', shoe: '#212121', hair: '#6d4c41', stun: 0, quotes: ['Nice try, birdie!', 'Not today!', 'Hah!'] },
  };

  const SCORE_TITLES = [
    [0, 'Pavement Pigeon'], [500, 'Mildly Annoying'], [1500, 'Public Nuisance'], [3000, 'Certified Menace'], [5500, 'Sultan of Splat'], [9000, 'Legend of the Skies'],
  ];

  /* ------------------------------------------------------------------ */
  /* State                                                               */
  /* ------------------------------------------------------------------ */
  let best = PG.save.get('pb-best', 0);
  const S = { mode: 'title', t: 0, time: 0, level: 0, spawnT: 1, pickupT: 9, dieT: 0, overT: 0, newBest: false, shake: 0 };
  let score = 0, shownScore = 0, lives = 3, combo = 0, ammo = 5, speed = 150, scroll = 0, scorePop = 0, ammoShake = 0;
  let stats = { shots: 0, hits: 0, bestCombo: 0, misses: 0 };
  let actors = [], poops = [], shoes = [], decals = [], pickups = [];
  let pigeon;
  const clouds = [], streaks = [], cars = [];

  for (let i = 0; i < 7; i++) clouds.push({ x: rand(0, W), y: rand(30, 220), s: rand(0.7, 1.5), v: rand(6, 16) });
  for (let i = 0; i < 16; i++) streaks.push({ x: rand(0, W), y: rand(40, 400), len: rand(30, 90), k: rand(1.4, 2.6) });
  for (let i = 0; i < 3; i++) cars.push(makeCar(rand(0, W * 2)));

  function makeCar(x) {
    const dir = Math.random() < 0.5 ? -1 : 1;
    return { x: x, dir: dir, v: rand(120, 260), color: pick(['#e63946', '#ffb703', '#06d6a0', '#118ab2', '#ef476f', '#8338ec']), y: dir < 0 ? 485 : 510 };
  }

  function newPigeon() {
    return { x: 250, y: 190, tx: 250, ty: 190, vx: 0, vy: 0, tilt: 0, flap: 0, drop: 0, cd: 0, inv: 0, turbo: 0, useKeys: true, dead: false, fvy: 0, shades: false };
  }
  pigeon = newPigeon();

  function resetRun() {
    score = 0; shownScore = 0; lives = 3; combo = 0; ammo = 5; S.time = 0; S.level = 0; S.spawnT = 1.0; S.pickupT = 10; S.newBest = false;
    stats = { shots: 0, hits: 0, bestCombo: 0, misses: 0 };
    actors.length = 0; poops.length = 0; shoes.length = 0; decals.length = 0; pickups.length = 0;
    fx.clear();
    pigeon = newPigeon();
  }

  function startGame() {
    resetRun();
    S.mode = 'play';
    audio.unlock();
    audio.sfx('coo');
    audio.sfx('powerup');
    audio.music.start(SONG);
    game.report('start');
  }

  function comboMult() { return 1 + Math.min(4, Math.floor(combo / 3) * 0.5); }

  /* ------------------------------------------------------------------ */
  /* Music                                                               */
  /* ------------------------------------------------------------------ */
  const SONG = (function () {
    const chords = [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]];
    const bass = [], arp = [], lead = [];
    const r = PG.seeded(5);
    const penta = [72, 74, 76, 79, 81, 84];
    chords.forEach((ch) => {
      [1, 0, 0, 1, 0, 1, 0, 0].forEach((on) => bass.push(on ? ch[0] - 12 : 0));
      for (let i = 0; i < 8; i++) arp.push(i % 4 === 3 ? 0 : ch[i % 3] + 12);
      for (let i = 0; i < 8; i++) lead.push(r() < 0.55 ? penta[Math.floor(r() * penta.length)] : 0);
    });
    return { bpm: 134, bass: bass, arp: arp, lead: lead, leadType: 'square', drums: 'k.h.s.h.k.hks.h.' };
  })();

  /* ------------------------------------------------------------------ */
  /* Actors                                                              */
  /* ------------------------------------------------------------------ */
  function spawnActor(type, x) {
    const d = DEF[type];
    const a = { type: type, def: d, x: x, dir: d.walk ? (Math.random() < 0.65 ? -1 : 1) : 1, phase: rand(0, TAU), hit: false, stun: 0, splat: null, bubble: null, cool: rand(0.4, 1.2), wind: 0, age: 0, deflectT: 0 };
    if (type === 'statue') a.dir = 1;
    actors.push(a);
    return a;
  }

  function pickType(dangerOk) {
    const t = S.time;
    const pool = [['suit', 4], ['tourist', 3], ['statue', 1.1]];
    if (t > 6 || !dangerOk) pool.push(['vendor', 1.5]);
    if (t > 18 && dangerOk) pool.push(['mayor', 0.5]);
    if (t > 12 && dangerOk) pool.push(['umbrella', 2]);
    if (t > 26 && dangerOk) pool.push(['grandpa', 1.8]);
    let sum = 0; pool.forEach((p) => (sum += p[1]));
    let r = Math.random() * sum;
    for (let i = 0; i < pool.length; i++) { r -= pool[i][1]; if (r <= 0) return pool[i][0]; }
    return 'suit';
  }

  function hitRect(a) {
    const d = a.def;
    let l = d.hl !== undefined ? d.hl : d.w / 2, r = d.hr !== undefined ? d.hr : d.w / 2;
    if (a.dir < 0) { const t = l; l = r; r = t; }
    return { x0: a.x - l, x1: a.x + r, top: GROUND - d.h };
  }

  function updateActors(dt, active) {
    for (let i = actors.length - 1; i >= 0; i--) {
      const a = actors[i], d = a.def;
      a.age += dt;
      a.phase += dt * 9;
      if (a.stun > 0) a.stun -= dt;
      if (a.deflectT > 0) a.deflectT -= dt;
      if (a.bubble) { a.bubble.t -= dt; if (a.bubble.t <= 0) a.bubble = null; }
      if (a.splat) a.splat.age += dt;
      const move = a.stun > 0 ? 0 : a.dir * d.walk * (a.hit ? 1.9 : 1);
      a.x += (-speed + move) * dt;
      if (active && a.type === 'grandpa' && !a.hit) {
        a.cool -= dt;
        if (a.wind > 0) {
          a.wind -= dt;
          if (a.wind <= 0) throwShoe(a);
        } else if (a.cool <= 0 && a.x > pigeon.x - 20 && a.x < pigeon.x + 380 && a.x < W - 30) {
          a.wind = 0.55; audio.sfx('honk', 1.6);
          a.cool = Math.max(1.0, 1.9 - S.level * 0.1);
        }
      }
      if (a.x < -170) actors.splice(i, 1);
    }
  }

  function throwShoe(a) {
    const px = pigeon.x, py = pigeon.y;
    const sx = a.x + 6, sy = GROUND - 74;
    const T = 0.9, g = 520;
    shoes.push({ x: sx, y: sy, vx: (px - sx) / T, vy: (py - sy - 0.5 * g * T * T) / T, rot: 0, vr: rand(8, 14) * (Math.random() < 0.5 ? -1 : 1) });
    audio.sfx('whoosh', 1.3);
  }

  function spawnLogic(dt, dangerOk) {
    S.spawnT -= dt;
    if (S.spawnT <= 0) {
      const type = pickType(dangerOk);
      spawnActor(type, W + 90);
      if (dangerOk && type === 'suit' && Math.random() < 0.3) { spawnActor('suit', W + 170); }
      const base = dangerOk ? Math.max(0.5, 1.15 - S.level * 0.06) : 1.4;
      S.spawnT = rand(base * 0.55, base * 1.3);
    }
    if (dangerOk) {
      S.pickupT -= dt;
      if (S.pickupT <= 0) {
        S.pickupT = rand(13, 20);
        const heal = lives < 3 && Math.random() < 0.5;
        pickups.push({ type: heal ? 'pizza' : 'corn', x: W + 40, y: rand(110, 290), t: 0 });
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Poop / hits                                                         */
  /* ------------------------------------------------------------------ */
  function dropPoop() {
    const p = pigeon;
    poops.push({ x: p.x - 16, y: p.y + 12, vx: p.vx * 0.55, vy: 80, karma: false, rot: 0 });
    p.drop = 0.2;
    stats.shots++;
    audio.sfx('plop', rand(0.9, 1.15));
  }

  function chimeSemis(n) { const L = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; return L[Math.min(n, L.length - 1)]; }

  function onHit(poop, a) {
    const d = a.def;
    const r = hitRect(a);
    const s = d.scale || 1;
    if (!a.hit) {
      a.hit = true; a.stun = d.stun || 0.9;
      combo++; stats.hits++; stats.bestCombo = Math.max(stats.bestCombo, combo);
      const mult = comboMult();
      const pts = Math.round(d.pts * mult);
      score += pts; scorePop = 0.25;
      a.bubble = { text: pick(d.quotes), t: 1.8 };
      fx.text(a.x, GROUND - d.h - 26, '+' + pts, { color: combo >= 3 ? '#ffd166' : '#ffffff', size: 26 + Math.min(combo, 8) * 2 });
      if (combo >= 3 && combo % 3 === 0) fx.text(pigeon.x + 40, pigeon.y - 44, 'x' + comboMult() + ' COMBO!', { color: '#ff9f1c', size: 30, life: 1.2 });
      audio.sfx('chime', chimeSemis(combo - 1));
      if (d.golden) {
        audio.sfx('win'); fx.flash('#ffd54f', 0.45); fx.shake(10); game.hitstop(0.1);
        fx.burst(a.x, GROUND - d.h * 0.5, { count: 34, color: ['#ffd54f', '#fff59d', '#ffffff'], speed: 380, gravity: 500, size: 6, shape: 'square', life: 1.0 });
        fx.text(a.x, GROUND - d.h - 58, 'THE MAYOR!!', { color: '#ffd54f', size: 34, life: 1.4 });
      } else {
        fx.shake(3.5 + Math.min(combo, 6) * 0.6); game.hitstop(0.04);
      }
      if (d.hazard) fx.text(a.x, GROUND - d.h - 58, 'REVENGE!', { color: '#80ed99', size: 28, life: 1.2 });
    } else {
      fx.shake(1.5);
    }
    audio.sfx('splat', rand(0.9, 1.2));
    const lx = clamp(((poop.x - a.x) * a.dir) / s, -d.w / 2 / s, d.w / 2 / s);
    const ly = clamp((poop.y - GROUND) / s, -d.h / s, -d.h / s + 8);
    if (!a.splat || !a.hit) a.splat = { lx: lx, ly: ly, size: rand(8, 11), age: 0 };
    fx.burst(poop.x, poop.y, { count: 14, color: ['#ffffff', '#e8f5e9', '#c5e1a5'], speed: 250, gravity: 600, size: 4, life: 0.5 });
    void r;
  }

  function deflect(poop, a) {
    a.deflectT = 0.35;
    a.bubble = { text: pick(a.def.quotes), t: 1.4 };
    audio.sfx('boing', 1.2);
    fx.burst(poop.x, poop.y, { count: 8, color: ['#ffffff', '#ede7f6'], speed: 160, gravity: 500, size: 3.5, life: 0.4 });
    combo = 0;
    poop.karma = true;
    poop.vy = -rand(520, 640);
    poop.vx = (pigeon.x - poop.x) * 0.7 + rand(-40, 40);
    fx.text(poop.x, poop.y - 20, 'BOING!', { color: '#d1c4e9', size: 22 });
  }

  function updatePoops(dt, active) {
    for (let i = poops.length - 1; i >= 0; i--) {
      const p = poops[i];
      p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 6;
      p.vx -= 0; // world is camera-relative; poop keeps pigeon's momentum
      let gone = false;
      if (p.karma) {
        if (active && Math.hypot(p.x - pigeon.x, p.y - pigeon.y) < 28) {
          if (hurtPigeon('KARMA!')) { fx.burst(p.x, p.y, { count: 16, color: ['#fff', '#c5e1a5'], speed: 260, size: 4 }); }
          gone = true;
        }
        if (p.y > GROUND - 2 || p.y < -80) gone = true;
        if (p.y > GROUND - 2) decals.push({ x: p.x, size: rand(10, 14), age: 0 });
      } else {
        if (active) {
          for (let j = 0; j < actors.length && !gone; j++) {
            const a = actors[j];
            if (a.def.deflect) {
              if (p.vy > 0 && p.x > a.x - 40 && p.x < a.x + 40 && p.y > GROUND - 142 && p.y < GROUND - 104) { deflect(p, a); break; }
              continue;
            }
            const r = hitRect(a);
            if (p.x > r.x0 - 2 && p.x < r.x1 + 2 && p.y > r.top && p.y < GROUND + 2) { onHit(p, a); gone = true; }
          }
        }
        if (!gone && !p.karma && p.y >= GROUND - 2) {
          gone = true;
          decals.push({ x: p.x, size: rand(10, 15), age: 0 });
          fx.burst(p.x, GROUND - 4, { count: 8, color: ['#ffffff', '#cfd8dc'], speed: 160, angle: -Math.PI / 2, spread: 1.2, gravity: 500, size: 3, life: 0.4 });
          audio.sfx('pop', 0.9);
          if (active) {
            stats.misses++;
            if (combo >= 2) fx.text(p.x, GROUND - 40, 'combo lost...', { color: '#ffcdd2', size: 20 });
            combo = 0;
          }
        }
      }
      if (gone || p.y > H + 50) poops.splice(i, 1);
    }
    for (let i = decals.length - 1; i >= 0; i--) {
      const d = decals[i];
      d.age += dt; d.x -= speed * dt;
      if (d.x < -40 || d.age > 7) decals.splice(i, 1);
    }
  }

  function updateShoes(dt, active) {
    for (let i = shoes.length - 1; i >= 0; i--) {
      const s = shoes[i];
      s.vy += 520 * dt; s.x += s.vx * dt - speed * dt * 0.0; s.y += s.vy * dt; s.rot += s.vr * dt;
      s.x -= speed * dt * 0.0;
      if (active && Math.hypot(s.x - pigeon.x, s.y - pigeon.y) < 30) { hurtPigeon('SHOE TO THE FACE!'); shoes.splice(i, 1); continue; }
      if (s.y > GROUND + 12 || s.x < -60 || s.x > W + 60) shoes.splice(i, 1);
    }
  }

  function hurtPigeon(why) {
    if (pigeon.inv > 0 || S.mode !== 'play') return false;
    lives--; combo = 0; pigeon.inv = 1.9;
    fx.shake(12); game.hitstop(0.1); fx.flash('#ff5252', 0.4);
    audio.sfx('hurt');
    fx.burst(pigeon.x, pigeon.y, { count: 20, color: ['#cfd8dc', '#b0bec5', '#eceff1'], speed: 300, gravity: 140, drag: 2, size: 5, shape: 'square', life: 1.0 });
    fx.text(pigeon.x, pigeon.y - 50, why, { color: '#ff8a80', size: 28, life: 1.3 });
    pigeon.ty = Math.min(300, pigeon.ty + 70);
    if (lives <= 0) die();
    return true;
  }

  function die() {
    S.mode = 'dying'; S.dieT = 0;
    pigeon.dead = true; pigeon.fvy = -330; pigeon.tilt = 0;
    audio.music.stop(); audio.sfx('lose');
    poops.length = 0;
  }

  function finishRun() {
    S.mode = 'over'; S.overT = 0;
    S.newBest = score > best;
    if (S.newBest) { best = score; PG.save.set('pb-best', best); }
    game.report('gameover', { score: score, best: best, hits: stats.hits });
  }

  /* ------------------------------------------------------------------ */
  /* Pigeon                                                              */
  /* ------------------------------------------------------------------ */
  function updatePigeon(dt) {
    const p = pigeon, ptr = input.pointer;
    const ox = p.x, oy = p.y;
    const ax = input.axisX(), ay = input.axisY();
    if (ax || ay) { p.useKeys = true; p.tx += ax * 360 * dt; p.ty += ay * 360 * dt; }
    else if (ptr.moved) p.useKeys = false;
    if (!p.useKeys) { p.tx = ptr.x; p.ty = ptr.y; }
    p.tx = clamp(p.tx, 110, 560); p.ty = clamp(p.ty, 60, 300);
    p.x = PG.damp(p.x, p.tx, 8, dt); p.y = PG.damp(p.y, p.ty, 8, dt);
    p.vx = (p.x - ox) / dt; p.vy = (p.y - oy) / dt;
    p.tilt = PG.damp(p.tilt, clamp(p.vy * 0.0013, -0.42, 0.5), 10, dt);
    p.flap += dt * (16 + clamp(-p.vy * 0.03, 0, 10));
    if (p.drop > 0) p.drop -= dt;
    if (p.inv > 0) p.inv -= dt;
    if (p.cd > 0) p.cd -= dt;
    p.shades = combo >= 4;
    if (p.turbo > 0) {
      p.turbo -= dt;
      if (Math.random() < 0.6) fx.burst(p.x - 24, p.y + 4, { count: 1, color: ['#ffe082', '#ffca28'], speed: 40, gravity: 0, size: 4, life: 0.4 });
      if (p.turbo <= 0) fx.text(p.x, p.y - 40, 'turbo over', { size: 20, color: '#ffe082' });
    }
    const turbo = p.turbo > 0;
    ammo = Math.min(5, ammo + dt / 0.55);
    if (ammoShake > 0) ammoShake -= dt;
    const want = input.pressed('Space', 'KeyX', 'KeyZ', 'Enter') || ptr.pressed || (turbo && (input.down('Space', 'KeyX') || ptr.down));
    if (want && p.cd <= 0) {
      if (turbo || ammo >= 1) { if (!turbo) ammo -= 1; dropPoop(); p.cd = turbo ? 0.09 : 0.18; }
      else { audio.sfx('tick', 0.6); ammoShake = 0.3; p.cd = 0.15; }
    }
    // pickups
    for (let i = pickups.length - 1; i >= 0; i--) {
      const k = pickups[i];
      k.t += dt; k.x -= speed * dt;
      if (Math.hypot(k.x - p.x, k.y + Math.sin(k.t * 4) * 6 - p.y) < 36) {
        if (k.type === 'corn') {
          p.turbo = 6; ammo = 5;
          fx.text(p.x, p.y - 44, 'TURBO POOP!', { color: '#ffd54f', size: 30, life: 1.3 });
        } else {
          lives = Math.min(3, lives + 1);
          fx.text(p.x, p.y - 44, '+1 LIFE', { color: '#ff8a80', size: 30, life: 1.3 });
        }
        audio.sfx('powerup');
        fx.burst(k.x, k.y, { count: 18, color: ['#ffd54f', '#fff59d', '#ffffff'], speed: 260, gravity: 0, size: 5, life: 0.6 });
        pickups.splice(i, 1);
      } else if (k.x < -50) pickups.splice(i, 1);
    }
  }

  function updateDying(dt) {
    const p = pigeon;
    S.dieT += dt;
    p.fvy += 950 * dt; p.y += p.fvy * dt; p.x -= speed * dt * 0.6; p.tilt += dt * 9;
    if (p.y >= GROUND - 12) {
      p.y = GROUND - 12;
      audio.sfx('thud'); fx.shake(10);
      fx.burst(p.x, p.y, { count: 22, color: ['#cfd8dc', '#b0bec5', '#eceff1'], speed: 300, gravity: 200, drag: 2, size: 5, shape: 'square', life: 1.2 });
      p.tilt = 0.4;
      finishRun();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Scene                                                               */
  /* ------------------------------------------------------------------ */
  function updateBackground(dt) {
    for (const c of clouds) { c.x -= (c.v + speed * 0.05) * dt; if (c.x < -140) { c.x = W + 140; c.y = rand(30, 220); } }
    for (const s of streaks) { s.x -= speed * s.k * dt; if (s.x < -120) { s.x = W + rand(0, 200); s.y = rand(40, 400); } }
    for (const c of cars) {
      c.x += (c.dir * c.v - speed) * dt;
      if (c.x < -160 || c.x > W + 400) { Object.assign(c, makeCar(c.dir > 0 ? -150 : W + rand(100, 500))); if (c.dir < 0) c.x = W + rand(100, 600); }
    }
  }

  const scene = {
    enter() { S.mode = 'title'; S.t = 0; },
    update(dt) {
      S.t += dt;
      const target = S.mode === 'title' ? 150 : S.mode === 'over' ? 110 : S.mode === 'dying' ? 40 : 230 + Math.min(S.level * 22, 170);
      speed = PG.damp(speed, target, 2.5, dt);
      scroll += speed * dt;
      updateBackground(dt);
      if (S.mode === 'title') {
        const p = pigeon;
        p.x = 250 + Math.sin(S.t * 0.9) * 40; p.y = 175 + Math.sin(S.t * 1.7) * 26; p.vy = Math.cos(S.t * 1.7) * 44;
        p.tilt = PG.damp(p.tilt, p.vy * 0.0013, 8, dt); p.flap += dt * 16;
        spawnLogic(dt, false); updateActors(dt, false); updatePoops(dt, false);
        if (input.confirm() || input.pressed('Space', 'Enter')) startGame();
      } else if (S.mode === 'play') {
        S.time += dt;
        const lvl = Math.floor(S.time / 18);
        if (lvl > S.level) { S.level = lvl; fx.text(W / 2, 150, 'FASTER!', { size: 44, color: '#ff9f1c', life: 1.4 }); audio.sfx('whoosh'); audio.sfx('powerup', 1.2); }
        updatePigeon(dt); spawnLogic(dt, true); updateActors(dt, true); updatePoops(dt, true); updateShoes(dt, true);
      } else if (S.mode === 'dying') {
        updateDying(dt); updateActors(dt, false); updatePoops(dt, false); updateShoes(dt, false);
      } else if (S.mode === 'over') {
        S.overT += dt;
        pigeon.x -= speed * dt;
        spawnLogic(dt, false); updateActors(dt, false); updatePoops(dt, false); updateShoes(dt, false);
        if (S.overT > 0.8 && (input.confirm() || input.pressed('Space', 'Enter'))) startGame();
      }
      shownScore += (score - shownScore) * Math.min(1, dt * 10);
      if (scorePop > 0) scorePop -= dt;
    },

    draw(c) {
      // sky
      PG.blit(c, skyArt, 0, 0);
      for (const s of streaks) { c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x + s.len, s.y); c.stroke(); }
      for (const cl of clouds) drawCloud(c, cl);
      layer(c, farArt, 0.12); layer(c, midArt, 0.3); layer(c, nearArt, 0.8);
      // ground
      const gx = -((scroll) % TILE);
      c.drawImage(groundArt, gx, GROUND - 14, TILE, groundArt.logicalH); c.drawImage(groundArt, gx + TILE, GROUND - 14, TILE, groundArt.logicalH);
      for (const car of cars) drawCar(c, car);
      drawLamps(c);
      for (const d of decals) drawDecal(c, d);
      // actors (far to near by order)
      for (const a of actors) drawActor(c, a);
      for (const a of actors) if (a.bubble) drawBubble(c, a);
      for (const k of pickups) drawPickup(c, k);
      // pigeon shadow + aim guide
      if (S.mode === 'play' || S.mode === 'title') {
        const h = clamp((GROUND - pigeon.y) / 380, 0, 1);
        c.fillStyle = 'rgba(0,0,0,' + (0.28 - h * 0.14) + ')';
        c.beginPath(); c.ellipse(pigeon.x - 10, GROUND + 3, 30 - h * 12, 6 - h * 2, 0, 0, TAU); c.fill();
        if (S.mode === 'play') {
          c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2; c.setLineDash([3, 9]); c.lineCap = 'round';
          c.beginPath(); c.moveTo(pigeon.x - 16, pigeon.y + 20); c.lineTo(pigeon.x - 16, GROUND); c.stroke(); c.setLineDash([]);
        }
      }
      for (const s of shoes) drawShoe(c, s);
      for (const p of poops) drawPoop(c, p);
      drawPigeon(c, pigeon);
    },

    drawUI(c) {
      if (S.mode === 'title') drawTitle(c);
      else drawHUD(c);
      if (S.mode === 'over') drawGameOver(c);
    },
  };

  function layer(c, art, par) {
    const x = -((scroll * par) % TILE);
    c.drawImage(art, x, 0, TILE, H); c.drawImage(art, x + TILE, 0, TILE, H);
  }

  function drawCloud(c, cl) {
    c.save(); c.translate(cl.x, cl.y); c.scale(cl.s, cl.s);
    c.fillStyle = 'rgba(255,255,255,0.92)';
    [[0, 0, 26], [28, -8, 32], [60, 0, 26], [30, 8, 28]].forEach((b) => { c.beginPath(); c.arc(b[0], b[1], b[2], 0, TAU); c.fill(); });
    c.restore();
  }

  function drawLamps(c) {
    const gap = 440;
    const off = scroll % gap;
    for (let i = -1; i < 4; i++) {
      const x = i * gap - off + 120;
      c.strokeStyle = '#37474f'; c.lineWidth = 5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, GROUND + 4); c.lineTo(x, GROUND - 150); c.quadraticCurveTo(x, GROUND - 170, x + 22, GROUND - 170); c.stroke();
      c.fillStyle = '#ffe082'; c.beginPath(); c.ellipse(x + 26, GROUND - 166, 11, 6, 0, 0, TAU); c.fill();
      c.fillStyle = '#546e7a'; c.fillRect(x - 8, GROUND - 4, 16, 8);
    }
  }

  function drawCar(c, car) {
    c.save(); c.translate(car.x, car.y); c.scale(car.dir > 0 ? 1 : -1, 1);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(0, 12, 46, 6, 0, 0, TAU); c.fill();
    c.fillStyle = car.color; PG.ui.roundRect(c, -46, -16, 92, 26, 9); c.fill();
    c.fillStyle = PG.shade(car.color, -0.2); PG.ui.roundRect(c, -26, -32, 52, 22, 9); c.fill();
    c.fillStyle = '#cfe9ff'; PG.ui.roundRect(c, -22, -29, 20, 15, 4); c.fill(); PG.ui.roundRect(c, 2, -29, 20, 15, 4); c.fill();
    c.fillStyle = '#ffe082'; c.fillRect(40, -8, 6, 6);
    c.fillStyle = '#212121'; [-26, 26].forEach((wx) => { c.beginPath(); c.arc(wx, 10, 9, 0, TAU); c.fill(); });
    c.fillStyle = '#b0bec5'; [-26, 26].forEach((wx) => { c.beginPath(); c.arc(wx, 10, 4, 0, TAU); c.fill(); });
    c.restore();
  }

  function drawDecal(c, d) {
    const a = clamp(1 - Math.max(0, d.age - 4) / 3, 0, 1);
    c.globalAlpha = a;
    c.fillStyle = '#fafafa'; c.beginPath(); c.ellipse(d.x, GROUND + 6, d.size * 1.3, d.size * 0.32, 0, 0, TAU); c.fill();
    c.fillStyle = '#b5c99a'; c.beginPath(); c.ellipse(d.x + 2, GROUND + 6, d.size * 0.4, d.size * 0.12, 0, 0, TAU); c.fill();
    c.globalAlpha = 1;
  }

  function drawPoop(c, p) {
    c.save(); c.translate(p.x, p.y);
    c.rotate(clamp(Math.atan2(p.vy, p.vx) - Math.PI / 2, -0.6, 0.6));
    c.fillStyle = p.karma ? '#e1bee7' : '#fafafa';
    c.beginPath(); c.moveTo(0, -11); c.quadraticCurveTo(7, 0, 0, 7); c.quadraticCurveTo(-7, 0, 0, -11); c.fill();
    c.fillStyle = '#9ccc65'; c.beginPath(); c.arc(0, 2, 2.6, 0, TAU); c.fill();
    c.restore();
  }

  function drawShoe(c, s) {
    c.save(); c.translate(s.x, s.y); c.rotate(s.rot);
    c.fillStyle = '#5d4037'; PG.ui.roundRect(c, -13, -6, 26, 12, 5); c.fill();
    c.fillStyle = '#3e2723'; c.fillRect(-13, 3, 26, 4);
    c.fillStyle = '#8d6e63'; c.beginPath(); c.ellipse(8, -2, 6, 4, 0, 0, TAU); c.fill();
    c.restore();
  }

  function drawPickup(c, k) {
    const y = k.y + Math.sin(k.t * 4) * 6;
    c.save(); c.translate(k.x, y);
    const g = c.createRadialGradient(0, 0, 4, 0, 0, 34);
    g.addColorStop(0, 'rgba(255,245,157,0.8)'); g.addColorStop(1, 'rgba(255,245,157,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 34, 0, TAU); c.fill();
    c.rotate(Math.sin(k.t * 3) * 0.2);
    if (k.type === 'corn') {
      c.fillStyle = '#7cb342'; c.beginPath(); c.moveTo(-12, 12); c.quadraticCurveTo(-16, -6, 0, -16); c.quadraticCurveTo(-2, 0, 6, 14); c.closePath(); c.fill();
      c.fillStyle = '#ffd54f'; PG.ui.roundRect(c, -8, -14, 16, 30, 8); c.fill();
      c.fillStyle = '#ffb300'; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { c.beginPath(); c.arc(-3 + j * 6, -8 + i * 7, 1.8, 0, TAU); c.fill(); }
    } else {
      c.fillStyle = '#ffcc80'; c.beginPath(); c.moveTo(-16, -12); c.lineTo(16, -12); c.lineTo(0, 18); c.closePath(); c.fill();
      c.fillStyle = '#ef5350'; c.beginPath(); c.arc(-4, -4, 4, 0, TAU); c.arc(5, -2, 4, 0, TAU); c.arc(0, 7, 3.5, 0, TAU); c.fill();
      c.fillStyle = '#ffa726'; c.fillRect(-16, -15, 32, 4);
    }
    c.restore();
  }

  function limb(c, x1, y1, x2, y2, w, col) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
  function circ(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }

  function drawSplat(c, sp, scale) {
    const k = PG.ease.outBack(Math.min(1, sp.age / 0.15));
    const drip = Math.min(20, sp.age * 18);
    c.save(); c.translate(sp.lx, sp.ly);
    c.fillStyle = '#fafafa';
    c.beginPath(); c.ellipse(0, 0, sp.size * k, sp.size * 0.7 * k, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(-sp.size * 0.7, sp.size * 0.35, sp.size * 0.4 * k, sp.size * 0.3 * k, 0, 0, TAU); c.fill();
    c.fillRect(sp.size * 0.2, 0, 3.2, drip); c.beginPath(); c.arc(sp.size * 0.2 + 1.6, drip, 2.6, 0, TAU); c.fill();
    c.fillStyle = '#9ccc65'; c.beginPath(); c.ellipse(1, 0, sp.size * 0.36, sp.size * 0.24, 0, 0, TAU); c.fill();
    c.restore(); void scale;
  }

  function drawActor(c, a) {
    const d = a.def;
    if (a.type === 'statue') return drawStatue(c, a);
    const s = d.scale || 1;
    c.save();
    c.translate(a.x, GROUND);
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(0, 3, 24 * s, 5, 0, 0, TAU); c.fill();
    c.scale(s * a.dir, s);
    const moving = a.stun <= 0 && d.walk > 0;
    const sw = moving ? Math.sin(a.phase) : 0;
    const bob = moving ? Math.abs(Math.sin(a.phase)) * 2.2 : 0;
    const flail = a.hit && a.stun > 0;
    if (flail) c.rotate(Math.sin(S.t * 38) * 0.07);
    if (a.type === 'grandpa') c.rotate(0.08);
    // vendor cart (behind body)
    if (a.type === 'vendor') drawVendorCart(c, a);
    // legs
    limb(c, -4, -36 - bob, -4 + sw * 13, -3, 9, d.pants);
    limb(c, 5, -36 - bob, 5 - sw * 13, -3, 9, d.pants);
    c.fillStyle = d.shoe;
    c.beginPath(); c.ellipse(-2 + sw * 13, -2, 8, 4, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(8 - sw * 13, -2, 8, 4, 0, 0, TAU); c.fill();
    // torso
    c.fillStyle = d.body; PG.ui.roundRect(c, -13, -72 - bob, 26, 38, 8); c.fill();
    if (a.type === 'mayor') { c.fillStyle = '#d32f2f'; c.beginPath(); c.moveTo(-13, -70); c.lineTo(-6, -70); c.lineTo(13, -38); c.lineTo(6, -38); c.closePath(); c.fill(); }
    if (a.type === 'suit') { c.fillStyle = '#eceff1'; c.beginPath(); c.moveTo(-4, -72 - bob); c.lineTo(4, -72 - bob); c.lineTo(0, -52 - bob); c.closePath(); c.fill(); c.fillStyle = '#c62828'; c.beginPath(); c.moveTo(-2, -70 - bob); c.lineTo(2, -70 - bob); c.lineTo(3, -54 - bob); c.lineTo(0, -50 - bob); c.lineTo(-3, -54 - bob); c.closePath(); c.fill(); }
    if (a.type === 'tourist') { c.fillStyle = '#ffeb3b'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(-8 + (i % 3) * 8, -66 - bob + Math.floor(i / 3) * 14, 2.6, 0, TAU); c.fill(); } c.fillStyle = '#212121'; PG.ui.roundRect(c, 2, -58 - bob, 14, 10, 2); c.fill(); circ(c, 9, -53 - bob, 3.4, '#90a4ae'); }
    if (a.type === 'umbrella') { c.fillStyle = '#ede7f6'; c.fillRect(-13, -50 - bob, 26, 4); }
    if (a.type === 'grandpa') { c.fillStyle = '#6d4c41'; c.fillRect(-1, -72 - bob, 2, 38); for (let i = 0; i < 3; i++) circ(c, 6, -64 - bob + i * 9, 1.8, '#d7ccc8'); }
    // arms
    const sh = -66 - bob;
    let fh, bh;
    if (flail) {
      const w1 = Math.sin(S.t * 30) * 6;
      fh = [14 + w1, sh - 26]; bh = [-12 - w1, sh - 28];
    } else if (a.type === 'grandpa' && a.wind > 0) {
      fh = [18, sh - 24 - Math.sin(a.wind * 20) * 3]; bh = [-6, sh + 24];
    } else {
      fh = [11 + sw * 14, sh + 24 - Math.abs(sw) * 3]; bh = [-11 - sw * 14, sh + 24 - Math.abs(sw) * 3];
    }
    const sleeve = d.body;
    limb(c, -11, sh, bh[0], bh[1], 8, PG.shade(sleeve, -0.15)); circ(c, bh[0], bh[1], 4.2, d.skin);
    // head
    const hy = -84 - bob;
    c.fillStyle = d.skin; c.beginPath(); c.arc(0, hy, 12.5, 0, TAU); c.fill();
    circ(c, -11, hy + 1, 3.2, d.skin);
    circ(c, 12.5, hy + 3, 3.2, PG.shade(d.skin, -0.08));
    // hair / hats
    if (a.type === 'suit') { c.fillStyle = d.hair; c.beginPath(); c.arc(0, hy - 1, 13, Math.PI * 1.05, Math.PI * 1.95); c.fill(); c.fillRect(-13, hy - 6, 6, 8); }
    if (a.type === 'tourist') { c.fillStyle = '#ffe082'; c.beginPath(); c.ellipse(0, hy - 9, 24, 6, 0, 0, TAU); c.fill(); c.beginPath(); c.arc(0, hy - 10, 11, Math.PI, 0); c.fill(); c.fillStyle = '#e53935'; c.fillRect(-11, hy - 13, 22, 3); }
    if (a.type === 'vendor') { c.fillStyle = '#fafafa'; PG.ui.roundRect(c, -11, hy - 18, 22, 10, 4); c.fill(); c.beginPath(); c.arc(-6, hy - 19, 6, 0, TAU); c.arc(6, hy - 19, 6, 0, TAU); c.arc(0, hy - 22, 7, 0, TAU); c.fill(); }
    if (a.type === 'mayor') { c.fillStyle = '#212121'; c.beginPath(); c.ellipse(0, hy - 10, 18, 4, 0, 0, TAU); c.fill(); PG.ui.roundRect(c, -11, hy - 30, 22, 22, 3); c.fill(); c.fillStyle = '#ffd54f'; c.fillRect(-11, hy - 14, 22, 5); c.fillStyle = '#eceff1'; c.beginPath(); c.arc(-11, hy + 1, 4, 0, TAU); c.fill(); }
    if (a.type === 'umbrella') { c.fillStyle = d.hair; c.beginPath(); c.arc(0, hy - 1, 13, Math.PI * 1.0, Math.PI * 1.9); c.fill(); circ(c, -9, hy - 12, 6, d.hair); }
    if (a.type === 'grandpa') { c.fillStyle = d.hair; c.beginPath(); c.arc(-9, hy + 1, 5, 0, TAU); c.fill(); }
    // face
    const wide = a.hit;
    circ(c, 2, hy - 2, wide ? 3.6 : 2.6, '#fff'); circ(c, 9, hy - 2, wide ? 3.6 : 2.6, '#fff');
    circ(c, 3, hy - 1.5, wide ? 1.1 : 1.5, '#212121'); circ(c, 10, hy - 1.5, wide ? 1.1 : 1.5, '#212121');
    if (a.type === 'grandpa') { c.strokeStyle = '#37474f'; c.lineWidth = 1.6; c.beginPath(); c.arc(2, hy - 2, 4.4, 0, TAU); c.arc(9, hy - 2, 4.4, 0, TAU); c.stroke(); c.fillStyle = '#eceff1'; c.beginPath(); c.ellipse(7, hy + 5.5, 8, 3.2, 0, 0, TAU); c.fill(); }
    else if (a.type === 'mayor') { c.fillStyle = '#eceff1'; c.beginPath(); c.ellipse(7, hy + 5, 7, 2.4, 0, 0, TAU); c.fill(); c.strokeStyle = '#ffd54f'; c.lineWidth = 1.4; c.beginPath(); c.arc(9, hy - 2, 4.6, 0, TAU); c.stroke(); }
    else if (wide) { c.fillStyle = '#5d1d1d'; c.beginPath(); c.ellipse(7, hy + 6, 3.4, 4, 0, 0, TAU); c.fill(); }
    else { c.strokeStyle = '#5d4037'; c.lineWidth = 1.6; c.beginPath(); c.arc(7, hy + 4, 3.4, 0.1, Math.PI - 0.1); c.stroke(); }
    // front arm last (over torso)
    limb(c, 11, sh, fh[0], fh[1], 8, sleeve); circ(c, fh[0], fh[1], 4.4, d.skin);
    if (a.type === 'suit') { c.fillStyle = '#6d4c41'; PG.ui.roundRect(c, fh[0] - 9, fh[1] + 2, 20, 14, 3); c.fill(); c.fillStyle = '#ffd54f'; c.fillRect(fh[0] - 2, fh[1] + 6, 4, 3); }
    if (a.type === 'grandpa') { c.strokeStyle = '#5d4037'; c.lineWidth = 3; c.beginPath(); c.moveTo(fh[0], fh[1]); c.lineTo(fh[0] + 6, -2); c.stroke(); if (a.wind > 0) { c.fillStyle = '#5d4037'; PG.ui.roundRect(c, fh[0] - 8, fh[1] - 10, 20, 9, 4); c.fill(); } }
    // umbrella canopy
    if (a.type === 'umbrella') {
      const bounce = a.deflectT > 0 ? Math.sin(a.deflectT * 40) * 4 : 0;
      c.strokeStyle = '#5d4037'; c.lineWidth = 3; c.beginPath(); c.moveTo(fh[0], fh[1]); c.lineTo(0, -108 + bounce); c.stroke();
      c.fillStyle = '#e91e63'; c.beginPath(); c.moveTo(-42, -104 + bounce); c.quadraticCurveTo(0, -158 + bounce, 42, -104 + bounce); c.quadraticCurveTo(28, -112 + bounce, 14, -104 + bounce); c.quadraticCurveTo(0, -112 + bounce, -14, -104 + bounce); c.quadraticCurveTo(-28, -112 + bounce, -42, -104 + bounce); c.closePath(); c.fill();
      c.fillStyle = '#f8bbd0'; c.beginPath(); c.moveTo(-14, -104 + bounce); c.quadraticCurveTo(-8, -140 + bounce, 0, -148 + bounce); c.quadraticCurveTo(8, -140 + bounce, 14, -104 + bounce); c.closePath(); c.fill();
    }
    if (a.splat) drawSplat(c, a.splat, s);
    // warning !
    if (a.type === 'grandpa' && a.wind > 0) { PG.ui.text(c, '!', 8, -128, { size: 34, color: '#ff5252', stroke: '#fff' }); }
    c.restore();
  }

  function drawVendorCart(c, a) {
    // cart in front of vendor (x 14..74)
    c.fillStyle = '#e0e0e0'; PG.ui.roundRect(c, 16, -52, 58, 30, 5); c.fill();
    c.fillStyle = '#ff80ab'; c.fillRect(16, -44, 58, 8);
    c.fillStyle = '#80deea'; c.fillRect(16, -36, 58, 4);
    c.fillStyle = '#212121'; [26, 64].forEach((x) => { c.beginPath(); c.arc(x, -18, 7, 0, TAU); c.fill(); });
    c.fillStyle = '#b0bec5'; [26, 64].forEach((x) => { c.beginPath(); c.arc(x, -18, 3, 0, TAU); c.fill(); });
    // parasol over cart
    c.strokeStyle = '#8d6e63'; c.lineWidth = 3; c.beginPath(); c.moveTo(45, -52); c.lineTo(45, -98); c.stroke();
    for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#fff' : '#ff5252'; c.beginPath(); c.moveTo(45, -98); c.lineTo(10 + i * 7, -76); c.lineTo(17 + i * 7, -76); c.closePath(); c.fill(); }
    // cone sign
    c.fillStyle = '#ffcc80'; c.beginPath(); c.moveTo(38, -64); c.lineTo(52, -64); c.lineTo(45, -48); c.closePath(); c.fill();
    circ(c, 45, -68, 7.5, '#f8bbd0'); circ(c, 45, -75, 5.5, '#fff59d');
    void a;
  }

  function drawStatue(c, a) {
    c.save(); c.translate(a.x, GROUND);
    c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.ellipse(0, 4, 34, 6, 0, 0, TAU); c.fill();
    c.fillStyle = '#9aa3ae'; c.fillRect(-26, -34, 52, 34);
    c.fillStyle = '#b6bec8'; c.fillRect(-30, -42, 60, 9);
    c.fillStyle = '#8791a0'; c.fillRect(-18, -26, 36, 14);
    c.fillStyle = '#d7dce2'; PG.ui.text(c, 'HERO', 0, -19, { size: 11, color: '#d7dce2', weight: 700 });
    // figure
    c.fillStyle = '#c2c9d2';
    c.beginPath(); c.moveTo(-15, -42); c.lineTo(15, -42); c.lineTo(11, -86); c.lineTo(-11, -86); c.closePath(); c.fill();
    c.fillStyle = '#aab3be'; c.beginPath(); c.moveTo(-11, -86); c.lineTo(11, -86); c.lineTo(16, -100); c.lineTo(-16, -100); c.closePath(); c.fill();
    limb(c, 12, -96, 28, -122, 8, '#c2c9d2'); limb(c, 28, -122, 30, -132, 3, '#e3e7ec');
    limb(c, -12, -96, -18, -72, 8, '#c2c9d2');
    circ(c, 0, -110, 11, '#cfd5dc');
    c.fillStyle = '#6a8f4e'; c.beginPath(); c.arc(0, -113, 12, Math.PI * 1.05, Math.PI * 1.95); c.fill();
    circ(c, 4, -110, 1.6, '#5b6572'); circ(c, -3, -110, 1.6, '#5b6572');
    c.fillStyle = '#5b6572'; c.fillRect(-4, -104, 9, 1.8);
    if (a.splat) drawSplat(c, a.splat, 1);
    c.restore();
  }

  function drawBubble(c, a) {
    const b = a.bubble;
    const k = Math.min(1, (1.8 - b.t) / 0.15 + 0.01);
    const al = clamp(b.t / 0.3, 0, 1);
    c.save();
    c.globalAlpha = al;
    c.font = '700 17px ' + PG.FONT;
    const w = c.measureText(b.text).width + 22;
    const bx = clamp(a.x - w / 2, 8, W - w - 8), by = GROUND - a.def.h - 62 - (a.type === 'umbrella' ? 52 : 0);
    c.translate(0, (1 - PG.ease.outBack(clamp(k, 0, 1))) * 8);
    PG.ui.panel(c, bx, by, w, 32, { color: '#ffffff', radius: 12, shadow: false, stroke: '#37474f', lineWidth: 2.5 });
    c.fillStyle = '#ffffff'; c.strokeStyle = '#37474f'; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(a.x - 6, by + 31); c.lineTo(a.x, by + 42); c.lineTo(a.x + 6, by + 31); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.fillRect(a.x - 5, by + 29, 10, 3);
    PG.ui.text(c, b.text, bx + w / 2, by + 17, { size: 17, color: '#263238', weight: 700 });
    c.restore();
  }

  function wing(c, theta, col) {
    c.save(); c.translate(2, -5); c.rotate(-theta);
    c.fillStyle = col;
    c.beginPath(); c.moveTo(-8, 0); c.quadraticCurveTo(-30, -24, -16, -56); c.quadraticCurveTo(-3, -32, 10, 0); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = 1.6;
    for (let i = 1; i <= 3; i++) { c.beginPath(); c.moveTo(-4, -8 * i); c.quadraticCurveTo(-16, -14 * i, -14 + i, -42 + i * 2); c.stroke(); }
    c.restore();
  }

  function drawPigeon(c, p) {
    if (S.mode === 'over' && p.x < -80) return;
    c.save();
    const bob = S.mode === 'dying' || S.mode === 'over' ? 0 : Math.sin(S.t * 6) * 3;
    c.translate(p.x, p.y + bob);
    c.rotate(p.tilt);
    const sq = p.drop > 0 ? 1 - 0.16 * Math.sin((p.drop / 0.2) * Math.PI) : 1;
    c.scale(1 + (1 - sq) * 0.6, sq);
    if (p.inv > 0 && Math.floor(p.inv * 14) % 2 === 0) c.globalAlpha = 0.35;
    if (p.turbo > 0) { const g = c.createRadialGradient(0, 0, 10, 0, 0, 62); g.addColorStop(0, 'rgba(255,224,130,0.55)'); g.addColorStop(1, 'rgba(255,224,130,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 62, 0, TAU); c.fill(); }
    const theta = p.dead ? 2.3 : 1.2 + Math.sin(p.flap) * 1.05;
    wing(c, theta + 0.15, '#7d8996');
    // tail
    c.fillStyle = '#56626f'; c.beginPath(); c.moveTo(-20, -3); c.lineTo(-44, -9); c.lineTo(-47, 3); c.lineTo(-20, 9); c.closePath(); c.fill();
    c.strokeStyle = '#46515d'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-24, 0); c.lineTo(-44, -3); c.moveTo(-24, 3); c.lineTo(-45, 2); c.stroke();
    // body
    c.fillStyle = '#a7b3bf'; c.beginPath(); c.ellipse(0, 0, 28, 17, 0, 0, TAU); c.fill();
    c.fillStyle = '#c9d2db'; c.beginPath(); c.ellipse(5, 6, 20, 9, 0, 0, TAU); c.fill();
    // neck patch (iridescent)
    const ng = c.createLinearGradient(10, -10, 26, 6); ng.addColorStop(0, '#8e5bd0'); ng.addColorStop(0.55, '#2fb7a3'); ng.addColorStop(1, '#6ccf8d');
    c.fillStyle = ng; c.beginPath(); c.ellipse(18, -2, 11, 9, 0.3, 0, TAU); c.fill();
    // head
    circ(c, 25, -11, 11.5, '#7c899b');
    // beak
    c.fillStyle = '#ffb74d'; c.beginPath(); c.moveTo(34, -14); c.lineTo(46, -9); c.lineTo(34, -5); c.closePath(); c.fill();
    circ(c, 35, -13, 3, '#f5f5f5');
    // eye
    if (p.dead) { c.strokeStyle = '#212121'; c.lineWidth = 2; c.beginPath(); c.moveTo(24, -18); c.lineTo(31, -11); c.moveTo(31, -18); c.lineTo(24, -11); c.stroke(); }
    else {
      circ(c, 28, -14, 4.6, '#ff7043'); circ(c, 28.8, -13.2, 2.4, '#111'); circ(c, 27.8, -14.8, 1, '#fff');
      if (p.shades) { c.fillStyle = '#111'; PG.ui.roundRect(c, 21, -20, 16, 9, 3); c.fill(); c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(24, -18, 5, 1.8); c.fillStyle = '#111'; c.fillRect(14, -17, 8, 2.4); }
    }
    // feet tucked
    c.strokeStyle = '#ef6c00'; c.lineWidth = 2.6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(2, 15); c.lineTo(-3, 22); c.moveTo(8, 15); c.lineTo(5, 22); c.stroke();
    wing(c, theta, '#97a4b1');
    c.restore();
  }

  /* ------------------------------------------------------------------ */
  /* UI screens                                                          */
  /* ------------------------------------------------------------------ */
  function drawHUD(c) {
    const pop = scorePop > 0 ? 1 + scorePop * 1.2 : 1;
    PG.ui.text(c, String(Math.round(shownScore)), 24, 40, { size: 44, align: 'left', color: '#fff', stroke: '#263238', scale: pop, shadow: 'rgba(0,0,0,0.25)' });
    PG.ui.text(c, 'BEST ' + best, 26, 76, { size: 17, align: 'left', color: '#fff', stroke: '#263238' });
    for (let i = 0; i < 3; i++) PG.ui.heart(c, W - 34 - i * 40, 36, 15, i < lives ? '#ff5252' : 'rgba(40,40,60,0.5)', '#263238');
    // ammo
    const shk = ammoShake > 0 ? Math.sin(ammoShake * 70) * 3 : 0;
    for (let i = 0; i < 5; i++) {
      const f = clamp(ammo - i, 0, 1);
      c.save(); c.translate(30 + i * 28 + shk, H - 28);
      c.fillStyle = 'rgba(20,24,40,0.55)'; c.beginPath(); c.arc(0, 0, 11, 0, TAU); c.fill();
      c.fillStyle = pigeon.turbo > 0 ? '#ffd54f' : '#fafafa'; c.beginPath(); c.arc(0, 0, 9 * f, 0, TAU); c.fill();
      c.restore();
    }
    if (combo >= 2) {
      const m = comboMult();
      PG.ui.text(c, 'COMBO ' + combo, 26, 108, { size: 26, align: 'left', color: '#ffd166', stroke: '#263238' });
      PG.ui.text(c, 'x' + m + ' score', 26, 134, { size: 18, align: 'left', color: '#fff', stroke: '#263238' });
    }
    if (pigeon.turbo > 0) PG.ui.text(c, 'TURBO ' + pigeon.turbo.toFixed(1) + 's', W / 2, 30, { size: 24, color: '#ffe082', stroke: '#263238' });
    if (S.mode === 'play' && S.time < 6) {
      const al = clamp((6 - S.time) / 1.5, 0, 1);
      PG.ui.text(c, 'Drop it like it\'s hot!  Lead your targets - the poop falls straight down', W / 2, H - 70, { size: 20, color: '#fff', stroke: '#263238', alpha: al });
    }
  }

  function drawTitle(c) {
    const t = S.t;
    PG.ui.text(c, 'PIGEON', W / 2, 112, { size: 104, color: '#ffffff', stroke: '#263238', shadow: 'rgba(0,0,0,0.3)', rotate: -0.04 + Math.sin(t * 1.6) * 0.012, scale: 1 + Math.sin(t * 3) * 0.015 });
    PG.ui.text(c, 'BOMBARDIER', W / 2, 200, { size: 74, color: '#ffd166', stroke: '#263238', shadow: 'rgba(0,0,0,0.3)', rotate: 0.03 + Math.sin(t * 1.3) * 0.01 });
    PG.ui.text(c, 'Rain justice from above.', W / 2, 262, { size: 28, color: '#fff', stroke: '#263238' });
    const b = { x: W / 2 - 115, y: 296, w: 230, h: 68, label: 'PLAY', color: '#ff7a59', size: 38 };
    const bump = Math.sin(t * 5) * 2;
    b.y += bump;
    PG.ui.button(game, c, b);
    PG.ui.panel(c, W / 2 - 330, 392, 660, 112, { color: 'rgba(20,28,48,0.78)', radius: 16 });
    PG.ui.text(c, 'Move: mouse  /  arrows  /  WASD          Drop: click  /  Space', W / 2, 418, { size: 20, color: '#fff' });
    PG.ui.text(c, 'Hit people for points. Chain hits for COMBOS. Dodge flying shoes.', W / 2, 449, { size: 19, color: '#cfe8ff' });
    PG.ui.text(c, 'Umbrellas bounce poop back at you. That is called karma.', W / 2, 477, { size: 19, color: '#ffd1dc' });
    if (best > 0) PG.ui.text(c, 'BEST ' + best, W - 30, 34, { size: 24, align: 'right', color: '#fff', stroke: '#263238' });
  }

  function drawGameOver(c) {
    const k = PG.ease.outBack(clamp(S.overT / 0.5, 0, 1));
    c.fillStyle = 'rgba(10,14,30,' + 0.5 * clamp(S.overT / 0.4, 0, 1) + ')'; c.fillRect(0, 0, W, H);
    c.save(); c.translate(W / 2, H / 2); c.scale(k, k);
    PG.ui.panel(c, -250, -170, 500, 340, { color: 'rgba(24,30,56,0.95)', stroke: '#ffd166', radius: 24 });
    PG.ui.text(c, 'GROUNDED!', 0, -128, { size: 56, color: '#ff6b6b', stroke: '#263238' });
    let title = SCORE_TITLES[0][1];
    SCORE_TITLES.forEach((s) => { if (score >= s[0]) title = s[1]; });
    PG.ui.text(c, '"' + title + '"', 0, -80, { size: 26, color: '#ffd166' });
    PG.ui.text(c, String(score), 0, -30, { size: 70, color: '#fff', stroke: '#263238' });
    if (S.newBest) PG.ui.text(c, 'NEW BEST!', 0, 18, { size: 26, color: '#80ed99', stroke: '#263238', scale: 1 + Math.sin(S.overT * 8) * 0.06 });
    else PG.ui.text(c, 'Best ' + best, 0, 18, { size: 22, color: '#b8c4e0' });
    const acc = stats.shots ? Math.round((stats.hits / stats.shots) * 100) : 0;
    PG.ui.text(c, 'Hits ' + stats.hits + '    Accuracy ' + acc + '%    Best combo ' + stats.bestCombo, 0, 62, { size: 20, color: '#dfe7ff' });
    if (S.overT > 0.8) PG.ui.text(c, 'Press SPACE or tap to fly again', 0, 124, { size: 24, color: '#fff', scale: 1 + Math.sin(S.overT * 6) * 0.03 });
    c.restore();
  }

  game.setScene(scene);
  game.start();
})();
