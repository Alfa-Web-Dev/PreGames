/* GRANDMA DRIFT  -  PreGames
 * Grandma delivers hot pies across town in a wood-panel wagon. Drift the corners, smash cones,
 * dodge jaywalkers and outrun the Neighborhood Watch golf carts before the shift timer runs out.
 * Controls: W/Up gas, S/Down brake+reverse, A/D steer, SPACE handbrake (drift!).
 *           Mouse / touch: hold to drive toward the pointer (auto handbrake on sharp turns).
 *           P pause, M mute, F fullscreen.
 */
(function () {
  'use strict';

  const W = 960, H = 540;
  const TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'grandma-drift', title: 'Grandma Drift', width: W, height: H, bg: '#3b3f4c' });
  const audio = game.audio, input = game.input, fx = game.fx;

  /* ------------------------------------------------------------------ */
  /* World layout: 5x3 blocks separated by 140px roads                   */
  /* ------------------------------------------------------------------ */
  const ROAD = 140, BLK = 380, PITCH = 520, NX = 5, NY = 3, WALK = 22;
  const WW = 70 + NX * PITCH + 70, WH = 70 + NY * PITCH + 70;
  const XR = [], YR = [];
  for (let i = 0; i <= NX; i++) XR.push(70 + i * PITCH);
  for (let j = 0; j <= NY; j++) YR.push(70 + j * PITCH);

  const TOP = 430, ACC = 540, TURN = 2.75, CAR_R = 12.5;
  const PALETTE_ROOF = ['#e76f51', '#2a9d8f', '#e9c46a', '#9b5de5', '#4d9de0', '#f08a5d', '#d65db1', '#6a994e', '#ef476f'];
  const NAMES = ['Mr. Pickles', 'Dr. Doomsday DDS', 'Gerald the Ghost', 'Big Linda', 'Sir Reginald Waffles', 'Madame Zsa Zsa', 'Old Pete', 'The Mayor (Acting)', 'Crazy Carl', 'Auntie Mildred', 'Bingo Barry', 'Colonel Mustard', 'Nosy Nancy', 'Professor Pigeon', 'Dave (Just Dave)'];
  const FOODS = ['Apple Pie', 'Cherry Pie', 'Suspicious Casserole', 'Tuna Surprise', 'Lasagna', 'Bundt Cake', 'Meatloaf Pie', 'Pumpkin Pie', 'Mystery Stew', 'Prune Tart'];
  const THANKS = ['Still warm! Now go away.', 'Is this gluten free? Never mind.', 'You are late. And I love it.', 'Hope nobody saw that drift.', 'My cat will not eat it. I will.', 'Tip is in the sock drawer.', 'Bless your terrible driving.', 'Smells like victory and raisins.', 'Pie! Finally!'];
  const COLD = ['This pie is cold, dear.', 'Back in my day pies arrived HOT.', 'Did you walk here?', 'Lukewarm. Like your driving.'];
  const GRANNY = ['Hold my dentures!', 'Wheeeee!', 'In my day we drifted uphill!', 'Oh, bother.', 'Giddy up, Wagon!', 'My hip!', 'Pies wait for no one!', 'Where are my glasses?', 'Gas pedal go brrr', 'Not my best parking.'];
  const PED_LINES = ['My hip!', 'Watch it, Betty!', "I'm telling your mother!", 'In my day...', 'Hmph!', 'Rude!'];
  const CART_LINES = ['Slow down, young lady!', "I'm calling the HOA!", 'Fine: $50!', 'This is a 15 zone!', 'Pull over, Betty!', 'Walk-sign violation!'];
  const DAYS = ['Quiet Sunday', 'Church Rush', 'Bingo Night', 'Full Moon', 'Apocalypse Tuesday', 'Pure Chaos'];
  const RANKS = [[0, 'Lost Her Glasses'], [350, 'Expired Learner Permit'], [900, 'Parking Lot Menace'], [1800, 'Bingo Night Bandit'], [3200, 'Pie Pilot'], [5200, 'Drift Queen'], [8000, 'Fast & Furious-er'], [12000, 'Grandma Verstappen']];
  const rankOf = (m) => { let r = RANKS[0][1]; for (const q of RANKS) if (m >= q[0]) r = q[1]; return r; };

  const SONG = (function () {
    const chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
    const bass = [], arp = [], lead = [];
    const r = PG.seeded(5);
    const sc = [69, 72, 74, 76, 79, 81, 84];
    chords.forEach((ch) => {
      [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1].forEach((on, k) => bass.push(on ? ch[0] - 12 + (k % 8 === 5 ? 7 : 0) : 0));
      for (let i = 0; i < 16; i++) arp.push(i % 2 ? ch[(i >> 1) % 3] + 12 : 0);
      for (let i = 0; i < 16; i++) lead.push(r() < 0.42 ? sc[Math.floor(r() * sc.length)] : 0);
    });
    return { bpm: 132, bass: bass, arp: arp, lead: lead, leadType: 'square', drums: 'k.h.s.hhk.hks.hh' };
  })();

  /* ------------------------------------------------------------------ */
  /* Geometry helpers                                                     */
  /* ------------------------------------------------------------------ */
  const solids = [], circs = [], houses = [], blocks = [], smash = [];
  const wrap = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
  const sgn = (v) => (v < 0 ? -1 : 1);

  function surfaceAt(x, y) {
    const gx = x - 140, gy = y - 140;
    if (gx < 0 || gy < 0) return 'road';
    const i = Math.floor(gx / PITCH), j = Math.floor(gy / PITCH);
    if (i >= NX || j >= NY) return 'road';
    const lx = gx - i * PITCH, ly = gy - j * PITCH;
    if (lx >= BLK || ly >= BLK) return 'road';
    if (lx < WALK || ly < WALK || lx > BLK - WALK || ly > BLK - WALK) return 'walk';
    return 'lawn';
  }

  function pointSolid(x, y, r) {
    for (let k = 0; k < solids.length; k++) {
      const s = solids[k];
      if (x > s.x - r && x < s.x + s.w + r && y > s.y - r && y < s.y + s.h + r) return true;
    }
    for (let k = 0; k < circs.length; k++) {
      const c = circs[k], dx = x - c.x, dy = y - c.y, rr = c.r + r;
      if (dx * dx + dy * dy < rr * rr) return true;
    }
    return false;
  }
  function lineClear(x1, y1, x2, y2, r) {
    const d = Math.hypot(x2 - x1, y2 - y1), n = Math.max(2, Math.ceil(d / 24));
    for (let i = 1; i <= n; i++) { const t = i / n; if (pointSolid(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, r)) return false; }
    return true;
  }

  function nearestNode(x, y) { return [clamp(Math.round((x - 70) / PITCH), 0, NX), clamp(Math.round((y - 70) / PITCH), 0, NY)]; }
  function route(x, y, tx, ty) {
    const s = nearestNode(x, y), t = nearestNode(tx, ty);
    const key = (i, j) => j * (NX + 1) + i;
    const prev = {}; prev[key(s[0], s[1])] = -1;
    const q = [s];
    while (q.length) {
      const [i, j] = q.shift();
      if (i === t[0] && j === t[1]) break;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach((d) => {
        const a = i + d[0], b = j + d[1];
        if (a < 0 || b < 0 || a > NX || b > NY || prev[key(a, b)] !== undefined) return;
        prev[key(a, b)] = key(i, j); q.push([a, b]);
      });
    }
    const pts = [];
    let k = key(t[0], t[1]);
    while (k !== -1 && k !== undefined) { pts.unshift({ x: XR[k % (NX + 1)], y: YR[Math.floor(k / (NX + 1))] }); k = prev[k]; }
    if (pts.length >= 2 && Math.hypot(x - pts[1].x, y - pts[1].y) < Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)) pts.shift();
    return pts;
  }

  /* ------------------------------------------------------------------ */
  /* World generation (deterministic)                                     */
  /* ------------------------------------------------------------------ */
  const MALLS = ['MEGA-MART', 'BINGO HALL', 'PIE-NANCE', 'HAIR & NAILS', 'DENTURE DEPOT', 'SENIOR DISCO'];
  function genWorld() {
    const r = PG.seeded(31);
    const rr = (a, b) => a + r() * (b - a);
    let mallN = 0;
    for (let j = 0; j < NY; j++) {
      for (let i = 0; i < NX; i++) {
        const bx = 140 + i * PITCH, by = 140 + j * PITCH;
        let type = r() < 0.5 ? 'houses' : r() < 0.55 ? 'row' : 'mall';
        if (i === 2 && j === 1) type = 'park';
        const b = { i: i, j: j, x: bx, y: by, type: type, trees: [], decor: [], mall: null, tint: rr(0, 1), hs: [] };
        blocks.push(b);
        const addHouse = (x, y, w, h, side, unit) => {
          const hs = { x: x, y: y, w: w, h: h, side: side, roof: pick2(r, PALETTE_ROOF), b: b, unit: unit };
          hs.cx = x + w / 2; hs.cy = y + h / 2;
          if (side === 'N') { hs.dx = hs.cx; hs.dy = y; hs.zx = hs.cx; hs.zy = by - 48; }
          else if (side === 'S') { hs.dx = hs.cx; hs.dy = y + h; hs.zx = hs.cx; hs.zy = by + BLK + 48; }
          else if (side === 'W') { hs.dx = x; hs.dy = hs.cy; hs.zx = bx - 48; hs.zy = hs.cy; }
          else { hs.dx = x + w; hs.dy = hs.cy; hs.zx = bx + BLK + 48; hs.zy = hs.cy; }
          houses.push(hs); b.hs.push(hs); solids.push({ x: x, y: y, w: w, h: h });
          // mailbox on the sidewalk by the door
          const mx = side === 'N' || side === 'S' ? hs.dx + 34 : (side === 'W' ? bx + 10 : bx + BLK - 10);
          const my = side === 'W' || side === 'E' ? hs.dy + 34 : (side === 'N' ? by + 10 : by + BLK - 10);
          smash.push({ type: 'mail', x: mx, y: my, vx: 0, vy: 0, rot: 0, vr: 0, hit: false, r: 8 });
        };
        const ox = bx + WALK, oy = by + WALK;
        if (type === 'houses') {
          for (let q = 0; q < 4; q++) {
            const w = rr(120, 144), h = rr(104, 124);
            const cx = ox + (q % 2) * 168 + 84 + rr(-8, 8), cy = oy + (q >> 1) * 168 + 84 + rr(-6, 6);
            addHouse(cx - w / 2, cy - h / 2, w, h, q < 2 ? 'N' : 'S');
          }
        } else if (type === 'row') {
          [0, 1].forEach((rw) => {
            const hh = 118, y = rw === 0 ? oy : oy + 336 - hh;
            for (let u = 0; u < 2; u++) addHouse(ox + u * 168, y, 168, hh, rw === 0 ? 'N' : 'S', true);
          });
        } else if (type === 'mall') {
          const x = bx + 46, y = by + 46, s = BLK - 92;
          b.mall = { x: x, y: y, w: s, h: s, name: MALLS[mallN++ % MALLS.length] };
          ['N', 'S', 'W', 'E'].forEach((sd) => {
            const hs = { x: x, y: y, w: s, h: s, side: sd, roof: '#9aa0ad', b: b, mall: true };
            hs.cx = x + s / 2; hs.cy = y + s / 2;
            if (sd === 'N') { hs.dx = hs.cx; hs.dy = y; hs.zx = hs.cx; hs.zy = by - 48; }
            else if (sd === 'S') { hs.dx = hs.cx; hs.dy = y + s; hs.zx = hs.cx; hs.zy = by + BLK + 48; }
            else if (sd === 'W') { hs.dx = x; hs.dy = hs.cy; hs.zx = bx - 48; hs.zy = hs.cy; }
            else { hs.dx = x + s; hs.dy = hs.cy; hs.zx = bx + BLK + 48; hs.zy = hs.cy; }
            houses.push(hs); b.hs.push(hs);
          });
          solids.push({ x: x, y: y, w: s, h: s });
        } else {
          circs.push({ x: bx + BLK / 2, y: by + BLK / 2, r: 60, kind: 'pond' });
        }
        // trees
        const nTrees = type === 'park' ? 13 : type === 'mall' ? 4 : 3;
        for (let t = 0, tries = 0; t < nTrees && tries < 80; tries++) {
          const x = rr(bx + 40, bx + BLK - 40), y = rr(by + 40, by + BLK - 40);
          let ok = true;
          for (const s of solids) if (x > s.x - 26 && x < s.x + s.w + 26 && y > s.y - 26 && y < s.y + s.h + 26) { ok = false; break; }
          if (type === 'park' && Math.hypot(x - (bx + BLK / 2), y - (by + BLK / 2)) < 100) ok = false;
          if (type === 'park' && (Math.abs(x - (bx + BLK / 2)) < 22 || Math.abs(y - (by + BLK / 2)) < 22)) ok = false;
          for (const q of b.trees) if (Math.hypot(q.x - x, q.y - y) < 46) { ok = false; break; }
          // keep door paths clear
          for (const hs of b.hs) if (Math.hypot(hs.dx - x, hs.dy - y) < 60) ok = false;
          if (!ok) continue;
          const tr = { x: x, y: y, r: 11, cr: rr(24, 32), tone: r() };
          b.trees.push(tr); circs.push({ x: x, y: y, r: 11, kind: 'tree' }); t++;
        }
        // hydrant + bins on the sidewalk
        smash.push({ type: 'hydrant', x: bx + 11, y: by + BLK - 11, vx: 0, vy: 0, rot: 0, vr: 0, hit: false, r: 8, spray: 0 });
        for (let k = 0; k < 2; k++) {
          const side = Math.floor(r() * 4), t = rr(40, BLK - 40);
          const px = side === 0 ? bx + t : side === 1 ? bx + t : side === 2 ? bx + 10 : bx + BLK - 10;
          const py = side === 0 ? by + 10 : side === 1 ? by + BLK - 10 : by + t;
          smash.push({ type: 'bin', x: px, y: py, vx: 0, vy: 0, rot: 0, vr: 0, hit: false, r: 9 });
        }
      }
    }
    // road cones (random on roads, away from the start)
    for (let k = 0; k < 46; k++) {
      let x, y, tries = 0;
      do { x = rr(40, WW - 40); y = rr(40, WH - 40); tries++; } while ((surfaceAt(x, y) !== 'road' || Math.hypot(x - XR[1], y - YR[1]) < 220) && tries < 60);
      smash.push({ type: 'cone', x: x, y: y, vx: 0, vy: 0, rot: rr(0, TAU), vr: 0, hit: false, r: 7 });
    }
    // world walls
    solids.push({ x: -400, y: -400, w: WW + 800, h: 400 + 10 }, { x: -400, y: WH - 10, w: WW + 800, h: 410 }, { x: -400, y: -400, w: 410, h: WH + 800 }, { x: WW - 10, y: -400, w: 410, h: WH + 800 });
  }
  function pick2(r, a) { return a[Math.floor(r() * a.length)]; }

  /* ------------------------------------------------------------------ */
  /* Block art (prerendered)                                              */
  /* ------------------------------------------------------------------ */
  function roundRectPath(c, x, y, w, h, rad) { PG.ui.roundRect(c, x, y, w, h, rad); }

  function renderBlocks() {
    for (const b of blocks) {
      const M = 14, SZ = BLK + M * 2;
      b.base = PG.offscreen(SZ, SZ, (c) => {
        c.translate(M - b.x, M - b.y);
        const r = PG.seeded(b.i * 7 + b.j * 31 + 3);
        // sidewalk
        c.fillStyle = 'rgba(0,0,0,0.25)'; roundRectPath(c, b.x + 2, b.y + 5, BLK, BLK, 16); c.fill();
        c.fillStyle = '#d4cfc2'; roundRectPath(c, b.x, b.y, BLK, BLK, 16); c.fill();
        c.strokeStyle = '#a8a396'; c.lineWidth = 3; c.stroke();
        c.strokeStyle = 'rgba(120,115,100,0.35)'; c.lineWidth = 1;
        for (let t = 38; t < BLK - 10; t += 38) { c.beginPath(); c.moveTo(b.x + t, b.y + 2); c.lineTo(b.x + t, b.y + WALK - 2); c.moveTo(b.x + t, b.y + BLK - WALK + 2); c.lineTo(b.x + t, b.y + BLK - 2); c.moveTo(b.x + 2, b.y + t); c.lineTo(b.x + WALK - 2, b.y + t); c.moveTo(b.x + BLK - WALK + 2, b.y + t); c.lineTo(b.x + BLK - 2, b.y + t); c.stroke(); }
        // lawn
        const g = b.type === 'park' ? '#68b96a' : b.type === 'mall' ? '#8ccd7a' : '#82c96d';
        c.fillStyle = g; roundRectPath(c, b.x + WALK, b.y + WALK, BLK - WALK * 2, BLK - WALK * 2, 10); c.fill();
        c.strokeStyle = 'rgba(30,90,40,0.35)'; c.lineWidth = 2; c.stroke();
        for (let k = 0; k < 140; k++) { c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(20,80,30,0.12)'; c.fillRect(b.x + 30 + r() * (BLK - 60), b.y + 30 + r() * (BLK - 60), 2 + r() * 3, 2 + r() * 3); }
        const fl = ['#ffd6e0', '#fff3a8', '#ffffff', '#ffb5a7'];
        for (let k = 0; k < 26; k++) { c.fillStyle = fl[Math.floor(r() * fl.length)]; c.beginPath(); c.arc(b.x + 30 + r() * (BLK - 60), b.y + 30 + r() * (BLK - 60), 2.2, 0, TAU); c.fill(); }
        if (b.type === 'park') drawParkBase(c, b);
        // door paths + houses
        for (const hs of b.hs) {
          if (hs.mall) continue;
          const px = hs.side === 'N' || hs.side === 'S' ? hs.dx - 9 : 0, py = hs.side === 'W' || hs.side === 'E' ? hs.dy - 9 : 0;
          c.fillStyle = '#e8d9b5';
          if (hs.side === 'N') c.fillRect(px, b.y + WALK - 2, 18, hs.dy - (b.y + WALK) + 2);
          if (hs.side === 'S') c.fillRect(px, hs.dy, 18, b.y + BLK - WALK + 2 - hs.dy);
          if (hs.side === 'W') c.fillRect(b.x + WALK - 2, py, hs.dx - (b.x + WALK) + 2, 18);
          if (hs.side === 'E') c.fillRect(hs.dx, py, b.x + BLK - WALK + 2 - hs.dx, 18);
        }
        for (const hs of b.hs) { if (hs.mall) drawMall(c, b); else drawHouse(c, hs, r); }
      }, 1.5);
      b.top = PG.offscreen(SZ, SZ, (c) => {
        c.translate(M - b.x, M - b.y);
        for (const t of b.trees) {
          c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.arc(t.x + 7, t.y + 9, t.cr, 0, TAU); c.fill();
          c.fillStyle = PG.mix('#3f9b4f', '#2f7d45', t.tone); c.beginPath(); c.arc(t.x, t.y, t.cr, 0, TAU); c.fill();
          c.fillStyle = PG.mix('#5cc067', '#4aa95b', t.tone); c.beginPath(); c.arc(t.x - t.cr * 0.18, t.y - t.cr * 0.2, t.cr * 0.72, 0, TAU); c.fill();
          c.fillStyle = 'rgba(255,255,255,0.18)'; c.beginPath(); c.arc(t.x - t.cr * 0.3, t.y - t.cr * 0.35, t.cr * 0.34, 0, TAU); c.fill();
        }
      }, 1.5);
    }
  }

  function drawParkBase(c, b) {
    const cx = b.x + BLK / 2, cy = b.y + BLK / 2;
    c.fillStyle = '#e8d9b5';
    c.fillRect(cx - 17, b.y + WALK, 34, BLK - WALK * 2);
    c.fillRect(b.x + WALK, cy - 17, BLK - WALK * 2, 34);
    c.fillStyle = '#d7c79c'; c.beginPath(); c.arc(cx, cy, 82, 0, TAU); c.fill();
    c.fillStyle = '#a7a79e'; c.beginPath(); c.arc(cx, cy, 68, 0, TAU); c.fill();
    c.fillStyle = '#4aa8de'; c.beginPath(); c.arc(cx, cy, 61, 0, TAU); c.fill();
    c.fillStyle = '#72c4f0'; c.beginPath(); c.arc(cx - 8, cy - 8, 44, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 2;
    for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(cx, cy, 20 + k * 14, 0.3 + k, 1.3 + k); c.stroke(); }
    c.fillStyle = '#4ea35a';
    [[-30, 18], [26, -26], [10, 34]].forEach((p) => { c.beginPath(); c.arc(cx + p[0], cy + p[1], 7, 0.4, TAU - 0.4); c.lineTo(cx + p[0], cy + p[1]); c.fill(); });
    // fountain + duck
    c.fillStyle = '#c8c8c0'; c.beginPath(); c.arc(cx, cy, 13, 0, TAU); c.fill();
    c.fillStyle = '#8fd6ff'; c.beginPath(); c.arc(cx, cy, 8, 0, TAU); c.fill();
    c.fillStyle = '#ffe14d'; c.beginPath(); c.arc(cx + 30, cy - 10, 6, 0, TAU); c.fill();
    c.fillStyle = '#ff9f1c'; c.fillRect(cx + 35, cy - 12, 6, 3);
    // benches
    c.fillStyle = '#8a5a3a';
    [[cx - 58, cy - 38, 30, 9], [cx + 30, cy + 38, 30, 9], [cx - 38, cy + 58, 9, 30], [cx + 40, cy - 90, 9, 30]].forEach((q) => c.fillRect(q[0], q[1], q[2], q[3]));
  }

  function drawMall(c, b) {
    const m = b.mall;
    c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(m.x + 8, m.y + 10, m.w, m.h);
    c.fillStyle = '#6b7080'; roundRectPath(c, m.x, m.y, m.w, m.h, 6); c.fill();
    c.fillStyle = '#a7adbb'; roundRectPath(c, m.x + 6, m.y + 6, m.w - 12, m.h - 12, 4); c.fill();
    c.fillStyle = '#bcc2cf'; c.fillRect(m.x + 12, m.y + 12, m.w - 24, m.h - 24);
    c.strokeStyle = 'rgba(90,96,110,0.35)'; c.lineWidth = 2;
    for (let k = 1; k < 6; k++) { c.beginPath(); c.moveTo(m.x + 12, m.y + 12 + k * (m.h - 24) / 6); c.lineTo(m.x + m.w - 12, m.y + 12 + k * (m.h - 24) / 6); c.stroke(); }
    c.fillStyle = '#9fd8f2';
    for (let a = 0; a < 3; a++) for (let q = 0; q < 2; q++) { c.fillRect(m.x + 40 + a * 76, m.y + 34 + q * 190, 44, 30); c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(m.x + 42 + a * 76, m.y + 36 + q * 190, 18, 5); c.fillStyle = '#9fd8f2'; }
    c.fillStyle = '#8b90a0'; [[m.x + 30, m.y + 120], [m.x + m.w - 70, m.y + 118], [m.x + 30, m.y + 160]].forEach((p) => { c.fillRect(p[0], p[1], 36, 26); c.strokeStyle = '#6d7282'; c.strokeRect(p[0], p[1], 36, 26); c.beginPath(); c.arc(p[0] + 18, p[1] + 13, 9, 0, TAU); c.stroke(); });
    c.save(); c.translate(m.x + m.w / 2, m.y + m.h / 2 + 4);
    PG.ui.text(c, m.name, 0, 0, { size: 34, color: '#ffd23f', stroke: '#7a1f3d', strokeWidth: 8 });
    c.restore();
    // doors on all 4 sides
    c.fillStyle = '#3d4a63';
    c.fillRect(m.x + m.w / 2 - 22, m.y - 3, 44, 7); c.fillRect(m.x + m.w / 2 - 22, m.y + m.h - 4, 44, 7);
    c.fillRect(m.x - 3, m.y + m.h / 2 - 22, 7, 44); c.fillRect(m.x + m.w - 4, m.y + m.h / 2 - 22, 7, 44);
  }

  function drawHouse(c, hs, r) {
    c.fillStyle = 'rgba(0,0,0,0.27)'; c.fillRect(hs.x + 7, hs.y + 9, hs.w, hs.h);
    c.fillStyle = PG.shade(hs.roof, -0.38); roundRectPath(c, hs.x, hs.y, hs.w, hs.h, 4); c.fill();
    c.fillStyle = hs.roof; roundRectPath(c, hs.x + 4, hs.y + 4, hs.w - 8, hs.h - 8, 3); c.fill();
    const horiz = hs.w >= hs.h;
    c.fillStyle = PG.shade(hs.roof, 0.14);
    if (horiz) c.fillRect(hs.x + 4, hs.y + 4, hs.w - 8, (hs.h - 8) / 2); else c.fillRect(hs.x + 4, hs.y + 4, (hs.w - 8) / 2, hs.h - 8);
    c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = 1;
    if (horiz) { for (let y = hs.y + 12; y < hs.y + hs.h - 6; y += 8) { c.beginPath(); c.moveTo(hs.x + 5, y); c.lineTo(hs.x + hs.w - 5, y); c.stroke(); } }
    else { for (let x = hs.x + 12; x < hs.x + hs.w - 6; x += 8) { c.beginPath(); c.moveTo(x, hs.y + 5); c.lineTo(x, hs.y + hs.h - 5); c.stroke(); } }
    c.strokeStyle = PG.shade(hs.roof, -0.45); c.lineWidth = 3;
    c.beginPath();
    if (horiz) { c.moveTo(hs.x + 4, hs.cy); c.lineTo(hs.x + hs.w - 4, hs.cy); } else { c.moveTo(hs.cx, hs.y + 4); c.lineTo(hs.cx, hs.y + hs.h - 4); }
    c.stroke();
    // chimney
    c.fillStyle = '#7b4a38'; const chx = hs.x + hs.w * (0.15 + 0.2 * r()), chy = hs.y + hs.h * (0.18 + 0.2 * r());
    c.fillRect(chx, chy, 13, 13); c.fillStyle = '#2b1d18'; c.fillRect(chx + 3, chy + 3, 7, 7);
    // awning for shop rows
    if (hs.unit) {
      const stripes = 7, sw = hs.w / stripes;
      for (let k = 0; k < stripes; k++) {
        c.fillStyle = k % 2 ? '#ffffff' : '#ff6b6b';
        if (hs.side === 'N') c.fillRect(hs.x + k * sw, hs.y + hs.h - 2, sw, 14); else c.fillRect(hs.x + k * sw, hs.y - 12, sw, 14);
      }
    }
    // door + mat
    c.fillStyle = '#5a3a28';
    if (hs.side === 'N') c.fillRect(hs.dx - 9, hs.dy - 4, 18, 6);
    if (hs.side === 'S') c.fillRect(hs.dx - 9, hs.dy - 2, 18, 6);
    if (hs.side === 'W') c.fillRect(hs.dx - 4, hs.dy - 9, 6, 18);
    if (hs.side === 'E') c.fillRect(hs.dx - 2, hs.dy - 9, 6, 18);
    c.fillStyle = '#d94f4f';
    if (hs.side === 'N') c.fillRect(hs.dx - 8, hs.dy - 10, 16, 6);
    if (hs.side === 'S') c.fillRect(hs.dx - 8, hs.dy + 4, 16, 6);
  }

  /* ------------------------------------------------------------------ */
  /* State                                                                */
  /* ------------------------------------------------------------------ */
  const S = { mode: 'title', t: 0, time: 0, money: 0, shown: 0, delivered: 0, day: 1, dayDel: 0, hp: 100, heat: 0, drift: null, bestDrift: 0, takedowns: 0, streak: 0, bestStreak: 0, hits: 0, banner: null, endT: 0, endWhy: '', newBest: false, shake: 0, hint: 0, orderTimer: 0, pickT: 5, snd: 0, lastTick: 99, sayT: 0, distTotal: 0, peds: 0 };
  let best = PG.save.get('grandma-best', 0);
  let P, cam = { x: XR[1], y: YR[1], z: 1.3 };
  let orders = [], traffic = [], carts = [], peds = [], pickups = [], marks = [], pies = [];
  const parts = [], wtexts = [];
  let bot = /[?&#]bot/.test(typeof location !== 'undefined' ? (location.search + location.hash) : '');
  let usePtr = false;

  function newCar(x, y, h) { return { x: x, y: y, h: h, vx: 0, vy: 0, yaw: 0, steer: 0, speed: 0, slip: 0, vf: 0, turbo: 0, nitro: 0, hand: false, flash: 0, sayT: 0, spin: 0 }; }

  function dayCfg() {
    const d = S.day;
    return { peds: Math.min(3 + 2 * d, 17), traffic: Math.min(3 + 2 * d, 12), carts: d >= 2 ? Math.min(d - 1, 3) : 0, cartSpd: 265 + d * 10, bonusMul: Math.max(0.5, 1 - 0.07 * (d - 1)), allotMul: Math.max(0.62, 1 - 0.05 * (d - 1)) };
  }

  /* ---------- particles / floating text in WORLD space ---------- */
  function burst(x, y, o) {
    const n = o.count || 8, cols = Array.isArray(o.color) ? o.color : [o.color || '#fff'];
    for (let i = 0; i < n; i++) {
      const a = o.angle !== undefined ? o.angle + rand(-1, 1) * (o.spread === undefined ? 0.5 : o.spread) : rand(0, TAU);
      const sp = rand((o.speed || 120) * 0.2, o.speed || 120);
      if (parts.length > 900) parts.shift();
      parts.push({ x: x + rand(-1, 1) * (o.radius || 0), y: y + rand(-1, 1) * (o.radius || 0), vx: Math.cos(a) * sp + (o.vx || 0), vy: Math.sin(a) * sp + (o.vy || 0), t: 0, max: rand(0.6, 1.2) * (o.life || 0.6), s0: o.size || 4, s1: o.grow !== undefined ? o.grow : (o.size || 4) * 0.3, color: pick(cols), drag: o.drag === undefined ? 2.5 : o.drag, a0: o.alpha === undefined ? 1 : o.alpha, sq: !!o.square });
    }
  }
  function wtext(x, y, str, o) {
    o = o || {};
    wtexts.push({ x: x, y: y, str: str, t: 0, max: o.life || 1.1, vy: o.vy === undefined ? -45 : o.vy, color: o.color || '#fff', size: o.size || 22, stroke: o.stroke || '#26233a' });
    if (wtexts.length > 40) wtexts.shift();
  }
  function say(x, y, str, color) { wtext(x, y, str, { size: 17, color: color || '#fff7d6', stroke: '#4a2c3b', life: 1.5, vy: -28 }); }
  function shake(m) { fx.shake(m); }

  /* ------------------------------------------------------------------ */
  /* Setup                                                                */
  /* ------------------------------------------------------------------ */
  function reset() {
    P = newCar(XR[1] - 150, YR[1] + 28, 0);
    Object.assign(S, { time: 50, money: 0, shown: 0, delivered: 0, day: 1, dayDel: 0, hp: 100, heat: 0, drift: null, bestDrift: 0, takedowns: 0, streak: 0, bestStreak: 0, hits: 0, banner: null, endT: 0, hint: 0, orderTimer: 0, pickT: 4, lastTick: 99, sayT: 3, distTotal: 0, peds: 0, newBest: false });
    const m = /[#&]day=(\d+)/.exec(typeof location !== 'undefined' ? location.hash : '');
    if (m) S.day = clamp(parseInt(m[1], 10), 1, 12);
    orders = []; traffic = []; carts = []; peds = []; pickups = []; marks = []; pies = [];
    parts.length = 0; wtexts.length = 0;
    for (const s of smash) { s.hit = false; s.vx = s.vy = 0; s.spray = 0; if (s.ox === undefined) { s.ox = s.x; s.oy = s.y; s.orot = s.rot; } s.x = s.ox; s.y = s.oy; s.rot = s.orot; s.vr = 0; }
    const cfg = dayCfg();
    for (let k = 0; k < cfg.traffic; k++) spawnTraffic(true);
    for (let k = 0; k < 9; k++) spawnSidePed();
    for (let k = 0; k < cfg.peds; k++) spawnRoadPed(true);
    spawnOrder();
  }

  /* ---------- orders ---------- */
  function spawnOrder() {
    const cfg = dayCfg();
    const lo = 520, hi = 1500 + S.day * 150;
    let cand = houses.filter((h) => { const d = Math.hypot(h.zx - P.x, h.zy - P.y); return d > lo && d < hi && !orders.some((o) => o.house === h); });
    if (!cand.length) cand = houses.filter((h) => Math.hypot(h.zx - P.x, h.zy - P.y) > 300);
    const h = pick(cand);
    const d = Math.hypot(h.zx - P.x, h.zy - P.y);
    const allot = (8 + d / 78) * cfg.allotMul;
    orders.push({ house: h, x: h.zx, y: h.zy, t: 0, allot: allot, name: pick(NAMES), food: pick(FOODS), pulse: 0, dist: d });
    audio.sfx('chime', 12);
  }

  /* ---------- traffic ---------- */
  const CAR_COLS = ['#d9c7a3', '#9db4c0', '#c08497', '#b8c0a0', '#e0b97a', '#a39bb8', '#e8e1d0'];
  function spawnTraffic(initial) {
    let ni, nj, tries = 0, x, y;
    do {
      ni = Math.floor(rand(0, NX + 1)); nj = Math.floor(rand(0, NY + 1));
      x = XR[ni]; y = YR[nj]; tries++;
    } while (tries < 30 && (initial ? Math.hypot(x - P.x, y - P.y) < 350 : (Math.hypot(x - P.x, y - P.y) < 750 || Math.hypot(x - P.x, y - P.y) > 1300)));
    const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter((d) => ni + d[0] >= 0 && ni + d[0] <= NX && nj + d[1] >= 0 && nj + d[1] <= NY);
    const d = pick(opts);
    const t = { x: x - d[0] * 90, y: y - d[1] * 90, h: Math.atan2(d[1], d[0]), spd: rand(95, 135), cur: 0, ni: ni, nj: nj, pi: ni - d[0], pj: nj - d[1], col: pick(CAR_COLS), kx: 0, ky: 0, hold: 0, honk: 0, vx: 0, vy: 0 };
    t.pi = ni; t.pj = nj;
    // approach node from one step back
    t.ni = clamp(ni + d[0], 0, NX); t.nj = clamp(nj + d[1], 0, NY);
    t.pi = ni; t.pj = nj;
    t.x = x; t.y = y; t.h = Math.atan2(t.nj - t.pj, t.ni - t.pi);
    const rx = -Math.sin(t.h), ry = Math.cos(t.h);
    t.x += rx * 28; t.y += ry * 28;
    traffic.push(t);
  }
  function laneTarget(v) {
    const dx = XR[v.ni] - XR[v.pi], dy = YR[v.nj] - YR[v.pj], l = Math.hypot(dx, dy) || 1;
    return { x: XR[v.ni] + (-dy / l) * 28, y: YR[v.nj] + (dx / l) * 28 };
  }
  function updateTraffic(v, dt) {
    const tg = laneTarget(v);
    if (Math.hypot(tg.x - v.x, tg.y - v.y) < 58) {
      const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter((d) => { const a = v.ni + d[0], b = v.nj + d[1]; return a >= 0 && b >= 0 && a <= NX && b <= NY && !(a === v.pi && b === v.pj); });
      const d = opts.length ? pick(opts) : [v.pi - v.ni, v.pj - v.nj];
      v.pi = v.ni; v.pj = v.nj; v.ni += d[0]; v.nj += d[1];
    }
    const t2 = laneTarget(v);
    const want = Math.atan2(t2.y - v.y, t2.x - v.x), diff = wrap(want - v.h);
    v.h += clamp(diff, -2.6 * dt, 2.6 * dt);
    let target = v.spd * (1 - 0.4 * Math.min(1, Math.abs(diff)));
    // yield to the player
    const dx = P.x - v.x, dy = P.y - v.y, ahead = dx * Math.cos(v.h) + dy * Math.sin(v.h);
    if (ahead > 0 && ahead < 100 && Math.abs(-dx * Math.sin(v.h) + dy * Math.cos(v.h)) < 30) { target = 0; if (v.honk <= 0) { v.honk = 2.5; if (Math.hypot(dx, dy) < 420) audio.sfx('honk', rand(0.9, 1.15)); wtext(v.x, v.y - 18, 'HONK!', { size: 18, color: '#ffe066', life: 0.8 }); } }
    if (v.hold > 0) { v.hold -= dt; target = 0; }
    v.honk -= dt;
    v.cur = PG.approach(v.cur, target, 260 * dt);
    v.vx = Math.cos(v.h) * v.cur + v.kx; v.vy = Math.sin(v.h) * v.cur + v.ky;
    v.x += v.vx * dt; v.y += v.vy * dt;
    v.kx *= Math.exp(-3 * dt); v.ky *= Math.exp(-3 * dt);
  }

  /* ---------- pedestrians ---------- */
  const PED_COL = ['#e63946', '#457b9d', '#f4a261', '#2a9d8f', '#9b5de5', '#f15bb5', '#8ac926'];
  function spawnSidePed() {
    const b = pick(blocks.filter((q) => q.type !== 'park' || true));
    peds.push({ kind: 'side', b: b, s: rand(0, 4 * (BLK - 22)), dir: pick([1, -1]), x: 0, y: 0, vx: 0, vy: 0, st: 'walk', col: pick(PED_COL), t: 0, cane: Math.random() < 0.5, hair: pick(['#e8e8f0', '#8d99ae', '#3d2c2c', '#f1c27d']), miss: false, ph: rand(0, 6) });
    sidePos(peds[peds.length - 1]);
  }
  function sidePos(p) {
    const L = BLK - 22, o = 11, b = p.b;
    let s = ((p.s % (4 * L)) + 4 * L) % (4 * L);
    const k = Math.floor(s / L), u = s - k * L;
    if (k === 0) { p.x = b.x + o + u; p.y = b.y + o; } else if (k === 1) { p.x = b.x + o + L; p.y = b.y + o + u; } else if (k === 2) { p.x = b.x + o + L - u; p.y = b.y + o + L; } else { p.x = b.x + o; p.y = b.y + o + L - u; }
  }
  function spawnRoadPed(initial) {
    for (let tries = 0; tries < 40; tries++) {
      const x = rand(60, WW - 60), y = rand(60, WH - 60), d = Math.hypot(x - P.x, y - P.y);
      if (initial ? d < 400 : (d < 380 || d > 950)) continue;
      // vertical road band?
      let vi = -1, hj = -1;
      for (let i = 0; i <= NX; i++) if (Math.abs(x - XR[i]) < 60) vi = i;
      for (let j = 0; j <= NY; j++) if (Math.abs(y - YR[j]) < 60) hj = j;
      if ((vi >= 0) === (hj >= 0)) continue; // intersection or block
      const vert = vi >= 0, sp = rand(32, 50);
      const p = { kind: 'road', x: x, y: y, vx: 0, vy: 0, st: 'walk', col: pick(PED_COL), t: 0, cane: Math.random() < 0.5, hair: pick(['#e8e8f0', '#8d99ae', '#3d2c2c', '#f1c27d']), miss: false, ph: rand(0, 6), vert: vert, sp: sp, dir: pick([1, -1]), panic: 0 };
      if (vert) { p.x = XR[vi] - 58 * p.dir; p.y = y; p.vx = sp * p.dir; p.vy = 0; p.end = XR[vi] + 58 * p.dir; } else { p.y = YR[hj] - 58 * p.dir; p.x = x; p.vy = sp * p.dir; p.vx = 0; p.end = YR[hj] + 58 * p.dir; }
      peds.push(p); return;
    }
  }

  /* ---------- enemies: Neighborhood Watch golf carts ---------- */
  const NAMES_WATCH = ['Barb', 'Gary', 'Doug', 'Karen', 'Chad', 'Marge'];
  function spawnCart() {
    let x, y, tries = 0;
    do { const i = Math.floor(rand(0, NX + 1)), j = Math.floor(rand(0, NY + 1)); x = XR[i]; y = YR[j]; tries++; } while (tries < 40 && (Math.hypot(x - P.x, y - P.y) < 650 || Math.hypot(x - P.x, y - P.y) > 1250));
    const c = { x: x, y: y, h: Math.atan2(P.y - y, P.x - x), cur: 0, hp: 2, st: 'chase', t: 0, stun: 0, kx: 0, ky: 0, vx: 0, vy: 0, spin: 0, name: pick(NAMES_WATCH), path: [], pathT: 0, lineT: rand(0, 3), beacon: rand(0, 6), sayT: rand(2, 5) };
    carts.push(c);
  }
  function updateCart(c, dt) {
    c.beacon += dt; c.sayT -= dt;
    if (c.st === 'wreck') {
      c.t += dt; c.spin *= Math.exp(-1.2 * dt); c.h += c.spin * dt;
      c.x += c.kx * dt; c.y += c.ky * dt; c.kx *= Math.exp(-1.6 * dt); c.ky *= Math.exp(-1.6 * dt);
      c.vx = c.kx; c.vy = c.ky; c.cur = 0;
      if (Math.random() < 0.3) burst(c.x, c.y, { count: 1, color: '#555', size: 9, grow: 18, speed: 20, life: 0.8, alpha: 0.6 });
      return;
    }
    const cfg = dayCfg();
    const dxp = P.x - c.x, dyp = P.y - c.y, dp = Math.hypot(dxp, dyp);
    let tx, ty;
    c.pathT -= dt;
    if (dp < 300 && lineClear(c.x, c.y, P.x, P.y, 12)) { tx = P.x + P.vx * 0.25; ty = P.y + P.vy * 0.25; }
    else {
      if (c.pathT <= 0) { c.path = route(c.x, c.y, P.x, P.y); c.pathT = 0.6; }
      const w = c.path.length ? c.path[0] : { x: P.x, y: P.y };
      if (c.path.length && Math.hypot(w.x - c.x, w.y - c.y) < 70) c.path.shift();
      const w2 = c.path.length ? c.path[0] : { x: P.x, y: P.y };
      tx = w2.x; ty = w2.y;
    }
    const want = Math.atan2(ty - c.y, tx - c.x), diff = wrap(want - c.h);
    // feelers: steer away from solids
    let avoid = 0;
    for (const a of [-0.5, 0.5]) { const fx_ = c.x + Math.cos(c.h + a) * 44, fy_ = c.y + Math.sin(c.h + a) * 44; if (pointSolid(fx_, fy_, 10)) avoid -= a; }
    if (c.stun > 0) { c.stun -= dt; }
    else c.h += clamp(diff, -2.5 * dt, 2.5 * dt) + avoid * 2.8 * dt;
    const spd = cfg.cartSpd * (1 - 0.45 * Math.min(1, Math.abs(diff) / 1.5)) * (c.stun > 0 ? 0 : 1);
    c.cur = PG.approach(c.cur, spd, 330 * dt);
    if (pointSolid(c.x + Math.cos(c.h) * 22, c.y + Math.sin(c.h) * 22, 9)) c.cur *= 0.9;
    c.vx = Math.cos(c.h) * c.cur + c.kx; c.vy = Math.sin(c.h) * c.cur + c.ky;
    c.x += c.vx * dt; c.y += c.vy * dt;
    c.kx *= Math.exp(-4 * dt); c.ky *= Math.exp(-4 * dt);
    hardPush(c, 13);
    if (c.sayT <= 0 && dp < 260) { c.sayT = rand(4, 8); say(c.x, c.y - 26, pick(CART_LINES), '#fff2a8'); }
    if (dp > 1600) { c.st = 'gone'; }
  }
  function hardPush(v, r) {
    for (let k = 0; k < solids.length; k++) {
      const s = solids[k];
      if (v.x < s.x - r || v.x > s.x + s.w + r || v.y < s.y - r || v.y > s.y + s.h + r) continue;
      const cx = clamp(v.x, s.x, s.x + s.w), cy = clamp(v.y, s.y, s.y + s.h);
      let dx = v.x - cx, dy = v.y - cy, d = Math.hypot(dx, dy);
      if (d < 0.001) { const l = v.x - s.x, rr = s.x + s.w - v.x, t = v.y - s.y, bt = s.y + s.h - v.y, m = Math.min(l, rr, t, bt); if (m === l) { dx = -1; dy = 0; } else if (m === rr) { dx = 1; dy = 0; } else if (m === t) { dx = 0; dy = -1; } else { dx = 0; dy = 1; } d = 0; }
      else { dx /= d; dy /= d; }
      if (d < r) { v.x += dx * (r - d); v.y += dy * (r - d); if (v.cur) v.cur *= 0.96; }
    }
    for (let k = 0; k < circs.length; k++) {
      const c = circs[k], dx = v.x - c.x, dy = v.y - c.y, d = Math.hypot(dx, dy), rr = r + c.r;
      if (d < rr && d > 0.001) { v.x += dx / d * (rr - d); v.y += dy / d * (rr - d); }
    }
  }

  /* ---------- pickups ---------- */
  function spawnPickup() {
    const wr = 30 + (S.hp < 60 ? 45 : 0);
    const roll = rand(0, 40 + 28 + wr);
    const type = roll < 40 ? 'tea' : roll < 68 ? 'clock' : 'wrench';
    for (let tries = 0; tries < 40; tries++) {
      const x = rand(80, WW - 80), y = rand(80, WH - 80), d = Math.hypot(x - P.x, y - P.y);
      if (d < 260 || d > 1300 || surfaceAt(x, y) !== 'road') continue;
      let onI = false;
      for (let i = 0; i <= NX; i++) for (let j = 0; j <= NY; j++) if (Math.abs(x - XR[i]) < 45 && Math.abs(y - YR[j]) < 45) onI = true;
      if (onI) continue;
      pickups.push({ type: type, x: x, y: y, t: 0, life: 26 });
      return;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Car physics                                                          */
  /* ------------------------------------------------------------------ */
  function stepCar(p, ctl, dt) {
    const lawn = surfaceAt(p.x, p.y) === 'lawn';
    p.top = TOP * (p.nitro > 0 ? 1.3 : 1) * (p.turbo > 0 ? 1.18 : 1) * (lawn ? 0.62 : 1);
    let fxv = Math.cos(p.h), fyv = Math.sin(p.h);
    let vf = p.vx * fxv + p.vy * fyv;
    const spd0 = Math.hypot(p.vx, p.vy), sf = clamp(spd0 / 150, 0, 1);
    let yaw = ctl.steer * TURN * sf * (vf >= -5 || spd0 > 120 ? 1 : -1) * (1 - 0.3 * clamp(spd0 / p.top, 0, 1));
    if (ctl.hand && spd0 > 120) yaw *= 1.5;
    p.yaw = PG.damp(p.yaw, yaw, 14, dt);
    p.h += p.yaw * dt;
    p.steer = PG.damp(p.steer, ctl.steer, 16, dt);
    fxv = Math.cos(p.h); fyv = Math.sin(p.h);
    vf = p.vx * fxv + p.vy * fyv;
    let vl = -p.vx * fyv + p.vy * fxv;
    const boost = (p.turbo > 0 || p.nitro > 0) ? 1.7 : 1;
    if (ctl.gas) vf += ACC * boost * (1 - clamp(vf / p.top, 0, 1) * 0.85) * dt;
    else vf -= Math.sign(vf) * Math.min(Math.abs(vf), 150 * dt);
    if (vf > p.top) vf -= (vf - p.top) * Math.min(1, 1.5 * dt);
    if (ctl.brake) { if (vf > 15) vf = Math.max(0, vf - 900 * dt); else vf = Math.max(-150, vf - 320 * dt); }
    let grip = lawn ? 4 : 7.5;
    p.hand = !!ctl.hand;
    if (ctl.hand) {
      if (Math.hypot(vf, vl) > 120) { grip = 1.0; vf *= Math.exp(-0.35 * dt); } else { vf = Math.max(0, vf - 600 * dt); }
    }
    const vl0 = vl; vl *= Math.exp(-grip * dt);
    if (!lawn) vf += Math.abs(vl0 - vl) * (ctl.hand ? 0.55 : 0.2);
    if (lawn) vf *= Math.exp(-0.7 * dt);
    p.vx = fxv * vf - fyv * vl; p.vy = fyv * vf + fxv * vl;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vf = vf; p.slip = Math.abs(vl); p.speed = Math.hypot(p.vx, p.vy);
  }

  function hurtPlayer(dmg, why) {
    if (S.mode !== 'play') return;
    S.hp -= dmg; P.flash = 0.25;
    if (S.hp <= 0) { S.hp = 0; endShift('wreck'); }
  }
  function loseDrift(msg) {
    if (S.drift && S.drift.t > 0.4) say(P.x, P.y - 34, msg || 'SPUN OUT!', '#ff9aa2');
    S.drift = null;
  }

  function collidePlayer() {
    const f = [Math.cos(P.h), Math.sin(P.h)];
    let worst = 0, wn = null;
    for (const off of [-15, 0, 15]) {
      const cx = P.x + f[0] * off, cy = P.y + f[1] * off;
      for (let k = 0; k < solids.length; k++) {
        const s = solids[k];
        if (cx < s.x - CAR_R || cx > s.x + s.w + CAR_R || cy < s.y - CAR_R || cy > s.y + s.h + CAR_R) continue;
        const px = clamp(cx, s.x, s.x + s.w), py = clamp(cy, s.y, s.y + s.h);
        let dx = cx - px, dy = cy - py, d = Math.hypot(dx, dy);
        if (d < 0.001) { const l = cx - s.x, r = s.x + s.w - cx, t = cy - s.y, b = s.y + s.h - cy, m = Math.min(l, r, t, b); dx = m === l ? -1 : m === r ? 1 : 0; dy = m === t ? -1 : m === b ? 1 : 0; d = 0; } else { dx /= d; dy /= d; }
        if (d < CAR_R) { P.x += dx * (CAR_R - d); P.y += dy * (CAR_R - d); const vn = P.vx * dx + P.vy * dy; if (vn < 0 && -vn > worst) { worst = -vn; wn = [dx, dy, off]; } }
      }
      for (let k = 0; k < circs.length; k++) {
        const c = circs[k], dx0 = cx - c.x, dy0 = cy - c.y, d = Math.hypot(dx0, dy0), rr = CAR_R + c.r;
        if (d < rr && d > 0.001) { const dx = dx0 / d, dy = dy0 / d; P.x += dx * (rr - d); P.y += dy * (rr - d); const vn = P.vx * dx + P.vy * dy; if (vn < 0 && -vn > worst) { worst = -vn; wn = [dx, dy, off]; } }
      }
    }
    if (wn) {
      const vn = P.vx * wn[0] + P.vy * wn[1];
      if (vn < 0) {
        P.vx -= (1.3) * vn * wn[0]; P.vy -= 1.3 * vn * wn[1];
        const tx = -wn[1], ty = wn[0], vt = P.vx * tx + P.vy * ty;
        P.vx -= tx * vt * 0.07; P.vy -= ty * vt * 0.07;
        const cr = f[0] * wn[1] - f[1] * wn[0];
        P.h += clamp(cr * Math.min(worst, 400) * 0.0012, -0.3, 0.3);
        if (worst > 70) crashFx(P.x - wn[0] * 12, P.y - wn[1] * 12, worst, wn);
      }
    }
  }
  function crashFx(x, y, impact, n) {
    burst(x, y, { count: 6 + Math.min(14, impact / 30), color: ['#ffd166', '#ffffff', '#ff9f1c'], speed: 220, life: 0.35, size: 3, angle: Math.atan2(n[1], n[0]), spread: 1.1, drag: 3 });
    if (impact > 110) {
      const dmg = (impact - 120) * 0.05;
      hurtPlayer(dmg, 'wall'); S.hits++;
      shake(clamp(impact * 0.025, 2, 11)); audio.sfx('thud', clamp(1.3 - impact / 700, 0.6, 1.2));
      if (impact > 250) game.hitstop(0.05);
      loseDrift('SPUN OUT!');
      if (P.sayT <= 0) { P.sayT = 3; say(P.x, P.y - 30, pick(GRANNY.slice(3, 6))); }
    } else audio.sfx('tick', 0.6);
  }

  /* contact between player and another vehicle */
  function bumpVehicle(o, mass, kind) {
    const dx = P.x - o.x, dy = P.y - o.y, d = Math.hypot(dx, dy);
    if (d > 31 || d < 0.01) return false;
    // finer test with three circles of the player vs two of the other
    let hit = false;
    const f = [Math.cos(P.h), Math.sin(P.h)], g = [Math.cos(o.h), Math.sin(o.h)];
    for (const a of [-15, 0, 15]) for (const b of [-9, 9]) {
      if (Math.hypot(P.x + f[0] * a - o.x - g[0] * b, P.y + f[1] * a - o.y - g[1] * b) < CAR_R + 11) hit = true;
    }
    if (!hit) return false;
    const nx = dx / d, ny = dy / d;
    const ov = (o.vx || 0), oy = (o.vy || 0);
    const vn = (P.vx - ov) * nx + (P.vy - oy) * ny;
    const push = Math.max(0, 31 - d);
    P.x += nx * push * 0.6; P.y += ny * push * 0.6; o.x -= nx * push * 0.4; o.y -= ny * push * 0.4;
    if (vn < 0) {
      const J = -(1.35) * vn / (1 + 1 / mass);
      P.vx += nx * J; P.vy += ny * J;
      o.kx = (o.kx || 0) - nx * J / mass; o.ky = (o.ky || 0) - ny * J / mass;
      return -vn;
    }
    return 0;
  }

  /* ------------------------------------------------------------------ */
  /* Controls                                                             */
  /* ------------------------------------------------------------------ */
  function humanCtl() {
    const ctl = { steer: input.axisX(), gas: input.down('ArrowUp', 'KeyW'), brake: input.down('ArrowDown', 'KeyS'), hand: input.down('Space', 'ShiftLeft', 'ShiftRight') };
    const ptr = input.pointer;
    if (ctl.steer || ctl.gas || ctl.brake || ctl.hand) usePtr = false;
    else if (ptr.down) usePtr = true;
    if (usePtr && ptr.down) {
      const sx = W / 2 + (P.x - cam.x) * cam.z, sy = H / 2 + (P.y - cam.y) * cam.z;
      const dx = ptr.x - sx, dy = ptr.y - sy, d = Math.hypot(dx, dy);
      if (d < 46) { ctl.brake = true; } else {
        const diff = wrap(Math.atan2(dy, dx) - P.h);
        ctl.steer = clamp(diff * 2.4, -1, 1); ctl.gas = true;
        ctl.hand = Math.abs(diff) > 0.95 && P.speed > 240;
      }
    }
    return ctl;
  }
  function autopilot(tx, ty, ctl) {
    const diff = wrap(Math.atan2(ty - P.y, tx - P.x) - P.h);
    ctl.steer = clamp(diff * 2.6, -1, 1); ctl.gas = true;
    ctl.brake = P.speed > 330 && Math.abs(diff) > 1.5;
    ctl.hand = Math.abs(diff) > 0.85 && P.speed > 250 && Math.abs(diff) < 2.4;
    if (ctl.hand) ctl.gas = true;
    return ctl;
  }
  let botStuck = 0, botRev = 0;
  function botCtl() {
    const ctl = { steer: 0, gas: false, brake: false, hand: false };
    const o = orders.length ? orders.reduce((a, b) => (Math.hypot(a.x - P.x, a.y - P.y) < Math.hypot(b.x - P.x, b.y - P.y) ? a : b)) : null;
    let tx = XR[1], ty = YR[1];
    if (o) {
      const d = Math.hypot(o.x - P.x, o.y - P.y);
      if (d < 420 && lineClear(P.x, P.y, o.x, o.y, 14)) { tx = o.x; ty = o.y; }
      else { const pts = route(P.x, P.y, o.x, o.y); let w = pts[0]; if (pts.length > 1 && Math.hypot(w.x - P.x, w.y - P.y) < 80) w = pts[1]; if (w && !(pts.length === 1 && Math.hypot(w.x - P.x, w.y - P.y) < 80)) { tx = w.x; ty = w.y; } else { tx = o.x; ty = o.y; } }
    }
    autopilot(tx, ty, ctl);
    if (P.speed < 28) botStuck += 1 / 60; else botStuck = 0;
    if (botStuck > 0.7) { botRev = 0.6; botStuck = 0; }
    if (botRev > 0) { botRev -= 1 / 60; ctl.gas = false; ctl.brake = true; ctl.steer = -ctl.steer; ctl.hand = false; }
    return ctl;
  }
  const loopPts = [[XR[1] + 20, YR[1] + 30], [XR[2] - 30, YR[1] + 30], [XR[2] - 30, YR[2] - 30], [XR[1] + 30, YR[2] - 30]];
  let loopI = 0;
  function titleCtl() {
    const ctl = { steer: 0, gas: true, brake: false, hand: false };
    const wp = loopPts[loopI];
    if (Math.hypot(wp[0] - P.x, wp[1] - P.y) < 130) loopI = (loopI + 1) % loopPts.length;
    const w = loopPts[loopI];
    autopilot(w[0], w[1], ctl);
    return ctl;
  }

  /* ------------------------------------------------------------------ */
  /* Gameplay update                                                      */
  /* ------------------------------------------------------------------ */
  function startGame() {
    reset();
    S.mode = 'play'; S.t = 0;
    S.banner = { text: 'DAY 1', sub: DAYS[0], t: 2.8 };
    audio.unlock(); audio.sfx('honk', 1.1); audio.music.start(SONG);
    game.report('start');
  }

  function endShift(why) {
    if (S.mode !== 'play') return;
    S.mode = 'ending'; S.endT = 0; S.endWhy = why;
    S.drift = null;
    audio.music.stop();
    if (why === 'wreck') {
      audio.sfx('explode'); shake(16); fx.flash('#ffd166', 0.6); game.hitstop(0.12);
      burst(P.x, P.y, { count: 40, color: ['#ff9f1c', '#ffd166', '#e63946', '#444'], speed: 330, life: 0.9, size: 7, drag: 2 });
      burst(P.x, P.y, { count: 14, color: ['#2b2b2b', '#555'], speed: 80, life: 1.4, size: 14, grow: 30, alpha: 0.7 });
    } else { audio.sfx('lose'); say(P.x, P.y - 30, 'The pies went cold...', '#ff9aa2'); }
  }
  function finish() {
    S.mode = 'over'; S.endT = 0;
    S.newBest = S.money > best;
    if (S.newBest) { best = S.money; PG.save.set('grandma-best', best); }
    game.report('gameover', { score: S.money, best: best, delivered: S.delivered, day: S.day });
  }

  function addMoney(v, x, y, label, color) {
    S.money = Math.max(0, S.money + v);
    wtext(x, y, (v >= 0 ? '+$' : '-$') + Math.abs(v) + (label ? ' ' + label : ''), { size: 22, color: color || (v >= 0 ? '#ffe066' : '#ff8a8a') });
  }

  function deliver(o) {
    const cfg = dayCfg();
    const f = clamp(1 - o.t / o.allot, 0, 1), hot = o.t < o.allot;
    let tip = (60 + o.dist / 12) * (0.4 + 0.6 * f);
    let label = hot ? (f > 0.6 ? 'FRESH!' : 'WARM') : 'COLD';
    if (S.drift && S.drift.t > 0.4) { tip *= 2; label = 'DRIFT-BY x2!'; }
    if (hot) S.streak++; else S.streak = 0;
    S.bestStreak = Math.max(S.bestStreak, S.streak);
    const mul = 1 + 0.1 * Math.min(Math.max(S.streak - 1, 0), 6);
    tip = Math.round(tip * mul);
    S.money += tip; S.delivered++; S.dayDel++;
    const bonus = hot ? (5 + 6 * f) * cfg.bonusMul : 2;
    S.time += bonus;
    wtext(o.x, o.y - 30, '+$' + tip, { size: 30, color: '#ffe066', life: 1.4 });
    wtext(o.x, o.y - 62, label, { size: 20, color: hot ? '#9bf6a0' : '#ff9aa2', life: 1.4 });
    wtext(P.x, P.y - 36, '+' + bonus.toFixed(0) + 's', { size: 20, color: '#8ecae6', life: 1.2 });
    if (S.streak >= 2) wtext(o.x, o.y - 88, 'HOT STREAK x' + mul.toFixed(1), { size: 18, color: '#ffb703', life: 1.4 });
    pies.push({ x0: P.x, y0: P.y, x1: o.house.dx, y1: o.house.dy, t: 0, dur: 0.5, line: hot ? pick(THANKS) : pick(COLD), name: o.name, hot: hot });
    audio.sfx('coin'); audio.sfx('chime', 8 + Math.min(S.streak, 6) * 2);
    burst(o.x, o.y, { count: 22, color: ['#ffd166', '#fff', '#ffafcc', '#bde0fe'], speed: 260, life: 0.8, size: 5, drag: 2.2 });
    orders = orders.filter((q) => q !== o);
    S.orderTimer = 0.7;
    if (S.dayDel >= 4) {
      S.dayDel = 0; S.day++;
      S.banner = { text: 'DAY ' + S.day, sub: DAYS[Math.min(S.day - 1, DAYS.length - 1)] + (S.day === 2 ? '  -  Neighborhood Watch is out!' : ''), t: 3 };
      audio.sfx('powerup');
    }
  }

  function updateDrift(dt) {
    const drifting = P.slip > 105 && P.speed > 150 && S.mode === 'play';
    if (drifting) {
      if (!S.drift) { S.drift = { t: 0, pts: 0, mult: 1, gap: 0, dir: sgn(-P.vx * Math.sin(P.h) + P.vy * Math.cos(P.h)), swt: 0 }; audio.sfx('whoosh', 0.8); }
      const d = S.drift;
      d.t += dt; d.gap = 0; d.swt -= dt;
      const m = 1 + Math.min(4, Math.floor(d.t / 0.9));
      if (m > d.mult) { d.mult = m; audio.sfx('chime', 2 + m * 3); wtext(P.x, P.y - 40, 'x' + m, { size: 26, color: '#ff9ff3', life: 0.7 }); }
      d.pts += (8 + P.slip * 0.1 + P.speed * 0.02) * d.mult * dt;
      const dir = sgn(-P.vx * Math.sin(P.h) + P.vy * Math.cos(P.h));
      if (dir !== d.dir && d.swt <= 0 && P.slip > 120) { d.dir = dir; d.swt = 0.6; d.pts += 25 * d.mult; wtext(P.x, P.y - 58, 'SWITCH!', { size: 18, color: '#a0e7ff', life: 0.8 }); }
      // smoke + marks
      if (Math.random() < 0.7) burst(P.x - Math.cos(P.h) * 18, P.y - Math.sin(P.h) * 18, { count: 1, color: ['#e8e8e8', '#cfcfcf'], size: 6, grow: 16, speed: 40, life: 0.6, alpha: 0.55 });
    } else if (S.drift) {
      const d = S.drift; d.gap += dt;
      if (d.gap > 0.3) {
        const pts = Math.round(d.pts);
        if (d.t > 0.5 && pts > 0) {
          S.money += pts; S.bestDrift = Math.max(S.bestDrift, pts);
          wtext(P.x, P.y - 44, 'DRIFT +$' + pts, { size: 20 + d.mult * 3, color: '#ff9ff3', life: 1.3 });
          if (d.t > 1.0) { P.turbo = Math.max(P.turbo, Math.min(1.5, d.t * 0.35)); audio.sfx('dash', 1.2); wtext(P.x, P.y - 70, 'TURBO!', { size: 18, color: '#ffd166', life: 0.9 }); }
          audio.sfx('coin', 1.2);
        }
        S.drift = null;
      }
    }
    if (P.slip > 70 && P.speed > 100 && (P.hand || P.slip > 105)) {
      const f = [Math.cos(P.h), Math.sin(P.h)], r = [-f[1], f[0]];
      for (const sd of [-1, 1]) {
        const x = P.x - f[0] * 15 + r[0] * 9 * sd, y = P.y - f[1] * 15 + r[1] * 9 * sd;
        if (P.lmx !== undefined) { marks.push({ x1: P['lx' + sd], y1: P['ly' + sd], x2: x, y2: y }); if (marks.length > 1400) marks.shift(); }
        P['lx' + sd] = x; P['ly' + sd] = y;
      }
      P.lmx = 1;
    } else P.lmx = undefined;
  }

  function updateSmash(dt) {
    for (const s of smash) {
      if (s.spray > 0) { s.spray -= dt; burst(s.x, s.y, { count: 3, color: ['#9bdcff', '#ffffff', '#6cc4f5'], speed: 140, life: 0.6, size: 4, drag: 1.5 }); }
      if (s.hit) {
        s.x += s.vx * dt; s.y += s.vy * dt; s.rot += s.vr * dt;
        const k = Math.exp(-2.5 * dt); s.vx *= k; s.vy *= k; s.vr *= k;
        if (pointSolid(s.x, s.y, 3)) { s.vx *= -0.4; s.vy *= -0.4; s.x -= s.vx * dt * 2; s.y -= s.vy * dt * 2; }
        continue;
      }
      const dx = s.x - P.x, dy = s.y - P.y;
      if (dx * dx + dy * dy > 34 * 34) continue;
      let touch = false;
      for (const off of [-15, 0, 15]) if (Math.hypot(P.x + Math.cos(P.h) * off - s.x, P.y + Math.sin(P.h) * off - s.y) < CAR_R + s.r) touch = true;
      if (!touch || S.mode !== 'play') continue;
      s.hit = true;
      const sp = Math.max(P.speed, 80), a = Math.atan2(P.vy, P.vx) + rand(-0.4, 0.4);
      s.vx = Math.cos(a) * sp * 1.1; s.vy = Math.sin(a) * sp * 1.1; s.vr = rand(-14, 14);
      P.vx *= 0.985; P.vy *= 0.985;
      if (s.type === 'cone') { addMoney(3, s.x, s.y - 12, '', '#ffb347'); audio.sfx('tick', rand(1.5, 2.2)); burst(s.x, s.y, { count: 4, color: '#ff8c42', size: 3, speed: 100, life: 0.3 }); }
      else if (s.type === 'mail') { addMoney(5, s.x, s.y - 12, 'MAIL CARNAGE', '#9ad1ff'); S.heat = Math.min(100, S.heat + 3); audio.sfx('hit', 1.4); burst(s.x, s.y, { count: 8, color: ['#fff', '#4d96ff', '#e63946'], size: 3, speed: 200, life: 0.5, square: true }); }
      else if (s.type === 'bin') { addMoney(4, s.x, s.y - 12, 'TRASHED', '#c0c7a0'); audio.sfx('hit', 0.8); burst(s.x, s.y, { count: 10, color: ['#e8e3c8', '#9aa', '#cbb'], size: 4, speed: 180, life: 0.8, square: true }); }
      else if (s.type === 'hydrant') { s.spray = 2.4; s.vx = s.vy = 0; s.hit = false; s.hydroDone = true; if (!s.paid) { s.paid = true; addMoney(10, s.x, s.y - 12, 'SPLASH!', '#8fd6ff'); audio.sfx('splat', 1.3); shake(4); S.heat = Math.min(100, S.heat + 2); } }
    }
  }

  function updatePickups(dt) {
    S.pickT -= dt;
    if (S.pickT <= 0 && pickups.length < 3) { spawnPickup(); S.pickT = rand(6, 10); }
    for (let i = pickups.length - 1; i >= 0; i--) {
      const q = pickups[i];
      q.t += dt;
      if (q.t > q.life) { pickups.splice(i, 1); continue; }
      if (Math.hypot(q.x - P.x, q.y - P.y) < 34) {
        pickups.splice(i, 1);
        audio.sfx('powerup');
        burst(q.x, q.y, { count: 18, color: ['#fff', '#ffe066', '#9bf6a0'], speed: 240, life: 0.6, size: 4 });
        if (q.type === 'tea') { P.nitro = 4; wtext(q.x, q.y - 20, 'HOT TEA TURBO!', { size: 22, color: '#ffb347' }); }
        else if (q.type === 'clock') { S.time += 6; wtext(q.x, q.y - 20, '+6s  (borrowed time)', { size: 22, color: '#8ecae6' }); }
        else { S.hp = Math.min(100, S.hp + 35); wtext(q.x, q.y - 20, '+35 WAGON REPAIR', { size: 22, color: '#9bf6a0' }); }
      }
    }
  }

  function updatePeds(dt) {
    let road = 0;
    for (let i = peds.length - 1; i >= 0; i--) {
      const p = peds[i];
      p.t += dt; p.ph += dt * 8;
      const dxp = p.x - P.x, dyp = p.y - P.y, dp = Math.hypot(dxp, dyp);
      if (p.st === 'flung') {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.exp(-2 * dt); p.vy *= Math.exp(-2 * dt); p.rot += p.vr * dt;
        if (p.t > 1.1) peds.splice(i, 1);
        continue;
      }
      if (p.kind === 'side') {
        if (p.st === 'walk') { p.s += p.dir * 34 * dt; sidePos(p); }
        else { p.x += p.vx * dt; p.y += p.vy * dt; }
      } else {
        road++;
        if (p.st === 'walk') {
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (S.mode === 'play' && P.speed > 110 && dp < 190) {
            const toPed = dxp * P.vx + dyp * P.vy;
            if (toPed > 0) {
              p.st = 'panic'; p.panic = 1.4;
              const sx = -P.vy, sy = P.vx, l = Math.hypot(sx, sy) || 1, side = sgn(sx * dxp + sy * dyp);
              p.vx = sx / l * side * 150; p.vy = sy / l * side * 150;
              wtext(p.x, p.y - 16, '!', { size: 22, color: '#ff6b6b', life: 0.6, vy: -20 });
            }
          }
          const done = p.vert ? (p.x - p.end) * p.dir >= 0 : (p.y - p.end) * p.dir >= 0;
          if (done || dp > 1300) { peds.splice(i, 1); continue; }
        } else if (p.st === 'panic') {
          p.x += p.vx * dt; p.y += p.vy * dt; p.panic -= dt;
          if (p.panic <= 0) { p.st = 'walk'; p.vx = p.vert ? p.sp * p.dir : 0; p.vy = p.vert ? 0 : p.sp * p.dir; }
        }
        if (pointSolid(p.x, p.y, 2) && p.st === 'panic') { p.vx *= -1; p.vy *= -1; }
      }
      if (S.mode === 'play') {
        let hit = false;
        for (const off of [-14, 0, 14]) if (Math.hypot(P.x + Math.cos(P.h) * off - p.x, P.y + Math.sin(P.h) * off - p.y) < CAR_R + 6) hit = true;
        if (hit && P.speed > 55) {
          p.st = 'flung'; p.t = 0; p.rot = 0; p.vr = rand(-12, 12);
          const a = Math.atan2(P.vy, P.vx) + rand(-0.4, 0.4);
          p.vx = Math.cos(a) * P.speed * 1.2; p.vy = Math.sin(a) * P.speed * 1.2;
          const pen = 25;
          addMoney(-pen, p.x, p.y - 20, 'COMPLAINT', '#ff8a8a');
          S.time = Math.max(1, S.time - 2); S.heat = Math.min(100, S.heat + 30); S.peds++;
          say(p.x, p.y - 38, pick(PED_LINES), '#ffd6a5');
          audio.sfx('quack', rand(1.1, 1.6)); audio.sfx('hit'); shake(7); game.hitstop(0.07);
          burst(p.x, p.y, { count: 10, color: [p.col, '#fff', p.hair], size: 3, speed: 200, life: 0.5 });
          P.vx *= 0.9; P.vy *= 0.9;
          if (S.drift && S.drift.t > 0.4) S.drift.pts *= 0.5;
        } else if (hit) { const a = Math.atan2(p.y - P.y, p.x - P.x); p.x += Math.cos(a) * 3; p.y += Math.sin(a) * 3; }
        else if (!p.miss && dp < 30 && P.speed > 260 && p.st !== 'flung') { p.miss = true; addMoney(8, p.x, p.y - 18, 'CLOSE SHAVE', '#caffbf'); audio.sfx('tick', 2.2); }
      }
    }
    // keep populations
    const cfg = dayCfg();
    S.pedT = (S.pedT || 0) - dt;
    if (S.pedT <= 0) {
      S.pedT = 0.5;
      if (road < cfg.peds) spawnRoadPed(false);
      const sides = peds.filter((q) => q.kind === 'side').length;
      if (sides < 9) spawnSidePed();
    }
  }

  function updateVehicles(dt) {
    const cfg = dayCfg();
    for (let i = traffic.length - 1; i >= 0; i--) {
      const v = traffic[i];
      updateTraffic(v, dt);
      if (S.mode === 'play') {
        const imp = bumpVehicle(v, 1.6, 'traffic');
        if (imp > 0) {
          v.hold = 1.0;
          if (imp > 90) { hurtPlayer((imp - 90) * 0.05, 'traffic'); S.heat = Math.min(100, S.heat + 6); shake(clamp(imp * 0.02, 2, 8)); audio.sfx('thud', 1.1); audio.sfx('honk', 0.9); loseDrift('SPUN OUT!'); burst((P.x + v.x) / 2, (P.y + v.y) / 2, { count: 10, color: ['#ffd166', '#fff'], size: 3, speed: 200, life: 0.35 }); say(v.x, v.y - 22, pick(['HONK!!', 'My bumper!', 'Slow down, Betty!']), '#ffe066'); }
          else audio.sfx('tick', 0.5);
        }
      }
      if (Math.hypot(v.x - P.x, v.y - P.y) > 1500) { traffic.splice(i, 1); }
    }
    while (traffic.length < cfg.traffic) spawnTraffic(false);
    // carts
    S.cartT = (S.cartT || 0) - dt;
    const want = Math.min(6, cfg.carts + Math.floor(S.heat / 34));
    const alive = carts.filter((c) => c.st !== 'wreck' && c.st !== 'gone').length;
    if (S.cartT <= 0 && alive < want) { spawnCart(); S.cartT = 2.5; if (alive === 0 && S.mode === 'play') { audio.sfx('honk', 1.5); wtext(P.x, P.y - 70, 'NEIGHBORHOOD WATCH!', { size: 22, color: '#ffd23f', life: 1.5 }); } }
    for (let i = carts.length - 1; i >= 0; i--) {
      const c = carts[i];
      updateCart(c, dt);
      if (c.st === 'gone' || (c.st === 'wreck' && c.t > 3)) { carts.splice(i, 1); continue; }
      if (S.mode === 'play' && c.st !== 'wreck') {
        const imp = bumpVehicle(c, 0.8, 'cart');
        if (imp > 0) {
          const strong = imp > 210 && P.speed > c.cur + 60;
          if (strong) {
            c.st = 'wreck'; c.t = 0; c.spin = rand(-9, 9);
            c.kx = P.vx * 1.1 + rand(-60, 60); c.ky = P.vy * 1.1 + rand(-60, 60);
            S.takedowns++; S.heat = Math.max(0, S.heat - 12);
            addMoney(60, c.x, c.y - 20, 'HOA TAKEDOWN', '#ffd23f'); S.time += 2;
            audio.sfx('explode', 1.4); shake(9); game.hitstop(0.08);
            burst(c.x, c.y, { count: 20, color: ['#fff', '#ffd23f', '#9aa'], speed: 280, life: 0.6, size: 4 });
            say(c.x, c.y - 30, pick(['MY CART!', 'I want a manager!', 'This is a HOA matter!']), '#fff2a8');
          } else {
            c.stun = 1.3; shake(5);
            if (!(P.inv > 0)) { hurtPlayer(3 + imp * 0.012, 'cart'); P.inv = 1.0; audio.sfx('hurt', 1.3); loseDrift('RAMMED!'); wtext(P.x, P.y - 40, 'SCOLDED!', { size: 20, color: '#ffb4a2', life: 0.8 }); }
          }
        }
      }
    }
  }

  function updateOrders(dt) {
    const maxO = S.day >= 3 ? 2 : 1;
    if (orders.length < maxO) { S.orderTimer -= dt; if (S.orderTimer <= 0) { spawnOrder(); S.orderTimer = 0.7; } }
    for (const o of orders) {
      o.t += dt; o.pulse += dt;
      if (Math.hypot(o.x - P.x, o.y - P.y) < 62) { deliver(o); break; }
    }
  }

  function updatePlay(dt) {
    const ctl = bot ? botCtl() : humanCtl();
    S.t += dt;
    if (P.sayT > 0) P.sayT -= dt;
    if (P.flash > 0) P.flash -= dt;
    if (P.inv > 0) P.inv -= dt;
    if (P.turbo > 0) P.turbo -= dt;
    if (P.nitro > 0) P.nitro -= dt;
    const px = P.x, py = P.y;
    stepCar(P, ctl, dt);
    collidePlayer();
    S.distTotal += Math.hypot(P.x - px, P.y - py);
    updateDrift(dt);
    if (P.turbo > 0 || P.nitro > 0) burst(P.x - Math.cos(P.h) * 26, P.y - Math.sin(P.h) * 26, { count: 2, color: ['#ffd166', '#ff7b00', '#fff3b0'], size: 5, speed: 130, life: 0.28, angle: P.h + Math.PI, spread: 0.3, drag: 2, vx: P.vx * 0.3, vy: P.vy * 0.3 });
    if (surfaceAt(P.x, P.y) === 'lawn' && P.speed > 90 && Math.random() < 0.6) burst(P.x, P.y, { count: 2, color: ['#5fae4f', '#3f8c3a', '#8bd36d'], size: 3, speed: 90, life: 0.5, square: true });
    if (S.hp < 40 && Math.random() < (S.hp < 20 ? 0.6 : 0.3)) burst(P.x + Math.cos(P.h) * 20, P.y + Math.sin(P.h) * 20, { count: 1, color: S.hp < 20 ? ['#ff9f1c', '#444'] : ['#666', '#888'], size: 6, grow: 16, speed: 30, life: 0.8, alpha: 0.7 });
    updateSmash(dt);
    updatePickups(dt);
    updateOrders(dt);
    updatePeds(dt);
    updateVehicles(dt);
    S.heat = Math.max(0, S.heat - 3 * dt);
    S.time -= dt;
    const ti = Math.ceil(S.time);
    if (S.time < 10 && ti !== S.lastTick) { S.lastTick = ti; audio.sfx('tick', 1.6); }
    if (S.time >= 10) S.lastTick = 99;
    if (S.sayT > 0) S.sayT -= dt; else if (P.speed > 200 && Math.random() < 0.004) { S.sayT = 6; say(P.x, P.y - 34, pick(GRANNY)); }
    if (S.time <= 0) { S.time = 0; endShift('time'); }
    if (S.banner) { S.banner.t -= dt; if (S.banner.t <= 0) S.banner = null; }
    if (S.t > 1 && S.hint < 1) S.hint = 1;
  }

  function updateParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.t += dt;
      if (p.t > p.max) { parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k;
    }
    for (let i = wtexts.length - 1; i >= 0; i--) { const t = wtexts[i]; t.t += dt; t.y += t.vy * dt; if (t.t > t.max) wtexts.splice(i, 1); }
    for (let i = pies.length - 1; i >= 0; i--) {
      const p = pies[i]; p.t += dt;
      if (p.t >= p.dur && !p.done) {
        p.done = true;
        burst(p.x1, p.y1, { count: 14, color: ['#d9a35f', '#c0392b', '#fff1c1'], size: 4, speed: 200, life: 0.6 });
        say(p.x1, p.y1 - 34, p.line, p.hot ? '#d8f3dc' : '#ffccd5');
        audio.sfx('splat', 1.5);
      }
      if (p.t > p.dur + 0.1) pies.splice(i, 1);
    }
  }

  function updateCam(dt, target) {
    const sp = Math.hypot(target.vx, target.vy);
    const z = 1.3 * (1 - 0.15 * clamp(sp / TOP, 0, 1.2));
    cam.z = PG.damp(cam.z, z, 3, dt);
    const lx = target.x + target.vx * 0.32, ly = target.y + target.vy * 0.32;
    const k = S.mode === 'title' ? 5 : 6;
    cam.x = PG.damp(cam.x, lx, k, dt); cam.y = PG.damp(cam.y, ly, k, dt);
    const hw = W / 2 / cam.z, hh = H / 2 / cam.z;
    cam.x = clamp(cam.x, hw - 40, WW - hw + 40); cam.y = clamp(cam.y, hh - 40, WH - hh + 40);
  }

  /* ------------------------------------------------------------------ */
  /* Drawing                                                              */
  /* ------------------------------------------------------------------ */
  function drawRoads(c, x0, y0, x1, y1) {
    c.fillStyle = '#4b4f5d'; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    c.lineWidth = 3;
    c.strokeStyle = '#e9c46a'; c.setLineDash([26, 22]);
    for (let i = 0; i <= NX; i++) {
      if (XR[i] < x0 - 10 || XR[i] > x1 + 10) continue;
      for (let j = 0; j < NY; j++) { c.beginPath(); c.moveTo(XR[i], YR[j] + 90); c.lineTo(XR[i], YR[j + 1] - 90); c.stroke(); }
    }
    for (let j = 0; j <= NY; j++) {
      if (YR[j] < y0 - 10 || YR[j] > y1 + 10) continue;
      for (let i = 0; i < NX; i++) { c.beginPath(); c.moveTo(XR[i] + 90, YR[j]); c.lineTo(XR[i + 1] - 90, YR[j]); c.stroke(); }
    }
    c.setLineDash([]);
    c.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i <= NX; i++) for (let j = 0; j <= NY; j++) {
      const cx = XR[i], cy = YR[j];
      if (cx < x0 - 100 || cx > x1 + 100 || cy < y0 - 100 || cy > y1 + 100) continue;
      for (let k = -5; k <= 5; k++) {
        if (j > 0) c.fillRect(cx + k * 12 - 4, cy - 98, 8, 22);
        if (j < NY) c.fillRect(cx + k * 12 - 4, cy + 76, 8, 22);
        if (i > 0) c.fillRect(cx - 98, cy + k * 12 - 4, 22, 8);
        if (i < NX) c.fillRect(cx + 76, cy + k * 12 - 4, 22, 8);
      }
    }
  }

  function drawWagon(c, p) {
    c.save(); c.translate(p.x, p.y); c.rotate(p.h);
    const drifting = p.slip > 105;
    // shadow
    c.fillStyle = 'rgba(0,0,0,0.3)'; PG.ui.roundRect(c, -23, -10, 50, 26, 8); c.fill();
    // wheels
    c.fillStyle = '#1b1b22';
    const st = p.steer * 0.5;
    [[-15, -13, 0], [-15, 13, 0], [16, -13, st], [16, 13, st]].forEach((w) => { c.save(); c.translate(w[0], w[1]); c.rotate(w[2]); PG.ui.roundRect(c, -6, -3, 12, 6, 2); c.fill(); c.restore(); });
    // body
    c.fillStyle = '#6fcfb0'; PG.ui.roundRect(c, -25, -12, 50, 24, 7); c.fill();
    c.fillStyle = '#8be3c6'; PG.ui.roundRect(c, -23, -10, 46, 9, 5); c.fill();
    // wood panels
    c.fillStyle = '#9a6a3f'; c.fillRect(-18, -12, 30, 3); c.fillRect(-18, 9, 30, 3);
    c.fillStyle = '#b98353'; c.fillRect(-18, -12, 30, 1.2); c.fillRect(-18, 9, 30, 1.2);
    // windows
    c.fillStyle = '#35506b'; PG.ui.roundRect(c, 4, -9, 10, 18, 3); c.fill();
    PG.ui.roundRect(c, -19, -8, 9, 16, 3); c.fill();
    c.fillStyle = '#4a6d8c'; PG.ui.roundRect(c, -9, -8, 14, 16, 3); c.fill();
    // roof + pie box
    c.fillStyle = '#7fd9bb'; PG.ui.roundRect(c, -10, -9, 16, 18, 3); c.fill();
    c.fillStyle = '#fff6e0'; PG.ui.roundRect(c, -8, -6, 11, 12, 2); c.fill();
    c.fillStyle = '#e63946'; c.fillRect(-8, -1, 11, 2); c.fillRect(-3.5, -6, 2, 12);
    // grandma
    c.fillStyle = '#eceaf2'; c.beginPath(); c.arc(7, 0, 5.2, 0, TAU); c.fill();
    c.beginPath(); c.arc(3, 0, 3, 0, TAU); c.fill();
    c.fillStyle = '#f2c9a5'; c.beginPath(); c.arc(9.2, 0, 2.6, 0, TAU); c.fill();
    c.strokeStyle = '#333'; c.lineWidth = 0.9; c.beginPath(); c.arc(10.4, -1.8, 1.1, 0, TAU); c.arc(10.4, 1.8, 1.1, 0, TAU); c.stroke();
    // lights
    c.fillStyle = '#fff3b0'; c.fillRect(23, -10, 3, 5); c.fillRect(23, 5, 3, 5);
    c.fillStyle = (p.hand || drifting) ? '#ff2d2d' : '#b03030'; c.fillRect(-26, -10, 2.5, 5); c.fillRect(-26, 5, 2.5, 5);
    if (p.flash > 0) { c.fillStyle = 'rgba(255,60,60,' + (p.flash * 2.2) + ')'; PG.ui.roundRect(c, -25, -12, 50, 24, 7); c.fill(); }
    c.restore();
  }

  function drawCart(c, v) {
    c.save(); c.translate(v.x, v.y); c.rotate(v.h);
    if (v.st === 'wreck') c.globalAlpha = Math.max(0, 1 - Math.max(0, v.t - 2));
    c.fillStyle = 'rgba(0,0,0,0.28)'; PG.ui.roundRect(c, -17, -9, 38, 22, 6); c.fill();
    c.fillStyle = '#1b1b22'; [[-10, -11], [-10, 11], [11, -11], [11, 11]].forEach((w) => PG.ui.roundRect(c, w[0] - 5, w[1] - 2.5, 10, 5, 2) || c.fill());
    c.fillStyle = '#f4f1e8'; PG.ui.roundRect(c, -19, -10, 38, 20, 6); c.fill();
    c.fillStyle = '#2d9a5a'; c.fillRect(-19, -2, 38, 4);
    c.fillStyle = '#e9e5d6'; PG.ui.roundRect(c, -15, -9, 26, 18, 4); c.fill();
    c.strokeStyle = '#c9c4b0'; c.lineWidth = 1; c.stroke();
    c.fillStyle = '#d8b08c'; c.beginPath(); c.arc(1, 0, 4.6, 0, TAU); c.fill();
    c.fillStyle = '#ffffff'; c.fillRect(2.5, -5, 4, 10); // visor
    c.fillStyle = '#c0392b'; c.fillRect(7, -8, 11, 2); // angry brow bar
    const on = Math.floor(v.beacon * 6) % 2 === 0;
    c.fillStyle = on ? '#ffd23f' : '#a3801c'; c.beginPath(); c.arc(-12, 0, 3.4, 0, TAU); c.fill();
    if (on && v.st !== 'wreck') { c.fillStyle = 'rgba(255,210,63,0.25)'; c.beginPath(); c.arc(-12, 0, 11, 0, TAU); c.fill(); }
    c.restore();
  }

  function drawSedan(c, v) {
    c.save(); c.translate(v.x, v.y); c.rotate(v.h);
    c.fillStyle = 'rgba(0,0,0,0.28)'; PG.ui.roundRect(c, -21, -9, 44, 24, 7); c.fill();
    c.fillStyle = '#1b1b22'; [[-13, -12], [-13, 12], [13, -12], [13, 12]].forEach((w) => { PG.ui.roundRect(c, w[0] - 5.5, w[1] - 2.5, 11, 5, 2); c.fill(); });
    c.fillStyle = v.col; PG.ui.roundRect(c, -22, -12, 44, 24, 7); c.fill();
    c.fillStyle = PG.shade(v.col, 0.2); PG.ui.roundRect(c, -20, -10, 40, 8, 4); c.fill();
    c.fillStyle = '#3a4b60'; PG.ui.roundRect(c, 5, -9, 9, 18, 3); c.fill(); PG.ui.roundRect(c, -17, -8, 7, 16, 3); c.fill();
    c.fillStyle = PG.shade(v.col, -0.1); PG.ui.roundRect(c, -9, -8, 14, 16, 3); c.fill();
    c.fillStyle = '#fff3b0'; c.fillRect(20, -10, 2.5, 4); c.fillRect(20, 6, 2.5, 4);
    c.fillStyle = v.hold > 0 ? '#ff2d2d' : '#a02020'; c.fillRect(-23, -10, 2.5, 4); c.fillRect(-23, 6, 2.5, 4);
    c.restore();
  }

  function drawPed(c, p) {
    if (p.st === 'flung') {
      const k = 1 - p.t / 1.1;
      c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.globalAlpha = clamp(k * 1.6, 0, 1);
      c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.ellipse(3, 4, 7, 5, 0, 0, TAU); c.fill();
      c.fillStyle = p.col; c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.fill();
      c.fillStyle = p.hair; c.beginPath(); c.arc(0, 0, 4, 0, TAU); c.fill();
      c.strokeStyle = '#333'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-9, -5); c.lineTo(9, 5); c.stroke();
      c.restore(); return;
    }
    const bob = Math.sin(p.ph) * 0.8;
    c.save(); c.translate(p.x, p.y);
    c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(1.5, 2.5, 6.5, 5, 0, 0, TAU); c.fill();
    if (p.cane) { c.strokeStyle = '#7b5230'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(7, 3); c.lineTo(8, -5 + bob); c.stroke(); }
    c.fillStyle = p.col; c.beginPath(); c.arc(0, bob, 5.6, 0, TAU); c.fill();
    c.fillStyle = '#f2c9a5'; c.beginPath(); c.arc(0, bob - 0.5, 3.6, 0, TAU); c.fill();
    c.fillStyle = p.hair; c.beginPath(); c.arc(0, bob - 1.2, 3.6, Math.PI, TAU); c.fill();
    if (p.st === 'panic') { c.strokeStyle = p.col; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-5, bob - 3); c.lineTo(-8, bob - 9); c.moveTo(5, bob - 3); c.lineTo(8, bob - 9); c.stroke(); }
    c.restore();
  }

  function drawSmash(c, s) {
    c.save(); c.translate(s.x, s.y); c.rotate(s.rot);
    if (s.type === 'cone') {
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.arc(1.5, 2.5, 7, 0, TAU); c.fill();
      c.fillStyle = '#ff7a1a'; c.beginPath(); c.arc(0, 0, 6.5, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 4.3, 0, TAU); c.fill();
      c.fillStyle = '#ff7a1a'; c.beginPath(); c.arc(0, 0, 2.2, 0, TAU); c.fill();
    } else if (s.type === 'mail') {
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(-4, -3, 12, 9);
      c.fillStyle = '#3d6fd8'; PG.ui.roundRect(c, -6, -5, 12, 10, 3); c.fill();
      c.fillStyle = '#e63946'; c.fillRect(4, -8, 2, 5);
    } else if (s.type === 'bin') {
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.arc(2, 3, 8, 0, TAU); c.fill();
      c.fillStyle = '#6b7b6e'; c.beginPath(); c.arc(0, 0, 8, 0, TAU); c.fill();
      c.fillStyle = '#8fa294'; c.beginPath(); c.arc(0, 0, 5.6, 0, TAU); c.fill();
    } else {
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.arc(2, 3, 7, 0, TAU); c.fill();
      c.fillStyle = '#d62828'; c.beginPath(); c.arc(0, 0, 6.5, 0, TAU); c.fill();
      c.fillStyle = '#f77f00'; c.beginPath(); c.arc(0, 0, 3.4, 0, TAU); c.fill();
    }
    c.restore();
  }

  function drawPickup(c, q) {
    const bob = Math.sin(q.t * 4) * 3, bl = q.life - q.t < 5 && Math.floor(q.t * 8) % 2 === 0;
    if (bl) return;
    const col = q.type === 'tea' ? '#ffb347' : q.type === 'clock' ? '#8ecae6' : '#9bf6a0';
    c.save(); c.translate(q.x, q.y);
    const g = 20 + Math.sin(q.t * 5) * 3;
    c.fillStyle = PG.rgba(col, 0.28); c.beginPath(); c.arc(0, 0, g, 0, TAU); c.fill();
    c.strokeStyle = col; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, 17, 0, TAU); c.stroke();
    c.translate(0, bob - 2);
    if (q.type === 'tea') {
      c.fillStyle = '#fff'; PG.ui.roundRect(c, -8, -4, 14, 11, 4); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(7, 1, 3.5, -1.2, 1.2); c.stroke();
      c.fillStyle = '#b5651d'; c.fillRect(-6, -3, 10, 3);
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-3, -6); c.quadraticCurveTo(-6, -10, -2, -13); c.moveTo(2, -6); c.quadraticCurveTo(-1, -10, 3, -13); c.stroke();
    } else if (q.type === 'clock') {
      c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 1, 9, 0, TAU); c.fill(); c.strokeStyle = '#2b2d42'; c.lineWidth = 2; c.stroke();
      c.beginPath(); c.moveTo(0, 1); c.lineTo(0, -5); c.moveTo(0, 1); c.lineTo(4, 3); c.stroke();
      c.fillStyle = '#e63946'; c.beginPath(); c.arc(-7, -8, 3.5, 0, TAU); c.arc(7, -8, 3.5, 0, TAU); c.fill();
    } else {
      c.strokeStyle = '#e8e8f0'; c.lineWidth = 4.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(-7, 7); c.lineTo(5, -5); c.stroke();
      c.fillStyle = '#e8e8f0'; c.beginPath(); c.arc(7, -7, 5.5, 0, TAU); c.fill();
      c.fillStyle = PG.rgba(col, 1); c.beginPath(); c.arc(8.5, -8.5, 2.2, 0, TAU); c.fill();
    }
    c.restore();
  }

  function drawOrderWorld(c, o) {
    const pul = Math.sin(o.pulse * 5) * 0.5 + 0.5;
    const f = clamp(1 - o.t / o.allot, 0, 1);
    const col = f > 0.5 ? '#9bf6a0' : f > 0.2 ? '#ffd166' : '#ff6b6b';
    c.save(); c.translate(o.x, o.y);
    c.fillStyle = PG.rgba(col, 0.16 + pul * 0.1); c.beginPath(); c.arc(0, 0, 60, 0, TAU); c.fill();
    c.strokeStyle = col; c.lineWidth = 4; c.setLineDash([14, 10]); c.lineDashOffset = -o.pulse * 40; c.beginPath(); c.arc(0, 0, 60 + pul * 3, 0, TAU); c.stroke(); c.setLineDash([]);
    // pie icon
    c.translate(0, -6 - pul * 5);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(0, 22 + pul * 5, 12, 4, 0, 0, TAU); c.fill();
    c.fillStyle = '#d9a35f'; c.beginPath(); c.arc(0, 0, 14, 0, TAU); c.fill();
    c.fillStyle = '#c0392b'; c.beginPath(); c.arc(0, 0, 9.5, 0, TAU); c.fill();
    c.strokeStyle = '#f7d9a0'; c.lineWidth = 2; c.beginPath(); c.moveTo(-9, -9); c.lineTo(9, 9); c.moveTo(9, -9); c.lineTo(-9, 9); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-4, -17); c.quadraticCurveTo(-7, -22, -3, -26); c.moveTo(3, -17); c.quadraticCurveTo(0, -22, 4, -26); c.stroke();
    c.restore();
    // house highlight
    const h = o.house;
    c.save(); c.strokeStyle = PG.rgba(col, 0.55 + pul * 0.4); c.lineWidth = 4; PG.ui.roundRect(c, h.x - 3, h.y - 3, h.w + 6, h.h + 6, 6); c.stroke(); c.restore();
    PG.ui.text(c, o.name, o.x, o.y + 78, { size: 15, color: '#fff', stroke: '#26233a' });
  }

  function drawPies(c) {
    for (const p of pies) {
      const u = clamp(p.t / p.dur, 0, 1), x = p.x0 + (p.x1 - p.x0) * u, y = p.y0 + (p.y1 - p.y0) * u - Math.sin(u * Math.PI) * 60;
      c.save(); c.translate(x, y); c.rotate(u * 14);
      c.fillStyle = '#d9a35f'; c.beginPath(); c.arc(0, 0, 9, 0, TAU); c.fill(); c.fillStyle = '#c0392b'; c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.fill();
      c.restore();
    }
  }

  function drawWorld(c) {
    const hw = W / 2 / cam.z, hh = H / 2 / cam.z;
    const x0 = cam.x - hw - 30, x1 = cam.x + hw + 30, y0 = cam.y - hh - 30, y1 = cam.y + hh + 30;
    c.save();
    c.translate(W / 2, H / 2); c.scale(cam.z, cam.z); c.translate(-cam.x, -cam.y);
    drawRoads(c, x0, y0, x1, y1);
    const vis = blocks.filter((b) => b.x + BLK + 14 > x0 && b.x - 14 < x1 && b.y + BLK + 14 > y0 && b.y - 14 < y1);
    for (const b of vis) c.drawImage(b.base, b.x - 14, b.y - 14, b.base.logicalW, b.base.logicalH);
    // skid marks
    c.strokeStyle = 'rgba(20,20,26,0.38)'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath();
    for (const m of marks) { if (m.x2 < x0 || m.x2 > x1 || m.y2 < y0 || m.y2 > y1) continue; c.moveTo(m.x1, m.y1); c.lineTo(m.x2, m.y2); }
    c.stroke(); c.lineCap = 'butt';
    for (const s of smash) if (s.x > x0 && s.x < x1 && s.y > y0 && s.y < y1) drawSmash(c, s);
    for (const q of pickups) drawPickup(c, q);
    for (const o of orders) drawOrderWorld(c, o);
    for (const p of peds) if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) drawPed(c, p);
    for (const v of traffic) if (v.x > x0 && v.x < x1 && v.y > y0 && v.y < y1) drawSedan(c, v);
    for (const v of carts) if (v.x > x0 && v.x < x1 && v.y > y0 && v.y < y1) drawCart(c, v);
    if (S.mode !== 'over' && !(S.mode === 'ending' && S.endWhy === 'wreck' && S.endT > 0.05)) drawWagon(c, P);
    drawPies(c);
    for (const p of parts) {
      const u = p.t / p.max, s = p.s0 + (p.s1 - p.s0) * u;
      c.globalAlpha = Math.max(0, (1 - u) * p.a0); c.fillStyle = p.color;
      if (p.sq) c.fillRect(p.x - s / 2, p.y - s / 2, s, s); else { c.beginPath(); c.arc(p.x, p.y, Math.max(0.5, s / 2), 0, TAU); c.fill(); }
    }
    c.globalAlpha = 1;
    for (const b of vis) c.drawImage(b.top, b.x - 14, b.y - 14, b.top.logicalW, b.top.logicalH);
    for (const t of wtexts) {
      const u = t.t / t.max, pop = Math.min(1, t.t / 0.12);
      PG.ui.text(c, t.str, t.x, t.y, { size: t.size, color: t.color, stroke: t.stroke, scale: 0.5 + 0.5 * pop, alpha: clamp((1 - u) * 2.2, 0, 1) });
    }
    c.restore();
  }

  /* ---------- HUD ---------- */
  function drawHUD(c) {
    S.shown += (S.money - S.shown) * Math.min(1, 0.2);
    PG.ui.text(c, '$' + Math.round(S.shown).toLocaleString(), 22, 38, { size: 44, align: 'left', color: '#ffe066', stroke: '#3b2230', shadow: 'rgba(0,0,0,0.3)' });
    PG.ui.text(c, 'DAY ' + S.day + '  -  ' + DAYS[Math.min(S.day - 1, DAYS.length - 1)], 24, 72, { size: 16, align: 'left', color: '#fff', stroke: '#3b2230' });
    PG.ui.text(c, 'Pies delivered: ' + S.delivered + (S.streak >= 2 ? '   Streak x' + S.streak : ''), 24, 92, { size: 15, align: 'left', color: '#ffd6e0', stroke: '#3b2230' });
    // timer
    const low = S.time < 10, tt = Math.ceil(S.time);
    const pulse = low ? 1 + Math.sin(S.t * 14) * 0.08 : 1;
    PG.ui.panel(c, W / 2 - 58, 10, 116, 46, { color: low ? 'rgba(120,20,30,0.9)' : 'rgba(30,24,48,0.85)', radius: 14 });
    PG.ui.text(c, tt + 's', W / 2, 34, { size: 32, color: low ? '#ffb3b3' : '#fff', stroke: '#1b1530', scale: pulse });
    // order cards
    orders.forEach((o, k) => {
      const f = clamp(1 - o.t / o.allot, 0, 1), y = 64 + k * 46, d = Math.hypot(o.x - P.x, o.y - P.y), x0 = W / 2 - 190;
      PG.ui.panel(c, x0, y, 380, 40, { color: 'rgba(30,24,48,0.82)', radius: 12 });
      PG.ui.text(c, o.food + ' > ' + o.name, x0 + 12, y + 13, { size: 14, align: 'left', color: '#fff' });
      PG.ui.text(c, f > 0 ? (f > 0.5 ? 'HOT' : 'COOLING') : 'COLD', x0 + 368, y + 13, { size: 12, align: 'right', color: f > 0.5 ? '#9bf6a0' : f > 0 ? '#ffd166' : '#ff8a8a' });
      c.fillStyle = 'rgba(255,255,255,0.15)'; PG.ui.roundRect(c, x0 + 12, y + 25, 250, 8, 4); c.fill();
      c.fillStyle = f > 0.5 ? '#9bf6a0' : f > 0.2 ? '#ffd166' : '#ff6b6b'; PG.ui.roundRect(c, x0 + 12, y + 25, Math.max(4, 250 * f), 8, 4); c.fill();
      PG.ui.text(c, Math.round(d / 10) + ' m', x0 + 368, y + 29, { size: 15, align: 'right', color: '#ffe066' });
    });
    // arrows to orders
    orders.forEach((o) => {
      const sx = W / 2 + (o.x - cam.x) * cam.z, sy = H / 2 + (o.y - cam.y) * cam.z;
      if (sx > 40 && sx < W - 40 && sy > 40 && sy < H - 40) return;
      const a = Math.atan2(sy - H / 2, sx - W / 2);
      const k = Math.min((W / 2 - 46) / Math.abs(Math.cos(a) || 1e-4), (H / 2 - 46) / Math.abs(Math.sin(a) || 1e-4));
      const ax = W / 2 + Math.cos(a) * k, ay = H / 2 + Math.sin(a) * k;
      c.save(); c.translate(ax, ay); c.rotate(a);
      c.fillStyle = '#ffd23f'; c.strokeStyle = '#3b2230'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(18, 0); c.lineTo(-10, -14); c.lineTo(-4, 0); c.lineTo(-10, 14); c.closePath(); c.stroke(); c.fill();
      c.restore();
    });
    // health
    const hp = S.hp / 100;
    PG.ui.panel(c, 16, H - 50, 190, 34, { color: 'rgba(30,24,48,0.82)', radius: 12 });
    PG.ui.text(c, 'WAGON', 28, H - 33, { size: 13, align: 'left', color: '#bde0fe' });
    c.fillStyle = 'rgba(255,255,255,0.15)'; PG.ui.roundRect(c, 80, H - 40, 114, 14, 7); c.fill();
    c.fillStyle = hp > 0.5 ? '#9bf6a0' : hp > 0.25 ? '#ffd166' : '#ff6b6b'; PG.ui.roundRect(c, 80, H - 40, Math.max(6, 114 * hp), 14, 7); c.fill();
    // heat
    const stars = Math.floor(S.heat / 34) + (S.heat > 5 ? 0 : 0);
    if (S.heat > 5 || carts.length) {
      PG.ui.text(c, 'WATCH', 232, H - 33, { size: 13, align: 'left', color: '#ffd23f', stroke: '#3b2230' });
      for (let k = 0; k < 3; k++) PG.ui.star(c, 292 + k * 22, H - 33, 9, k < stars + (S.heat > 5 ? 1 : 0) ? '#ffd23f' : 'rgba(255,255,255,0.2)');
    }
    // drift meter
    if (S.drift && S.drift.t > 0.3) {
      const d = S.drift;
      PG.ui.text(c, 'DRIFT x' + d.mult, W / 2, H - 80, { size: 34, color: '#ff9ff3', stroke: '#3b1a4a', scale: 1 + Math.sin(S.t * 18) * 0.03 });
      PG.ui.text(c, '$' + Math.round(d.pts), W / 2, H - 50, { size: 24, color: '#fff', stroke: '#3b1a4a' });
    }
    if (P.turbo > 0 || P.nitro > 0) PG.ui.text(c, P.nitro > 0 ? 'TEA TURBO ' + P.nitro.toFixed(1) : 'TURBO', W / 2, H - 112, { size: 18, color: '#ffb347', stroke: '#3b2230' });
    // minimap
    const mw = 164, mh = Math.round(mw * WH / WW), mx = W - mw - 14, my = 14, k = mw / WW;
    PG.ui.panel(c, mx - 4, my - 4, mw + 8, mh + 8, { color: 'rgba(20,18,36,0.82)', radius: 8, shadow: false });
    c.fillStyle = '#5b5f70'; c.fillRect(mx, my, mw, mh);
    for (const b of blocks) { c.fillStyle = b.type === 'park' ? '#5da86a' : b.type === 'mall' ? '#8e93a3' : '#9ccf86'; c.fillRect(mx + b.x * k, my + b.y * k, BLK * k, BLK * k); }
    for (const o of orders) { c.fillStyle = Math.floor(S.t * 4) % 2 ? '#ffd23f' : '#fff'; c.beginPath(); c.arc(mx + o.x * k, my + o.y * k, 4, 0, TAU); c.fill(); }
    for (const q of pickups) { c.fillStyle = '#9bf6a0'; c.fillRect(mx + q.x * k - 1.5, my + q.y * k - 1.5, 3, 3); }
    for (const v of carts) if (v.st !== 'wreck') { c.fillStyle = '#ff5a5a'; c.beginPath(); c.arc(mx + v.x * k, my + v.y * k, 2.6, 0, TAU); c.fill(); }
    c.save(); c.translate(mx + P.x * k, my + P.y * k); c.rotate(P.h); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(5, 0); c.lineTo(-3.5, -3.5); c.lineTo(-3.5, 3.5); c.closePath(); c.fill(); c.restore();
    // banner
    if (S.banner) {
      const b = S.banner, a = clamp(Math.min(b.t, 3 - Math.max(0, 3 - b.t) * 0 + 0) , 0, 1);
      const al = clamp(b.t * 2, 0, 1), sc = 1 + Math.max(0, b.t - 2.4) * 0.5;
      PG.ui.text(c, b.text, W / 2, 190, { size: 62, color: '#fff', stroke: '#8a2d5b', alpha: al, scale: sc, shadow: 'rgba(0,0,0,0.25)' });
      PG.ui.text(c, b.sub, W / 2, 238, { size: 24, color: '#ffe5ec', stroke: '#8a2d5b', alpha: al });
    }
    if (S.t < 7 && S.mode === 'play') PG.ui.text(c, 'W/UP gas   A/D steer   SPACE handbrake = DRIFT   (or hold mouse to drive toward the pointer)', W / 2, H - 70, { size: 17, color: '#fff', stroke: '#3b2230', alpha: clamp(7 - S.t, 0, 1) });
  }

  /* ---------- Title & game over ---------- */
  function drawTitle(c) {
    c.fillStyle = 'rgba(30,14,40,0.38)'; c.fillRect(0, 0, W, H);
    const t = S.t;
    PG.ui.text(c, 'GRANDMA', W / 2, 108, { size: 104, color: '#ffb3d1', stroke: '#5a1f47', shadow: 'rgba(0,0,0,0.3)', rotate: -0.035 + Math.sin(t * 1.4) * 0.012 });
    PG.ui.text(c, 'DRIFT', W / 2, 200, { size: 104, color: '#a8f0d4', stroke: '#1f4d44', shadow: 'rgba(0,0,0,0.3)', rotate: 0.03 + Math.sin(t * 1.2) * 0.01 });
    PG.ui.text(c, 'Pies: hot.  Grandma: hotter.  Brakes: optional.', W / 2, 262, { size: 22, color: '#fff', stroke: '#3b2230' });
    const b = { x: W / 2 - 130, y: 304, w: 260, h: 70, label: 'DELIVER!', color: '#ff7aa8', size: 36 };
    S.btn = b;
    PG.ui.button(game, c, b);
    PG.ui.panel(c, W / 2 - 330, 410, 660, 96, { color: 'rgba(25,18,44,0.84)' });
    PG.ui.text(c, 'W / UP gas    S / DOWN brake    A D steer    SPACE handbrake (drift!)', W / 2, 434, { size: 18, color: '#fff' });
    PG.ui.text(c, 'Drift to score and earn turbo. Cones, mailboxes and hydrants are snacks.', W / 2, 458, { size: 16, color: '#bde0fe' });
    PG.ui.text(c, 'Golf-cart Neighborhood Watch? Ram them at speed. Jaywalkers? Please do not.', W / 2, 480, { size: 16, color: '#ffd6a5' });
    PG.ui.text(c, 'BEST $' + best.toLocaleString(), W - 20, 24, { size: 22, align: 'right', color: '#ffe066', stroke: '#3b2230' });
  }

  function drawOver(c) {
    const k = PG.ease && PG.ease.outBack ? PG.ease.outBack(clamp(S.endT * 2, 0, 1)) : clamp(S.endT * 2, 0, 1);
    c.fillStyle = 'rgba(20,10,30,' + clamp(S.endT * 1.4, 0, 0.72) + ')'; c.fillRect(0, 0, W, H);
    c.save(); c.translate(W / 2, H / 2); c.scale(0.8 + 0.2 * clamp(k, 0, 1.1), 0.8 + 0.2 * clamp(k, 0, 1.1)); c.translate(-W / 2, -H / 2);
    PG.ui.panel(c, W / 2 - 280, 52, 560, 436, { color: 'rgba(32,20,52,0.95)', stroke: '#ff9ccf', lineWidth: 4 });
    PG.ui.text(c, S.endWhy === 'wreck' ? 'WAGON TOTALED' : 'SHIFT OVER', W / 2, 100, { size: 48, color: '#ffb3d1', stroke: '#5a1f47' });
    PG.ui.text(c, S.endWhy === 'wreck' ? 'The wagon had a good life. Grandma is fine.' : 'The pies went cold. The customers went hungry.', W / 2, 140, { size: 18, color: '#d9c7ff' });
    PG.ui.text(c, '$' + S.money.toLocaleString(), W / 2, 200, { size: 70, color: '#ffe066', stroke: '#3b2230' });
    PG.ui.text(c, '"' + rankOf(S.money) + '"', W / 2, 252, { size: 28, color: '#a8f0d4', stroke: '#1f4d44' });
    if (S.newBest) PG.ui.text(c, 'NEW BEST!', W / 2 + 190, 190, { size: 24, color: '#ff9ff3', stroke: '#3b1a4a', rotate: 0.2 });
    const rows = [['Pies delivered', S.delivered], ['Reached day', S.day], ['Best drift', '$' + S.bestDrift], ['Hot streak', 'x' + S.bestStreak], ['HOA takedowns', S.takedowns], ['Complaints filed', S.peds]];
    rows.forEach((r, i) => {
      const x = W / 2 + (i % 2 ? 20 : -240), y = 300 + Math.floor(i / 2) * 30;
      PG.ui.text(c, r[0], x, y, { size: 17, align: 'left', color: '#bfb3dd' });
      PG.ui.text(c, String(r[1]), x + 220, y, { size: 19, align: 'right', color: '#fff' });
    });
    PG.ui.text(c, 'BEST $' + best.toLocaleString(), W / 2, 394, { size: 20, color: '#ffe066' });
    const b = { x: W / 2 - 120, y: 414, w: 240, h: 56, label: 'AGAIN!', color: '#ff7aa8', size: 30 };
    S.btn = b;
    PG.ui.button(game, c, b);
    c.restore();
  }

  /* ------------------------------------------------------------------ */
  /* Scene                                                                */
  /* ------------------------------------------------------------------ */
  const scene = {
    enter() { S.mode = 'title'; reset(); P = newCar(XR[1] + 20, YR[1] + 30, 0); P.vx = 200; loopI = 1; orders = []; traffic.length = 0; for (let k = 0; k < 4; k++) spawnTraffic(true); },
    update(dt) {
      S.t += (S.mode === 'play' ? 0 : dt);
      if (S.mode === 'title') {
        stepCar(P, titleCtl(), dt); collidePlayer(); updateDrift(dt);
        if (P.slip > 120 && Math.random() < 0.6) burst(P.x - Math.cos(P.h) * 18, P.y - Math.sin(P.h) * 18, { count: 1, color: '#e8e8e8', size: 6, grow: 16, speed: 40, life: 0.6, alpha: 0.5 });
        for (const v of traffic) updateTraffic(v, dt);
        updateParts(dt); updateCam(dt, P);
        if (input.confirm() || (S.btn && PG.ui.clicked(game, S.btn))) startGame();
      } else if (S.mode === 'play') {
        updatePlay(dt); updateParts(dt); updateCam(dt, P);
      } else if (S.mode === 'ending') {
        S.endT += dt;
        const ctl = { steer: 0, gas: false, brake: S.endWhy === 'time', hand: false };
        if (S.endWhy === 'wreck') { P.vx *= 0.9; P.vy *= 0.9; } else stepCar(P, ctl, dt);
        collidePlayer();
        for (const v of traffic) updateTraffic(v, dt);
        for (const c of carts) updateCart(c, dt);
        updatePeds(dt);
        updateParts(dt); updateCam(dt, P);
        if (S.endT > 1.7) finish();
      } else {
        S.endT += dt;
        for (const v of traffic) updateTraffic(v, dt);
        updateParts(dt); updateCam(dt, P);
        if (S.endT > 0.8 && (input.confirm() || (S.btn && PG.ui.clicked(game, S.btn)))) startGame();
      }
    },
    draw(c) { drawWorld(c); },
    drawUI(c) {
      if (S.mode === 'title') drawTitle(c);
      else { if (S.mode !== 'over') drawHUD(c); if (S.mode === 'over') drawOver(c); }
    },
  };

  genWorld();
  renderBlocks();
  window.__gd = { S: S, get P() { return P; }, get orders() { return orders; }, get carts() { return carts; }, houses: houses, cam: cam, setBot: (v) => { bot = !!v; }, get traffic() { return traffic; }, get peds() { return peds; } };
  game.setScene(scene);
  game.start();
})();
