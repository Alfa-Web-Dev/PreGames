/* REEL PELICAN - PreGames
 * Grumpy pelican, rowboat, landlord seagull. Each cast: dive (steer the hook), catch fish (limited net slots),
 * dodge jellyfish + sharks, reel up, sell. Every 3 casts the rent is due - can't pay = evicted.
 * Steer: mouse / touch drag / A-D / arrows.  SPACE or DOWN: turn around early.  Shop: click, or keys 1-6, ENTER = next cast.
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'reel-pelican', title: 'Reel Pelican', width: W, height: H, bg: '#0b2a4a' });
  const audio = game.audio, input = game.input, fx = game.fx;

  const BX = 130, TIPX = 250, TIPY = -104, FLOOR = 1500, HOOK_HOME = -64;
  const ranks = [[0, 'Worm Dangler'], [250, 'Puddle Paddler'], [800, 'Dock Potato'], [1800, 'Reel Deal'], [3500, 'Cod Father'], [6500, 'Admiral Sardine'], [11000, 'Poseidon\'s Landlord']];
  const rankOf = (s) => { let r = ranks[0][1]; for (const q of ranks) if (s >= q[0]) r = q[1]; return r; };

  const UP = {
    line:   { name: 'LONG LINE',   base: 55, vals: [350, 550, 800, 1100, 1450], tag: (v) => (v / 10 | 0) + ' m deep' },
    reel:   { name: 'TURBO REEL',  base: 45, vals: [190, 250, 320, 400, 500],   tag: (v) => v + ' px/s up' },
    net:    { name: 'BIG NET',     base: 65, vals: [3, 4, 6, 8, 11],            tag: (v) => v + ' fish slots' },
    magnet: { name: 'STINKY BAIT', base: 60, vals: [0, 14, 28, 42, 58],         tag: (v) => v ? '+' + v + ' catch reach' : 'no reach bonus' },
    boots:  { name: 'RUBBER BOOTS',base: 50, vals: [0, 1, 2, 3, 4],             tag: (v) => v + ' jelly zaps blocked' },
    luck:   { name: 'LUCKY HAT',   base: 80, vals: [0, 1, 2, 3, 4],             tag: (v) => v ? 'rare fish x' + (1 + v * 0.45).toFixed(1) : 'no luck at all' },
  };
  const UKEYS = ['line', 'reel', 'net', 'magnet', 'boots', 'luck'];
  const costOf = (k, lvl) => Math.round(UP[k].base * (1 + lvl * 1.1 + lvl * lvl * 0.45) / 5) * 5;
  const rentOf = (d) => Math.round(32 * Math.pow(d, 1.85) / 5) * 5;

  /* fish table: depth range, value, speed, hit radius, weight */
  const FT = {
    sardine:  { n: ['Sir Sardine', 'Sardine-ella', 'Tin Tim'], a: 20, b: 380, val: 6, spd: 80, r: 9, w: 3.2, col: '#9fc5d8', fin: '#6b97b0', L: 24 },
    mackerel: { n: ['Mack Daddy', 'Mackenzie', 'Stripey'], a: 90, b: 560, val: 12, spd: 95, r: 12, w: 2.6, col: '#4aa3a0', fin: '#2d6f78', L: 34, stripe: '#1d4e5a' },
    bass:     { n: ['Bass-ically Great', 'Bassil Fawlty', 'Big Bass Theory'], a: 260, b: 900, val: 24, spd: 70, r: 15, w: 2.1, col: '#7aa04a', fin: '#4f7230', L: 44, stripe: '#35541f' },
    puffer:   { n: ['Puff Daddy', 'Spike Lee', 'Inflatable Ian'], a: 330, b: 1000, val: 34, spd: 45, r: 15, w: 1.2, col: '#e6c15a', fin: '#c28a2c', L: 34 },
    angler:   { n: ['Lamp Chop', 'Glowy Joe', 'Lumina Teeth'], a: 700, b: 1480, val: 80, spd: 55, r: 18, w: 1.3, col: '#3b2f5a', fin: '#241c3a', L: 52 },
    gold:     { n: ['GOLDEN GILBERT', 'Mr. Bling', 'Fish Midas'], a: 120, b: 1480, val: 220, spd: 150, r: 12, w: 0.14, col: '#ffd23f', fin: '#ff9f1c', L: 36 },
    boot:     { n: ['Old Boot', 'Sad Sneaker', 'Soggy Sock'], a: 0, b: 1480, val: 1, spd: 20, r: 11, w: 0.7, col: '#7a5230', fin: '#4a2f18', L: 28 },
    chest:    { n: ['Treasure Chest!'], a: 0, b: 0, val: 0, spd: 0, r: 17, w: 0, col: '#b5772e', fin: '#ffd23f', L: 34 },
    jelly:    { n: ['Jelly'], a: 200, b: 1200, val: 0, spd: 22, r: 20, w: 1.05, col: '#ff8fd0', fin: '#c552a0', L: 40, hazard: true },
    shark:    { n: ['Shark'], a: 560, b: 1480, val: 0, spd: 150, r: 20, w: 0.5, col: '#7e8fa3', fin: '#4d5d70', L: 100, hazard: true },
  };
  const HAUL_LINES = ['The pelican judges your haul.', 'Not a single compliment was given.', 'Beak-solutely adequate.', 'Fish are friends. Also lunch.', 'Nonna would approve. (Nonna is a fish.)'];

  const SONG = (function () {
    const ch = [[48, 52, 55], [53, 57, 60], [55, 59, 62], [48, 52, 55]];
    const bass = [], arp = [], lead = [], r = PG.seeded(33), sc = [72, 74, 76, 79, 81, 84];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 4 === 0 ? c[0] - 12 : i % 4 === 2 ? c[2] - 12 : 0); arp.push(i % 2 ? c[(i >> 1) % 3] + 12 : 0); lead.push(i % 4 === 0 && r() < 0.8 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 104, bass: bass, arp: arp, lead: lead, leadType: 'triangle', drums: 'k...s...k.k.s...' };
  })();

  /* ------------------------------------------------------------- state */
  const S = { mode: 'title', t: 0, money: 0, day: 1, casts: 0, up: {}, total: 0, hi: PG.save.get('reel-hi', 0), cam: -150, shake: 0, caught: 0, golds: 0, chests: 0, best: 0, bestName: '', msg: '', msgT: 0, haul: null, sellI: 0, sellT: 0, payout: 0, rentT: 0, over: false, newHi: false, btn: {}, shopBtns: [], endT: 0, evictReason: '' };
  UKEYS.forEach((k) => { S.up[k] = 0; });
  let hook, fishes = [], parts = [], texts = [], bubbles = [], auto = /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : '');
  const maxDepth = () => UP.line.vals[S.up.line];
  const cap = () => UP.net.vals[S.up.net];
  const reelSpd = () => UP.reel.vals[S.up.reel];
  const reach = () => UP.magnet.vals[S.up.magnet];

  function say(m, t) { S.msg = m; S.msgT = t || 2; }
  function ptext(x, y, str, color, size) { texts.push({ x: x, y: y, str: str, color: color || '#fff', size: size || 20, t: 0, max: 1.0 }); }
  function puff(x, y, o) { const n = o.count || 8, cols = Array.isArray(o.color) ? o.color : [o.color || '#fff']; for (let i = 0; i < n; i++) { const a = o.up ? -Math.PI / 2 + rand(-0.9, 0.9) : rand(0, TAU), sp = rand((o.speed || 120) * 0.3, o.speed || 120); if (parts.length > 500) parts.shift(); parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, max: rand(0.5, 1) * (o.life || 0.6), s: o.size || 3, c: pick(cols), g: o.grav === undefined ? 0 : o.grav }); } }

  /* ------------------------------------------------------------- fish gen */
  function mkFish(type, y, x) {
    const T = FT[type], dir = Math.random() < 0.5 ? -1 : 1;
    return { type: type, name: pick(T.n), x: x === undefined ? rand(0, W) : x, y: y, y0: y, vx: dir * T.spd * rand(0.75, 1.25), t: rand(0, 9), ph: rand(0, TAU), amp: type === 'jelly' ? rand(18, 34) : rand(3, 12), fq: type === 'jelly' ? rand(1, 1.5) : rand(1, 2.4), hooked: false, cool: 0, full: 0, zap: 0, px: 0, py: 0, dead: false, T: T };
  }
  function genFish() {
    fishes = [];
    const md = maxDepth(), lk = 1 + S.up.luck * 0.45, density = 1 + S.up.luck * 0.06;
    for (let y = 40; y < md + 40; y += 50) {
      const n = (Math.random() < 0.5 ? 1 : 2) * density, cnt = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
      for (let k = 0; k < cnt; k++) {
        const yy = y + rand(0, 50), opts = [];
        for (const key in FT) { const T = FT[key]; if (T.w > 0 && yy >= T.a && yy <= T.b) { let w = T.w; if (key === 'gold' || key === 'angler' || key === 'puffer' || key === 'bass') w *= lk; opts.push([key, w]); } }
        let tot = 0; opts.forEach((o) => { tot += o[1]; }); let r = Math.random() * tot, type = opts[0][0];
        for (const o of opts) { r -= o[1]; if (r <= 0) { type = o[0]; break; } }
        fishes.push(mkFish(type, yy));
      }
    }
    const c = mkFish('chest', md - 14, rand(120, 840)); c.vx = 0; c.amp = 0; fishes.push(c);
  }
  const fishValue = (f) => f.type === 'chest' ? Math.round(40 + maxDepth() * 0.07) : f.T.val;

  /* ------------------------------------------------------------- flow */
  function newRun() {
    S.money = 0; S.day = 1; S.casts = 0; S.total = 0; S.caught = 0; S.golds = 0; S.chests = 0; S.best = 0; S.bestName = ''; S.over = false; S.newHi = false;
    UKEYS.forEach((k) => { S.up[k] = 0; });
    audio.unlock(); audio.music.start(SONG); game.report('start');
    toReady();
  }
  function toReady() {
    S.mode = 'ready'; hook = { x: TIPX, y: HOOK_HOME, vx: 0, fish: [], stun: 0, shield: UP.boots.vals[S.up.boots], flash: 0, state: 'idle' };
    genFish(); say('Cast off! Click or press SPACE', 99);
  }
  function cast() {
    S.mode = 'dive'; hook.state = 'dive'; hook.vy = 60; audio.sfx('whoosh', 0.9); say('', 0);
    S.casts++;
  }
  function turnUp() { if (hook.state === 'dive') { hook.state = 'rise'; audio.sfx('blep', 1.2); } }

  function hookFish(f) {
    f.hooked = true; hook.fish.push(f); f.px = f.x; f.py = f.y;
    audio.sfx(f.type === 'gold' ? 'powerup' : 'plop', f.type === 'boot' ? 0.6 : 1.1); hook.flash = 1;
    puff(f.x, f.y, { count: 8, color: ['#fff', '#bfe9ff'], speed: 130, life: 0.4 });
    if (f.type === 'gold') { fx.flash('#ffd23f', 0.25); say('GOLDEN FISH!!! ' + f.name, 2); }
    else if (f.type === 'chest') say('TREASURE! Finders keepers.', 2);
    else say(f.name + (f.type === 'boot' ? ' (it\'s a boot...)' : '!'), 1.2);
  }
  function loseFish(n, why) {
    const arr = hook.fish.filter((f) => f.type !== 'boot'); let lost = 0;
    while (lost < n && hook.fish.length) {
      const f = arr.length ? arr.splice(Math.floor(Math.random() * arr.length), 1)[0] : hook.fish[0];
      hook.fish.splice(hook.fish.indexOf(f), 1); f.hooked = false; f.cool = 1.6;
      if (why === 'shark') f.dead = true; else { f.vx = rand(-60, 60); f.y0 = f.y; }
      puff(f.x, f.y, { count: 6, color: ['#fff', '#ffd23f'], speed: 120 }); lost++;
    }
    return lost;
  }
  function sellStart() {
    S.mode = 'sell'; S.haul = hook.fish.slice(); S.sellI = 0; S.sellT = 0.5; S.payout = 0; S.full = S.haul.length >= cap(); S.gulp = 0;
    hook.fish = []; hook.state = 'idle'; hook.y = HOOK_HOME; hook.x = TIPX;
    S.haulLine = S.haul.length ? pick(HAUL_LINES) : 'Nothing. The pelican stares into your soul.';
  }
  function afterSell() {
    S.money += S.payout; S.total += S.payout;
    if (S.casts >= 3) { S.mode = 'rent'; S.rentT = 0; S.rentRes = null; audio.sfx('honk'); }
    else { S.mode = 'shop'; }
  }
  function payRent() {
    const r = rentOf(S.day);
    if (S.money >= r) { S.money -= r; S.day++; S.casts = 0; audio.sfx('coin'); S.mode = 'shop'; say('Rent paid. The gull sneers politely.', 3); }
    else endGame('Short by $' + (r - S.money) + '. The gull evicts you into the sea.');
  }
  function endGame(why) {
    S.mode = 'over'; S.endT = 0; S.evictReason = why; audio.music.stop(); audio.sfx('lose');
    S.newHi = S.total > S.hi; if (S.newHi) { S.hi = S.total; PG.save.set('reel-hi', S.hi); }
    game.report('gameover', { score: S.total, best: S.hi, days: S.day });
  }

  /* ------------------------------------------------------------- update */
  function steerTarget() {
    const p = input.pointer; let tx = null;
    if (input.down('KeyA', 'ArrowLeft') || input.down('KeyD', 'ArrowRight')) { tx = hook.x + (input.axisX() || 0) * 400; hook.kb = true; }
    else if ((p.moved || p.down) && (!p.touch || p.down)) { tx = p.x; hook.kb = false; }
    else if (hook.target !== undefined) tx = hook.target;
    if (tx !== null) hook.target = clamp(tx, 20, W - 20);
  }
  function botSteer() {
    let best = null, bs = -1e9;
    for (const f of fishes) {
      if (f.hooked || f.dead || f.cool > 0 || f.T.hazard) continue;
      const dy = f.y - hook.y; if (hook.state === 'dive' ? dy < -10 : dy > 10) continue;
      if (Math.abs(dy) > 320) continue;
      const v = fishValue(f), sc = v / (30 + Math.abs(dy) + Math.abs(f.x - hook.x) * 0.5) - (f.type === 'boot' ? 5 : 0);
      if (sc > bs) { bs = sc; best = f; }
    }
    let tx = best ? best.x + best.vx * Math.abs(best.y - hook.y) / 260 : hook.x;
    for (const f of fishes) { if (!f.T.hazard || f.dead) continue; const dy = f.y - hook.y; if (Math.abs(dy) < 170 && Math.abs(f.x + f.vx * 0.3 - tx) < 70 + f.T.r * 1.4 && (hook.state === 'rise' ? dy < 40 : dy > -40)) { tx = f.x + (tx >= f.x ? 1 : -1) * (90 + f.T.r); } }
    hook.target = clamp(tx, 20, W - 20);
  }
  function updateFish(dt) {
    for (const f of fishes) {
      if (f.dead) continue;
      if (f.cool > 0) f.cool -= dt; if (f.full > 0) f.full -= dt; if (f.zap > 0) f.zap -= dt;
      if (f.hooked) continue;
      f.t += dt; f.x += f.vx * dt; if (f.x < -80) f.x = W + 80; if (f.x > W + 80) f.x = -80;
      if (f.type === 'shark' && f.full <= 0 && (hook.state === 'dive' || hook.state === 'rise') && Math.abs(hook.y - f.y) < 300) f.y0 += clamp(hook.y - f.y, -1, 1) * 70 * dt;
      f.y = f.y0 + Math.sin(f.t * f.fq + f.ph) * f.amp;
    }
    fishes = fishes.filter((f) => !f.dead);
  }
  function updateHook(dt) {
    const h = hook;
    steerTarget(); if (auto) botSteer();
    if (h.stun > 0) { h.stun -= dt; } else h.x = PG.damp(h.x, h.target === undefined ? h.x : h.target, 9, dt);
    h.flash = Math.max(0, h.flash - dt * 3);
    if (h.state === 'dive') {
      h.vy = Math.min(250, h.vy + 500 * dt); h.y += h.vy * dt * (h.stun > 0 ? 0.4 : 1);
      if (h.y >= maxDepth() || h.fish.length >= cap() && !auto) { if (h.y >= maxDepth()) { h.state = 'rise'; audio.sfx('blep', 1.2); } }
      if (input.pressed('Space') || input.pressed('ArrowDown') || input.pressed('KeyS')) turnUp();
      if (auto && (h.fish.length >= cap() || h.y >= maxDepth() - 2)) turnUp();
    } else if (h.state === 'rise') {
      h.y -= reelSpd() * dt * (h.stun > 0 ? 0.4 : 1);
      if (h.y <= HOOK_HOME + 10) { sellStart(); return; }
    }
    if (h.y > 0 && h.prevY <= 0) { puff(h.x, 0, { count: 14, color: ['#fff', '#bfe9ff'], speed: 220, up: true, grav: 500, life: 0.7 }); audio.sfx('plop', 0.8); }
    if (h.y < 0 && h.prevY >= 0) puff(h.x, 0, { count: 10, color: ['#fff', '#bfe9ff'], speed: 180, up: true, grav: 500, life: 0.6 });
    h.prevY = h.y;
    if (Math.random() < dt * 14 && h.y > 0) bubbles.push({ x: h.x + rand(-4, 4), y: h.y, vy: -rand(30, 70), t: 0, max: rand(0.6, 1.4), r: rand(1.5, 3.5) });
    // collisions
    const R = 10 + reach();
    for (const f of fishes) {
      if (f.hooked || f.dead) continue;
      const dx = f.x - h.x, dy = f.y - h.y;
      if (f.type === 'shark') {
        if (f.full <= 0 && (dx / (f.T.L * 0.5)) ** 2 + (dy / 18) ** 2 < 1.2 && h.y > 20) {
          f.full = 4; h.stun = 0.6; const n = loseFish(3, 'shark'); S.shake = 14; fx.shake(12); audio.sfx('explode', 0.9); audio.sfx('hurt');
          ptext(f.x, f.y - 30, n ? 'CHOMP! -' + n : 'CHOMP!', '#ff6b6b', 26); say('A shark ate your lunch. (Your lunch was fish.)', 2.5);
        }
      } else if (f.type === 'jelly') {
        if (f.zap <= 0 && Math.hypot(dx, dy) < f.T.r + 8) {
          f.zap = 1.2;
          if (h.shield > 0) { h.shield--; audio.sfx('pop', 1.3); ptext(f.x, f.y - 24, 'BOOT BLOCK!', '#7bffb0', 20); puff(f.x, f.y, { count: 10, color: ['#7bffb0', '#fff'], speed: 160 }); }
          else { h.stun = 0.9; loseFish(1, 'jelly'); fx.shake(7); audio.sfx('hurt', 1.2); ptext(f.x, f.y - 24, 'ZAP!', '#ff9ff3', 26); puff(f.x, f.y, { count: 14, color: ['#ff9ff3', '#fff', '#ffe066'], speed: 200 }); say('Bzzzt. Pelican feathers are not insulating.', 2); }
        }
      } else if (f.cool <= 0 && h.fish.length < cap() && Math.hypot(dx, dy) < f.T.r + R) hookFish(f);
    }
  }
  function sellUpdate(dt) {
    S.gulp = Math.max(0, S.gulp - dt * 3);
    S.sellT -= dt;
    if (S.sellT <= 0) {
      if (S.sellI < S.haul.length) {
        const f = S.haul[S.sellI], v = Math.round(fishValue(f) * (S.full ? 1.15 : 1)); S.payout += v; S.caught++;
        if (v > S.best) { S.best = v; S.bestName = f.name; } if (f.type === 'gold') S.golds++; if (f.type === 'chest') S.chests++;
        S.gulp = 1; ptext(BX + 70, -80, '+$' + v, f.type === 'gold' ? '#ffd23f' : '#9bf6a0', f.type === 'gold' ? 30 : 22);
        audio.sfx(v >= 60 ? 'win' : 'coin', 1 + S.sellI * 0.07); puff(BX + 70, -60, { count: 6, color: ['#ffd23f', '#fff'], speed: 130, grav: 300 });
        S.sellI++; S.sellT = 0.32;
      } else if (S.sellI === S.haul.length) {
        if (S.full) { ptext(BX + 40, -120, 'FULL HAUL +15%', '#ffe066', 22); audio.sfx('powerup'); }
        S.sellI++; S.sellT = 0.9;
      } else if (S.sellT < -0.1) { S.doneSell = true; }
    }
    if (S.sellI > S.haul.length && S.sellT <= 0) afterSell();
  }
  function buy(k) {
    const lvl = S.up[k]; if (lvl >= 4) { audio.sfx('blep', 0.6); return; }
    const c = costOf(k, lvl); if (S.money < c) { audio.sfx('blep', 0.6); say('Too poor. Try fishing more.', 1.5); return; }
    S.money -= c; S.up[k]++; audio.sfx('powerup'); fx.flash('#ffffff', 0.15);
  }
  function botShop() {
    const order = ['net', 'line', 'reel', 'magnet', 'boots', 'luck'];
    const reserve = S.casts >= 3 ? 0 : Math.round(rentOf(S.day) * (S.casts === 2 ? 0.7 : 0.25));
    for (let guard = 0; guard < 12; guard++) {
      let pickK = null, bs = 1e9;
      for (const k of order) { const l = S.up[k]; if (l >= 4) continue; const sc = (l + (k === 'luck' ? 1.2 : k === 'boots' ? 0.6 : 0)) * 100 + order.indexOf(k); if (costOf(k, l) <= S.money - reserve && sc < bs) { bs = sc; pickK = k; } }
      if (!pickK) break; buy(pickK);
    }
  }

  const scene = {
    enter() { S.mode = 'title'; hook = { x: TIPX, y: HOOK_HOME, vx: 0, fish: [], stun: 0, shield: 0, flash: 0, state: 'idle' }; genFish(); S.cam = -150; },
    update(dt) {
      S.t += dt; if (S.msgT > 0 && S.msgT < 90) S.msgT -= dt;
      for (const f of (S.mode === 'title' ? fishes : [])) { f.t += dt; f.x += f.vx * dt; if (f.x < -80) f.x = W + 80; if (f.x > W + 80) f.x = -80; f.y = f.y0 + Math.sin(f.t * f.fq + f.ph) * f.amp; }
      // camera
      const camT = (S.mode === 'dive') ? clamp(hook.y - 220, -150, FLOOR + 40 - H) : S.mode === 'title' ? -150 : -150;
      S.cam = PG.damp(S.cam, camT, S.mode === 'dive' ? 6 : 3, dt);
      for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.97; p.vy = p.vy * 0.97 + p.g * dt; } parts = parts.filter((p) => p.t < p.max);
      for (const t of texts) { t.t += dt; t.y -= 34 * dt; } texts = texts.filter((t) => t.t < t.max);
      for (const b of bubbles) { b.t += dt; b.y += b.vy * dt; b.x += Math.sin(b.t * 6 + b.r) * 8 * dt; } bubbles = bubbles.filter((b) => b.t < b.max);
      S.shake = Math.max(0, S.shake - dt * 30);
      if (S.mode === 'title') { if (input.confirm() || (S.btn.start && PG.ui.clicked(game, S.btn.start))) newRun(); }
      else if (S.mode === 'ready') { hook.y = HOOK_HOME + Math.sin(S.t * 2) * 3; if (input.confirm() || input.pointer.pressed || auto) cast(); }
      else if (S.mode === 'dive') { updateFish(dt); updateHook(dt); for (const f of hook.fish) hookedFollow(f, hook, dt); }
      else if (S.mode === 'sell') { sellUpdate(dt); }
      else if (S.mode === 'rent') {
        S.rentT += dt; if (auto && S.rentT > 0.6) payRent();
        else if (S.rentT > 0.8 && (input.confirm() || (S.btn.pay && PG.ui.clicked(game, S.btn.pay)))) payRent();
      } else if (S.mode === 'shop') {
        if (auto) { botShop(); toReady(); return; }
        UKEYS.forEach((k, i) => { if (input.pressed('Digit' + (i + 1))) buy(k); });
        S.shopBtns.forEach((b) => { if (PG.ui.clicked(game, b)) buy(b.k); });
        if (input.confirm() || (S.btn.next && PG.ui.clicked(game, S.btn.next))) toReady();
      } else if (S.mode === 'over') { S.endT += dt; if (S.endT > 0.8 && (auto || input.confirm() || (S.btn.again && PG.ui.clicked(game, S.btn.again)))) newRun(); }
      if (S.mode !== 'dive') updateFishIdle(dt);
    },
    draw: drawWorld, drawUI: drawUI,
  };
  function updateFishIdle(dt) { if (S.mode === 'ready' || S.mode === 'sell' || S.mode === 'rent' || S.mode === 'shop') for (const f of fishes) { f.t += dt; } }
  function hookedFollow(f, h, dt) {
    const i = h.fish.indexOf(f), tx = h.x + ((i % 3) - 1) * 17, ty = h.y + 20 + Math.floor(i / 3) * 20;
    f.x += (tx - f.x) * Math.min(1, 14 * dt); f.y += (ty - f.y) * Math.min(1, 14 * dt);
    f.wob = Math.sin(S.t * 9 + i) * 0.25;
  }

  /* ------------------------------------------------------------- drawing */
  function depthCol(d) { d = clamp(d / 1500, 0, 1); return d < 0.35 ? PG.mix('#49c9ea', '#1f7fb5', d / 0.35) : d < 0.7 ? PG.mix('#1f7fb5', '#0c2f66', (d - 0.35) / 0.35) : PG.mix('#0c2f66', '#03061a', (d - 0.7) / 0.3); }

  function drawFishShape(c, f, scale) {
    const T = f.T, L = T.L, s = scale || 1, tw = Math.sin(f.t * 8 + f.ph) * 0.3;
    c.save(); c.scale(s, s);
    const body = (len, hgt, col, fin, stripe) => {
      c.fillStyle = fin; c.beginPath(); c.moveTo(-len * 0.4, 0); c.lineTo(-len * 0.72, -hgt * (0.6 + tw)); c.lineTo(-len * 0.72, hgt * (0.6 - tw)); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(-len * 0.1, -hgt * 0.45); c.lineTo(len * 0.05, -hgt * 0.95); c.lineTo(len * 0.2, -hgt * 0.4); c.closePath(); c.fill();
      c.fillStyle = col; c.beginPath(); c.ellipse(0, 0, len * 0.5, hgt * 0.5, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.ellipse(len * 0.05, hgt * 0.18, len * 0.4, hgt * 0.22, 0, 0, TAU); c.fill();
      if (stripe) { c.strokeStyle = stripe; c.lineWidth = Math.max(1.5, hgt * 0.1); for (let k = -1; k <= 2; k++) { c.beginPath(); c.moveTo(k * len * 0.12 - 3, -hgt * 0.4); c.quadraticCurveTo(k * len * 0.12 + 2, 0, k * len * 0.12 - 3, hgt * 0.4); c.stroke(); } }
      c.fillStyle = '#fff'; c.beginPath(); c.arc(len * 0.3, -hgt * 0.1, hgt * 0.17, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(len * 0.33, -hgt * 0.1, hgt * 0.08, 0, TAU); c.fill();
    };
    switch (f.type) {
      case 'sardine': case 'mackerel': case 'bass': body(L, L * 0.42, T.col, T.fin, T.stripe); break;
      case 'gold': body(L, L * 0.45, T.col, T.fin); c.fillStyle = 'rgba(255,255,255,' + (0.5 + Math.sin(S.t * 10) * 0.4) + ')'; PG.ui.star(c, Math.sin(S.t * 3) * 10, -12, 4, 'rgba(255,255,255,0.9)', 4); break;
      case 'puffer': {
        const r = L * 0.5; c.fillStyle = T.fin; for (let k = 0; k < 12; k++) { const a = k * TAU / 12; c.beginPath(); c.moveTo(Math.cos(a - 0.12) * r, Math.sin(a - 0.12) * r); c.lineTo(Math.cos(a) * (r + 6), Math.sin(a) * (r + 6)); c.lineTo(Math.cos(a + 0.12) * r, Math.sin(a + 0.12) * r); c.fill(); }
        c.fillStyle = T.fin; c.beginPath(); c.moveTo(-r * 0.8, 0); c.lineTo(-r * 1.4, -9 + tw * 8); c.lineTo(-r * 1.4, 9 + tw * 8); c.fill();
        c.fillStyle = T.col; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.fillStyle = '#fff3c4'; c.beginPath(); c.ellipse(0, r * 0.35, r * 0.7, r * 0.5, 0, 0, TAU); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(r * 0.4, -r * 0.2, 5, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(r * 0.45, -r * 0.2, 2.6, 0, TAU); c.fill();
        c.fillStyle = '#c0392b'; c.beginPath(); c.ellipse(r * 0.8, r * 0.1, 4, 2.5, 0, 0, TAU); c.fill(); break;
      }
      case 'angler': {
        body(L, L * 0.62, T.col, T.fin);
        c.strokeStyle = '#3b2f5a'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(L * 0.2, -L * 0.28); c.quadraticCurveTo(L * 0.4, -L * 0.8, L * 0.62, -L * 0.5); c.stroke();
        const g = c.createRadialGradient(L * 0.62, -L * 0.5, 1, L * 0.62, -L * 0.5, 22); g.addColorStop(0, 'rgba(255,250,150,0.95)'); g.addColorStop(1, 'rgba(255,250,150,0)'); c.fillStyle = g; c.beginPath(); c.arc(L * 0.62, -L * 0.5, 22, 0, TAU); c.fill();
        c.fillStyle = '#fff'; for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(L * 0.28 + k * 3.6, L * 0.07); c.lineTo(L * 0.3 + k * 3.6, L * 0.2); c.lineTo(L * 0.32 + k * 3.6, L * 0.07); c.fill(); }
        break;
      }
      case 'boot': c.fillStyle = T.col; c.beginPath(); c.moveTo(-8, -16); c.lineTo(6, -16); c.lineTo(6, 2); c.lineTo(18, 6); c.lineTo(18, 14); c.lineTo(-10, 14); c.closePath(); c.fill(); c.fillStyle = T.fin; c.fillRect(-10, 10, 28, 4); c.fillStyle = '#c9a36b'; c.fillRect(-8, -16, 14, 4); c.fillStyle = '#7bc97f'; c.beginPath(); c.arc(-2, 4, 2, 0, TAU); c.fill(); break;
      case 'chest': c.fillStyle = '#8d5a20'; PG.ui.roundRect(c, -17, -4, 34, 18, 3); c.fill(); c.fillStyle = T.col; c.beginPath(); c.moveTo(-17, -4); c.quadraticCurveTo(0, -24, 17, -4); c.fill(); c.fillStyle = T.fin; c.fillRect(-17, -4, 34, 3); c.fillRect(-3, 1, 6, 8); c.fillStyle = 'rgba(255,230,120,' + (0.4 + Math.sin(S.t * 5) * 0.3) + ')'; PG.ui.star(c, 12, -16, 5, 'rgba(255,240,150,0.9)', 4); break;
      case 'jelly': {
        const pul = Math.sin(f.t * 4) * 3; c.globalAlpha = 0.9;
        c.strokeStyle = T.fin; c.lineWidth = 2.4; for (let k = -3; k <= 3; k++) { c.beginPath(); c.moveTo(k * 5, 6); for (let q = 1; q <= 5; q++) c.lineTo(k * 5 + Math.sin(f.t * 5 + k + q) * 4, 6 + q * 6); c.stroke(); }
        c.fillStyle = f.zap > 0 ? '#fff' : T.col; c.beginPath(); c.moveTo(-20, 8); c.bezierCurveTo(-22, -26 - pul, 22, -26 - pul, 20, 8); c.quadraticCurveTo(10, 3, 0, 8); c.quadraticCurveTo(-10, 3, -20, 8); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.ellipse(-6, -10, 6, 3, -0.5, 0, TAU); c.fill(); c.fillStyle = '#4a1a40'; c.beginPath(); c.arc(-6, -2, 2, 0, TAU); c.arc(6, -2, 2, 0, TAU); c.fill();
        c.fillStyle = '#ffe066'; c.font = '700 9px sans-serif'; c.textAlign = 'center'; c.fillText('\u26A1', 0, -14); c.globalAlpha = 1; break;
      }
      case 'shark': {
        const sw = Math.sin(f.t * 6) * 0.15; c.fillStyle = T.fin; c.beginPath(); c.moveTo(-L * 0.4, 0); c.lineTo(-L * 0.62, -24 - sw * 40); c.lineTo(-L * 0.52, 2); c.lineTo(-L * 0.62, 22 + sw * 40); c.closePath(); c.fill();
        c.beginPath(); c.moveTo(-6, -14); c.lineTo(8, -34); c.lineTo(20, -14); c.fill();
        c.fillStyle = T.col; c.beginPath(); c.moveTo(-L * 0.45, 0); c.quadraticCurveTo(-L * 0.1, -20, L * 0.5, 0); c.quadraticCurveTo(-L * 0.1, 18, -L * 0.45, 0); c.fill();
        c.fillStyle = '#e8eef5'; c.beginPath(); c.moveTo(-10, 6); c.quadraticCurveTo(20, 16, L * 0.48, 2); c.quadraticCurveTo(20, 9, -10, 6); c.fill();
        c.fillStyle = '#fff'; for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(L * 0.18 + k * 5, 2); c.lineTo(L * 0.2 + k * 5, 8); c.lineTo(L * 0.22 + k * 5, 2); c.fill(); }
        c.fillStyle = f.full > 0 ? '#9bf6a0' : '#fff'; c.beginPath(); c.arc(L * 0.3, -4, 4, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(L * 0.32, -4, 2, 0, TAU); c.fill();
        c.strokeStyle = '#111'; c.lineWidth = 2; c.beginPath(); c.moveTo(L * 0.22, -10); c.lineTo(L * 0.38, -7); c.stroke();
        if (f.full > 0) PG.ui.text(c, 'burp', 6, -24, { size: 10, color: '#cfe' }); break;
      }
    }
    c.restore();
  }

  function drawPelican(c, gulp) {
    const bob = Math.sin(S.t * 2) * 2.5, by = -4 + bob;
    c.save(); c.translate(BX, by);
    // boat
    c.fillStyle = '#8c5a2b'; c.beginPath(); c.moveTo(-78, -8); c.lineTo(86, -8); c.quadraticCurveTo(70, 26, 30, 28); c.lineTo(-44, 28); c.quadraticCurveTo(-72, 22, -78, -8); c.fill();
    c.fillStyle = '#c44536'; c.fillRect(-76, -8, 160, 7); c.fillStyle = '#f2e9d0'; for (let k = 0; k < 5; k++) c.fillRect(-60 + k * 32, -8, 14, 7);
    c.strokeStyle = '#5a3a1a'; c.lineWidth = 3; c.beginPath(); c.moveTo(-60, 10); c.lineTo(60, 10); c.stroke();
    // rod
    c.strokeStyle = '#3a2a1a'; c.lineWidth = 4; c.beginPath(); c.moveTo(20, -36); c.quadraticCurveTo(70, -80, TIPX - BX, TIPY - by + 2); c.stroke();
    // body
    c.fillStyle = '#f5f5f0'; c.beginPath(); c.ellipse(-8, -30, 30, 24, -0.1, 0, TAU); c.fill();
    c.fillStyle = '#dcdcd2'; c.beginPath(); c.ellipse(-22, -28, 16, 12, -0.4, 0, TAU); c.fill();
    c.fillStyle = '#f5f5f0'; c.beginPath(); c.moveTo(14, -40); c.quadraticCurveTo(34, -56, 26, -72); c.lineTo(38, -72); c.quadraticCurveTo(44, -50, 24, -30); c.fill();
    // head
    c.fillStyle = '#f5f5f0'; c.beginPath(); c.arc(34, -76, 13, 0, TAU); c.fill();
    // pouch + beak
    const open = gulp * 7;
    c.fillStyle = '#e9a23b'; c.beginPath(); c.moveTo(38, -80); c.lineTo(86, -76); c.lineTo(86, -72 + open * 0.5); c.lineTo(38, -72); c.fill();
    c.fillStyle = '#f7b955'; c.beginPath(); c.moveTo(42, -70); c.quadraticCurveTo(66, -52 + open * 2, 86, -72 + open * 0.5); c.lineTo(42, -72 + 0); c.fill();
    c.fillStyle = '#c9822a'; c.fillRect(84, -80, 3, 4);
    // eye + brow
    c.fillStyle = '#fff'; c.beginPath(); c.arc(38, -82, 5, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(39.5, -81, 2.4, 0, TAU); c.fill();
    c.strokeStyle = '#333'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(31, -90); c.lineTo(44, -85); c.stroke();
    // cap
    c.fillStyle = '#1d3557'; c.beginPath(); c.ellipse(32, -89, 15, 6, -0.1, Math.PI, TAU); c.fill(); c.fillRect(17, -90, 30, 4); c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(32, -93, 3, 0, TAU); c.fill();
    c.restore();
  }

  function drawWorld(c) {
    const cam = S.cam, sy = (wy) => wy - cam, surf = -cam;
    c.save(); if (S.shake > 0) c.translate(rand(-S.shake, S.shake) * 0.5, rand(-S.shake, S.shake) * 0.5);
    // water
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, depthCol(cam)); g.addColorStop(0.5, depthCol(cam + H / 2)); g.addColorStop(1, depthCol(cam + H)); c.fillStyle = g; c.fillRect(-20, -20, W + 40, H + 40);
    // sky
    if (surf > 0) {
      const sk = c.createLinearGradient(0, 0, 0, surf); sk.addColorStop(0, '#6ec6ff'); sk.addColorStop(1, '#ffe9c2'); c.fillStyle = sk; c.fillRect(-20, -20, W + 40, surf + 20);
      c.fillStyle = '#fff3b0'; c.beginPath(); c.arc(790, surf - 170, 44, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,243,176,0.35)'; c.beginPath(); c.arc(790, surf - 170, 66, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.9)'; for (let k = 0; k < 4; k++) { const cx = ((k * 300 + S.t * 8 * (1 + k * 0.2)) % (W + 240)) - 120, cy = surf - 200 + k * 34; c.beginPath(); c.arc(cx, cy, 24, 0, TAU); c.arc(cx + 24, cy + 6, 20, 0, TAU); c.arc(cx - 24, cy + 8, 18, 0, TAU); c.fill(); }
      c.fillStyle = '#2f7a9f'; c.beginPath(); c.moveTo(0, surf); for (let x = 0; x <= W; x += 40) c.lineTo(x, surf - 26 - Math.sin(x * 0.02) * 12); c.lineTo(W, surf); c.fill();
    }
    // light rays
    if (cam < 700) { const a = clamp(1 - (cam + 150) / 850, 0, 1) * 0.12; c.fillStyle = 'rgba(255,255,255,' + a + ')'; for (let k = 0; k < 6; k++) { const x0 = k * 190 + Math.sin(S.t * 0.4 + k) * 30; c.beginPath(); c.moveTo(x0, surf); c.lineTo(x0 + 70, surf); c.lineTo(x0 - 120, surf + 700); c.lineTo(x0 - 230, surf + 700); c.fill(); } }
    // distant silhouettes
    c.fillStyle = 'rgba(0,10,40,0.18)'; for (let k = 0; k < 16; k++) { const par = 0.55, wy = 120 + k * 88; const x = ((k * 211 + S.t * (10 + k % 4 * 4)) % (W + 200)) - 100, y = wy - cam * par; if (y < -20 || y > H + 20) continue; c.beginPath(); c.ellipse(x, y, 16 + k % 3 * 5, 6, 0, 0, TAU); c.fill(); c.beginPath(); c.moveTo(x - 14, y); c.lineTo(x - 26, y - 6); c.lineTo(x - 26, y + 6); c.fill(); }
    // seabed
    const fy = sy(FLOOR); if (fy < H + 40) { c.fillStyle = '#0c1a2e'; c.beginPath(); c.moveTo(-10, fy + 10); for (let x = 0; x <= W + 10; x += 30) c.lineTo(x, fy + Math.sin(x * 0.05) * 10); c.lineTo(W + 10, H + 60); c.lineTo(-10, H + 60); c.fill(); c.strokeStyle = '#1e5b4a'; c.lineWidth = 4; for (let k = 0; k < 14; k++) { const x = k * 70 + 20; c.beginPath(); c.moveTo(x, fy + 4); c.quadraticCurveTo(x + Math.sin(S.t * 1.5 + k) * 10, fy - 18, x + Math.sin(S.t * 1.5 + k + 1) * 14, fy - 38); c.stroke(); } }
    // surface line + waves
    const wy0 = surf; if (wy0 > -20 && wy0 < H + 20) { c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.moveTo(0, wy0); for (let x = 0; x <= W; x += 16) c.lineTo(x, wy0 + Math.sin(x * 0.04 + S.t * 2) * 3); c.lineTo(W, wy0 + 8); c.lineTo(0, wy0 + 8); c.fill(); }
    // world-space items
    c.save(); c.translate(0, -cam);
    drawPelican(c, S.gulp || 0);
    // fish
    for (const f of fishes) {
      if (f.dead || (f.hooked && S.mode !== 'dive')) continue; const vis = f.y - cam; if (vis < -80 || vis > H + 80) continue;
      c.save(); c.translate(f.x, f.y);
      if (f.hooked) { c.rotate(-Math.PI / 2 + (f.wob || 0)); if (f.type === 'jelly') c.rotate(0); c.scale(1, 1); }
      else if (f.type !== 'chest' && f.type !== 'jelly' && f.type !== 'boot') { c.scale(f.vx < 0 ? -1 : 1, 1); c.rotate(Math.cos(f.t * f.fq + f.ph) * 0.07 * (f.vx < 0 ? -1 : 1)); }
      if (f.type === 'sardine' && !f.hooked) { }
      drawFishShape(c, f, 1);
      c.restore();
    }
    // line + hook
    if (hook) {
      const sx = TIPX, sya = TIPY + Math.sin(S.t * 2) * 0, hx = hook.x, hy = hook.y;
      c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(sx, sya); c.quadraticCurveTo((sx + hx) / 2 + Math.sin(S.t * 3) * 3, Math.min(sya, hy) + Math.abs(hy - sya) * 0.45, hx, hy - 8); c.stroke();
      c.save(); c.translate(hx, hy); if (hook.stun > 0) c.translate(rand(-2, 2), rand(-2, 2));
      const R = 10 + reach(); if (reach() > 0 && hook.state !== 'idle') { c.strokeStyle = 'rgba(255,255,160,' + (0.18 + Math.sin(S.t * 6) * 0.06) + ')'; c.lineWidth = 2; c.beginPath(); c.arc(0, 2, R + 2, 0, TAU); c.stroke(); }
      c.strokeStyle = hook.flash > 0 ? '#fff' : '#d8dde6'; c.lineWidth = 3.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, -8); c.lineTo(0, 4); c.arc(-5, 4, 5, 0, Math.PI); c.lineTo(-10, 0); c.stroke();
      c.fillStyle = hook.stun > 0 ? '#ff9ff3' : '#ffe066'; c.beginPath(); c.arc(0, -8, 3, 0, TAU); c.fill();
      if (hook.shield > 0 && hook.state !== 'idle') { c.strokeStyle = 'rgba(123,255,176,0.8)'; c.lineWidth = 2; for (let k = 0; k < hook.shield; k++) { c.beginPath(); c.arc(0, 0, 18 + k * 4, S.t * 2 + k, S.t * 2 + k + 1.4); c.stroke(); } }
      c.restore();
    }
    for (const b of bubbles) { c.globalAlpha = 0.6 * (1 - b.t / b.max); c.strokeStyle = '#d8f4ff'; c.lineWidth = 1.2; c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.stroke(); } c.globalAlpha = 1;
    for (const p of parts) { c.globalAlpha = Math.max(0, 1 - p.t / p.max); c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.fill(); } c.globalAlpha = 1;
    for (const t of texts) PG.ui.text(c, t.str, t.x, t.y, { size: t.size, color: t.color, stroke: '#0b1c33', alpha: 1 - t.t / t.max });
    c.restore();
    // dark vignette deeper
    const dk = clamp((cam + H / 2) / 1500, 0, 1); if (dk > 0.4) { const v = c.createRadialGradient(W / 2, H / 2, 160, W / 2, H / 2, 620); v.addColorStop(0, 'rgba(0,0,10,0)'); v.addColorStop(1, 'rgba(0,0,10,' + (dk - 0.3) * 0.7 + ')'); c.fillStyle = v; c.fillRect(0, 0, W, H); }
    c.restore();
  }

  function pips(c, x, y, n, max, col) { for (let i = 0; i < max; i++) { c.fillStyle = i < n ? col : 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(x + i * 13, y, 4.5, 0, TAU); c.fill(); } }
  function drawHUD(c) {
    PG.ui.panel(c, 12, 10, 178, 50, { color: 'rgba(8,20,40,0.7)', radius: 12, shadow: false });
    PG.ui.text(c, '$' + S.money.toLocaleString(), 26, 35, { size: 30, align: 'left', color: '#9bf6a0', stroke: '#06240f' });
    const left = Math.max(0, 3 - S.casts) + (S.mode === 'dive' || S.mode === 'sell' ? 0 : 0);
    const r = rentOf(S.day);
    PG.ui.panel(c, W - 250, 10, 238, 50, { color: 'rgba(40,14,14,0.72)', radius: 12, shadow: false });
    PG.ui.text(c, 'DAY ' + S.day + '   CAST ' + Math.min(3, S.casts + (S.mode === 'ready' || S.mode === 'shop' ? 1 : 0)) + '/3', W - 238, 28, { size: 15, align: 'left', color: '#ffd9a0' });
    PG.ui.text(c, 'RENT DUE: $' + r.toLocaleString(), W - 238, 47, { size: 18, align: 'left', color: S.money >= r ? '#9bf6a0' : '#ff8a8a' });
    if (hook && (S.mode === 'dive' || S.mode === 'ready')) {
      PG.ui.panel(c, 12, 68, 178, 38, { color: 'rgba(8,20,40,0.6)', radius: 10, shadow: false });
      PG.ui.text(c, 'NET', 24, 87, { size: 13, align: 'left', color: '#bfe9ff' }); pips(c, 62, 87, hook.fish.length, cap(), '#ffd23f');
      if (UP.boots.vals[S.up.boots] > 0) { PG.ui.text(c, 'BOOTS', 24, 100, { size: 0.1, color: '#0000' }); }
    }
    if (S.mode === 'dive') {
      const md = maxDepth(), p = clamp(hook.y / md, 0, 1); c.fillStyle = 'rgba(0,0,0,0.35)'; PG.ui.roundRect(c, W - 22, 80, 10, 380, 5); c.fill();
      c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(W - 17, 84 + p * 372, 8, 0, TAU); c.fill();
      PG.ui.text(c, Math.max(0, Math.round(hook.y / 10)) + ' m', W - 34, 474, { size: 15, color: '#fff', stroke: '#06203a', align: 'center' });
      if (hook.shield > 0) { PG.ui.text(c, 'BOOTS x' + hook.shield, 24, 125, { size: 13, align: 'left', color: '#7bffb0', stroke: '#06203a' }); }
    }
    if (S.msgT > 0) PG.ui.text(c, S.msg, W / 2, S.mode === 'ready' ? 440 : 500, { size: S.mode === 'ready' ? 26 : 20, color: '#fff', stroke: '#06203a', alpha: S.msgT > 90 ? 0.75 + Math.sin(S.t * 5) * 0.25 : clamp(S.msgT, 0, 1) });
    if (S.mode === 'dive' && hook.y < 220) PG.ui.text(c, 'Steer: mouse / A-D.   SPACE: reel up now', W / 2, 520, { size: 14, color: '#fff', alpha: 0.6 });
  }
  function drawSell(c) {
    PG.ui.panel(c, W / 2 - 170, 150, 340, 130, { color: 'rgba(8,20,40,0.82)', radius: 16, stroke: '#ffd23f' });
    PG.ui.text(c, 'THE HAUL', W / 2, 176, { size: 22, color: '#ffd23f', stroke: '#3b2a00' });
    PG.ui.text(c, '$' + S.payout, W / 2, 222, { size: 48, color: '#9bf6a0', stroke: '#06240f' });
    PG.ui.text(c, S.sellI > S.haul.length ? S.haulLine : (S.haul.length ? S.sellI + ' / ' + S.haul.length + ' sold' : ''), W / 2, 262, { size: 14, color: '#d9ecff' });
    const n = S.haul.length;
    S.haul.forEach((f, i) => { if (i < S.sellI) return; c.save(); c.translate(W / 2 - n * 15 + i * 30 + 15, 330); c.rotate(-Math.PI / 2); c.scale(0.8, 0.8); f.t = S.t; drawFishShape(c, f, 0.75); c.restore(); });
  }
  function drawRent(c) {
    c.fillStyle = 'rgba(5,10,25,' + clamp(S.rentT * 1.5, 0, 0.78) + ')'; c.fillRect(0, 0, W, H);
    const k = PG.ease && PG.ease.outBack ? PG.ease.outBack(clamp(S.rentT * 2, 0, 1)) : clamp(S.rentT * 2, 0, 1);
    c.save(); c.translate(W / 2, 250); c.scale(k, k);
    PG.ui.panel(c, -250, -185, 500, 300, { color: 'rgba(34,24,22,0.97)', stroke: '#ff8a8a', lineWidth: 4 });
    // landlord gull
    c.save(); c.translate(-150, -60 + Math.sin(S.t * 3) * 3);
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, 20, 50, 56, 0, 0, TAU); c.fill(); c.fillStyle = '#c9d1d9'; c.beginPath(); c.ellipse(-16, 30, 26, 34, -0.3, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(8, -50, 28, 0, TAU); c.fill();
    c.fillStyle = '#ffcf33'; c.beginPath(); c.moveTo(28, -52); c.lineTo(70, -44); c.lineTo(28, -38); c.fill(); c.fillStyle = '#e63946'; c.beginPath(); c.arc(60, -42, 3, 0, TAU); c.fill();
    c.fillStyle = '#111'; c.beginPath(); c.arc(18, -58, 4, 0, TAU); c.fill(); c.strokeStyle = '#111'; c.lineWidth = 3; c.beginPath(); c.moveTo(8, -70); c.lineTo(28, -62); c.stroke();
    c.strokeStyle = '#d4a017'; c.lineWidth = 2.5; c.beginPath(); c.arc(19, -58, 9, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(19, -49); c.lineTo(26, -30); c.stroke();
    c.fillStyle = '#111'; c.fillRect(-12, -80, 44, 6); c.fillRect(-4, -112, 28, 34); c.fillStyle = '#c44536'; c.fillRect(-4, -86, 28, 6);
    c.fillStyle = '#f8f1dd'; c.save(); c.translate(52, 30); c.rotate(0.15); c.fillRect(-26, -34, 52, 66); c.fillStyle = '#9b2226'; c.fillRect(-18, -24, 36, 4); c.fillRect(-18, -14, 28, 4); c.fillRect(-18, -4, 32, 4); c.restore();
    c.restore();
    PG.ui.text(c, 'LANDLORD GULL', 60, -165, { size: 22, color: '#bfe9ff' });
    PG.ui.text(c, 'RENT IS DUE', 60, -128, { size: 34, color: '#ff8a8a', stroke: '#3a0a0a' });
    const r = rentOf(S.day);
    PG.ui.text(c, '$' + r.toLocaleString(), 60, -70, { size: 60, color: '#ffe066', stroke: '#3b2200' });
    PG.ui.text(c, 'You have $' + S.money.toLocaleString(), 60, -20, { size: 20, color: S.money >= r ? '#9bf6a0' : '#ff8a8a' });
    PG.ui.text(c, S.money >= r ? '"Pay up, feather-brain."' : '"No money? Then SWIM."', 60, 18, { size: 16, color: '#d9c7a8' });
    c.restore();
    if (S.rentT > 0.8) { const b = { x: W / 2 - 130, y: 345, w: 260, h: 56, label: S.money >= r ? 'PAY RENT' : 'FACE THE GULL', color: S.money >= r ? '#2ec4b6' : '#e63946', size: 26 }; S.btn.pay = b; PG.ui.button(game, c, b); }
  }
  function drawShop(c) {
    c.fillStyle = 'rgba(4,10,28,0.8)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'TACKLE SHOP', W / 2, 38, { size: 34, color: '#ffd23f', stroke: '#3b2a00' });
    PG.ui.text(c, 'Cash $' + S.money.toLocaleString() + '     Rent $' + rentOf(S.day).toLocaleString() + ' in ' + (3 - S.casts) + ' cast' + (3 - S.casts === 1 ? '' : 's'), W / 2, 72, { size: 18, color: '#d9ecff' });
    S.shopBtns = [];
    UKEYS.forEach((k, i) => {
      const col = i % 3, row = Math.floor(i / 3), x = 50 + col * 295, y = 100 + row * 170, w = 275, h = 155, lvl = S.up[k], max = lvl >= 4, cost = max ? 0 : costOf(k, lvl), can = !max && S.money >= cost;
      const b = { x: x, y: y, w: w, h: h, k: k }; S.shopBtns.push(b);
      const hov = PG.ui.hit(input.pointer.x, input.pointer.y, b) && !input.pointer.touch;
      PG.ui.panel(c, x, y, w, h, { color: hov ? 'rgba(40,60,100,0.95)' : 'rgba(22,34,64,0.92)', stroke: can ? '#9bf6a0' : max ? '#ffd23f' : '#44557a', lineWidth: 3 });
      PG.ui.text(c, (i + 1) + '. ' + UP[k].name, x + 14, y + 24, { size: 19, align: 'left', color: '#fff', stroke: '#0b1c33' });
      pips(c, x + 20, y + 52, lvl, 4, '#ffd23f');
      PG.ui.text(c, UP[k].tag(UP[k].vals[lvl]), x + 14, y + 80, { size: 15, align: 'left', color: '#bfe9ff' });
      if (!max) PG.ui.text(c, '\u2192 ' + UP[k].tag(UP[k].vals[lvl + 1]), x + 14, y + 102, { size: 15, align: 'left', color: '#9bf6a0' });
      else PG.ui.text(c, 'MAXED OUT!', x + 14, y + 102, { size: 16, align: 'left', color: '#ffd23f' });
      PG.ui.text(c, max ? '' : '$' + cost, x + w - 16, y + h - 26, { size: 28, align: 'right', color: can ? '#9bf6a0' : '#ff8a8a', stroke: '#0b1c33' });
    });
    const b = { x: W / 2 - 140, y: 450, w: 280, h: 58, label: 'CAST AGAIN!', color: '#ff7aa8', size: 28 }; S.btn.next = b; PG.ui.button(game, c, b);
    if (S.msgT > 0) PG.ui.text(c, S.msg, W / 2, 432, { size: 15, color: '#ffe9a8' });
  }
  function drawTitle(c) {
    c.fillStyle = 'rgba(4,16,36,0.35)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'REEL', W / 2 - 150, 120, { size: 96, color: '#ffe066', stroke: '#7a4a00', shadow: 'rgba(0,0,0,0.35)', rotate: -0.05 + Math.sin(S.t * 1.3) * 0.015 });
    PG.ui.text(c, 'PELICAN', W / 2 + 60, 190, { size: 96, color: '#fff', stroke: '#1d4e89', shadow: 'rgba(0,0,0,0.35)', rotate: 0.03 + Math.sin(S.t * 1.1) * 0.012 });
    PG.ui.text(c, 'Fish. Sell. Pay rent. Don\'t get evicted by a seagull.', W / 2, 262, { size: 20, color: '#fff', stroke: '#06203a' });
    const b = { x: W / 2 - 130, y: 330, w: 260, h: 64, label: 'GO FISHING', color: '#ff7aa8', size: 30 }; S.btn.start = b; PG.ui.button(game, c, b);
    PG.ui.text(c, 'Press SPACE or click', W / 2, 425, { size: 15, color: '#d9ecff', alpha: 0.75 });
    PG.ui.text(c, 'HI ' + S.hi.toLocaleString() + ' earned', W / 2, 460, { size: 16, color: '#ffe066' });
  }
  function drawOver(c) {
    c.fillStyle = 'rgba(4,8,22,' + clamp(S.endT * 1.4, 0, 0.85) + ')'; c.fillRect(0, 0, W, H);
    PG.ui.panel(c, W / 2 - 260, 40, 520, 460, { color: 'rgba(20,24,44,0.97)', stroke: '#ff8a8a', lineWidth: 4 });
    PG.ui.text(c, 'EVICTED!', W / 2, 90, { size: 56, color: '#ff8a8a', stroke: '#3a0a0a' });
    PG.ui.text(c, S.evictReason, W / 2, 132, { size: 15, color: '#d9c7a8' });
    PG.ui.text(c, '$' + S.total.toLocaleString(), W / 2, 196, { size: 62, color: '#9bf6a0', stroke: '#06240f' });
    PG.ui.text(c, 'total earned', W / 2, 232, { size: 15, color: '#bfe9ff' });
    PG.ui.text(c, '"' + rankOf(S.total) + '"', W / 2, 276, { size: 28, color: '#ffe066', stroke: '#3b2200' });
    if (S.newHi) PG.ui.text(c, 'NEW BEST!', W / 2 + 190, 190, { size: 22, color: '#ff9ff3', stroke: '#3b1a4a', rotate: 0.2 });
    const rows = [['Days survived', S.day - 1 + (S.casts > 0 ? 0 : 0)], ['Fish caught', S.caught], ['Golden fish', S.golds], ['Treasure chests', S.chests], ['Best catch', S.best ? '$' + S.best : '-'], ['Hi-score', '$' + S.hi.toLocaleString()]];
    rows.forEach((r, i) => { const x = W / 2 + (i % 2 ? 20 : -230), y = 322 + Math.floor(i / 2) * 32; PG.ui.text(c, r[0], x, y, { size: 16, align: 'left', color: '#9fb4d0' }); PG.ui.text(c, String(r[1]), x + 210, y, { size: 18, align: 'right', color: '#fff' }); });
    const b = { x: W / 2 - 120, y: 432, w: 240, h: 54, label: 'TRY AGAIN', color: '#ff7aa8', size: 26 }; S.btn.again = b; PG.ui.button(game, c, b);
  }
  function drawUI(c) {
    if (S.mode === 'title') { drawTitle(c); return; }
    drawHUD(c);
    if (S.mode === 'sell') drawSell(c);
    if (S.mode === 'rent') drawRent(c);
    if (S.mode === 'shop') drawShop(c);
    if (S.mode === 'over') drawOver(c);
  }

  window.__rp = { S: S, get fishes() { return fishes; }, get hook() { return hook; }, setAuto: (v) => { auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
