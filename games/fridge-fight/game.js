/* FRIDGE FIGHT - PreGames
 * Slay-the-Spire-style deckbuilder. Sir Cheddar climbs the fridge: 12 stops (fights, elites, rests) -> Freezer Beast.
 * Mouse/touch: click a card, then click an enemy (or just click self/AoE cards). Keys: 1-9 play card, Left/Right target, E / Enter end turn.
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'fridge-fight', title: 'Fridge Fight', width: W, height: H, bg: '#1b2a3a' });
  const audio = game.audio, input = game.input, fx = game.fx;
  const GROUND = 318, PX = 165;
  const RANKS = [[0, 'Stale Crumb'], [400, 'Leftover Rookie'], [900, 'Snack Knight'], [1600, 'Cheddar Champion'], [2400, 'Fridge Conqueror'], [3200, 'Cheese Lord of the Shelf']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };

  /* ------------------------------------------------ cards */
  const CARDS = {
    slice:   { n: 'Cheese Slice', ty: 'A', c: 1, r: 0, d: 6, art: 'wedge', up: { d: 9 } },
    lid:     { n: 'Tupperware Lid', ty: 'S', c: 1, r: 0, b: 5, art: 'lid', up: { b: 8 } },
    charge:  { n: 'Cheddar Charge', ty: 'A', c: 2, r: 1, d: 14, art: 'wedge', up: { d: 20 } },
    rain:    { n: 'Parmesan Rain', ty: 'A', c: 1, r: 1, d: 5, all: 1, art: 'rain', up: { d: 8 } },
    stretch: { n: 'Mozzarella Stretch', ty: 'A', c: 1, r: 1, d: 5, vuln: 2, art: 'stretch', up: { d: 7, vuln: 3 } },
    breath:  { n: 'Blue Cheese Breath', ty: 'A', c: 1, r: 1, d: 3, weak: 2, art: 'cloud', up: { d: 5, weak: 3 } },
    gouda:   { n: 'Triple Gouda', ty: 'A', c: 1, r: 1, d: 3, h: 3, art: 'wedge', up: { d: 4 } },
    rind:    { n: 'Rind Slam', ty: 'A', c: 1, r: 1, sp: 'rind', art: 'lid', up: { c: 0 } },
    guillo:  { n: 'Gruyere Guillotine', ty: 'A', c: 3, r: 2, d: 30, art: 'blade', up: { d: 40 } },
    punch:   { n: 'Swiss Hole Punch', ty: 'A', c: 0, r: 1, d: 4, art: 'holes', up: { d: 7 } },
    foil:    { n: 'Foil Wrap', ty: 'S', c: 1, r: 1, b: 9, art: 'lid', up: { b: 12 } },
    freeze:  { n: 'Deep Freeze', ty: 'S', c: 2, r: 1, b: 17, art: 'flake', up: { b: 23 } },
    snack:   { n: 'Snack Break', ty: 'S', c: 0, r: 1, draw: 2, ex: 1, art: 'cards', up: { draw: 3 } },
    milk:    { n: 'Chug Milk', ty: 'S', c: 0, r: 2, en: 2, ex: 1, art: 'drop', up: { en: 3 } },
    nap:     { n: 'Midnight Snack', ty: 'S', c: 1, r: 1, heal: 5, draw: 1, ex: 1, art: 'heart', up: { heal: 8 } },
    cold:    { n: 'Cold Shoulder', ty: 'S', c: 1, r: 1, b: 6, weak: 1, wall: 1, art: 'flake', up: { b: 9, weak: 2 } },
    aged:    { n: 'Aged Cheddar', ty: 'P', c: 1, r: 2, str: 2, art: 'star', up: { str: 3 } },
    mold:    { n: 'Mold Armor', ty: 'P', c: 1, r: 1, pw: 'mold', v: 3, art: 'lid', up: { v: 5 } },
    spicy:   { n: 'Hot Sauce Rage', ty: 'A', c: 2, r: 2, d: 8, h: 2, str: 1, art: 'flame', up: { d: 11 } },
    fondue:  { n: 'Fondue Fury', ty: 'A', c: 0, r: 2, d: 9, ex: 1, art: 'flame', up: { d: 13 } },
  };
  const POOL = Object.keys(CARDS).filter((k) => CARDS[k].r > 0);
  const cd = (ci) => Object.assign({}, CARDS[ci.id], ci.u ? CARDS[ci.id].up : {});
  function descOf(c) {
    const p = [];
    if (c.sp === 'rind') p.push('Deal damage equal to your Block.');
    if (c.d) p.push('Deal ' + c.d + (c.h > 1 ? 'x' + c.h : '') + (c.all ? ' to ALL.' : '.'));
    if (c.b) p.push('Gain ' + c.b + ' Block.');
    if (c.vuln) p.push('Apply ' + c.vuln + ' Vulnerable.'); if (c.weak) p.push('Apply ' + c.weak + ' Weak' + (c.wall ? ' to ALL.' : '.'));
    if (c.str) p.push('Gain ' + c.str + ' Strength.'); if (c.draw) p.push('Draw ' + c.draw + '.'); if (c.en) p.push('Gain ' + c.en + ' Energy.'); if (c.heal) p.push('Heal ' + c.heal + '.');
    if (c.pw === 'mold') p.push('Gain ' + c.v + ' Block each turn.');
    if (c.ex) p.push('Exhaust.');
    return p.join(' ');
  }
  const ART_COL = { A: '#e5484d', S: '#3b82f6', P: '#a855f7' };

  /* ------------------------------------------------ enemies */
  const EN = {
    bread:   { n: 'Moldy Bread', hp: 26, pat: [{ d: 6 }, { d: 7 }, { blk: 7, d: 3 }], col: '#d9b979' },
    broccoli:{ n: 'Angry Broccoli', hp: 32, pat: [{ d: 5, vuln: 1 }, { d: 9 }, { d: 5, vuln: 1 }, { blk: 8 }], col: '#4e9f3d' },
    sausage: { n: 'Sneaky Sausage', hp: 24, pat: [{ blk: 8 }, { d: 7 }, { d: 4, h: 2 }], col: '#b5533c' },
    tomato:  { n: 'Rotten Tomato', hp: 22, pat: [{ weak: 1, d: 3 }, { d: 7 }, { d: 4, weak: 1 }], col: '#d62828' },
    pickle:  { n: 'Pickle Punk', hp: 12, pat: [{ d: 3 }, { d: 3, h: 2 }, { d: 5 }], col: '#7a9a2e' },
    sushi:   { n: 'Old Sushi', hp: 52, elite: 1, pat: [{ d: 3, h: 3 }, { blk: 10, heal: 6 }, { d: 12 }, { d: 5, h: 3 }], col: '#f2e9d8' },
    meatloaf:{ n: 'Meatloaf Mob', hp: 66, elite: 1, pat: [{ blk: 12 }, { d: 14 }, { str: 2, d: 6 }, { d: 18 }], col: '#8a4b34' },
    beast:   { n: 'THE FREEZER BEAST', hp: 135, boss: 1, pat: [{ d: 10, weak: 1 }, { blk: 15, str: 2 }, { d: 7, h: 3 }, { d: 22, vuln: 2 }], col: '#8ecae6' },
  };
  const NODES = [['f', ['bread']], ['f', ['broccoli']], ['f', ['pickle', 'pickle']], ['r'], ['f', ['sausage', 'tomato']], ['e', ['sushi']], ['r'], ['f', ['broccoli', 'bread']], ['f', ['tomato', 'pickle', 'pickle']], ['e', ['meatloaf']], ['r'], ['b', ['beast']]];
  const RELICS = [
    { id: 'toothpick', n: 'Lucky Toothpick', d: 'Start each fight with +1 Strength.' },
    { id: 'icepack', n: 'Ice Pack', d: 'Start each fight with 8 Block.' },
    { id: 'napkin', n: 'Extra Napkin', d: 'Draw 1 extra card each turn.' },
    { id: 'bacon', n: 'Bacon Bits', d: '+14 Max HP now.' },
    { id: 'spork', n: 'Golden Spork', d: 'Your first attack each turn deals +4.' },
    { id: 'ketchup', n: 'Ketchup Packet', d: 'Heal 6 HP after every fight.' },
  ];
  const SONG = (function () {
    const ch = [[45, 48, 52], [41, 45, 48], [43, 47, 50], [45, 48, 52]];
    const bass = [], arp = [], lead = [], r = PG.seeded(12), sc = [69, 72, 74, 76, 79];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 4 === 0 ? c[0] - 12 : 0); arp.push(i % 2 ? c[(i >> 1) % 3] + 12 : 0); lead.push(i % 8 === 0 || (i % 4 === 2 && r() < 0.5) ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 100, bass: bass, arp: arp, lead: lead, leadType: 'triangle', drums: 'k...s...k.k.s..h' };
  })();
  const SONG_BOSS = (function () {
    const ch = [[40, 43, 47], [38, 41, 45], [36, 40, 43], [43, 47, 50]];
    const bass = [], arp = [], lead = [], r = PG.seeded(4), sc = [64, 67, 71, 72, 76];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 2 === 0 ? c[0] - 12 : 0); arp.push(c[i % 3] + 12); lead.push(i % 4 === 0 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 136, bass: bass, arp: arp, lead: lead, leadType: 'sawtooth', drums: 'k.hhs.hhk.hhskhh' };
  })();

  /* ------------------------------------------------ state */
  const S = { mode: 'title', t: 0, hp: 70, max: 70, deck: [], relics: [], node: 0, score: 0, hi: PG.save.get('ff-hi', 0), btn: {}, over: false, win: false, newHi: false, endT: 0, fights: 0, cardsPlayed: 0, rest: null, rew: null, overlay: null, msg: '', msgT: 0, turns: 0 };
  let C = null, Q = [], texts = [], parts = [], auto = /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : '');
  let botT = 0;

  function after(d, fn) { Q.push({ d: d, fn: fn }); }
  function ptext(x, y, str, color, size) { texts.push({ x: x, y: y, str: str, color: color || '#fff', size: size || 26, t: 0, max: 1.1 }); }
  function puff(x, y, o) { const n = o.count || 8, cols = Array.isArray(o.color) ? o.color : [o.color || '#fff']; for (let i = 0; i < n; i++) { const a = rand(0, TAU), sp = rand((o.speed || 150) * 0.3, o.speed || 150); if (parts.length > 400) parts.shift(); parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, max: rand(0.4, 0.9), s: o.size || 3, c: pick(cols), g: 300 }); } }
  const hasR = (id) => S.relics.indexOf(id) >= 0;
  const mkCard = (id) => ({ id: id, u: false });

  /* ------------------------------------------------ run flow */
  function newRun() {
    S.hp = S.max = 80; S.relics = []; S.node = 0; S.score = 0; S.fights = 0; S.cardsPlayed = 0; S.turns = 0; S.over = false; S.win = false; S.newHi = false;
    S.deck = []; for (let i = 0; i < 5; i++) S.deck.push(mkCard('slice')); for (let i = 0; i < 4; i++) S.deck.push(mkCard('lid')); S.deck.push(mkCard('stretch'));
    audio.unlock(); audio.music.start(SONG); game.report('start'); S.mode = 'map'; Q = [];
  }
  function enterNode() {
    const nd = NODES[S.node];
    if (nd[0] === 'r') { S.mode = 'rest'; S.overlay = null; return; }
    startCombat(nd[1], nd[0]);
  }
  function startCombat(ids, kind) {
    const enemies = ids.map((id, i) => { const d = EN[id], hp = Math.round(d.hp * rand(0.93, 1.08)); return { id: id, d: d, hp: hp, max: hp, block: 0, str: 0, weak: 0, vuln: 0, i: 0, intent: null, x: 0, lunge: 0, flash: 0, dead: false, dying: 0, bob: rand(0, 6), shownHp: hp }; });
    const xs = enemies.length === 1 ? [700] : enemies.length === 2 ? [620, 790] : [560, 700, 840];
    enemies.forEach((e, i) => { e.x = xs[i]; e.intent = e.d.pat[0]; });
    C = { enemies: enemies, hand: [], draw: [], disc: [], exh: [], energy: 3, turn: 0, phase: 'player', sel: -1, target: 0, kind: kind, block: 0, str: 0, weak: 0, vuln: 0, powers: {}, first: true, plunge: 0, flash: 0, lunge: 0, shownHp: S.hp, hit: 0 };
    C.draw = shuffle(S.deck.map((c) => ({ id: c.id, u: c.u })));
    if (hasR('icepack')) C.block = 8; if (hasR('toothpick')) C.str = 1;
    S.mode = 'combat'; Q = []; texts = [];
    audio.music.start(kind === 'b' ? SONG_BOSS : SONG);
    after(0.5, startTurn);
  }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function drawCards(n) {
    for (let i = 0; i < n; i++) {
      if (!C.draw.length) { if (!C.disc.length) break; C.draw = shuffle(C.disc); C.disc = []; audio.sfx('whoosh', 1.2); }
      const c = C.draw.pop(); c.age = 0; C.hand.push(c);
    }
  }
  function startTurn() {
    C.phase = 'player'; C.turn++; S.turns++; C.energy = 3; C.block = 0; C.firstAtk = true; C.sel = -1;
    if (C.powers.mold) C.block += C.powers.mold;
    drawCards(5 + (hasR('napkin') ? 1 : 0)); audio.sfx('tick', 1.3);
    C.target = firstAlive();
  }
  const alive = () => C.enemies.filter((e) => !e.dead);
  function firstAlive() { const i = C.enemies.findIndex((e) => !e.dead); return i < 0 ? 0 : i; }
  const needsTarget = (c) => c.d && !c.all && c.sp !== 'x' || c.vuln || (c.weak && !c.wall);

  /* damage math */
  function calcAtk(base, str, weak, vulnTarget) { let d = base + str; if (weak > 0) d = Math.floor(d * 0.75); if (vulnTarget > 0) d = Math.floor(d * 1.5); return Math.max(0, d); }
  function hitEnemy(e, dmg) {
    if (e.dead) return;
    let d = dmg; if (e.block > 0) { const a = Math.min(e.block, d); e.block -= a; d -= a; if (a > 0) ptext(e.x - 20, GROUND - 110, '-' + a, '#9bd1ff', 18); }
    e.flash = 1; e.shake = 1;
    if (d > 0) { e.hp = Math.max(0, e.hp - d); ptext(e.x + rand(-16, 16), GROUND - 120, String(d), '#fff', 28 + Math.min(14, d * 0.4)); audio.sfx('hit', 0.9 + Math.random() * 0.3); fx.shake(Math.min(10, 2 + d * 0.3)); puff(e.x, GROUND - 60, { count: 8, color: [e.d.col, '#fff', '#ffe066'], speed: 220 }); game.hitstop && game.hitstop(0.04); }
    else audio.sfx('thud', 1.3);
    if (e.hp <= 0) { e.dead = true; e.dying = 1; puff(e.x, GROUND - 50, { count: 24, color: [e.d.col, '#fff'], speed: 300, size: 4 }); audio.sfx('explode', 1.2); }
  }
  function hurtPlayer(dmg) {
    let d = dmg; if (C.block > 0) { const a = Math.min(C.block, d); C.block -= a; d -= a; if (a > 0) { ptext(PX + 30, GROUND - 110, '-' + a, '#9bd1ff', 18); audio.sfx('thud', 1.4); } }
    C.flash = 1;
    if (d > 0) { S.hp = Math.max(0, S.hp - d); ptext(PX + rand(-10, 20), GROUND - 120, '-' + d, '#ff6b6b', 30); audio.sfx('hurt', 1); fx.shake(8); fx.flash('#ff2b2b', 0.18); C.hit = 1; puff(PX, GROUND - 60, { count: 10, color: ['#ffd23f', '#fff', '#e5484d'], speed: 220 }); }
  }
  function checkEnd() {
    if (S.hp <= 0 && C.phase !== 'dead') { C.phase = 'dead'; Q = []; after(0.9, () => endRun(false)); return true; }
    if (!alive().length && C.phase !== 'won') { C.phase = 'won'; Q = []; after(0.9, winCombat); return true; }
    return false;
  }

  /* playing cards */
  function canPlay(i) { const c = cd(C.hand[i]); return C.phase === 'player' && !Q.length && c.c <= C.energy; }
  function playCard(i, tIdx) {
    const inst = C.hand[i], c = cd(inst); if (!canPlay(i)) { audio.sfx('blep', 0.6); return; }
    let tg = C.enemies[tIdx]; if (!tg || tg.dead) tg = C.enemies[firstAlive()];
    C.energy -= c.c; C.hand.splice(i, 1); C.sel = -1; S.cardsPlayed++;
    audio.sfx(c.ty === 'A' ? 'shoot' : c.ty === 'S' ? 'pop' : 'powerup', 1 + Math.random() * 0.2);
    C.plunge = 1; C.lunge = c.ty === 'A' ? 1 : 0;
    const targets = c.all ? alive() : [tg];
    if (c.d || c.sp === 'rind') {
      const hits = c.h || 1;
      for (let h = 0; h < hits; h++) after(h === 0 ? 0.18 : 0.12, () => {
        for (const e of targets) {
          if (e.dead) continue;
          let base = c.sp === 'rind' ? C.block : c.d; if (C.firstAtk && hasR('spork')) base += 4;
          hitEnemy(e, calcAtk(base, C.str, C.weak, e.vuln));
        }
        C.firstAtk = false; checkEnd();
      });
    }
    if (c.vuln) after(0.1, () => { if (!tg.dead) { tg.vuln += c.vuln; ptext(tg.x, GROUND - 150, 'VULNERABLE', '#ffb3c1', 16); } });
    if (c.weak) after(0.1, () => { (c.wall ? alive() : [tg]).forEach((e) => { if (!e.dead) { e.weak += c.weak; ptext(e.x, GROUND - 150, 'WEAK', '#b8c0ff', 16); } }); });
    if (c.b) { C.block += c.b; ptext(PX + 20, GROUND - 100, '+' + c.b + ' Block', '#9bd1ff', 20); puff(PX, GROUND - 60, { count: 6, color: ['#9bd1ff', '#fff'], speed: 120 }); }
    if (c.str) { C.str += c.str; ptext(PX + 20, GROUND - 130, '+' + c.str + ' STR', '#ffd23f', 20); }
    if (c.en) { C.energy += c.en; ptext(PX + 20, GROUND - 130, '+' + c.en + ' Energy', '#ffe066', 20); }
    if (c.heal) { S.hp = Math.min(S.max, S.hp + c.heal); ptext(PX, GROUND - 130, '+' + c.heal + ' HP', '#7bffb0', 22); }
    if (c.draw) drawCards(c.draw);
    if (c.pw === 'mold') { C.powers.mold = (C.powers.mold || 0) + c.v; C.block += c.v; }
    if (c.ty === 'P') { /* vanishes */ } else if (c.ex) C.exh.push(inst); else C.disc.push(inst);
  }
  function endTurn() {
    if (C.phase !== 'player' || Q.length) return;
    C.phase = 'enemy'; C.sel = -1; audio.sfx('click', 0.8);
    C.disc = C.disc.concat(C.hand); C.hand = [];
    if (C.weak > 0) C.weak--; if (C.vuln > 0) C.vuln--;
    for (const e of C.enemies) {
      if (e.dead) continue;
      after(0.25, () => {
        if (e.dead || S.hp <= 0) return;
        e.block = 0; const it = e.intent;
        if (it.blk) { e.block += it.blk; ptext(e.x, GROUND - 130, '+' + it.blk + ' Block', '#9bd1ff', 18); audio.sfx('pop', 0.8); }
        if (it.str) { e.str += it.str; ptext(e.x, GROUND - 150, 'ENRAGED +' + it.str, '#ffd23f', 18); audio.sfx('powerup', 0.7); }
        if (it.heal) { e.hp = Math.min(e.max, e.hp + it.heal); ptext(e.x, GROUND - 130, '+' + it.heal, '#7bffb0', 22); }
        if (it.weak) { C.weak += it.weak; ptext(PX, GROUND - 150, 'WEAK', '#b8c0ff', 16); }
        if (it.vuln) { C.vuln += it.vuln; ptext(PX, GROUND - 150, 'VULNERABLE', '#ffb3c1', 16); }
        if (it.d) {
          const hits = it.h || 1;
          for (let h = 0; h < hits; h++) after(0.05 + h * 0.22, () => { if (S.hp <= 0) return; e.lunge = 1; hurtPlayer(calcAtk(it.d, e.str, e.weak, C.vuln)); checkEnd(); });
        }
        if (e.weak > 0) e.weak--; if (e.vuln > 0) e.vuln--;
        e.i++; e.intent = e.d.pat[e.i % e.d.pat.length];
        if (e.d.boss && e.hp < e.max * 0.5 && !e.rage) { e.rage = 1; e.str += 2; ptext(e.x, GROUND - 170, 'ENRAGED!', '#ff6b6b', 24); fx.flash('#8ecae6', 0.3); }
      });
      after(0.15, () => { });
    }
    after(0.35, () => { if (C.phase === 'enemy') { startTurn(); } });
  }
  function winCombat() {
    S.fights++; const kind = C.kind; S.score += kind === 'b' ? 1000 : kind === 'e' ? 300 : 150;
    audio.sfx('win'); S.hp = Math.min(S.max, S.hp + 7 + (hasR('ketchup') ? 6 : 0));
    if (kind === 'b') { endRun(true); return; }
    makeReward(kind);
  }
  function makeReward(kind) {
    const cards = []; let guard = 0;
    while (cards.length < 3 && guard++ < 50) { const rare = Math.random() < (kind === 'e' ? 0.5 : 0.25); const opts = POOL.filter((k) => (rare ? CARDS[k].r === 2 : CARDS[k].r === 1) && cards.indexOf(k) < 0); if (opts.length) cards.push(pick(opts)); }
    let relics = null;
    if (kind === 'e') { const have = S.relics, opts = RELICS.filter((r) => have.indexOf(r.id) < 0); shuffle(opts); relics = opts.slice(0, 3); }
    S.rew = { cards: cards, relics: relics, step: relics ? 'relic' : 'card', btns: [] }; S.mode = 'reward';
  }
  function endRun(win) {
    S.win = win; S.over = true; S.mode = 'over'; S.endT = 0; audio.music.stop(); audio.sfx(win ? 'win' : 'lose');
    if (win) S.score += S.hp * 10 + 500;
    S.newHi = S.score > S.hi; if (S.newHi) { S.hi = S.score; PG.save.set('ff-hi', S.hi); }
    game.report('gameover', { score: S.score, best: S.hi, win: win });
  }
  function advance() { S.node++; S.mode = 'map'; }

  /* ------------------------------------------------ bot */
  function botPlay() {
    if (C.phase !== 'player' || Q.length) return;
    botT = 0;
    const inc = C.enemies.reduce((a, e) => a + (e.dead ? 0 : (e.intent.d || 0) * (e.intent.h || 1) + (e.intent.d ? e.str * (e.intent.h || 1) : 0)), 0);
    let best = -1, bs = -1e9;
    C.hand.forEach((inst, i) => {
      const c = cd(inst); if (c.c > C.energy) return; let s = 0;
      if (c.ty === 'P') s = 90 - c.c; else if (c.draw || c.en) s = 80;
      else if (c.b) { const need = inc - C.block; s = need > 0 ? 70 + Math.min(c.b, need) - c.c * 3 : 5; }
      else if (c.d || c.sp) { const dm = (c.sp ? C.block : c.d) * (c.h || 1) * (c.all ? alive().length : 1); s = 40 + dm / Math.max(0.5, c.c) + (c.vuln ? 8 : 0); if (inc - C.block > C.energy * 4 && S.hp < 35) s -= 20; }
      else if (c.heal) s = S.hp < S.max * 0.7 ? 60 : 3; else s = 10;
      if (s > bs) { bs = s; best = i; }
    });
    if (best < 0 || bs < 4) { endTurn(); return; }
    const c = cd(C.hand[best]); let t = 0, lo = 1e9;
    C.enemies.forEach((e, i) => { if (!e.dead && e.hp / (e.vuln ? 1.5 : 1) < lo) { lo = e.hp; t = i; } });
    playCard(best, t);
  }
  function botMenu() {
    if (S.mode === 'map') { enterNode(); }
    else if (S.mode === 'reward') {
      const R = S.rew;
      if (R.step === 'relic') { const r = R.relics[0]; takeRelic(r); }
      else { const rk = ['aged', 'charge', 'rain', 'spicy', 'mold', 'freeze', 'guillo', 'foil', 'stretch', 'cold', 'gouda', 'fondue', 'rind', 'breath', 'snack', 'milk', 'nap', 'punch']; const k = R.cards.slice().sort((a, b) => rk.indexOf(a) - rk.indexOf(b))[0]; if (S.deck.length < 17 && rk.indexOf(k) < 12) S.deck.push(mkCard(k)); advance(); }
    } else if (S.mode === 'rest') {
      if (S.hp < S.max * 0.65) { S.hp = Math.min(S.max, S.hp + Math.round(S.max * 0.35)); advance(); }
      else { const c = pick(S.deck.filter((x) => !x.u)); if (c) c.u = true; advance(); }
    } else if (S.mode === 'over') { if (S.endT > 0.8) newRun(); }
  }
  function takeRelic(r) {
    S.relics.push(r.id); if (r.id === 'bacon') { S.max += 14; S.hp += 14; }
    audio.sfx('powerup'); S.rew.step = 'card'; S.rew.relics = null;
  }

  /* ------------------------------------------------ update */
  const handLayout = (n, i, hover) => { const sp = Math.min(112, 520 / Math.max(1, n)), x = W / 2 + (i - (n - 1) / 2) * sp, a = (i - (n - 1) / 2) * 0.045; return { x: x, y: H - 78 + Math.abs(i - (n - 1) / 2) * 3.5 - (hover ? 70 : 0), a: hover ? 0 : a }; };
  function handIndexAt(px, py) { if (!C) return -1; const n = C.hand.length; let hit = -1; for (let i = 0; i < n; i++) { const hov = C.sel === i || C.hover === i; const L = handLayout(n, i, hov); if (px > L.x - 54 && px < L.x + 54 && py > L.y - 78 && py < L.y + 78) hit = i; } return hit; }
  function enemyAt(px, py) { for (let i = 0; i < C.enemies.length; i++) { const e = C.enemies[i]; if (!e.dead && Math.abs(px - e.x) < 62 && py > GROUND - 160 && py < GROUND + 25) return i; } return -1; }

  function updateCombat(dt) {
    const p = input.pointer;
    for (const e of C.enemies) { e.flash = Math.max(0, e.flash - dt * 5); e.shake = Math.max(0, (e.shake || 0) - dt * 5); e.lunge = Math.max(0, e.lunge - dt * 4); e.dying = e.dead ? Math.max(0, e.dying - dt * 2) : 1; e.shownHp += (e.hp - e.shownHp) * Math.min(1, dt * 8); }
    C.flash = Math.max(0, C.flash - dt * 4); C.lunge = Math.max(0, C.lunge - dt * 4); C.plunge = Math.max(0, C.plunge - dt * 4); C.hit = Math.max(0, C.hit - dt * 3); C.shownHp += (S.hp - C.shownHp) * Math.min(1, dt * 8);
    C.hand.forEach((c) => { c.age = (c.age || 0) + dt; });
    if (Q.length) { Q[0].d -= dt; if (Q[0].d <= 0) { const a = Q.shift(); a.fn(); } return; }
    if (C.phase !== 'player') return;
    if (auto) { botT += dt; if (botT > 0.45) botPlay(); return; }
    C.hover = handIndexAt(p.x, p.y);
    const clicked = p.pressed;
    if (input.pressed('ArrowLeft') || input.pressed('ArrowRight')) { const d = input.pressed('ArrowRight') ? 1 : -1, n = C.enemies.length; let t = C.target; for (let k = 0; k < n; k++) { t = (t + d + n) % n; if (!C.enemies[t].dead) break; } C.target = t; }
    for (let k = 1; k <= 9; k++) if (input.pressed('Digit' + k) && k <= C.hand.length) { const c = cd(C.hand[k - 1]); if (c.c <= C.energy) playCard(k - 1, C.target); else audio.sfx('blep', 0.6); return; }
    if (input.pressed('KeyE') || input.pressed('Enter')) { endTurn(); return; }
    if (clicked) {
      if (S.btn.end && PG.ui.hit(p.x, p.y, S.btn.end)) { endTurn(); return; }
      if (S.btn.deck && PG.ui.hit(p.x, p.y, S.btn.deck)) { openDeck(null); return; }
      const hi = handIndexAt(p.x, p.y);
      if (hi >= 0) {
        const c = cd(C.hand[hi]);
        if (c.c > C.energy) { audio.sfx('blep', 0.6); return; }
        if (C.sel === hi) { C.sel = -1; return; }
        const nt = needsTarget(c);
        if (!nt || alive().length === 1) { playCard(hi, firstAlive()); return; }
        C.sel = hi; audio.sfx('click', 1.2); return;
      }
      if (C.sel >= 0) { const ei = enemyAt(p.x, p.y); if (ei >= 0) { playCard(C.sel, ei); return; } if (p.y < H - 160) C.sel = -1; }
    }
    if (C.sel >= 0) { const ei = enemyAt(p.x, p.y); if (ei >= 0) C.target = ei; }
  }

  function openDeck(pickFn) { S.overlay = { page: 0, pick: pickFn, prev: S.mode, btns: [] }; }
  const scene = {
    enter() { S.mode = 'title'; },
    update(dt) {
      S.t += dt; for (const t of texts) { t.t += dt; t.y -= 38 * dt; } texts = texts.filter((t) => t.t < t.max);
      for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.97; p.vy += p.g * dt; } parts = parts.filter((p) => p.t < p.max);
      if (S.msgT > 0) S.msgT -= dt;
      const ptr = input.pointer;
      if (S.overlay) {
        const o = S.overlay; if (input.pressed('Escape') && !o.pick) { S.overlay = null; return; }
        if (ptr.pressed) {
          if (o.btns) for (const b of o.btns) if (PG.ui.hit(ptr.x, ptr.y, b)) { if (b.act === 'close') { S.overlay = null; return; } if (b.act === 'prev') o.page = Math.max(0, o.page - 1); if (b.act === 'next') o.page++; if (b.act === 'card') { const f = o.pick; if (f) { f(b.card); S.overlay = null; } } return; }
        }
        return;
      }
      if (S.mode === 'title') { if (input.confirm() || (S.btn.start && PG.ui.clicked(game, S.btn.start))) newRun(); }
      else if (S.mode === 'map') { if (auto) { botT += dt; if (botT > 0.4) { botT = 0; botMenu(); } } else if (input.confirm() || (S.btn.go && PG.ui.clicked(game, S.btn.go))) enterNode(); if (S.btn.deck && PG.ui.clicked(game, S.btn.deck)) openDeck(null); }
      else if (S.mode === 'combat') updateCombat(dt);
      else if (S.mode === 'reward') {
        if (auto) { botT += dt; if (botT > 0.4) { botT = 0; botMenu(); } return; }
        const R = S.rew;
        if (ptr.pressed) for (const b of R.btns) if (PG.ui.hit(ptr.x, ptr.y, b)) {
          if (b.k === 'relic') takeRelic(b.r); else if (b.k === 'card') { S.deck.push(mkCard(b.id)); audio.sfx('coin'); advance(); } else if (b.k === 'skip') advance();
          return;
        }
      } else if (S.mode === 'rest') {
        if (auto) { botT += dt; if (botT > 0.4) { botT = 0; botMenu(); } return; }
        if (S.btn.nap && PG.ui.clicked(game, S.btn.nap)) { const h = Math.round(S.max * 0.35); S.hp = Math.min(S.max, S.hp + h); audio.sfx('powerup'); advance(); }
        else if (S.btn.smith && PG.ui.clicked(game, S.btn.smith)) { const opts = S.deck.filter((c) => !c.u); if (opts.length) openDeck((card) => { card.u = true; audio.sfx('powerup'); advance(); }); }
      } else if (S.mode === 'over') { S.endT += dt; if (auto) botMenu(); else if (S.endT > 0.8 && (input.confirm() || (S.btn.again && PG.ui.clicked(game, S.btn.again)))) newRun(); }
    },
    draw: drawWorld, drawUI: drawUI,
  };

  /* ------------------------------------------------ drawing */
  function drawBG(c) {
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#cfe9f5'); g.addColorStop(1, '#8fb6c9'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    // fridge interior shelves
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(0, 0, W, 6);
    for (let k = 0; k < 3; k++) { c.fillStyle = 'rgba(255,255,255,0.28)'; c.fillRect(0, 90 + k * 0, 0, 0); }
    c.fillStyle = '#e8f6fb'; c.fillRect(0, GROUND + 22, W, H - GROUND - 22);
    c.fillStyle = '#b9d8e6'; c.fillRect(0, GROUND + 22, W, 6); c.fillStyle = '#a8cbdb'; for (let x = 0; x < W; x += 60) c.fillRect(x, GROUND + 28, 2, H);
        // light glow
    const r = c.createRadialGradient(W / 2, 0, 40, W / 2, 0, 520); r.addColorStop(0, 'rgba(255,255,255,0.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, W, H);
    // background jars
    for (let k = 0; k < 7; k++) { const x = 40 + k * 140 + (k % 2) * 20, h = 60 + (k * 37) % 40; c.fillStyle = 'rgba(80,120,150,0.22)'; PG.ui.roundRect(c, x, GROUND - 20 - h, 46, h, 8); c.fill(); c.fillStyle = 'rgba(80,120,150,0.3)'; c.fillRect(x + 4, GROUND - 24 - h, 38, 8); }
  }
  function drawKnight(c, x, y, o) {
    o = o || {}; const bob = Math.sin(S.t * 3) * 2, lunge = o.lunge || 0;
    c.save(); c.translate(x + lunge * 60, y + bob);
    if (o.flash) c.globalAlpha = 0.6 + Math.sin(S.t * 60) * 0.4;
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(0, 4 - bob, 40, 8, 0, 0, TAU); c.fill();
    // cheese wedge body
    c.fillStyle = '#ffcf40'; c.beginPath(); c.moveTo(-40, 0); c.lineTo(40, 0); c.lineTo(34, -78); c.quadraticCurveTo(0, -100, -34, -78); c.closePath(); c.fill();
    c.fillStyle = '#ffdf6e'; c.beginPath(); c.moveTo(-34, -78); c.quadraticCurveTo(0, -100, 34, -78); c.lineTo(28, -70); c.quadraticCurveTo(0, -88, -28, -70); c.fill();
    c.fillStyle = '#e0a420'; [[-20, -30, 7], [18, -22, 5], [8, -52, 6], [-26, -58, 4], [26, -50, 4]].forEach((q) => { c.beginPath(); c.arc(q[0], q[1], q[2], 0, TAU); c.fill(); });
    // helmet
    c.fillStyle = '#aab4c2'; c.beginPath(); c.moveTo(-30, -66); c.quadraticCurveTo(0, -112, 30, -66); c.lineTo(30, -62); c.lineTo(-30, -62); c.fill(); c.fillStyle = '#e63946'; c.fillRect(-3, -108, 6, 14); c.beginPath(); c.arc(0, -108, 6, 0, TAU); c.fill();
    // face
    c.fillStyle = '#fff'; c.beginPath(); c.arc(-12, -50, 7, 0, TAU); c.arc(12, -50, 7, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(-10, -49, 3, 0, TAU); c.arc(14, -49, 3, 0, TAU); c.fill();
    c.strokeStyle = '#6b4a00'; c.lineWidth = 3; c.beginPath(); c.arc(0, -38, 8, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); c.beginPath(); c.moveTo(-20, -60); c.lineTo(-6, -56); c.moveTo(20, -60); c.lineTo(6, -56); c.stroke();
    // sword + shield
    c.save(); c.translate(42, -34); c.rotate(-0.5 - lunge * 0.9); c.fillStyle = '#dfe6ee'; c.fillRect(-3, -50, 6, 50); c.fillStyle = '#a0522d'; c.fillRect(-10, 0, 20, 5); c.fillRect(-3, 5, 6, 12); c.restore();
    c.fillStyle = '#3b82f6'; c.beginPath(); c.moveTo(-58, -50); c.lineTo(-34, -50); c.lineTo(-34, -22); c.quadraticCurveTo(-46, -8, -58, -22); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
    c.restore();
  }
  function drawEnemy(c, e) {
    const id = e.id, bob = Math.sin(S.t * 2.4 + e.bob) * 3, x = e.x + (e.shake ? Math.sin(S.t * 80) * 6 * e.shake : 0) - e.lunge * 70, y = GROUND + bob * 0.3;
    c.save(); c.translate(x, y);
    if (e.dead) { c.globalAlpha = e.dying; c.scale(1 + (1 - e.dying) * 0.3, e.dying); }
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(0, 4, 44, 8, 0, 0, TAU); c.fill();
    const flashOn = e.flash > 0.5;
    const eyes = (ex, ey, sp, ang) => { c.fillStyle = '#fff'; c.beginPath(); c.arc(ex - sp, ey, 7, 0, TAU); c.arc(ex + sp, ey, 7, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(ex - sp - 2, ey + 1, 3, 0, TAU); c.arc(ex + sp - 2, ey + 1, 3, 0, TAU); c.fill(); c.strokeStyle = '#111'; c.lineWidth = 3; c.beginPath(); c.moveTo(ex - sp - 9, ey - 10 - ang); c.lineTo(ex - sp + 6, ey - 5 + ang); c.moveTo(ex + sp + 9, ey - 10 - ang); c.lineTo(ex + sp - 6, ey - 5 + ang); c.stroke(); };
    const fillC = (col) => { c.fillStyle = flashOn ? '#fff' : col; };
    if (id === 'bread') { fillC('#e6c384'); PG.ui.roundRect(c, -34, -88, 68, 88, 22); c.fill(); fillC('#d6a85a'); PG.ui.roundRect(c, -34, -94, 68, 22, 14); c.fill(); c.fillStyle = flashOn ? '#fff' : '#6b8f3a'; [[-14, -40, 9], [16, -62, 7], [10, -22, 6], [-20, -70, 5]].forEach((q) => { c.beginPath(); c.arc(q[0], q[1], q[2], 0, TAU); c.fill(); }); eyes(0, -52, 12, 3); c.fillStyle = '#4a2f10'; c.fillRect(-10, -30, 20, 5); }
    else if (id === 'broccoli') { fillC('#8bc34a'); PG.ui.roundRect(c, -12, -50, 24, 52, 8); c.fill(); fillC('#3f8f2f'); [[-24, -74, 22], [0, -92, 26], [24, -74, 22], [0, -66, 22]].forEach((q) => { c.beginPath(); c.arc(q[0], q[1], q[2], 0, TAU); c.fill(); }); eyes(0, -56, 9, 4); c.fillStyle = '#222'; c.beginPath(); c.arc(0, -36, 6, 0, Math.PI); c.fill(); }
    else if (id === 'sausage') { fillC('#c0603f'); PG.ui.roundRect(c, -48, -52, 96, 50, 24); c.fill(); c.fillStyle = flashOn ? '#fff' : 'rgba(255,255,255,0.25)'; c.fillRect(-36, -46, 72, 8); eyes(8, -32, 10, 4); c.fillStyle = '#222'; c.fillRect(-30, -42, 30, 6); c.fillStyle = '#ffd23f'; c.fillRect(-40, -58, 8, 10); }
    else if (id === 'tomato') { fillC('#e63946'); c.beginPath(); c.arc(0, -42, 38, 0, TAU); c.fill(); fillC('#2f8f3a'); for (let k = 0; k < 5; k++) { c.beginPath(); c.ellipse(Math.cos(k * 1.26) * 9, -80 + Math.sin(k * 1.26) * 5, 12, 5, k * 1.26, 0, TAU); c.fill(); } c.fillStyle = flashOn ? '#fff' : 'rgba(255,255,255,0.3)'; c.beginPath(); c.ellipse(-16, -56, 8, 5, -0.6, 0, TAU); c.fill(); eyes(0, -44, 11, 5); c.fillStyle = '#6b0d14'; c.beginPath(); c.arc(0, -22, 9, Math.PI, TAU); c.fill(); c.fillStyle = '#7a1018'; for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(-24 + k * 24, 0 + 4, 4, 0, TAU); c.fill(); } }
    else if (id === 'pickle') { fillC('#6f9b25'); PG.ui.roundRect(c, -20, -70, 40, 72, 20); c.fill(); c.fillStyle = flashOn ? '#fff' : '#557a1a'; for (let k = 0; k < 6; k++) c.fillRect(-12 + (k % 3) * 11, -58 + Math.floor(k / 3) * 22 + (k % 2) * 6, 4, 4); eyes(0, -48, 7, 4); c.fillStyle = '#222'; c.fillRect(-8, -30, 16, 4); c.fillStyle = '#222'; c.beginPath(); c.moveTo(-20, -78); c.lineTo(-12, -90); c.lineTo(-4, -78); c.lineTo(4, -90); c.lineTo(12, -78); c.lineTo(20, -90); c.lineTo(20, -76); c.lineTo(-20, -76); c.fill(); }
    else if (id === 'sushi') { fillC('#f6f1e6'); PG.ui.roundRect(c, -48, -76, 96, 76, 24); c.fill(); fillC('#1f3a2c'); PG.ui.roundRect(c, -52, -50, 104, 22, 4); c.fill(); fillC('#ff8f6b'); PG.ui.roundRect(c, -40, -88, 80, 22, 10); c.fill(); c.fillStyle = flashOn ? '#fff' : '#ffc1a8'; c.fillRect(-28, -86, 56, 4); eyes(0, -44, 14, 6); c.fillStyle = '#a8c64a'; c.beginPath(); c.arc(-30, -2, 10, Math.PI, TAU); c.fill(); c.strokeStyle = '#6b8f3a'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#6fbf4a'; for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(-14 + k * 6 + Math.sin(S.t * 6 + k) * 2, -108 - (k % 2) * 6, 3, 0, TAU); c.fill(); } }
    else if (id === 'meatloaf') { fillC('#9c5538'); PG.ui.roundRect(c, -64, -80, 128, 80, 24); c.fill(); fillC('#c0392b'); PG.ui.roundRect(c, -58, -86, 116, 20, 10); c.fill(); c.fillStyle = flashOn ? '#fff' : '#7a3a22'; [[-30, -40, 6], [24, -30, 5], [-4, -22, 4], [36, -56, 4]].forEach((q) => { c.beginPath(); c.arc(q[0], q[1], q[2], 0, TAU); c.fill(); }); eyes(0, -52, 18, 7); c.fillStyle = '#222'; c.beginPath(); c.arc(0, -26, 12, Math.PI, TAU); c.fill(); c.fillStyle = '#fff'; for (let k = 0; k < 5; k++) c.fillRect(-10 + k * 4.5, -26, 3, 5); c.fillStyle = '#444'; c.fillRect(-70, -60, 10, 24); c.fillRect(60, -60, 10, 24); }
    else if (id === 'beast') { const s = 1.5; c.scale(s, s); fillC('#9fd3ea'); c.beginPath(); c.moveTo(-50, 0); c.lineTo(-56, -70); c.lineTo(-30, -110); c.lineTo(0, -96); c.lineTo(30, -110); c.lineTo(56, -70); c.lineTo(50, 0); c.closePath(); c.fill(); c.fillStyle = flashOn ? '#fff' : 'rgba(255,255,255,0.45)'; c.beginPath(); c.moveTo(-36, -80); c.lineTo(-26, -104); c.lineTo(-14, -80); c.fill(); c.beginPath(); c.moveTo(20, -90); c.lineTo(30, -106); c.lineTo(40, -84); c.fill(); eyes(0, -62, 20, 9); c.fillStyle = '#1a3a52'; c.beginPath(); c.moveTo(-26, -30); c.lineTo(26, -30); c.lineTo(18, -12); c.lineTo(10, -26); c.lineTo(0, -10); c.lineTo(-10, -26); c.lineTo(-18, -12); c.fill(); c.fillStyle = '#fff'; for (let k = 0; k < 6; k++) { c.beginPath(); c.moveTo(-24 + k * 9, -30); c.lineTo(-20 + k * 9, -22); c.lineTo(-16 + k * 9, -30); c.fill(); } c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 2; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(-70, -30 - k * 14); c.lineTo(-56, -34 - k * 14); c.stroke(); c.beginPath(); c.moveTo(70, -30 - k * 14); c.lineTo(56, -34 - k * 14); c.stroke(); } }
    c.restore();
  }
  function drawArt(c, art, x, y, s, col) {
    c.save(); c.translate(x, y); c.scale(s, s); c.lineJoin = 'round';
    switch (art) {
      case 'wedge': c.fillStyle = '#ffcf40'; c.beginPath(); c.moveTo(-26, 16); c.lineTo(26, 16); c.lineTo(18, -16); c.lineTo(-26, 0); c.closePath(); c.fill(); c.fillStyle = '#e0a420'; c.beginPath(); c.arc(-6, 6, 4, 0, TAU); c.arc(12, 8, 3, 0, TAU); c.arc(-14, -2, 3, 0, TAU); c.fill(); break;
      case 'lid': c.fillStyle = '#dbe7f3'; c.beginPath(); c.arc(0, 2, 24, 0, TAU); c.fill(); c.strokeStyle = '#6a9ac4'; c.lineWidth = 4; c.stroke(); c.fillStyle = '#6a9ac4'; PG.ui.roundRect(c, -10, -6, 20, 8, 4); c.fill(); break;
      case 'rain': c.fillStyle = '#fff6d0'; for (let k = 0; k < 7; k++) { c.beginPath(); c.arc(-20 + (k % 4) * 13, -10 + Math.floor(k / 4) * 20 + (k % 2) * 5, 5, 0, TAU); c.fill(); } c.strokeStyle = '#ffd24a'; c.lineWidth = 3; c.beginPath(); c.moveTo(-26, -22); c.lineTo(26, -22); c.stroke(); break;
      case 'stretch': c.strokeStyle = '#fff4c8'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(-24, -14); c.quadraticCurveTo(0, 28, 24, -14); c.stroke(); c.fillStyle = '#ffe9a0'; c.beginPath(); c.arc(-24, -14, 8, 0, TAU); c.arc(24, -14, 8, 0, TAU); c.fill(); break;
      case 'cloud': c.fillStyle = '#9fb8ff'; c.beginPath(); c.arc(-14, 4, 12, 0, TAU); c.arc(0, -6, 16, 0, TAU); c.arc(16, 4, 12, 0, TAU); c.fill(); c.fillStyle = '#6a8dff'; c.beginPath(); c.arc(-4, 6, 4, 0, TAU); c.arc(10, 4, 3, 0, TAU); c.fill(); break;
      case 'blade': c.fillStyle = '#dfe6ee'; c.beginPath(); c.moveTo(-22, -22); c.lineTo(22, -22); c.lineTo(22, 10); c.lineTo(-22, 22); c.closePath(); c.fill(); c.fillStyle = '#ffcf40'; c.fillRect(-22, 8, 44, 14); break;
      case 'holes': c.fillStyle = '#ffcf40'; c.beginPath(); c.arc(0, 0, 24, 0, TAU); c.fill(); c.fillStyle = '#b87f10'; c.beginPath(); c.arc(-9, -6, 6, 0, TAU); c.arc(10, 4, 5, 0, TAU); c.arc(-2, 12, 4, 0, TAU); c.fill(); break;
      case 'flake': c.strokeStyle = '#bfe9ff'; c.lineWidth = 4; c.lineCap = 'round'; for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; c.beginPath(); c.moveTo(Math.cos(a) * 24, Math.sin(a) * 24); c.lineTo(-Math.cos(a) * 24, -Math.sin(a) * 24); c.stroke(); } break;
      case 'cards': c.fillStyle = '#fff'; c.save(); c.rotate(-0.25); PG.ui.roundRect(c, -22, -20, 28, 38, 4); c.fill(); c.restore(); c.save(); c.rotate(0.2); c.fillStyle = '#ffe066'; PG.ui.roundRect(c, -6, -20, 28, 38, 4); c.fill(); c.restore(); break;
      case 'drop': c.fillStyle = '#f5fbff'; c.beginPath(); c.moveTo(0, -24); c.quadraticCurveTo(26, 6, 0, 22); c.quadraticCurveTo(-26, 6, 0, -24); c.fill(); c.strokeStyle = '#9ecdf2'; c.lineWidth = 3; c.stroke(); break;
      case 'heart': PG.ui.heart(c, 0, 0, 22, '#ff5d7a', '#7a0f26'); break;
      case 'star': PG.ui.star(c, 0, 0, 26, '#ffd23f', 5); break;
      case 'flame': c.fillStyle = '#ff7a1a'; c.beginPath(); c.moveTo(0, -26); c.quadraticCurveTo(26, 2, 10, 20); c.quadraticCurveTo(0, 26, -10, 20); c.quadraticCurveTo(-26, 2, 0, -26); c.fill(); c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(0, -4); c.quadraticCurveTo(12, 8, 5, 18); c.quadraticCurveTo(-8, 18, -8, 8); c.fill(); break;
    }
    c.restore();
  }
  function wrapText(c, str, x, y, maxW, lh, o) { const words = str.split(' '); let line = '', yy = y; c.font = '600 ' + (o.size) + 'px ' + PG.FONT; const lines = []; for (const w of words) { const t = line ? line + ' ' + w : w; if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; } lines.push(line); lines.forEach((l, i) => PG.ui.text(c, l, x, yy + i * lh, o)); }
  function drawCard(c, inst, x, y, rot, scale, o) {
    o = o || {}; const cdf = cd(inst), w = 104, h = 148, col = ART_COL[cdf.ty], dis = o.disabled;
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(scale, scale);
    c.fillStyle = 'rgba(0,0,0,0.3)'; PG.ui.roundRect(c, -w / 2 + 3, -h / 2 + 6, w, h, 10); c.fill();
    c.fillStyle = o.sel ? '#fff7c2' : '#f7f1e3'; PG.ui.roundRect(c, -w / 2, -h / 2, w, h, 10); c.fill(); c.lineWidth = o.sel ? 4 : 3; c.strokeStyle = o.sel ? '#ffb703' : cdf.r === 2 ? '#d4a017' : col; c.stroke();
    c.fillStyle = col; PG.ui.roundRect(c, -w / 2 + 6, -h / 2 + 24, w - 12, 50, 6); c.fill(); c.fillStyle = 'rgba(255,255,255,0.22)'; PG.ui.roundRect(c, -w / 2 + 8, -h / 2 + 26, w - 16, 14, 5); c.fill();
    drawArt(c, cdf.art, 0, -h / 2 + 49, 0.9, col);
    PG.ui.text(c, cdf.n + (inst.u ? '+' : ''), 11, -h / 2 + 13, { size: cdf.n.length > 15 ? 9.5 : cdf.n.length > 11 ? 10.5 : 12, color: inst.u ? '#2a9d3a' : '#2b2b2b' });
    wrapText(c, descOf(cdf), 0, -h / 2 + 90, w - 14, 12.5, { size: 10.5, color: '#3a3a3a', weight: 600 });
    PG.ui.text(c, cdf.ty === 'A' ? 'ATTACK' : cdf.ty === 'S' ? 'SKILL' : 'POWER', 0, h / 2 - 9, { size: 9, color: '#888' });
    c.fillStyle = dis ? '#7a7a7a' : '#1d4ed8'; c.beginPath(); c.arc(-w / 2 + 6, -h / 2 + 6, 15, 0, TAU); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke();
    PG.ui.text(c, String(cdf.c), -w / 2 + 6, -h / 2 + 7, { size: 18, color: '#fff' });
    if (dis) { c.fillStyle = 'rgba(40,40,60,0.35)'; PG.ui.roundRect(c, -w / 2, -h / 2, w, h, 10); c.fill(); }
    c.restore();
  }
  function statusRow(c, x, y, list) { let xx = x; for (const s of list) { if (!s[1]) continue; c.fillStyle = s[2]; c.beginPath(); c.arc(xx, y, 10, 0, TAU); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); PG.ui.text(c, s[0], xx, y + 0.5, { size: 10, color: '#fff' }); PG.ui.text(c, String(s[1]), xx + 11, y + 11, { size: 11, color: '#fff', stroke: '#123' }); xx += 28; } }
  function hpBar(c, x, y, w, hp, shown, max, blk) {
    c.fillStyle = 'rgba(0,0,0,0.45)'; PG.ui.roundRect(c, x - w / 2, y, w, 12, 6); c.fill(); c.fillStyle = '#f2a1a1'; PG.ui.roundRect(c, x - w / 2, y, Math.max(0, w * shown / max), 12, 6); c.fill(); c.fillStyle = '#e63946'; PG.ui.roundRect(c, x - w / 2, y, Math.max(0, w * hp / max), 12, 6); c.fill();
    PG.ui.text(c, Math.ceil(hp) + '/' + max, x, y + 6.5, { size: 10, color: '#fff', stroke: '#222' });
    if (blk > 0) { c.fillStyle = '#3b82f6'; c.beginPath(); c.arc(x - w / 2 - 8, y + 6, 12, 0, TAU); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); PG.ui.text(c, String(blk), x - w / 2 - 8, y + 7, { size: 13, color: '#fff' }); }
  }
  function intentIcon(c, e) {
    const it = e.intent, x = e.x, y = GROUND - 170 + Math.sin(S.t * 4 + e.bob) * 3, parts_ = [];
    if (it.d) parts_.push(['atk', calcAtk(it.d, e.str, e.weak, C.vuln) + (it.h > 1 ? 'x' + it.h : '')]);
    if (it.blk) parts_.push(['blk', it.blk]); if (it.str) parts_.push(['str', '+' + it.str]); if (it.heal) parts_.push(['heal', it.heal]); if (it.weak || it.vuln) parts_.push(['deb', '']);
    const n = parts_.length; parts_.forEach((p, i) => {
      const px = x + (i - (n - 1) / 2) * 38;
      c.fillStyle = 'rgba(15,25,40,0.78)'; PG.ui.roundRect(c, px - 17, y - 14, 34, 40, 9); c.fill();
      if (p[0] === 'atk') { c.strokeStyle = '#ff8a8a'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(px - 7, y + 4); c.lineTo(px + 7, y - 8); c.stroke(); c.beginPath(); c.moveTo(px - 3, y - 2); c.lineTo(px - 8, y - 6); c.stroke(); PG.ui.text(c, String(p[1]), px, y + 17, { size: 14, color: '#ff8a8a' }); }
      else if (p[0] === 'blk') { c.fillStyle = '#7ab8ff'; c.beginPath(); c.moveTo(px - 8, y - 8); c.lineTo(px + 8, y - 8); c.lineTo(px + 7, y + 4); c.lineTo(px, y + 10); c.lineTo(px - 7, y + 4); c.fill(); PG.ui.text(c, String(p[1]), px, y + 19, { size: 14, color: '#7ab8ff' }); }
      else if (p[0] === 'str') { PG.ui.star(c, px, y - 1, 9, '#ffd23f', 5); PG.ui.text(c, p[1], px, y + 18, { size: 13, color: '#ffd23f' }); }
      else if (p[0] === 'heal') { PG.ui.heart(c, px, y - 2, 8, '#7bffb0'); PG.ui.text(c, '+' + p[1], px, y + 18, { size: 13, color: '#7bffb0' }); }
      else { PG.ui.text(c, '?!', px, y + 3, { size: 18, color: '#d9b3ff' }); PG.ui.text(c, it.weak ? 'WEAK' : 'VULN', px, y + 18, { size: 9, color: '#d9b3ff' }); }
    });
  }
  function drawCombat(c) {
    drawKnight(c, PX, GROUND, { lunge: C.lunge * 0.5, flash: C.hit > 0.5 });
    for (const e of C.enemies) {
      if (e.dead && e.dying <= 0) continue;
      drawEnemy(c, e);
      if (!e.dead) {
        const sel = C.sel >= 0 && C.hover === undefined || (C.sel >= 0 && (C.target === C.enemies.indexOf(e)));
        if (C.sel >= 0) { c.strokeStyle = 'rgba(255,224,102,' + (0.6 + Math.sin(S.t * 8) * 0.3) + ')'; c.lineWidth = 3; c.setLineDash([6, 5]); c.beginPath(); c.ellipse(e.x, GROUND - 48, 60, 74, 0, 0, TAU); c.stroke(); c.setLineDash([]); if (C.target === C.enemies.indexOf(e)) { c.fillStyle = '#ffe066'; c.beginPath(); c.moveTo(e.x - 10, GROUND + 38); c.lineTo(e.x + 10, GROUND + 38); c.lineTo(e.x, GROUND + 26); c.fill(); } }
        hpBar(c, e.x, GROUND + 14, 84, e.hp, e.shownHp, e.max, e.block);
        statusRow(c, e.x - 28, GROUND + 42, [['W', e.weak, '#6a7bd8'], ['V', e.vuln, '#d86a8c'], ['S', e.str, '#d89a2a']]);
        intentIcon(c, e); PG.ui.text(c, e.d.n, e.x, GROUND + 66 + 0, { size: 12, color: '#234', alpha: 0.9 });
      }
    }
    hpBar(c, PX, GROUND + 14, 100, S.hp, C.shownHp, S.max, C.block);
    statusRow(c, PX - 28, GROUND + 42, [['W', C.weak, '#6a7bd8'], ['V', C.vuln, '#d86a8c'], ['S', C.str, '#d89a2a']]);
    PG.ui.text(c, 'Sir Cheddar', PX, GROUND + 66, { size: 12, color: '#234', alpha: 0.9 });
  }
  function drawWorld(c) {
    drawBG(c);
    if (S.mode === 'combat' && C) drawCombat(c);
    else if (S.mode === 'title') { drawKnight(c, 250, GROUND + 30, {}); c.save(); c.translate(0, 30); drawEnemy(c, { id: 'pickle', x: 600, bob: 0, shake: 0, lunge: 0, flash: 0, dead: false }); drawEnemy(c, { id: 'bread', x: 700, bob: 1, shake: 0, lunge: 0, flash: 0, dead: false }); drawEnemy(c, { id: 'broccoli', x: 810, bob: 2, shake: 0, lunge: 0, flash: 0, dead: false }); c.restore(); }
    for (const p of parts) { c.globalAlpha = Math.max(0, 1 - p.t / p.max); c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.fill(); } c.globalAlpha = 1;
    for (const t of texts) PG.ui.text(c, t.str, t.x, t.y, { size: t.size, color: t.color, stroke: '#0b1c33', alpha: 1 - Math.pow(t.t / t.max, 2) });
  }
  function drawTopHUD(c) {
    PG.ui.panel(c, 10, 8, 200, 34, { color: 'rgba(15,28,48,0.8)', radius: 10, shadow: false });
    PG.ui.heart(c, 28, 24, 9, '#ff5d7a', '#7a0f26'); PG.ui.text(c, S.hp + ' / ' + S.max, 100, 25, { size: 16, color: '#fff' });
    // progress dots
    NODES.forEach((n, i) => { const x = W / 2 - 132 + i * 24, cur = i === S.node; c.fillStyle = i < S.node ? '#7bffb0' : cur ? '#ffe066' : 'rgba(15,28,48,0.5)'; c.beginPath(); c.arc(x, 24, cur ? 9 : 7, 0, TAU); c.fill(); c.strokeStyle = n[0] === 'b' ? '#ff6b6b' : n[0] === 'e' ? '#d9a3ff' : n[0] === 'r' ? '#7ab8ff' : '#fff'; c.lineWidth = 2.5; c.stroke(); });
    S.relics.forEach((r, i) => { const rr = RELICS.find((q) => q.id === r); c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(30 + i * 28, 62, 11, 0, TAU); c.fill(); c.strokeStyle = '#7a4a00'; c.lineWidth = 2; c.stroke(); PG.ui.text(c, rr.n[0], 30 + i * 28, 62.5, { size: 12, color: '#5a3500' }); });
    const b = { x: W - 94, y: 8, w: 84, h: 34 }; S.btn.deck = b; PG.ui.panel(c, b.x, b.y, b.w, b.h, { color: PG.ui.hit(input.pointer.x, input.pointer.y, b) ? 'rgba(60,90,140,0.95)' : 'rgba(15,28,48,0.8)', radius: 10, shadow: false }); PG.ui.text(c, 'DECK ' + S.deck.length, b.x + b.w / 2, b.y + 17, { size: 14, color: '#fff' });
    PG.ui.text(c, '$ score ' + S.score, W - 160, 25, { size: 13, color: '#234', align: 'right' });
  }
  function drawHand(c) {
    const p = input.pointer, n = C.hand.length;
    // energy orb
    c.fillStyle = '#1d4ed8'; c.beginPath(); c.arc(58, H - 140, 34, 0, TAU); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 4; c.stroke(); c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.ellipse(48, H - 152, 14, 8, -0.5, 0, TAU); c.fill();
    PG.ui.text(c, C.energy + '/3', 58, H - 139, { size: 24, color: '#fff' });
    // piles
    c.fillStyle = 'rgba(15,28,48,0.8)'; PG.ui.roundRect(c, 14, H - 70, 70, 54, 10); c.fill(); PG.ui.text(c, 'DRAW', 49, H - 56, { size: 11, color: '#9fc4e0' }); PG.ui.text(c, String(C.draw.length), 49, H - 34, { size: 22, color: '#fff' });
    c.fillStyle = 'rgba(15,28,48,0.8)'; PG.ui.roundRect(c, W - 84, H - 70, 70, 54, 10); c.fill(); PG.ui.text(c, 'DISCARD', W - 49, H - 56, { size: 11, color: '#9fc4e0' }); PG.ui.text(c, String(C.disc.length), W - 49, H - 34, { size: 22, color: '#fff' });
    const eb = { x: W - 138, y: H - 140, w: 124, h: 48, label: 'END TURN', color: C.phase === 'player' && !Q.length ? '#ff7aa8' : '#7b8aa0', size: 19 }; S.btn.end = eb; PG.ui.button(game, c, eb);
    for (let i = 0; i < n; i++) {
      const inst = C.hand[i]; if (i === C.sel || i === C.hover) continue;
      const L = handLayout(n, i, false), a = clamp(inst.age * 6, 0, 1), cdf = cd(inst);
      drawCard(c, inst, L.x, L.y + (1 - a) * 80, L.a, 0.9, { disabled: cdf.c > C.energy });
    }
    for (const i of [C.hover, C.sel]) { if (i === undefined || i < 0 || i >= n) continue; const L = handLayout(n, i, true), inst = C.hand[i]; drawCard(c, inst, L.x, L.y, 0, 1.18, { sel: i === C.sel, disabled: cd(inst).c > C.energy }); }
    if (C.sel >= 0) { const ex = C.enemies[C.target], L = handLayout(n, C.sel, true); if (ex) { c.strokeStyle = 'rgba(255,224,102,0.8)'; c.lineWidth = 4; c.setLineDash([10, 8]); c.beginPath(); c.moveTo(L.x, L.y - 90); c.quadraticCurveTo((L.x + ex.x) / 2, 120, ex.x, GROUND - 120); c.stroke(); c.setLineDash([]); } PG.ui.text(c, 'Pick a target', W / 2, 90, { size: 18, color: '#234' }); }
    if (!Q.length && C.phase === 'player' && C.turn === 1 && S.fights === 0) PG.ui.text(c, 'Click a card, then an enemy.  E = end turn', W / 2, 74, { size: 16, color: '#234', alpha: 0.8 });
  }
  function bigBtn(c, key, b) { S.btn[key] = b; PG.ui.button(game, c, b); }
  function drawMap(c) {
    c.fillStyle = 'rgba(10,20,40,0.5)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'CLIMB THE FRIDGE', W / 2, 90, { size: 40, color: '#fff', stroke: '#123a5c' });
    const n = NODES.length, x0 = 70, dx = (W - 140) / (n - 1);
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 4; c.setLineDash([8, 8]); c.beginPath(); NODES.forEach((_, i) => { const x = x0 + i * dx, y = 260 + Math.sin(i * 1.3) * 50; if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); }); c.stroke(); c.setLineDash([]);
    NODES.forEach((nd, i) => {
      const x = x0 + i * dx, y = 260 + Math.sin(i * 1.3) * 50, cur = i === S.node, done = i < S.node, k = nd[0], r = k === 'b' ? 24 : cur ? 20 : 16;
      c.fillStyle = done ? '#2f6f4a' : k === 'b' ? '#e63946' : k === 'e' ? '#a855f7' : k === 'r' ? '#3b82f6' : '#f59e0b'; c.beginPath(); c.arc(x, y, r + (cur ? Math.sin(S.t * 6) * 2 : 0), 0, TAU); c.fill(); c.strokeStyle = cur ? '#fff' : 'rgba(255,255,255,0.7)'; c.lineWidth = cur ? 5 : 3; c.stroke();
      PG.ui.text(c, done ? '\u2713' : k === 'b' ? 'B' : k === 'e' ? 'E' : k === 'r' ? 'Z' : 'F', x, y + 1, { size: k === 'b' ? 24 : 16, color: '#fff' });
    });
    PG.ui.text(c, 'F fight   E elite   Z rest   B boss', W / 2, 360, { size: 15, color: '#cfe6f5' });
    const nd = NODES[S.node]; PG.ui.text(c, 'Next: ' + (nd[0] === 'r' ? 'Rest stop' : nd[0] === 'e' ? 'ELITE: ' + EN[nd[1][0]].n : nd[0] === 'b' ? 'BOSS: ' + EN[nd[1][0]].n : nd[1].map((id) => EN[id].n).join(' + ')), W / 2, 395, { size: 22, color: '#ffe066', stroke: '#3b2a00' });
    bigBtn(c, 'go', { x: W / 2 - 110, y: 430, w: 220, h: 56, label: nd[0] === 'r' ? 'REST' : 'FIGHT!', color: '#ff7aa8', size: 28 });
  }
  function drawReward(c) {
    c.fillStyle = 'rgba(10,20,40,0.65)'; c.fillRect(0, 0, W, H); const R = S.rew; R.btns = [];
    if (R.step === 'relic') {
      PG.ui.text(c, 'ELITE DEFEATED! Take a treat', W / 2, 90, { size: 34, color: '#d9a3ff', stroke: '#2a0a4a' });
      R.relics.forEach((r, i) => { const b = { x: 90 + i * 270, y: 150, w: 250, h: 230, k: 'relic', r: r }; R.btns.push(b); const hov = PG.ui.hit(input.pointer.x, input.pointer.y, b); PG.ui.panel(c, b.x, b.y, b.w, b.h, { color: hov ? 'rgba(70,50,120,0.97)' : 'rgba(34,28,64,0.95)', stroke: '#d9a3ff' }); c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(b.x + 125, b.y + 70, 36, 0, TAU); c.fill(); c.strokeStyle = '#7a4a00'; c.lineWidth = 4; c.stroke(); PG.ui.text(c, r.n[0], b.x + 125, b.y + 71, { size: 40, color: '#5a3500' }); PG.ui.text(c, r.n, b.x + 125, b.y + 140, { size: 20, color: '#fff' }); wrapText(c, r.d, b.x + 125, b.y + 172, 210, 18, { size: 15, color: '#d9c7ff', weight: 600 }); });
    } else {
      PG.ui.text(c, 'VICTORY! Add a card to your deck', W / 2, 80, { size: 34, color: '#ffe066', stroke: '#3b2a00' });
      R.cards.forEach((id, i) => { const x = W / 2 + (i - 1) * 190, y = 260, b = { x: x - 80, y: y - 112, w: 160, h: 224, k: 'card', id: id }; R.btns.push(b); const hov = PG.ui.hit(input.pointer.x, input.pointer.y, b); drawCard(c, mkCard(id), x, y, 0, hov ? 1.5 : 1.4, { sel: hov }); });
      const sb = { x: W / 2 - 80, y: 440, w: 160, h: 44, k: 'skip', label: 'SKIP', color: '#7b8aa0', size: 20 }; R.btns.push(sb); PG.ui.button(game, c, sb);
    }
  }
  function drawRest(c) {
    c.fillStyle = 'rgba(10,20,40,0.6)'; c.fillRect(0, 0, W, H);
    PG.ui.text(c, 'COZY SHELF', W / 2, 90, { size: 42, color: '#fff', stroke: '#123a5c' }); PG.ui.text(c, 'A quiet corner behind the yogurt. HP ' + S.hp + '/' + S.max, W / 2, 130, { size: 18, color: '#cfe6f5' });
    const nap = { x: 150, y: 190, w: 300, h: 160, label: '' }, sm = { x: 510, y: 190, w: 300, h: 160, label: '' }; S.btn.nap = nap; S.btn.smith = sm;
    [[nap, 'NAP', 'Heal ' + Math.round(S.max * 0.35) + ' HP', '#2ec4b6'], [sm, 'SHARPEN', 'Upgrade one card', '#f59e0b']].forEach((q) => { const b = q[0], hov = PG.ui.hit(input.pointer.x, input.pointer.y, b); PG.ui.panel(c, b.x, b.y, b.w, b.h, { color: hov ? 'rgba(50,80,120,0.97)' : 'rgba(25,40,70,0.95)', stroke: q[3], lineWidth: 4 }); PG.ui.text(c, q[1], b.x + b.w / 2, b.y + 60, { size: 40, color: q[3], stroke: '#0b1c33' }); PG.ui.text(c, q[2], b.x + b.w / 2, b.y + 108, { size: 20, color: '#fff' }); });
    PG.ui.heart(c, 300, 175, 14, '#ff5d7a', '#7a0f26'); PG.ui.text(c, 'Z', 660, 176, { size: 0.1, color: '#0000' });
  }
  function drawOverlay(c) {
    const o = S.overlay; c.fillStyle = 'rgba(5,10,25,0.88)'; c.fillRect(0, 0, W, H); o.btns = [];
    const list = o.pick ? S.deck.filter((x) => !x.u) : S.deck.slice(), per = 10, pages = Math.max(1, Math.ceil(list.length / per)); o.page = clamp(o.page, 0, pages - 1);
    PG.ui.text(c, o.pick ? 'Pick a card to upgrade' : 'YOUR DECK (' + S.deck.length + ')', W / 2, 40, { size: 30, color: '#ffe066', stroke: '#3b2a00' });
    list.slice(o.page * per, o.page * per + per).forEach((inst, i) => { const x = 110 + (i % 5) * 185, y = 160 + Math.floor(i / 5) * 190, b = { x: x - 60, y: y - 85, w: 120, h: 170, act: 'card', card: inst }; o.btns.push(b); const hov = PG.ui.hit(input.pointer.x, input.pointer.y, b) && o.pick; drawCard(c, inst, x, y, 0, hov ? 1.05 : 0.95, { sel: hov }); if (o.pick && inst.u === false) { const up = Object.assign({}, inst, { u: true }); } });
    if (pages > 1) { PG.ui.text(c, (o.page + 1) + ' / ' + pages, W / 2, 486, { size: 16, color: '#fff' }); if (o.page > 0) { const b = { x: W / 2 - 150, y: 468, w: 80, h: 36, act: 'prev', label: '<', color: '#3b82f6', size: 20 }; o.btns.push(b); PG.ui.button(game, c, b); } if (o.page < pages - 1) { const b = { x: W / 2 + 70, y: 468, w: 80, h: 36, act: 'next', label: '>', color: '#3b82f6', size: 20 }; o.btns.push(b); PG.ui.button(game, c, b); } }
    if (!o.pick) { const b = { x: W - 130, y: 12, w: 112, h: 38, act: 'close', label: 'CLOSE', color: '#e63946', size: 18 }; o.btns.push(b); PG.ui.button(game, c, b); }
    else PG.ui.text(c, 'Upgraded cards get better numbers (+).', W / 2, 74, { size: 14, color: '#cfe6f5' });
  }
  function drawTitle(c) {
    PG.ui.text(c, 'FRIDGE', W / 2 - 120, 90, { size: 92, color: '#fff', stroke: '#1d4e89', shadow: 'rgba(0,0,0,0.25)', rotate: -0.04 + Math.sin(S.t * 1.3) * 0.012 });
    PG.ui.text(c, 'FIGHT', W / 2 + 120, 168, { size: 92, color: '#ffcf40', stroke: '#7a4a00', shadow: 'rgba(0,0,0,0.25)', rotate: 0.03 + Math.sin(S.t * 1.1) * 0.012 });
    PG.ui.text(c, 'A deckbuilder where the enemies are leftovers.', W / 2, 232, { size: 20, color: '#123a5c' });
    bigBtn(c, 'start', { x: W / 2 - 130, y: 385, w: 260, h: 62, label: 'OPEN THE FRIDGE', color: '#ff7aa8', size: 24 });
    PG.ui.text(c, 'Press SPACE or click      Best: ' + S.hi.toLocaleString(), W / 2, 478, { size: 15, color: '#123a5c' });
  }
  function drawOver(c) {
    c.fillStyle = 'rgba(8,14,30,' + clamp(S.endT * 1.4, 0, 0.88) + ')'; c.fillRect(0, 0, W, H);
    PG.ui.panel(c, W / 2 - 250, 50, 500, 440, { color: 'rgba(20,30,52,0.97)', stroke: S.win ? '#7bffb0' : '#ff8a8a', lineWidth: 4 });
    PG.ui.text(c, S.win ? 'FRIDGE CONQUERED!' : 'EXPIRED...', W / 2, 100, { size: S.win ? 44 : 56, color: S.win ? '#7bffb0' : '#ff8a8a', stroke: '#0b1c33' });
    PG.ui.text(c, S.win ? 'The Freezer Beast melts into a puddle. Dinner is saved.' : 'Sir Cheddar has been tossed in the trash. Smells like defeat.', W / 2, 138, { size: 14, color: '#cfe6f5' });
    PG.ui.text(c, S.score.toLocaleString(), W / 2, 205, { size: 64, color: '#ffe066', stroke: '#3b2200' }); if (S.newHi) PG.ui.text(c, 'NEW BEST!', W / 2 + 185, 185, { size: 22, color: '#ff9ff3', stroke: '#3b1a4a', rotate: 0.2 });
    PG.ui.text(c, '"' + rankOf(S.score) + '"', W / 2, 262, { size: 28, color: '#9bf6a0', stroke: '#10331a' });
    const rows = [['Fights won', S.fights], ['Cards played', S.cardsPlayed], ['Deck size', S.deck.length], ['Treats', S.relics.length], ['Turns', S.turns], ['Best', S.hi.toLocaleString()]];
    rows.forEach((r, i) => { const x = W / 2 + (i % 2 ? 20 : -220), y = 312 + Math.floor(i / 2) * 32; PG.ui.text(c, r[0], x, y, { size: 16, align: 'left', color: '#9fb4d0' }); PG.ui.text(c, String(r[1]), x + 200, y, { size: 18, align: 'right', color: '#fff' }); });
    bigBtn(c, 'again', { x: W / 2 - 120, y: 420, w: 240, h: 54, label: 'AGAIN!', color: '#ff7aa8', size: 28 });
  }
  function drawUI(c) {
    if (S.mode === 'title') { drawTitle(c); return; }
    if (S.mode === 'combat' && C) { drawTopHUD(c); drawHand(c); }
    else if (S.mode !== 'over') drawTopHUD(c);
    if (S.mode === 'map') drawMap(c); if (S.mode === 'reward') drawReward(c); if (S.mode === 'rest') drawRest(c); if (S.mode === 'over') drawOver(c);
    if (S.overlay) drawOverlay(c);
  }

  window.__ff = { S: S, get C() { return C; }, setAuto: (v) => { auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
