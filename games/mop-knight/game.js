/* MOP KNIGHT - PreGames
 * Sir Scrubs-a-Lot, janitor of the Dungeon of Doom, descends 10 floors of grime. Turn-based: every move or attack is one turn.
 * Move/attack: arrows / WASD (bump to attack), click a tile to walk there.  Wait: SPACE.  1: potion  2: bomb (throws ahead).
 */
(function () {
  'use strict';
  const W = 960, H = 540, TAU = PG.TAU, rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'mop-knight', title: 'Mop Knight', width: W, height: H, bg: '#0b0714' });
  const audio = game.audio, input = game.input, fx = game.fx;
  const COLS = 21, ROWS = 13, T = 40, BW = COLS * T, BH = ROWS * T, TOP = 92, BOT = 506, WH = 22, FLOORS = 10;
  const sOf = (wy) => 1 / (1 + (1 - wy / BH) * 0.6), S0 = sOf(0);
  const gy = (wy) => TOP + (BOT - TOP) * (sOf(wy) - S0) / (1 - S0);
  const P3 = (wx, wy, h) => { const s = sOf(wy); return [W / 2 + (wx - BW / 2) * s, gy(wy) - (h || 0) * s * 0.95]; };
  const scr = (x, y, h) => P3((x + 0.5) * T, (y + 0.5) * T, h || 0), sc2 = (y) => sOf((y + 0.5) * T);
  const D4 = [[0, -1], [-1, 0], [0, 1], [1, 0]];
  const RANKS = [[0, 'Intern Janitor'], [300, 'Mop Apprentice'], [900, 'Bucket Knight'], [1800, 'Squeegee Sentinel'], [3200, 'Sir Scrubs-a-Lot'], [5000, 'Archmage of Dust'], [8000, 'Grand Custodian']];
  const rankOf = (s) => { let r = RANKS[0][1]; for (const q of RANKS) if (s >= q[0]) r = q[1]; return r; };
  const FLOORN = ['Lobby of Lint', 'Crypt of Crumbs', 'Sewer of Sorrow', 'Catacombs of Cobwebs', 'The Dust Bunny Den', 'Cellar of Questionable Stains', 'Mildew Mines', 'Fungus Fortress', 'Hall of Haunted Hampers', 'The Final Furnace'];
  const WEAP = [{ n: 'Mop', lo: 2, hi: 4 }, { n: 'Plunger', lo: 3, hi: 5 }, { n: 'Broom', lo: 3, hi: 5, reach: 2 }, { n: 'Frying Pan', lo: 4, hi: 6 }, { n: 'Leaf Blower', lo: 5, hi: 8 }];
  const MD = {
    rat: { n: 'Rat', hp: 4, lo: 1, hi: 2, xp: 3, spd: 1, col: '#9a8a9a' }, slime: { n: 'Slime', hp: 8, lo: 1, hi: 3, xp: 5, spd: 2, col: '#6fe07a' }, bat: { n: 'Bat', hp: 5, lo: 1, hi: 3, xp: 5, spd: 1, col: '#7a5aa8' },
    skel: { n: 'Skeleton', hp: 11, lo: 2, hi: 4, xp: 8, spd: 1, col: '#e8e4d8' }, archer: { n: 'Goblin Archer', hp: 8, lo: 2, hi: 3, xp: 9, spd: 1, col: '#6aa84f' }, ogre: { n: 'Ogre', hp: 26, lo: 6, hi: 9, xp: 20, spd: 1, col: '#c98a4a' },
    bunny: { n: 'Dust Bunny', hp: 2, lo: 1, hi: 2, xp: 1, spd: 1, col: '#cfc8d8' }, king: { n: 'Dust Bunny King', hp: 46, lo: 4, hi: 7, xp: 80, spd: 2, col: '#d9d0e8' }
  };
  const MSG_HIT = ['You mop the %s. Surprisingly clean.', 'Squeegee strike on the %s!', 'The %s has been sanitized.', 'Wet floor! The %s slips.'];
  const SONG = (function () {
    const ch = [[38, 41, 45], [36, 40, 43], [34, 38, 41], [33, 37, 40]], bass = [], arp = [], lead = [], r = PG.seeded(21), sc = [62, 65, 67, 69, 72];
    ch.forEach((c) => { for (let i = 0; i < 16; i++) { bass.push(i % 8 === 0 ? c[0] : i % 8 === 4 ? c[0] + 7 : 0); arp.push(i % 4 === 2 ? c[(i >> 2) % 3] + 12 : 0); lead.push(i % 8 === 6 && r() < 0.6 ? sc[Math.floor(r() * sc.length)] : 0); } });
    return { bpm: 96, bass: bass, arp: arp, lead: lead, leadType: 'triangle', drums: 'k...h...k..kh...' };
  })();

  const S = { mode: 'title', t: 0, btn: {}, hi: PG.save.get('mk-hi', 0), auto: /[?&#]auto/.test(typeof location !== 'undefined' ? location.search + location.hash : ''), started: false, floor: 1, score: 0, endT: 0, busy: 0, path: null, shake: 0, kills: 0, turns: 0, win: false, cause: '' };
  let tiles = [], seen = [], vis = [], mons = [], items = [], traps = [], P = null, dmap = [], logs = [], floaters = [], parts = [], stairs = [0, 0], fl = null, projs = [];
  function logm(s, col) { logs.push({ s: s, c: col || '#fff', t: 0 }); if (logs.length > 4) logs.shift(); }
  function floater(s, x, y, col, size) { floaters.push({ s: s, x: x, y: y, c: col || '#fff', size: size || 20, t: 0 }); }
  function puff(x, y, n, col, spd) { for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(30, spd || 160); parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, g: 220, life: 0, max: rand(0.3, 0.8), col: col, r: rand(1.5, 4) }); } }
  const inB = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
  const isWall = (x, y) => !inB(x, y) || tiles[y][x] === 1;
  const monAt = (x, y) => mons.find((m) => m.hp > 0 && m.x === x && m.y === y);
  const trapAt = (x, y) => traps.find((t) => t.x === x && t.y === y);
  const rr = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

  /* ---------- generation ---------- */
  function genFloor(n) {
    tiles = []; seen = []; vis = []; mons = []; items = []; traps = []; projs = []; for (let y = 0; y < ROWS; y++) { tiles.push(new Array(COLS).fill(1)); seen.push(new Array(COLS).fill(false)); vis.push(new Array(COLS).fill(false)); }
    const rooms = []; for (let tries = 0; tries < 60 && rooms.length < 7; tries++) { const w = rr(3, 6), h = rr(3, 4), x = rr(1, COLS - w - 1), y = rr(1, ROWS - h - 1); if (rooms.some((r) => x < r.x + r.w + 1 && x + w + 1 > r.x && y < r.y + r.h + 1 && y + h + 1 > r.y)) continue; rooms.push({ x: x, y: y, w: w, h: h }); }
    rooms.sort((a, b) => a.x - b.x); const carve = (x, y) => { if (inB(x, y) && x > 0 && y > 0 && x < COLS - 1 && y < ROWS - 1) tiles[y][x] = 0; };
    rooms.forEach((r) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) tiles[y][x] = 0; r.cx = r.x + (r.w >> 1); r.cy = r.y + (r.h >> 1); });
    for (let i = 1; i < rooms.length; i++) { const a = rooms[i - 1], b = rooms[i]; let x = a.cx, y = a.cy; if (Math.random() < 0.5) { while (x !== b.cx) { x += Math.sign(b.cx - x); carve(x, y); } while (y !== b.cy) { y += Math.sign(b.cy - y); carve(x, y); } } else { while (y !== b.cy) { y += Math.sign(b.cy - y); carve(x, y); } while (x !== b.cx) { x += Math.sign(b.cx - x); carve(x, y); } } }
    if (rooms.length > 3) { const a = rooms[0], b = rooms[rooms.length - 2]; let x = a.cx, y = a.cy; while (x !== b.cx) { x += Math.sign(b.cx - x); carve(x, y); } while (y !== b.cy) { y += Math.sign(b.cy - y); carve(x, y); } }
    const first = rooms[0], last = rooms[rooms.length - 1]; P.x = first.cx; P.y = first.cy; P.vx = P.x; P.vy = P.y; stairs = [last.cx, last.cy]; tiles[last.cy][last.cx] = 2;
    const free = (r) => { for (let k = 0; k < 30; k++) { const x = rr(r.x, r.x + r.w - 1), y = rr(r.y, r.y + r.h - 1); if (tiles[y][x] === 0 && !monAt(x, y) && !(x === P.x && y === P.y) && !items.some((i) => i.x === x && i.y === y)) return [x, y]; } return null; };
    const boss = n % 5 === 0, pool = n < 3 ? ['rat', 'rat', 'slime'] : n < 5 ? ['rat', 'slime', 'bat', 'skel'] : n < 7 ? ['slime', 'bat', 'skel', 'archer', 'skel'] : ['bat', 'skel', 'archer', 'ogre', 'skel', 'archer'];
    const sc = 1 + 0.12 * (n - 1);
    rooms.forEach((r, i) => { if (i === 0) return; const cnt = rr(1, 2 + (n > 3 ? 1 : 0)); for (let k = 0; k < cnt; k++) { const p = free(r); if (!p) continue; const t = pick(pool); addMon(t, p[0], p[1], sc); } if (Math.random() < 0.6) { const p = free(r); if (p) items.push({ x: p[0], y: p[1], k: 'gold', v: rr(8, 20) + n * 3 }); } if (Math.random() < 0.55) { const p = free(r); if (p) items.push({ x: p[0], y: p[1], k: pick(['potion', 'potion', 'bomb', 'sandwich', 'weapon', 'armor']), v: 0 }); } });
    if (boss) { const p = free(last) || [last.cx - 1, last.cy]; addMon('king', p[0], p[1], 1 + 0.1 * (n / 5 - 1)); }
    const nt = rr(2, 4 + (n >> 1)); for (let k = 0; k < nt; k++) { const r = pick(rooms.slice(1)); const p = free(r); if (p) traps.push({ x: p[0], y: p[1], k: Math.random() < 0.6 ? 'spike' : 'peel' }); }
    if (!items.some((i) => i.k === 'potion')) { const p = free(rooms[Math.min(1, rooms.length - 1)]); if (p) items.push({ x: p[0], y: p[1], k: 'potion', v: 0 }); }
    computeVis(); computeDmap();
  }
  function addMon(t, x, y, sc) { const d = MD[t]; mons.push({ t: t, x: x, y: y, vx: x, vy: y, hp: Math.round(d.hp * sc), maxHp: Math.round(d.hp * sc), sc: sc, alert: false, tick: 0, wind: 0, flash: 0, bump: null, sumT: 3, face: 1 }); }
  function computeVis() {
    for (let y = 0; y < ROWS; y++) vis[y].fill(false);
    const los = (x0, y0, x1, y1) => { let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, e = dx - dy, x = x0, y = y0; while (true) { if (x === x1 && y === y1) return true; if ((x !== x0 || y !== y0) && tiles[y][x] === 1) return false; const e2 = 2 * e; if (e2 > -dy) { e -= dy; x += sx; } if (e2 < dx) { e += dx; y += sy; } } };
    for (let y = Math.max(0, P.y - 7); y <= Math.min(ROWS - 1, P.y + 7); y++) for (let x = Math.max(0, P.x - 8); x <= Math.min(COLS - 1, P.x + 8); x++) { if ((x - P.x) ** 2 + (y - P.y) ** 2 > 56) continue; if (los(P.x, P.y, x, y)) { vis[y][x] = true; seen[y][x] = true; } }
  }
  function computeDmap() { dmap = []; for (let y = 0; y < ROWS; y++) dmap.push(new Array(COLS).fill(999)); const q = [[P.x, P.y]]; dmap[P.y][P.x] = 0; let h = 0; while (h < q.length) { const [x, y] = q[h++]; for (const d of D4) { const nx = x + d[0], ny = y + d[1]; if (!isWall(nx, ny) && dmap[ny][nx] === 999) { dmap[ny][nx] = dmap[y][x] + 1; q.push([nx, ny]); } } } }

  /* ---------- run ---------- */
  function newPlayer() { return { x: 1, y: 1, vx: 1, vy: 1, hp: 26, maxHp: 26, lvl: 1, xp: 0, gold: 0, wi: 0, def: 0, potions: 1, bombs: 1, flash: 0, bump: null, face: 1, slip: 0, dead: false }; }
  function startRun() { P = newPlayer(); S.floor = 1; S.score = 0; S.kills = 0; S.turns = 0; S.win = false; S.mode = 'play'; logs = []; floaters = []; parts = []; S.path = null; S.started || (S.started = true, game.report('start')); audio.music.start(SONG); genFloor(1); logm('Floor 1: ' + FLOORN[0] + '. Time to mop.', '#ffe066'); }
  function totalScore() { return P.gold + S.floor * 150 + S.kills * 10 + P.lvl * 40 + (S.win ? 2000 : 0); }
  function endRun(win, cause) { S.mode = win ? 'win' : 'over'; S.win = win; S.cause = cause || ''; S.endT = 0; S.score = totalScore(); if (S.score > S.hi) { S.hi = S.score; PG.save.set('mk-hi', S.hi); S.newHi = true; } else S.newHi = false; audio.music.stop(); audio.sfx(win ? 'win' : 'lose'); game.report('gameover', { score: S.score, best: S.hi, floor: S.floor }); }
  function descend() { if (S.floor >= FLOORS) { endRun(true); return; } S.floor++; audio.sfx('powerup'); genFloor(S.floor); P.hp = Math.min(P.maxHp, P.hp + 4); logm('Floor ' + S.floor + ': ' + FLOORN[S.floor - 1] + (S.floor % 5 === 0 ? '  (BOSS FLOOR!)' : ''), '#ffe066'); S.path = null; }
  const wpn = () => WEAP[P.wi], pAtk = () => { const w = wpn(); return rr(w.lo, w.hi) + (P.lvl - 1); };
  function gainXp(v) { P.xp += v; while (P.xp >= 10 + 8 * P.lvl) { P.xp -= 10 + 8 * P.lvl; P.lvl++; P.maxHp += 5; P.hp = Math.min(P.maxHp, P.hp + 8); logm('LEVEL UP! You are now level ' + P.lvl + '.', '#9bf6a0'); floater('LEVEL UP!', ...scr(P.x, P.y, 60), '#9bf6a0', 26); audio.sfx('powerup'); } }
  function hurtP(d, src) {
    d = Math.max(1, d - P.def); P.hp -= d; P.flash = 0.25; fx.shake(7); audio.sfx('hurt'); S.shake = 0.15; floater('-' + d, ...scr(P.x, P.y, 50), '#ff6b6b', 26); puff(...scr(P.x, P.y, 20), 8, '#e63946', 160);
    if (P.hp <= 0) { P.hp = 0; P.dead = true; endRun(false, src || 'something nasty'); }
  }
  function hurtM(m, d, crit) {
    m.hp -= d; m.flash = 0.2; m.alert = true; const p = scr(m.x, m.y, 30); floater('-' + d, p[0], p[1] - 10, crit ? '#ffe066' : '#fff', crit ? 28 : 22); puff(p[0], p[1], 8, MD[m.t].col, 170); audio.sfx('hit', 0.9 + Math.random() * 0.3);
    if (m.hp <= 0) { m.hp = 0; S.kills++; gainXp(MD[m.t].xp); audio.sfx('pop'); puff(p[0], p[1], 20, MD[m.t].col, 220); logm('The ' + MD[m.t].n + ' is history.', '#d9c8ff'); if (Math.random() < 0.28) items.push({ x: m.x, y: m.y, k: pick(['gold', 'gold', 'potion', 'bomb']), v: rr(6, 14) + S.floor * 2 }); if (m.t === 'king') { logm('THE DUST BUNNY KING IS VANQUISHED!', '#ffe066'); fx.shake(14); mons.forEach((o) => { if (o.t === 'bunny') o.hp = 0; }); } }
  }
  function pickup() {
    const i = items.findIndex((q) => q.x === P.x && q.y === P.y); if (i < 0) return; const it = items[i]; items.splice(i, 1); audio.sfx('coin');
    if (it.k === 'gold') { P.gold += it.v; logm('+' + it.v + ' gold. Someone dropped their lunch money.', '#ffe066'); }
    else if (it.k === 'potion') { P.potions++; logm('Found a Suspiciously Fizzy Potion.', '#7be0ff'); } else if (it.k === 'bomb') { P.bombs++; logm('Found a Cartoon Bomb.', '#ff9f1c'); }
    else if (it.k === 'sandwich') { const r = Math.random(); if (r < 0.65) { const h = 8; P.hp = Math.min(P.maxHp, P.hp + h); logm('Mystery sandwich: delicious! +' + h + ' HP.', '#9bf6a0'); floater('+' + h, ...scr(P.x, P.y, 50), '#9bf6a0'); } else { hurtP(3, 'a mystery sandwich'); logm('Mystery sandwich: regret. -3 HP.', '#ff9aa2'); } }
    else if (it.k === 'weapon') { const ni = Math.min(WEAP.length - 1, Math.max(P.wi + 1, Math.floor(Math.random() * Math.min(WEAP.length, 2 + S.floor / 2)))); if (ni > P.wi) { P.wi = ni; logm('Equipped the ' + WEAP[ni].n + '!', '#ffe066'); audio.sfx('powerup'); } else { P.gold += 15; logm('A worse tool. You sell it for 15 gold.', '#ffe066'); } }
    else if (it.k === 'armor') { if (P.def < 4) { P.def++; logm(pick(['Bucket Helmet', 'Rubber Gloves', 'Rubber Boots', 'Apron of Absorption']) + ' equipped! Defense +1.', '#8ecae6'); audio.sfx('powerup'); } else { P.gold += 20; logm('Spare armor sold for 20 gold.', '#ffe066'); } }
  }
  function usePotion() { if (P.potions <= 0 || P.hp >= P.maxHp || S.busy > 0 || S.mode !== 'play') return false; P.potions--; const h = 14 + P.lvl * 2; P.hp = Math.min(P.maxHp, P.hp + h); logm('Glug glug. +' + h + ' HP.', '#9bf6a0'); floater('+' + h, ...scr(P.x, P.y, 50), '#9bf6a0', 24); audio.sfx('powerup'); endTurn(); return true; }
  function useBomb() {
    if (P.bombs <= 0 || S.busy > 0 || S.mode !== 'play') return false; let tx = P.x, ty = P.y; const d = [P.face, 0]; for (let k = 0; k < 4; k++) { const nx = tx + d[0], ny = ty + d[1]; if (isWall(nx, ny)) break; tx = nx; ty = ny; if (monAt(tx, ty)) break; }
    if (tx === P.x && ty === P.y) { logm('No room to throw that.', '#ff9aa2'); return false; } P.bombs--; audio.sfx('explode'); fx.shake(14); const p = scr(tx, ty, 10); puff(p[0], p[1], 40, '#ff9f1c', 300); puff(p[0], p[1], 16, '#444', 180); let k = 0;
    for (const m of mons) if (m.hp > 0 && Math.abs(m.x - tx) <= 1 && Math.abs(m.y - ty) <= 1) { hurtM(m, rr(8, 12), true); k++; } if (Math.abs(P.x - tx) <= 1 && Math.abs(P.y - ty) <= 1) hurtP(4, 'friendly fire'); logm('KABOOM! ' + k + ' hit.', '#ff9f1c'); endTurn(); return true;
  }

  /* ---------- turn logic ---------- */
  function playerAct(dx, dy) {
    if (S.busy > 0 || S.mode !== 'play') return false; if (dx) P.face = dx; if (P.slip > 0) { P.slip = 0; }
    const nx = P.x + dx, ny = P.y + dy; const m = monAt(nx, ny);
    if (m) { const w = wpn(); let hit = [m]; if (w.reach) { const m2 = monAt(nx + dx, ny + dy); if (m2 && !isWall(nx, ny)) hit.push(m2); } P.bump = { dx: dx, dy: dy, t: 0 }; for (const h of hit) { const crit = Math.random() < 0.12; hurtM(h, pAtk() * (crit ? 2 : 1), crit); } if (Math.random() < 0.5) logm(pick(MSG_HIT).replace('%s', MD[m.t].n), '#fff'); endTurn(); return true; }
    if (isWall(nx, ny)) return false;
    P.x = nx; P.y = ny; audio.sfx('tick', 0.7 + Math.random() * 0.1); pickup();
    const tr = trapAt(P.x, P.y); if (tr) { tr.seen = true; if (tr.k === 'spike') { logm('Spikes! Ouch.', '#ff9aa2'); hurtP(rr(3, 5), 'a spike trap'); } else { logm('Banana peel! Wheee!', '#ffe066'); const sx = P.x + dx, sy = P.y + dy; if (!isWall(sx, sy) && !monAt(sx, sy)) { P.x = sx; P.y = sy; pickup(); } hurtP(1, 'a banana'); } }
    if (tiles[P.y][P.x] === 2 && !P.dead) { descend(); return true; }
    endTurn(); return true;
  }
  function endTurn() {
    S.turns++; S.busy = 0.16; computeVis(); computeDmap(); if (P.dead) return;
    for (const m of mons.slice()) {
      if (m.hp <= 0) continue; const d = MD[m.t], dist = dmap[m.y][m.x], adj = Math.abs(m.x - P.x) + Math.abs(m.y - P.y) === 1;
      if (!m.alert && (vis[m.y][m.x] || dist < 5)) m.alert = true; if (!m.alert) continue; m.tick++; if (d.spd === 2 && m.tick % 2 === 0 && !adj) continue;
      if (m.t === 'king') { m.sumT--; if (m.sumT <= 0) { m.sumT = 4; let n = 0; for (const dd of D4) { const bx = m.x + dd[0], by = m.y + dd[1]; if (n < 2 && !isWall(bx, by) && !monAt(bx, by) && !(bx === P.x && by === P.y)) { addMon('bunny', bx, by, 1); mons[mons.length - 1].alert = true; n++; } } if (n) { logm('The King sneezes out dust bunnies!', '#ff9aa2'); audio.sfx('blep'); } continue; } }
      if (adj) { if (m.t === 'ogre' && m.wind === 0) { m.wind = 1; floater('!', ...scr(m.x, m.y, 60), '#ff4d4d', 34); audio.sfx('tick', 2); continue; } m.wind = 0; m.bump = { dx: P.x - m.x, dy: P.y - m.y, t: 0 }; const dmg = Math.round(rr(d.lo, d.hi) * (1 + 0.08 * (S.floor - 1))); logm('The ' + d.n + ' hits you for ' + Math.max(1, dmg - P.def) + '.', '#ff9aa2'); hurtP(dmg, 'a ' + d.n); if (P.dead) return; continue; }
      if (m.t === 'archer' && dist <= 6 && (m.x === P.x || m.y === P.y) && clearLine(m, P)) { projs.push({ x: m.x, y: m.y, tx: P.x, ty: P.y, t: 0 }); audio.sfx('shoot', 1.3); const dmg = rr(d.lo, d.hi); logm('The archer shoots you!', '#ff9aa2'); hurtP(dmg, 'an archer'); if (P.dead) return; continue; }
      let step = null; if (m.t === 'bat' && Math.random() < 0.45) step = pick(D4); else if (m.t === 'archer' && dist <= 3 && Math.random() < 0.6) { const away = D4.filter((q) => !isWall(m.x + q[0], m.y + q[1]) && dmap[m.y + q[1]] && dmap[m.y + q[1]][m.x + q[0]] > dist); step = away.length ? pick(away) : null; } else { let bd = dist; const opts = []; for (const q of D4) { const nx = m.x + q[0], ny = m.y + q[1]; if (isWall(nx, ny)) continue; const nd = dmap[ny][nx]; if (nd < bd) { bd = nd; opts.length = 0; } if (nd === bd && nd < dist) opts.push(q); } if (opts.length) step = pick(opts); }
      if (step) { const nx = m.x + step[0], ny = m.y + step[1]; if (!isWall(nx, ny) && !monAt(nx, ny) && !(nx === P.x && ny === P.y)) { m.x = nx; m.y = ny; if (step[0]) m.face = step[0]; } }
    }
    mons = mons.filter((m) => m.hp > 0 || m.fade === undefined || m.fade < 0.4);
  }
  function clearLine(a, b) { const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y); let x = a.x + dx, y = a.y + dy; while (x !== b.x || y !== b.y) { if (isWall(x, y) || monAt(x, y)) return false; x += dx; y += dy; } return true; }

  /* ---------- bot / input ---------- */
  function botAct() {
    if (P.hp < P.maxHp * 0.4 && P.potions > 0) { usePotion(); return; }
    for (const d of D4) { const m = monAt(P.x + d[0], P.y + d[1]); if (m) { playerAct(d[0], d[1]); return; } }
    const tgt = (() => { const q = [[P.x, P.y]], seenB = new Map([[P.y * 100 + P.x, null]]); let h = 0, goal = null; const known = seen[stairs[1]][stairs[0]]; while (h < q.length) { const [x, y] = q[h++]; if (known ? (x === stairs[0] && y === stairs[1]) : (seen[y][x] && D4.some((d) => inB(x + d[0], y + d[1]) && !seen[y + d[1]][x + d[0]] && !isWall(x + d[0], y + d[1])) || items.some((i) => i.x === x && i.y === y && seen[y][x] && (i.k !== 'weapon' || true)))) { if (x !== P.x || y !== P.y) { goal = [x, y]; break; } } for (const d of D4) { const nx = x + d[0], ny = y + d[1], k = ny * 100 + nx; if (isWall(nx, ny) || seenB.has(k)) continue; const tr = trapAt(nx, ny); if (tr && tr.seen) continue; if (!seen[ny][nx] && !known) { } seenB.set(k, [x, y]); q.push([nx, ny]); } } if (!goal) return null; let cur = goal, prev = seenB.get(cur[1] * 100 + cur[0]); while (prev && !(prev[0] === P.x && prev[1] === P.y)) { cur = prev; prev = seenB.get(cur[1] * 100 + cur[0]); } return [cur[0] - P.x, cur[1] - P.y]; })();
    if (tgt) { playerAct(tgt[0], tgt[1]); return; } for (const d of D4) if (!isWall(P.x + d[0], P.y + d[1])) { playerAct(d[0], d[1]); return; }
  }
  function tileAt(px, py) { const s = clamp(S0 + (py - TOP) * (1 - S0) / (BOT - TOP), S0, 1.2), wy = BH * (1 - (1 / s - 1) / 0.6), wx = (px - W / 2) / s + BW / 2; return [Math.floor(wx / T), Math.floor(wy / T)]; }
  function pathTo(tx, ty) { if (isWall(tx, ty) || !seen[ty][tx]) return null; const q = [[P.x, P.y]], pv = new Map([[P.y * 100 + P.x, null]]); let h = 0; while (h < q.length) { const [x, y] = q[h++]; if (x === tx && y === ty) break; for (const d of D4) { const nx = x + d[0], ny = y + d[1], k = ny * 100 + nx; if (isWall(nx, ny) || pv.has(k) || !seen[ny][nx]) continue; const tr = trapAt(nx, ny); if (tr && tr.seen) continue; pv.set(k, [x, y]); q.push([nx, ny]); } } if (!pv.has(ty * 100 + tx)) return null; const path = []; let cur = [tx, ty]; while (cur && !(cur[0] === P.x && cur[1] === P.y)) { path.unshift(cur); cur = pv.get(cur[1] * 100 + cur[0]); } return path; }
  function readInput() {
    const k = input, p = k.pointer; let d = null; if (k.pressed('ArrowUp', 'KeyW')) d = D4[0]; else if (k.pressed('ArrowLeft', 'KeyA')) d = D4[1]; else if (k.pressed('ArrowDown', 'KeyS')) d = D4[2]; else if (k.pressed('ArrowRight', 'KeyD')) d = D4[3];
    if (d) { S.path = null; S.queue = d; } if (k.pressed('Space', 'KeyX')) { S.path = null; S.queue = [0, 0]; } if (k.pressed('Digit1', 'KeyQ')) usePotion(); if (k.pressed('Digit2', 'KeyE')) useBomb();
    if (p.pressed) { const b1 = S.btn.pot, b2 = S.btn.bomb; if (b1 && PG.ui.hit(p.x, p.y, b1)) usePotion(); else if (b2 && PG.ui.hit(p.x, p.y, b2)) useBomb(); else { const [tx, ty] = tileAt(p.x, p.y); if (inB(tx, ty)) { const dx = tx - P.x, dy = ty - P.y; if (Math.abs(dx) + Math.abs(dy) === 1) S.queue = [dx, dy]; else if (dx === 0 && dy === 0) S.queue = [0, 0]; else S.path = pathTo(tx, ty); } } }
  }
  const scene = {
    enter() { }, update(dt) {
      S.t += dt; S.busy = Math.max(0, S.busy - dt); for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life += dt; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.life > q.max) parts.splice(i, 1); }
      for (let i = floaters.length - 1; i >= 0; i--) { floaters[i].t += dt; floaters[i].y -= 34 * dt; if (floaters[i].t > 1.1) floaters.splice(i, 1); } for (const l of logs) l.t += dt;
      if (S.mode === 'title') { if (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.play || {}) || (S.auto && S.t > 0.3)) { audio.unlock(); audio.sfx('click'); startRun(); } if (!P) { P = newPlayer(); genFloor(1); } animate(dt); return; }
      if (S.mode === 'play') {
        animate(dt); if (!P.dead && S.busy <= 0) { if (S.auto) { S.autoT = (S.autoT || 0) - dt; if (S.autoT <= 0) { botAct(); S.autoT = 0.02; } } else { readInput(); if (S.queue) { const q = S.queue; S.queue = null; if (q[0] === 0 && q[1] === 0) endTurn(); else playerAct(q[0], q[1]); } else if (S.path && S.path.length) { const near = mons.some((m) => m.hp > 0 && vis[m.y][m.x] && Math.abs(m.x - P.x) + Math.abs(m.y - P.y) < 6); if (near) S.path = null; else { const n = S.path.shift(), dx = n[0] - P.x, dy = n[1] - P.y; if (Math.abs(dx) + Math.abs(dy) === 1) playerAct(dx, dy); else S.path = null; } } } }
        else if (!S.auto) { S.queue = null; } return;
      }
      animate(dt); S.endT += dt; if (S.endT > 0.8 && (input.pressed('Enter', 'Space') || PG.ui.clicked(game, S.btn.again || {}) || S.auto)) { audio.sfx('click'); startRun(); }
    }, draw(c) { drawWorld(c); }, drawUI(c) { drawUI(c); }
  };
  function animate(dt) {
    const k = Math.min(1, dt * 16), ents = [P].concat(mons); for (const e of ents) { e.vx += (e.x - e.vx) * k; e.vy += (e.y - e.vy) * k; if (e.flash > 0) e.flash -= dt; if (e.bump) { e.bump.t += dt * 7; if (e.bump.t >= 1) e.bump = null; } }
    for (const m of mons) if (m.hp <= 0) m.fade = (m.fade || 0) + dt; mons = mons.filter((m) => m.hp > 0 || (m.fade || 0) < 0.5); for (const q of projs) q.t += dt * 5; projs = projs.filter((q) => q.t < 1);
  }

  /* ---------- drawing ---------- */
  const OUT = '#170d22';
  function poly(c, pts, fill, stroke) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); } }
  function E2(c, x, y, rx, ry, fill, rot) { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU); c.fill(); c.stroke(); }
  function R2(c, x, y, w, h, fill) { c.fillStyle = fill; c.beginPath(); c.rect(x, y, w, h); c.fill(); c.stroke(); }
  function drawWallTile(c, x, y, pal) {
    const x0 = x * T, x1 = x0 + T, y0 = y * T, y1 = y0 + T, h = WH, openS = y + 1 < ROWS && tiles[y + 1][x] !== 1 && seen[y + 1][x];
    if (openS) { poly(c, [P3(x0, y1, 0), P3(x1, y1, 0), P3(x1, y1, h), P3(x0, y1, h)], pal[0], 'rgba(0,0,0,0.5)'); const a = P3(x0 + 14, y1, h * 0.55), s = sOf(y1); c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(a[0] - 8 * s, a[1] - 2 * s, 16 * s, 3 * s); }
    const cx = (x0 + x1) / 2; if (cx < BW / 2 && x + 1 < COLS && tiles[y][x + 1] !== 1 && seen[y][x + 1]) poly(c, [P3(x1, y0, 0), P3(x1, y1, 0), P3(x1, y1, h), P3(x1, y0, h)], pal[2], 'rgba(0,0,0,0.5)');
    if (cx > BW / 2 && x > 0 && tiles[y][x - 1] !== 1 && seen[y][x - 1]) poly(c, [P3(x0, y0, 0), P3(x0, y1, 0), P3(x0, y1, h), P3(x0, y0, h)], pal[2], 'rgba(0,0,0,0.5)');
    poly(c, [P3(x0, y0, h), P3(x1, y0, h), P3(x1, y1, h), P3(x0, y1, h)], pal[1], 'rgba(0,0,0,0.4)');
  }
  function drawHero(c, e, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s * 1.15, s * 1.15); c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(0, 0, 14, 5, 0, 0, TAU); c.fill(); c.scale(e.face || 1, 1); c.lineWidth = 2.4; c.strokeStyle = OUT; c.lineJoin = 'round'; const bob = Math.sin(S.t * 6) * 1;
    R2(c, -8, -18, 7, 18, '#2a4d9a'); R2(c, 2, -18, 7, 18, '#2a4d9a'); R2(c, -11, -42, 22, 28, '#3f6fd1'); R2(c, -5, -42, 10, 12, '#ffd23f'); R2(c, -13, -38, 6, 18, '#3f6fd1'); E2(c, 0, -52 + bob, 10, 10, '#f2c6a0'); c.fillStyle = OUT; c.beginPath(); c.arc(4, -53 + bob, 1.6, 0, TAU); c.fill();
    c.fillStyle = '#9aa7b8'; c.beginPath(); c.moveTo(-11, -56 + bob); c.lineTo(11, -56 + bob); c.lineTo(9, -70 + bob); c.lineTo(-9, -70 + bob); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#cfd6e0'; c.fillRect(-9, -66 + bob, 18, 3);
    const sw = e.bump ? Math.sin(e.bump.t * Math.PI) * 0.9 : 0; c.save(); c.translate(10, -36); c.rotate(-0.5 + sw); R2(c, -2, -34, 4, 44, '#a67c3d'); c.fillStyle = '#d8d8c8'; c.beginPath(); c.moveTo(-9, -34); c.lineTo(9, -34); c.lineTo(11, -44); c.lineTo(-11, -44); c.closePath(); c.fill(); c.stroke(); for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 4, -34); c.lineTo(i * 4.4, -46); c.stroke(); } c.restore(); c.restore();
  }
  function drawMon(c, m, x, y, s) {
    const d = MD[m.t], big = m.t === 'ogre' ? 1.45 : m.t === 'king' ? 1.7 : 1, dead = m.hp <= 0, hop = Math.abs(Math.sin(S.t * 6 + m.x)) * 2; c.save(); c.translate(x, y); c.scale(s * big, s * big); if (!dead) { c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(0, 0, 13, 5, 0, 0, TAU); c.fill(); } else { c.globalAlpha = Math.max(0, 1 - (m.fade || 0) * 2); c.rotate((m.fade || 0) * 3); }
    c.scale(m.face || 1, 1); c.lineWidth = 2.4; c.strokeStyle = OUT; c.lineJoin = 'round'; const col = m.flash > 0 ? '#fff' : d.col;
    switch (m.t) {
      case 'rat': E2(c, 0, -10 - hop, 13, 9, col); E2(c, 12, -13 - hop, 7, 6, col); E2(c, 8, -21 - hop, 4, 5, '#ffb3c7'); c.strokeStyle = '#ffb3c7'; c.beginPath(); c.moveTo(-12, -8); c.quadraticCurveTo(-24, -8, -22, -18); c.stroke(); c.strokeStyle = OUT; c.fillStyle = '#e63946'; c.beginPath(); c.arc(15, -14 - hop, 1.6, 0, TAU); c.fill(); break;
      case 'slime': { const sq = 1 + Math.sin(S.t * 5 + m.y) * 0.1; c.scale(sq, 2 - sq); c.fillStyle = col; c.beginPath(); c.moveTo(-15, 0); c.quadraticCurveTo(-17, -24, 0, -26); c.quadraticCurveTo(17, -24, 15, 0); c.closePath(); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.ellipse(-6, -17, 4, 3, -0.5, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(-4, -11, 3.4, 0, TAU); c.arc(6, -11, 3.4, 0, TAU); c.fill(); c.fillStyle = OUT; c.beginPath(); c.arc(-3, -11, 1.5, 0, TAU); c.arc(7, -11, 1.5, 0, TAU); c.fill(); break; }
      case 'bat': { const f = Math.sin(S.t * 18) * 8; c.fillStyle = col; for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(0, -24 - hop); c.lineTo(sd * 22, -34 - f); c.lineTo(sd * 18, -18); c.lineTo(sd * 8, -20); c.closePath(); c.fill(); c.stroke(); } E2(c, 0, -22 - hop, 8, 8, col); c.fillStyle = '#ff4d4d'; c.beginPath(); c.arc(-3, -23 - hop, 1.6, 0, TAU); c.arc(3, -23 - hop, 1.6, 0, TAU); c.fill(); break; }
      case 'skel': R2(c, -8, -16, 5, 16, '#d8d4c4'); R2(c, 3, -16, 5, 16, '#d8d4c4'); R2(c, -10, -38, 20, 24, col); for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(-8, -33 + i * 6); c.lineTo(8, -33 + i * 6); c.stroke(); } E2(c, 0, -46, 10, 10, col); c.fillStyle = OUT; c.beginPath(); c.arc(-3.5, -47, 2.6, 0, TAU); c.arc(3.5, -47, 2.6, 0, TAU); c.fill(); R2(c, 11, -36, 3, 24, '#8a8a9a'); break;
      case 'archer': R2(c, -7, -16, 6, 16, '#4a7a3a'); R2(c, 2, -16, 6, 16, '#4a7a3a'); R2(c, -10, -36, 20, 22, '#8a5a2a'); E2(c, 0, -46, 10, 9, col); E2(c, -10, -48, 6, 3, col, -0.3); E2(c, 10, -48, 6, 3, col, 0.3); c.fillStyle = '#ffe066'; c.beginPath(); c.arc(-3.5, -47, 2, 0, TAU); c.arc(3.5, -47, 2, 0, TAU); c.fill(); c.strokeStyle = '#8a5a2a'; c.lineWidth = 3; c.beginPath(); c.arc(12, -30, 14, -1.2, 1.2); c.stroke(); break;
      case 'ogre': R2(c, -10, -18, 9, 18, '#7a5a30'); R2(c, 2, -18, 9, 18, '#7a5a30'); E2(c, 0, -34, 20, 18, col); E2(c, 0, -56, 11, 10, col); c.fillStyle = '#fff'; c.beginPath(); c.arc(-4, -57, 2.6, 0, TAU); c.arc(4, -57, 2.6, 0, TAU); c.fill(); c.fillStyle = OUT; c.beginPath(); c.arc(-3.6, -57, 1.2, 0, TAU); c.arc(4.4, -57, 1.2, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.fillRect(-5, -51, 3, 4); c.fillRect(2, -51, 3, 4); c.save(); c.translate(18, -34); c.rotate(m.wind ? -1.2 : 0.2); R2(c, -3, -40, 6, 50, '#7a4a20'); E2(c, 0, -42, 9, 11, '#8a5a2a'); c.restore(); break;
      case 'bunny': E2(c, 0, -9 - hop, 10, 8, col); E2(c, -4, -22 - hop, 3, 8, col, -0.2); E2(c, 4, -22 - hop, 3, 8, col, 0.2); c.fillStyle = '#e63946'; c.beginPath(); c.arc(-3, -11 - hop, 1.4, 0, TAU); c.arc(3, -11 - hop, 1.4, 0, TAU); c.fill(); break;
      case 'king': E2(c, 0, -22, 24, 20, col); for (let i = 0; i < 6; i++) E2(c, Math.cos(i) * 20, -22 + Math.sin(i * 1.7) * 14, 8, 8, '#e6dff0'); E2(c, -9, -52, 5, 18, col, -0.15); E2(c, 9, -52, 5, 18, col, 0.15); E2(c, 0, -36, 14, 12, col); c.fillStyle = '#e63946'; c.beginPath(); c.arc(-5, -38, 2.4, 0, TAU); c.arc(5, -38, 2.4, 0, TAU); c.fill(); c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(-10, -46); c.lineTo(-10, -56); c.lineTo(-5, -50); c.lineTo(0, -58); c.lineTo(5, -50); c.lineTo(10, -56); c.lineTo(10, -46); c.closePath(); c.fill(); c.stroke(); break;
    }
    c.restore();
  }
  function drawItem(c, it, x, y, s) {
    const f = Math.sin(S.t * 4 + it.x) * 2; c.save(); c.translate(x, y - 6 * s + f); c.scale(s, s); c.lineWidth = 2; c.strokeStyle = OUT; c.lineJoin = 'round';
    if (it.k === 'gold') { E2(c, 0, 0, 9, 7, '#ffd23f'); c.fillStyle = '#c98a14'; c.font = 'bold 11px sans-serif'; c.textAlign = 'center'; c.fillText('$', 0, 4); } else if (it.k === 'potion') { E2(c, 0, 0, 8, 9, '#ff6b9a'); R2(c, -3, -14, 6, 8, '#cfe8ff'); } else if (it.k === 'bomb') { E2(c, 0, 0, 9, 9, '#333'); c.strokeStyle = '#aaa'; c.beginPath(); c.moveTo(4, -8); c.quadraticCurveTo(10, -14, 12, -10); c.stroke(); c.fillStyle = '#ffb703'; c.beginPath(); c.arc(12, -10, 3, 0, TAU); c.fill(); }
    else if (it.k === 'sandwich') { R2(c, -10, -4, 20, 4, '#e8c77a'); R2(c, -9, 0, 18, 3, '#7ac74f'); R2(c, -10, 3, 20, 5, '#e8c77a'); c.fillStyle = '#fff'; c.font = 'bold 10px sans-serif'; c.textAlign = 'center'; c.fillText('?', 0, -8); } else if (it.k === 'weapon') { c.rotate(-0.6); R2(c, -2, -14, 4, 28, '#a67c3d'); R2(c, -7, -18, 14, 8, '#cfd6e0'); } else { E2(c, 0, 0, 9, 8, '#8ecae6'); R2(c, -9, 2, 18, 5, '#6a9ac0'); }
    c.restore();
  }
  function drawWorld(c) {
    c.save(); c.fillStyle = '#07040c'; c.fillRect(0, 0, W, H); if (!P) { c.restore(); return; } const pal = [['#7a6a8a', '#a898ba', '#5a4a6a'], ['#6a7a5a', '#9aaa86', '#4a5a3c'], ['#5a7a8a', '#8abacc', '#3c5a6a'], ['#8a6a5a', '#baa090', '#6a4a3c'], ['#8a5a8a', '#c090c0', '#6a3a6a']][Math.floor((S.floor - 1) / 2) % 5];
    const bp = [P3(0, 0, 0), P3(BW, 0, 0), P3(BW, BH, 0), P3(0, BH, 0)]; poly(c, [[bp[0][0] - 8, bp[0][1] - 20], [bp[1][0] + 8, bp[1][1] - 20], [bp[2][0] + 12, bp[2][1] + 10], [bp[3][0] - 12, bp[3][1] + 10]], '#120a1c');
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { if (!seen[y][x] || tiles[y][x] === 1) continue; const x0 = x * T, y0 = y * T; const st = tiles[y][x] === 2; poly(c, [P3(x0, y0, 0), P3(x0 + T, y0, 0), P3(x0 + T, y0 + T, 0), P3(x0, y0 + T, 0)], st ? '#e8c46a' : (x + y) % 2 ? '#3c3050' : '#352a48'); if (st) { const p = scr(x, y, 0), s = sc2(y); c.fillStyle = '#2a1a0a'; for (let i = 0; i < 4; i++) { c.fillRect(p[0] - (14 - i * 3) * s, p[1] - (2 + i * 3) * s, (28 - i * 6) * s, 3 * s); } PG.ui.text(c, 'DOWN', p[0], p[1] - 22 * s, { size: 11 * s + 3, color: '#ffe066', stroke: '#2a1a0a' }); } if (!vis[y][x]) { poly(c, [P3(x0, y0, 0), P3(x0 + T, y0, 0), P3(x0 + T, y0 + T, 0), P3(x0, y0 + T, 0)], 'rgba(5,2,12,0.55)'); } }
    for (const t of traps) if (t.seen || vis[t.y][t.x] && Math.random() < 0) { }
    const ents = []; for (const m of mons) if (vis[m.y][m.x] || m.hp <= 0 && vis[m.y][m.x]) ents.push({ y: m.vy, f: () => { const p = scr(m.vx, m.vy, 0); const b = m.bump ? Math.sin(m.bump.t * Math.PI) * 14 * sc2(m.vy) : 0; drawMon(c, m, p[0] + (m.bump ? m.bump.dx * b : 0), p[1] + (m.bump ? m.bump.dy * b * 0.5 : 0), sc2(m.vy)); if (m.hp > 0 && m.hp < m.maxHp) { const s = sc2(m.vy), w = 30 * s; c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(p[0] - w / 2, p[1] - 58 * s * (m.t === 'ogre' ? 1.45 : m.t === 'king' ? 1.9 : 1) - 4, w, 5); c.fillStyle = '#e63946'; c.fillRect(p[0] - w / 2 + 1, p[1] - 58 * s * (m.t === 'ogre' ? 1.45 : m.t === 'king' ? 1.9 : 1) - 3, (w - 2) * m.hp / m.maxHp, 3); } } });
    ents.push({ y: P.vy, f: () => { const p = scr(P.vx, P.vy, 0), b = P.bump ? Math.sin(P.bump.t * Math.PI) * 14 * sc2(P.vy) : 0; c.globalAlpha = P.flash > 0 && Math.floor(S.t * 30) % 2 ? 0.5 : 1; drawHero(c, P, p[0] + (P.bump ? P.bump.dx * b : 0), p[1] + (P.bump ? P.bump.dy * b * 0.5 : 0), sc2(P.vy)); c.globalAlpha = 1; } }); ents.sort((a, b) => a.y - b.y); let ei = 0;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) { if (!seen[y][x] || tiles[y][x] === 1) continue; const s = sc2(y); const tr = trapAt(x, y); if (tr && (tr.seen || vis[y][x] && dmap[y][x] < 3)) { const p = scr(x, y, 0); if (tr.k === 'spike') { c.fillStyle = '#cfd6e0'; c.strokeStyle = OUT; c.lineWidth = 1.5; for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(p[0] + i * 9 * s - 4 * s, p[1]); c.lineTo(p[0] + i * 9 * s, p[1] - 12 * s); c.lineTo(p[0] + i * 9 * s + 4 * s, p[1]); c.closePath(); c.fill(); c.stroke(); } } else { c.fillStyle = '#ffe066'; c.strokeStyle = OUT; c.lineWidth = 1.5; c.beginPath(); c.ellipse(p[0], p[1] - 3 * s, 11 * s, 4 * s, -0.3, 0, TAU); c.fill(); c.stroke(); } } for (const it of items) if (it.x === x && it.y === y) { const p = scr(x, y, 0); drawItem(c, it, p[0], p[1], s); } }
      while (ei < ents.length && ents[ei].y < y + 0.5) ents[ei++].f();
      for (let x = 0; x < COLS; x++) if (tiles[y][x] === 1 && seen[y][x]) drawWallTile(c, x, y, pal);
    } while (ei < ents.length) ents[ei++].f();
    for (const q of projs) { const a = scr(q.x, q.y, 24), b = scr(q.tx, q.ty, 24); c.strokeStyle = '#ffe066'; c.lineWidth = 3; c.beginPath(); c.moveTo(a[0] + (b[0] - a[0]) * Math.max(0, q.t - 0.25), a[1] + (b[1] - a[1]) * Math.max(0, q.t - 0.25)); c.lineTo(a[0] + (b[0] - a[0]) * q.t, a[1] + (b[1] - a[1]) * q.t); c.stroke(); }
    for (const q of parts) { c.globalAlpha = Math.max(0, 1 - q.life / q.max); c.fillStyle = q.col; c.beginPath(); c.arc(q.x, q.y, q.r, 0, TAU); c.fill(); } c.globalAlpha = 1; c.restore();
    if (P.hp < P.maxHp * 0.3 && S.mode === 'play') { const g = c.createRadialGradient(W / 2, H / 2, 250, W / 2, H / 2, 600); g.addColorStop(0, 'rgba(255,0,40,0)'); g.addColorStop(1, 'rgba(255,0,40,' + (0.25 + 0.15 * Math.sin(S.t * 6)) + ')'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  }
  function bar(c, x, y, w, h, k, col) { c.fillStyle = 'rgba(8,4,20,0.75)'; c.fillRect(x - 2, y - 2, w + 4, h + 4); c.fillStyle = col; c.fillRect(x, y, w * clamp(k, 0, 1), h); c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(x, y, w * clamp(k, 0, 1), h * 0.4); }
  function drawUI(c) {
    if (S.mode === 'title') { S.btn = {}; drawTitle(c); return; }
    bar(c, 22, 18, 220, 18, P.hp / P.maxHp, P.hp / P.maxHp > 0.35 ? '#e63946' : '#ff2244'); PG.ui.text(c, 'HP ' + P.hp + '/' + P.maxHp, 32, 27, { size: 13, align: 'left', color: '#fff', stroke: '#000' }); bar(c, 22, 44, 220, 8, P.xp / (10 + 8 * P.lvl), '#4cc9f0'); PG.ui.text(c, 'LV ' + P.lvl, 250, 46, { size: 14, align: 'left', color: '#9ff3ff', stroke: '#000' });
    PG.ui.text(c, 'FLOOR ' + S.floor + '/' + FLOORS, W / 2, 20, { size: 22, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, FLOORN[S.floor - 1], W / 2, 46, { size: 13, color: '#d9c8ff', stroke: '#14062b' });
    PG.ui.text(c, '$' + P.gold, W - 24, 24, { size: 28, align: 'right', color: '#ffd23f', stroke: '#3b2200' }); PG.ui.text(c, 'BEST ' + Math.max(S.hi, totalScore()), W - 24, 50, { size: 12, align: 'right', color: '#fff', stroke: '#14062b' }); PG.ui.text(c, 'DEF ' + P.def + '   ' + wpn().n + ' ' + wpn().lo + '-' + wpn().hi, 22, 68, { size: 12, align: 'left', color: '#d9c8ff', stroke: '#14062b' });
    const b1 = { x: W - 190, y: H - 60, w: 84, h: 44 }, b2 = { x: W - 98, y: H - 60, w: 84, h: 44 }; S.btn.pot = b1; S.btn.bomb = b2;
    for (const [b, lbl, n, col] of [[b1, '1 Potion', P.potions, '#ff6b9a'], [b2, '2 Bomb', P.bombs, '#ff9f1c']]) { PG.ui.panel(c, b.x, b.y, b.w, b.h, { color: n ? 'rgba(48,24,70,0.95)' : 'rgba(30,20,40,0.8)', stroke: n ? col : '#4a3a5a', lineWidth: 2 }); PG.ui.text(c, lbl, b.x + b.w / 2, b.y + 15, { size: 12, color: '#fff' }); PG.ui.text(c, 'x' + n, b.x + b.w / 2, b.y + 32, { size: 16, color: col, stroke: '#14062b' }); }
    logs.forEach((l, i) => PG.ui.text(c, l.s, 22, H - 18 - (logs.length - 1 - i) * 18, { size: 13, align: 'left', color: l.c, stroke: '#0b0714', alpha: i === logs.length - 1 ? 1 : 0.65 }));
    for (const f of floaters) PG.ui.text(c, f.s, f.x, f.y, { size: f.size, color: f.c, stroke: '#14062b', alpha: Math.max(0, 1 - f.t / 1.1) });
    if (S.mode === 'over' || S.mode === 'win') drawEnd(c);
  }
  function drawTitle(c) {
    c.fillStyle = 'rgba(8,3,18,0.62)'; c.fillRect(0, 0, W, H); PG.ui.text(c, 'MOP', W / 2 - 120, 118, { size: 110, color: '#9ff3ff', stroke: '#0e2a3a', shadow: 'rgba(0,0,0,0.6)', rotate: -0.03 + Math.sin(S.t * 1.4) * 0.012 }); PG.ui.text(c, 'KNIGHT', W / 2 + 90, 214, { size: 96, color: '#ffe066', stroke: '#3b2200', shadow: 'rgba(0,0,0,0.6)', rotate: 0.03 + Math.sin(S.t * 1.2) * 0.012 });
    PG.ui.text(c, 'Ten floors of grime. One janitor. Zero health insurance.', W / 2, 282, { size: 17, color: '#fff', stroke: '#14062b' }); PG.ui.text(c, 'Arrows/WASD move & attack - click to walk - SPACE wait - 1 potion - 2 bomb', W / 2, 316, { size: 13, color: '#d9c8ff' });
    const b = { x: W / 2 - 150, y: 400, w: 300, h: 62, label: 'START MOPPING', color: '#2fbf71', size: 28 }; S.btn.play = b; PG.ui.button(game, c, b); PG.ui.text(c, 'BEST ' + S.hi.toLocaleString(), W - 20, 24, { size: 16, align: 'right', color: '#ffe066', stroke: '#3b2200' });
  }
  function drawEnd(c) {
    S.btn = {}; const k = clamp(S.endT * 2, 0, 1); c.fillStyle = 'rgba(8,3,18,' + 0.88 * k + ')'; c.fillRect(0, 0, W, H); PG.ui.panel(c, W / 2 - 270, 50, 540, 420, { color: 'rgba(36,18,56,0.98)', stroke: S.win ? '#9bf6a0' : '#ff5d73', lineWidth: 4 });
    PG.ui.text(c, S.win ? 'CLEAN SWEEP!' : 'MOPPED UP', W / 2, 104, { size: 50, color: S.win ? '#9bf6a0' : '#ff8fa3', stroke: '#14062b' }); PG.ui.text(c, S.win ? 'The dungeon sparkles. Your boss still pays minimum wage.' : 'Killed by ' + S.cause + ' on floor ' + S.floor + '.', W / 2, 144, { size: 15, color: '#d9c8ff' });
    PG.ui.text(c, S.score.toLocaleString(), W / 2, 230, { size: 72, color: '#ffe066', stroke: '#3b2200' }); PG.ui.text(c, '"' + rankOf(S.score) + '"', W / 2, 296, { size: 30, color: '#9bf6a0', stroke: '#10331a' }); PG.ui.text(c, 'Gold ' + P.gold + '   Kills ' + S.kills + '   Level ' + P.lvl + '   Turns ' + S.turns, W / 2, 336, { size: 15, color: '#fff' }); PG.ui.text(c, (S.newHi ? 'NEW BEST! ' : 'BEST ') + S.hi.toLocaleString(), W / 2, 364, { size: 18, color: '#ffe066' });
    const b = { x: W / 2 - 120, y: 392, w: 240, h: 54, label: 'AGAIN!', color: '#2fbf71', size: 28 }; S.btn.again = b; PG.ui.button(game, c, b);
  }
  window.__mk = { S: S, P: () => P, mons: () => mons, setAuto: (v) => { S.auto = !!v; }, sim: (n) => { for (let i = 0; i < n; i++) { game.frame++; scene.update(1 / 60); } } };
  game.setScene(scene);
  game.start();
})();
