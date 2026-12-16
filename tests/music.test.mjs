import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './browser.mjs';

const param = () => ({ value: 0, events: [], ...Object.fromEntries(['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues'].map(name => [name, function (...args) { assert.ok(args.every(Number.isFinite), name); this.events.push([name, ...args]); }])) });

function fakeAudio() {
  const log = { sources: [], outputs: [], calls: [] };
  const node = () => new Proxy({ params: {}, connect: to => to, disconnect() {} }, {
    get: (t, key) => key in t ? t[key] : /^(gain|frequency|detune|Q|threshold|ratio|attack|release|knee|delayTime)$/.test(key) ? t.params[key] ??= param() : undefined,
  });
  const source = () => {
    const s = node(), record = { start: null, stop: null };
    log.sources.push(record);
    return Object.assign(s, { start: t => { record.start = t; }, stop: t => { record.stop = t; } });
  };
  class Context {
    constructor() { Object.assign(this, { currentTime: 0, sampleRate: 1000, destination: node(), state: 'suspended' }); log.ctx = this; }
    createGain() { const g = node(); log.outputs.push(g); return g; }
    createOscillator() { return source(); }
    createBufferSource() { return source(); }
    createBuffer(channels, length) { const data = Array.from({ length: channels }, () => new Float32Array(length)); return { getChannelData: c => data[c] }; }
    resume() { log.calls.push('resume'); return Promise.resolve(); }
    suspend() { log.calls.push('suspend'); return Promise.resolve(); }
  }
  for (const name of ['createBiquadFilter', 'createDynamicsCompressor', 'createConvolver', 'createDelay']) Context.prototype[name] = node;
  return { Context, log };
}

function open(Ctor) {
  const timers = [], intervals = new Set();
  const { createMusic } = load(['music.js'], 'createMusic', {
    setTimeout: f => timers.push(f), clearTimeout: id => { if (id) timers[id - 1] = null; },
    setInterval: f => { intervals.add(f); return f; }, clearInterval: f => intervals.delete(f),
  });
  const music = createMusic(Ctor);
  return { music, timers, intervals, flush: () => timers.splice(0).forEach(f => f?.()) };
}
function play(t, log, seconds) {
  for (let i = 0; i < seconds * 20; i++) {
    log.ctx.currentTime += .05;
    t.intervals.forEach(f => f());
  }
}

test('the story works without Web Audio', () => {
  class Broken { constructor() { throw new Error('no audio device'); } }
  for (const Ctor of [undefined, Broken]) {
    const { music } = open(Ctor);
    music.play(true);
    for (const name of ['tap', 'right', 'wrong', 'sparkle']) music[name]();
    music.scene(3);
    music.rise(2);
    music.play(false);
    assert.equal(music.available, false);
  }
});

test('no sound starts before it is allowed', () => {
  const { Context, log } = fakeAudio(), { music, intervals } = open(Context);
  music.scene(4);
  music.tap();
  assert.equal(log.ctx, undefined);
  assert.equal(intervals.size, 0);
});

test('every sound that starts also stops', () => {
  const { Context, log } = fakeAudio(), t = open(Context);
  t.music.play(true);
  for (const energy of [0, 1, 2, 3, 4, 5]) { t.music.scene(energy); play(t, log, 10); }
  t.music.rise(2);
  play(t, log, 5);
  for (const name of ['tap', 'right', 'wrong', 'sparkle']) t.music[name]();
  assert.ok(log.sources.length > 500);
  for (const s of log.sources) assert.ok(s.start >= 0 && s.stop > s.start && s.stop - s.start < 8);
});

test('more energy means more sounds, and zero energy means none', () => {
  const counts = [0, 1, 2, 3, 4, 5].map(energy => {
    const { Context, log } = fakeAudio(), t = open(Context);
    t.music.scene(energy);
    t.music.play(true);
    play(t, log, 10);
    return log.sources.length;
  });
  assert.equal(counts[0], 0);
  for (let i = 1; i < counts.length; i++) assert.ok(counts[i] > counts[i - 1], counts.join(' '));
});

test('stopping fades out before it suspends, and starting again cancels that', () => {
  const { Context, log } = fakeAudio(), t = open(Context);
  t.music.play(true);
  t.music.play(false);
  assert.ok(!log.calls.includes('suspend'));
  t.music.play(true);
  t.flush();
  assert.ok(!log.calls.includes('suspend'));
  t.music.play(false);
  t.flush();
  assert.equal(log.calls.at(-1), 'suspend');
  assert.equal(t.intervals.size, 0);
});

test('a busy computer or an early exit does not cause a burst of old notes', () => {
  const { Context, log } = fakeAudio(), t = open(Context);
  t.music.scene(5);
  t.music.play(true);
  log.ctx.currentTime += 5;
  play(t, log, .1);
  t.music.rise(3);
  play(t, log, 2.8);
  t.music.scene(5);
  const before = log.sources.length;
  play(t, log, .1);
  assert.ok(log.sources.slice(before).every(s => s.start >= log.ctx.currentTime - .2));
});

test('a hit comes exactly at the end of the rise, unless the slide changes first', () => {
  const run = leave => {
    const { Context, log } = fakeAudio(), t = open(Context);
    t.music.play(true);
    play(t, log, 1);
    const from = log.ctx.currentTime;
    t.music.rise(2);
    if (leave) { play(t, log, .5); t.music.scene(0); }
    play(t, log, 4);
    return log.sources.filter(s => Math.abs(s.start - from - 2) < .001).length;
  };
  assert.ok(run(false) >= 4);
  assert.equal(run(true), 0);
});
