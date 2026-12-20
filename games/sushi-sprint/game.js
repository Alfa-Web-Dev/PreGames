/* SUSHI SPRINT  -  PreGames
 * You are a hyper-caffeinated chef at a kaiten (conveyor belt) sushi bar. Dishes glide down four belts in time
 * with the chiptune beat. Serve what the customer's speech bubble asks for, exactly on the beat. Never serve
 * the wasabi bomb. Grab gold. Keep the combo alive and the whole bar goes into RUSH HOUR.
 * Controls: A S D F / 1 2 3 4 / tap a lane = serve that lane. Up/Down + Space also works. P pause, M mute, F fullscreen.
 */
(function () {
  'use strict';

  const W = 960, H = 540, TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick;
  const game = PG.createGame({ id: 'sushi-sprint', title: 'Sushi Sprint', width: W, height: H, bg: '#2a1a14' });
  const fx = game.fx, audio = game.audio, input = game.input;
  const txt = PG.ui.text;
  const rr = (c, x, y, w, h, r) => PG.ui.roundRect(c, x, y, w, h, r);

  const LANE_Y = [118, 210, 302, 394], BAND = 92, TOP = 72;
  const HIT_X = 690, SPAWN_X = 64, BELT_R = 772, CUST_X = 906;
  const LANE_KEYS = ['KeyA', 'KeyS', 'KeyD', 'KeyF'], LANE_DIG = ['Digit1', 'Digit2', 'Digit3', 'Digit4'], LANE_LBL = ['A', 'S', 'D', 'F'];
  const PERF = 0.075, GOODW = 0.14, OKW = 0.22;
  const BPMS = [96, 104, 112, 120, 130, 140, 150], STAGE_LEN = 24;
  const FEVER_LEN = 10;
  const FONT_SMALL = 15;

  /* ------------------------------------------------------------------ */
  /* Dish sprites (cached)                                               */
  /* ------------------------------------------------------------------ */
  function plate(c, rim, col) {
    c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.ellipse(0, 14, 36, 9, 0, 0, TAU); c.fill();
    c.fillStyle = col || '#f7f7fb'; c.beginPath(); c.ellipse(0, 8, 36, 11, 0, 0, TAU); c.fill();
    c.lineWidth = 3; c.strokeStyle = rim; c.stroke();
    c.fillStyle = 'rgba(0,0,0,0.08)'; c.beginPath(); c.ellipse(0, 9, 27, 7, 0, 0, TAU); c.fill();
  }
  function rice(c, col) {
    c.fillStyle = col || '#fff9ec'; rr(c, -22, -6, 44, 16, 7); c.fill();
    c.strokeStyle = 'rgba(160,130,80,0.5)'; c.lineWidth = 1.5; c.stroke();
  }
  const DISHES = {
    salmon: { name: 'SALMON', rim: '#ff8a4c', draw(c) {
      plate(c, this.rim); rice(c);
      c.fillStyle = '#ff8a4c'; rr(c, -26, -19, 52, 18, 9); c.fill();
      c.strokeStyle = '#ffd7ba'; c.lineWidth = 2.6; c.lineCap = 'round';
      for (let x = -16; x < 24; x += 11) { c.beginPath(); c.moveTo(x, -17); c.lineTo(x + 7, -4); c.stroke(); }
      c.fillStyle = 'rgba(255,255,255,0.3)'; rr(c, -20, -17, 30, 3, 1.5); c.fill();
    } },
    tuna: { name: 'TUNA', rim: '#e0314a', draw(c) {
      plate(c, this.rim); rice(c);
      c.fillStyle = '#d3283d'; rr(c, -26, -19, 52, 18, 9); c.fill();
      c.fillStyle = '#a81a30'; rr(c, -22, -8, 44, 5, 3); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.ellipse(-9, -15, 12, 2.4, -0.05, 0, TAU); c.fill();
    } },
    tamago: { name: 'EGG', rim: '#ffc61a', draw(c) {
      plate(c, this.rim); rice(c);
      c.fillStyle = '#ffd23f'; rr(c, -24, -18, 48, 16, 4); c.fill();
      c.fillStyle = '#ffe98a'; rr(c, -22, -16, 44, 3, 2); c.fill();
      c.fillStyle = '#1d2b24'; rr(c, -5, -21, 10, 25, 2); c.fill();
    } },
    ebi: { name: 'SHRIMP', rim: '#ff6f91', draw(c) {
      plate(c, this.rim); rice(c);
      c.fillStyle = '#ff9a8a'; rr(c, -26, -19, 44, 17, 8); c.fill();
      c.strokeStyle = '#ff5d5d'; c.lineWidth = 2.4; c.lineCap = 'round';
      for (let x = -19; x < 14; x += 7) { c.beginPath(); c.moveTo(x, -18); c.lineTo(x + 2, -4); c.stroke(); }
      c.fillStyle = '#fff1e8'; rr(c, -22, -6, 36, 3, 1.5); c.fill();
      c.fillStyle = '#ff6a4d';
      for (let i = -1; i <= 1; i++) { c.save(); c.translate(22, -12); c.rotate(i * 0.55); c.beginPath(); c.ellipse(7, 0, 8, 3.2, 0, 0, TAU); c.fill(); c.restore(); }
    } },
    maki: { name: 'MAKI', rim: '#4cc36a', draw(c) {
      plate(c, this.rim);
      [-17, 17].forEach((x, i) => {
        c.fillStyle = '#1d2b24'; c.beginPath(); c.ellipse(x, -5, 15, 13, 0, 0, TAU); c.fill();
        c.fillStyle = '#fff9ec'; c.beginPath(); c.ellipse(x, -5, 11, 9.4, 0, 0, TAU); c.fill();
        c.fillStyle = '#6fcf4a'; c.beginPath(); c.arc(x + (i ? 2 : -2), -6, 3.8, 0, TAU); c.fill();
        c.fillStyle = '#ff8a4c'; c.beginPath(); c.arc(x + (i ? -3 : 3), -3, 2.8, 0, TAU); c.fill();
      });
    } },
    wasabi: { name: 'WASABI BOMB', rim: '#ff2a2a', draw(c) {
      plate(c, this.rim, '#2b2b36');
      const g = c.createRadialGradient(-5, -16, 3, 0, -8, 20); g.addColorStop(0, '#c4f27a'); g.addColorStop(1, '#3f8f1d');
      c.fillStyle = g; c.beginPath(); c.arc(0, -7, 18, 0, TAU); c.fill();
      c.strokeStyle = '#2a6a12'; c.lineWidth = 2; c.stroke();
      c.fillStyle = '#7bc43a';
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.3; c.beginPath(); c.arc(Math.cos(a) * 18, -7 + Math.sin(a) * 18, 3.4, 0, TAU); c.fill(); }
      c.strokeStyle = '#6b4a2a'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(2, -24); c.quadraticCurveTo(8, -32, 15, -29); c.stroke();
      c.fillStyle = '#fff'; c.strokeStyle = '#111'; c.lineWidth = 1.4;
      [-6, 6].forEach((x) => { c.beginPath(); c.ellipse(x, -9, 4.4, 5, 0, 0, TAU); c.fill(); c.stroke(); });
      c.fillStyle = '#111'; [-5, 7].forEach((x) => { c.beginPath(); c.arc(x, -8, 2, 0, TAU); c.fill(); });
      c.strokeStyle = '#111'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(-11, -18); c.lineTo(-2, -13); c.moveTo(11, -18); c.lineTo(2, -13); c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-6, -1); c.lineTo(-3, -4); c.lineTo(0, -1); c.lineTo(3, -4); c.lineTo(6, -1); c.closePath(); c.fill(); c.stroke();
    } },
    gold: { name: 'GOLDEN SUSHI', rim: '#ff9f1c', draw(c) {
      plate(c, this.rim, '#ffe27a'); rice(c, '#fff3c4');
      const g = c.createLinearGradient(0, -20, 0, 0); g.addColorStop(0, '#fff09a'); g.addColorStop(0.5, '#ffc61a'); g.addColorStop(1, '#e08a00');
      c.fillStyle = g; rr(c, -27, -20, 54, 19, 9); c.fill();
      c.strokeStyle = '#a85d00'; c.lineWidth = 1.6; c.stroke();
      PG.ui.star(c, 0, -11, 7, '#fff7c2', 5);
    } },
  };
  const DISH_IDS = Object.keys(DISHES);
  const SPR = {};
  DISH_IDS.forEach((id) => { SPR[id] = PG.offscreen(84, 70, (c) => { c.translate(42, 40); DISHES[id].draw(c); }); });
  function blitDish(c, id, x, y, s, rot) {
    const sp = SPR[id];
    c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(s, s);
    c.drawImage(sp, -42, -40, sp.logicalW, sp.logicalH);
    c.restore();
  }

  /* ------------------------------------------------------------------ */
  /* Customers                                                           */
  /* ------------------------------------------------------------------ */
  let curWorry = false;
  function face(c, x, y, mood, t, o) {
    o = Object.assign({}, o, { worry: curWorry });
    const er = o.er, es = o.es, my = o.my;
    c.save(); c.translate(x, y); c.lineCap = 'round'; c.lineJoin = 'round';
    const blink = (t % 3.6) < 0.12;
    for (let s = -1; s <= 1; s += 2) {
      const ex = s * es;
      if (mood === 'happy') {
        c.strokeStyle = '#241b2b'; c.lineWidth = 2.6; c.beginPath(); c.arc(ex, 2, er * 0.9, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
      } else if (mood === 'sick') {
        c.strokeStyle = '#241b2b'; c.lineWidth = 1.6; c.beginPath();
        for (let a = 0.3; a < 10; a += 0.5) { const r = a * er * 0.1, px = ex + Math.cos(a + t * 6 * s) * r, py = Math.sin(a + t * 6 * s) * r; if (a < 0.4) c.moveTo(px, py); else c.lineTo(px, py); }
        c.stroke();
      } else {
        c.fillStyle = '#fff'; c.strokeStyle = '#241b2b'; c.lineWidth = 1.6; c.beginPath(); c.ellipse(ex, 0, er, blink ? 0.7 : er * 1.15, 0, 0, TAU); c.fill(); c.stroke();
        if (!blink) { c.fillStyle = '#241b2b'; c.beginPath(); c.arc(ex + (o.look === undefined ? -1.6 : o.look), 0.6, mood === 'burnt' ? er * 0.3 : er * 0.55, 0, TAU); c.fill(); }
      }
      if (mood === 'angry') {
        c.strokeStyle = '#241b2b'; c.lineWidth = 3; c.beginPath(); c.moveTo(ex + s * er * 1.4, -er * 2.0); c.lineTo(ex - s * er * 1.3, -er * 0.95); c.stroke();
      }
    }
    if (mood === 'happy') {
      c.fillStyle = '#7a1f2b'; c.beginPath(); c.arc(0, my - 3, es * 0.62, 0, Math.PI); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,90,110,0.45)'; [-1, 1].forEach((s) => { c.beginPath(); c.ellipse(s * es * 1.55, my - 5, 4.5, 2.8, 0, 0, TAU); c.fill(); });
    } else if (mood === 'angry') {
      c.strokeStyle = '#3b1620'; c.lineWidth = 2.6; c.beginPath(); c.arc(0, my + 5, es * 0.5, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
    } else if (mood === 'sick') {
      c.strokeStyle = '#2a4a20'; c.lineWidth = 2.4; c.beginPath();
      for (let i = -3; i <= 3; i++) c.lineTo(i * es * 0.2, my + Math.sin(i * 1.7 + t * 10) * 2);
      c.stroke();
    } else if (mood === 'burnt') {
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, my, 3.6, 4.4, 0, 0, TAU); c.fill();
    } else {
      c.strokeStyle = '#3b1620'; c.lineWidth = 2.2; c.beginPath();
      if (o.worry) { for (let i = -3; i <= 3; i++) c.lineTo(i * es * 0.18, my + 1 + Math.sin(i * 2 + t * 22) * 1.4); }
      else { c.moveTo(-es * 0.35, my); c.lineTo(es * 0.35, my); }
      c.stroke();
    }
    if (o.worry && mood === 'wait') {
      c.fillStyle = '#8fd8ff'; const sy = -er * 2 + ((t * 20) % 8);
      c.beginPath(); c.moveTo(es * 1.9, sy - 5); c.quadraticCurveTo(es * 1.9 + 4, sy + 1, es * 1.9, sy + 3); c.quadraticCurveTo(es * 1.9 - 4, sy + 1, es * 1.9, sy - 5); c.fill();
    }
    c.restore();
  }

  const KINDS = {
    penguin(c, t, m, T, wv) {
      c.fillStyle = '#f08a24'; [-10, 9].forEach((x) => { c.beginPath(); c.ellipse(x, 33, 8, 3.4, 0, 0, TAU); c.fill(); });
      c.fillStyle = T('#2b3a55'); c.beginPath(); c.ellipse(0, 6, 27, 31, 0, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(-26, 8 - wv * 8, 7, 16, 0.5 - wv * 0.9, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(26, 10, 7, 16, -0.5, 0, TAU); c.fill();
      c.fillStyle = T('#f4f7fb'); c.beginPath(); c.ellipse(-3, 12, 18, 23, 0, 0, TAU); c.fill();
      c.fillStyle = '#e53935'; c.beginPath(); c.moveTo(-3, 0); c.lineTo(-11, -4); c.lineTo(-11, 5); c.closePath(); c.moveTo(-3, 0); c.lineTo(5, -4); c.lineTo(5, 5); c.closePath(); c.fill();
      c.fillStyle = '#f08a24'; c.beginPath(); c.moveTo(-12, -12); c.lineTo(-29, -6); c.lineTo(-12, -2); c.closePath(); c.fill();
      face(c, -4, -17, m, t, { er: 4.3, es: 8, my: 8, worry: false });
      c.fillStyle = '#1b1b24'; c.beginPath(); c.ellipse(0, -36, 18, 4, 0, 0, TAU); c.fill(); rr(c, -11, -50, 22, 15, 5); c.fill();
      c.fillStyle = '#c62a2f'; c.fillRect(-11, -40, 22, 3);
    },
    samurai(c, t, m, T) {
      c.fillStyle = '#27304f'; c.beginPath(); c.moveTo(-16, 8); c.lineTo(16, 8); c.lineTo(26, 32); c.lineTo(-26, 32); c.closePath(); c.fill();
      c.fillStyle = '#b3212e'; rr(c, -21, -6, 42, 22, 8); c.fill();
      c.fillStyle = '#f5ecd8'; c.beginPath(); c.moveTo(-7, -6); c.lineTo(0, 8); c.lineTo(7, -6); c.closePath(); c.fill();
      c.fillStyle = '#d9a441'; rr(c, 20, 6, 5, 11, 2); c.fill(); c.fillStyle = '#222'; rr(c, 22, 14, 4, 22, 2); c.fill();
      c.fillStyle = T('#f0c08a'); c.beginPath(); c.arc(0, -19, 18, 0, TAU); c.fill();
      c.fillStyle = '#15151c'; c.beginPath(); c.arc(0, -22, 18.5, Math.PI * 1.03, Math.PI * 1.97); c.closePath(); c.fill();
      c.beginPath(); c.ellipse(6, -42, 7, 5.5, 0.2, 0, TAU); c.fill();
      c.fillStyle = '#c62a2f'; c.fillRect(3, -40, 7, 2);
      face(c, 0, -19, m, t, { er: 3.8, es: 8, my: 11 });
      c.strokeStyle = '#15151c'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(-9, -4); c.quadraticCurveTo(0, -1, 9, -4); c.stroke();
    },
    grandma(c, t, m, T) {
      c.strokeStyle = '#8b97a6'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(22, 12); c.lineTo(35, -46); c.stroke();
      c.strokeStyle = '#eef6fb'; c.lineWidth = 4; c.stroke();
      c.fillStyle = '#d9a441'; c.beginPath(); c.arc(22, 13, 5, 0, TAU); c.fill();
      c.fillStyle = '#9b6bd1'; rr(c, -23, -2, 46, 34, 14); c.fill();
      c.fillStyle = '#fff'; [4, 14, 24].forEach((y) => { c.beginPath(); c.arc(0, y, 2, 0, TAU); c.fill(); });
      c.fillStyle = '#e8e8f2'; c.beginPath(); c.arc(0, -38, 11, 0, TAU); c.fill();
      c.fillStyle = T('#f6d4b0'); c.beginPath(); c.arc(0, -17, 18, 0, TAU); c.fill();
      c.fillStyle = '#e8e8f2'; c.beginPath(); c.arc(0, -23, 19, Math.PI * 1.02, Math.PI * 1.98); c.closePath(); c.fill();
      [-1, 1].forEach((s) => { c.beginPath(); c.arc(s * 17, -17, 5, 0, TAU); c.fill(); });
      face(c, 0, -17, m, t, { er: 3.6, es: 8, my: 11 });
      c.strokeStyle = '#5a3d2a'; c.lineWidth = 1.8; [-1, 1].forEach((s) => { c.beginPath(); c.arc(s * 8, -17, 6.4, 0, TAU); c.stroke(); });
      c.beginPath(); c.moveTo(-2, -17); c.lineTo(2, -17); c.stroke();
    },
    cat(c, t, m, T) {
      c.strokeStyle = T('#f29b3d'); c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(18, 26); c.quadraticCurveTo(38, 24 + Math.sin(t * 3) * 6, 36, 2); c.stroke();
      c.fillStyle = '#232733'; rr(c, -19, 2, 38, 30, 12); c.fill();
      c.fillStyle = '#fff'; rr(c, -36, 10, 20, 24, 3); c.fill(); c.fillStyle = '#c9cbd6'; for (let i = 0; i < 4; i++) c.fillRect(-33, 16 + i * 4.6, 14, 1.6);
      c.fillStyle = T('#f29b3d'); c.beginPath(); c.moveTo(-18, -22); c.lineTo(-15, -42); c.lineTo(-3, -30); c.closePath(); c.moveTo(18, -22); c.lineTo(15, -42); c.lineTo(3, -30); c.closePath(); c.fill();
      c.beginPath(); c.ellipse(0, -15, 21, 17, 0, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(160,80,10,0.55)'; c.lineWidth = 2.2; [-5, 0, 5].forEach((x) => { c.beginPath(); c.moveTo(x, -31); c.lineTo(x * 0.8, -25); c.stroke(); });
      c.fillStyle = '#fff6e6'; c.beginPath(); c.ellipse(0, -7, 10, 7, 0, 0, TAU); c.fill();
      face(c, 0, -17, m, t, { er: 4, es: 9, my: 9 });
      c.fillStyle = '#ff7a9a'; c.beginPath(); c.moveTo(-2.5, -10); c.lineTo(2.5, -10); c.lineTo(0, -7); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(40,30,30,0.7)'; c.lineWidth = 1.2; [-1, 1].forEach((s) => [-2, 2].forEach((d) => { c.beginPath(); c.moveTo(s * 8, -7 + d * 0.5); c.lineTo(s * 24, -9 + d * 4); c.stroke(); }));
      c.strokeStyle = '#e5b42a'; c.lineWidth = 2; c.beginPath(); c.arc(9, -17, 6.8, 0, TAU); c.stroke();
      c.lineWidth = 1; c.beginPath(); c.moveTo(15, -14); c.quadraticCurveTo(20, -2, 14, 8); c.stroke();
      c.fillStyle = '#7a1f3a'; c.beginPath(); c.ellipse(-2, -33, 17, 6, -0.15, 0, TAU); c.fill(); c.fillRect(-3, -41, 3, 5);
    },
    frog(c, t, m, T) {
      c.fillStyle = '#2b2f45'; rr(c, -22, -2, 44, 34, 11); c.fill();
      c.fillStyle = '#f4f4f8'; c.beginPath(); c.moveTo(-8, -2); c.lineTo(8, -2); c.lineTo(0, 14); c.closePath(); c.fill();
      c.fillStyle = '#e53935'; c.beginPath(); c.moveTo(0, 0); c.lineTo(-4, 5); c.lineTo(0, 22); c.lineTo(4, 5); c.closePath(); c.fill();
      c.fillStyle = '#7a4a2a'; rr(c, -40, 16, 20, 16, 3); c.fill(); c.strokeStyle = '#4a2a14'; c.lineWidth = 2; c.stroke();
      c.fillStyle = T('#6cc24a'); c.beginPath(); c.ellipse(0, -12, 24, 15, 0, 0, TAU); c.fill();
      [-12, 12].forEach((x) => { c.beginPath(); c.arc(x, -25, 9.5, 0, TAU); c.fill(); });
      face(c, 0, -25, m, t, { er: 5.6, es: 12, my: 17, look: -2 });
      c.fillStyle = 'rgba(0,0,0,0.12)'; c.beginPath(); c.arc(-3, -9, 1.4, 0, TAU); c.arc(3, -9, 1.4, 0, TAU); c.fill();
    },
  };
  const CUSTOMERS = [
    { id: 'penguin', name: 'Sir Waddles', pat: 1.0,
      happy: ['Flippin\' fantastic!', 'Waddle-done, chef!', '*aggressive flipper clap*'],
      wrong: ['I\'m a penguin, not THAT kind of fish.', 'Wrong. Fish-ly speaking.', 'Is this a prank? I hate pranks.'],
      angry: ['Complaint filed with the iceberg!', 'Cold service. Not the good kind.'],
      wasabi: ['My BEAK! MY BEAAAK!', 'That is not fish, that is a CRIME!'] },
    { id: 'samurai', name: 'Ronin Ron', pat: 1.15,
      happy: ['Honorable nigiri. I weep.', 'Your rice has... bushido.', 'Acceptable. Barely. Delicious.'],
      wrong: ['You dare serve me THIS?', 'Wrong dish. Choose wisely.', 'My sword is itching.'],
      angry: ['I have waited since the Edo period!', 'Dishonor on your cow!'],
      wasabi: ['Seppuku of my tongue!', 'The wasabi... has defeated me.'] },
    { id: 'grandma', name: 'Granny Katana', pat: 0.85,
      happy: ['Delicious, dearie! Have a mint.', 'You\'re too skinny. Great sushi though.', 'Reminds me of the war. Tasty.'],
      wrong: ['In my day we READ the order.', 'Wrong dish. Must I unsheathe?', 'Back in my day sushi was correct.'],
      angry: ['I\'ll fillet you, sonny!', 'Slow service! Sharpening my katana.'],
      wasabi: ['My dentures!!', 'Oh my stars and garters!'] },
    { id: 'cat', name: 'Whiskerton (critic)', pat: 0.9,
      happy: ['Adequate. Four stars of nine lives.', 'The rice... purrfection.', 'A mildly nice review shall be written.'],
      wrong: ['Tragic. I shall knock it off the table.', 'A culinary hairball.', 'Not what I ordered. Typical.'],
      angry: ['One star. Zero stars. Meow.', 'I am reviewing you on three sites!'],
      wasabi: ['HISSSSS!!', 'My whiskers are ON FIRE!'] },
    { id: 'frog', name: 'Kero-san (accountant)', pat: 1.0,
      happy: ['Ribbit-tastic! Expensing this.', 'Synergy achieved. Croak.', 'Fly-free and delicious.'],
      wrong: ['That is not on my quarterly order.', 'Ribbit?! Wrong dish.', 'I will CC your manager. It is you.'],
      angry: ['I have a 1pm meeting!', 'Circling back on how slow this is!'],
      wasabi: ['MY TONGUE IS NOT A FLY!', 'CROAK-A-LACK!'] },
  ];
  const GOLD_LINES = ['SHINY!! Take all my money!', 'Is this gold? ...I can eat gold.', 'Ooh, the fancy plate!'];
  const RANKS = [[0, 'Rice Rookie'], [1500, 'Wasabi Wimp'], [4000, 'Plate Spinner'], [8000, 'Nigiri Ninja'], [14000, 'Sashimi Samurai'], [22000, 'Kaiten Kaiju'], [34000, 'Grand Sushi Sensei']];
  function rankOf(s) { let r = RANKS[0][1]; for (const x of RANKS) if (s >= x[0]) r = x[1]; return r; }

  function tintFn(mood) {
    if (mood === 'angry') return (b) => PG.mix(b, '#ff4a3d', 0.42);
    if (mood === 'sick') return (b) => PG.mix(b, '#8fd16a', 0.55);
    if (mood === 'burnt') return (b) => PG.mix(b, '#2a2220', 0.8);
    return (b) => b;
  }
  /** draw a customer at seat position (x,y); cu = {def,mood,t,sq,rot,worry} */
  function drawCust(c, cu, x, y, wv) {
    const mood = cu.mood, T = tintFn(mood);
    curWorry = !!cu.worry;
    c.save();
    c.translate(x, y);
    if (cu.rot) c.rotate(cu.rot);
    c.scale(1 + (1 - cu.sq) * 0.5, cu.sq);
    KINDS[cu.def.id](c, cu.t, mood, T, wv || 0);
    c.restore();
    if (mood === 'angry') {
      for (let i = 0; i < 2; i++) { const k = ((cu.t * 1.3 + i * 0.5) % 1); c.globalAlpha = 1 - k; c.fillStyle = '#fff'; c.beginPath(); c.arc(x - 14 + i * 28, y - 48 - k * 22, 4 + k * 7, 0, TAU); c.fill(); }
      c.globalAlpha = 1;
      txt(c, '#!', x + 18, y - 48, { size: 16, color: '#ff3b30', stroke: '#fff', rotate: Math.sin(cu.t * 20) * 0.3 });
    } else if (mood === 'burnt') {
      for (let i = 0; i < 3; i++) { const k = ((cu.t * 0.9 + i * 0.33) % 1); c.globalAlpha = (1 - k) * 0.6; c.fillStyle = '#555'; c.beginPath(); c.arc(x + Math.sin(k * 6 + i) * 10, y - 40 - k * 36, 6 + k * 10, 0, TAU); c.fill(); }
      c.globalAlpha = 1;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Cached art: kitchen background, puffs, vignette                     */
  /* ------------------------------------------------------------------ */
  const BG = PG.offscreen(W, H, (c) => {
    const rnd = PG.seeded(7);
    let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#f3e2c0'); g.addColorStop(1, '#dcbf90');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(120,80,40,0.10)'; c.lineWidth = 1;
    for (let x = 0; x < W; x += 32) { c.beginPath(); c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, H); c.stroke(); }
    for (let y = 0; y < H; y += 32) { c.beginPath(); c.moveTo(0, y + 0.5); c.lineTo(W, y + 0.5); c.stroke(); }
    // HUD strip wood
    g = c.createLinearGradient(0, 0, 0, 58); g.addColorStop(0, '#47291a'); g.addColorStop(1, '#2d190f');
    c.fillStyle = g; c.fillRect(0, 0, W, 58);
    c.fillStyle = '#e0a73a'; c.fillRect(0, 58, W, 3); c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(0, 61, W, 5);
    c.strokeStyle = 'rgba(255,255,255,0.05)'; c.lineWidth = 2;
    for (let i = 0; i < 18; i++) { const y = rnd() * 56; c.beginPath(); c.moveTo(rnd() * W, y); c.lineTo(rnd() * W, y + rnd() * 3); c.stroke(); }
    // bunting
    c.strokeStyle = '#6b4226'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 62); c.quadraticCurveTo(W / 2, 74, W, 62); c.stroke();
    for (let i = 0; i < 24; i++) {
      const x = 20 + i * 40, yy = 62 + Math.sin((x / W) * Math.PI) * 9;
      c.fillStyle = i % 3 === 0 ? '#c62a2f' : i % 3 === 1 ? '#fff6e0' : '#2a6f7a';
      c.beginPath(); c.moveTo(x - 9, yy); c.lineTo(x + 9, yy); c.lineTo(x, yy + 12); c.closePath(); c.fill();
    }
    // counter wood
    g = c.createLinearGradient(0, TOP, 0, TOP + 4 * BAND); g.addColorStop(0, '#8a5a34'); g.addColorStop(1, '#6b4226');
    c.fillStyle = g; c.fillRect(0, TOP, BELT_R + 4, 4 * BAND);
    c.strokeStyle = 'rgba(40,20,8,0.18)'; c.lineWidth = 1.4;
    for (let i = 0; i < 90; i++) { const y = TOP + rnd() * 4 * BAND, x = rnd() * BELT_R; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 30 + rnd() * 90, y + (rnd() - 0.5) * 2); c.stroke(); }
    for (let i = 0; i < 4; i++) {
      const cy = LANE_Y[i], y0 = TOP + i * BAND;
      c.fillStyle = 'rgba(255,230,180,0.14)'; c.fillRect(0, y0, BELT_R + 4, 3);
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(0, y0 + BAND - 3, BELT_R + 4, 3);
      g = c.createLinearGradient(0, cy - 30, 0, cy + 30); g.addColorStop(0, '#d9dee8'); g.addColorStop(0.5, '#8d96a8'); g.addColorStop(1, '#5d6577');
      c.fillStyle = g; rr(c, 58, cy - 31, 718, 62, 10); c.fill();
      c.fillStyle = '#2b2d38'; rr(c, 62, cy - 27, 710, 54, 7); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(62, cy - 27, 710, 7);
      c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(62, cy + 14, 710, 12);
      // booth
      c.fillStyle = '#f8efd8'; c.fillRect(778, y0, W - 778, BAND);
      c.strokeStyle = '#8a5a34'; c.lineWidth = 3;
      for (let x = 778; x < W; x += 46) { c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y0 + BAND); c.stroke(); }
      for (let y = y0 + 23; y < y0 + BAND; y += 23) { c.beginPath(); c.moveTo(778, y); c.lineTo(W, y); c.stroke(); }
      c.fillStyle = 'rgba(255,200,120,0.18)'; c.fillRect(778, y0, W - 778, BAND);
      c.fillStyle = '#4b2a18'; c.fillRect(778, y0, 6, BAND); c.fillRect(778, y0, W - 778, 6); c.fillRect(778, y0 + BAND - 4, W - 778, 4);
      c.fillStyle = '#c62a2f'; c.beginPath(); c.ellipse(CUST_X, y0 + BAND - 11, 40, 9, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.2)'; c.beginPath(); c.ellipse(CUST_X, y0 + BAND - 14, 34, 5, 0, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(944, cy + 33, 8, 3, 0, 0, TAU); c.fill();
      // noren doorway
      c.fillStyle = '#25140e'; c.fillRect(0, y0, 62, BAND);
      c.fillStyle = '#c62a2f'; rr(c, 4, y0 + 8, 54, 54, 4); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(20, y0 + 8, 2, 54); c.fillRect(40, y0 + 8, 2, 54);
      c.fillStyle = '#fff6e0'; c.beginPath(); c.arc(31, y0 + 28, 6, 0, TAU); c.fill();
    }
    // bottom kitchen
    g = c.createLinearGradient(0, 440, 0, H); g.addColorStop(0, '#2f5a66'); g.addColorStop(1, '#1d3a44');
    c.fillStyle = g; c.fillRect(0, TOP + 4 * BAND, W, H - (TOP + 4 * BAND));
    c.strokeStyle = 'rgba(255,255,255,0.1)'; c.lineWidth = 1.5;
    for (let x = 0; x < W; x += 30) { c.beginPath(); c.moveTo(x, 440); c.lineTo(x, H); c.stroke(); }
    for (let y = 440; y < H; y += 30) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    c.fillStyle = '#4b2a18'; c.fillRect(0, 440, W, 10); c.fillStyle = '#e0a73a'; c.fillRect(0, 440, W, 2);
    // bamboo steamers + pot
    for (let i = 0; i < 3; i++) {
      c.fillStyle = i % 2 ? '#c89b52' : '#d8ad62'; rr(c, 214, 468 + i * 19, 74, 19, 4); c.fill();
      c.strokeStyle = '#8a6128'; c.lineWidth = 1.6; for (let x = 222; x < 286; x += 8) { c.beginPath(); c.moveTo(x, 471 + i * 19); c.lineTo(x, 484 + i * 19); c.stroke(); }
    }
    c.fillStyle = '#556070'; rr(c, 208, 524, 86, 16, 4); c.fill();
    // hooks with ladles
    c.strokeStyle = '#c9cbd6'; c.lineWidth = 3; c.lineCap = 'round';
    [330, 380, 430].forEach((x, i) => { c.beginPath(); c.moveTo(x, 456); c.lineTo(x, 478 + i * 3); c.stroke(); c.fillStyle = '#c9cbd6'; c.beginPath(); c.ellipse(x, 484 + i * 3, 8, 6, 0, 0, TAU); c.fill(); });
    c.fillStyle = 'rgba(0,0,0,0.15)'; c.fillRect(0, 450, W, 8);
  });

  const PUFF = PG.offscreen(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  }, 1);
  const VIGN = PG.offscreen(W, H, (c) => {
    const g = c.createRadialGradient(W / 2, H / 2, 160, W / 2, H / 2, 620); g.addColorStop(0, 'rgba(255,90,0,0)'); g.addColorStop(1, 'rgba(255,60,20,0.85)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }, 1);

  /* ------------------------------------------------------------------ */
  /* Music                                                               */
  /* ------------------------------------------------------------------ */
  function makeSong(stage, fever) {
    const chords = [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]]; // Dm Bb Gm A
    const sc = [74, 76, 77, 81, 82, 86, 88];
    const r = PG.seeded(31 + stage * 3);
    const bass = [], arp = [], lead = [];
    const motif = [];
    for (let i = 0; i < 16; i++) motif.push(i % 2 === 0 && r() < 0.7 ? sc[Math.floor(r() * 6)] : 0);
    chords.forEach((ch, bar) => {
      for (let i = 0; i < 16; i++) {
        const on = [1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1][i];
        bass.push(on ? ch[0] - (i === 5 || i === 13 ? 0 : 12) : 0);
        arp.push((stage >= 1 || fever) && i % 2 === 1 ? ch[(i >> 1) % 3] + 24 : 0);
        let n = bar === 3 ? (i % 4 === 0 ? sc[(i >> 2) + 2] : 0) : motif[i];
        if (fever && n) n += 12;
        lead.push(n);
      }
    });
    const drums = fever ? 'k.hhs.hhk.hhskhh' : stage < 2 ? 'k...s...k...s.h.' : 'k.h.s.h.k.h.s.hk';
    return { bpm: BPMS[stage], bass, arp, lead, leadType: fever ? 'square' : 'triangle', drums };
  }

  /* ------------------------------------------------------------------ */
  /* State                                                               */
  /* ------------------------------------------------------------------ */
  const S = { mode: 'title', t: 0 };
  let best = PG.save.get('sushi-best', 0);
  let dishes = [], cust = [null, null, null, null], flying = [], rings = [], steam = [];
  const demo = { dishes: [], cust: [] };

  function resetState() {
    Object.assign(S, {
      clock: 0, run: 0, stage: 0, bpm: BPMS[0], t0: 0.08, nextArr: 0, lanesOpen: 3, score: 0, shown: 0, lives: 3, combo: 0, bestCombo: 0,
      mult: 1, fever: 0, feverOn: false, feverT: 0, served: 0, perfects: 0, dodged: 0, golds: 0, steps: 0,
      laneLast: [-9, -9, -9, -9], laneCd: [0, 0, 0, 0], laneFlash: [0, 0, 0, 0], seatT: [0, 0, 0, 0], cur: 1,
      runLeft: 0, runDir: 1, runLane: 0, nextGold: 20, trans: null, quote: null, hint: 1, heartHit: 0, chefPunch: 0, comboPop: 0,
      banner: null, dyT: 0, overT: 0, killer: '', newBest: false, wasabiBooms: 0, lastTarget: 0, steamT: 0,
    });
    dishes = []; cust = [null, null, null, null]; flying = []; rings = [];
  }
  resetState();

  const beat = () => 60 / S.bpm;
  const travel = () => 4 * beat();
  const dishV = () => (HIT_X - SPAWN_X) / travel();
  const nextBeatTime = (t) => S.t0 + Math.ceil((t - S.t0) / beat() - 1e-6) * beat();
  function hit(sec) { game.hitstop(sec); S.clock += sec; }

  function startMusic(stage, feverOn) { audio.music.start(makeSong(stage, feverOn)); }

  function startGame() {
    resetState();
    S.mode = 'play';
    S.nextArr = S.t0 + Math.ceil((1.7 - S.t0) / (beat() / 2)) * (beat() / 2);
    fx.clear();
    audio.unlock(); audio.sfx('powerup');
    startMusic(0, false);
    seatCustomer(1, true);
    game.report('start');
  }

  /* ---------- customers ---------- */
  function orderPool() { return DISH_IDS.slice(0, S.stage === 0 ? 3 : S.stage === 1 ? 4 : 5); }
  function seatCustomer(l, first) {
    const used = cust.filter(Boolean).map((c) => c.def);
    let def; let n = 0;
    do { def = pick(CUSTOMERS); n++; } while (used.indexOf(def) >= 0 && n < 20);
    const pool = orderPool();
    const pmax = first ? 22 : Math.max(7.5, (15 - S.stage * 1.1) * def.pat);
    cust[l] = { lane: l, def, order: first ? 'salmon' : pick(pool), pat: 1, pmax, state: 'enter', t: 0, lt: 0, ox: 140, oy: 0, sq: 1, rot: 0, mood: 'wait', ov: 0, ovMood: 'wait', leaveKind: '', counted: false };
    audio.sfx('plop', 1.2);
  }
  function say(cu, kind, col) {
    const line = pick(cu.def[kind]);
    S.quote = { name: cu.def.name, line, t: 0, col: col || '#ffe08a' };
  }
  function loseLife(cu, why) {
    S.lives--; S.heartHit = 1; S.killer = why;
    fx.shake(9); fx.flash('#ff2a2a', 0.35); audio.sfx('hurt');
    if (S.lives <= 0) {
      S.mode = 'dying'; S.dyT = 0; audio.music.stop(); audio.sfx('lose');
      fx.flash('#ffffff', 0.6); fx.shake(16);
    }
  }
  function leaveCustomer(cu, kind) {
    cu.state = 'leave'; cu.leaveKind = kind; cu.lt = 0;
    cu.mood = kind === 'happy' ? 'happy' : kind === 'burnt' ? 'burnt' : 'angry';
  }
  function seatX(cu) { return CUST_X + cu.ox; }

  /* ---------- dishes ---------- */
  function addDish(l, type, A) {
    if (dishes.length > 26) return;
    dishes.push({ lane: l, type, tArr: A, v: dishV(), x: SPAWN_X, done: false, ph: rand(0, TAU), age: 0 });
    S.laneLast[l] = A;
  }
  function hasMatch(l) {
    const cu = cust[l];
    for (const d of dishes) if (d.lane === l && !d.done && (d.type === cu.order || d.type === 'gold') && d.tArr > S.clock - 0.15) return true;
    return false;
  }
  function decoyType(l) {
    const r = Math.random();
    if (S.stage >= 1 && S.clock > 10 && r < 0.1 + S.stage * 0.015) return 'wasabi';
    if (S.clock > S.nextGold && r > 0.5) { S.nextGold = S.clock + rand(26, 40); return 'gold'; }
    return pick(orderPool());
  }
  function placeNeed(A, needs) { const l = pick(needs); addDish(l, cust[l].order, A); }
  function placeDecoy(A) {
    const lanes = [];
    for (let l = 0; l < S.lanesOpen; l++) if (A - S.laneLast[l] >= beat() * 0.95) lanes.push(l);
    if (!lanes.length) return;
    const withC = lanes.filter((l) => cust[l] && cust[l].state !== 'leave');
    const l = withC.length && Math.random() < 0.8 ? pick(withC) : pick(lanes);
    addDish(l, decoyType(l), A);
  }

  /* ---------- scoring & serving ---------- */
  function grade(e) { return e <= PERF ? 'perfect' : e <= GOODW ? 'good' : 'ok'; }
  const GCOL = { perfect: '#fff176', good: '#8dff9a', ok: '#9fd8ff', miss: '#ff6b6b' };
  const GBASE = { perfect: 300, good: 150, ok: 60 }, GFEV = { perfect: 0.16, good: 0.09, ok: 0.04 };
  function ringAt(x, y, col) { rings.push({ x, y, t: 0, col }); }
  function breakCombo() {
    if (S.combo >= 3) fx.text(HIT_X - 90, LANE_Y[S.cur] - 38, 'combo lost', { size: 16, color: '#ffccbc', life: 0.7 });
    S.combo = 0; S.mult = 1; if (!S.feverOn) S.fever *= 0.6;
  }
  function addScore(p, x, y, col, size) {
    S.score += p;
    fx.text(x, y, '+' + p, { size: size || 22, color: col, life: 0.9 });
  }
  function startFever() {
    S.feverOn = true; S.feverT = FEVER_LEN; S.fever = 1;
    S.banner = { text: 'RUSH HOUR!', sub: 'SCORE x2', t: 0, col: '#ffd23f' };
    fx.flash('#ff9a1c', 0.5); fx.shake(10); audio.sfx('powerup'); audio.sfx('boing', 1.2);
    requestMusic();
  }
  function endFever() {
    S.feverOn = false; S.fever = 0;
    S.banner = { text: 'Rush hour over', sub: 'phew.', t: 0, col: '#9fd8ff' };
    requestMusic();
  }
  function requestMusic() { if (!S.trans) S.trans = { at: nextBeatTime(S.clock + 0.3) }; }

  function whiff(l) {
    S.laneCd[l] = 0.28;
    S.laneFlash[l] = -1;
    audio.sfx('click', 0.6);
    fx.text(HIT_X, LANE_Y[l] - 36, 'MISS', { size: 24, color: GCOL.miss, life: 0.7 });
    if (S.combo > 0) breakCombo();
  }

  function serve(l) {
    if (S.laneCd[l] > 0 || l >= 4) return;
    S.cur = l; S.chefPunch = 0.22;
    let best = null, bd = 9;
    for (const d of dishes) if (d.lane === l && !d.done) { const e = Math.abs(S.clock - d.tArr); if (e < bd) { bd = e; best = d; } }
    if (!best || bd > OKW) { whiff(l); return; }
    const cu = cust[l];
    const y = LANE_Y[l];
    best.done = true;
    S.hint = 0;
    S.laneFlash[l] = 1;
    if (!cu || cu.state === 'leave') {
      flying.push({ x: HIT_X, y, tx: HIT_X + 80, ty: y - 40, t: 0, type: best.type, back: false });
      fx.text(HIT_X, y - 36, 'nobody there!', { size: 16, color: '#ffffff', life: 0.7 });
      return;
    }
    const g = grade(bd);
    flying.push({ x: HIT_X, y, tx: seatX(cu) - 10, ty: y - 4, t: 0, type: best.type, back: false });
    if (best.type === 'wasabi') return boom(cu, y);
    if (best.type === 'gold' || best.type === cu.order) return success(cu, g, best.type === 'gold', y);
    // wrong dish
    breakCombo();
    cu.pat = Math.max(0.05, cu.pat - 0.3);
    cu.ov = 1.2; cu.ovMood = 'sick'; cu.sq = 0.7;
    fx.text(HIT_X, y - 36, 'WRONG!', { size: 28, color: GCOL.miss, life: 0.9 });
    fx.burst(seatX(cu) - 10, y - 10, { count: 12, color: ['#8fd16a', '#c8e88a', '#ffffff'], speed: 180, gravity: 380, size: 4, life: 0.6 });
    fx.shake(5); audio.sfx('blep'); hit(0.04);
    say(cu, 'wrong', '#ffb3a7');
  }

  function success(cu, g, gold, y) {
    S.combo++; S.bestCombo = Math.max(S.bestCombo, S.combo); S.served++;
    S.mult = 1 + Math.min(Math.floor(S.combo / 4), 8) * 0.25;
    if (g === 'perfect') S.perfects++;
    if (gold) S.golds++;
    let pts = gold ? 1000 : GBASE[g];
    pts = Math.round(pts * S.mult * (S.feverOn ? 2 : 1));
    const x = HIT_X, cx = seatX(cu);
    addScore(pts, cx - 30, y - 50, gold ? '#ffd23f' : '#ffffff', gold ? 30 : 22);
    fx.text(x, y - 36, gold ? 'GOLDEN!!' : g.toUpperCase() + '!', { size: g === 'perfect' || gold ? 34 : 26, color: gold ? '#ffd23f' : GCOL[g], life: 0.9 });
    ringAt(x, y, GCOL[g]);
    fx.burst(cx - 10, y - 10, { count: g === 'perfect' || gold ? 22 : 12, color: gold ? ['#ffd23f', '#fff7c2', '#ffa400'] : ['#fff176', '#ffd54f', '#ffffff', '#ff8a4c'], speed: 280, gravity: 240, size: 4, shape: 'square', life: 0.8 });
    audio.sfx('chime', [0, 2, 4, 7, 9, 12, 14, 16][Math.min(S.combo - 1, 7)]);
    if (g === 'perfect') { audio.sfx('coin'); fx.shake(3); }
    if (gold) { audio.sfx('powerup'); fx.flash('#ffd23f', 0.35); fx.shake(7); hit(0.05); }
    if (!S.feverOn) { S.fever = Math.min(1, S.fever + (gold ? 0.25 : GFEV[g])); }
    S.comboPop = 1;
    cu.pat = 1; leaveCustomer(cu, 'happy');
    say(cu, 'happy');
    if (gold) S.quote = { name: cu.def.name, line: pick(GOLD_LINES), t: 0, col: '#ffd23f' };
    if (!S.feverOn && S.fever >= 1) startFever();
  }

  function boom(cu, y) {
    const cx = seatX(cu);
    S.wasabiBooms++;
    breakCombo(); S.fever *= 0.7;
    fx.burst(cx, y - 10, { count: 40, color: ['#ff9a1c', '#ffd23f', '#ff4a1c', '#7bc43a', '#ffffff'], speed: 460, gravity: 160, size: 7, life: 0.9 });
    fx.burst(cx, y - 10, { count: 14, color: ['#555', '#333'], speed: 200, gravity: -60, size: 12, life: 1.2, shape: 'circle' });
    fx.text(cx - 40, y - 50, 'KABOOM!', { size: 34, color: '#ff9a1c', life: 1.1 });
    audio.sfx('explode'); fx.shake(18); fx.flash('#fff0b0', 0.8); hit(0.08);
    say(cu, 'wasabi', '#ff9a8a');
    leaveCustomer(cu, 'burnt');
    loseLife(cu, 'blown up by their own wasabi bomb');
  }

  function angryLeave(cu) {
    leaveCustomer(cu, 'angry');
    say(cu, 'angry', '#ff8a7a');
    fx.text(seatX(cu) - 40, LANE_Y[cu.lane] - 54, 'ANGRY!', { size: 28, color: '#ff4a3d', life: 1 });
    breakCombo();
    loseLife(cu, 'rage-quit by ' + cu.def.name);
  }

  /* ---------- update ---------- */
  function updateField(dt, live) {
    // customers
    for (let l = 0; l < 4; l++) {
      const cu = cust[l];
      if (!cu) {
        if (!live) continue;
        if (l < S.lanesOpen && S.mode === 'play') {
          S.seatT[l] -= dt;
          const alive = cust.filter(Boolean).length;
          const maxC = [2, 3, 3, 4, 4, 4, 4][S.stage];
          if (S.seatT[l] <= 0 && alive < maxC) seatCustomer(l, false);
        }
        continue;
      }
      cu.t += dt;
      cu.sq = PG.damp(cu.sq, 1, 12, dt);
      if (cu.state === 'enter') {
        cu.lt += dt; cu.ox = 140 * (1 - PG.ease.outBack(Math.min(1, cu.lt / 0.55)));
        if (cu.lt > 0.55) { cu.state = 'wait'; cu.ox = 0; cu.lt = 0; }
      } else if (cu.state === 'wait') {
        if (S.mode === 'play') cu.pat -= dt / cu.pmax;
        cu.mood = cu.ov > 0 ? cu.ovMood : 'wait';
        if (cu.ov > 0) cu.ov -= dt;
        if (cu.pat <= 0 && S.mode === 'play') angryLeave(cu);
      } else {
        cu.lt += dt;
        if (cu.leaveKind === 'happy') {
          cu.oy = -Math.abs(Math.sin(cu.lt * 11)) * 14 * Math.max(0, 1 - cu.lt * 1.4);
          if (cu.lt > 0.7) cu.ox += (cu.lt - 0.7) * 700 * dt;
        } else if (cu.leaveKind === 'burnt') {
          cu.oy -= 340 * dt * Math.min(1, cu.lt * 2); cu.rot += dt * 9; cu.ox += dt * 120;
        } else {
          cu.ox += Math.sin(cu.lt * 40) * 1.2;
          if (cu.lt > 0.8) cu.ox += (cu.lt - 0.8) * 600 * dt;
        }
        if (cu.ox > 200 || cu.oy < -160 || cu.lt > 2) { cust[l] = null; S.seatT[l] = rand(0.7, 1.5) * (1 - S.stage * 0.07); }
      }
    }
    // dishes
    const v = dishV();
    for (let i = dishes.length - 1; i >= 0; i--) {
      const d = dishes[i];
      d.age += dt;
      d.x = HIT_X - d.v * (d.tArr - S.clock);
      if (!d.done && S.clock > d.tArr + OKW && !d.passed) {
        d.passed = true;
        const cu = cust[d.lane];
        if (live && S.mode === 'play') {
          if (d.type === 'wasabi') { S.dodged++; fx.text(HIT_X + 20, LANE_Y[d.lane] - 34, 'dodged!', { size: 18, color: '#b9f27a', life: 0.8 }); S.score += 50; audio.sfx('tick', 1.6); }
          else if (cu && cu.state === 'wait' && (d.type === cu.order || d.type === 'gold')) {
            cu.pat -= 0.28; breakCombo();
            fx.text(HIT_X, LANE_Y[d.lane] - 36, 'MISS', { size: 28, color: GCOL.miss, life: 0.8 });
            audio.sfx('hit', 0.8); fx.shake(3); cu.sq = 0.8;
          }
        }
      }
      if (d.x > BELT_R + 50 || (d.done && d.age > 0.01)) dishes.splice(i, 1);
    }
    for (let i = flying.length - 1; i >= 0; i--) { flying[i].t += dt; if (flying[i].t > 0.2) flying.splice(i, 1); }
    for (let i = rings.length - 1; i >= 0; i--) { rings[i].t += dt; if (rings[i].t > 0.45) rings.splice(i, 1); }
    for (let l = 0; l < 4; l++) { S.laneCd[l] = Math.max(0, S.laneCd[l] - dt); S.laneFlash[l] = PG.approach(S.laneFlash[l], 0, dt * 5); }
  }

  function updateSteam(dt) {
    S.steamT -= dt;
    if (S.steamT <= 0) {
      S.steamT = 0.16;
      steam.push({ x: 250 + rand(-16, 16), y: 466, r: rand(18, 30), vy: -rand(22, 40), t: 0, max: rand(2.2, 3.4), layer: 1 });
      if (steam.length < 40) steam.push({ x: rand(0, W), y: H + 20, r: rand(46, 80), vy: -rand(10, 18), t: 0, max: rand(8, 12), layer: 0 });
    }
    for (let i = steam.length - 1; i >= 0; i--) {
      const s = steam[i]; s.t += dt; s.y += s.vy * dt; s.x += Math.sin(s.t * 1.3 + s.r) * 9 * dt;
      if (s.t > s.max) steam.splice(i, 1);
    }
  }

  function stageUpCheck() {
    S.run += 0; // run time tracks the clock
    const target = Math.min(6, Math.floor(S.clock / STAGE_LEN));
    if (target > S.stage && !S.trans) { S.trans = { at: nextBeatTime(S.clock + 0.3), stage: target }; }
  }
  function applyTrans() {
    const tr = S.trans; S.trans = null;
    const oldBpm = S.bpm;
    if (tr.stage !== undefined) {
      S.stage = tr.stage;
      S.banner = { text: 'TEMPO UP!', sub: BPMS[S.stage] + ' BPM', t: 0, col: '#ff8a4c' };
      fx.flash('#ffffff', 0.35); fx.shake(6); audio.sfx('whoosh', 0.8);
      if (S.stage >= 2 && S.lanesOpen < 4) { S.lanesOpen = 4; S.seatT[3] = 0.5; fx.text(W / 2, 200, 'NEW LANE OPEN!', { size: 34, color: '#8dff9a', life: 1.6 }); }
    }
    const nb = BPMS[S.stage];
    const t0n = tr.at, halfN = 60 / nb / 2;
    if (nb !== oldBpm) {
      for (const d of dishes) {
        if (d.done) continue;
        let n = Math.ceil((d.tArr - t0n) / halfN - 1e-6), A = t0n + n * halfN;
        if (A < S.clock + 0.3) A += halfN;
        d.v = (HIT_X - d.x) / Math.max(0.25, A - S.clock);
        if (d.x > HIT_X - 4) d.v = (HIT_X - SPAWN_X) / (4 * 60 / nb);
        d.tArr = A;
      }
      S.bpm = nb;
      S.nextArr = t0n + Math.ceil((S.clock + 1.2 - t0n) / halfN) * halfN;
    }
    S.t0 = t0n;
    startMusic(S.stage, S.feverOn);
  }

  function playInput() {
    for (let l = 0; l < 4; l++) if (input.pressed(LANE_KEYS[l], LANE_DIG[l])) serve(l);
    if (input.pressed('ArrowUp')) S.cur = (S.cur + 3) % 4;
    if (input.pressed('ArrowDown')) S.cur = (S.cur + 1) % 4;
    if (input.pressed('Space', 'Enter', 'ArrowRight', 'ArrowLeft')) serve(S.cur);
    const p = input.pointer;
    if (p.pressed && p.y >= TOP && p.y < TOP + 4 * BAND) serve(clamp(Math.floor((p.y - TOP) / BAND), 0, 3));
  }

  function steps(dt) {
    S.clock += dt;
    S.chefPunch = Math.max(0, S.chefPunch - dt);
    S.comboPop = Math.max(0, S.comboPop - dt * 3);
    S.heartHit = Math.max(0, S.heartHit - dt * 2);
    S.shown += (S.score - S.shown) * Math.min(1, dt * 10); if (Math.abs(S.score - S.shown) < 1) S.shown = S.score;
    if (S.quote) { S.quote.t += dt; if (S.quote.t > 3.2) S.quote = null; }
    if (S.banner) { S.banner.t += dt; if (S.banner.t > 1.8) S.banner = null; }
    if (S.trans && S.clock >= S.trans.at - 0.08) applyTrans();
    if (S.feverOn) { S.feverT -= dt; S.fever = Math.max(0, S.feverT / FEVER_LEN); if (S.feverT <= 0) endFever(); }
    stageUpCheck();
    const half = beat() / 2;
    let guard = 0;
    while (S.nextArr - travel() <= S.clock && guard++ < 6) { spawnStepFull(S.nextArr); S.nextArr += half; }
  }

  function spawnStepFull(A) {
    const half = beat() / 2, idx = Math.round((A - S.t0) / half), odd = idx & 1;
    S.steps++;
    const ok = (l) => l < S.lanesOpen && A - S.laneLast[l] >= beat() * 0.95;
    const needs = [];
    for (let l = 0; l < 4; l++) if (cust[l] && cust[l].state !== 'leave' && ok(l) && !hasMatch(l)) needs.push(l);
    if (S.runLeft > 0) {
      const l = S.runLane; S.runLeft--; S.runLane += S.runDir;
      if (S.runLane < 0 || S.runLane >= S.lanesOpen) S.runLeft = 0;
      if (l >= 0 && l < S.lanesOpen && ok(l) && !odd) {
        const cu = cust[l];
        addDish(l, cu && cu.state !== 'leave' && !hasMatch(l) ? cu.order : pick(orderPool()), A);
      }
      return;
    }
    if (S.steps > 6 && idx % 16 === 0 && S.stage >= 1 && Math.random() < 0.55) {
      S.runLeft = 3 + (S.stage > 2 ? 1 : 0); S.runDir = Math.random() < 0.5 ? 1 : -1;
      S.runLane = S.runDir > 0 ? 0 : S.lanesOpen - 1;
      return;
    }
    let p = 0.5 + 0.05 * S.stage + (S.feverOn ? 0.14 : 0);
    if (odd) p = S.stage >= 1 ? p * 0.4 : 0;
    const tut = S.steps <= 5 && S.stage === 0;
    if (tut) p = odd ? 0 : 1;
    if (Math.random() > p) return;
    if (needs.length && (tut || Math.random() < 0.72)) placeNeed(A, needs);
    else if (!tut) placeDecoy(A);
  }

  const scene = {
    enter() { S.mode = 'title'; S.t = 0; initDemo(); audio.music.start(makeSong(0, false)); },
    update(dt) {
      S.t += dt;
      updateSteam(dt);
      if (S.mode === 'title') {
        updateDemo(dt);
        if (input.confirm() || input.pressed('KeyA', 'KeyS', 'KeyD', 'KeyF')) startGame();
      } else if (S.mode === 'play') {
        playInput();
        steps(dt);
        updateField(dt, true);
      } else if (S.mode === 'dying') {
        S.dyT += dt;
        const d2 = dt * 0.35;
        S.clock += d2; updateField(d2, false);
        S.shown += (S.score - S.shown) * Math.min(1, dt * 10);
        if (S.dyT > 1.7) {
          S.mode = 'over'; S.overT = 0;
          S.newBest = S.score > best;
          if (S.newBest) { best = S.score; PG.save.set('sushi-best', best); audio.sfx('win'); }
          S.shown = S.score;
          game.report('gameover', { score: S.score, best: best });
        }
      } else if (S.mode === 'over') {
        S.overT += dt;
        if (S.overT > 0.8 && input.confirm()) startGame();
      }
    },
    draw(c) { drawWorld(c); },
    drawUI(c) {
      if (S.mode === 'title') drawTitle(c);
      else { drawHUD(c); if (S.mode === 'over') drawOver(c); }
    },
  };

  /* ---------- title demo ---------- */
  function initDemo() {
    demo.dishes = [];
    for (let l = 0; l < 4; l++) for (let i = 0; i < 4; i++) demo.dishes.push({ lane: l, type: DISH_IDS[(l * 3 + i * 2) % DISH_IDS.length], x: 90 + i * 190 + l * 47, ph: rand(0, 6) });
    demo.cust = CUSTOMERS.slice(0, 4).map((def, i) => ({ def, mood: 'wait', t: i * 1.3, sq: 1, rot: 0, k: i }));
  }
  function updateDemo(dt) {
    for (const d of demo.dishes) { d.x += 120 * dt; if (d.x > BELT_R + 50) { d.x = SPAWN_X - 30; d.type = pick(DISH_IDS); } }
    demo.cust.forEach((cu, i) => { cu.t += dt; const m = Math.floor((S.t + i * 1.7) / 2.2) % 4; cu.mood = ['wait', 'happy', 'wait', 'angry'][m]; });
  }

  /* ------------------------------------------------------------------ */
  /* Drawing                                                             */
  /* ------------------------------------------------------------------ */
  function beatPhase() { const b = (S.clock - S.t0) / beat(); return ((b % 1) + 1) % 1; }

  function drawBelts(c, speed, t) {
    c.save();
    c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = 3;
    const off = (t * speed) % 36;
    for (let l = 0; l < 4; l++) {
      const y = LANE_Y[l];
      c.beginPath();
      for (let x = 64 + off - 36; x < BELT_R; x += 36) { if (x < 64) continue; c.moveTo(x, y - 24); c.lineTo(x, y + 24); }
      c.stroke();
    }
    c.restore();
  }

  function drawRing(c, l, pulse, fever, active) {
    const y = LANE_Y[l], open = l < S.lanesOpen || S.mode === 'title';
    const fl = S.laneFlash[l];
    c.save();
    c.fillStyle = fever ? 'rgba(255,170,40,0.18)' : 'rgba(255,255,255,0.08)';
    rr(c, HIT_X - 34, y - 26, 68, 52, 8); c.fill();
    const r = 25 + pulse * 3 + (fl > 0 ? fl * 5 : 0);
    c.lineWidth = active ? 5 : 3.5;
    c.strokeStyle = fl < 0 ? '#ff5a5a' : fl > 0 ? '#ffffff' : fever ? '#ffd23f' : active ? '#ffe08a' : 'rgba(255,255,255,0.65)';
    c.globalAlpha = open ? 1 : 0.4;
    c.beginPath(); c.arc(HIT_X, y, r, 0, TAU); c.stroke();
    c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.arc(HIT_X, y, r - 8, 0, TAU); c.stroke();
    c.restore();
  }

  function drawBadge(c, l, active) {
    const y = LANE_Y[l], x = 36;
    const down = input.down(LANE_KEYS[l], LANE_DIG[l]);
    c.fillStyle = 'rgba(0,0,0,0.35)'; rr(c, x - 17, y - 14 + 4, 34, 34, 8); c.fill();
    c.fillStyle = down ? '#fff6c0' : active ? '#ffe08a' : '#f4ead6'; rr(c, x - 17, y - 14 + (down ? 3 : 0), 34, 34, 8); c.fill();
    txt(c, LANE_LBL[l], x, y + 4 + (down ? 3 : 0), { size: 22, color: '#4b2a18', stroke: 'rgba(255,255,255,0.0)', strokeWidth: 0 });
  }

  function drawBubble(c, cu, y) {
    const k = PG.ease.outBack(Math.min(1, Math.max(0, cu.t - 0.4) / 0.35));
    const low = cu.pat < 0.3;
    const bx = 812, by = y - 6 + Math.sin(S.t * 6 + cu.lane) * (low ? 2.5 : 1) , bw = 66, bh = 56;
    const sc = cu.state === 'leave' ? Math.max(0, 1 - cu.lt * 4) : k;
    if (sc <= 0.02) return;
    c.save(); c.translate(bx, by); c.scale(sc, sc);
    c.fillStyle = 'rgba(0,0,0,0.25)'; rr(c, -bw / 2, -bh / 2 + 4, bw, bh, 16); c.fill();
    c.fillStyle = low && Math.sin(S.t * 14) > 0 ? '#ffd9d4' : '#ffffff'; rr(c, -bw / 2, -bh / 2, bw, bh, 16); c.fill();
    c.lineWidth = 3; c.strokeStyle = low ? '#e53935' : '#4b2a18'; c.stroke();
    c.fillStyle = low && Math.sin(S.t * 14) > 0 ? '#ffd9d4' : '#ffffff';
    c.beginPath(); c.moveTo(bw / 2 - 2, -8); c.lineTo(bw / 2 + 12, 2); c.lineTo(bw / 2 - 2, 8); c.closePath(); c.fill();
    c.strokeStyle = low ? '#e53935' : '#4b2a18'; c.beginPath(); c.moveTo(bw / 2 - 2, -8); c.lineTo(bw / 2 + 12, 2); c.lineTo(bw / 2 - 2, 8); c.stroke();
    c.fillStyle = '#fff'; c.fillRect(bw / 2 - 4, -7, 4, 14);
    blitDish(c, cu.order, 0, 6, 0.72, 0);
    c.restore();
  }

  function drawPatience(c, cu, y) {
    if (cu.state === 'leave') return;
    const w = 66, x = CUST_X - w / 2 + cu.ox, yy = y + 36;
    const p = clamp(cu.pat, 0, 1);
    c.fillStyle = 'rgba(0,0,0,0.55)'; rr(c, x - 2, yy - 2, w + 4, 11, 5); c.fill();
    c.fillStyle = p > 0.55 ? '#6fe06a' : p > 0.28 ? '#ffd23f' : (Math.sin(S.t * 16) > 0 ? '#ff3b30' : '#ff7a6b');
    if (p > 0.01) { rr(c, x, yy, w * p, 7, 3.5); c.fill(); }
  }

  function drawDishes(c, list, fever) {
    c.save(); c.beginPath(); c.rect(SPAWN_X - 6, TOP, BELT_R - SPAWN_X + 20, 4 * BAND); c.clip();
    for (const d of list) {
      const y = LANE_Y[d.lane] + 2 + Math.sin(S.t * 5 + d.ph) * 0.8;
      if (d.type === 'wasabi') {
        const k = 0.5 + 0.5 * Math.sin(S.t * 12);
        c.fillStyle = 'rgba(255,40,40,' + (0.12 + k * 0.18) + ')'; c.beginPath(); c.arc(d.x, y - 6, 34 + k * 4, 0, TAU); c.fill();
      } else if (d.type === 'gold') {
        const k = 0.5 + 0.5 * Math.sin(S.t * 8);
        c.fillStyle = 'rgba(255,220,80,' + (0.2 + k * 0.2) + ')'; c.beginPath(); c.arc(d.x, y - 6, 38, 0, TAU); c.fill();
      }
      const near = d.tArr !== undefined ? Math.abs(S.clock - d.tArr) : 9;
      blitDish(c, d.type, d.x, y, near < PERF && S.mode === 'play' ? 1.08 : 1, 0);
      if (d.type === 'gold') { const a = S.t * 4 + d.ph; PG.ui.star(c, d.x + Math.cos(a) * 28, y - 12 + Math.sin(a) * 14, 4.5, '#fff7c2', 4); }
      if (d.type === 'wasabi') { const f = 0.5 + 0.5 * Math.sin(S.t * 30); PG.ui.star(c, d.x + 12, y - 38, 3 + f * 3, '#ffd23f', 4); }
    }
    c.restore();
  }

  function drawChef(c) {
    const x = 118, ph = beatPhase(), pulse = Math.exp(-ph * 5);
    const punch = S.chefPunch > 0 ? PG.ease.outQuad(S.chefPunch / 0.22) : 0;
    const panic = S.lives <= 1 || S.feverOn;
    const bob = pulse * 4 + Math.sin(S.t * 30) * (S.feverOn ? 1.6 : 0.6);
    c.save(); c.translate(x, 500 - bob);
    c.scale(1 + punch * 0.1, 1 - punch * 0.08);
    c.fillStyle = '#f4f4f8'; rr(c, -42, 14, 84, 50, 16); c.fill();
    c.fillStyle = '#d6d8e4'; c.fillRect(-1, 18, 2, 46);
    c.fillStyle = '#e53935'; [-10, 10].forEach((xx) => { c.beginPath(); c.arc(xx, 30, 3, 0, TAU); c.fill(); });
    c.fillStyle = '#f1c27d'; c.beginPath(); c.arc(0, -4, 25, 0, TAU); c.fill();
    c.fillStyle = '#fff'; rr(c, -20, -42, 40, 20, 8); c.fill(); c.beginPath(); c.arc(-14, -40, 11, 0, TAU); c.arc(0, -46, 13, 0, TAU); c.arc(14, -40, 11, 0, TAU); c.fill();
    c.fillStyle = '#c62a2f'; c.fillRect(-25, -22, 50, 8); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -18, 4, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.strokeStyle = '#241b2b'; c.lineWidth = 2;
    [-9, 9].forEach((ex) => { c.beginPath(); c.ellipse(ex, -4, 6.5, panic ? 8 : 6.5, 0, 0, TAU); c.fill(); c.stroke(); });
    c.fillStyle = '#241b2b'; const lx = (S.cur - 1.5) * -0.2 - 2;
    [-9, 9].forEach((ex) => { c.beginPath(); c.arc(ex + lx + Math.sin(S.t * 40) * (panic ? 1.5 : 0), -3, panic ? 1.8 : 2.6, 0, TAU); c.fill(); });
    c.strokeStyle = 'rgba(120,60,150,0.5)'; c.lineWidth = 2; [-9, 9].forEach((ex) => { c.beginPath(); c.arc(ex, 3, 7, 0.2, Math.PI - 0.2); c.stroke(); });
    c.fillStyle = '#3a2a22'; c.beginPath(); c.ellipse(0, 10, 12, 4, 0, 0, TAU); c.fill();
    c.fillStyle = '#7a1f2b'; c.beginPath(); c.ellipse(0, 15, 9, panic ? 6 : 3.5, 0, 0, TAU); c.fill();
    // coffee
    const cx = 54, cy = 34 + Math.sin(S.t * 38) * 1.2;
    c.fillStyle = '#fff'; rr(c, cx - 9, cy - 3, 18, 18, 4); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(cx + 11, cy + 6, 5, -1.2, 1.2); c.stroke();
    c.fillStyle = '#5a2e12'; c.fillRect(cx - 7, cy - 1, 14, 4);
    c.restore();
    if (panic) { c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 2; for (let i = 0; i < 3; i++) { const o = (S.t * 7 + i) % 1; c.beginPath(); c.moveTo(60 - 8 - o * 16, 470 + i * 14); c.lineTo(60 - 24 - o * 16, 470 + i * 14); c.stroke(); } }
  }

  function drawWorld(c) {
    const live = S.mode !== 'title';
    PG.blit(c, BG, 0, 0);
    // far steam
    for (const s of steam) if (s.layer === 0) { const k = s.t / s.max; c.globalAlpha = Math.sin(k * Math.PI) * 0.12; c.drawImage(PUFF, s.x - s.r, s.y - s.r, s.r * 2, s.r * 2); }
    c.globalAlpha = 1;
    const ph = beatPhase(), pulse = live ? Math.exp(-ph * 5) : 0.5 + 0.5 * Math.sin(S.t * 6) * 0.5;
    const speed = live ? dishV() : 120;
    drawBelts(c, speed, live ? S.clock : S.t);
    // lane closed overlays
    for (let l = 0; l < 4; l++) {
      if (live && l >= S.lanesOpen) {
        c.fillStyle = 'rgba(20,10,6,0.55)'; c.fillRect(58, LANE_Y[l] - 31, 718, 62);
        c.fillStyle = 'rgba(20,10,6,0.45)'; c.fillRect(778, TOP + l * BAND, W - 778, BAND);
        txt(c, 'RESERVED', 420, LANE_Y[l], { size: 24, color: '#e0c28a', stroke: '#2a1408', rotate: -0.03 });
        txt(c, 'opens at tempo 3', 870, LANE_Y[l] + 2, { size: 14, color: '#c9b290', stroke: '#2a1408' });
      }
    }
    for (let l = 0; l < 4; l++) { drawRing(c, l, pulse, S.feverOn, live && S.cur === l && S.mode === 'play'); drawBadge(c, l, live && S.cur === l); }
    if (live && S.mode === 'play') { const y = LANE_Y[S.cur]; c.fillStyle = '#ffe08a'; c.beginPath(); c.moveTo(HIT_X - 44, y - 8); c.lineTo(HIT_X - 34, y); c.lineTo(HIT_X - 44, y + 8); c.closePath(); c.fill(); }
    drawDishes(c, live ? dishes : demo.dishes.map((d) => ({ lane: d.lane, type: d.type, x: d.x, ph: d.ph })), S.feverOn);
    // customers
    if (live) {
      for (let l = 0; l < 4; l++) {
        const cu = cust[l]; if (!cu) continue;
        const y = LANE_Y[l] + 2;
        const wv = cu.mood === 'happy' ? 0.5 + 0.5 * Math.sin(cu.t * 14) : 0;
        cu.worry = cu.pat < 0.4;
        drawCust(c, cu, seatX(cu), y + cu.oy, wv);
        drawBubble(c, cu, y);
        drawPatience(c, cu, y);
      }
    } else {
      demo.cust.forEach((cu, i) => { const y = LANE_Y[i] + 2; drawCust(c, cu, CUST_X, y + (cu.mood === 'happy' ? -Math.abs(Math.sin(S.t * 9 + i)) * 6 : 0), cu.mood === 'happy' ? 0.5 + 0.5 * Math.sin(S.t * 14) : 0); });
    }
    // flying dishes
    for (const f of flying) { const k = PG.ease.outQuad(f.t / 0.2); blitDish(c, f.type, lerpN(f.x, f.tx, k), lerpN(f.y, f.ty, k) - Math.sin(k * Math.PI) * 26, 1 - k * 0.5, k * 5); }
    for (const r of rings) { const k = r.t / 0.45; c.globalAlpha = 1 - k; c.strokeStyle = r.col; c.lineWidth = 5 * (1 - k) + 1; c.beginPath(); c.arc(r.x, r.y, 26 + k * 46, 0, TAU); c.stroke(); }
    c.globalAlpha = 1;
    drawBottom(c);
    // near steam
    for (const s of steam) if (s.layer === 1) { const k = s.t / s.max; c.globalAlpha = Math.sin(k * Math.PI) * 0.26; const r = s.r * (1 + k * 1.4); c.drawImage(PUFF, s.x - r, s.y - r, r * 2, r * 2); }
    c.globalAlpha = 1;
    if (S.feverOn && live) drawFeverFx(c);
  }
  const lerpN = (a, b, k) => a + (b - a) * k;
  function drawBottom(c) {
    drawChef(c);
    // ticker panel
    c.save();
    PG.ui.panel(c, 306, 456, 450, 70, { color: 'rgba(40,22,12,0.92)', stroke: '#e0a73a', lineWidth: 3, radius: 14 });
    c.restore();
    const q = S.quote;
    if (S.mode === 'title') { /* title text lives in drawTitle */ } else if (q) {
      const a = Math.min(1, q.t / 0.15) * (q.t > 2.7 ? 1 - (q.t - 2.7) / 0.5 : 1);
      txt(c, q.name.toUpperCase(), 531, 474, { size: 14, color: q.col, stroke: '#2a1408', alpha: a });
      txt(c, '"' + q.line + '"', 531, 500, { size: q.line.length > 34 ? 18 : 21, color: '#fff', stroke: '#2a1408', alpha: a });
    } else if (S.hint && S.mode === 'play') {
      txt(c, 'Match the bubble! Press the lane key', 531, 475, { size: 18, color: '#fff', stroke: '#2a1408' });
      txt(c, 'as the dish hits the ring  (S / tap)', 531, 500, { size: 18, color: '#ffe08a', stroke: '#2a1408' });
    } else {
      txt(c, 'Serve on the beat. Skip the bomb.', 531, 491, { size: 20, color: '#c9b290', stroke: '#2a1408' });
    }
    // beat dots
    if (S.mode !== 'title') {
      const b = Math.floor(((S.clock - S.t0) / beat()) % 4 + 4) % 4, ph = beatPhase();
      for (let i = 0; i < 4; i++) { const on = i === b; c.fillStyle = on ? (S.feverOn ? '#ffd23f' : '#ffffff') : 'rgba(255,255,255,0.25)'; c.beginPath(); c.arc(472 + i * 20, 446 + 0, on ? 5 + (1 - ph) * 2 : 4, 0, TAU); c.fill(); }
    }
    // legend
    PG.ui.panel(c, 776, 452, 176, 78, { color: 'rgba(40,22,12,0.92)', stroke: '#e0a73a', lineWidth: 3, radius: 12 });
    blitDish(c, 'wasabi', 810, 480, 0.55, 0); blitDish(c, 'gold', 810, 513, 0.55, 0);
    txt(c, 'NEVER SERVE', 888, 479, { size: 14, color: '#ff8a7a', stroke: '#2a1408' });
    txt(c, 'ANY ORDER x5', 888, 511, { size: 14, color: '#ffd23f', stroke: '#2a1408' });
    c.strokeStyle = '#ff3b30'; c.lineWidth = 3.5; c.beginPath(); c.arc(810, 477, 17, 0, TAU); c.moveTo(798, 465); c.lineTo(822, 489); c.stroke();
  }

  function drawFeverFx(c) {
    const pul = 0.5 + 0.5 * Math.sin(S.t * 8);
    c.globalAlpha = 0.45 + pul * 0.3; c.drawImage(VIGN, 0, 0, W, H); c.globalAlpha = 1;
    c.strokeStyle = 'rgba(255,230,140,0.4)'; c.lineWidth = 2.5; c.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const x = ((i * 173 + S.t * 1100) % 1100) - 80, y = 75 + (i * 61) % 360;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - 70 - (i % 3) * 30, y); c.stroke();
    }
    if (Math.floor(S.clock / beat()) % 2 === 0) { c.globalAlpha = 0.06; c.fillStyle = '#ffd23f'; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
  }

  function drawHUD(c) {
    // score
    txt(c, String(Math.round(S.shown)), 22, 24, { size: 34, align: 'left', color: '#fff', stroke: '#2a1408' });
    txt(c, 'BEST ' + best, 24, 47, { size: 13, align: 'left', color: '#e0c28a', stroke: '#2a1408', weight: 600 });
    // combo
    if (S.combo >= 2) {
      const s = 1 + S.comboPop * 0.25;
      txt(c, 'COMBO x' + S.combo, 480, 22, { size: 28, color: S.feverOn ? '#ffd23f' : '#ffffff', stroke: '#8a2a10', scale: s });
      txt(c, 'bonus x' + S.mult.toFixed(2) + (S.feverOn ? '  RUSH x2' : ''), 480, 46, { size: 13, color: '#ffe08a', stroke: '#2a1408', weight: 600 });
    } else if (S.mode === 'play') {
      txt(c, 'Build a combo!', 480, 24, { size: 20, color: '#c9b290', stroke: '#2a1408' });
    }
    // lives
    for (let i = 0; i < 3; i++) {
      const alive = i < S.lives, hx = 800 + i * 40;
      const sc = alive ? 17 + (i === S.lives - 1 ? Math.sin(S.t * 6) * 0.8 : 0) : 17 + S.heartHit * (i === S.lives ? 8 : 0);
      PG.ui.heart(c, hx, 24, sc * (alive ? 1 : 0.8), alive ? '#ff4a6a' : 'rgba(255,255,255,0.18)', alive ? '#2a0a14' : 'rgba(0,0,0,0.4)');
    }
    txt(c, BPMS[S.stage] + ' BPM', 928, 47, { size: 13, align: 'right', color: '#ffb980', stroke: '#2a1408', weight: 600 });
    txt(c, 'TEMPO ' + (S.stage + 1), 770, 47, { size: 13, align: 'right', color: '#ffb980', stroke: '#2a1408', weight: 600 });
    // fever bar
    const bx = 300, bw = 360, by = 40;
    c.fillStyle = 'rgba(0,0,0,0.5)'; rr(c, bx, by + 10, bw, 7, 3.5); c.fill();
    const f = clamp(S.fever, 0, 1);
    if (f > 0.01) { c.fillStyle = S.feverOn ? (Math.sin(S.t * 20) > 0 ? '#ffd23f' : '#ff7a1c') : '#ff8a4c'; rr(c, bx, by + 10, bw * f, 7, 3.5); c.fill(); }
    // fever label placed on the right of the combo text row so it never collides
    txt(c, S.feverOn ? 'RUSH HOUR' : 'RUSH', bx - 8, by + 14, { size: 11, align: 'right', color: S.feverOn ? '#ffd23f' : '#c9b290', stroke: '#2a1408' });
    // banner
    if (S.banner) {
      const b = S.banner, k = Math.min(1, b.t / 0.25), out = b.t > 1.4 ? 1 - (b.t - 1.4) / 0.4 : 1;
      const sc = PG.ease.outBack(k);
      txt(c, b.text, W / 2, 255, { size: 70, color: b.col, stroke: '#2a1408', scale: sc, alpha: Math.max(0, out), rotate: -0.04 });
      txt(c, b.sub, W / 2, 304, { size: 30, color: '#fff', stroke: '#2a1408', scale: sc, alpha: Math.max(0, out) });
    }
    if (S.mode === 'dying') { c.fillStyle = 'rgba(30,0,0,' + Math.min(0.5, S.dyT * 0.4) + ')'; c.fillRect(0, 0, W, H); }
  }

  function drawTitle(c) {
    c.fillStyle = 'rgba(25,12,6,0.55)'; c.fillRect(0, 0, W, H);
    const bob = Math.sin(S.t * 2.4);
    txt(c, 'SUSHI', W / 2 - 175, 92 + bob * 4, { size: 92, color: '#ffe08a', stroke: '#8a2a10', strokeWidth: 16, rotate: -0.05, shadow: 'rgba(0,0,0,0.4)' });
    txt(c, 'SPRINT', W / 2 + 130, 120 - bob * 4, { size: 92, color: '#ff6a4d', stroke: '#2a1408', strokeWidth: 16, rotate: 0.04, shadow: 'rgba(0,0,0,0.4)' });
    txt(c, 'a very caffeinated conveyor-belt rhythm game', W / 2, 176, { size: 22, color: '#fff', stroke: '#2a1408' });
    blitDish(c, 'salmon', 112, 96 + bob * 5, 1.5, -0.2); blitDish(c, 'gold', 848, 104 - bob * 5, 1.5, 0.2);
    PG.ui.panel(c, 150, 208, 660, 170, { color: 'rgba(30,16,8,0.9)', stroke: '#e0a73a', lineWidth: 3, radius: 18 });
    const L = [
      ['A S D F', '  or  1 2 3 4  or  TAP a lane: serve that belt'],
      ['Up / Down + Space', '  also works'],
      ['Match the speech bubble.', '  Serve right ON the beat for PERFECT!'],
      ['Never serve the wasabi bomb.', '  Gold sushi satisfies anyone.'],
      ['3 angry customers and you are fired.', '  P pause, M mute'],
    ];
    L.forEach((r, i) => {
      txt(c, r[0], 172, 236 + i * 30, { size: 19, align: 'left', color: '#ffe08a', stroke: '#2a1408' });
      c.font = '700 19px ' + PG.FONT; const w = c.measureText(r[0]).width;
      txt(c, r[1], 172 + w, 236 + i * 30, { size: 17, align: 'left', color: '#f4ead6', stroke: '#2a1408', weight: 600 });
    });
    const pb = { x: W / 2 - 110, y: 404, w: 220, h: 62, label: 'PLAY', color: '#ff6a4d', size: 34 };
    const sc = 1 + Math.sin(S.t * 5) * 0.025;
    c.save(); c.translate(W / 2, pb.y + pb.h / 2); c.scale(sc, sc); c.translate(-W / 2, -(pb.y + pb.h / 2)); PG.ui.button(game, c, pb); c.restore();
    txt(c, 'Space / click / tap to start' + (best ? '     BEST ' + best : ''), W / 2, 494, { size: 18, color: '#ffe08a', stroke: '#2a1408' });
  }

  function drawOver(c) {
    c.fillStyle = 'rgba(20,6,6,0.6)'; c.fillRect(0, 0, W, H);
    const k = PG.ease.outBack(Math.min(1, S.overT / 0.4));
    c.save(); c.translate(W / 2, H / 2); c.scale(k, k); c.translate(-W / 2, -H / 2);
    PG.ui.panel(c, 230, 66, 500, 400, { stroke: '#e0a73a', lineWidth: 4, color: 'rgba(30,16,8,0.95)' });
    txt(c, 'YOU\'RE FIRED!', W / 2, 108, { size: 46, color: '#ff6a4d', stroke: '#2a1408' });
    txt(c, S.killer.charAt(0).toUpperCase() + S.killer.slice(1), W / 2, 146, { size: 17, color: '#c9b290', stroke: '#2a1408', weight: 600 });
    txt(c, String(S.score), W / 2, 196, { size: 62, color: '#fff', stroke: '#2a1408' });
    if (S.newBest) { txt(c, 'NEW BEST!', W / 2 + 175, 176, { size: 24, color: '#ffd23f', stroke: '#8a2a10', rotate: 0.2, scale: 1 + Math.sin(S.t * 8) * 0.06 }); }
    else txt(c, 'Best: ' + best, W / 2, 238, { size: 20, color: '#e0c28a', stroke: '#2a1408' });
    txt(c, rankOf(S.score), W / 2, 280, { size: 36, color: '#ffe08a', stroke: '#8a2a10' });
    const st = [['Served', S.served], ['Best combo', S.bestCombo], ['Perfects', S.perfects], ['Bombs dodged', S.dodged], ['Golden sushi', S.golds], ['Peak tempo', BPMS[S.stage] + ' BPM']];
    st.forEach((s, i) => {
      const x = i % 2 ? 490 : 270, y = 328 + Math.floor(i / 2) * 30;
      txt(c, s[0], x, y, { size: 17, align: 'left', color: '#c9b290', stroke: '#2a1408', weight: 600 });
      txt(c, String(s[1]), x + 200, y, { size: 19, align: 'right', color: '#fff', stroke: '#2a1408' });
    });
    if (S.overT > 0.8) txt(c, 'Space / click / tap to try again', W / 2, 436, { size: 21, color: '#ffe08a', stroke: '#2a1408', alpha: 0.7 + Math.sin(S.t * 6) * 0.3 });
    c.restore();
  }

  game.setScene(scene);
  game.start();
})();
