/*!
 * PreGames Mini-Engine v1.0
 * ---------------------------------------------------------------------------
 * A tiny, dependency-free 2D game framework used by every game in this repo.
 * Gives each game "engine-grade" feel out of the box:
 *   - fixed-timestep loop (60 Hz) with hit-stop, pause, auto-pause on tab hide
 *   - crisp HiDPI canvas that scales to any window / phone, keeps aspect ratio
 *   - unified keyboard + mouse + touch input (logical-coordinate pointer)
 *   - WebAudio synthesizer: ~25 funny SFX presets + chiptune step sequencer
 *   - juice: particles, floating texts, screen shake, flashes, easing
 *   - UI helpers: outlined text, panels, buttons, hearts, offscreen caching
 *   - localStorage saves, and postMessage reporting for the Gaming Hub
 *
 * Usage:
 *   const game = PG.createGame({ id: 'my-game', title: 'My Game', width: 960, height: 540 });
 *   game.setScene(new MyScene());   // scene = { enter, update(dt), draw(ctx), drawUI(ctx), exit }
 *   game.start();
 * ---------------------------------------------------------------------------
 */
(function (global) {
  'use strict';

  const PG = (global.PG = {});
  const TAU = Math.PI * 2;
  PG.TAU = TAU;
  PG.VERSION = '1.0.0';

  /* ======================================================================
   * Math / random helpers
   * ==================================================================== */
  PG.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  PG.lerp = (a, b, t) => a + (b - a) * t;
  PG.rand = (a, b) => a + Math.random() * (b - a);
  PG.randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  PG.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  PG.chance = (p) => Math.random() < p;
  PG.sign = (v) => (v < 0 ? -1 : v > 0 ? 1 : 0);
  PG.dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
  PG.approach = (v, target, delta) => (v < target ? Math.min(v + delta, target) : Math.max(v - delta, target));
  /** Frame-rate independent smoothing: PG.damp(current, target, 10, dt) */
  PG.damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  PG.shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  };
  /** Deterministic PRNG (mulberry32) – for procedural art that must repeat. */
  PG.seeded = (seed) => () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  PG.ease = {
    linear: (t) => t,
    inQuad: (t) => t * t,
    outQuad: (t) => 1 - (1 - t) * (1 - t),
    inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    outBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    outElastic: (t) => (t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
    outBounce: (t) => {
      const n = 7.5625, d = 2.75;
      if (t < 1 / d) return n * t * t;
      if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
      if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
      return n * (t -= 2.625 / d) * t + 0.984375;
    },
  };

  /* ---------- colour helpers (hex in, css string out) ---------- */
  function hexToRgb(h) {
    h = String(h).replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  PG.mix = (a, b, t) => {
    const A = hexToRgb(a), B = hexToRgb(b);
    return 'rgb(' + Math.round(A[0] + (B[0] - A[0]) * t) + ',' + Math.round(A[1] + (B[1] - A[1]) * t) + ',' + Math.round(A[2] + (B[2] - A[2]) * t) + ')';
  };
  PG.shade = (c, amt) => (amt >= 0 ? PG.mix(c, '#ffffff', amt) : PG.mix(c, '#000000', -amt));
  PG.rgba = (hex, a) => { const c = hexToRgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; };

  /* ======================================================================
   * Persistence (namespaced localStorage, never throws)
   * ==================================================================== */
  PG.save = {
    get(key, def) {
      try { const v = global.localStorage.getItem('pregames:' + key); return v === null || v === undefined ? def : JSON.parse(v); } catch (e) { return def; }
    },
    set(key, val) {
      try { global.localStorage.setItem('pregames:' + key, JSON.stringify(val)); } catch (e) { /* private mode etc. */ }
    },
  };

  /* ======================================================================
   * Offscreen cache helper – render heavy static art once, blit forever.
   * ==================================================================== */
  PG.offscreen = (w, h, fn, scale) => {
    scale = scale || 2;
    const c = global.document.createElement('canvas');
    c.width = Math.ceil(w * scale);
    c.height = Math.ceil(h * scale);
    const x = c.getContext('2d');
    x.scale(scale, scale);
    fn(x, w, h);
    c.logicalW = w;
    c.logicalH = h;
    return c;
  };
  PG.blit = (ctx, c, x, y) => ctx.drawImage(c, x, y, c.logicalW, c.logicalH);

  /* ======================================================================
   * UI helpers
   * ==================================================================== */
  const FONT = '"Fredoka","Baloo 2","Trebuchet MS","Segoe UI",system-ui,sans-serif';
  PG.FONT = FONT;

  PG.ui = {
    /** Outlined / shadowed text. o: size,color,align,baseline,stroke,strokeWidth,shadow,alpha,rotate,scale,weight */
    text(ctx, str, x, y, o) {
      o = o || {};
      const size = o.size || 24;
      ctx.save();
      ctx.font = (o.weight || 700) + ' ' + size + 'px ' + FONT;
      ctx.textAlign = o.align || 'center';
      ctx.textBaseline = o.baseline || 'middle';
      ctx.lineJoin = 'round';
      if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha;
      if (o.rotate || (o.scale && o.scale !== 1)) {
        ctx.translate(x, y);
        if (o.rotate) ctx.rotate(o.rotate);
        if (o.scale) ctx.scale(o.scale, o.scale);
        x = 0; y = 0;
      }
      if (o.shadow) {
        const dy = o.shadowDy === undefined ? size * 0.09 : o.shadowDy;
        if (o.stroke) { ctx.lineWidth = o.strokeWidth || size * 0.22; ctx.strokeStyle = o.shadow; ctx.strokeText(str, x, y + dy); }
        ctx.fillStyle = o.shadow;
        ctx.fillText(str, x, y + dy);
      }
      if (o.stroke) { ctx.lineWidth = o.strokeWidth || size * 0.22; ctx.strokeStyle = o.stroke; ctx.strokeText(str, x, y); }
      ctx.fillStyle = o.color || '#ffffff';
      ctx.fillText(str, x, y);
      ctx.restore();
    },
    roundRect(ctx, x, y, w, h, r) {
      r = Math.max(0, Math.min(r, w / 2, h / 2));
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    },
    panel(ctx, x, y, w, h, o) {
      o = o || {};
      ctx.save();
      if (o.shadow !== false) { ctx.fillStyle = 'rgba(0,0,0,0.28)'; PG.ui.roundRect(ctx, x, y + 6, w, h, o.radius || 18); ctx.fill(); }
      ctx.fillStyle = o.color || 'rgba(20,22,40,0.88)';
      PG.ui.roundRect(ctx, x, y, w, h, o.radius || 18);
      ctx.fill();
      if (o.stroke) { ctx.lineWidth = o.lineWidth || 3; ctx.strokeStyle = o.stroke; ctx.stroke(); }
      ctx.restore();
    },
    hit(px, py, b) { return px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h; },
    clicked(game, b) { const p = game.input.pointer; return p.pressed && PG.ui.hit(p.x, p.y, b); },
    /** b = {x,y,w,h,label,color,size} */
    button(game, ctx, b) {
      const p = game.input.pointer;
      const hover = !p.touch && PG.ui.hit(p.x, p.y, b);
      const down = hover && p.down;
      const color = b.color || '#ffb703';
      const dy = down ? 4 : 0;
      ctx.save();
      ctx.fillStyle = PG.shade(color, -0.35);
      PG.ui.roundRect(ctx, b.x, b.y + 6, b.w, b.h, b.h * 0.3); ctx.fill();
      ctx.fillStyle = hover ? PG.shade(color, 0.15) : color;
      PG.ui.roundRect(ctx, b.x, b.y + dy, b.w, b.h, b.h * 0.3); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      PG.ui.roundRect(ctx, b.x + 6, b.y + dy + 5, b.w - 12, b.h * 0.34, b.h * 0.2); ctx.fill();
      ctx.restore();
      PG.ui.text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + dy + 1, { size: b.size || b.h * 0.45, color: '#fff', stroke: PG.shade(color, -0.5) });
    },
    heart(ctx, x, y, s, fill, stroke) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.beginPath();
      ctx.moveTo(0, 0.9);
      ctx.bezierCurveTo(-1.3, -0.1, -0.9, -1.0, 0, -0.4);
      ctx.bezierCurveTo(0.9, -1.0, 1.3, -0.1, 0, 0.9);
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.lineWidth = 0.14; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.stroke(); }
      ctx.restore();
    },
    star(ctx, x, y, r, fill, points) {
      points = points || 5;
      ctx.beginPath();
      for (let i = 0; i < points * 2; i++) {
        const rr = i % 2 === 0 ? r : r * 0.45;
        const a = (i / (points * 2)) * TAU - Math.PI / 2;
        if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    },
  };

  /* ======================================================================
   * Audio: tiny synth for SFX + step-sequenced music
   * ==================================================================== */
  function createAudio() {
    const A = { ctx: null, master: null, sfxGain: null, musicGain: null, muted: !!PG.save.get('muted', false), _noise: null, _last: {} };

    A.unlock = function () {
      if (!A.ctx) {
        const AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return;
        try { A.ctx = new AC(); } catch (e) { A.ctx = null; return; }
        A.master = A.ctx.createGain();
        A.master.gain.value = A.muted ? 0 : 0.7;
        A.master.connect(A.ctx.destination);
        A.sfxGain = A.ctx.createGain(); A.sfxGain.gain.value = 0.9; A.sfxGain.connect(A.master);
        A.musicGain = A.ctx.createGain(); A.musicGain.gain.value = 0.35; A.musicGain.connect(A.master);
        const len = A.ctx.sampleRate;
        A._noise = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
        const d = A._noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (A.ctx.state === 'suspended') A.ctx.resume();
    };
    A.setSuspended = function (s) {
      if (!A.ctx) return;
      if (s) { if (A.ctx.state === 'running') A.ctx.suspend(); } else if (A.ctx.state === 'suspended') A.ctx.resume();
    };
    A.setMuted = function (m) {
      A.muted = !!m;
      PG.save.set('muted', A.muted);
      if (A.master) A.master.gain.value = A.muted ? 0 : 0.7;
    };
    A.toggleMute = function () { A.setMuted(!A.muted); return A.muted; };

    /** o: type,f,f2,dur,vol,delay,at,attack,vib,dest */
    A.tone = function (o) {
      if (!A.ctx) return;
      const c = A.ctx;
      const t0 = o.at !== undefined ? o.at : c.currentTime + (o.delay || 0);
      const dur = o.dur || 0.15;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(o.f || 440, t0);
      if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f2), t0 + dur);
      if (o.vib) {
        const lfo = c.createOscillator(); const lg = c.createGain();
        lfo.frequency.value = o.vib; lg.gain.value = (o.f || 440) * 0.06;
        lfo.connect(lg); lg.connect(osc.frequency);
        lfo.start(t0); lfo.stop(t0 + dur + 0.05);
      }
      const vol = o.vol === undefined ? 0.25 : o.vol;
      const att = o.attack || 0.005;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + att);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(o.dest || A.sfxGain);
      osc.start(t0); osc.stop(t0 + dur + 0.05);
    };
    /** o: dur,vol,filter,freq,freq2,q,delay,at,dest */
    A.noise = function (o) {
      if (!A.ctx) return;
      const c = A.ctx;
      const t0 = o.at !== undefined ? o.at : c.currentTime + (o.delay || 0);
      const dur = o.dur || 0.2;
      const src = c.createBufferSource();
      src.buffer = A._noise; src.loop = true;
      const f = c.createBiquadFilter();
      f.type = o.filter || 'lowpass';
      f.frequency.setValueAtTime(o.freq || 1000, t0);
      if (o.freq2) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.freq2), t0 + dur);
      f.Q.value = o.q || 1;
      const g = c.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, o.vol === undefined ? 0.3 : o.vol), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(o.dest || A.sfxGain);
      src.start(t0); src.stop(t0 + dur + 0.05);
    };

    const T = (o) => A.tone(o), N = (o) => A.noise(o);
    const PRESETS = {
      click: (p) => T({ type: 'square', f: 700 * p, f2: 480 * p, dur: 0.05, vol: 0.12 }),
      tick: (p) => T({ type: 'square', f: 1200 * p, dur: 0.025, vol: 0.08 }),
      coin: (p) => { T({ type: 'square', f: 880 * p, dur: 0.07, vol: 0.14 }); T({ type: 'square', f: 1320 * p, dur: 0.14, vol: 0.14, delay: 0.07 }); },
      jump: (p) => T({ type: 'square', f: 280 * p, f2: 640 * p, dur: 0.16, vol: 0.16 }),
      plop: (p) => T({ type: 'sine', f: 760 * p, f2: 260 * p, dur: 0.09, vol: 0.28 }),
      pop: (p) => T({ type: 'sine', f: 520 * p, f2: 110, dur: 0.1, vol: 0.3 }),
      boing: (p) => T({ type: 'sine', f: 190 * p, f2: 620 * p, dur: 0.36, vol: 0.34, vib: 18 }),
      splat: (p) => { N({ dur: 0.2, vol: 0.4, freq: 2200, freq2: 280 }); T({ type: 'sine', f: 200 * p, f2: 50, dur: 0.2, vol: 0.34 }); },
      shoot: (p) => { T({ type: 'sawtooth', f: 720 * p, f2: 140, dur: 0.11, vol: 0.1 }); N({ dur: 0.05, vol: 0.08, filter: 'highpass', freq: 3000 }); },
      spit: (p) => { N({ dur: 0.09, vol: 0.22, filter: 'bandpass', freq: 1800 * p, freq2: 700, q: 2 }); T({ type: 'sine', f: 520 * p, f2: 200, dur: 0.07, vol: 0.12 }); },
      hit: (p) => { T({ type: 'square', f: 220 * p, f2: 70, dur: 0.1, vol: 0.2 }); N({ dur: 0.08, vol: 0.18, freq: 1500 }); },
      explode: (p) => { N({ dur: 0.55, vol: 0.5, freq: 1700, freq2: 70 }); T({ type: 'sine', f: 130 * p, f2: 28, dur: 0.45, vol: 0.45 }); },
      hurt: (p) => { T({ type: 'sawtooth', f: 320 * p, f2: 70, dur: 0.32, vol: 0.28 }); N({ dur: 0.16, vol: 0.22, freq: 900 }); },
      powerup: (p) => { [523, 659, 784, 1047].forEach((f, i) => T({ type: 'square', f: f * p, dur: 0.09, vol: 0.13, delay: i * 0.06 })); },
      lose: (p) => { [392, 330, 262, 196].forEach((f, i) => T({ type: 'triangle', f: f * p, dur: 0.26, vol: 0.3, delay: i * 0.17 })); },
      win: (p) => { [392, 494, 587, 784].forEach((f, i) => T({ type: 'triangle', f: f * p, dur: 0.2, vol: 0.28, delay: i * 0.1 })); },
      honk: (p) => { T({ type: 'sawtooth', f: 330 * p, dur: 0.18, vol: 0.22 }); T({ type: 'sawtooth', f: 262 * p, dur: 0.28, vol: 0.22, delay: 0.16 }); },
      blep: (p) => T({ type: 'sawtooth', f: 95 * p, f2: 55, dur: 0.42, vol: 0.32, vib: 34 }),
      coo: (p) => { T({ type: 'sine', f: 400 * p, f2: 310 * p, dur: 0.12, vol: 0.2, vib: 12 }); T({ type: 'sine', f: 350 * p, f2: 270 * p, dur: 0.16, vol: 0.2, delay: 0.12, vib: 12 }); },
      whoosh: (p) => N({ dur: 0.22, vol: 0.22, filter: 'bandpass', freq: 400 * p, freq2: 2400, q: 1.5 }),
      thud: (p) => { T({ type: 'sine', f: 110 * p, f2: 35, dur: 0.2, vol: 0.45 }); N({ dur: 0.1, vol: 0.2, freq: 400 }); },
      /** p = semitones above A4 (so chime(0)=440Hz); nice for combo ladders */
      chime: (p) => { const f = 440 * Math.pow(2, p / 12); T({ type: 'triangle', f: f, dur: 0.32, vol: 0.26 }); T({ type: 'sine', f: f * 2, dur: 0.22, vol: 0.12 }); },
      dash: (p) => N({ dur: 0.16, vol: 0.26, filter: 'bandpass', freq: 900 * p, freq2: 3200, q: 1 }),
      quack: (p) => T({ type: 'sawtooth', f: 520 * p, f2: 300 * p, dur: 0.13, vol: 0.2, vib: 40 }),
    };
    /** Play a preset. p = pitch multiplier (chime: semitones). Auto-throttled. */
    A.sfx = function (name, p) {
      if (!A.ctx || A.muted) return;
      const f = PRESETS[name];
      if (!f) return;
      const now = A.ctx.currentTime;
      if (A._last[name] !== undefined && now - A._last[name] < 0.03) return;
      A._last[name] = now;
      f(p === undefined ? 1 : p);
    };

    /* ---------- music ---------- */
    const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const music = (A.music = { timer: null, song: null });
    function stepAt(song, i, t) {
      const spb = 60 / song.bpm / 4;
      const dest = A.musicGain;
      const bn = song.bass && song.bass[i % song.bass.length];
      if (bn) A.tone({ type: 'triangle', f: mf(bn), dur: spb * 1.7, vol: 0.5, at: t, dest: dest, attack: 0.01 });
      const ln = song.lead && song.lead[i % song.lead.length];
      if (ln) A.tone({ type: song.leadType || 'square', f: mf(ln), dur: spb * 0.85, vol: 0.12, at: t, dest: dest });
      const an = song.arp && song.arp[i % song.arp.length];
      if (an) A.tone({ type: 'sine', f: mf(an), dur: spb * 0.8, vol: 0.12, at: t, dest: dest });
      const d = song.drums && song.drums[i % song.drums.length];
      if (d === 'k' || d === 'x') A.tone({ type: 'sine', f: 150, f2: 42, dur: 0.14, vol: 0.7, at: t, dest: dest });
      if (d === 's' || d === 'x') A.noise({ dur: 0.12, vol: 0.28, filter: 'bandpass', freq: 1800, q: 0.8, at: t, dest: dest });
      if (d === 'h') A.noise({ dur: 0.04, vol: 0.12, filter: 'highpass', freq: 7000, at: t, dest: dest });
    }
    /** song = { bpm, bass:[midi|0], lead:[midi|0], arp:[midi|0], drums:'k.h.s.h.' } – arrays loop independently */
    music.start = function (song) {
      music.stop();
      if (!A.ctx || !song) { music.pending = song; return; }
      music.song = song;
      let step = 0;
      let next = A.ctx.currentTime + 0.08;
      const spb = 60 / song.bpm / 4;
      music.timer = global.setInterval(() => {
        if (!A.ctx) return;
        while (next < A.ctx.currentTime + 0.25) { stepAt(song, step, next); next += spb; step++; }
      }, 60);
    };
    music.stop = function () { if (music.timer) { global.clearInterval(music.timer); music.timer = null; } music.song = null; };
    /** call from a user gesture: starts pending music once audio is unlocked */
    music.flush = function () { if (music.pending && A.ctx && !music.timer) { const s = music.pending; music.pending = null; music.start(s); } };
    return A;
  }

  /* ======================================================================
   * FX: particles, floating text, shake, flash
   * ==================================================================== */
  function createFx() {
    const fx = { parts: [], texts: [], shakeMag: 0, flashA: 0, flashColor: '#ffffff' };

    /** o: count,color(str|[]),speed,speedMin,life,size,gravity,drag,angle,spread,radius,shape('circle'|'square'|'line'),shrink */
    fx.burst = function (x, y, o) {
      o = o || {};
      const n = o.count || 12;
      const cols = Array.isArray(o.color) ? o.color : [o.color || '#ffffff'];
      const speed = o.speed || 200;
      for (let i = 0; i < n; i++) {
        const a = o.angle !== undefined ? o.angle + PG.rand(-1, 1) * (o.spread === undefined ? 0.5 : o.spread) : PG.rand(0, TAU);
        const sp = PG.rand(o.speedMin === undefined ? speed * 0.25 : o.speedMin, speed);
        const life = o.life || 0.6;
        if (fx.parts.length > 1400) fx.parts.shift();
        fx.parts.push({
          x: x + (o.radius ? PG.rand(-o.radius, o.radius) : 0), y: y + (o.radius ? PG.rand(-o.radius, o.radius) : 0),
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          t: 0, max: PG.rand(life * 0.6, life * 1.2), size: PG.rand((o.size || 5) * 0.6, (o.size || 5) * 1.2),
          color: PG.pick(cols), grav: o.gravity === undefined ? 400 : o.gravity, drag: o.drag === undefined ? 1.5 : o.drag,
          shape: o.shape || 'circle', rot: PG.rand(0, TAU), vr: PG.rand(-8, 8), shrink: o.shrink !== false,
        });
      }
    };
    /** o: color,size,life,vy,stroke */
    fx.text = function (x, y, str, o) {
      o = o || {};
      fx.texts.push({ x: x, y: y, str: String(str), t: 0, max: o.life || 1.0, vy: o.vy === undefined ? -70 : o.vy, color: o.color || '#ffffff', size: o.size || 22, stroke: o.stroke || '#1b1b2f' });
      if (fx.texts.length > 80) fx.texts.shift();
    };
    fx.shake = function (m) { fx.shakeMag = Math.max(fx.shakeMag, m); };
    fx.flash = function (color, a) { fx.flashColor = color || '#ffffff'; fx.flashA = Math.max(fx.flashA, a === undefined ? 0.5 : a); };
    fx.clear = function () { fx.parts.length = 0; fx.texts.length = 0; fx.shakeMag = 0; fx.flashA = 0; };

    fx.update = function (dt) {
      const P = fx.parts;
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i];
        p.t += dt;
        if (p.t >= p.max) { P[i] = P[P.length - 1]; P.pop(); continue; }
        const d = Math.exp(-p.drag * dt);
        p.vx *= d; p.vy = p.vy * d + p.grav * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      }
      const T = fx.texts;
      for (let i = T.length - 1; i >= 0; i--) {
        const t = T[i];
        t.t += dt;
        if (t.t >= t.max) { T.splice(i, 1); continue; }
        t.y += t.vy * dt; t.vy *= Math.exp(-2.2 * dt);
      }
      fx.shakeMag *= Math.exp(-dt * 9);
      if (fx.shakeMag < 0.15) fx.shakeMag = 0;
      fx.flashA = Math.max(0, fx.flashA - dt * 2.2);
    };
    fx.shakeOffset = function () {
      return fx.shakeMag > 0 ? { x: PG.rand(-1, 1) * fx.shakeMag, y: PG.rand(-1, 1) * fx.shakeMag } : { x: 0, y: 0 };
    };
    fx.draw = function (ctx) {
      const P = fx.parts;
      for (let i = 0; i < P.length; i++) {
        const p = P[i];
        const k = p.t / p.max;
        const s = p.shrink ? p.size * (1 - k * 0.85) : p.size;
        ctx.globalAlpha = Math.min(1, (1 - k) * 2);
        ctx.fillStyle = p.color;
        if (p.shape === 'square') {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-s, -s, s * 2, s * 2); ctx.restore();
        } else if (p.shape === 'line') {
          ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(1, s * 0.5); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.5, s), 0, TAU); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      const T = fx.texts;
      for (let i = 0; i < T.length; i++) {
        const t = T[i];
        const pop = PG.ease.outBack(Math.min(1, t.t / 0.2));
        const fade = t.t > t.max * 0.7 ? 1 - (t.t - t.max * 0.7) / (t.max * 0.3) : 1;
        PG.ui.text(ctx, t.str, t.x, t.y, { size: t.size, color: t.color, stroke: t.stroke, scale: 0.4 + 0.6 * pop, alpha: Math.max(0, fade) });
      }
    };
    fx.drawOverlay = function (ctx, W, H) {
      if (fx.flashA > 0.01) {
        ctx.globalAlpha = Math.min(1, fx.flashA);
        ctx.fillStyle = fx.flashColor;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
    };
    return fx;
  }

  /* ======================================================================
   * Input: keyboard + unified pointer (mouse / touch / pen)
   * ==================================================================== */
  function createInput(canvas, W, H, game, audio) {
    const input = { keys: {}, _pressed: {}, _released: {}, pointer: { x: W / 2, y: H / 2, down: false, pressed: false, released: false, touch: false, moved: false } };
    const p = input.pointer;
    const BLOCK = { ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, Space: 1, Tab: 1 };

    global.addEventListener('keydown', (e) => {
      if (BLOCK[e.code]) e.preventDefault();
      audio.unlock(); audio.music.flush();
      if (e.repeat) return;
      input.keys[e.code] = true;
      input._pressed[e.code] = true;
      game._onKey(e);
    });
    global.addEventListener('keyup', (e) => { input.keys[e.code] = false; input._released[e.code] = true; });
    global.addEventListener('blur', () => { input.keys = {}; p.down = false; });

    function setPos(e) {
      const r = canvas.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * W, ny = ((e.clientY - r.top) / r.height) * H;
      if (nx !== p.x || ny !== p.y) p.moved = true;
      p.x = nx; p.y = ny;
      p.touch = e.pointerType === 'touch';
    }
    canvas.addEventListener('pointerdown', (e) => {
      setPos(e);
      audio.unlock(); audio.music.flush();
      p.down = true; p.pressed = true;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      game._onPointerDown();
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', (e) => { setPos(e); });
    const up = (e) => { if (p.down) { p.down = false; p.released = true; } if (e && e.clientX !== undefined) setPos(e); };
    global.addEventListener('pointerup', up);
    global.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    input.down = function () { for (let i = 0; i < arguments.length; i++) if (input.keys[arguments[i]]) return true; return false; };
    input.pressed = function () { for (let i = 0; i < arguments.length; i++) if (input._pressed[arguments[i]]) return true; return false; };
    input.released = function () { for (let i = 0; i < arguments.length; i++) if (input._released[arguments[i]]) return true; return false; };
    input.axisX = () => (input.down('ArrowRight', 'KeyD') ? 1 : 0) - (input.down('ArrowLeft', 'KeyA') ? 1 : 0);
    input.axisY = () => (input.down('ArrowDown', 'KeyS') ? 1 : 0) - (input.down('ArrowUp', 'KeyW') ? 1 : 0);
    /** true for one update after Space / Enter / click / tap – the universal "confirm" */
    input.confirm = () => input.pressed('Space', 'Enter') || p.pressed;
    input.endFrame = function () { input._pressed = {}; input._released = {}; p.pressed = false; p.released = false; p.moved = false; };
    return input;
  }

  /* ======================================================================
   * Page glue
   * ==================================================================== */
  let styled = false;
  function injectStyle() {
    if (styled || !global.document || !global.document.head) return;
    styled = true;
    const s = global.document.createElement('style');
    s.textContent =
      'html,body{margin:0;height:100%;background:#0b0b12;overflow:hidden;-webkit-tap-highlight-color:transparent}' +
      'body{display:flex;align-items:center;justify-content:center}' +
      'canvas{display:block;touch-action:none;user-select:none;-webkit-user-select:none;outline:none;cursor:default}';
    global.document.head.appendChild(s);
    try {
      const l = global.document.createElement('link');
      l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Fredoka:wght@500;700&display=swap';
      global.document.head.appendChild(l);
      if (global.document.fonts && global.document.fonts.load) global.document.fonts.load('700 20px "Fredoka"').catch(function () {});
    } catch (e) { /* offline: falls back to system fonts */ }
  }

  /* ======================================================================
   * createGame
   * ==================================================================== */
  PG.createGame = function (cfg) {
    cfg = cfg || {};
    injectStyle();
    const W = cfg.width || 960, H = cfg.height || 540;
    const STEP = 1 / 60;
    const canvas = cfg.canvas && typeof cfg.canvas === 'object' ? cfg.canvas : global.document.getElementById(cfg.canvas || 'game');
    const ctx = canvas.getContext('2d');
    const audio = createAudio();
    const fx = createFx();
    const game = {
      id: cfg.id || 'game', title: cfg.title || 'Game', W: W, H: H, canvas: canvas, ctx: ctx, scale: 1,
      time: 0, frame: 0, paused: false, scene: null, audio: audio, music: audio.music, fx: fx, bg: cfg.bg || '#0b0b12',
    };
    let hitstopT = 0, acc = 0, last = null, started = false;

    game.input = createInput(canvas, W, H, game, audio);

    game.setScene = function (s) {
      if (game.scene && game.scene.exit) game.scene.exit();
      game.scene = s;
      s.game = game;
      if (s.enter) s.enter();
    };
    /** Freeze gameplay for `sec` seconds (impact feel). Particles still drift. */
    game.hitstop = function (sec) { hitstopT = Math.max(hitstopT, sec); };
    game.pause = function (p) {
      p = p === undefined ? !game.paused : !!p;
      if (p === game.paused) return;
      game.paused = p;
      audio.setSuspended(p);
      if (!p) game.input.endFrame();
    };
    /** Tell the Gaming Hub (parent window) what happened. Harmless when standalone. */
    game.report = function (event, data) {
      const msg = Object.assign({ source: 'pregames', game: game.id, event: event }, data || {});
      try { if (global.parent && global.parent !== global) global.parent.postMessage(msg, '*'); } catch (e) { /* ignore */ }
    };

    game._onKey = function (e) {
      if (e.code === 'KeyM') { const m = audio.toggleMute(); fx.text(W / 2, 40, m ? 'Sound OFF' : 'Sound ON', { size: 22, life: 1 }); }
      else if (e.code === 'KeyP' || e.code === 'Escape') game.pause();
      else if (e.code === 'KeyF') {
        const el = global.document.documentElement;
        if (global.document.fullscreenElement) global.document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen();
      }
    };
    game._onPointerDown = function () { if (game.paused) game.pause(false); };

    function resize() {
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const s = Math.max(0.1, Math.min(global.innerWidth / W, global.innerHeight / H));
      canvas.style.width = Math.floor(W * s) + 'px';
      canvas.style.height = Math.floor(H * s) + 'px';
      canvas.width = Math.max(1, Math.floor(W * s * dpr));
      canvas.height = Math.max(1, Math.floor(H * s * dpr));
      game.scale = canvas.width / W;
    }
    global.addEventListener('resize', resize);
    global.addEventListener('orientationchange', resize);
    global.document.addEventListener('visibilitychange', () => { if (global.document.hidden) game.pause(true); });
    resize();

    function step(dt) {
      if (hitstopT > 0) { hitstopT -= dt; fx.update(dt * 0.2); return; }
      game.time += dt; game.frame++;
      if (game.scene && game.scene.update) game.scene.update(dt);
      fx.update(dt);
      game.input.endFrame();
    }

    function drawPause(c) {
      c.fillStyle = 'rgba(8,8,20,0.66)'; c.fillRect(0, 0, W, H);
      PG.ui.text(c, 'PAUSED', W / 2, H / 2 - 20, { size: 72, color: '#ffd166', stroke: '#1b1b2f' });
      PG.ui.text(c, 'Press P or click to resume', W / 2, H / 2 + 40, { size: 26 });
      PG.ui.text(c, 'M  sound on/off      F  fullscreen', W / 2, H / 2 + 80, { size: 20, color: '#b8b8d0' });
    }

    function render() {
      const c = ctx;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = game.bg;
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.setTransform(game.scale, 0, 0, game.scale, 0, 0);
      c.save();
      c.beginPath(); c.rect(0, 0, W, H); c.clip();
      const sh = fx.shakeOffset();
      c.save();
      c.translate(sh.x, sh.y);
      if (game.scene && game.scene.draw) game.scene.draw(c);
      fx.draw(c);
      c.restore();
      if (game.scene && game.scene.drawUI) game.scene.drawUI(c);
      fx.drawOverlay(c, W, H);
      if (game.paused) drawPause(c);
      c.restore();
    }

    function frame(t) {
      global.requestAnimationFrame(frame);
      const now = t / 1000;
      let dt = last === null ? 0 : now - last;
      last = now;
      if (dt > 0.25) dt = 0.25;
      if (!game.paused) {
        acc += dt;
        while (acc >= STEP) { step(STEP); acc -= STEP; }
      }
      render();
    }

    game.start = function () {
      if (started) return;
      started = true;
      game.report('ready', { title: game.title });
      global.requestAnimationFrame(frame);
    };
    return game;
  };
})(typeof window !== 'undefined' ? window : globalThis);
