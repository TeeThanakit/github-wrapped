const STEP = 60 / 102 / 4, SWING = STEP * .16, AHEAD = .3;
const hz = note => 440 * 2 ** ((note - 69) / 12);

// Eight bars in D major: [bass, chord, lead as step, note and length]. The hit lands on bar 6, which is the home chord.
const BARS = [
  [43, [59, 62, 66, 69], [[0, 78, 3], [6, 76, 2], [10, 74, 4]]],
  [45, [57, 61, 64, 66], [[0, 76, 3], [6, 73, 2], [10, 69, 4]]],
  [47, [57, 62, 66, 69], [[0, 74, 3], [6, 76, 2], [8, 78, 2], [12, 81, 4]]],
  [42, [57, 61, 64, 69], [[0, 81, 3], [6, 78, 2], [10, 76, 4]]],
  [43, [59, 62, 67, 69], [[0, 78, 3], [6, 79, 2], [10, 78, 4]]],
  [45, [57, 61, 64, 71], [[0, 76, 3], [6, 78, 2], [10, 76, 4]]],
  [38, [57, 62, 66, 73], [[0, 74, 6], [8, 78, 2], [12, 74, 4]]],
  [40, [59, 62, 67, 69], [[0, 71, 6], [10, 69, 4]]],
];
const HOME = 6;
const LOUDNESS = [.5, .46, .6, .76, .9, 1.05];
const MALLET = { 1: [0, 6, 11], 2: [0, 3, 6, 9, 12], 3: [0, 3, 6, 8, 11, 14], 4: [0, 3, 6, 8, 11, 14], 5: [0, 2, 3, 6, 8, 10, 11, 14] };
const KICK = { 3: [0, 10], 4: [0, 7, 10], 5: [0, 4, 8, 12] };
const BASS = { 2: [[0, 8]], 3: [[0, 5], [6, 3], [10, 4]], 4: [[0, 2], [3, 2], [6, 3], [10, 3]], 5: [[0, 2], [3, 2], [6, 2], [8, 2], [11, 2], [14, 2]] };

