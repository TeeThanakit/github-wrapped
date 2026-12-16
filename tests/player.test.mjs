import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './browser.mjs';
import { busy, quiet } from './fixtures.mjs';

const FRAME = 50;
const PARTS = { '.opt': /class="opt[^"]*"[^>]*data-hour="(\d+)"/g, '[data-layout]': /data-layout="(\d)"/g, '[data-n]': /data-n="(\d+)"/g, canvas: /<canvas/g, '.save': /class="[^"]*save/g, '.share': /class="[^"]*share/g, '.replay': /class="[^"]*replay/g, '.start': /class="[^"]*start/g, '.skip': /class="[^"]*skip/g };
const canvasContext = new Proxy({}, { get: (_, key) => key === 'measureText' ? () => ({ width: 1 }) : () => {}, set: () => true });

class Element {
  constructor(value) {
    const names = new Set();
    Object.assign(this, { value, names, attrs: {}, found: {}, listeners: {}, dataset: { n: value, hour: value, layout: value }, html: '', hidden: false, disabled: false, style: { setProperty() {} } });
    this.classList = { add: (...c) => c.forEach(x => names.add(x)), remove: (...c) => c.forEach(x => names.delete(x)), contains: c => names.has(c), toggle: (c, on) => on ? names.add(c) : names.delete(c) };
  }
  set className(value) { this.names.clear(); value.split(' ').filter(Boolean).forEach(c => this.names.add(c)); }
  get className() { return [...this.names].join(' '); }
  set innerHTML(html) { this.html = html; this.found = {}; }
  get innerHTML() { return this.html; }
  querySelectorAll(selector) { return this.found[selector] ??= [...this.html.matchAll(PARTS[selector])].map(m => new Element(m[1])); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  setAttribute(name, value) { this.attrs[name] = value; }
  addEventListener(type, f) { this.listeners[type] = f; }
  contains(element) { return Object.values(this.found).some(list => list.includes(element)); }
  focus() { this.page.document.activeElement = this; }
  getContext() { return canvasContext; }
  toBlob(done) { done('image'); }
  click() { this.clicked = true; }
  getBoundingClientRect() { return { left: 100, width: 200 }; }
}

function open({ story = busy, hash = '', still = false, historyFails = false, canShare = null, audio = true } = {}) {
  const page = { now: 0, frames: [], timers: [], links: [], hashes: [], shared: [], sounds: [], energy: null, playing: false, listeners: {} };
  const ids = Object.fromEntries(['story', 'main', 'stage', 'front', 'back', 'progress', 'live', 'prev', 'next', 'pause', 'sound'].map(id => [id, Object.assign(new Element(), { page })]));
  ids.story.textContent = JSON.stringify(story);
  ids.progress.children = [];
  Object.defineProperty(ids.progress, 'innerHTML', { set(html) { this.children = [...html.matchAll(/<i>/g)].map(() => ({ firstChild: { style: {} } })); } });
  const document = page.document = { hidden: false, body: new Element(), activeElement: null, getElementById: id => ids[id], createElement: () => { const link = new Element(); page.links.push(link); return link; }, fonts: { load: async () => [] }, addEventListener: (type, f) => { page.listeners[type] = f; } };
  load(['slides.js', 'card.js', 'player.js'], '', {
    document, navigator: canShare ? { canShare: () => true, share: data => { page.shared.push(data); return canShare(); } } : {},
    File: class { constructor(parts, name, options) { Object.assign(this, { parts, name, ...options }); } },
    createMusic: () => ({ available: audio, play: on => { page.playing = on; }, scene: n => { page.energy = n; page.rising = null; }, rise: s => { page.rising = s; }, ...Object.fromEntries(['tap', 'right', 'wrong', 'sparkle'].map(name => [name, () => page.sounds.push(name)])) }),
    matchMedia: () => ({ matches: still }), performance: { now: () => page.now }, requestAnimationFrame: f => page.frames.push(f), scrollTo() {},
    location: { hash }, history: { replaceState: (a, b, to) => { if (historyFails) throw new Error('too many calls'); page.hashes.push(to); } },
    addEventListener: (type, f) => { page.listeners[type] = f; }, URL: { createObjectURL: () => 'blob:1', revokeObjectURL() {} },
    setTimeout: (f, ms) => page.timers.push({ f, at: page.now + ms }), clearTimeout: id => { if (id) page.timers[id - 1].f = () => {}; },
  });
  const onControl = { closest: () => ({}) }, elsewhere = { closest: () => null };
  return Object.defineProperties(page, Object.getOwnPropertyDescriptors({
    ids,
    get front() { return [ids.front, ids.back].find(l => l.classList.contains('front')); },
    get slide() { return Number(page.hashes.at(-1)?.slice(1)); },
    get text() { return page.front.innerHTML; },
    get progress() { return ids.progress.children.map(i => Number(i.firstChild.style.transform.match(/[\d.]+/)[0])); },
    part: selector => page.front.querySelector(selector),
    parts: selector => page.front.querySelectorAll(selector),
    press: (key, { control = false, ...over } = {}) => page.listeners.keydown({ key, target: control ? onControl : elsewhere, preventDefault() {}, ...over }),
    down: () => ids.stage.listeners.pointerdown({ button: 0, target: elsewhere }),
    up: () => ids.stage.listeners.pointerup({}),
    tap: (side, control = false) => ids.stage.listeners.click({ clientX: 100 + 200 * side, target: control ? onControl : elsewhere }),
    run(ms) {
      for (let t = 0; t < ms; t += FRAME) {
        page.now += FRAME;
        page.frames.splice(0).forEach(f => f(page.now));
        page.timers.filter(x => x.at <= page.now).forEach(x => { const f = x.f; x.f = () => {}; x.at = Infinity; f(); });
      }
    },
  }));
}
const started = options => { const page = open(options); const start = page.part('.start'); if (start) start.onclick(); else page.press('p'); return page; };

test('nothing moves on or makes a sound before Start', () => {
  const page = open();
  page.run(60_000);
  assert.equal(page.slide, 1);
  assert.equal(page.playing, false);
  page.tap(.9);
  assert.equal(page.slide, 1);
  page.part('.start').onclick();
  assert.equal(page.slide, 2);
  assert.equal(page.playing, true);
});

test('keys that do not go forward cannot start the story on the cover', () => {
  const page = open();
  for (const key of ['ArrowLeft', 'PageUp', 'Home', 'm', 'p']) page.press(key);
  page.run(10_000);
  assert.deepEqual([page.slide, page.playing], [1, false]);
  page.press(' ');
  assert.deepEqual([page.slide, page.playing], [2, true]);
});

test('the controls are only shown after the cover', () => {
  const page = open();
  assert.ok(page.ids.main.classList.contains('cover'));
  page.part('.start').onclick();
  assert.ok(!page.ids.main.classList.contains('cover'));
});

test('moves on by itself and fills the progress bar', () => {
  const page = started();
  page.run(3000);
  assert.equal(page.slide, 2);
  const [first, second, third] = page.progress;
  assert.equal(first, 1);
  assert.ok(second > .25 && second < .55, String(second));
  assert.equal(third, 0);
  page.run(6500);
  assert.equal(page.slide, 3);
});

test('each slide stays for 6 to 9 seconds', () => {
  const page = started();
  for (let i = 2; i < 8; i++) {
    const from = page.now;
    while (page.slide === i) page.run(FRAME);
    assert.ok(page.now - from >= 6000 && page.now - from <= 9100, `${i} ${page.now - from}`);
  }
});

test('waits for an answer, shows it, then moves on', () => {
  const page = started({ hash: '#8' });
  page.press('ArrowRight');
  page.press('ArrowLeft');
  page.run(60_000);
  assert.equal(page.slide, 8);
  const wrong = page.parts('.opt').find(o => o.dataset.hour !== '23');
  wrong.onclick();
  assert.match(page.text, /Not this time\. It is 23:00\./);
  assert.match(page.ids.live.textContent, /Not this time\. It is 23:00\./);
  assert.deepEqual(page.sounds.filter(s => s !== 'tap'), ['wrong']);
  page.run(1500);
  assert.equal(page.slide, 8);
  page.run(1000);
  assert.equal(page.slide, 9);
  page.press('ArrowLeft');
  assert.match(page.text, /Not this time/);
  assert.equal(page.parts('.opt').every(o => !o.onclick), true);
});

test('a correct answer says so', () => {
  const page = started({ hash: '#8' });
  page.run(1000);
  page.parts('.opt').find(o => o.dataset.hour === '23').onclick();
  assert.match(page.text, /Yes\. 23:00 is your hour\./);
  assert.deepEqual(page.sounds, ['right']);
});

test('options do not react before they are visible, and the question can be skipped', () => {
  const page = started({ hash: '#7' });
  page.press('ArrowRight');
  page.parts('.opt')[0].onclick();
  assert.doesNotMatch(page.text, /Not this time|Yes\./);
  page.part('.skip').onclick();
  assert.equal(page.slide, 9);
});

test('stops at the end, and Replay starts again without the old answer', () => {
  const page = started({ hash: '#8' });
  page.run(1000);
  page.parts('.opt')[0].onclick();
  for (let i = 0; i < 30; i++) page.press('ArrowRight');
  assert.equal(page.slide, 18);
  page.run(60_000);
  assert.equal(page.slide, 18);
  page.part('.replay').onclick();
  assert.equal(page.slide, 2);
  page.press('End');
  page.press('Home');
  for (let i = 0; i < 7; i++) page.press('ArrowRight');
  assert.doesNotMatch(page.text, /Not this time|Yes\./);
});

test('pause stops the story and the sound, shows everything, and play continues', () => {
  const page = started();
  page.run(300);
  page.ids.pause.onclick();
  assert.equal(page.playing, false);
  assert.equal(page.ids.pause.attrs['aria-label'], 'Play');
  assert.ok(page.front.classList.contains('settled'));
  assert.equal(page.part('[data-n]').textContent, '4,917');
  page.run(60_000);
  assert.equal(page.slide, 2);
  page.press('p');
  assert.equal(page.playing, true);
  assert.equal(page.ids.pause.attrs['aria-label'], 'Pause');
  page.run(10_000);
  assert.equal(page.slide, 3);
});

test('a paused story can still be read slide by slide', () => {
  const page = started();
  page.press('P');
  page.press('ArrowRight');
  assert.equal(page.slide, 3);
  assert.ok(page.front.classList.contains('settled'));
  assert.equal(page.playing, false);
});

test('press and hold pauses, and letting go does not change the slide', () => {
  const page = started();
  page.run(1000);
  page.down();
  page.run(400);
  assert.equal(page.playing, false);
  page.run(30_000);
  assert.equal(page.slide, 2);
  page.up();
  page.tap(.9);
  assert.equal(page.slide, 2);
  assert.equal(page.playing, true);
  page.down();
  page.run(100);
  page.up();
  page.tap(.9);
  assert.equal(page.slide, 3);
});

test('a hidden tab pauses the story and the sound', () => {
  const page = started();
  page.document.hidden = true;
  page.listeners.visibilitychange();
  assert.equal(page.playing, false);
  page.run(60_000);
  assert.equal(page.slide, 2);
  page.document.hidden = false;
  page.listeners.visibilitychange();
  assert.equal(page.playing, true);
  page.run(1000);
  assert.equal(page.slide, 2);
});

test('M and the sound button change the sound only', () => {
  const page = started();
  assert.equal(page.ids.sound.attrs['aria-label'], 'Turn sound off');
  page.press('m');
  assert.equal(page.playing, false);
  assert.equal(page.ids.sound.attrs['aria-label'], 'Turn sound on');
  page.run(10_000);
  assert.equal(page.slide, 3);
  page.ids.sound.onclick();
  assert.equal(page.playing, true);
});

test('without Web Audio there is no sound button', () => {
  assert.equal(started({ audio: false }).ids.sound.hidden, true);
  assert.equal(started().ids.sound.hidden, false);
});

test('opening a slide address is silent and paused until the person acts', () => {
  const page = open({ hash: '#5' });
  page.run(30_000);
  assert.equal(page.hashes.at(-1), '#5');
  assert.equal(page.playing, false);
  assert.ok(page.front.classList.contains('settled'));
  assert.equal(page.ids.pause.attrs['aria-label'], 'Play');
  page.ids.pause.onclick();
  assert.equal(page.playing, true);
  page.run(10_000);
  assert.equal(page.slide, 6);
  assert.equal(open({ hash: '#999' }).slide, 18);
  assert.equal(open({ hash: '#x' }).slide, 1);
});

test('keys change the slide and stop at both ends', () => {
  const page = started();
  for (const key of ['ArrowRight', ' ', 'Enter', 'PageDown']) page.press(key);
  assert.equal(page.slide, 6);
  for (const key of ['ArrowLeft', 'PageUp']) page.press(key);
  assert.equal(page.slide, 4);
  page.press('End');
  assert.equal(page.slide, 18);
  assert.deepEqual([page.ids.prev.disabled, page.ids.next.disabled], [false, true]);
  page.press('ArrowRight');
  assert.equal(page.slide, 18);
  page.press('Home');
  assert.equal(page.slide, 1);
  assert.deepEqual([page.ids.prev.disabled, page.ids.next.disabled], [true, false]);
});

test('ignores repeated keys, browser shortcuts, and Space or Enter on a control', () => {
  const page = started();
  page.press('ArrowRight', { repeat: true });
  for (const key of ['altKey', 'ctrlKey', 'metaKey']) page.press('ArrowRight', { [key]: true });
  page.press(' ', { control: true });
  page.press('Enter', { control: true });
  assert.equal(page.slide, 2);
  page.press('ArrowRight', { control: true });
  assert.equal(page.slide, 3);
});

test('a tap goes back on the left and forward on the right, but not on a control', () => {
  const page = started();
  page.tap(.9);
  assert.equal(page.slide, 3);
  page.tap(.1);
  assert.equal(page.slide, 2);
  page.tap(.9, true);
  assert.equal(page.slide, 2);
});

test('a tap on the share slide does not change the slide', () => {
  const page = started();
  page.press('End');
  for (const side of [.1, .9]) page.tap(side);
  assert.equal(page.slide, 18);
});

test('numbers count up, but not with reduced motion', () => {
  const page = started();
  page.run(300);
  assert.notEqual(page.part('[data-n]').textContent, '4,917');
  page.run(1500);
  assert.equal(page.part('[data-n]').textContent, '4,917');
  assert.equal(started({ still: true }).part('[data-n]').textContent, undefined);
});

test('reduced motion does not move on, and sound is off until chosen', () => {
  const page = started({ still: true });
  assert.equal(page.playing, false);
  assert.equal(page.ids.pause.hidden, true);
  page.run(60_000);
  assert.equal(page.slide, 2);
  assert.equal(page.progress[1], 1);
  page.press('m');
  assert.equal(page.playing, true);
  page.press('End');
  page.press('ArrowLeft');
  assert.equal(page.rising, null);
});

test('announces the number of the slide and its final text once', () => {
  const page = started(), said = page.ids.live.textContent;
  assert.match(said, /^Slide 2 of 18\. .*4,917 contributions in 2026/);
  assert.doesNotMatch(said, /\b0\b|<|&/);
  assert.equal(said.split('4,917').length, 2);
  page.run(2000);
  assert.equal(page.ids.live.textContent, said);
});

test('focus stays in the story when the focused button goes away', () => {
  const page = open();
  page.document.activeElement = page.part('.start');
  page.part('.start').onclick();
  assert.equal(page.document.activeElement, page.ids.stage);
  page.document.activeElement = page.ids.next;
  page.press('End');
  assert.equal(page.document.activeElement, page.ids.stage);
});

test('the music grows, rises before the personality, and the last slide sparkles', () => {
  const page = started(), energies = [];
  for (let i = 2; i < 17; i++) { energies.push(page.energy); page.press('ArrowRight'); }
  assert.ok(Math.max(...energies.slice(-6)) > Math.max(...energies.slice(0, 2)));
  assert.equal(page.slide, 17);
  assert.ok(page.rising > 1.5);
  page.press('ArrowRight');
  assert.equal(page.rising, null);
  assert.ok(page.sounds.includes('sparkle'));
});

test('a quiet account gets a complete story', () => {
  const page = started({ story: quiet });
  page.run(30_000);
  assert.equal(page.slide, 4);
});

const settle = () => new Promise(setImmediate);

test('the share card changes layout and saves, also when the address cannot change', async () => {
  const page = open({ hash: '#18', historyFails: true });
  await settle();
  const pressed = () => page.parts('[data-layout]').map(b => b.attrs['aria-pressed']);
  assert.deepEqual(pressed(), ['true', 'false', 'false']);
  page.parts('[data-layout]')[2].onclick();
  assert.deepEqual(pressed(), ['false', 'false', 'true']);
  assert.match(page.part('canvas').attrs['aria-label'], /The Shipper/);
  const save = page.part('.save');
  save.onclick();
  assert.deepEqual([page.links.at(-1).download, page.links.at(-1).clicked], ['github-wrapped-2026-personality.png', true]);
  assert.equal(save.textContent, 'Saved');
  assert.equal(page.ids.live.textContent, 'Image saved.');
  page.run(2100);
  assert.equal(save.textContent, 'Save image');
});

test('shares the image file only where the browser can', async () => {
  const none = open({ hash: '#18' });
  await settle();
  assert.equal(none.part('.share').hidden, true);
  const page = open({ hash: '#18', canShare: async () => { throw new Error('cancelled'); } });
  await settle();
  assert.equal(page.part('.share').hidden, false);
  page.part('.share').onclick();
  await settle();
  assert.equal(page.shared[0].files[0].name, 'github-wrapped-2026-calendar.png');
});

test('Start plays again after a pause on the cover, where the controls stay visible', () => {
  const page = started();
  page.press('p');
  page.press('Home');
  assert.equal(page.slide, 1);
  assert.equal(page.ids.main.classList.contains('cover'), false);
  page.part('.start').onclick();
  assert.deepEqual([page.slide, page.playing], [2, true]);
  page.run(10_000);
  assert.equal(page.slide, 3);
});

test('a long press on a paused story does not change the slide', () => {
  const page = started();
  page.press('p');
  page.down();
  page.run(700);
  page.up();
  page.tap(.9);
  assert.equal(page.slide, 2);
  page.down();
  page.run(100);
  page.up();
  page.tap(.9);
  assert.equal(page.slide, 3);
});
