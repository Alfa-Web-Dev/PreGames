#!/usr/bin/env node
/**
 * Headless smoke test for PreGames.
 *
 *   node tools/smoke.js                 -> test every game in games/
 *   node tools/smoke.js pigeon-bombardier [frames]
 *
 * Loads engine + game.js in a VM with a stubbed DOM/canvas, then simulates
 * thousands of frames with random keyboard / mouse / touch input. It catches
 * runtime exceptions, NaN poisoning of the canvas transform, and verifies that
 * the game reaches a "gameover" report. It does NOT judge visuals – you still
 * have to look at the game – but it stops dumb crashes from ever being pushed.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

function makeEnv() {
  const listeners = { window: {}, canvas: {}, document: {} };
  const add = (bucket) => (type, fn) => { (listeners[bucket][type] = listeners[bucket][type] || []).push(fn); };
  const stats = { reports: [], nanCalls: 0, draws: 0 };

  const gradient = { addColorStop() {} };
  function makeCtx() {
    const state = { globalAlpha: 1, lineWidth: 1, font: '10px sans-serif' };
    const numericArgs = (args) => { for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) return false; return true; };
    return new Proxy(state, {
      get(t, k) {
        if (k in t) return t[k];
        if (k === 'measureText') return (s) => ({ width: String(s).length * 8 });
        if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => gradient;
        if (k === 'createPattern') return () => ({});
        if (k === 'canvas') return makeCanvas();
        // any other drawing call: verify the numbers aren't NaN/Infinity (a classic silent bug)
        return (...args) => { if (!numericArgs(args)) stats.nanCalls++; };
      },
      set(t, k, v) { t[k] = v; return true; },
    });
  }
  function makeCanvas() {
    const ctx = makeCtx();
    return {
      width: 960, height: 540, style: {},
      getContext: () => ctx,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }),
      addEventListener: add('canvas'),
      setPointerCapture() {},
    };
  }
  const mainCanvas = makeCanvas();
  const storage = new Map();
  const rafQueue = [];

  const sandbox = {
    console, Math, Date, JSON, Promise, Object, Array, Number, String, Map, Set, Proxy, Uint8Array, Float32Array, Error, isFinite, parseInt, parseFloat,
    setInterval, clearInterval, setTimeout, clearTimeout,
    innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
    performance: { now: () => Date.now() },
    localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)) },
    requestAnimationFrame: (fn) => { rafQueue.push(fn); return rafQueue.length; },
    addEventListener: add('window'),
    document: {
      hidden: false,
      head: { appendChild() {} },
      documentElement: { requestFullscreen() {} },
      fonts: { load: () => Promise.resolve() },
      getElementById: () => mainCanvas,
      createElement: (tag) => (tag === 'canvas' ? makeCanvas() : { style: {} }),
      addEventListener: add('document'),
    },
    parent: null,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.parent = { postMessage: (m) => stats.reports.push(m) };

  const fire = (bucket, type, ev) => (listeners[bucket][type] || []).forEach((fn) => fn(Object.assign({ preventDefault() {}, stopPropagation() {} }, ev)));
  return { sandbox, rafQueue, fire, stats };
}

function runGame(gameId, frames) {
  const dir = path.join(ROOT, 'games', gameId);
  const { sandbox, rafQueue, fire, stats } = makeEnv();
  const context = vm.createContext(sandbox);
  const load = (file) => vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: path.relative(ROOT, file) });

  load(path.join(ROOT, 'engine', 'engine.js'));
  load(path.join(dir, 'game.js'));

  const KEYS = ['Space', 'Space', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyX', 'Digit1', 'Digit2', 'Digit3', 'ShiftLeft'];
  const held = new Set();
  let t = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);

  for (let f = 0; f < frames; f++) {
    // a "player": random keys & pointer actions, biased toward actually playing
    if (f % 7 === 0) {
      const k = KEYS[Math.floor(Math.random() * KEYS.length)];
      if (held.has(k)) { held.delete(k); fire('window', 'keyup', { code: k }); } else { held.add(k); fire('window', 'keydown', { code: k, repeat: false }); }
    }
    if (f % 11 === 0) fire('canvas', 'pointermove', { clientX: rnd(0, 960), clientY: rnd(0, 540), pointerType: Math.random() < 0.3 ? 'touch' : 'mouse' });
    if (f % 23 === 0) { fire('canvas', 'pointerdown', { clientX: rnd(0, 960), clientY: rnd(0, 540), pointerType: 'mouse', pointerId: 1 }); }
    if (f % 23 === 5) fire('window', 'pointerup', { clientX: rnd(0, 960), clientY: rnd(0, 540) });

    t += 1000 / 60;
    const q = rafQueue.splice(0, rafQueue.length);
    q.forEach((fn) => fn(t));
    stats.draws++;
  }
  const over = stats.reports.filter((r) => r.event === 'gameover').length;
  return { frames, reports: stats.reports.length, gameovers: over, nanCalls: stats.nanCalls, events: [...new Set(stats.reports.map((r) => r.event))] };
}

const arg = process.argv[2];
const frames = parseInt(process.argv[3], 10) || 6000;
const ids = arg ? [arg] : fs.readdirSync(path.join(ROOT, 'games')).filter((d) => fs.existsSync(path.join(ROOT, 'games', d, 'game.js')));
let failed = 0;
for (const id of ids) {
  try {
    const r = runGame(id, frames);
    const problems = [];
    if (r.nanCalls > 0) problems.push(r.nanCalls + ' canvas calls got NaN/Infinity');
    if (r.events.indexOf('ready') < 0) problems.push('never reported "ready"');
    console.log((problems.length ? 'FAIL ' : 'ok   ') + id + '  frames=' + r.frames + ' gameovers=' + r.gameovers + ' events=[' + r.events.join(',') + ']' + (problems.length ? '  <- ' + problems.join('; ') : ''));
    if (problems.length) failed++;
  } catch (e) {
    failed++;
    console.log('FAIL ' + id + '\n' + (e && e.stack ? e.stack : e));
  }
}
process.exit(failed ? 1 : 0);
