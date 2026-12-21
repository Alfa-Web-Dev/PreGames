/* CAT HEIST  -  PreGames
 * You are a ninja cat. The mansion has fish, jewels and ONE legendary tuna. The mansion also has dogs,
 * a murderous robot vacuum, a butler with a flashlight and a parrot with no loyalty whatsoever.
 * Controls: WASD / arrows move, hold SHIFT to sneak (silent), SPACE knocks things off shelves (loud, lures guards),
 *           stand still under tables / in boxes to hide. Mouse / touch: hold to walk toward the pointer
 *           (close to the cat = sneak), tap a shelf to knock. P pause, M mute, F fullscreen.
 */
(function () {
  'use strict';

  const W = 960, H = 540, TS = 30, COLS = 32, ROWS = 18;
  const TAU = PG.TAU;
  const rand = PG.rand, clamp = PG.clamp, pick = PG.pick, lerp = PG.lerp;
  const game = PG.createGame({ id: 'cat-heist', title: 'Cat Heist', width: W, height: H, bg: '#0d0a1a' });
  const fx = game.fx, audio = game.audio, input = game.input;
  const FONT = PG.FONT;
  const SOLID = { '#': 1, F: 1, S: 1, v: 1 };
  const OPAQUE = { '#': 1, F: 1 };
  const DEG = Math.PI / 180;

  function angDiff(a, b) { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
  function turnToward(a, target, maxStep) { const d = angDiff(target, a); return a + clamp(d, -maxStep, maxStep); }

  /* ------------------------------------------------------------------ */
  /* Levels (32 x 18 tiles).                                             */
  /*  # wall   F tall furniture (blocks sight)   S low furniture/shelf   */
  /*  v shelf with a knockable   T table (hide)  B box (hide)            */
  /*  P cat start   E exit   f fish   j jewel   G the big prize         */
  /* Guard coords are tile indices. face: degrees (0=east, 90=south).    */
  /* ------------------------------------------------------------------ */
  const LEVELS = [
    {
      name: 'Midnight Snack', goal: 'Gold Sardine', goalKind: 0, par: 50,
      blurb: 'A warm-up. The dog is practically a rug.',
      map: [
        '################################',
        '#FFSvSSSSSSFF..#FFFF...........#',
        '#..............#...............#',
        '#.f..TT........#.............f.#',
        '#....TT........................#',
        '#...........B..#...SSSS........#',
        '#P.............#...S..S........#',
        '#..............#...S.GS........#',
        '#..............#...............#',
        '#......SSS.....#...............#',
        '#......SvS.....................#',
        '#..............#..B............#',
        '#.f............#..............f#',
        '#..............#...............#',
        '#..............#...............E',
        '#..............#...............#',
        '#..............#...............#',
        '################################',
      ],
      rooms: [{ x: 1, y: 1, w: 14, h: 16, kind: 'kitchen' }, { x: 16, y: 1, w: 15, h: 16, kind: 'living' }],
      guards: [{ type: 'dog', x: 24, y: 10, face: 180, sweep: 50, color: 'brown' }],
      hints: [
        { x: 3, y: 6, text: 'WASD / ARROWS to move' },
        { x: 7, y: 8, text: 'Hold SHIFT to sneak. Sneaking is silent.' },
        { x: 5, y: 5, text: 'Stand still under tables or in boxes to hide' },
        { x: 21, y: 9, text: 'The dog naps in cycles. Slip by when his eyes are shut!' },
        { x: 21, y: 6, text: 'Grab the Gold Sardine, THEN run for the exit' },
      ],
    },
    {
      name: 'Living Large', goal: 'Platinum Sardine', goalKind: 1, par: 75,
      blurb: 'Two dogs, one couch, zero chill. Vases make excellent distractions.',
      map: [
        '################################',
        '#FFvFFFF#FFFFvFFFvFFFF#SSSSSSSS#',
        '#.......#.............#........#',
        '#.f.....#..SSSS..SSSS.#...j....#',
        '#.......................G......#',
        '#.......#..SSSS..SSSS.#........#',
        '#P......#.............#.....SSS#',
        '#.......#.....TT......#........E',
        '#...SS..#.....TT......#...j....#',
        '#...Sv..#.............#........#',
        '#.......#..B..........#........#',
        '#.......#.............#######.##',
        '#.f.....#..SSSS..SSSS.#........#',
        '#.......#.....j.......#........#',
        '#.......................B......#',
        '#.......#.............#........#',
        '#.......#.............#........#',
        '################################',
      ],
      rooms: [{ x: 1, y: 1, w: 7, h: 16, kind: 'study' }, { x: 9, y: 1, w: 13, h: 16, kind: 'living' }, { x: 23, y: 1, w: 8, h: 16, kind: 'vault' }],
      guards: [
        { type: 'dog', x: 14, y: 9, face: 90, sweep: 55, color: 'grey' },
        { type: 'dog', x: 20, y: 8, face: 270, sweep: 50, color: 'brown' },
      ],
      hints: [
        { x: 3, y: 4, text: 'Fish and jewels are optional. Stars are not.' },
        { x: 5, y: 9, text: 'Face a shelf and press SPACE to knock things over' },
        { x: 11, y: 7, text: 'Crashes lure guards. Be elsewhere.' },
      ],
    },
    {
      name: 'Dust Bunny Blues', goal: 'Salmon Supreme', goalKind: 2, par: 85,
      blurb: 'The robot vacuum has one purpose, and it is you.',
      map: [
        '################################',
        '#..............#...............#',
        '#.f............#...........j...#',
        '#...SSSS.......#...SSSSSSS.....#',
        '#...S..S.......#...S.....S.....#',
        '#...S..S.......#...S..G..S.....#',
        '#...SSSS.................S.....#',
        '#..............#...SSSSSSS.....#',
        '#P.............#...............#',
        '#..............#####.###########',
        '#..............#...............#',
        '#.TT...........#.......B.......#',
        '#.TT.......f...#...............#',
        '#..............................#',
        '#.....B........#...............#',
        '#..............#........f......#',
        '#..............#..............E#',
        '################################',
      ],
      rooms: [{ x: 1, y: 1, w: 14, h: 15, kind: 'hall' }, { x: 16, y: 1, w: 15, h: 8, kind: 'study' }, { x: 16, y: 10, w: 15, h: 6, kind: 'kitchen' }],
      guards: [
        { type: 'vacuum', x: 3, y: 13, path: [[3, 13], [12, 13], [12, 2], [3, 2], [3, 13]], pause: 0.5 },
        { type: 'dog', x: 22, y: 12, face: 0, sweep: 70, color: 'brown' },
      ],
      hints: [
        { x: 4, y: 8, text: 'The vacuum is deaf but nosy. Watch its cone.' },
        { x: 11, y: 11, text: 'It follows a loop. Learn the loop.' },
      ],
    },
    {
      name: 'The Butler Did It', goal: 'Smoked Mackerel', goalKind: 3, par: 100,
      blurb: 'Meet Jeeves. His flashlight and his disapproval are both very bright.',
      map: [
        '################################',
        '#F.F.F.F.F..#..................#',
        '#...........#..................#',
        '#.F.F.F.F.F.#.........SSS......#',
        '#...........#.........S.S......#',
        '#P..........................j..#',
        '#...........#.........SSS......#',
        '#.F.F.F.F.F.#..................#',
        '#...........#.........TT.......#',
        '#F.F.F.F.F.F...........TT......#',
        '#...........#..................#',
        '#######.#####.....B............#',
        '#..............#...............#',
        '#.f.TT.........#.....G.........#',
        '#...TT.........#...............#',
        '#..............#..............E#',
        '#.............f#.......f.......#',
        '################################',
      ],
      rooms: [{ x: 1, y: 1, w: 11, h: 10, kind: 'study' }, { x: 13, y: 1, w: 18, h: 10, kind: 'living' }, { x: 1, y: 12, w: 14, h: 5, kind: 'kitchen' }, { x: 16, y: 12, w: 15, h: 5, kind: 'hall' }],
      guards: [
        { type: 'butler', x: 14, y: 5, path: [[14, 5], [28, 5], [28, 9], [14, 9]], pause: 1.0 },
        { type: 'dog', x: 26, y: 14, face: 200, sweep: 50, color: 'grey' },
        { type: 'vacuum', x: 2, y: 14, path: [[2, 14], [13, 14], [13, 12], [2, 12]], pause: 0.2 },
      ],
      hints: [
        { x: 3, y: 5, text: 'Bookcases block sight. Use them.' },
        { x: 15, y: 3, text: 'The butler\'s flashlight is long. His patience is short.' },
      ],
    },
    {
      name: 'Polly Wants a Cracker', goal: 'Tuna-Flavoured Cracker', goalKind: 4, par: 115,
      blurb: 'The parrot repeats everything you do. LOUDLY.',
      map: [
        '################################',
        '#SSSSSSSSSSS...........SSSSSSSS#',
        '#.....................TT.......#',
        '#.f..................TT.....j..#',
        '#P...........SSSSSS............#',
        '#............S....S............#',
        '#............S.G..S............#',
        '#............S....S............#',
        '#............SS..SS............#',
        '#.....B........................#',
        '#..............................#',
        '#...j..........................#',
        '#.............TT.......B.......#',
        '#.f...........TT...............#',
        '#..............................#',
        '#.SSSSSSSSSS.............SSSSS.E',
        '#..............................#',
        '################################',
      ],
      rooms: [{ x: 1, y: 1, w: 30, h: 16, kind: 'living' }],
      guards: [
        { type: 'parrot', x: 16, y: 10, face: 90, color: 'green' },
        { type: 'butler', x: 3, y: 10, path: [[3, 10], [27, 10]], pause: 1.2 },
        { type: 'dog', x: 25, y: 6, face: 180, sweep: 60, color: 'brown' },
        { type: 'dog', x: 5, y: 14, face: 0, sweep: 60, color: 'grey' },
      ],
      hints: [
        { x: 4, y: 7, text: 'The parrot repeats noises and snitches on sight.' },
        { x: 4, y: 11, text: 'Sneak = no noise = no squawk.' },
      ],
    },
    {
      name: 'The Legendary Tuna', goal: 'LEGENDARY TUNA', goalKind: 5, par: 150,
      blurb: 'The vault. The tuna. The reason you became a cat burglar.',
      map: [
        '################################',
        '#SSSSSS#.......#...............#',
        '#.f....#.......#..SSSSSSSSSS...#',
        '#..............#..S........S...#',
        '#P.....#...............vS......#',
        '#......#.......#..S..G.....S...#',
        '#......#.......#..S........S...#',
        '###.####.......#..SSSSSSSSSS...#',
        '#..............#...............#',
        '#.TT...........#...............#',
        '#.TT...........###.#############',
        '#....................#.........#',
        '#..B..........F......#....j....#',
        '#.........f...F......#.........#',
        '#.............F...B.......j....#',
        '#.SSSSS.......F......#.........#',
        '#.............F......#.........E',
        '################################',
      ],
      rooms: [{ x: 1, y: 1, w: 6, h: 6, kind: 'study' }, { x: 8, y: 1, w: 7, h: 9, kind: 'hall' }, { x: 16, y: 1, w: 15, h: 9, kind: 'vault' }, { x: 1, y: 8, w: 14, h: 2, kind: 'hall' }, { x: 1, y: 11, w: 20, h: 5, kind: 'living' }, { x: 22, y: 11, w: 9, h: 5, kind: 'kitchen' }],
      guards: [
        { type: 'butler', x: 9, y: 2, path: [[9, 2], [13, 2], [13, 8], [3, 8], [9, 8]], pause: 0.8 },
        { type: 'vacuum', x: 1, y: 13, path: [[1, 13], [12, 13], [12, 16], [1, 16]], pause: 0.1 },
        { type: 'parrot', x: 20, y: 12, face: 180, color: 'red' },
        { type: 'dog', x: 24, y: 5, face: 90, sweep: 70, color: 'grey' },
        { type: 'dog', x: 27, y: 12, face: 180, sweep: 50, color: 'brown' },
      ],
      hints: [
        { x: 18, y: 8, text: 'The vault. Somewhere in there: THE tuna.' },
      ],
    },
  ];

  /* ------------------------------------------------------------------ */
  /* Progress, text pools, music                                         */
  /* ------------------------------------------------------------------ */
  const SAVE_KEY = 'cat-heist-progress';
  function loadProgress() {
    const p = PG.save.get(SAVE_KEY, null);
    const out = { levels: [], best: 0 };
    if (p && typeof p === 'object') {
      out.best = +p.best || 0;
      for (let i = 0; i < LEVELS.length; i++) {
        const e = p.levels && p.levels[i];
        out.levels.push(e && typeof e === 'object' ? { stars: clamp(+e.stars || 0, 0, 3), score: +e.score || 0, time: +e.time || 0 } : null);
      }
    } else for (let i = 0; i < LEVELS.length; i++) out.levels.push(null);
    return out;
  }
  const progress = loadProgress();
  function saveProgress() { PG.save.set(SAVE_KEY, progress); }
  function isUnlocked(i) { return i === 0 || !!progress.levels[i - 1]; }
  function totalStars() { let s = 0; progress.levels.forEach((e) => { if (e) s += e.stars; }); return s; }
  function totalScore() { let s = 0; progress.levels.forEach((e) => { if (e) s += e.score; }); return s; }

  const RANKS = [
    [0, 'Suspicious Lump'], [3, 'Kitten With Ambitions'], [6, 'Professional Sneaker'], [9, 'Burglar (Literal Cat)'],
    [12, 'Shadow of the Whiskers'], [15, 'Grandmaster Mousegrabber'], [18, 'THE LEGENDARY TUNA THIEF'],
  ];
  function rankFor(stars) { let r = RANKS[0][1]; RANKS.forEach((e) => { if (stars >= e[0]) r = e[1]; }); return r; }

  const CAUGHT_MSG = {
    dog: ['The dog was dreaming about you. Reality is worse.', 'Good boy! Terrible, terrible outcome.', 'You have been licked into submission.', 'He was only pretending to sleep. Dogs are liars.'],
    butler: ['"Madam, there is a cat in the cutlery again."', 'The butler has seen worse. Barely.', 'Escorted out by the scruff. Undignified.', '"Ah. The cat. Of course it is the cat."'],
    vacuum: ['You were vacuumed. Dignity: also vacuumed.', 'Bagged and tagged. Mostly bagged.', 'DUST DETECTED. THE DUST WAS YOU.', 'The robot has won. It will never mention this.'],
    parrot: ['A parrot ratted you out. Birds are snitches.', 'Betrayed by a bird. Again.', '"CAT! CAT! CAT!" - the parrot, a hero to nobody.'],
  };
  const WIN_MSG = ['Purrfect.', 'Ninja status: confirmed.', 'The humans will blame the dog.', 'Fish acquired. Dignity: unchanged.', 'Nobody saw a thing. Except the parrot.'];
  const BARKS = {
    dogSleep: ['zzz... bacon...', '*snore*', 'zzz... squirrel...', 'mmf... tennis ball...'],
    dogSus: ['huh?', '...woof?', 'smells like tuna?', 'who goes there? (sniff)'],
    dogAlert: ['WOOF!!', 'BARK BARK BARK', 'INTRUDER!', 'WOOF WOOF (CAT!)'],
    butlerIdle: ['Hmm.', 'Where is my tea?', 'These floors are immaculate.', 'Madam is asleep. Good.', '*adjusts monocle*'],
    butlerSus: ['Is someone there?', 'I heard a meow. Or a rude spoon.', 'Hm? Show yourself.'],
    butlerAlert: ['HALT, FELINE!', "Madam's tuna!", 'Not on my watch!', 'Unhand that sardine!'],
    vacIdle: ['beep boop', 'cleaning... cleaning...', 'i love dust'],
    vacSus: ['DUST?', 'beep?', 'ANOMALY'],
    vacAlert: ['INTRUDER = DUST', 'VACUUMING INTENSIFIES', 'BEEP BEEP BEEP'],
    parrotIdle: ['Pieces of eight!', 'Polly wants tuna!', 'Who\'s a pretty bird?', 'Nice weather! ...indoors.'],
    parrotSnitch: ['CAT! CAT! CAT!', 'HE\'S RIGHT THERE!', 'SQUAWK! BURGLAR!', 'I SAW NOTHING! (CAT!)'],
  };

  const SONG_SNEAK = (function () {
    const bass = [], lead = [], arp = [];
    const walk = [[45, 0, 45, 0, 48, 0, 47, 0], [43, 0, 43, 0, 46, 0, 45, 0], [41, 0, 41, 0, 45, 0, 44, 0], [40, 0, 40, 0, 43, 0, 44, 0]];
    walk.forEach((w) => w.forEach((n) => bass.push(n)));
    const r = PG.seeded(77);
    const sc = [69, 72, 74, 76, 79];
    for (let i = 0; i < 32; i++) lead.push(i % 4 === 2 && r() < 0.6 ? sc[Math.floor(r() * sc.length)] : 0);
    for (let i = 0; i < 32; i++) arp.push(i % 8 === 6 ? 81 : 0);
    return { bpm: 92, bass: bass, lead: lead, arp: arp, leadType: 'triangle', drums: '..h...h...h...hh' };
  })();
  const SONG_CHASE = (function () {
    const bass = [], lead = [];
    const walk = [[45, 45, 0, 45, 45, 0, 45, 48], [43, 43, 0, 43, 43, 0, 43, 46]];
    walk.forEach((w) => w.forEach((n) => bass.push(n)));
    const r = PG.seeded(31);
    const sc = [69, 72, 73, 76, 81];
    for (let i = 0; i < 32; i++) lead.push(i % 2 === 0 && r() < 0.7 ? sc[Math.floor(r() * sc.length)] : 0);
    return { bpm: 150, bass: bass, lead: lead, leadType: 'sawtooth', drums: 'k.hkk.hsk.hkk.hs' };
  })();
  const SONG_TITLE = (function () {
    const bass = [], lead = [];
    [[45, 0, 0, 45, 0, 0, 52, 0], [43, 0, 0, 43, 0, 0, 50, 0], [41, 0, 0, 41, 0, 0, 48, 0], [43, 0, 0, 47, 0, 0, 50, 0]].forEach((w) => w.forEach((n) => bass.push(n)));
    const mel = [69, 0, 72, 0, 76, 0, 72, 0, 67, 0, 71, 0, 74, 0, 71, 0, 65, 0, 69, 0, 72, 0, 69, 0, 67, 0, 71, 0, 74, 76, 74, 0];
    mel.forEach((n) => lead.push(n));
    return { bpm: 104, bass: bass, lead: lead, leadType: 'triangle', drums: 'k...h...s...h.h.' };
  })();

  function tone(f, f2, dur, vol, type, delay) { audio.tone({ type: type || 'square', f: f, f2: f2, dur: dur, vol: vol === undefined ? 0.15 : vol, delay: delay || 0 }); }
  const SFX = {
    huh() { tone(520, 760, 0.13, 0.16, 'triangle'); },
    alert() { tone(880, 880, 0.1, 0.2, 'square'); tone(1175, 1175, 0.16, 0.2, 'square', 0.1); },
    bark() { audio.noise({ dur: 0.1, vol: 0.22, filter: 'bandpass', freq: 900, freq2: 500, q: 2 }); tone(330, 150, 0.12, 0.22, 'sawtooth'); },
    beep() { tone(1500, 1500, 0.07, 0.1, 'square'); tone(1900, 1900, 0.07, 0.1, 'square', 0.09); },
    crash() { audio.noise({ dur: 0.45, vol: 0.5, freq: 5200, freq2: 700, filter: 'highpass', q: 0.6 }); tone(900, 200, 0.2, 0.2, 'triangle'); audio.sfx('thud', 1.3); },
    squawk() { tone(1100, 600, 0.12, 0.2, 'sawtooth'); tone(900, 500, 0.15, 0.2, 'sawtooth', 0.12); },
    mrow() { tone(420, 640, 0.1, 0.14, 'sine'); tone(640, 380, 0.14, 0.14, 'sine', 0.1); },
    unlock() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.12, 0.14, 'triangle', i * 0.07)); },
  };

  /* ------------------------------------------------------------------ */
  /* Art: characters                                                     */
  /* ------------------------------------------------------------------ */
  function ellipse(c, x, y, rx, ry, rot) { c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU); }

  /** Top-down ninja cat, facing +x after rotation. o: step, tail, squash, sneak, swipe, scale, alpha, hurt */
  function drawCat(c, x, y, face, o) {
    const sneak = o.sneak ? 1 : 0, sq = o.squash || 0, sc = o.scale || 1;
    const body = '#3b3a58', hi = '#7f7cc0', dark = '#15132a';
    c.save();
    c.translate(x, y); c.rotate(face); c.scale(sc, sc);
    if (o.alpha !== undefined) c.globalAlpha *= o.alpha;
    const sx = 1 + sq * 0.22 + sneak * 0.1, sy = 1 - sq * 0.2 - sneak * 0.12;
    c.scale(sx, sy);
    // tail: swishing chain
    const tp = o.tail || 0, amp = sneak ? 0.55 : 1;
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (let pass = 0; pass < 2; pass++) {
      c.strokeStyle = pass === 0 ? hi : body;
      c.beginPath(); c.moveTo(-8, 0);
      for (let i = 1; i <= 8; i++) c.lineTo(-8 - i * 3.3, Math.sin(tp - i * 0.55) * (1 + i * 1.25) * amp);
      c.lineWidth = pass === 0 ? 6.6 : 4.4; c.stroke();
    }
    c.fillStyle = '#d8d6ff'; c.beginPath(); c.arc(-8 - 8 * 3.3, Math.sin(tp - 8 * 0.55) * 11 * amp, 2.6, 0, TAU); c.fill();
    // paws
    const sp = o.step || 0, sw = o.swipe || 0;
    c.fillStyle = hi;
    for (let i = 0; i < 4; i++) {
      const front = i < 2, side = i % 2 ? 1 : -1;
      const ph = Math.sin(sp + (front ? 0 : Math.PI) + (i % 2 ? Math.PI : 0));
      let px = (front ? 7.5 : -6) + ph * 3.2, py = side * 6.6;
      if (front && side === 1 && sw > 0) px += Math.sin(Math.PI * sw) * 11;
      ellipse(c, px, py, 3.2, 2.4); c.fill();
    }
    // body
    c.fillStyle = hi; ellipse(c, 0, 0, 11.8, 8.4); c.fill();
    c.fillStyle = body; ellipse(c, 0, 0, 10.8, 7.5); c.fill();
    c.fillStyle = 'rgba(160,158,230,0.35)'; ellipse(c, -1, -1.6, 7.5, 2.6); c.fill();
    // head
    c.fillStyle = hi; c.beginPath(); c.arc(10.4, 0, 7, 0, TAU); c.fill();
    c.fillStyle = body; c.beginPath(); c.arc(10.4, 0, 6.2, 0, TAU); c.fill();
    // ears
    for (let s = -1; s <= 1; s += 2) {
      c.fillStyle = body; c.beginPath(); c.moveTo(6.8, s * 3.8); c.lineTo(8.4, s * 9.4); c.lineTo(12.4, s * 4.6); c.closePath(); c.fill();
      c.fillStyle = '#f08fb0'; c.beginPath(); c.moveTo(8, s * 5); c.lineTo(8.8, s * 8); c.lineTo(10.6, s * 5.4); c.closePath(); c.fill();
    }
    // mask + eyes
    c.fillStyle = dark; ellipse(c, 12.6, 0, 4.2, 5.4); c.fill();
    c.fillStyle = '#fff29a';
    for (let s = -1; s <= 1; s += 2) { ellipse(c, 13.6, s * 2.7, 1.9, 1.5); c.fill(); }
    c.fillStyle = dark;
    for (let s = -1; s <= 1; s += 2) { ellipse(c, 13.9, s * 2.7, 0.55, 1.3); c.fill(); }
    // headband + trailing tails
    c.strokeStyle = '#e63946'; c.lineWidth = 2.8; c.beginPath(); c.moveTo(8.4, -6.2); c.lineTo(8.4, 6.2); c.stroke();
    c.lineWidth = 2.2;
    for (let s = 0; s < 2; s++) {
      c.beginPath(); c.moveTo(8.2, 5.4 - s * 1.6);
      for (let i = 1; i <= 5; i++) c.lineTo(8.2 - i * 3.2, 5.4 - s * 2 + Math.sin(tp * 1.4 + i * 0.9 + s) * (1.2 + i * 0.5));
      c.stroke();
    }
    // nose + whiskers
    c.fillStyle = '#f48fb1'; c.beginPath(); c.arc(16.6, 0, 1.15, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(235,235,255,0.75)'; c.lineWidth = 0.7;
    for (let s = -1; s <= 1; s += 2) for (let k = 0; k < 2; k++) { c.beginPath(); c.moveTo(15.2, s * (1.6 + k)); c.lineTo(20.5, s * (4.2 + k * 2.4)); c.stroke(); }
    c.restore();
  }

  function drawDog(c, x, y, face, g, t) {
    const pal = g.color === 'grey' ? { b: '#98a2b3', l: '#c9d0da', e: '#586071' } : { b: '#c88b54', l: '#ecc89c', e: '#6e4326' };
    const eye = g.eye, awake = eye > 0.3;
    const wag = Math.sin(t * (g.state === 'chase' ? 22 : 7)) * (awake ? 0.5 : 0.12);
    c.save(); c.translate(x, y); c.rotate(face);
    // tail
    c.strokeStyle = pal.e; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-13, 0); c.quadraticCurveTo(-20, wag * 12, -24, wag * 18); c.stroke();
    // body
    c.fillStyle = pal.e; ellipse(c, 0, 0, 16.5, 11); c.fill();
    c.fillStyle = pal.b; ellipse(c, 0, 0, 15.2, 9.8); c.fill();
    if (g.color === 'grey') { c.fillStyle = pal.l; ellipse(c, -4, 0, 6, 5); c.fill(); }
    else { c.fillStyle = 'rgba(110,67,38,0.45)'; ellipse(c, -3, -3, 6, 3.4); c.fill(); }
    // legs when moving
    if (g.state !== 'idle' || g.moving) {
      c.fillStyle = pal.e;
      for (let i = 0; i < 4; i++) { const ph = Math.sin(t * 16 + i * 1.6) * 3; ellipse(c, (i < 2 ? 8 : -8) + ph, i % 2 ? 9.6 : -9.6, 3.2, 2.2); c.fill(); }
    }
    // head
    const hr = awake ? 8.8 : 8;
    c.fillStyle = pal.e; c.beginPath(); c.arc(14, 0, hr + 1, 0, TAU); c.fill();
    c.fillStyle = pal.b; c.beginPath(); c.arc(14, 0, hr, 0, TAU); c.fill();
    c.fillStyle = pal.l; ellipse(c, 21, 0, 5.8, 4.4); c.fill();
    c.fillStyle = '#1b1b22'; c.beginPath(); c.arc(25.4, 0, 2.1, 0, TAU); c.fill();
    // ears
    c.fillStyle = pal.e;
    for (let s = -1; s <= 1; s += 2) { ellipse(c, 10.5, s * 8.4, 4.8, 3.4, s * 0.5 + wag * 0.2); c.fill(); }
    // eyes
    for (let s = -1; s <= 1; s += 2) {
      if (eye < 0.25) { c.strokeStyle = '#2a1c14'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(16, s * 3.6 - 1.3); c.lineTo(16, s * 3.6 + 1.3); c.stroke(); }
      else {
        c.fillStyle = '#fff'; ellipse(c, 16.5, s * 3.7, 2.2, 1.2 + 1.3 * eye); c.fill();
        c.fillStyle = g.state === 'chase' ? '#d00000' : '#1b1b22'; c.beginPath(); c.arc(17.2, s * 3.7, 1.15, 0, TAU); c.fill();
      }
    }
    if (g.state === 'chase') { c.fillStyle = '#ff6b8b'; ellipse(c, 24.5, 0, 3, 1.8 + Math.abs(Math.sin(t * 18)) * 1.6); c.fill(); }
    c.restore();
  }

  function drawVacuum(c, x, y, face, g, t) {
    const led = g.state === 'chase' ? '#ff3b3b' : g.aware > 0.3 || g.state === 'investigate' ? '#ffd23f' : '#4cf08a';
    c.save(); c.translate(x, y); c.rotate(face);
    c.fillStyle = '#434a5c'; c.beginPath(); c.arc(0, 0, 13.6, 0, TAU); c.fill();
    const gr = c.createRadialGradient(-4, -4, 2, 0, 0, 13); gr.addColorStop(0, '#f4f6fb'); gr.addColorStop(1, '#a8b0c2');
    c.fillStyle = gr; c.beginPath(); c.arc(0, 0, 12.2, 0, TAU); c.fill();
    c.strokeStyle = '#2f3545'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 12.4, -1.1, 1.1); c.stroke();
    // brushes
    for (let s = -1; s <= 1; s += 2) {
      c.save(); c.translate(11, s * 10.4); c.rotate(t * 14 * s);
      c.strokeStyle = '#f08a24'; c.lineWidth = 1.6; c.lineCap = 'round';
      for (let k = 0; k < 3; k++) { const a = k * TAU / 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 4.4, Math.sin(a) * 4.4); c.stroke(); }
      c.restore();
    }
    // face dome
    c.fillStyle = '#e2e6ef'; c.beginPath(); c.arc(0, 0, 8, 0, TAU); c.fill();
    c.strokeStyle = led; c.lineWidth = 1.6; c.beginPath(); c.arc(0, 0, 8, 0, TAU); c.stroke();
    c.fillStyle = '#16192a';
    for (let s = -1; s <= 1; s += 2) { ellipse(c, 3.4, s * 2.9, 1.9, 2.2); c.fill(); }
    c.fillStyle = led;
    for (let s = -1; s <= 1; s += 2) { c.beginPath(); c.arc(3.8, s * 2.9, 0.9, 0, TAU); c.fill(); }
    c.strokeStyle = '#16192a'; c.lineWidth = 1.5;
    for (let s = -1; s <= 1; s += 2) { c.beginPath(); c.moveTo(1.6, s * 5.6); c.lineTo(5.6, s * 3.6 - s * 0.3); c.stroke(); }
    c.restore();
  }

  function drawButler(c, x, y, face, g, t) {
    const walk = g.moving ? Math.sin(t * 9) : 0;
    c.save(); c.translate(x, y); c.rotate(face);
    // feet
    c.fillStyle = '#0e0e14';
    ellipse(c, 3 + walk * 3, -5, 5, 3); c.fill(); ellipse(c, 3 - walk * 3, 5, 5, 3); c.fill();
    // shoulders
    c.fillStyle = '#1b1c27'; ellipse(c, 0, 0, 7.6, 14); c.fill();
    c.fillStyle = '#2b2d3d'; ellipse(c, -1, 0, 5, 11); c.fill();
    c.fillStyle = '#fff'; ellipse(c, 3.6, 0, 2.2, 4); c.fill();
    // flashlight arm
    c.strokeStyle = '#1b1c27'; c.lineWidth = 4.4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 10); c.lineTo(11, 10); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(12, 10, 2.6, 0, TAU); c.fill();
    c.fillStyle = '#5b6070'; c.fillRect(11, 8.2, 9, 3.6);
    c.fillStyle = '#fff6b0'; c.fillRect(19, 7.7, 2.4, 4.6);
    // other arm
    c.strokeStyle = '#1b1c27'; c.beginPath(); c.moveTo(0, -10); c.lineTo(5 - walk * 2, -11); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(6 - walk * 2, -11, 2.4, 0, TAU); c.fill();
    // head
    c.fillStyle = '#f1c9a5'; c.beginPath(); c.arc(1.5, 0, 7, 0, TAU); c.fill();
    c.fillStyle = '#d7d7e0'; c.beginPath(); c.arc(-1.5, 0, 6.1, Math.PI * 0.5, Math.PI * 1.5); c.fill();
    // mustache + nose + brow
    c.fillStyle = '#d7d7e0';
    ellipse(c, 7.2, -2.4, 2.4, 1.2, 0.5); c.fill(); ellipse(c, 7.2, 2.4, 2.4, 1.2, -0.5); c.fill();
    c.fillStyle = '#e7a98b'; c.beginPath(); c.arc(7.8, 0, 1.5, 0, TAU); c.fill();
    c.strokeStyle = g.state === 'chase' ? '#c0151f' : '#6b6b78'; c.lineWidth = 1.1;
    c.beginPath(); c.moveTo(5.2, -4.8); c.lineTo(6.6, -3.2); c.moveTo(5.2, 4.8); c.lineTo(6.6, 3.2); c.stroke();
    c.restore();
  }

  function drawParrot(c, x, y, face, g, t) {
    const pal = g.color === 'red' ? { b: '#e4572e', w: '#8e2a12', h: '#ffd166' } : { b: '#3ddc84', w: '#1f9d55', h: '#ffd23f' };
    const bob = Math.sin(t * 3) * 0.6, squawk = g.squawkT > 0 ? 1 : 0;
    c.save(); c.translate(x, y);
    // perch
    c.fillStyle = 'rgba(0,0,0,0.3)'; ellipse(c, 1, 4, 14, 11); c.fill();
    c.fillStyle = '#7a4e2b'; c.beginPath(); c.arc(0, 0, 12, 0, TAU); c.fill();
    c.fillStyle = '#a06a3c'; c.beginPath(); c.arc(0, 0, 10, 0, TAU); c.fill();
    c.strokeStyle = '#5a3820'; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.stroke();
    c.rotate(face);
    c.translate(0, bob);
    // tail
    c.fillStyle = pal.w; c.beginPath(); c.moveTo(-5, -3); c.lineTo(-17, -2 + Math.sin(t * 2) * 1.5); c.lineTo(-17, 3); c.lineTo(-5, 3); c.closePath(); c.fill();
    c.fillStyle = '#3aa0ff'; c.beginPath(); c.moveTo(-14, -1); c.lineTo(-19, 0); c.lineTo(-14, 2); c.closePath(); c.fill();
    // body + wings
    c.fillStyle = pal.b; ellipse(c, 0, 0, 9, 6.6); c.fill();
    const flap = squawk ? Math.sin(t * 40) * 4 : 0;
    c.fillStyle = pal.w;
    ellipse(c, -1, -6.5 - flap * 0.4, 7, 3.2, -0.2); c.fill(); ellipse(c, -1, 6.5 + flap * 0.4, 7, 3.2, 0.2); c.fill();
    // head
    c.fillStyle = pal.h; c.beginPath(); c.arc(7, 0, 4.6, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(8.6, -2.4, 1.7, 0, TAU); c.arc(8.6, 2.4, 1.7, 0, TAU); c.fill();
    c.fillStyle = '#111'; c.beginPath(); c.arc(9.1, -2.4, 0.9, 0, TAU); c.arc(9.1, 2.4, 0.9, 0, TAU); c.fill();
    c.fillStyle = '#ff9f1c';
    const open = squawk ? 3.4 : 0.8;
    c.beginPath(); c.moveTo(10.5, -1.2 - open * 0.4); c.lineTo(15.5, 0); c.lineTo(10.5, 1.2 + open * 0.4); c.closePath(); c.fill();
    c.restore();
  }

  function drawFish(c, x, y, rot, s, color) {
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s);
    c.fillStyle = color; ellipse(c, 0, 0, 8, 4.6); c.fill();
    c.beginPath(); c.moveTo(-6, 0); c.lineTo(-12, -4.6); c.lineTo(-12, 4.6); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.4)'; ellipse(c, 1, -1.6, 5, 1.4); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(4.6, -1, 1.5, 0, TAU); c.fill();
    c.fillStyle = '#111'; c.beginPath(); c.arc(4.9, -1, 0.7, 0, TAU); c.fill();
    c.restore();
  }
  function drawJewel(c, x, y, s, hue) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = 'hsl(' + hue + ',85%,62%)';
    c.beginPath(); c.moveTo(-7, -2); c.lineTo(-4, -7); c.lineTo(4, -7); c.lineTo(7, -2); c.lineTo(0, 8); c.closePath(); c.fill();
    c.fillStyle = 'hsl(' + hue + ',90%,82%)';
    c.beginPath(); c.moveTo(-4, -7); c.lineTo(0, -2); c.lineTo(4, -7); c.closePath(); c.fill();
    c.fillStyle = 'hsl(' + hue + ',70%,45%)';
    c.beginPath(); c.moveTo(0, -2); c.lineTo(7, -2); c.lineTo(0, 8); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 0.8;
    c.beginPath(); c.moveTo(-7, -2); c.lineTo(7, -2); c.moveTo(0, -2); c.lineTo(0, 8); c.stroke();
    c.restore();
  }
  const GOAL_COL = ['#f4c430', '#cfd8e6', '#ff8c69', '#b5651d', '#e8c07a', '#ffd700'];
  function drawGoal(c, x, y, kind, t) {
    const bob = Math.sin(t * 3) * 1.5;
    c.save(); c.translate(x, y + bob);
    // halo
    const gr = c.createRadialGradient(0, 0, 2, 0, 0, 26); gr.addColorStop(0, 'rgba(255,240,150,0.9)'); gr.addColorStop(1, 'rgba(255,240,150,0)');
    c.fillStyle = gr; c.beginPath(); c.arc(0, 0, 26 + Math.sin(t * 4) * 2, 0, TAU); c.fill();
    if (kind === 5) {
      c.rotate(Math.sin(t * 2) * 0.12);
      c.fillStyle = '#2f6fda'; ellipse(c, 0, 0, 13, 7.4); c.fill();
      c.beginPath(); c.moveTo(-10, 0); c.lineTo(-18, -7.4); c.lineTo(-18, 7.4); c.closePath(); c.fill();
      c.fillStyle = '#dfe9ff'; ellipse(c, 1, 2.6, 9, 3); c.fill();
      c.fillStyle = '#1b4aa8'; c.beginPath(); c.moveTo(-2, -6.5); c.lineTo(2, -12); c.lineTo(5, -6.5); c.closePath(); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(8, -1.6, 2.2, 0, TAU); c.fill();
      c.fillStyle = '#111'; c.beginPath(); c.arc(8.6, -1.6, 1.1, 0, TAU); c.fill();
      // crown
      c.fillStyle = '#ffd700'; c.beginPath(); c.moveTo(1, -8); c.lineTo(2, -14); c.lineTo(5, -10); c.lineTo(8, -14); c.lineTo(9, -8); c.closePath(); c.fill();
      c.fillStyle = '#e63946'; c.beginPath(); c.arc(5, -9, 1, 0, TAU); c.fill();
    } else {
      c.fillStyle = '#7c8493'; ellipse(c, 0, 1, 11.5, 11.5); c.fill();
      c.fillStyle = GOAL_COL[kind]; c.beginPath(); c.arc(0, 0, 10.5, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.4)'; ellipse(c, -3, -4, 6, 2.4, -0.4); c.fill();
      c.strokeStyle = '#6b5a1e'; c.lineWidth = 1.2; c.beginPath(); c.arc(0, 0, 7.2, 0, TAU); c.stroke();
      drawFish(c, 0, 0, 0, 0.55, '#3b2d12');
    }
    c.restore();
    // sparkle
    const k = (t * 1.3) % 1;
    c.save(); c.translate(x + 12, y - 12 + bob); c.globalAlpha = Math.sin(k * Math.PI);
    c.fillStyle = '#fff'; c.fillRect(-1, -6 * k - 1, 2, 12 * k + 2); c.fillRect(-6 * k - 1, -1, 12 * k + 2, 2); c.restore();
  }

  /** knockable shelf items (top-down) */
  function drawProp(c, x, y, kind, s, rot) {
    c.save(); c.translate(x, y); c.rotate(rot || 0); c.scale(s, s);
    if (kind === 0) { // vase
      c.fillStyle = '#2f6fda'; c.beginPath(); c.arc(0, 0, 7, 0, TAU); c.fill();
      c.fillStyle = '#9ec3ff'; c.beginPath(); c.arc(0, 0, 4.2, 0, TAU); c.fill();
      c.fillStyle = '#1b3d85'; c.beginPath(); c.arc(0, 0, 2.2, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.7)'; ellipse(c, -3.4, -3.4, 1.6, 1, -0.7); c.fill();
    } else if (kind === 1) { // mug
      c.fillStyle = '#e63946'; c.beginPath(); c.arc(0, 0, 5.8, 0, TAU); c.fill();
      c.fillStyle = '#4b2e1e'; c.beginPath(); c.arc(0, 0, 4, 0, TAU); c.fill();
      c.strokeStyle = '#e63946'; c.lineWidth = 2.4; c.beginPath(); c.arc(7, 0, 2.6, -1.5, 1.5); c.stroke();
    } else if (kind === 2) { // plant
      c.fillStyle = '#c0703a'; c.beginPath(); c.arc(0, 0, 5.4, 0, TAU); c.fill();
      c.fillStyle = '#34c76a';
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6; ellipse(c, Math.cos(a) * 4.4, Math.sin(a) * 4.4, 4.2, 1.8, a); c.fill(); }
      c.fillStyle = '#7bf0a4'; c.beginPath(); c.arc(0, 0, 1.8, 0, TAU); c.fill();
    } else { // trophy
      c.fillStyle = '#ffd700'; c.beginPath(); c.arc(0, 0, 6.2, 0, TAU); c.fill();
      c.fillStyle = '#fff3a0'; c.beginPath(); c.arc(0, 0, 3.6, 0, TAU); c.fill();
      c.fillStyle = '#b8860b'; c.beginPath(); c.arc(0, 0, 1.4, 0, TAU); c.fill();
      c.strokeStyle = '#ffd700'; c.lineWidth = 1.6; c.beginPath(); c.arc(-7, 0, 2.4, 1.6, 4.7); c.arc(7, 0, 2.4, -1.6, 1.6); c.stroke();
    }
    c.restore();
  }

  /** Front-view cat face used on the title / caught / win screens. mood: sly | shock | smug */
  function drawCatFace(c, x, y, s, t, mood, tailP) {
    c.save(); c.translate(x, y); c.scale(s, s);
    const body = '#3b3a58', hi = '#7f7cc0', dark = '#15132a';
    // ears
    for (let k = -1; k <= 1; k += 2) {
      c.fillStyle = hi; c.beginPath(); c.moveTo(k * 18, -26); c.lineTo(k * 44, -62); c.lineTo(k * 50, -14); c.closePath(); c.fill();
      c.fillStyle = body; c.beginPath(); c.moveTo(k * 22, -27); c.lineTo(k * 42, -55); c.lineTo(k * 46, -17); c.closePath(); c.fill();
      c.fillStyle = '#f08fb0'; c.beginPath(); c.moveTo(k * 28, -28); c.lineTo(k * 40, -47); c.lineTo(k * 42, -22); c.closePath(); c.fill();
    }
    c.fillStyle = hi; ellipse(c, 0, 0, 54, 44); c.fill();
    c.fillStyle = body; ellipse(c, 0, 0, 51, 41); c.fill();
    // headband
    c.fillStyle = '#e63946'; c.beginPath(); c.moveTo(-50, -17); c.quadraticCurveTo(0, -30, 50, -17); c.lineTo(50, -8); c.quadraticCurveTo(0, -21, -50, -8); c.closePath(); c.fill();
    c.fillStyle = '#ffd166'; c.beginPath(); c.arc(0, -19, 5, 0, TAU); c.fill();
    c.strokeStyle = '#e63946'; c.lineWidth = 6; c.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      c.beginPath(); c.moveTo(48, -12 + i * 4);
      for (let j = 1; j <= 6; j++) c.lineTo(48 + j * 8, -12 + i * 6 + Math.sin(t * 5 + j * 0.8 + i) * (3 + j));
      c.stroke();
    }
    // mask
    c.fillStyle = dark; ellipse(c, 0, 4, 44, 17); c.fill();
    // eyes
    const blink = (t % 3.4) > 3.25 ? 0.1 : 1;
    for (let k = -1; k <= 1; k += 2) {
      const ex = k * 22;
      if (mood === 'smug') {
        c.strokeStyle = '#fff29a'; c.lineWidth = 4; c.beginPath(); c.arc(ex, 8, 9, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
      } else {
        const hs = mood === 'shock' ? 1.25 : mood === 'sly' ? 0.62 : 1;
        c.fillStyle = '#fff29a'; ellipse(c, ex, 4, 11 * (mood === 'shock' ? 1.1 : 1), 9.5 * blink * hs); c.fill();
        c.fillStyle = dark; ellipse(c, ex + (mood === 'sly' ? Math.sin(t * 1.5) * 3 : 0), 4, mood === 'shock' ? 1.8 : 2.8, 8.5 * blink * hs); c.fill();
        if (mood === 'sly') { c.fillStyle = body; c.fillRect(ex - 13, -6, 26, 7.5); }
      }
    }
    // nose, mouth, whiskers
    c.fillStyle = '#f48fb1'; c.beginPath(); c.moveTo(-5, 20); c.lineTo(5, 20); c.lineTo(0, 26); c.closePath(); c.fill();
    c.strokeStyle = '#d8d6ff'; c.lineWidth = 2; c.lineCap = 'round';
    c.beginPath();
    if (mood === 'shock') { ellipse(c, 0, 33, 4, 5); c.stroke(); }
    else { c.moveTo(0, 26); c.lineTo(0, 29); c.moveTo(-9, 31); c.quadraticCurveTo(-4, 35, 0, 29); c.quadraticCurveTo(4, 35, 9, 31); c.stroke(); }
    c.lineWidth = 1.4; c.strokeStyle = 'rgba(235,235,255,0.8)';
    for (let k = -1; k <= 1; k += 2) for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(k * 30, 22 + i * 3); c.lineTo(k * 68, 14 + i * 10); c.stroke(); }
    if (mood === 'shock') { c.fillStyle = '#7fd4ff'; c.beginPath(); c.moveTo(56, -4); c.quadraticCurveTo(64, 10, 56, 16); c.quadraticCurveTo(48, 10, 56, -4); c.fill(); }
    c.restore();
  }

  /* ------------------------------------------------------------------ */
  /* Level runtime: grid, static art                                     */
  /* ------------------------------------------------------------------ */
  let grid = [], solidArr = new Uint8Array(COLS * ROWS), curLevel = 0, L = LEVELS[0], staticArt = null, roomLights = [];

  function tileAt(tx, ty) { return tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS ? '#' : grid[ty][tx]; }
  function solidAtPx(x, y) { return SOLID[tileAt(Math.floor(x / TS), Math.floor(y / TS))] === 1; }
  function roomKind(tx, ty) {
    for (let i = 0; i < L.rooms.length; i++) { const r = L.rooms[i]; if (tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h) return r.kind; }
    return 'hall';
  }

  const FLOORS = {
    wood: ['#a06c46', '#aa7650', '#7a5035'],
    kitchen: ['#d6dedb', '#a9bdbb', '#7f9694'],
    living: ['#8a4660', '#82405a', '#5f2d42'],
    study: ['#6f4a37', '#785340', '#4b3024'],
    vault: ['#6d7b8d', '#788699', '#46525f'],
    hall: ['#7d7494', '#867da0', '#564e6d'],
  };

  function floorTile(c, kind, tx, ty, rnd) {
    const f = FLOORS[kind] || FLOORS.wood, x = tx * TS, y = ty * TS;
    if (kind === 'kitchen') {
      c.fillStyle = (tx + ty) % 2 ? f[0] : f[1]; c.fillRect(x, y, TS, TS);
      c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(x, y, TS, 2);
    } else if (kind === 'vault') {
      c.fillStyle = (tx + ty) % 2 ? f[0] : f[1]; c.fillRect(x, y, TS, TS);
      c.strokeStyle = 'rgba(240,200,90,0.55)'; c.lineWidth = 1; c.strokeRect(x + 1.5, y + 1.5, TS - 3, TS - 3);
      c.fillStyle = f[2];
      for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(x + 5 + (i % 2) * 20, y + 5 + ((i / 2) | 0) * 20, 1.4, 0, TAU); c.fill(); }
    } else if (kind === 'living' || kind === 'hall') {
      c.fillStyle = (tx + ty) % 2 ? f[0] : f[1]; c.fillRect(x, y, TS, TS);
      c.fillStyle = f[2]; c.globalAlpha = 0.35;
      for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(x + 4 + rnd() * 22, y + 4 + rnd() * 22, 1.2, 0, TAU); c.fill(); }
      c.globalAlpha = 1;
    } else {
      c.fillStyle = ty % 2 ? f[0] : f[1]; c.fillRect(x, y, TS, TS);
      c.fillStyle = f[2]; c.globalAlpha = 0.55;
      c.fillRect(x, y + TS - 1, TS, 1);
      c.fillRect(x + ((tx * 13 + ty * 7) % 3) * 9 + 6, y, 1, TS);
      c.globalAlpha = 1;
    }
  }

  function blockStyle(ch, kind) {
    if (ch === 'v') return { top: '#9a6a43', front: '#5d3b22', trim: '#c89462', k: 'shelf' };
    if (ch === 'F') {
      if (kind === 'kitchen') return { top: '#f2f5f7', front: '#b8c4cc', trim: '#8a99a3', k: 'fridge' };
      if (kind === 'vault') return { top: '#59677a', front: '#2f3947', trim: '#8fa0b4', k: 'locker' };
      return { top: '#5b3a26', front: '#3d2616', trim: '#8a5c3b', k: 'books' };
    }
    if (kind === 'kitchen') return { top: '#e4d6b4', front: '#9c855a', trim: '#6d5a3a', k: 'counter' };
    if (kind === 'vault') return { top: '#f6cf55', front: '#b3820d', trim: '#fff0a0', k: 'gold' };
    if (kind === 'study') return { top: '#7d5a3c', front: '#4a3220', trim: '#b88a5a', k: 'chest' };
    if (kind === 'hall') return { top: '#6d5fa6', front: '#40366d', trim: '#a498e0', k: 'bench' };
    return { top: '#c25b55', front: '#823330', trim: '#e88f88', k: 'sofa' };
  }

  function drawBlock(c, tx, ty, ch, kind) {
    const same = (dx, dy) => { const t = tileAt(tx + dx, ty + dy); return t === ch || (ch === 'S' && t === 'v') || (ch === 'v' && t === 'S'); };
    const st = blockStyle(ch, kind);
    const x0 = tx * TS + (same(-1, 0) ? 0 : 2), x1 = (tx + 1) * TS - (same(1, 0) ? 0 : 2);
    const y0 = ty * TS + (same(0, -1) ? 0 : 2), y1 = (ty + 1) * TS - (same(0, 1) ? 0 : 1);
    const fh = ch === 'F' ? 11 : 7, hasFront = !same(0, 1);
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(x0 + 2, y0 + 4, x1 - x0, y1 - y0);
    if (hasFront) { c.fillStyle = st.front; c.fillRect(x0, y1 - fh, x1 - x0, fh); }
    const th = hasFront ? y1 - y0 - fh : y1 - y0;
    c.fillStyle = st.top; c.fillRect(x0, y0, x1 - x0, th);
    c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(x0, y0, x1 - x0, 2);
    const fy = y1 - fh;
    if (st.k === 'books') {
      const cols = ['#c0392b', '#2e86c1', '#27ae60', '#f1c40f', '#8e44ad', '#e67e22'];
      for (let i = 0; i < 6; i++) { c.fillStyle = cols[(tx * 3 + i + ty) % cols.length]; c.fillRect(tx * TS + 3 + i * 4.4, fy + 1.5, 3.4, hasFront ? fh - 3 : 0); }
      c.strokeStyle = st.trim; c.lineWidth = 1.2; c.strokeRect(x0 + 1, y0 + 1, x1 - x0 - 2, th - 2);
    } else if (st.k === 'fridge') {
      c.strokeStyle = st.trim; c.lineWidth = 1.2; c.strokeRect(x0 + 1, y0 + 1, x1 - x0 - 2, th - 2);
      c.fillStyle = '#7b8791'; c.fillRect(tx * TS + 22, y0 + 4, 2.4, 9);
      c.fillStyle = '#d8e0e5'; if (hasFront) c.fillRect(x0, fy, x1 - x0, 2);
    } else if (st.k === 'locker') {
      c.strokeStyle = st.trim; c.lineWidth = 1; c.strokeRect(x0 + 2, y0 + 2, x1 - x0 - 4, th - 4);
      c.fillStyle = '#d4af37'; c.beginPath(); c.arc(tx * TS + 15, ty * TS + 13, 4, 0, TAU); c.fill();
      c.fillStyle = '#2f3947'; c.beginPath(); c.arc(tx * TS + 15, ty * TS + 13, 2, 0, TAU); c.fill();
    } else if (st.k === 'counter') {
      c.strokeStyle = st.trim; c.lineWidth = 1; c.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, th - 1);
      if ((tx + ty) % 3 === 0) { c.fillStyle = '#9fb7c8'; c.fillRect(tx * TS + 6, ty * TS + 6, 18, 11); c.fillStyle = '#6e8798'; c.beginPath(); c.arc(tx * TS + 15, ty * TS + 11, 2.4, 0, TAU); c.fill(); }
    } else if (st.k === 'gold') {
      c.strokeStyle = st.trim; c.lineWidth = 1;
      for (let i = 0; i < 2; i++) c.strokeRect(tx * TS + 4, ty * TS + 4 + i * 10, 22, 8);
    } else if (st.k === 'sofa') {
      c.fillStyle = st.trim; c.globalAlpha = 0.45; c.fillRect(x0 + 2, y0 + 2, x1 - x0 - 4, 5); c.globalAlpha = 1;
      c.strokeStyle = st.front; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(tx * TS + 0.5, y0 + 6); c.lineTo(tx * TS + 0.5, y1 - fh); c.stroke();
    } else if (st.k === 'shelf') {
      c.strokeStyle = st.trim; c.lineWidth = 1; c.strokeRect(x0 + 1, y0 + 1, x1 - x0 - 2, th - 2);
      c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(x0 + 3, y0 + 3, x1 - x0 - 6, th - 6);
    } else {
      c.strokeStyle = st.trim; c.lineWidth = 1; c.strokeRect(x0 + 1, y0 + 1, x1 - x0 - 2, th - 2);
    }
  }

  function buildStatic() {
    return PG.offscreen(W, H, (c) => {
      const rnd = PG.seeded(curLevel * 131 + 7);
      for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) if (grid[ty][tx] !== '#') floorTile(c, roomKind(tx, ty), tx, ty, rnd);
      // rugs
      L.rooms.forEach((r) => {
        if (r.kind === 'kitchen' || r.kind === 'vault' || r.w < 8 || r.h < 6) return;
        const x = (r.x + 2.5) * TS, y = (r.y + 2.5) * TS, w = (r.w - 5) * TS, h = (r.h - 5) * TS;
        if (w < 60 || h < 60) return;
        const pal = r.kind === 'living' ? ['#d9b44a', '#5b2a44'] : r.kind === 'study' ? ['#c9a55a', '#37503f'] : ['#cbb7ff', '#3a3159'];
        c.globalAlpha = 0.55;
        c.fillStyle = pal[0]; PG.ui.roundRect(c, x, y, w, h, 10); c.fill();
        c.fillStyle = pal[1]; PG.ui.roundRect(c, x + 6, y + 6, w - 12, h - 12, 7); c.fill();
        c.strokeStyle = pal[0]; c.lineWidth = 1.5; PG.ui.roundRect(c, x + 12, y + 12, w - 24, h - 24, 5); c.stroke();
        c.globalAlpha = 1;
      });
      // wall shadows on floor
      for (let ty = 1; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
        const t = grid[ty][tx], up = grid[ty - 1][tx];
        if (OPAQUE[up] && !OPAQUE[t] && t !== '#') {
          const g = c.createLinearGradient(0, ty * TS, 0, ty * TS + 12);
          g.addColorStop(0, 'rgba(0,0,0,0.38)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = g; c.fillRect(tx * TS, ty * TS, TS, 12);
        }
      }
      // walls
      for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
        if (grid[ty][tx] !== '#') continue;
        const x = tx * TS, y = ty * TS;
        c.fillStyle = '#3a3262'; c.fillRect(x, y, TS, TS);
        c.strokeStyle = 'rgba(20,14,48,0.55)'; c.lineWidth = 1;
        for (let by = 0; by < 3; by++) {
          c.beginPath(); c.moveTo(x, y + by * 10 + 0.5); c.lineTo(x + TS, y + by * 10 + 0.5);
          const off = (by + tx) % 2 ? 7 : 17; c.moveTo(x + off + 0.5, y + by * 10); c.lineTo(x + off + 0.5, y + by * 10 + 10); c.stroke();
        }
        if (!OPAQUE[tileAt(tx, ty - 1)] || tileAt(tx, ty - 1) === 'F') { c.fillStyle = '#5f569a'; c.fillRect(x, y, TS, 2); }
        if (tileAt(tx, ty + 1) !== '#') {
          c.fillStyle = '#1f1a3a'; c.fillRect(x, y + TS - 9, TS, 9);
          c.fillStyle = '#4b4380'; c.fillRect(x, y + TS - 9, TS, 1.5);
        }
      }
      // furniture
      for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
        const ch = grid[ty][tx];
        if (ch === 'F' || ch === 'S' || ch === 'v') drawBlock(c, tx, ty, ch, roomKind(tx, ty));
      }
      // baseboard glow on top wall for mood
    }, 2);
  }

  /* ------------------------------------------------------------------ */
  /* Runtime state                                                       */
  /* ------------------------------------------------------------------ */
  const GT = {
    dog: { r: 11, patrol: 52, invest: 84, chase: 128, range: 138, half: 31 * DEG, seeRate: 1.8, hear: 1.0, alarm: 270 },
    butler: { r: 11, patrol: 58, invest: 86, chase: 122, range: 190, half: 23 * DEG, seeRate: 2.3, hear: 0.9, alarm: 210 },
    vacuum: { r: 12, patrol: 56, invest: 72, chase: 106, range: 92, half: 52 * DEG, seeRate: 2.6, hear: 0.22, alarm: 140 },
    parrot: { r: 10, patrol: 0, invest: 0, chase: 0, range: 125, half: Math.PI, seeRate: 1.7, hear: 1.35, alarm: 0 },
  };
  const NCONE = 20;
  const cat = { x: 0, y: 0, vx: 0, vy: 0, face: 0, r: 8, step: 0, tail: 0, squash: 0, sneak: false, hidden: false, swipe: 0, dustT: 0, noiseT: 0, hideBlend: 0, inHide: '' };
  let guards = [], loot = [], props = [], hides = [], noises = [], decals = [], exitTile = null;
  let P = null; // per-attempt state

  function newAttempt() {
    return { mode: 'play', t: 0, time: 0, spotted: false, score: 0, got: 0, lootTotal: 0, goalGot: false, exitOpen: false, banner: 0, attempt: 1, caught: null, caughtMsg: '', lastSnitch: -99, chaseCount: 0, calmT: 0, musicChase: false, result: null, resT: 0, alertPulse: 0, hintsSeen: {}, pressWasKnock: null, pointerKnock: null, shownStars: 0 };
  }

  function initLevel(attempt) {
    L = LEVELS[curLevel];
    grid = L.map.map((r) => r.split(''));
    loot = []; props = []; hides = []; noises = []; decals = []; guards = [];
    exitTile = null; roomLights = [];
    let start = { x: 2, y: 2 };
    for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
      const ch = grid[ty][tx], px = (tx + 0.5) * TS, py = (ty + 0.5) * TS;
      if (ch === 'P') { start = { x: px, y: py }; grid[ty][tx] = '.'; }
      else if (ch === 'E') { exitTile = { x: px, y: py, tx: tx, ty: ty }; }
      else if (ch === 'f' || ch === 'j' || ch === 'G') {
        loot.push({ x: px, y: py, kind: ch, got: false, ph: rand(0, TAU), val: ch === 'f' ? 100 : ch === 'j' ? 300 : 500, hue: PG.pick([190, 320, 140, 45]), fcol: PG.pick(['#4db6e8', '#ff9f43', '#6ee7b7']) });
        grid[ty][tx] = '.';
      } else if (ch === 'v') {
        props.push({ x: px, y: py, tx: tx, ty: ty, kind: (tx * 3 + ty * 5) % 4, state: 'shelf', t: 0, sx: px, sy: py, lx: px, ly: py, rot: 0 });
      } else if (ch === 'T' || ch === 'B') { hides.push({ x: px, y: py, tx: tx, ty: ty, ch: ch }); }
    }
    for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) solidArr[ty * COLS + tx] = SOLID[grid[ty][tx]] ? 1 : 0;
    L.guards.forEach((d) => guards.push(makeGuard(d)));
    L.rooms.forEach((r) => {
      const nx = Math.max(1, Math.ceil(r.w / 8)), ny = Math.max(1, Math.ceil(r.h / 8));
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        roomLights.push({ x: (r.x + (i + 0.5) * r.w / nx) * TS, y: (r.y + (j + 0.5) * r.h / ny) * TS, r: Math.max(r.w / nx, r.h / ny) * TS * 0.7, a: r.kind === 'vault' ? 0.5 : r.kind === 'kitchen' ? 0.8 : 0.62 });
      }
    });
    staticArt = buildStatic();
    cat.x = start.x; cat.y = start.y; cat.vx = cat.vy = 0; cat.face = 0; cat.hidden = false; cat.squash = 0; cat.swipe = 0; cat.hideBlend = 0; cat.inHide = '';
    P = newAttempt();
    P.attempt = attempt || 1;
    P.lootTotal = loot.filter((l) => l.kind !== 'G').length;
    P.banner = 3.0;
    fx.clear();
    audio.music.start(SONG_SNEAK);
    game.report('start');
  }

  function makeGuard(d) {
    const T = GT[d.type];
    const g = {
      type: d.type, def: d, x: (d.x + 0.5) * TS, y: (d.y + 0.5) * TS, hx: (d.x + 0.5) * TS, hy: (d.y + 0.5) * TS,
      r: T.r, face: (d.face || 0) * DEG, baseFace: (d.face || 0) * DEG, sweep: (d.sweep || 0) * DEG, state: 'idle', aware: 0, goalX: 0, goalY: 0, seenX: 0, seenY: 0,
      wi: 0, pauseT: 0.5, pause: d.pause === undefined ? 0.8 : d.pause, t: rand(0, 10), bubble: null, barkCd: rand(2, 5), searchT: 0, loseT: 0, chaseT: 0, moving: false,
      eye: d.type === 'dog' ? 0 : 1, eyeT: rand(1.2, 4), eyePhase: 0, color: d.color || 'brown',
      path: d.path ? d.path.map((p) => [(p[0] + 0.5) * TS, (p[1] + 0.5) * TS]) : null,
      field: new Int16Array(COLS * ROWS), queue: new Int16Array(COLS * ROWS), fkey: -1, poly: new Float32Array((NCONE + 2) * 2), polyN: 0,
      squawkQ: 0, squawkT: 0, mimic: '', cool: 0, look: (d.face || 0) * DEG, chatT: rand(4, 9), zT: rand(0, 1),
    };
    if (g.path) { g.wi = d.path.length > 1 ? 1 : 0; g.face = Math.atan2(g.path[g.wi][1] - g.y, g.path[g.wi][0] - g.x); }
    return g;
  }

  /* ---------- geometry helpers ---------- */
  function rayLen(x0, y0, ang, maxD, solidToo) {
    const cx = Math.cos(ang), sy = Math.sin(ang), tbl = solidToo ? SOLID : OPAQUE;
    for (let d = 5; d <= maxD; d += 5) {
      if (tbl[tileAt(Math.floor((x0 + cx * d) / TS), Math.floor((y0 + sy * d) / TS))] === 1) return d;
    }
    return maxD;
  }
  function lineClear(x0, y0, x1, y1, r) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
    if (d < 1) return true;
    const nx = -dy / d * r, ny = dx / d * r, n = Math.ceil(d / 6);
    for (let i = 1; i <= n; i++) {
      const k = i / n, x = x0 + dx * k, y = y0 + dy * k;
      if (solidAtPx(x, y) || solidAtPx(x + nx, y + ny) || solidAtPx(x - nx, y - ny)) return false;
    }
    return true;
  }
  function collides(x, y, r) {
    const x0 = Math.floor((x - r) / TS), x1 = Math.floor((x + r) / TS), y0 = Math.floor((y - r) / TS), y1 = Math.floor((y + r) / TS);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (SOLID[tileAt(tx, ty)] === 1) return true;
    return false;
  }
  function moveBody(b, dx, dy, r) {
    let nx = b.x + dx;
    if (collides(nx, b.y, r)) { nx = dx > 0 ? Math.floor((b.x + r + dx) / TS) * TS - r - 0.01 : (Math.floor((b.x - r + dx) / TS) + 1) * TS + r + 0.01; if (collides(nx, b.y, r)) nx = b.x; }
    b.x = nx;
    let ny = b.y + dy;
    if (collides(b.x, ny, r)) { ny = dy > 0 ? Math.floor((b.y + r + dy) / TS) * TS - r - 0.01 : (Math.floor((b.y - r + dy) / TS) + 1) * TS + r + 0.01; if (collides(b.x, ny, r)) ny = b.y; }
    b.y = ny;
  }
  function nearestFree(tx, ty) {
    if (!solidArr[ty * COLS + tx] && tx > 0 && ty > 0 && tx < COLS - 1 && ty < ROWS - 1) return [tx, ty];
    for (let rr = 1; rr < 5; rr++) for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) {
      const x = tx + dx, y = ty + dy;
      if (x > 0 && y > 0 && x < COLS - 1 && y < ROWS - 1 && !solidArr[y * COLS + x]) return [x, y];
    }
    return [tx, ty];
  }

  const DX8 = [1, -1, 0, 0, 1, 1, -1, -1], DY8 = [0, 0, 1, -1, 1, -1, 1, -1];
  function buildField(g, tx, ty) {
    const f = g.field, q = g.queue;
    f.fill(32767);
    let h = 0, t = 0;
    const i0 = ty * COLS + tx; f[i0] = 0; q[t++] = i0;
    while (h < t) {
      const i = q[h++], cx = i % COLS, cy = (i / COLS) | 0, d = f[i] + 1;
      for (let k = 0; k < 8; k++) {
        const nx = cx + DX8[k], ny = cy + DY8[k];
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
        const ni = ny * COLS + nx;
        if (f[ni] <= d || solidArr[ni]) continue;
        if (k >= 4 && (solidArr[cy * COLS + nx] || solidArr[ny * COLS + cx])) continue;
        f[ni] = d; q[t++] = ni;
      }
    }
  }
  const navOut = { x: 0, y: 0 };
  function navTarget(g, gx, gy) {
    const f = nearestFree(clamp(Math.floor(gx / TS), 0, COLS - 1), clamp(Math.floor(gy / TS), 0, ROWS - 1));
    const key = f[1] * COLS + f[0];
    if (g.fkey !== key) { buildField(g, f[0], f[1]); g.fkey = key; }
    const cx = clamp(Math.floor(g.x / TS), 0, COLS - 1), cy = clamp(Math.floor(g.y / TS), 0, ROWS - 1);
    if (cx === f[0] && cy === f[1]) { navOut.x = gx; navOut.y = gy; return navOut; }
    const cur = g.field[cy * COLS + cx];
    let best = cur, bx = -1, by = -1;
    for (let k = 0; k < 8; k++) {
      const nx = cx + DX8[k], ny = cy + DY8[k];
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      if (k >= 4 && (solidArr[cy * COLS + nx] || solidArr[ny * COLS + cx])) continue;
      const v = g.field[ny * COLS + nx];
      if (v < best) { best = v; bx = nx; by = ny; }
    }
    if (bx < 0) { navOut.x = gx; navOut.y = gy; } else { navOut.x = (bx + 0.5) * TS; navOut.y = (by + 0.5) * TS; }
    return navOut;
  }

  /** Move guard toward a point (pathfinding around walls); returns distance left to the real target. */
  function moveGuard(g, tx, ty, speed, dt) {
    let gx = tx, gy = ty;
    if (!lineClear(g.x, g.y, tx, ty, g.r * 0.85)) { const n = navTarget(g, tx, ty); gx = n.x; gy = n.y; }
    const dx = gx - g.x, dy = gy - g.y, d = Math.hypot(dx, dy);
    if (d > 0.5) {
      const s = Math.min(speed * dt, d);
      moveBody(g, dx / d * s, dy / d * s, g.r);
      g.face = turnToward(g.face, Math.atan2(dy, dx), 9 * dt);
      g.moving = true;
    }
    return Math.hypot(tx - g.x, ty - g.y);
  }

  /* ---------- noise ---------- */
  function emitNoise(x, y, r, kind, src, visualOnly) {
    noises.push({ x: x, y: y, r: r, t: 0, max: 0.75, kind: kind });
    if (noises.length > 20) noises.shift();
    if (visualOnly) return;
    for (let i = 0; i < guards.length; i++) if (guards[i] !== src) hearNoise(guards[i], x, y, r, kind);
  }

  function hearNoise(g, x, y, r, kind) {
    const T = GT[g.type], d = Math.hypot(g.x - x, g.y - y);
    let rr = r * T.hear;
    if (g.type === 'dog' && g.eye < 0.2 && g.state === 'idle') rr *= 0.72;
    if (d > rr) return;
    if (g.type === 'parrot') {
      if (kind === 'squawk' || kind === 'alarm' || g.cool > 0 || g.squawkQ > 0) return;
      g.squawkQ = 0.7 + rand(0, 0.5);
      g.mimic = kind === 'knock' ? 'CRASH!' : kind === 'step' ? 'tip tap tip tap!' : kind === 'pickup' ? 'ooh, shiny!' : '*MROW*';
      g.look = Math.atan2(y - g.y, x - g.x);
      return;
    }
    if (g.state === 'chase') return;
    g.goalX = x; g.goalY = y;
    g.aware = Math.max(g.aware, 0.42);
    if (g.state !== 'investigate') { g.state = 'investigate'; bark(g, 'sus'); }
  }

  function bark(g, kind, force) {
    if (!force && g.barkCd > 0) return;
    let pool, snd;
    if (g.type === 'dog') { pool = kind === 'alert' ? BARKS.dogAlert : kind === 'sus' ? BARKS.dogSus : BARKS.dogSleep; snd = kind === 'alert' ? 'bark' : 'huh'; }
    else if (g.type === 'butler') { pool = kind === 'alert' ? BARKS.butlerAlert : kind === 'sus' ? BARKS.butlerSus : BARKS.butlerIdle; snd = kind === 'alert' ? 'alert' : 'huh'; }
    else if (g.type === 'vacuum') { pool = kind === 'alert' ? BARKS.vacAlert : kind === 'sus' ? BARKS.vacSus : BARKS.vacIdle; snd = 'beep'; }
    else { pool = kind === 'snitch' ? BARKS.parrotSnitch : BARKS.parrotIdle; snd = 'squawk'; }
    const text = pick(pool);
    g.bubble = { text: text, t: 0, max: kind === 'idle' ? 2.2 : 1.7, kind: kind };
    g.barkCd = kind === 'idle' ? 6 : 1.2;
    if (kind !== 'idle') SFX[snd]();
    else if (g.type !== 'dog') SFX.beep();
  }

  /* ---------- vision ---------- */
  function guardSees(g) {
    const T = GT[g.type];
    const dx = cat.x - g.x, dy = cat.y - g.y, d = Math.hypot(dx, dy);
    let range = T.range * (g.type === 'dog' ? g.eye : 1);
    if (cat.sneak && !cat.sprintHeld) range *= 0.84;
    const chasing = g.state === 'chase';
    if (chasing) range *= 1.4;
    if (d > range || range < 4) return 0;
    if (g.type === 'dog' && g.eye < 0.65 && !chasing) return 0;
    if (cat.hidden && !(g.type === 'dog' && d < 36)) return 0;
    if (!chasing && g.type !== 'parrot') {
      if (Math.abs(angDiff(Math.atan2(dy, dx), g.face)) > T.half) return 0;
    }
    if (d > 4 && !lineClear(g.x, g.y, cat.x, cat.y, 0)) {
      // opaque-only check (low furniture does not hide a cat from view)
      if (rayLen(g.x, g.y, Math.atan2(dy, dx), d, false) < d - 4) return 0;
    } else if (d > 4 && rayLen(g.x, g.y, Math.atan2(dy, dx), d, false) < d - 4) return 0;
    return d;
  }

  function computeCone(g) {
    const T = GT[g.type];
    const range = T.range * (g.type === 'dog' ? g.eye : 1) * (g.state === 'chase' ? 1.2 : 1);
    g.polyN = 0;
    if (g.type === 'parrot' || range < 6) return;
    const p = g.poly, half = T.half;
    p[0] = g.x; p[1] = g.y;
    for (let i = 0; i <= NCONE; i++) {
      const a = g.face - half + (half * 2) * (i / NCONE);
      const d = rayLen(g.x, g.y, a, range, false);
      p[(i + 1) * 2] = g.x + Math.cos(a) * d; p[(i + 1) * 2 + 1] = g.y + Math.sin(a) * d;
    }
    g.polyN = NCONE + 2;
  }

  function startChase(g) {
    if (g.state === 'chase') return;
    g.state = 'chase'; g.aware = 1; g.chaseT = 0; g.loseT = 0; g.eye = 1;
    g.seenX = cat.x; g.seenY = cat.y;
    P.spotted = true;
    bark(g, 'alert', true);
    fx.text(g.x, g.y - 34, '!', { size: 34, color: '#ff4d5e', life: 0.9, vy: -30 });
    fx.shake(5); game.hitstop(0.09);
    emitNoise(g.x, g.y, GT[g.type].alarm, 'alarm', g);
  }

  function updateGuard(g, dt) {
    const T = GT[g.type];
    g.t += dt; g.moving = false;
    if (g.bubble) { g.bubble.t += dt; if (g.bubble.t > g.bubble.max) g.bubble = null; }
    if (g.barkCd > 0) g.barkCd -= dt;
    if (g.type === 'parrot') { updateParrot(g, dt, T); return; }

    // dog drowsiness cycle
    if (g.type === 'dog') {
      if (g.state === 'idle') {
        g.eyeT -= dt;
        if (g.eyeT <= 0) { g.eyePhase = g.eyePhase === 0 ? 1 : 0; g.eyeT = g.eyePhase === 1 ? 1.7 : rand(3.4, 5.4); }
        g.eye = PG.approach(g.eye, g.eyePhase === 1 ? 1 : 0, dt * (g.eyePhase === 1 ? 2.4 : 1.1));
        if (g.eye < 0.15) { g.zT -= dt; if (g.zT <= 0) { g.zT = 1.3; fx.text(g.x + 12, g.y - 12, pick(['z', 'Z', 'z']), { size: 17, color: '#bfe3ff', life: 1.3, vy: -22 }); if (g.barkCd <= 0 && Math.random() < 0.25) bark(g, 'idle'); } }
      } else g.eye = PG.approach(g.eye, 1, dt * 3);
    }

    // awareness
    if (g.state !== 'chase') {
      const d = guardSees(g);
      if (d > 0) {
        const range = T.range * (g.type === 'dog' ? g.eye : 1);
        let gain = T.seeRate * (1 - 0.5 * d / Math.max(range, 1)) * (cat.sneak ? 0.62 : 1);
        if (d < 46) gain *= 3;
        g.aware = Math.min(1, g.aware + gain * dt);
        g.seenX = cat.x; g.seenY = cat.y;
        if (g.aware > 0.3) {
          if (g.state !== 'investigate') { g.state = 'investigate'; bark(g, 'sus'); }
          g.goalX = cat.x; g.goalY = cat.y;
        }
        if (g.aware >= 1) startChase(g);
      } else g.aware = Math.max(0, g.aware - 0.26 * dt);
    }

    switch (g.state) {
      case 'idle': {
        if (g.path) {
          if (g.pauseT > 0) { g.pauseT -= dt; g.face += Math.sin(g.t * 1.6) * 0.012; }
          else {
            const p = g.path[g.wi];
            if (moveGuard(g, p[0], p[1], T.patrol, dt) < 7) { g.pauseT = g.pause; g.wi = (g.wi + 1) % g.path.length; }
          }
        } else {
          const away = Math.hypot(g.hx - g.x, g.hy - g.y);
          if (away > 3) moveGuard(g, g.hx, g.hy, T.patrol, dt);
          else g.face = g.baseFace + Math.sin(g.t * (g.type === 'dog' ? 0.75 : 1.1)) * g.sweep;
        }
        if (g.type !== 'dog') { g.chatT -= dt; if (g.chatT <= 0) { g.chatT = rand(7, 13); if (g.barkCd <= 0) bark(g, 'idle'); } }
        break;
      }
      case 'investigate': {
        const left = moveGuard(g, g.goalX, g.goalY, T.invest, dt);
        if (left < 12) { g.state = 'search'; g.searchT = 2.4; g.spin = Math.random() < 0.5 ? 1 : -1; }
        break;
      }
      case 'search': {
        g.searchT -= dt;
        g.face += g.spin * (g.type === 'butler' ? 1.5 : 2.0) * dt;
        if (g.searchT <= 0) { g.state = 'return'; }
        break;
      }
      case 'return': {
        let tx = g.hx, ty = g.hy;
        if (g.path) { const p = g.path[(g.wi + g.path.length - 1) % g.path.length]; tx = p[0]; ty = p[1]; }
        if (moveGuard(g, tx, ty, T.patrol * 1.15, dt) < 8) { g.state = 'idle'; g.aware = 0; g.pauseT = 0.4; if (g.type === 'dog') { g.eyePhase = 0; g.eyeT = rand(2.5, 4); } }
        break;
      }
      case 'chase': {
        g.chaseT += dt;
        const d = guardSees(g);
        if (d > 0) { g.loseT = 0; g.seenX = cat.x; g.seenY = cat.y; } else g.loseT += dt;
        const left = moveGuard(g, g.seenX, g.seenY, T.chase, dt);
        if (g.loseT > 3.2 && left < 40) {
          g.state = 'search'; g.searchT = 3; g.aware = 0.4; g.spin = Math.random() < 0.5 ? 1 : -1;
          g.bubble = { text: pick(['Where did it go?!', 'Hmm... gone.', 'Lost the little menace.']), t: 0, max: 1.6, kind: 'sus' };
        } else if (g.loseT > 5.5) { g.state = 'search'; g.searchT = 2; g.aware = 0.3; }
        if (!cat.hidden && P.mode === 'play' && g.chaseT > 0.3 && Math.hypot(cat.x - g.x, cat.y - g.y) < g.r + cat.r + 3) caughtBy(g);
        break;
      }
    }
    // body contact with an unaware guard = they notice
    if (g.state !== 'chase' && !cat.hidden && Math.hypot(cat.x - g.x, cat.y - g.y) < g.r + cat.r + 2) startChase(g);
  }

  function updateParrot(g, dt, T) {
    g.face = turnToward(g.face, g.look, 5 * dt);
    if (g.cool > 0) g.cool -= dt;
    if (g.squawkT > 0) g.squawkT -= dt;
    if (g.squawkQ > 0) {
      g.squawkQ -= dt;
      if (g.squawkQ <= 0) {
        g.squawkT = 0.5; g.cool = 3.2;
        g.bubble = { text: g.mimic, t: 0, max: 1.7, kind: 'sus' };
        SFX.squawk(); emitNoise(g.x, g.y, 210, 'squawk', g);
        fx.burst(g.x, g.y, { count: 8, color: [g.color === 'red' ? '#e4572e' : '#3ddc84', '#ffd23f'], speed: 120, gravity: 60, life: 0.7, shape: 'square', size: 3 });
      }
    }
    const dx = cat.x - g.x, dy = cat.y - g.y, d = Math.hypot(dx, dy);
    const range = T.range * (cat.sneak ? 0.8 : 1);
    if (d < range && !cat.hidden && rayLen(g.x, g.y, Math.atan2(dy, dx), d, false) >= d - 4) {
      g.look = Math.atan2(dy, dx);
      g.aware = Math.min(1, g.aware + T.seeRate * (1 - 0.5 * d / range) * (cat.sneak ? 0.62 : 1) * dt);
      if (g.aware >= 1 && g.cool <= 0) snitch(g);
    } else g.aware = Math.max(0, g.aware - 0.3 * dt);
    g.chatT -= dt;
    if (g.chatT <= 0 && g.state === 'idle') { g.chatT = rand(8, 14); if (!g.bubble) { bark(g, 'idle'); g.squawkT = 0.3; } }
  }

  function snitch(g) {
    g.cool = 6; g.aware = 0.2; P.spotted = true; P.lastSnitch = P.time;
    g.bubble = { text: pick(BARKS.parrotSnitch), t: 0, max: 2.0, kind: 'alert' };
    SFX.squawk(); SFX.alert();
    fx.shake(6); game.hitstop(0.1);
    fx.text(g.x, g.y - 34, 'SNITCH!', { size: 26, color: '#ff8a5c', life: 1.2 });
    noises.push({ x: g.x, y: g.y, r: 300, t: 0, max: 0.9, kind: 'alarm' });
    guards.forEach((o) => {
      if (o === g || o.type === 'parrot' || o.state === 'chase') return;
      o.goalX = cat.x; o.goalY = cat.y; o.aware = Math.max(o.aware, 0.65); o.state = 'investigate';
      if (o.type === 'dog') o.eye = Math.max(o.eye, 0.7);
      bark(o, 'sus', true);
    });
  }

  /* ---------- cat actions ---------- */
  function tryKnock(target) {
    let best = target || null, bd = 1e9;
    if (!best) {
      props.forEach((p) => { if (p.state !== 'shelf') return; const d = Math.hypot(p.x - cat.x, p.y - cat.y); if (d < 46 && d < bd) { bd = d; best = p; } });
    }
    cat.swipe = 0.001;
    if (!best || best.state !== 'shelf') {
      fx.text(cat.x, cat.y - 24, '*paw*', { size: 15, color: '#d8d6ff', life: 0.7, vy: -30 });
      audio.sfx('tick', 0.7);
      return;
    }
    const p = best;
    p.state = 'fly'; p.t = 0;
    let dx = p.x - cat.x, dy = p.y - cat.y; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
    const cands = [[dx, dy], [-dx, -dy], [-dy, dx], [dy, -dx]];
    let lx = p.x, ly = p.y;
    for (let i = 0; i < cands.length; i++) {
      const k = cands[i], x = p.x + k[0] * 52, y = p.y + k[1] * 52;
      if (!solidAtPx(x, y) && x > TS && y > TS && x < W - TS && y < H - TS && lineClear(p.x + k[0] * 20, p.y + k[1] * 20, x, y, 4)) { lx = x; ly = y; break; }
    }
    if (lx === p.x && ly === p.y) { const f = nearestFree(Math.floor(p.x / TS), Math.floor(p.y / TS)); lx = (f[0] + 0.5) * TS; ly = (f[1] + 0.5) * TS; }
    p.lx = lx; p.ly = ly; p.rot = 0;
    cat.squash = 0.8;
    audio.sfx('whoosh', 1.4);
  }

  function pickupLoot(l) {
    l.got = true;
    cat.squash = 0.6;
    const col = l.kind === 'f' ? ['#4db6e8', '#fff'] : l.kind === 'j' ? ['#ff8adf', '#8affff', '#fff'] : ['#ffd700', '#fff6a0'];
    fx.burst(l.x, l.y, { count: l.kind === 'G' ? 40 : 16, color: col, speed: l.kind === 'G' ? 280 : 170, gravity: 120, life: 0.8, size: 4, shape: 'square' });
    fx.text(l.x, l.y - 12, '+' + l.val, { size: 22, color: l.kind === 'G' ? '#ffe066' : '#fff', life: 1.1 });
    P.score += l.val;
    if (l.kind === 'G') {
      P.goalGot = true; P.exitOpen = true;
      audio.sfx('powerup'); fx.flash('#fff2a8', 0.5); fx.shake(6);
      fx.text(W / 2, 90, L.goal.toUpperCase() + ' SECURED!', { size: 30, color: '#ffe066', life: 1.8, vy: -8 });
      fx.text(W / 2, 124, 'Now sneak out the glowing exit', { size: 18, color: '#fff', life: 1.8, vy: -6 });
      if (exitTile) fx.burst(exitTile.x, exitTile.y, { count: 20, color: '#7bffb0', speed: 120, gravity: 0, life: 0.9, size: 3 });
    } else { P.got++; audio.sfx(l.kind === 'j' ? 'chime' : 'coin', l.kind === 'j' ? 7 + P.got : 1); }
    emitNoise(l.x, l.y, 40, 'pickup', null);
  }

  function updateProps(dt) {
    props.forEach((p) => {
      if (p.state !== 'fly') return;
      p.t += dt;
      const k = Math.min(1, p.t / 0.42);
      p.x = lerp(p.sx, p.lx, k); p.y = lerp(p.sy, p.ly, k); p.rot += dt * 14;
      if (k >= 1) {
        p.state = 'broken';
        emitNoise(p.lx, p.ly, 290, 'knock', null);
        SFX.crash(); fx.shake(7); game.hitstop(0.05);
        fx.burst(p.lx, p.ly, { count: 22, color: ['#2f6fda', '#9ec3ff', '#fff', '#e63946', '#ffd700'], speed: 230, gravity: 300, life: 0.8, size: 3, shape: 'square' });
        fx.text(p.lx, p.ly - 14, 'CRASH!', { size: 22, color: '#ffb347', life: 0.9 });
        decals.push({ x: p.lx, y: p.ly, kind: p.kind, rot: rand(0, TAU) });
      }
    });
  }

  /* ---------- caught / complete ---------- */
  function caughtBy(g) {
    if (P.mode !== 'play') return;
    P.mode = 'caught'; P.resT = 0; P.caught = g;
    const snitched = P.time - P.lastSnitch < 7;
    P.caughtMsg = pick(CAUGHT_MSG[snitched ? 'parrot' : g.type]);
    fx.shake(16); fx.flash('#ff3355', 0.55); game.hitstop(0.28);
    audio.music.stop(); audio.sfx('lose'); SFX.bark && g.type === 'dog' && SFX.bark();
    fx.burst(cat.x, cat.y, { count: 26, color: ['#3b3a58', '#7f7cc0', '#fff'], speed: 260, gravity: 100, life: 0.8, size: 4 });
    const sc = P.score;
    if (sc > progress.best) { progress.best = sc; saveProgress(); }
    game.report('gameover', { score: sc, best: progress.best, level: curLevel + 1, caught: true });
  }

  function levelResult() {
    const lootAll = P.got >= P.lootTotal, fast = P.time <= L.par, ghost = !P.spotted;
    const stars = (lootAll ? 1 : 0) + (fast ? 1 : 0) + (ghost ? 1 : 0);
    const bonus = Math.max(0, Math.round((L.par - P.time) * 6)) + (ghost ? 500 : 0);
    return { lootAll: lootAll, fast: fast, ghost: ghost, stars: stars, score: P.score + bonus, bonus: bonus, time: P.time, msg: pick(WIN_MSG) };
  }

  function completeLevel() {
    if (P.mode !== 'play') return;
    const r = levelResult();
    P.mode = 'complete'; P.resT = 0; P.result = r; P.shownStars = 0;
    const prev = progress.levels[curLevel];
    const wasNew = !prev;
    progress.levels[curLevel] = { stars: Math.max(prev ? prev.stars : 0, r.stars), score: Math.max(prev ? prev.score : 0, r.score), time: prev && prev.time ? Math.min(prev.time, r.time) : r.time };
    r.newBest = !prev || r.score > prev.score;
    r.unlockedNext = wasNew && curLevel < LEVELS.length - 1;
    if (r.score > progress.best) progress.best = r.score;
    saveProgress();
    audio.music.stop(); audio.sfx('win');
    fx.flash('#ffffff', 0.35);
    for (let i = 0; i < 40; i++) fx.burst(rand(100, 860), rand(40, 200), { count: 1, color: ['#ffd166', '#ef476f', '#06d6a0', '#118ab2'], speed: 60, gravity: 220, life: 1.6, shape: 'square', size: 4 });
    if (curLevel === LEVELS.length - 1) game.report('gameover', { score: totalScore(), best: Math.max(progress.best, totalScore()), campaign: true, stars: totalStars() });
  }

  /* ------------------------------------------------------------------ */
  /* Play scene                                                          */
  /* ------------------------------------------------------------------ */
  const lightCv = game.canvas.ownerDocument ? game.canvas.ownerDocument.createElement('canvas') : null;
  let lctx = null;
  if (lightCv) { lightCv.width = 480; lightCv.height = 270; lctx = lightCv.getContext('2d'); }
  const lightSpr = PG.offscreen(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  }, 1);
  const vignette = PG.offscreen(W, H, (c) => {
    const g = c.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 620);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(4,2,16,0.62)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }, 1);
  function hole(x, y, r, a) { lctx.globalAlpha = a; lctx.drawImage(lightSpr, x - r, y - r, r * 2, r * 2); }

  function drawLighting(c) {
    if (!lctx) return;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'source-over'; lctx.globalAlpha = 1;
    lctx.clearRect(0, 0, 480, 270);
    lctx.fillStyle = 'rgba(8,4,32,0.8)'; lctx.fillRect(0, 0, 480, 270);
    lctx.setTransform(0.5, 0, 0, 0.5, 0, 0);
    lctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < roomLights.length; i++) { const l = roomLights[i]; hole(l.x, l.y, l.r, l.a); }
    hole(cat.x, cat.y, 88, 0.55);
    if (exitTile) hole(exitTile.x, exitTile.y, P.exitOpen ? 80 : 40, P.exitOpen ? 0.95 : 0.4);
    for (let i = 0; i < loot.length; i++) if (!loot[i].got) hole(loot[i].x, loot[i].y, loot[i].kind === 'G' ? 70 : 34, 0.8);
    for (let i = 0; i < guards.length; i++) {
      const g = guards[i];
      hole(g.x, g.y, g.type === 'parrot' ? 40 : 52, 0.5);
      if (g.polyN) {
        lctx.globalAlpha = g.type === 'butler' ? 0.9 : g.type === 'vacuum' ? 0.35 : 0.3 * g.eye;
        lctx.fillStyle = '#fff';
        lctx.beginPath(); lctx.moveTo(g.poly[0], g.poly[1]);
        for (let k = 1; k < g.polyN; k++) lctx.lineTo(g.poly[k * 2], g.poly[k * 2 + 1]);
        lctx.closePath(); lctx.fill();
      }
    }
    lctx.globalAlpha = 1; lctx.globalCompositeOperation = 'source-over';
    c.drawImage(lightCv, 0, 0, W, H);
  }

  function drawHideTop(c, h, t) {
    const x = h.tx * TS, y = h.ty * TS;
    const near = (dx, dy) => tileAt(h.tx + dx, h.ty + dy) === h.ch;
    if (h.ch === 'T') {
      const under = cat.inHide === 'T' && Math.floor(cat.x / TS) === h.tx && Math.floor(cat.y / TS) === h.ty;
      c.save(); c.globalAlpha = under ? 0.42 : 1;
      const x0 = x + (near(-1, 0) ? 0 : 1), x1 = x + TS - (near(1, 0) ? 0 : 1), y0 = y + (near(0, -1) ? 0 : 1), y1 = y + TS - (near(0, 1) ? 0 : 1);
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(x0 + 2, y0 + 4, x1 - x0, y1 - y0);
      c.fillStyle = '#8f5e36'; c.fillRect(x0, y0, x1 - x0, y1 - y0);
      c.fillStyle = (h.tx + h.ty) % 2 ? '#e9e2c8' : '#d4505f';
      c.fillRect(x0 + 2, y0 + 2, x1 - x0 - 4, y1 - y0 - 4);
      c.fillStyle = 'rgba(255,255,255,0.45)';
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) c.fillRect(x + 4 + i * 8, y + 4 + j * 8, 6, 6);
      c.strokeStyle = '#6d4426'; c.lineWidth = 1.4; c.strokeRect(x0 + 0.7, y0 + 0.7, x1 - x0 - 1.4, y1 - y0 - 1.4);
      c.restore();
    } else {
      const inside = cat.inHide === 'B' && Math.floor(cat.x / TS) === h.tx && Math.floor(cat.y / TS) === h.ty;
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(x + 5, y + 7, 22, 21);
      c.fillStyle = '#b98b52'; c.fillRect(x + 3, y + 3, 24, 24);
      c.fillStyle = inside ? '#3f2a14' : '#caa064'; c.fillRect(x + 5, y + 5, 20, 20);
      if (!inside) {
        c.fillStyle = '#b98b52';
        c.beginPath(); c.moveTo(x + 5, y + 5); c.lineTo(x + 15, y + 15); c.lineTo(x + 5, y + 25); c.closePath(); c.fill();
        c.beginPath(); c.moveTo(x + 25, y + 5); c.lineTo(x + 15, y + 15); c.lineTo(x + 25, y + 25); c.closePath(); c.fill();
        c.fillStyle = '#e9d9a8'; c.fillRect(x + 13, y + 3, 4, 24);
        c.fillStyle = 'rgba(0,0,0,0.5)'; c.font = '700 6px ' + FONT; c.textAlign = 'center'; c.fillText('FISH?', x + 15, y + 19);
      } else {
        // glowing eyes + ears peeking
        const bl = (t % 3) > 2.85 ? 0.2 : 1;
        c.fillStyle = '#15132a';
        c.beginPath(); c.moveTo(x + 8, y + 12); c.lineTo(x + 10, y + 6); c.lineTo(x + 14, y + 11); c.closePath(); c.fill();
        c.beginPath(); c.moveTo(x + 22, y + 12); c.lineTo(x + 20, y + 6); c.lineTo(x + 16, y + 11); c.closePath(); c.fill();
        c.fillStyle = '#fff29a'; ellipse(c, x + 11, y + 15, 2.4, 2 * bl); c.fill(); ellipse(c, x + 19, y + 15, 2.4, 2 * bl); c.fill();
        c.strokeStyle = '#caa064'; c.lineWidth = 2.5;
        c.strokeRect(x + 4, y + 4, 22, 22);
      }
    }
  }

  function guardHeight(g) { return g.type === 'parrot' ? 22 : 26; }

  function drawGuardOverlay(c, g) {
    // alert glyph
    const gx = g.x, gy = g.y - guardHeight(g) - 4;
    if (g.state === 'chase') {
      const s = 1 + Math.abs(Math.sin(g.t * 12)) * 0.25;
      PG.ui.text(c, '!', gx, gy, { size: 28, color: '#ff4d5e', stroke: '#2a0a12', scale: s });
    } else if (g.aware > 0.12 && g.type !== 'parrot' || (g.type === 'parrot' && g.aware > 0.12)) {
      const col = g.aware > 0.6 ? '#ff9a3c' : '#ffd23f';
      c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 5; c.beginPath(); c.arc(gx, gy, 12, 0, TAU); c.stroke();
      c.strokeStyle = col; c.lineWidth = 3.4; c.beginPath(); c.arc(gx, gy, 12, -Math.PI / 2, -Math.PI / 2 + g.aware * TAU); c.stroke();
      PG.ui.text(c, '?', gx, gy + 1, { size: 17, color: col, stroke: '#2a1a00' });
    }
    // bubble
    if (g.bubble) {
      const b = g.bubble, k = Math.min(1, b.t / 0.15), fade = b.t > b.max - 0.3 ? (b.max - b.t) / 0.3 : 1;
      c.save(); c.font = '700 13px ' + FONT;
      const tw = c.measureText(b.text).width + 18, bx = clamp(g.x - tw / 2, 4, W - tw - 4), by = g.y - guardHeight(g) - 38 - (b.kind === 'alert' ? 4 : 0);
      c.globalAlpha = Math.max(0, fade); c.translate(bx + tw / 2, by + 12); c.scale(0.6 + 0.4 * PG.ease.outBack(k), 0.6 + 0.4 * PG.ease.outBack(k)); c.translate(-(bx + tw / 2), -(by + 12));
      c.fillStyle = b.kind === 'alert' ? '#fff1f1' : '#ffffff';
      PG.ui.roundRect(c, bx, by, tw, 24, 10); c.fill();
      c.strokeStyle = b.kind === 'alert' ? '#e63946' : '#3a3262'; c.lineWidth = 2; c.stroke();
      c.beginPath(); c.moveTo(clamp(g.x, bx + 10, bx + tw - 10) - 5, by + 23); c.lineTo(clamp(g.x, bx + 10, bx + tw - 10), by + 31); c.lineTo(clamp(g.x, bx + 10, bx + tw - 10) + 5, by + 23); c.closePath(); c.fillStyle = '#fff'; c.fill();
      c.fillStyle = b.kind === 'alert' ? '#c0151f' : '#2a2548'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(b.text, bx + tw / 2, by + 13);
      c.restore();
    }
  }

  function drawCone(c, g) {
    if (!g.polyN) return;
    const chase = g.state === 'chase', sus = g.aware > 0.25 || g.state === 'investigate' || g.state === 'search';
    const col = chase ? '255,60,70' : sus ? '255,168,60' : '255,238,160';
    const range = GT[g.type].range * (g.type === 'dog' ? g.eye : 1) * (chase ? 1.2 : 1);
    const gr = c.createRadialGradient(g.x, g.y, 4, g.x, g.y, Math.max(8, range));
    const a = (chase ? 0.5 : 0.36) * (g.type === 'dog' ? Math.min(1, g.eye * 1.4) : 1);
    gr.addColorStop(0, 'rgba(' + col + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + col + ',' + a * 0.18 + ')');
    c.fillStyle = gr;
    c.beginPath(); c.moveTo(g.poly[0], g.poly[1]);
    for (let k = 1; k < g.polyN; k++) c.lineTo(g.poly[k * 2], g.poly[k * 2 + 1]);
    c.closePath(); c.fill();
    c.strokeStyle = 'rgba(' + col + ',' + (a * 0.9) + ')'; c.lineWidth = 1.2; c.stroke();
  }

  function drawWorld(c) {
    const t = game.time;
    PG.blit(c, staticArt, 0, 0);
    // exit
    if (exitTile) {
      const open = P.exitOpen, x = exitTile.x, y = exitTile.y;
      c.save(); c.translate(x, y);
      c.fillStyle = open ? '#12331f' : '#2a2038'; c.fillRect(-15, -15, 30, 30);
      c.strokeStyle = open ? '#7bffb0' : '#6b5a8a'; c.lineWidth = 2; c.setLineDash([5, 4]); c.lineDashOffset = -t * 12; c.strokeRect(-13, -13, 26, 26); c.setLineDash([]);
      if (open) {
        const p = (Math.sin(t * 5) + 1) / 2;
        c.fillStyle = 'rgba(123,255,176,' + (0.25 + p * 0.3) + ')'; c.fillRect(-13, -13, 26, 26);
        PG.ui.text(c, 'EXIT', 0, -1, { size: 11, color: '#c8ffe0', stroke: '#06240f' });
      } else PG.ui.text(c, 'EXIT', 0, -1, { size: 10, color: '#8d7fb0', stroke: '#150e24', alpha: 0.9 });
      c.restore();
    }
    // decals
    for (let i = 0; i < decals.length; i++) {
      const d = decals[i]; c.save(); c.translate(d.x, d.y); c.rotate(d.rot); c.globalAlpha = 0.8;
      c.fillStyle = ['#2f6fda', '#e63946', '#34c76a', '#ffd700'][d.kind];
      for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(Math.cos(k * 1.3) * 3, Math.sin(k * 1.3) * 3); c.lineTo(Math.cos(k * 1.3 + 0.5) * 9, Math.sin(k * 1.3 + 0.5) * 9); c.lineTo(Math.cos(k * 1.3 + 1.0) * 4, Math.sin(k * 1.3 + 1.0) * 4); c.closePath(); c.fill(); }
      c.restore();
    }
    // loot
    for (let i = 0; i < loot.length; i++) {
      const l = loot[i]; if (l.got) continue;
      const bob = Math.sin(t * 3 + l.ph) * 1.6;
      c.fillStyle = 'rgba(0,0,0,0.3)'; ellipse(c, l.x, l.y + 9, 8, 3); c.fill();
      if (l.kind === 'f') { drawFish(c, l.x, l.y + bob, Math.sin(t * 2 + l.ph) * 0.2, 1.1, l.fcol); }
      else if (l.kind === 'j') drawJewel(c, l.x, l.y + bob, 1.1, l.hue);
      else drawGoal(c, l.x, l.y, L.goalKind, t);
      if (l.kind !== 'G') { const k = (t * 0.9 + l.ph) % 1.6; if (k < 1) { c.save(); c.globalAlpha = Math.sin(k * Math.PI); c.fillStyle = '#fff'; c.fillRect(l.x + 6 - 0.8, l.y - 8 - 3 * k, 1.6, 6 * k + 1); c.fillRect(l.x + 6 - 3 * k, l.y - 8 - 0.8, 6 * k + 1, 1.6); c.restore(); } }
    }
    // shelf props
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (p.state === 'shelf') {
        const near = Math.hypot(p.x - cat.x, p.y - cat.y) < 46 && P.mode === 'play';
        if (near) { c.fillStyle = 'rgba(255,230,120,' + (0.35 + 0.2 * Math.sin(t * 8)) + ')'; c.beginPath(); c.arc(p.x, p.y, 12, 0, TAU); c.fill(); }
        c.fillStyle = 'rgba(0,0,0,0.3)'; ellipse(c, p.x + 1.5, p.y + 3, 7, 4); c.fill();
        drawProp(c, p.x, p.y - 1, p.kind, 1, 0);
        if (near) PG.ui.text(c, 'SPACE', p.x, p.y - 20, { size: 12, color: '#ffe066', stroke: '#2a1a00' });
      } else if (p.state === 'fly') {
        const k = Math.min(1, p.t / 0.42), h = Math.sin(k * Math.PI) * 24;
        c.fillStyle = 'rgba(0,0,0,0.25)'; ellipse(c, p.x, p.y + 3, 6, 3); c.fill();
        drawProp(c, p.x, p.y - h, p.kind, 1 + Math.sin(k * Math.PI) * 0.35, p.rot);
      }
    }
  }

  function drawEntities(c) {
    const t = game.time;
    const list = [];
    for (let i = 0; i < guards.length; i++) list.push(guards[i]);
    list.push(cat);
    list.sort((a, b) => a.y - b.y);
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e === cat) {
        if (!(cat.inHide === 'B' && cat.hidden)) {
          c_shadow(c, cat.x, cat.y + 4, 11, 5);
          const mood = P.mode === 'caught';
          drawCat(c, cat.x, cat.y, cat.face, { step: cat.step, tail: cat.tail, squash: cat.squash, sneak: cat.sneak, swipe: cat.swipe > 0 ? cat.swipe : 0, alpha: cat.hidden ? 0.8 : 1, scale: mood ? 1 + Math.sin(P.resT * 30) * 0.04 : 1 });
        }
      } else {
        const g = e;
        c_shadow(c, g.x, g.y + 5, g.type === 'butler' ? 13 : 15, 6);
        if (g.type === 'dog') drawDog(c, g.x, g.y, g.face, g, t);
        else if (g.type === 'vacuum') drawVacuum(c, g.x, g.y, g.face, g, t);
        else if (g.type === 'butler') drawButler(c, g.x, g.y, g.face, g, t);
        else drawParrot(c, g.x, g.y, g.face, g, t);
      }
    }
    for (let i = 0; i < hides.length; i++) drawHideTop(c, hides[i], t);
  }
  function c_shadow(c, x, y, rx, ry) { c.fillStyle = 'rgba(0,0,0,0.3)'; ellipse(c, x, y, rx, ry); c.fill(); }

  function drawNoises(c) {
    for (let i = 0; i < noises.length; i++) {
      const n = noises[i], k = n.t / n.max;
      const col = n.kind === 'knock' ? '255,179,71' : n.kind === 'squawk' ? '90,230,140' : n.kind === 'alarm' ? '255,90,110' : '200,200,255';
      c.strokeStyle = 'rgba(' + col + ',' + (0.55 * (1 - k)) + ')'; c.lineWidth = 3 * (1 - k) + 1;
      c.beginPath(); c.arc(n.x, n.y, Math.max(1, n.r * PG.ease.outCubic(k)), 0, TAU); c.stroke();
      if (n.kind !== 'step') { c.strokeStyle = 'rgba(' + col + ',' + (0.25 * (1 - k)) + ')'; c.beginPath(); c.arc(n.x, n.y, Math.max(1, n.r * PG.ease.outCubic(Math.max(0, k - 0.15))), 0, TAU); c.stroke(); }
    }
  }

  function drawHints(c) {
    let best = null, bd = 1e9;
    (L.hints || []).forEach((h) => {
      const d = Math.hypot((h.x + 0.5) * TS - cat.x, (h.y + 0.5) * TS - cat.y);
      if (d < bd) { bd = d; best = h; }
    });
    if (!best) return;
    const a = clamp(1 - (bd - 100) / 70, 0, 1);
    if (a <= 0.02) return;
    const h = best, hx = (h.x + 0.5) * TS;
    c.save(); c.font = '700 14px ' + FONT;
    const tw = c.measureText(h.text).width + 20, bx = clamp(hx - tw / 2, 6, W - tw - 6), by = 40;
    c.globalAlpha = a * 0.95; c.fillStyle = 'rgba(18,12,44,0.92)'; PG.ui.roundRect(c, bx, by, tw, 28, 9); c.fill();
    c.strokeStyle = '#ffd166'; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = '#ffeab0'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(h.text, bx + tw / 2, by + 15);
    c.restore();
  }

  function wrapText(c, text, maxW, size) {
    c.font = '700 ' + size + 'px ' + FONT;
    const words = text.split(' '), lines = []; let cur = '';
    words.forEach((w) => { const tt = cur ? cur + ' ' + w : w; if (c.measureText(tt).width > maxW && cur) { lines.push(cur); cur = w; } else cur = tt; });
    if (cur) lines.push(cur);
    return lines;
  }
  function fmtTime(s) { s = Math.max(0, s); const m = Math.floor(s / 60), r = Math.floor(s % 60); return m + ':' + (r < 10 ? '0' : '') + r; }

  const btn = { retry: { x: 0, y: 0, w: 170, h: 48, label: 'RETRY', color: '#ef476f' }, menu: { x: 0, y: 0, w: 150, h: 48, label: 'LEVELS', color: '#5b6ee1' }, next: { x: 0, y: 0, w: 170, h: 48, label: 'NEXT', color: '#06b27a' } };

  function drawHUD(c) {
    const t = game.time;
    // top bar over the wall row
    c.fillStyle = 'rgba(12,8,30,0.82)'; c.fillRect(0, 0, W, 30);
    PG.ui.text(c, 'LEVEL ' + (curLevel + 1), 14, 16, { size: 15, color: '#ffd166', align: 'left', stroke: '#150e24' });
    PG.ui.text(c, L.name, 100, 16, { size: 15, color: '#fff', align: 'left', stroke: '#150e24' });
    const over = P.time > L.par;
    PG.ui.text(c, fmtTime(P.time), W / 2 - 18, 16, { size: 17, color: over ? '#ff8a8a' : '#fff', stroke: '#150e24' });
    PG.ui.text(c, 'par ' + fmtTime(L.par), W / 2 + 34, 17, { size: 12, color: over ? '#ff8a8a' : '#9aa0d8', stroke: '#150e24', align: 'left' });
    // loot
    drawFish(c, W - 330, 15, 0, 0.9, '#4db6e8');
    PG.ui.text(c, P.got + '/' + P.lootTotal, W - 312, 16, { size: 15, align: 'left', stroke: '#150e24' });
    c.save(); c.globalAlpha = P.goalGot ? 1 : 0.55;
    drawGoalIcon(c, W - 250, 15, P.goalGot);
    c.restore();
    PG.ui.text(c, P.goalGot ? 'GRABBED' : L.goal, W - 234, 16, { size: 12, align: 'left', color: P.goalGot ? '#7bffb0' : '#ffe9a8', stroke: '#150e24' });
    PG.ui.text(c, '' + P.score, W - 14, 16, { size: 16, align: 'right', color: '#ffd166', stroke: '#150e24' });
    // bottom bar
    c.fillStyle = 'rgba(12,8,30,0.82)'; c.fillRect(0, H - 30, W, 30);
    let st = 'STILL', col = '#c9c7ee';
    if (P.chaseCount > 0) { st = 'SPOTTED!'; col = '#ff5d6c'; }
    else if (cat.hidden) { st = 'HIDDEN'; col = '#7fd4ff'; }
    else if (Math.hypot(cat.vx, cat.vy) > 20) { st = cat.sneak ? 'SNEAKING (silent)' : 'RUNNING (noisy)'; col = cat.sneak ? '#7bffb0' : '#ffb347'; }
    PG.ui.text(c, st, 14, H - 15, { size: 15, align: 'left', color: col, stroke: '#150e24' });
    PG.ui.text(c, 'SHIFT sneak    SPACE knock    hide under tables / in boxes', W / 2 + 20, H - 15, { size: 13, color: '#9aa0d8', stroke: '#150e24' });
    PG.ui.text(c, P.spotted ? 'GHOST STAR LOST' : 'unseen', W - 14, H - 15, { size: 12, align: 'right', color: P.spotted ? '#ff8a8a' : '#7bffb0', stroke: '#150e24' });
  }
  function drawGoalIcon(c, x, y, got) {
    c.save(); c.translate(x, y); c.scale(0.75, 0.75);
    if (L.goalKind === 5) { c.fillStyle = '#2f6fda'; ellipse(c, 0, 0, 11, 6); c.fill(); c.beginPath(); c.moveTo(-8, 0); c.lineTo(-14, -6); c.lineTo(-14, 6); c.fill(); c.fillStyle = '#ffd700'; c.beginPath(); c.moveTo(0, -5); c.lineTo(1, -11); c.lineTo(4, -7); c.lineTo(7, -11); c.lineTo(8, -5); c.fill(); }
    else { c.fillStyle = '#7c8493'; c.beginPath(); c.arc(0, 1, 11, 0, TAU); c.fill(); c.fillStyle = GOAL_COL[L.goalKind]; c.beginPath(); c.arc(0, 0, 10, 0, TAU); c.fill(); }
    c.restore();
  }

  function drawPanelBase(c, x, y, w, h) { PG.ui.panel(c, x, y, w, h, { color: 'rgba(18,12,44,0.94)', stroke: '#ffd166', lineWidth: 3, radius: 22 }); }

  function drawResultUI(c) {
    const t = P.resT;
    c.fillStyle = 'rgba(6,3,20,' + Math.min(0.72, t * 2) + ')'; c.fillRect(0, 0, W, H);
    if (P.mode === 'caught') {
      if (t < 0.35) return;
      const k = PG.ease.outBack(Math.min(1, (t - 0.35) / 0.4));
      c.save(); c.translate(W / 2, H / 2); c.scale(k, k); c.translate(-W / 2, -H / 2);
      drawPanelBase(c, 150, 62, 660, 416);
      drawCatFace(c, 290, 200, 1.35, game.time, 'shock');
      PG.ui.text(c, 'BUSTED!', 570, 118, { size: 64, color: '#ff5d6c', stroke: '#2a0a12', shadow: '#000' });
      const lines = wrapText(c, P.caughtMsg, 340, 21);
      lines.forEach((ln, i) => PG.ui.text(c, ln, 590, 178 + i * 28, { size: 21, color: '#fff', stroke: '#150e24' }));
      PG.ui.text(c, 'Level ' + (curLevel + 1) + ': ' + L.name, 570, 262 + Math.max(0, lines.length - 2) * 14, { size: 17, color: '#ffd166', stroke: '#150e24' });
      PG.ui.text(c, 'Attempt #' + P.attempt + '    Time ' + fmtTime(P.time) + '    Loot ' + P.got + '/' + P.lootTotal, 570, 292 + Math.max(0, lines.length - 2) * 14, { size: 15, color: '#c9c7ee', stroke: '#150e24' });
      PG.ui.text(c, 'Heist rank: ' + rankFor(totalStars()), W / 2, 372, { size: 20, color: '#9be7ff', stroke: '#150e24' });
      btn.retry.x = W / 2 - 185; btn.retry.y = 398; btn.menu.x = W / 2 + 20; btn.menu.y = 398;
      PG.ui.button(game, c, btn.retry); PG.ui.button(game, c, btn.menu);
      PG.ui.text(c, 'Space / click to retry', W / 2, 462, { size: 13, color: '#8d8fb8' });
      c.restore();
    } else if (P.mode === 'complete') {
      if (t < 0.5) return;
      const r = P.result, k = PG.ease.outBack(Math.min(1, (t - 0.5) / 0.4));
      c.save(); c.translate(W / 2, H / 2); c.scale(k, k); c.translate(-W / 2, -H / 2);
      drawPanelBase(c, 130, 40, 700, 460);
      PG.ui.text(c, 'HEIST COMPLETE', W / 2, 86, { size: 50, color: '#ffd166', stroke: '#2a1a00', shadow: '#000' });
      PG.ui.text(c, L.name + '  -  ' + L.goal + ' acquired', W / 2, 128, { size: 18, color: '#fff', stroke: '#150e24' });
      drawCatFace(c, 250, 250, 0.95, game.time, 'smug');
      const crit = [['All loot  (' + P.got + '/' + P.lootTotal + ')', r.lootAll], ['Under par  (' + fmtTime(r.time) + ' / ' + fmtTime(L.par) + ')', r.fast], ['Never spotted', r.ghost]];
      for (let i = 0; i < 3; i++) {
        const sy = 178 + i * 48, shown = P.shownStars > i;
        PG.ui.text(c, crit[i][0], 400, sy, { size: 20, align: 'left', color: crit[i][1] ? '#fff' : '#7f82a8', stroke: '#150e24' });
        if (shown) {
          const kk = PG.ease.outBack(Math.min(1, (t - 0.9 - i * 0.28) / 0.3));
          c.save(); c.translate(720, sy); c.scale(kk, kk); c.rotate((1 - kk) * 1.5);
          c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(0, 2, 20, 0, TAU); c.fill();
          PG.ui.star(c, 0, 0, 20, crit[i][1] ? '#ffd166' : '#3a3560');
          c.restore();
        }
      }
      if (P.shownStars >= 3) {
        PG.ui.text(c, r.stars === 3 ? 'FLAWLESS!' : r.stars === 0 ? 'Sloppy, but alive' : r.stars + ' of 3 stars', 570, 326, { size: 24, color: r.stars === 3 ? '#7bffb0' : '#ffd166', stroke: '#150e24' });
        PG.ui.text(c, 'Score ' + r.score + (r.newBest ? '   NEW BEST!' : '') + '   (bonus +' + r.bonus + ')', 570, 358, { size: 18, color: '#fff', stroke: '#150e24' });
        PG.ui.text(c, '"' + r.msg + '"', 570, 388, { size: 17, color: '#c9c7ee', stroke: '#150e24' });
        if (r.unlockedNext) PG.ui.text(c, 'Next heist unlocked!', 570, 414, { size: 16, color: '#7fd4ff', stroke: '#150e24' });
        const last = curLevel === LEVELS.length - 1;
        btn.retry.x = 170; btn.retry.y = 432; btn.menu.x = 360; btn.menu.y = 432; btn.next.x = 540; btn.next.y = 432; btn.next.w = 250; btn.next.label = last ? 'THE FINALE >' : 'NEXT HEIST >';
        PG.ui.button(game, c, btn.retry); PG.ui.button(game, c, btn.menu); PG.ui.button(game, c, btn.next);
      }
      c.restore();
    }
  }

  const playScene = {
    enter() { initLevel(1); },
    exit() { audio.music.stop(); },

    update(dt) {
      const ptr = input.pointer;
      if (P.mode === 'caught' || P.mode === 'complete') {
        P.resT += dt;
        cat.tail += dt * 5; cat.squash = Math.max(0, cat.squash - dt * 4);
        if (P.mode === 'complete') {
          const target = Math.min(3, Math.max(0, Math.floor((P.resT - 0.9) / 0.28) + 1));
          while (P.shownStars < target) { const i = P.shownStars; P.shownStars++; audio.sfx('chime', i === 0 || P.result.stars > i ? 4 + i * 4 : -4); if (P.result.stars > i) fx.burst(720, 178 + i * 48, { count: 14, color: ['#ffd166', '#fff'], speed: 180, gravity: 80, life: 0.7, shape: 'square', size: 3 }); }
        }
        updateNoisesFx(dt);
        if (P.resT > 0.8) {
          const last = curLevel === LEVELS.length - 1;
          if (P.mode === 'caught') {
            if (input.pressed('Space', 'Enter', 'KeyR') || (ptr.pressed && PG.ui.hit(ptr.x, ptr.y, btn.retry))) { audio.sfx('click'); initLevel(P.attempt + 1); return; }
            if (ptr.pressed && PG.ui.hit(ptr.x, ptr.y, btn.menu) || input.pressed('KeyQ')) { audio.sfx('click'); game.setScene(selectScene); return; }
            if (ptr.pressed && !PG.ui.hit(ptr.x, ptr.y, btn.menu)) { initLevel(P.attempt + 1); return; }
          } else if (P.shownStars >= 3 && P.resT > 1.9) {
            if (ptr.pressed && PG.ui.hit(ptr.x, ptr.y, btn.retry) || input.pressed('KeyR')) { audio.sfx('click'); initLevel(P.attempt + 1); return; }
            if (ptr.pressed && PG.ui.hit(ptr.x, ptr.y, btn.menu) || input.pressed('KeyQ')) { audio.sfx('click'); game.setScene(selectScene); return; }
            if (input.pressed('Space', 'Enter') || (ptr.pressed && PG.ui.hit(ptr.x, ptr.y, btn.next))) {
              audio.sfx('click');
              if (last) game.setScene(endScene); else { curLevel++; initLevel(1); }
              return;
            }
          }
        }
        return;
      }

      P.time += dt; P.t += dt;
      if (P.banner > 0) P.banner -= dt;

      /* ----- cat movement ----- */
      let ax = input.axisX(), ay = input.axisY(), sneak = input.down('ShiftLeft', 'ShiftRight');
      let usingPtr = false;
      if (!ax && !ay && ptr.down && !ptr.touchUI) {
        const tx = P.pointerKnock ? P.pointerKnock.x : ptr.x, ty = P.pointerKnock ? P.pointerKnock.y : ptr.y;
        const dx = tx - cat.x, dy = ty - cat.y, d = Math.hypot(dx, dy);
        if (d > 9) { ax = dx / d; ay = dy / d; usingPtr = true; if (d < 80) sneak = true; }
      }
      if (ptr.pressed && !input.axisX() && !input.axisY()) {
        P.pointerKnock = null;
        for (let i = 0; i < props.length; i++) { const p = props[i]; if (p.state === 'shelf' && Math.hypot(p.x - ptr.x, p.y - ptr.y) < 24) { P.pointerKnock = p; break; } }
      }
      if (P.pointerKnock) {
        const p = P.pointerKnock;
        if (p.state !== 'shelf') P.pointerKnock = null;
        else if (Math.hypot(p.x - cat.x, p.y - cat.y) < 40) { tryKnock(p); P.pointerKnock = null; }
        else { const dx = p.x - cat.x, dy = p.y - cat.y, d = Math.hypot(dx, dy) || 1; ax = dx / d; ay = dy / d; sneak = true; usingPtr = true; }
      }
      if (input.axisX() || input.axisY()) P.pointerKnock = null;
      const il = Math.hypot(ax, ay);
      if (il > 1) { ax /= il; ay /= il; }
      cat.sneak = sneak;
      const sp = sneak ? 62 : 140;
      const tvx = ax * sp, tvy = ay * sp;
      cat.vx = PG.damp(cat.vx, tvx, 16, dt); cat.vy = PG.damp(cat.vy, tvy, 16, dt);
      const speed = Math.hypot(cat.vx, cat.vy);
      moveBody(cat, cat.vx * dt, cat.vy * dt, cat.r);
      if (speed > 12) cat.face = turnToward(cat.face, Math.atan2(cat.vy, cat.vx), 16 * dt);
      cat.step += speed * dt * 0.2;
      cat.tail += dt * (sneak ? 3.2 : 6.5) + speed * dt * 0.02;
      cat.squash = Math.max(0, cat.squash - dt * 4.5);
      if (cat.swipe > 0) { cat.swipe += dt * 4.2; if (cat.swipe >= 1) cat.swipe = 0; }
      // footstep noise + dust
      if (speed > 90) {
        cat.noiseT -= dt; cat.dustT -= dt;
        if (cat.noiseT <= 0) { cat.noiseT = 0.42; emitNoise(cat.x, cat.y, 104, 'step', null); }
        if (cat.dustT <= 0) { cat.dustT = 0.1; fx.burst(cat.x - Math.cos(cat.face) * 8, cat.y - Math.sin(cat.face) * 8 + 4, { count: 1, color: 'rgba(230,215,180,0.9)', speed: 24, gravity: 0, life: 0.4, size: 2.6 }); }
      } else cat.noiseT = Math.min(cat.noiseT, 0.1);

      // hiding
      const ch = tileAt(Math.floor(cat.x / TS), Math.floor(cat.y / TS));
      const spot = (ch === 'T' || ch === 'B') ? ch : '';
      let chasedClose = false;
      for (let i = 0; i < guards.length; i++) { const g = guards[i]; if (g.state === 'chase' && Math.hypot(g.x - cat.x, g.y - cat.y) < 64) chasedClose = true; }
      const wasHidden = cat.hidden;
      cat.inHide = spot;
      cat.hidden = !!spot && speed < 80 && !chasedClose;
      if (cat.hidden && !wasHidden) { audio.sfx('plop', 1.4); fx.burst(cat.x, cat.y, { count: 8, color: ['#fff', '#bdb6ff'], speed: 90, gravity: 0, life: 0.4, size: 3 }); fx.text(cat.x, cat.y - 22, 'hidden', { size: 14, color: '#7fd4ff', life: 0.8, vy: -24 }); }

      /* ----- actions ----- */
      if (input.pressed('Space', 'KeyE', 'KeyX')) tryKnock();
      for (let i = 0; i < loot.length; i++) { const l = loot[i]; if (!l.got && Math.hypot(l.x - cat.x, l.y - cat.y) < (l.kind === 'G' ? 20 : 17)) pickupLoot(l); }
      updateProps(dt);
      if (exitTile && P.exitOpen && Math.hypot(exitTile.x - cat.x, exitTile.y - cat.y) < 16) { completeLevel(); return; }
      if (exitTile && !P.exitOpen && Math.hypot(exitTile.x - cat.x, exitTile.y - cat.y) < 22 && (P.t % 3) < dt * 1.5) fx.text(exitTile.x - 30, exitTile.y - 24, 'Need the ' + L.goal + ' first!', { size: 14, color: '#ffb3b3', life: 1.4, vy: -20 });

      /* ----- guards ----- */
      for (let i = 0; i < guards.length; i++) updateGuard(guards[i], dt);
      for (let i = 0; i < guards.length; i++) computeCone(guards[i]);
      let chasers = 0; for (let i = 0; i < guards.length; i++) if (guards[i].state === 'chase') chasers++;
      P.chaseCount = chasers;
      if (chasers > 0) { P.calmT = 0; if (!P.musicChase) { P.musicChase = true; audio.music.start(SONG_CHASE); } }
      else { P.calmT += dt; if (P.musicChase && P.calmT > 2.5) { P.musicChase = false; audio.music.start(SONG_SNEAK); } }
      P.alertPulse += dt * (chasers ? 1 : 0);
      updateNoisesFx(dt);
    },

    draw(c) {
      drawWorld(c);
      if (P.mode === 'play' || P.mode === 'caught') drawLighting(c); else drawLighting(c);
      for (let i = 0; i < guards.length; i++) drawCone(c, guards[i]);
      drawEntities(c);
      drawNoises(c);
      for (let i = 0; i < guards.length; i++) drawGuardOverlay(c, guards[i]);
      if (P.mode === 'play' && P.banner <= 0) drawHints(c);
    },

    drawUI(c) {
      c.drawImage(vignette, 0, 0, W, H);
      if (P.chaseCount > 0 && P.mode === 'play') {
        const a = 0.12 + 0.1 * Math.sin(game.time * 9);
        const g = c.createRadialGradient(W / 2, H / 2, 230, W / 2, H / 2, 560); g.addColorStop(0, 'rgba(255,40,60,0)'); g.addColorStop(1, 'rgba(255,40,60,' + (a * 3) + ')');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
      }
      drawHUD(c);
      if (P.banner > 0 && P.mode === 'play') {
        const a = Math.min(1, P.banner / 0.5, (3.0 - P.banner) / 0.3);
        c.save(); c.globalAlpha = a;
        PG.ui.panel(c, W / 2 - 250, 44, 500, 74, { color: 'rgba(18,12,44,0.88)', stroke: '#ffd166', radius: 16 });
        PG.ui.text(c, 'HEIST ' + (curLevel + 1) + ': ' + L.name.toUpperCase(), W / 2, 69, { size: 24, color: '#ffd166', stroke: '#150e24' });
        PG.ui.text(c, 'Steal the ' + L.goal + ', then slip out the exit.', W / 2, 98, { size: 16, color: '#fff', stroke: '#150e24' });
        c.restore();
      }
      if (P.mode === 'caught' || P.mode === 'complete') drawResultUI(c);
    },
  };

  function updateNoisesFx(dt) {
    for (let i = noises.length - 1; i >= 0; i--) { noises[i].t += dt; if (noises[i].t >= noises[i].max) noises.splice(i, 1); }
  }

  /* ------------------------------------------------------------------ */
  /* Title / level select / ending                                       */
  /* ------------------------------------------------------------------ */
  const nightBg = PG.offscreen(W, H, (c) => {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b0724'); g.addColorStop(0.6, '#2a1650'); g.addColorStop(1, '#4a2466');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const r = PG.seeded(9);
    for (let i = 0; i < 90; i++) { c.fillStyle = 'rgba(255,255,255,' + (0.3 + r() * 0.6) + ')'; c.fillRect(r() * W, r() * 330, 1 + r() * 1.6, 1 + r() * 1.6); }
    const mg = c.createRadialGradient(790, 110, 10, 790, 110, 150);
    mg.addColorStop(0, 'rgba(255,248,200,0.9)'); mg.addColorStop(0.3, 'rgba(255,240,170,0.3)'); mg.addColorStop(1, 'rgba(255,240,170,0)');
    c.fillStyle = mg; c.fillRect(600, 0, 360, 300);
    c.fillStyle = '#fff6c9'; c.beginPath(); c.arc(790, 110, 42, 0, TAU); c.fill();
    c.fillStyle = 'rgba(200,190,150,0.5)'; c.beginPath(); c.arc(776, 98, 9, 0, TAU); c.arc(805, 124, 6, 0, TAU); c.fill();
    // mansion silhouette
    c.fillStyle = '#120a26';
    c.fillRect(40, 330, 880, 210);
    c.beginPath(); c.moveTo(40, 330); c.lineTo(150, 270); c.lineTo(260, 330); c.fill();
    c.beginPath(); c.moveTo(380, 330); c.lineTo(480, 250); c.lineTo(580, 330); c.fill();
    c.fillRect(120, 220, 60, 120); c.beginPath(); c.moveTo(112, 220); c.lineTo(150, 180); c.lineTo(188, 220); c.fill();
    c.fillRect(700, 250, 90, 90); c.beginPath(); c.moveTo(690, 250); c.lineTo(745, 205); c.lineTo(800, 250); c.fill();
    for (let i = 0; i < 6; i++) c.fillRect(70 + i * 150, 300, 10, 40);
    c.fillStyle = '#0a0618'; c.fillRect(0, 500, W, 40);
  }, 1);

  const titleScene = {
    t: 0,
    enter() { this.t = 0; audio.music.start(SONG_TITLE); },
    update(dt) {
      this.t += dt;
      const ptr = input.pointer;
      if ((ptr.pressed && PG.ui.hit(ptr.x, ptr.y, this.btn())) || input.pressed('Space', 'Enter')) { audio.sfx('powerup'); game.setScene(selectScene); }
    },
    btn() { return { x: 290, y: 300, w: 230, h: 64, label: 'PLAY', color: '#ef476f', size: 32 }; },
    draw(c) {
      const t = this.t;
      PG.blit(c, nightBg, 0, 0);
      // lit windows
      const r = PG.seeded(3);
      for (let i = 0; i < 26; i++) {
        const wx = 60 + (i % 13) * 66, wy = 350 + Math.floor(i / 13) * 62, on = (Math.sin(t * 0.6 + i * 1.7) > -0.2) && r() < 0.8;
        c.fillStyle = on ? '#ffd166' : '#1d1238'; c.fillRect(wx, wy, 24, 30);
        if (on) { c.fillStyle = 'rgba(255,209,102,0.18)'; c.fillRect(wx - 6, wy - 6, 36, 42); }
        c.fillStyle = '#120a26'; c.fillRect(wx + 11, wy, 2, 30); c.fillRect(wx, wy + 14, 24, 2);
      }
      // searchlight sweeping
      const sx = 480;
      c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,240,170,0.12)';
      const ang = -Math.PI / 2 + Math.sin(t * 0.8) * 0.75;
      c.beginPath(); c.moveTo(sx, 335); c.lineTo(sx + Math.cos(ang - 0.11) * 420, 335 + Math.sin(ang - 0.11) * 420); c.lineTo(sx + Math.cos(ang + 0.11) * 420, 335 + Math.sin(ang + 0.11) * 420); c.closePath(); c.fill();
      c.restore();
      // tail-swishing cat peeking from the bottom
      const bob = Math.sin(t * 1.6) * 4;
      c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip();
      drawCatFace(c, 150, 478 + bob, 1.5, t, (t % 9) > 6 ? 'shock' : 'sly');
      c.restore();
      c.fillStyle = '#0a0618'; c.fillRect(0, 512, W, 28);
      // title
      const sc = 1 + Math.sin(t * 2) * 0.015;
      PG.ui.text(c, 'CAT HEIST', W / 2, 118, { size: 104, color: '#ffd166', stroke: '#2a0f4a', strokeWidth: 20, shadow: '#000', scale: sc, rotate: -0.03 });
      PG.ui.text(c, 'One ninja cat. One mansion. One legendary tuna.', W / 2, 196, { size: 24, color: '#fff', stroke: '#150e24' });
      PG.ui.button(game, c, this.btn());
      // controls panel
      PG.ui.panel(c, 570, 290, 370, 160, { color: 'rgba(18,12,44,0.86)', stroke: '#6a5acd', radius: 14 });
      const lines = [['WASD / ARROWS', 'move'], ['SHIFT', 'sneak (silent, slow)'], ['SPACE', 'knock stuff over (loud!)'], ['stand still', 'hide in boxes / under tables'], ['mouse / touch', 'hold to walk, close = sneak']];
      lines.forEach((l, i) => { PG.ui.text(c, l[0], 584, 316 + i * 28, { size: 15, align: 'left', color: '#ffd166', stroke: '#150e24' }); PG.ui.text(c, l[1], 742, 316 + i * 28, { size: 14, align: 'left', color: '#e8e6ff', stroke: '#150e24' }); });
      const rk = rankFor(totalStars());
      PG.ui.text(c, 'Rank: ' + rk + '   Stars ' + totalStars() + '/' + LEVELS.length * 3, 405, 410, { size: 17, color: '#9be7ff', stroke: '#150e24' });
      PG.ui.text(c, 'Press SPACE or click PLAY', 405, 440 + Math.sin(t * 4) * 2, { size: 16, color: '#c9c7ee', stroke: '#150e24' });
    },
    drawUI() {},
  };

  const selectScene = {
    sel: 0, t: 0,
    enter() {
      this.t = 0;
      let first = 0; for (let i = 0; i < LEVELS.length; i++) if (isUnlocked(i)) first = i;
      this.sel = clamp(curLevel, 0, first);
      audio.music.start(SONG_TITLE);
    },
    card(i) { return { x: 50 + (i % 3) * 292, y: 108 + Math.floor(i / 3) * 178, w: 272, h: 158 }; },
    backBtn() { return { x: 40, y: 468, w: 140, h: 44, label: 'BACK', color: '#5b6ee1' }; },
    start(i) {
      if (!isUnlocked(i)) { audio.sfx('hurt', 0.8); fx.shake(4); return; }
      curLevel = i; audio.sfx('powerup'); game.setScene(playScene);
    },
    update(dt) {
      this.t += dt;
      const ptr = input.pointer;
      let s = this.sel;
      if (input.pressed('ArrowRight', 'KeyD')) s = (s + 1) % LEVELS.length;
      if (input.pressed('ArrowLeft', 'KeyA')) s = (s + LEVELS.length - 1) % LEVELS.length;
      if (input.pressed('ArrowDown', 'KeyS')) s = (s + 3) % LEVELS.length;
      if (input.pressed('ArrowUp', 'KeyW')) s = (s + LEVELS.length - 3) % LEVELS.length;
      if (s !== this.sel) { this.sel = s; audio.sfx('tick'); }
      if (ptr.moved) for (let i = 0; i < LEVELS.length; i++) if (PG.ui.hit(ptr.x, ptr.y, this.card(i)) && this.sel !== i) { this.sel = i; audio.sfx('tick'); }
      if (input.pressed('Space', 'Enter')) this.start(this.sel);
      if (ptr.pressed) {
        for (let i = 0; i < LEVELS.length; i++) if (PG.ui.hit(ptr.x, ptr.y, this.card(i))) { this.sel = i; this.start(i); return; }
        if (PG.ui.hit(ptr.x, ptr.y, this.backBtn())) { audio.sfx('click'); game.setScene(titleScene); }
      }
    },
    draw(c) {
      PG.blit(c, nightBg, 0, 0);
      c.fillStyle = 'rgba(8,4,24,0.62)'; c.fillRect(0, 0, W, H);
      PG.ui.text(c, 'CHOOSE YOUR HEIST', W / 2, 52, { size: 44, color: '#ffd166', stroke: '#2a0f4a', shadow: '#000' });
      PG.ui.text(c, 'Stars: all loot  |  under par time  |  never spotted', W / 2, 88, { size: 16, color: '#c9c7ee', stroke: '#150e24' });
      for (let i = 0; i < LEVELS.length; i++) {
        const b = this.card(i), lv = LEVELS[i], pr = progress.levels[i], open = isUnlocked(i), on = this.sel === i;
        const lift = on ? -4 + Math.sin(this.t * 6) * 1 : 0;
        PG.ui.panel(c, b.x, b.y + lift, b.w, b.h, { color: open ? 'rgba(30,20,70,0.95)' : 'rgba(20,16,40,0.9)', stroke: on ? '#ffd166' : '#4b3f86', lineWidth: on ? 4 : 2, radius: 16 });
        PG.ui.text(c, '' + (i + 1), b.x + 34, b.y + 40 + lift, { size: 46, color: open ? '#ffd166' : '#5b5580', stroke: '#150e24' });
        PG.ui.text(c, lv.name, b.x + 66, b.y + 32 + lift, { size: 19, align: 'left', color: open ? '#fff' : '#7f78a8', stroke: '#150e24' });
        const lines = wrapText(c, lv.blurb, b.w - 80, 13);
        lines.slice(0, 3).forEach((ln, k) => PG.ui.text(c, ln, b.x + 66, b.y + 56 + k * 16 + lift, { size: 13, align: 'left', color: open ? '#c9c7ee' : '#6a6490', weight: 500 }));
        for (let s = 0; s < 3; s++) {
          const got = pr && pr.stars > s;
          c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(b.x + 46 + s * 38, b.y + 116 + lift, 15, 0, TAU); c.fill();
          PG.ui.star(c, b.x + 46 + s * 38, b.y + 116 + lift, 15, got ? '#ffd166' : '#3a3560');
        }
        if (pr) PG.ui.text(c, fmtTime(pr.time) + '  /  ' + pr.score, b.x + b.w - 14, b.y + 118 + lift, { size: 14, align: 'right', color: '#9be7ff', stroke: '#150e24' });
        else if (open) PG.ui.text(c, 'NEW', b.x + b.w - 14, b.y + 118 + lift, { size: 18, align: 'right', color: '#7bffb0', stroke: '#150e24' });
        if (!open) {
          c.fillStyle = 'rgba(0,0,0,0.5)'; PG.ui.roundRect(c, b.x, b.y + lift, b.w, b.h, 16); c.fill();
          c.fillStyle = '#9a93c8'; PG.ui.roundRect(c, b.x + b.w / 2 - 16, b.y + 70 + lift, 32, 26, 5); c.fill();
          c.strokeStyle = '#9a93c8'; c.lineWidth = 5; c.beginPath(); c.arc(b.x + b.w / 2, b.y + 70 + lift, 10, Math.PI, 0); c.stroke();
          PG.ui.text(c, 'Finish heist ' + i + ' first', b.x + b.w / 2, b.y + 128 + lift, { size: 14, color: '#c9c7ee', stroke: '#150e24' });
        }
      }
      PG.ui.button(game, c, this.backBtn());
      PG.ui.text(c, 'Rank: ' + rankFor(totalStars()), W / 2 + 60, 482, { size: 22, color: '#9be7ff', stroke: '#150e24' });
      PG.ui.text(c, totalStars() + '/' + LEVELS.length * 3 + ' stars   score ' + totalScore() + '   best run ' + progress.best, W / 2 + 60, 508, { size: 14, color: '#c9c7ee', stroke: '#150e24' });
    },
    drawUI() {},
  };

  const endScene = {
    t: 0,
    enter() { this.t = 0; audio.sfx('win'); audio.music.start(SONG_TITLE); fx.clear(); },
    btnA() { return { x: W / 2 - 250, y: 440, w: 220, h: 52, label: 'LEVELS', color: '#5b6ee1' }; },
    btnB() { return { x: W / 2 + 30, y: 440, w: 220, h: 52, label: 'TITLE', color: '#ef476f' }; },
    update(dt) {
      this.t += dt;
      if (Math.random() < 0.3) fx.burst(rand(60, 900), -10, { count: 1, color: ['#ffd166', '#ef476f', '#06d6a0', '#118ab2'], speed: 30, angle: Math.PI / 2, spread: 0.3, gravity: 120, life: 3, shape: 'square', size: 4 });
      const ptr = input.pointer;
      if (this.t > 0.6 && ((ptr.pressed && PG.ui.hit(ptr.x, ptr.y, this.btnA())) || input.pressed('Space', 'Enter'))) { audio.sfx('click'); game.setScene(selectScene); }
      else if (this.t > 0.6 && ptr.pressed && PG.ui.hit(ptr.x, ptr.y, this.btnB())) { audio.sfx('click'); game.setScene(titleScene); }
    },
    draw(c) {
      PG.blit(c, nightBg, 0, 0);
      c.fillStyle = 'rgba(8,4,24,0.5)'; c.fillRect(0, 0, W, H);
      PG.ui.panel(c, 130, 40, 700, 440, { color: 'rgba(18,12,44,0.92)', stroke: '#ffd166', lineWidth: 3, radius: 22 });
      PG.ui.text(c, 'THE TUNA IS YOURS', W / 2, 92, { size: 50, color: '#ffd166', stroke: '#2a1a00', shadow: '#000' });
      drawCatFace(c, 270, 250, 1.2, this.t, 'smug');
      const ts = totalStars();
      PG.ui.text(c, 'Final rank', 580, 168, { size: 18, color: '#c9c7ee', stroke: '#150e24' });
      PG.ui.text(c, rankFor(ts), 580, 208, { size: 30, color: '#9be7ff', stroke: '#150e24' });
      PG.ui.text(c, 'Stars  ' + ts + ' / ' + LEVELS.length * 3, 580, 262, { size: 24, color: '#ffd166', stroke: '#150e24' });
      PG.ui.text(c, 'Score  ' + totalScore(), 580, 296, { size: 24, color: '#fff', stroke: '#150e24' });
      PG.ui.text(c, 'Best run  ' + progress.best, 580, 326, { size: 17, color: '#c9c7ee', stroke: '#150e24' });
      const q = ts >= 18 ? 'Perfect. The dogs still dream of you.' : ts >= 12 ? 'The humans will blame the dog.' : 'Replay heists for more stars. The tuna can wait.';
      PG.ui.text(c, q, W / 2, 392, { size: 18, color: '#e8e6ff', stroke: '#150e24' });
      PG.ui.button(game, c, this.btnA()); PG.ui.button(game, c, this.btnB());
    },
    drawUI() {},
  };

  /* dev hook: ?level=N jumps straight into a heist (used for screenshots) */
  try {
    const m = /[?&]level=(\d+)/.exec(String(window.location && window.location.search));
    if (m) { curLevel = clamp(parseInt(m[1], 10) - 1, 0, LEVELS.length - 1); }
    window.__cat = { LEVELS: LEVELS, game: game, play: playScene, scenes: { title: titleScene, select: selectScene, end: endScene }, get P() { return P; }, cat: cat, get guards() { return guards; }, progress: progress, setLevel(i) { curLevel = i; game.setScene(playScene); } };
    if (m) game.setScene(playScene); else game.setScene(titleScene);
  } catch (e) { game.setScene(titleScene); }
  game.start();
})();