function createBand(ctx) {
  const gain = (value, to) => { const g = ctx.createGain(); g.gain.value = value; if (to) g.connect(to); return g; };
  const filter = (type, frequency, to, q = .7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q; f.connect(to); return f; };
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const noiseBuffer = (seconds, channels, shape) => {
    const length = Math.round(ctx.sampleRate * seconds), buffer = ctx.createBuffer(channels, length, ctx.sampleRate);
    for (let c = 0; c < channels; c++) { const data = buffer.getChannelData(c); for (let i = 0; i < length; i++) data[i] = (random() * 2 - 1) * shape(i / length); }
    return buffer;
  };

  const volume = gain(0, ctx.destination), level = gain(LOUDNESS[0], volume), squeeze = ctx.createDynamicsCompressor();
  for (const [name, value] of Object.entries({ threshold: -20, knee: 12, ratio: 4, attack: .004, release: .18 })) squeeze[name].value = value;
  squeeze.connect(level);
  const mix = gain(1, squeeze), room = ctx.createConvolver(), space = gain(1, room);
  room.buffer = noiseBuffer(1.7, 2, x => (1 - x) ** 3.2);
  room.connect(gain(.2, mix));
  const hiss = noiseBuffer(2, 1, () => 1);

  const envelope = (t, attack, peak, decay, to) => {
    const g = gain(0, to);
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(.0001, t + attack + decay);
    return g;
  };
  const tone = (type, frequency, t, length, to, detune = 0) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(frequency, t);
    o.detune.value = detune;
    o.connect(to);
    o.start(t);
    o.stop(t + length + .05);
    return o;
  };
  const noise = (t, length, to) => {
    const s = ctx.createBufferSource();
    s.buffer = hiss;
    s.loop = true;
    s.connect(to);
    s.start(t);
    s.stop(t + length + .05);
  };

  const mallet = (t, note, v = 1, to = mix) => {
    const body = envelope(t, .004, .13 * v, .42, to), knock = envelope(t, .002, .05 * v, .07, to);
    if (to === mix) body.connect(space);
    tone('sine', hz(note), t, .43, body);
    tone('sine', hz(note) * 3.93, t, .08, knock);
  };
  const lead = (t, note, length, v = 1) => {
    const out = envelope(t, .012, .05 * v, length + .12, mix);
    out.connect(space);
    tone('square', hz(note), t, length + .14, filter('lowpass', 1900, out));
  };
  const bass = (t, note, length) => {
    const out = envelope(t, .008, .24, length, mix);
    tone('triangle', hz(note), t, length, filter('lowpass', 620, out));
    tone('sine', hz(note), t, length, out);
  };
  const pad = (t, notes, length, bright, v = 1, to = mix) => {
    const out = gain(0, to);
    if (to === mix) out.connect(space);
    out.gain.setValueAtTime(.0001, t);
    out.gain.linearRampToValueAtTime(.034 * v, t + .5);
    out.gain.setValueAtTime(.034 * v, t + length - .2);
    out.gain.linearRampToValueAtTime(0, t + length + .7);
    const soft = filter('lowpass', bright, out);
    notes.forEach((note, i) => { tone('triangle', hz(note), t, length + .7, soft, i % 2 ? 6 : -6); tone('sawtooth', hz(note), t, length + .7, gain(.3, soft), i % 2 ? -9 : 9); });
  };
  const kick = (t, v = 1, length = .26, to = mix) => {
    const o = tone('sine', 118, t, length, envelope(t, .003, .52 * v, length, to));
    o.frequency.exponentialRampToValueAtTime(44, t + .09);
  };
  const rim = t => {
    noise(t, .1, filter('bandpass', 1900, envelope(t, .001, .3, .09, mix), 1.4));
    tone('triangle', 390, t, .07, envelope(t, .001, .1, .06, mix));
  };
  const shaker = (t, v) => noise(t, .07, filter('highpass', 6200, envelope(t, .008, .075 * v, .05, mix)));
  const stab = (t, notes) => {
    const soft = filter('lowpass', 1500, envelope(t, .004, .05, .13, mix));
    notes.slice(1).forEach(note => tone('square', hz(note), t, .14, soft));
  };

  function playStep(index, at, energy) {
    const i = index % 16, [root, chord, phrase] = BARS[Math.floor(index / 16) % 8], t = at + (i % 2 ? SWING : 0);
    if (i === 0) pad(t, chord, 16 * STEP, 500 + energy * 260);
    if (MALLET[energy].includes(i)) mallet(t, chord[(i * 2 + index / 16 | 0) % 4] + 12, i % 8 ? .6 : .9);
    if (energy === 5 && i % 4 === 2) mallet(t, chord[i / 2 % 4 | 0] + 24, .35);
    BASS[energy]?.forEach(([from, length]) => { if (i === from) bass(t, root, length * STEP * .92); });
    if (KICK[energy]?.includes(i)) kick(t);
    if (energy >= 4 && (i === 4 || i === 12)) rim(t);
    if (energy >= 3 && (i % 2 === 0 || energy === 5)) shaker(t, i % 4 === 2 ? 1 : .5);
    if (energy >= 4) phrase.forEach(([from, note, length]) => { if (i === from) lead(t, note, length * STEP); });
    if (energy === 5 && i % 4 === 2) stab(t, chord);
  }

  function hit(t, to) {
    kick(t, 1.15, .9, to);
    pad(t, [50, 57, 62, 66, 69], 2, 2400, 1.5, to);
    noise(t, 1.5, filter('highpass', 3200, envelope(t, .003, .1, 1.4, to)));
    [74, 78, 81, 86, 90].forEach((note, i) => mallet(t + i * STEP / 2, note, 1, to));
  }

  const state = { energy: 0, step: 0, at: 0, hitAt: Infinity, cue: null };
  const cancelCue = t => {
    state.cue?.gain.setTargetAtTime(0, t, .03);
    Object.assign(state, { cue: null, hitAt: Infinity });
  };
  const setEnergy = (t, energy, speed) => {
    state.energy = energy;
    level.gain.setTargetAtTime(LOUDNESS[energy], t, speed);
  };
  return {
    state,
    scene(t, energy) { cancelCue(t); setEnergy(t, energy, .5); },
    rise(t, seconds) {
      cancelCue(t);
      const to = state.cue = gain(1, mix), end = t + seconds, swell = gain(0, to);
      to.connect(space);
      swell.gain.setValueAtTime(.0001, t);
      swell.gain.exponentialRampToValueAtTime(.16, end - .04);
      swell.gain.linearRampToValueAtTime(0, end + .02);
      const sweep = filter('bandpass', 380, swell, 1.6);
      sweep.frequency.setValueAtTime(380, t);
      sweep.frequency.exponentialRampToValueAtTime(5200, end);
      noise(t, seconds, sweep);
      pad(t, [45, 57, 62, 64], Math.max(.8, seconds - .5), 900, 1.4, to);
      for (let i = 0; i < 18; i++) mallet(t + seconds * (1 - (1 - i / 18) ** 1.7) * .98, [69, 74, 76, 81][i % 4], .25 + i * .03, to);
      setEnergy(t, 5, seconds / 2);
      state.hitAt = end;
    },
    run(now, until) {
      const late = state.hitAt === Infinity ? Math.ceil((now - state.at) / STEP) : 0;
      if (late > 0) { state.step += late; state.at += late * STEP; }
      while (state.at < until) {
        if (state.hitAt !== Infinity) {
          if (state.hitAt >= until) return;
          hit(state.hitAt, state.cue);
          Object.assign(state, { at: state.hitAt, step: HOME * 16, hitAt: Infinity });
        }
        if (state.energy) playStep(state.step, state.at, state.energy);
        state.step++;
        state.at += STEP;
      }
    },
    fade(t, to) { volume.gain.cancelScheduledValues(t); volume.gain.setTargetAtTime(to, t, .09); },
    tap(t) { mallet(t, 81, .35); },
    right(t) { [74, 78, 81, 86].forEach((note, i) => mallet(t + i * .075, note, .8)); },
    wrong(t) { [66, 62].forEach((note, i) => mallet(t + i * .16, note, .8)); },
    sparkle(t) { [78, 81, 85, 86, 90, 93].forEach((note, i) => mallet(t + i * .07, note, .55)); },
  };
}

