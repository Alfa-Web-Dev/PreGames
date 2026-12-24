/* TACO TRUCK TUESDAY - PreGames
 * Time-management cooking. Customers queue at your window with exact taco orders.
 * Mouse: click bins (shells, fillings), click grill patties when cooked, click a customer (or SERVE) to hand over the taco.
 * Keys: 1-9 bins, A S D F G grill slots, SPACE serve, X / Backspace trash taco.
 * Each day: earn money, pay rent, buy upgrades. Lose all hearts or miss the rent = game over.
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU, rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'taco-truck', title: 'Taco Truck Tuesday', width: W, height: H, bg: '#2a1233' });
  const audio = game.audio, input = game.input, fx = game.fx;

  const ING = [
    { id: 'soft', name: 'SOFT', kind: 'shell', col: '#f1d9a0', price: 2, ab: '' }, { id: 'hard', name: 'HARD', kind: 'shell', col: '#f2b630', price: 2, ab: '' },
    { id: 'beef', name: 'BEEF', kind: 'meat', col: '#8b4a2b', price: 4, ab: 'BF', cook: 4 }, { id: 'chick', name: 'CHICKEN', kind: 'meat', col: '#e6b567', price: 4, ab: 'CK', cook: 5.5 },
    { id: 'beans', name: 'BEANS', kind: 'top', col: '#6b3a24', price: 2, ab: 'BN' }, { id: 'cheese', name: 'CHEESE', kind: 'top', col: '#ffd23f', price: 2, ab: 'CH' },
    { id: 'lett', name: 'LETTUCE', kind: 'top', col: '#4fd05a', price: 1, ab: 'LT' }, { id: 'salsa', name: 'SALSA', kind: 'top', col: '#e63946', price: 1, ab: 'SA' }, { id: 'guac', name: 'GUAC', kind: 'top', col: '#9bc53d', price: 3, ab: 'GU' }
  ];
  const BYID = {}; ING.forEach((g, i) => { BYID[g.id] = g; g.i = i; });
  const BINS = ING.map((g, i) => ({ g: g, x: 20 + i * 104, y: 398, w: 98, h: 96 }));
  const GR = { x: 24, y: 312, w: 330, h: 72 };
  const BTN = { serve: { x: 684, y: 318, w: 120, h: 50, label: 'SERVE', color: '#2fbf71', size: 24 }, trash: { x: 818, y: 318, w: 110, h: 50, label: 'TRASH', color: '#e4572e', size: 22 } };
  const TYPES = [
    { n: 'Dino', body: '#6bbf59', belly: '#c8f0a0', f: 'spikes' }, { n: 'Pigeon', body: '#9aa3b5', belly: '#d9deea', f: 'beak' }, { n: 'Ghost', body: '#f4f6ff', belly: '#ffffff', f: 'ghost' },
    { n: 'Alien', body: '#7be0a2', belly: '#c9f7dd', f: 'antenna' }, { n: 'Granny', body: '#c77dff', belly: '#e9c9ff', f: 'granny' }, { n: 'Robot', body: '#8fa7c7', belly: '#c9d7ea', f: 'robot' }, { n: 'Cat', body: '#ffb86b', belly: '#ffe3bf', f: 'cat' }
  ];
  const QUIPS = ['Extra salsa. My ancestors demand it.', 'Make it quick, I have a meteor to catch.', 'No onions. Onions know what they did.', 'Surprise me. But correctly.', 'I have been fasting since Tuesday.', 'Is this gluten-free? Is anything?', 'One taco. Zero judgement.', 'My horoscope said: guac.'];
  const RANKS = [[0, 'Taco Rookie'], [500, 'Salsa Sprinkler'], [1100, 'Grill Goblin'], [1900, 'Guac Guru'], [2900, 'Truck Tycoon'], [4200, 'Taco Overlord'], [6000, 'Supreme Tacolord']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };
  const UPS = [
    { id: 'grill', name: 'Bigger Grill', desc: '+1 grill slot', cost: [90, 170] }, { id: 'speed', name: 'Turbo Burners', desc: 'Meat cooks 20% faster', cost: [70, 120, 190] },
    { id: 'pat', name: 'Comfy Queue', desc: 'Customers wait 15% longer', cost: [60, 110, 170] }, { id: 'price', name: 'Shiny Sign', desc: '+12% on every taco', cost: [90, 150, 240] },
    { id: 'rep', name: 'Raccoon Repellent', desc: 'No more bin thieves', cost: [100] }, { id: 'heart', name: 'Complaint Box', desc: '+1 max heart (and heals 1)', cost: [120, 200] }
  ];
  const SONG = (function () {
    const ch = [[57, 61, 64], [62, 66, 69], [64, 68, 71], [57, 61, 64]], bass = [], arp = [], lead = [], r = PG.seeded(77), sc = [69, 73, 76, 78, 81];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 4 === 0 ? c[0] - 24 : i % 4 === 2 ? c[2] - 24 : 0); arp.push(i % 2 ? c[(i >> 1) % 3] : 0); lead.push(i % 4 === 1 && r() < 0.6 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 128, bass: bass, arp: arp, lead: lead, leadType: 'square', drums: 'k.h.s.h.k.hks.h.' };
  })();

  /* ---------- state ---------- */
  const S = { mode: 'title', t: 0, btn: {}, hi: PG.save.get('tt-hi', 0), auto: /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : ''), started: false, botT: 0, shop: [] };
  const G = { day: 1, money: 0, earned: 0, hearts: 3, maxHearts: 3, up: { grill: 0, speed: 0, pat: 0, price: 0, rep: 0, heart: 0 }, served: 0, combo: 0, bestCombo: 0, perfectDay: true };
  let D = null, cust = [], grill = [], plate = { shell: null, items: [] }, coon = null, parts = [], texts = [], msg = { s: '', t: 0, c: '#fff' }, cars = [];
  const slots = () => 3 + G.up.grill;
  const dayLen = () => 70;
  const rentOf = (d) => Math.round(25 + 18 * d + 0.8 * d * d);
  function say(s, t, c) { msg = { s: s, t: t || 1.4, c: c || '#fff' }; }
  function ptext(str, x, y, col, size) { texts.push({ str: str, x: x, y: y, col: col || '#fff', size: size || 24, t: 0 }); }
  function puff(x, y, o) { for (let i = 0; i < (o.n || 8); i++) { const a = rand(0, TAU), sp = rand(30, o.sp || 140); parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up || 0), g: o.g === undefined ? 300 : o.g, life: 0, max: rand(0.4, 0.9), col: pick(o.cols || ['#fff']), size: rand(3, o.size || 6), conf: !!o.conf }); } }

  function reset() { Object.assign(G, { day: 1, money: 0, earned: 0, hearts: 3, maxHearts: 3, up: { grill: 0, speed: 0, pat: 0, price: 0, rep: 0, heart: 0 }, served: 0, combo: 0, bestCombo: 0, perfectDay: true }); }
  function startRun() { reset(); if (!S.started) { S.started = true; game.report('start'); } audio.music.start(SONG); startDay(); }
  function startDay() {
    D = { t: 0, state: 'banner', timer: 2.2, left: dayLen(), spawnT: 1.2, earned: 0, tips: 0, served: 0, lost: 0, perfect: true, coonT: rand(14, 26), closeT: 0 };
    cust = []; grill = []; for (let i = 0; i < slots(); i++) grill.push({ meat: null, t: 0 }); plate = { shell: null, items: [] }; coon = null; parts = []; texts = []; S.mode = 'play';
  }
  function genOrder() {
    const d = G.day, n = clamp(1 + Math.floor(Math.random() * 2) + Math.floor((d - 1) * 0.5), 1, 4), pool = ING.filter((g) => g.kind !== 'shell'), items = [];
    let meat = Math.random() < 0.55 + d * 0.03;
    while (items.length < n) { const g = pick(pool); if (items.indexOf(g.id) >= 0) continue; if (g.kind === 'meat') { if (!meat) continue; meat = false; } items.push(g.id); }
    return { shell: Math.random() < 0.5 ? 'soft' : 'hard', items: items };
  }
  function spawnCust() {
    const d = G.day, vip = d >= 2 && Math.random() < 0.13, base = clamp(34 - d * 2.2, 11, 32) * (1 + 0.15 * G.up.pat) * (vip ? 0.75 : 1);
    cust.push({ type: pick(TYPES), order: genOrder(), pat: base, max: base, x: 1100, y: 290, sc: 0.8, state: 'wait', wrong: 0, vip: vip, quip: pick(QUIPS), t: 0, seed: Math.random() * 10, mood: 0 });
    audio.sfx('honk', 1.4);
  }
  const keyOf = (o) => o.shell + ':' + o.items.slice().sort().join(',');
  const sameOrder = (o) => plate.shell === o.shell && keyOf({ shell: plate.shell, items: plate.items }) === keyOf(o);
  const price = (o) => Math.round((BYID[o.shell].price + o.items.reduce((s, i) => s + BYID[i].price, 0)) * (1 + 0.12 * G.up.price));

  /* ---------- actions ---------- */
  function clickBin(i) {
    const g = BINS[i].g; if (coon && coon.bin === i) { coon.hp--; audio.sfx('quack', 1.5); fx.shake(3); puff(BINS[i].x + 49, BINS[i].y + 20, { n: 8, cols: ['#777', '#ccc'] }); if (coon.hp <= 0) { ptext('SHOO!', BINS[i].x + 49, BINS[i].y - 10, '#ffd23f', 28); coon = null; D.coonT = rand(16, 28); audio.sfx('win', 1.2); } return; }
    if (g.kind === 'shell') { if (plate.shell) { say('Already have a shell!', 1); audio.sfx('hurt', 1.3); return; } plate.shell = g.id; audio.sfx('plop', 1.2); puff(500, 340, { n: 6, cols: [g.col], up: 60 }); return; }
    if (g.kind === 'meat') { const s = grill.find((x) => !x.meat); if (!s) { say('Grill is full!', 1); audio.sfx('hurt', 1.3); return; } s.meat = g.id; s.t = 0; audio.sfx('blep', 1.3); return; }
    addItem(g.id);
  }
  function addItem(id) {
    if (!plate.shell) { say('Grab a shell first!', 1.2); audio.sfx('hurt', 1.3); return false; }
    if (plate.items.length >= 4) { say('Taco is full!', 1); audio.sfx('hurt', 1.3); return false; }
    if (plate.items.indexOf(id) >= 0) { say('Already has ' + BYID[id].name.toLowerCase() + '!', 1); audio.sfx('hurt', 1.3); return false; }
    plate.items.push(id); audio.sfx('pop', 1 + plate.items.length * 0.12); puff(500, 330, { n: 6, cols: [BYID[id].col], up: 80 }); return true;
  }
  function clickSlot(i) {
    const s = grill[i]; if (!s || !s.meat) return; const g = BYID[s.meat], ct = g.cook * (1 - 0.2 * G.up.speed);
    if (s.t < ct) { say('Still raw!', 0.9); audio.sfx('hurt', 1.4); return; }
    if (s.t > ct + 4) { s.meat = null; G.money = Math.max(0, G.money - 2); ptext('-$2 burnt', GR.x + 40 + i * 62, GR.y - 6, '#ff8a7a', 20); audio.sfx('thud', 0.9); return; }
    if (addItem(s.meat)) s.meat = null;
  }
  function trash() { if (!plate.shell) return; plate = { shell: null, items: [] }; audio.sfx('thud', 1.1); G.combo = 0; }
  function serve(c) {
    if (!c || c.state !== 'wait' || !plate.shell) { if (!plate.shell) { say('Nothing to serve!', 1); audio.sfx('hurt', 1.3); } return; }
    const idx = cust.indexOf(c), cx = c.x, cy = c.y - 130 * c.sc;
    if (sameOrder(c.order)) {
      const base = price(c.order), ratio = c.pat / c.max, tip = Math.round(base * 0.7 * ratio), cb = 1 + 0.1 * Math.min(5, G.combo), vip = c.vip ? 2 : 1, pay = Math.round((base + tip) * cb * vip);
      G.money += pay; G.earned += pay; D.earned += pay; D.tips += tip; D.served++; G.served++; G.combo++; G.bestCombo = Math.max(G.bestCombo, G.combo); c.state = 'happy'; c.t = 0;
      ptext('+$' + pay, cx, cy - 20, '#ffe066', 34); if (tip > 0) ptext('tip $' + tip, cx + 60, cy + 10, '#9bf6a0', 18); if (G.combo >= 2) ptext('x' + G.combo + ' combo!', cx - 60, cy + 30, '#ff9f1c', 20);
      audio.sfx('coin', 1 + Math.min(G.combo, 6) * 0.06); audio.sfx('chime', 4 + Math.min(G.combo, 8)); puff(cx, cy, { n: 14, cols: ['#ffd23f', '#ff9f1c', '#fff'], up: 120, conf: true }); fx.flash('#ffd23f', 0.08);
    } else {
      c.wrong++; c.pat -= c.max * 0.25; G.combo = 0; D.perfect = false; audio.sfx('hurt', 0.9); fx.shake(5); ptext('WRONG!', cx, cy - 10, '#ff6b6b', 32); c.mood = 1;
      if (c.wrong >= 2) { c.state = 'angry'; c.t = 0; loseHeart(c); }
    }
    plate = { shell: null, items: [] }; void idx;
  }
  function loseHeart(c) { G.hearts--; G.combo = 0; D.lost++; D.perfect = false; fx.shake(8); fx.flash('#ff2e63', 0.2); audio.sfx('lose'); ptext('-1 HEART', c.x, c.y - 150, '#ff6b6b', 30); if (G.hearts <= 0) gameOver('Everyone left angry. Yelp reviews: 1 star.'); }
  function gameOver(why) { if (S.mode === 'over') return; S.mode = 'over'; S.endT = 0; S.why = why; audio.music.stop(); S.newHi = G.earned > S.hi; if (S.newHi) { S.hi = G.earned; PG.save.set('tt-hi', S.hi); } game.report('gameover', { score: G.earned, best: S.hi, day: G.day }); }

  /* ---------- update ---------- */
  const targetPos = [[420, 294, 0.88], [250, 282, 0.72], [640, 282, 0.72], [110, 272, 0.6]];
  function updateDay(dt) {
    D.t += dt;
    if (D.state === 'banner') { D.timer -= dt; if (D.timer <= 0) D.state = 'run'; return; }
    if (D.state === 'run') { D.left -= dt; D.spawnT -= dt; if (D.spawnT <= 0 && cust.filter((c) => c.state === 'wait').length < 4) { spawnCust(); D.spawnT = clamp(6.2 - G.day * 0.6, 1.7, 6) * rand(0.8, 1.2); } if (D.left <= 0) { D.state = 'closing'; D.closeT = 6; say('We are CLOSED! Finish the line.', 2.5, '#ffe066'); } }
    else if (D.state === 'closing') { D.closeT -= dt; if (!cust.some((c) => c.state === 'wait') || D.closeT <= 0) { cust.forEach((c) => { if (c.state === 'wait') { c.state = 'leaving'; c.t = 0; } }); D.state = 'done'; D.timer = 1; } }
    else if (D.state === 'done') { D.timer -= dt; if (D.timer <= 0) endDay(); return; }
    // grill
    for (const s of grill) if (s.meat) { s.t += dt; }
    // raccoon
    if (!G.up.rep && G.day >= 3 && D.state === 'run') { if (!coon) { D.coonT -= dt; if (D.coonT <= 0) { coon = { bin: 4 + Math.floor(Math.random() * 5), hp: 2, t: 0 }; say('A RACCOON is raiding a bin! Click it!', 2.4, '#ff9f1c'); audio.sfx('quack', 0.6); } } else coon.t += dt; }
    // customers
    let qi = 0;
    for (let i = cust.length - 1; i >= 0; i--) {
      const c = cust[i]; c.t += dt;
      if (c.state === 'wait') {
        const tp = targetPos[Math.min(qi, 3)]; c.x += (tp[0] - c.x) * Math.min(1, dt * 4); c.y += (tp[1] - c.y) * Math.min(1, dt * 4); c.sc += (tp[2] - c.sc) * Math.min(1, dt * 4); qi++;
        c.pat -= dt * (qi === 1 ? 1 : 0.6); if (c.pat <= 0) { c.state = 'angry'; c.t = 0; loseHeart(c); } else if (c.pat < c.max * 0.35) c.mood = 1;
      } else if (c.state === 'happy' || c.state === 'angry' || c.state === 'leaving') { c.x += (c.state === 'angry' ? 1 : 1) * dt * 260; c.y += Math.sin(c.t * 14) * 0.6; if (c.t > 1.4) cust.splice(i, 1); }
    }
    cust.sort((a, b) => (a.state === 'wait' ? 0 : 1) - (b.state === 'wait' ? 0 : 1));
  }
  function endDay() {
    S.mode = 'summary'; S.sumT = 0; const rent = rentOf(G.day); S.rent = rent; S.paid = G.money >= rent; if (S.paid) G.money -= rent;
    S.heal = false; if (D.perfect && G.hearts < G.maxHearts && S.paid) { G.hearts++; S.heal = true; }
    audio.sfx(S.paid ? 'win' : 'lose');
  }
  function openShop() { S.mode = 'shop'; audio.sfx('click'); }
  function buy(u) { const lv = G.up[u.id]; if (lv >= u.cost.length) return; const c = u.cost[lv]; if (G.money < c) { audio.sfx('hurt', 1.2); say('Not enough cash!', 1.2); return; } G.money -= c; G.up[u.id]++; if (u.id === 'heart') { G.maxHearts++; G.hearts = Math.min(G.maxHearts, G.hearts + 1); } audio.sfx('powerup'); audio.sfx('coin'); }
  function nextDay() { G.day++; audio.sfx('click'); startDay(); }
  function updateParts(dt) { for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.life > p.max) parts.splice(i, 1); } for (let i = texts.length - 1; i >= 0; i--) { texts[i].t += dt; texts[i].y -= 36 * dt; if (texts[i].t > 1) texts.splice(i, 1); } if (msg.t > 0) msg.t -= dt; for (let i = cars.length - 1; i >= 0; i--) { cars[i].x += cars[i].v * dt; if (cars[i].x > W + 200 || cars[i].x < -300) cars.splice(i, 1); } if (Math.random() < dt * 0.25 && cars.length < 2) { const dir = Math.random() < 0.5 ? 1 : -1; cars.push({ x: dir > 0 ? -200 : W + 100, v: dir * rand(120, 220), col: pick(['#ef476f', '#118ab2', '#ffd166', '#06d6a0']) }); } }
  function hitRect(p, r) { return PG.ui.hit(p.x, p.y, r); }
  function handleInput() {
    const p = input.pointer;
    if (p.pressed) {
      for (const b of BINS) if (hitRect(p, b)) { clickBin(b.g.i); return; }
      for (let i = 0; i < grill.length; i++) if (hitRect(p, { x: GR.x + 8 + i * 62, y: GR.y + 6, w: 58, h: GR.h - 8 })) { clickSlot(i); return; }
      if (hitRect(p, BTN.serve)) { serveAuto(); return; } if (hitRect(p, BTN.trash)) { trash(); return; }
      for (const c of cust) if (c.state === 'wait' && Math.abs(p.x - c.x) < 50 * c.sc && p.y > c.y - 180 * c.sc && p.y < c.y + 10) { serve(c); return; }
    }
    for (let i = 0; i < 9; i++) if (input.pressed('Digit' + (i + 1), 'Numpad' + (i + 1))) clickBin(i);
    ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG'].forEach((k, i) => { if (input.pressed(k)) clickSlot(i); });
    if (input.pressed('Space', 'Enter')) serveAuto(); if (input.pressed('KeyX', 'Backspace')) trash();
  }
  function serveAuto() { const w = cust.filter((c) => c.state === 'wait'); if (!w.length) { say('Nobody to serve.', 1); return; } serve(w.find((c) => plate.shell && sameOrder(c.order)) || w[0]); }
  function bot(dt) {
    S.botT -= dt; if (S.botT > 0) return; S.botT = 0.32; const w = cust.filter((c) => c.state === 'wait'); if (coon) { clickBin(coon.bin); return; }
    for (let i = 0; i < grill.length; i++) { const s = grill[i]; if (s.meat && s.t > BYID[s.meat].cook * (1 - 0.2 * G.up.speed) + 3.5) { clickSlot(i); return; } }
    if (!w.length) return;
    const need = {}; w.forEach((c) => c.order.items.forEach((it) => { if (BYID[it].kind === 'meat') need[it] = (need[it] || 0) + 1; }));
    for (const m in need) { const have = grill.filter((s) => s.meat === m).length; if (have < Math.min(need[m], 2) && grill.some((s) => !s.meat)) { clickBin(BYID[m].i); return; } }
    const tgt = w.slice().sort((a, b) => a.pat - b.pat)[0], o = tgt.order;
    if (plate.shell && !(plate.shell === o.shell && plate.items.every((i) => o.items.indexOf(i) >= 0))) { trash(); return; }
    if (!plate.shell) { clickBin(BYID[o.shell].i); return; }
    for (const it of o.items) { if (plate.items.indexOf(it) >= 0) continue; if (BYID[it].kind === 'meat') { const si = grill.findIndex((s) => s.meat === it && s.t >= BYID[it].cook * (1 - 0.2 * G.up.speed) && s.t < BYID[it].cook + 3.5); if (si >= 0) { clickSlot(si); return; } continue; } clickBin(BYID[it].i); return; }
    if (sameOrder(o)) serve(tgt);
  }
  const scene = {
    enter() { }, update(dt) {
      S.t += dt; updateParts(dt);
      if (S.mode === 'title') { if (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.play || {}) || (S.auto && S.t > 0.3)) { audio.unlock(); audio.sfx('click'); startRun(); } }
      else if (S.mode === 'play' && D) { updateDay(dt); if (S.auto) bot(dt); else if (D.state === 'run' || D.state === 'closing') handleInput(); }
      else if (S.mode === 'summary') { S.sumT += dt; if (S.sumT > 0.6 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.go || {}) || S.auto)) { if (!S.paid) gameOver('Could not pay the rent. Mr. Pickle seized the truck.'); else openShop(); } }
      else if (S.mode === 'shop') {
        if (PG.ui.clicked(game, S.btn.next || {}) || input.pressed('Enter') || S.auto) nextDay(); else { const p = input.pointer; if (p.pressed) UPS.forEach((u, i) => { if (S.btn['u' + i] && PG.ui.hit(p.x, p.y, S.btn['u' + i])) buy(u); }); if (S.auto) { /* bot buys nothing fancy */ } }
        if (S.auto) UPS.forEach((u) => { if (G.up[u.id] < u.cost.length && G.money >= u.cost[G.up[u.id]] + rentOf(G.day + 1) && ['grill', 'pat', 'price', 'speed'].indexOf(u.id) >= 0) buy(u); });
      } else if (S.mode === 'over') { S.endT += dt; if (S.endT > 0.8 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.again || {}) || S.auto)) { audio.sfx('click'); startRun(); } }
    }, draw(c) { drawScene(c); }, drawUI(c) { drawUI(c); }
  };

  /* ---------- drawing ---------- */
  function rr(c, x, y, w, h, r) { PG.ui.roundRect(c, x, y, w, h, r); }
  function dayCols() { const d = (G.day - 1) % 4; return [['#7ec8f0', '#d9f1ff'], ['#4aa3e0', '#bfe8ff'], ['#ff9a5a', '#ffe0a8'], ['#2b2a6b', '#6a5acd']][d]; }
  function drawStreet(c) {
    const cols = dayCols(); let g = c.createLinearGradient(0, 64, 0, 220); g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]); c.fillStyle = g; c.fillRect(0, 64, W, 160);
    if ((G.day - 1) % 4 === 3) { c.fillStyle = '#fff'; for (let i = 0; i < 25; i++) c.fillRect((i * 97) % W, 70 + (i * 37) % 80, 2, 2); }
    c.fillStyle = (G.day - 1) % 4 === 3 ? '#f5f0c8' : '#fff3a8'; c.beginPath(); c.arc(780, 112 + ((G.day - 1) % 4) * 14, 34, 0, TAU); c.fill();
    [[0.25, '#6b84b3', 90], [0.5, '#4b5f8f', 60]].forEach((l, li) => { c.fillStyle = l[1]; for (let i = 0; i < 12; i++) { const bx = ((i * 97 + li * 41) % 1100) - 40 + Math.sin(S.t * 0.1) * 4 * l[0], bh = 40 + ((i * 53 + li * 17) % l[2]); c.fillRect(bx, 224 - bh, 70, bh); c.fillStyle = 'rgba(255,240,150,0.5)'; for (let k = 0; k < 3; k++) c.fillRect(bx + 10 + k * 18, 224 - bh + 10, 8, 8); c.fillStyle = l[1]; } });
    g = c.createLinearGradient(0, 224, 0, 300); g.addColorStop(0, '#5a5f72'); g.addColorStop(1, '#40445a'); c.fillStyle = g; c.fillRect(0, 224, W, 40);
    c.fillStyle = '#b9b4c8'; c.fillRect(0, 262, W, 38); c.fillStyle = 'rgba(0,0,0,0.12)'; for (let i = 0; i < 14; i++) c.fillRect(i * 74, 262, 2, 38);
    c.strokeStyle = '#ffe066'; c.lineWidth = 3; c.setLineDash([26, 22]); c.beginPath(); c.moveTo(-S.t * 40 % 48, 244); c.lineTo(W, 244); c.stroke(); c.setLineDash([]);
    for (const car of cars) { const y = 232, dir = car.v > 0 ? 1 : -1; c.save(); c.translate(car.x, y); c.scale(dir, 1); c.fillStyle = car.col; rr(c, -50, -22, 100, 26, 8); c.fill(); rr(c, -26, -38, 52, 22, 8); c.fill(); c.fillStyle = '#cfefff'; c.fillRect(-20, -34, 18, 14); c.fillRect(2, -34, 18, 14); c.fillStyle = '#111'; c.beginPath(); c.arc(-28, 4, 9, 0, TAU); c.arc(28, 4, 9, 0, TAU); c.fill(); c.restore(); }
    c.fillStyle = '#3a3f55'; c.fillRect(870, 130, 8, 170); c.fillStyle = '#ffe066'; c.beginPath(); c.arc(874, 128, 10, 0, TAU); c.fill();
  }
  function drawTruckFrame(c) {
    // awning
    let g = c.createLinearGradient(0, 56, 0, 112); g.addColorStop(0, "#ff5d73"); g.addColorStop(1, "#c1273f"); c.fillStyle = g; c.fillRect(0, 56, W, 40);
    for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#fff' : '#ff5d73'; c.beginPath(); c.moveTo(i * 80, 96); c.lineTo(i * 80 + 80, 96); c.lineTo(i * 80 + 80, 100); c.arc(i * 80 + 40, 100, 40, 0, Math.PI); c.closePath(); c.fill(); c.strokeStyle = '#7a1428'; c.lineWidth = 2; c.stroke(); }
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0, 108, W, 14);
    // counter + interior
    g = c.createLinearGradient(0, 296, 0, H); g.addColorStop(0, '#d8a46b'); g.addColorStop(0.1, '#b97f45'); g.addColorStop(0.14, '#4a2a3d'); g.addColorStop(1, '#2a1233'); c.fillStyle = g; c.fillRect(0, 296, W, H - 296);
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(0, 296, W, 4); c.fillStyle = '#7a4a22'; c.fillRect(0, 388, W, 8);
    c.fillStyle = 'rgba(255,255,255,0.06)'; for (let i = 0; i < 20; i++) c.fillRect(i * 52, 300, 2, 88);
    c.fillStyle = '#1e0d2a'; c.fillRect(0, 0, 18, 300); c.fillRect(W - 18, 0, 18, 300);
  }
  function drawCust(c, cu) {
    const T = cu.type, s = cu.sc, x = cu.x, y = cu.y, bob = Math.sin(S.t * 3 + cu.seed) * 2 * s, happy = cu.state === 'happy', ang = cu.state === 'angry';
    c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(0, 4, 46, 11, 0, 0, TAU); c.fill();
    c.translate(0, bob); c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = '#2a1233';
    if (T.f === 'ghost') c.globalAlpha = 0.85;
    c.fillStyle = T.body; rr(c, -36, -92, 72, 92, 26); c.fill(); c.stroke(); c.fillStyle = T.belly; c.beginPath(); c.ellipse(0, -38, 22, 30, 0, 0, TAU); c.fill();
    if (T.f === 'robot') { c.fillStyle = '#ff6b6b'; c.fillRect(-10, -50, 20, 10); c.fillStyle = '#4cc9f0'; c.fillRect(-10, -34, 20, 8); }
    c.fillStyle = T.body; c.beginPath(); c.arc(0, -118, 36, 0, TAU); c.fill(); c.stroke();
    if (T.f === 'spikes') { c.fillStyle = '#3f8f3a'; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 12 - 7, -150); c.lineTo(i * 12, -166 + Math.abs(i) * 4); c.lineTo(i * 12 + 7, -150); c.closePath(); c.fill(); c.stroke(); } }
    if (T.f === 'cat' || T.f === 'granny') { if (T.f === 'cat') { c.fillStyle = T.body; c.beginPath(); c.moveTo(-34, -132); c.lineTo(-30, -162); c.lineTo(-10, -146); c.closePath(); c.moveTo(34, -132); c.lineTo(30, -162); c.lineTo(10, -146); c.closePath(); c.fill(); c.stroke(); } else { c.fillStyle = '#e8e8f0'; c.beginPath(); c.arc(0, -158, 16, 0, TAU); c.arc(-28, -138, 12, 0, TAU); c.arc(28, -138, 12, 0, TAU); c.fill(); c.stroke(); } }
    if (T.f === 'antenna') { c.beginPath(); c.moveTo(0, -152); c.lineTo(0, -172); c.stroke(); c.fillStyle = '#ff4fd8'; c.beginPath(); c.arc(0, -174, 6, 0, TAU); c.fill(); c.stroke(); }
    if (T.f === 'robot') { c.fillStyle = '#ffd23f'; c.fillRect(-4, -166, 8, 14); }
    if (cu.vip) { c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(-18, -150); c.lineTo(-22, -176); c.lineTo(-8, -164); c.lineTo(0, -180); c.lineTo(8, -164); c.lineTo(22, -176); c.lineTo(18, -150); c.closePath(); c.fill(); c.stroke(); }
    const ey = -124; c.fillStyle = '#fff'; c.beginPath(); c.arc(-13, ey, 10, 0, TAU); c.arc(13, ey, 10, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#111'; const lx = clamp((input.pointer.x - x) * 0.02, -3, 3); c.beginPath(); c.arc(-12 + lx, ey + 1, 4.5, 0, TAU); c.arc(14 + lx, ey + 1, 4.5, 0, TAU); c.fill();
    if (T.f === 'beak') { c.fillStyle = '#ffb703'; c.beginPath(); c.moveTo(-8, -110); c.lineTo(8, -110); c.lineTo(0, -98); c.closePath(); c.fill(); c.stroke(); }
    c.lineWidth = 3; c.strokeStyle = '#2a1233'; c.beginPath(); if (happy) c.arc(0, -108, 12, 0.1 * Math.PI, 0.9 * Math.PI); else if (ang || cu.mood) { c.arc(0, -96, 11, 1.15 * Math.PI, 1.85 * Math.PI); } else { c.moveTo(-9, -104); c.lineTo(9, -104); } c.stroke();
    if (ang || cu.mood) { c.beginPath(); c.moveTo(-24, ey - 14); c.lineTo(-5, ey - 8); c.moveTo(24, ey - 14); c.lineTo(5, ey - 8); c.stroke(); }
    if (T.f === 'granny') { c.strokeStyle = '#2a1233'; c.lineWidth = 2; c.beginPath(); c.arc(-13, ey, 12, 0, TAU); c.arc(13, ey, 12, 0, TAU); c.moveTo(-1, ey); c.lineTo(1, ey); c.stroke(); }
    c.restore();
  }
  function icon(c, id, x, y, sz) {
    const g = BYID[id]; if (g.kind === 'shell') { c.fillStyle = g.col; c.beginPath(); c.arc(x, y + sz * 0.15, sz * 0.5, Math.PI, TAU); c.closePath(); c.fill(); c.strokeStyle = '#6b4a1a'; c.lineWidth = 2; c.stroke(); return; }
    c.fillStyle = g.col; rr(c, x - sz / 2, y - sz / 2, sz, sz, sz * 0.28); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 2; c.stroke(); PG.ui.text(c, g.ab, x, y + 1, { size: sz * 0.45, color: g.id === 'cheese' || g.id === 'chick' || g.id === 'soft' ? '#4a2c00' : '#fff' });
  }
  function drawBubble(c, cu, front) {
    const o = cu.order, n = o.items.length + 1, sz = front ? 32 : 26, w = n * (sz + 6) + 14, h = sz + 22, side = cu.x < 330 ? -1 : 1, x = cu.x + side * (62 * cu.sc) + (side < 0 ? -w : 0), y = Math.max(104, cu.y - 150 * cu.sc - h / 2);
    c.fillStyle = cu.vip ? '#fff2b3' : '#fff'; rr(c, x, y, w, h, 12); c.fill(); c.strokeStyle = cu.vip ? '#e0a800' : '#2a1233'; c.lineWidth = 3; c.stroke(); c.beginPath(); const ex = side > 0 ? x : x + w; c.moveTo(ex, y + h / 2 - 8); c.lineTo(ex + side * -12, y + h / 2); c.lineTo(ex, y + h / 2 + 8); c.fillStyle = cu.vip ? '#fff2b3' : '#fff'; c.fill();
    icon(c, o.shell, x + 7 + sz / 2, y + h / 2 - 5, sz); o.items.forEach((it, i) => icon(c, it, x + 7 + sz / 2 + (i + 1) * (sz + 6), y + h / 2 - 5, sz));
    const k = clamp(cu.pat / cu.max, 0, 1); c.fillStyle = 'rgba(0,0,0,0.25)'; rr(c, x + 6, y + h - 10, w - 12, 6, 3); c.fill(); c.fillStyle = k > 0.5 ? '#4ade80' : k > 0.25 ? '#ffd23f' : '#ff4d6d'; rr(c, x + 6, y + h - 10, Math.max(4, (w - 12) * k), 6, 3); c.fill();
  }
  function drawTaco(c, x, y, sh, items, scale) {
    c.save(); c.translate(x, y); c.scale(scale, scale); const g = sh ? BYID[sh] : null; c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(0, 10, 80, 16, 0, 0, TAU); c.fill();
    if (!g) { c.restore(); return; }
    c.lineWidth = 3.5; c.strokeStyle = '#6b4a1a'; c.lineJoin = 'round'; c.fillStyle = PG.shade(g.col, -0.15); c.beginPath(); c.ellipse(0, -2, 76, 24, 0, Math.PI, TAU); c.lineTo(76, -2); c.ellipse(0, -2, 76, 22, 0, 0, Math.PI); c.closePath(); c.fill(); c.stroke();
    items.forEach((id, i) => { const it = BYID[id], px = -52 + i * 34 + (items.length < 4 ? 14 : 0); c.fillStyle = it.col; c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 2; c.beginPath(); c.ellipse(px, -30 - (i % 2) * 5, 22, 17, 0, 0, TAU); c.fill(); c.stroke(); });
    c.fillStyle = g.col; c.beginPath(); c.ellipse(0, -2, 76, 20, 0, 0, Math.PI); c.fill(); c.strokeStyle = '#6b4a1a'; c.lineWidth = 3.5; c.stroke(); if (sh === 'hard') { c.strokeStyle = 'rgba(160,100,0,0.55)'; c.lineWidth = 2; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 20, 4); c.lineTo(i * 20 + 4, 17); c.stroke(); } }
    c.restore();
  }
  function drawBin(c, b, hov) {
    const g = b.g, dis = coon && coon.bin === g.i, y = b.y - (hov ? 4 : 0);
    c.fillStyle = 'rgba(0,0,0,0.35)'; rr(c, b.x + 4, y + 10, b.w, b.h, 14); c.fill();
    const gr = c.createLinearGradient(0, y, 0, y + b.h); gr.addColorStop(0, '#e9edf5'); gr.addColorStop(1, '#8e98ad'); c.fillStyle = gr; rr(c, b.x, y + 20, b.w, b.h - 20, 12); c.fill(); c.strokeStyle = '#3a2f55'; c.lineWidth = 3; c.stroke();
    c.fillStyle = '#566078'; c.beginPath(); c.ellipse(b.x + b.w / 2, y + 26, b.w / 2, 14, 0, 0, TAU); c.fill(); c.stroke();
    if (g.kind === 'shell') { for (let k = 0; k < 3; k++) { c.fillStyle = PG.shade(g.col, -0.1 * k); c.strokeStyle = '#6b4a1a'; c.lineWidth = 2; c.beginPath(); c.ellipse(b.x + b.w / 2, y + 24 - k * 3, 34, 11, 0, Math.PI, TAU); c.fill(); c.stroke(); } }
    else { const mg = c.createRadialGradient(b.x + b.w / 2 - 8, y + 12, 2, b.x + b.w / 2, y + 22, 40); mg.addColorStop(0, PG.shade(g.col, 0.3)); mg.addColorStop(1, g.col); c.fillStyle = mg; c.beginPath(); c.ellipse(b.x + b.w / 2, y + 24, b.w / 2 - 8, 11, 0, 0, TAU); c.fill(); c.beginPath(); c.ellipse(b.x + b.w / 2, y + 16, b.w / 2 - 20, 9, 0, 0, TAU); c.fill(); if (g.kind === 'meat') { c.fillStyle = 'rgba(255,120,120,0.5)'; c.beginPath(); c.ellipse(b.x + b.w / 2, y + 17, 18, 6, 0, 0, TAU); c.fill(); } }
    PG.ui.text(c, g.name, b.x + b.w / 2, y + 56, { size: 15, color: '#2a1233' }); PG.ui.text(c, g.kind === 'meat' ? 'GRILL' : '$' + g.price, b.x + b.w / 2, y + 76, { size: 12, color: '#3a2f55' });
    c.fillStyle = '#2a1233'; rr(c, b.x + 6, y + 30, 22, 20, 6); c.fill(); PG.ui.text(c, String(g.i + 1), b.x + 17, y + 41, { size: 14, color: '#ffe066' });
    if (dis) { c.fillStyle = 'rgba(0,0,0,0.5)'; rr(c, b.x, y + 4, b.w, b.h - 4, 12); c.fill(); c.fillStyle = '#6b6b7a'; c.beginPath(); c.arc(b.x + 49, y + 40, 24, 0, TAU); c.arc(b.x + 30, y + 22, 9, 0, TAU); c.arc(b.x + 68, y + 22, 9, 0, TAU); c.fill(); c.strokeStyle = '#222'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#fff'; c.fillRect(b.x + 36, y + 34, 8, 8); c.fillRect(b.x + 54, y + 34, 8, 8); c.fillStyle = '#111'; c.fillRect(b.x + 40, y + 36, 3, 4); c.fillRect(b.x + 58, y + 36, 3, 4); PG.ui.text(c, 'CLICK!', b.x + 49, y + 76, { size: 16, color: '#ffe066', stroke: '#222' }); }
  }
  function drawGrill(c) {
    c.fillStyle = 'rgba(0,0,0,0.4)'; rr(c, GR.x + 4, GR.y + 8, GR.w, GR.h, 12); c.fill(); const g = c.createLinearGradient(0, GR.y, 0, GR.y + GR.h); g.addColorStop(0, '#3a3a48'); g.addColorStop(1, '#1d1d28'); c.fillStyle = g; rr(c, GR.x, GR.y, GR.w, GR.h, 12); c.fill(); c.strokeStyle = '#8a8aa0'; c.lineWidth = 3; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = 2; for (let i = 0; i < 14; i++) { c.beginPath(); c.moveTo(GR.x + 10 + i * 23, GR.y + 6); c.lineTo(GR.x + 10 + i * 23, GR.y + GR.h - 6); c.stroke(); }
    grill.forEach((s, i) => {
      const x = GR.x + 36 + i * 62, y = GR.y + 36; if (!s.meat) { c.strokeStyle = 'rgba(255,255,255,0.15)'; c.lineWidth = 2; c.setLineDash([4, 4]); c.beginPath(); c.arc(x, y, 22, 0, TAU); c.stroke(); c.setLineDash([]); PG.ui.text(c, 'ASDFG'[i], x, y, { size: 14, color: 'rgba(255,255,255,0.3)' }); return; }
      const g2 = BYID[s.meat], ct = g2.cook * (1 - 0.2 * G.up.speed), k = s.t / ct, burnt = s.t > ct + 4, ready = s.t >= ct && !burnt, warn = s.t > ct + 2.2 && !burnt;
      c.fillStyle = burnt ? '#1a1410' : PG.mix('#ff9aa2', g2.col, clamp(k, 0, 1)); c.strokeStyle = '#000'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 22, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.ellipse(x - 7, y - 8, 9, 5, -0.5, 0, TAU); c.fill(); PG.ui.text(c, g2.ab, x, y + 2, { size: 14, color: '#fff', stroke: '#000' });
      c.lineWidth = 5; c.strokeStyle = ready ? (warn ? (Math.sin(S.t * 18) > 0 ? '#ff4d6d' : '#ffd23f') : '#4ade80') : burnt ? '#444' : '#ffd23f'; c.beginPath(); c.arc(x, y, 28, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(k, 0, 1)); c.stroke();
      if (ready || (k > 0.2 && !burnt)) { c.fillStyle = 'rgba(255,255,255,0.35)'; for (let q = 0; q < 2; q++) { const ph = (S.t * 1.2 + q * 0.5 + i) % 1; c.globalAlpha = 1 - ph; c.beginPath(); c.arc(x + Math.sin(ph * 6 + i) * 6, y - 26 - ph * 28, 5 + ph * 5, 0, TAU); c.fill(); } c.globalAlpha = 1; }
      if (burnt) { c.fillStyle = 'rgba(40,40,40,0.6)'; for (let q = 0; q < 3; q++) { const ph = (S.t * 0.8 + q * 0.33) % 1; c.globalAlpha = 1 - ph; c.beginPath(); c.arc(x + Math.sin(ph * 5 + q) * 8, y - 26 - ph * 40, 7 + ph * 8, 0, TAU); c.fill(); } c.globalAlpha = 1; PG.ui.text(c, 'BURNT', x, y + 38, { size: 11, color: '#ff8a7a' }); }
    });
  }
  function drawScene(c) {
    c.fillStyle = '#2a1233'; c.fillRect(0, 0, W, H); drawStreet(c);
    if (S.mode === 'play' || S.mode === 'summary' || S.mode === 'shop' || S.mode === 'over') { for (const cu of cust.slice().reverse()) drawCust(c, cu); }
    else if (S.mode === 'title') { const k = (S.t * 0.3) % 1; drawCust(c, { type: TYPES[Math.floor(S.t / 3) % TYPES.length], x: 480, y: 292, sc: 0.9, state: 'happy', seed: 1, mood: 0, vip: false }); void k; }
    drawTruckFrame(c);
    if (S.mode === 'play' || S.mode === 'summary' || S.mode === 'shop' || S.mode === 'over') {
      for (const cu of cust) if (cu.state === 'wait') drawBubble(c, cu, cu === cust.find((q) => q.state === 'wait'));
      drawGrill(c); const p = input.pointer; for (const b of BINS) drawBin(c, b, PG.ui.hit(p.x, p.y, b));
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(520, 348, 130, 26, 0, 0, TAU); c.fill(); c.fillStyle = '#f4f0ff'; c.beginPath(); c.ellipse(520, 344, 118, 22, 0, 0, TAU); c.fill(); c.strokeStyle = '#a79bc7'; c.lineWidth = 3; c.stroke();
      drawTaco(c, 520, 346, plate.shell, plate.items, 0.78); if (!plate.shell) PG.ui.text(c, 'pick a shell', 520, 342, { size: 13, color: '#8a7fa8' });
      for (const k of ['serve', 'trash']) PG.ui.button(game, c, BTN[k]);
    }
    for (const q of parts) { const a = 1 - q.life / q.max; c.globalAlpha = Math.max(0, a); c.fillStyle = q.col; if (q.conf) c.fillRect(q.x, q.y, q.size, q.size * 0.6); else { c.beginPath(); c.arc(q.x, q.y, q.size * (0.4 + a * 0.6), 0, TAU); c.fill(); } } c.globalAlpha = 1;
    // vignette
    const v = c.createRadialGradient(W / 2, H / 2, 260, W / 2, H / 2, 620); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(20,5,30,0.45)'); c.fillStyle = v; c.fillRect(0, 0, W, H);
  }
  function heart(c, x, y, s, full) { c.save(); c.translate(x, y); c.scale(s, s); c.beginPath(); c.moveTo(0, 6); c.bezierCurveTo(-14, -4, -8, -14, 0, -6); c.bezierCurveTo(8, -14, 14, -4, 0, 6); c.fillStyle = full ? '#ff4d6d' : 'rgba(60,20,50,0.7)'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#2a0a1a'; c.stroke(); c.restore(); }
  function drawHUD(c) {
    S.btn = {}; PG.ui.panel(c, 8, 6, W - 16, 46, { color: 'rgba(30,10,45,0.9)', stroke: '#ff9f1c', lineWidth: 3 });
    PG.ui.text(c, '$' + G.money, 30, 30, { size: 28, align: 'left', color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, 'DAY ' + G.day, 190, 30, { size: 22, align: 'left', color: '#fff' });
    const k = clamp(D.left / dayLen(), 0, 1); c.fillStyle = 'rgba(255,255,255,0.15)'; rr(c, 290, 20, 280, 20, 10); c.fill(); c.fillStyle = k > 0.25 ? '#4ade80' : '#ff4d6d'; rr(c, 290, 20, Math.max(8, 280 * k), 20, 10); c.fill(); PG.ui.text(c, D.state === 'closing' ? 'CLOSED' : Math.ceil(D.left) + 's', 430, 30, { size: 14, color: '#fff', stroke: '#000' });
    PG.ui.text(c, 'RENT $' + rentOf(G.day), 600, 30, { size: 16, align: 'left', color: '#ffb4a2' });
    for (let i = 0; i < G.maxHearts; i++) heart(c, 800 + i * 34, 30, 1.2, i < G.hearts);
    if (G.combo >= 2) PG.ui.text(c, 'COMBO x' + G.combo, W - 100, 72, { size: 18, color: '#ff9f1c', stroke: '#3b2200' });
    if (msg.t > 0) PG.ui.text(c, msg.s, W / 2, 130, { size: 22, color: msg.c, stroke: '#1a0a24', alpha: Math.min(1, msg.t * 2) });
    for (const t of texts) PG.ui.text(c, t.str, t.x, t.y, { size: t.size, color: t.col, stroke: '#2a1233', alpha: Math.max(0, 1 - t.t), scale: 0.7 + Math.min(1, t.t * 6) * 0.3 });
    if (D.state === 'banner') { c.fillStyle = 'rgba(20,5,30,0.55)'; c.fillRect(0, 200, W, 110); PG.ui.text(c, 'DAY ' + G.day, W / 2, 242, { size: 52, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, 'Rent due tonight: $' + rentOf(G.day), W / 2, 288, { size: 18, color: '#ffb4a2' }); }
  }
  function panel(c, w, h, col) { c.fillStyle = 'rgba(15,4,25,0.78)'; c.fillRect(0, 0, W, H); PG.ui.panel(c, (W - w) / 2, (H - h) / 2, w, h, { color: 'rgba(36,14,54,0.98)', stroke: col, lineWidth: 4 }); }
  function drawSummary(c) {
    S.btn = {}; panel(c, 520, 380, S.paid ? '#ffd23f' : '#ff5d73'); const y0 = 80;
    PG.ui.text(c, 'DAY ' + G.day + ' DONE', W / 2, y0 + 36, { size: 40, color: '#ffe066', stroke: '#3b2200' });
    const rows = [['Tacos served', D.served], ['Earned today', '$' + D.earned], ['Tips', '$' + D.tips], ['Customers lost', D.lost], ['Rent', '-$' + S.rent]]; rows.forEach((r, i) => { PG.ui.text(c, r[0], W / 2 - 180, y0 + 100 + i * 34, { size: 20, align: 'left', color: '#d9c8ff' }); PG.ui.text(c, String(r[1]), W / 2 + 180, y0 + 100 + i * 34, { size: 22, align: 'right', color: i === 4 ? '#ffb4a2' : '#fff' }); });
    PG.ui.text(c, S.paid ? 'Cash: $' + G.money : 'NOT ENOUGH CASH FOR RENT!', W / 2, y0 + 290, { size: 30, color: S.paid ? '#9bf6a0' : '#ff8fa3', stroke: '#10331a' });
    if (S.heal) PG.ui.text(c, 'Perfect day! +1 heart', W / 2, y0 + 322, { size: 16, color: '#ff9fb2' });
    const b = { x: W / 2 - 110, y: y0 + 335, w: 220, h: 46, label: S.paid ? 'TO THE SHOP' : 'OH NO', color: '#2fbf71', size: 22 }; S.btn.go = b; PG.ui.button(game, c, b);
  }
  function drawShop(c) {
    S.btn = {}; panel(c, 880, 470, '#4cc9f0'); PG.ui.text(c, 'TRUCK UPGRADES', W / 2, 74, { size: 34, color: '#bff0ff', stroke: '#0d3b6b' }); PG.ui.text(c, 'Cash $' + G.money + '     Next rent $' + rentOf(G.day + 1), W / 2, 108, { size: 20, color: '#ffe066' });
    UPS.forEach((u, i) => { const col = i % 3, row = Math.floor(i / 3), x = 70 + col * 285, y = 135 + row * 140, lv = G.up[u.id], maxed = lv >= u.cost.length, cost = u.cost[lv]; c.fillStyle = 'rgba(255,255,255,0.07)'; rr(c, x, y, 270, 126, 14); c.fill(); c.strokeStyle = '#6a4fa3'; c.lineWidth = 2; c.stroke(); PG.ui.text(c, u.name, x + 14, y + 22, { size: 20, align: 'left', color: '#fff' }); PG.ui.text(c, u.desc, x + 14, y + 48, { size: 14, align: 'left', color: '#c9b8ee' }); for (let k = 0; k < u.cost.length; k++) { c.fillStyle = k < lv ? '#ffd23f' : 'rgba(255,255,255,0.2)'; c.beginPath(); c.arc(x + 22 + k * 22, y + 72, 7, 0, TAU); c.fill(); } const b = { x: x + 14, y: y + 84, w: 242, h: 34, label: maxed ? 'MAXED' : 'BUY  $' + cost, color: maxed ? '#667' : G.money >= cost ? '#2fbf71' : '#a23b52', size: 18 }; S.btn['u' + i] = maxed ? null : b; PG.ui.button(game, c, b); if (maxed) delete S.btn['u' + i]; });
    const b = { x: W / 2 - 130, y: 428, w: 260, h: 52, label: 'START DAY ' + (G.day + 1), color: '#ff9f1c', size: 26 }; S.btn.next = b; PG.ui.button(game, c, b);
  }
  function drawTitle(c) {
    S.btn = {}; c.fillStyle = 'rgba(20,5,30,0.3)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'TACO TRUCK', W / 2, 140, { size: 90, color: '#ffd23f', stroke: '#7a2e00', shadow: 'rgba(0,0,0,0.5)', rotate: -0.03 + Math.sin(S.t * 1.3) * 0.01 });
    PG.ui.text(c, 'TUESDAY', W / 2 + 60, 216, { size: 72, color: '#ff5d73', stroke: '#4a0a1a', shadow: 'rgba(0,0,0,0.5)', rotate: 0.03 + Math.sin(S.t * 1.1) * 0.01 });
    const b = { x: W / 2 - 150, y: 350, w: 300, h: 64, label: 'OPEN FOR BUSINESS', color: '#2fbf71', size: 26 }; S.btn.play = b; PG.ui.button(game, c, b);
    PG.ui.text(c, 'Grill. Build. Serve. Pay rent. Repeat.   BEST $' + S.hi.toLocaleString(), W / 2, 450, { size: 16, color: '#fff', stroke: '#2a1233' });
  }
  function drawOver(c) {
    S.btn = {}; const k = clamp(S.endT * 2, 0, 1); c.fillStyle = 'rgba(15,4,25,' + 0.8 * k + ')'; c.fillRect(0, 0, W, H);
    PG.ui.panel(c, W / 2 - 260, 50, 520, 420, { color: 'rgba(36,14,54,0.98)', stroke: '#ff5d73', lineWidth: 4 }); PG.ui.text(c, 'TRUCK CLOSED', W / 2, 104, { size: 46, color: '#ff8fa3', stroke: '#2a0a1a' });
    PG.ui.text(c, S.why || '', W / 2, 146, { size: 14, color: '#d9c8ff' }); PG.ui.text(c, '$' + G.earned.toLocaleString(), W / 2, 226, { size: 70, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, 'total earned' + (S.newHi ? '   NEW BEST!' : ''), W / 2, 272, { size: 16, color: '#d9c8ff' });
    PG.ui.text(c, '"' + rankOf(G.earned) + '"', W / 2, 322, { size: 32, color: '#9bf6a0', stroke: '#10331a' }); PG.ui.text(c, 'Survived ' + (G.day - (D && D.state !== 'done' ? 1 : 0)) + ' days   Tacos ' + G.served + '   Best combo ' + G.bestCombo, W / 2, 366, { size: 16, color: '#fff' });
    const b = { x: W / 2 - 120, y: 392, w: 240, h: 54, label: 'AGAIN!', color: '#2fbf71', size: 28 }; S.btn.again = b; PG.ui.button(game, c, b);
  }
  function drawUI(c) {
    if (S.mode === 'title') drawTitle(c); else if (S.mode === 'play' && D) drawHUD(c); else if (S.mode === 'summary') { drawHUD(c); drawSummary(c); } else if (S.mode === 'shop') drawShop(c); else if (S.mode === 'over') drawOver(c);
  }
  window.__tt = { S: S, G: G, D: () => D, cust: () => cust, setAuto: (v) => { S.auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