function createMusic(Ctor) {
  let ctx, band, timer, sleep, playing = false, energy = 0;
  const music = { available: Boolean(Ctor) };
  const start = () => {
    try {
      ctx = new Ctor();
      band = createBand(ctx);
      band.scene(ctx.currentTime, energy);
      band.state.at = ctx.currentTime + .06;
    } catch { music.available = false; }
  };
  const pump = () => band.run(ctx.currentTime, ctx.currentTime + AHEAD);
  const cue = name => () => { if (playing) band[name](ctx.currentTime + .01); };

  return Object.assign(music, {
    play(on) {
      if (on === playing || !music.available) return;
      if (on && !ctx) start();
      if (!music.available) return;
      playing = on;
      clearTimeout(sleep);
      if (on) {
        Promise.resolve(ctx.resume()).catch(() => {});
        band.fade(ctx.currentTime, 1);
        clearInterval(timer);
        timer = setInterval(pump, 40);
        pump();
        return;
      }
      if (!band) return;
      band.scene(ctx.currentTime, band.state.energy);
      band.fade(ctx.currentTime, 0);
      sleep = setTimeout(() => { clearInterval(timer); Promise.resolve(ctx.suspend()).catch(() => {}); }, 600);
    },
    scene(value) { energy = value; band?.scene(ctx.currentTime, value); },
    rise(seconds) { energy = 5; if (playing) band.rise(ctx.currentTime + .02, seconds - .02); },
    tap: cue('tap'), right: cue('right'), wrong: cue('wrong'), sparkle: cue('sparkle'),
  });
}
