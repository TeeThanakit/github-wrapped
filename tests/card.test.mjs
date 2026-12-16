import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './browser.mjs';
import { account, busy, hiddenBusy, hiddenQuiet, hiddenReviewer, quiet, minimum } from './fixtures.mjs';

const { drawCard, derive } = load(['slides.js', 'card.js'], 'drawCard,derive');
const LAYOUTS = [0, 1, 2], SAFE_TOP = 250, SAFE_BOTTOM = 1670;

function draw(story, layout) {
  const texts = [], boxes = [];
  const size = font => Number(font.match(/([\d.]+)px/)[1]);
  const ctx = {
    font: '10px x', fillStyle: '', beginPath() {}, fill() {}, fillRect() {},
    roundRect: (x, y, w, h) => boxes.push([x, y, w, h]),
    measureText(s) { return { width: s.length * size(this.font) * .6 }; },
    fillText(s, x, y) { texts.push({ s, x, y, size: size(this.font), right: x + s.length * size(this.font) * .6 }); },
  };
  const label = drawCard(ctx, derive(story), layout);
  return { texts, boxes, label, all: texts.map(t => t.s).join('\n') };
}
const valueOf = ({ texts }, label) => {
  const at = texts.find(t => t.s === label);
  return texts.filter(t => t.x === at.x && t.y < at.y).sort((a, b) => b.y - a.y)[0].s;
};

test('never shows repository or teammate names', () => {
  for (const story of [busy, minimum, hiddenBusy]) for (const layout of LAYOUTS) {
    const { all, label } = draw(story, layout);
    for (const r of story.repos) for (const word of r.n.split('/').filter(w => w.length > 3)) assert.ok(!(all + label).includes(word), word);
    assert.ok(!(all + label).includes(story.mate.login));
  }
});

test('shows the main facts and the notice', () => {
  for (const layout of LAYOUTS) {
    const { all } = draw(busy, layout);
    assert.ok(all.includes(busy.login));
    assert.ok(all.includes('Unofficial. Not affiliated with GitHub.'));
    assert.doesNotMatch(all, /NaN|undefined|null/);
  }
});

test('shows the correct total, streak and busiest month', () => {
  const days = [...Array(40).fill(3), 0, ...Array(60).fill(20), 0, ...Array(5).fill(1)], story = account(quiet, { days });
  const card = draw(story, 0);
  assert.equal(valueOf(card, 'contributions'), '1,325');
  assert.equal(valueOf(card, 'longest streak'), '60 days');
  assert.equal(valueOf(card, 'busiest month'), 'March');
  assert.equal(draw(story, 1).texts.filter(t => t.s === '1,325').length, 1);
  assert.match(draw(story, 2).all, /1,325 contributions\. 60-day streak\./);
});

test('the description has the same facts as the picture', () => {
  for (const layout of LAYOUTS) {
    const { texts, label } = draw(busy, layout);
    for (const { s } of texts) assert.ok(label.includes(s.replace(/\.$/, '')), s);
  }
  assert.match(draw(busy, 0).label, /\. 25 days longest streak\. /);
});

test('does not invent a commit hour', () => {
  assert.ok(!draw({ ...quiet, commits: 0, hours: Array(24).fill(0) }, 0).all.includes('commit hour'));
  assert.ok(draw({ ...minimum, prs: quiet.prs, reviews: quiet.reviews }, 0).all.includes('09:00'));
});

test('all text is in the area that other apps do not cover', () => {
  for (const story of [busy, quiet, minimum, hiddenBusy, hiddenQuiet, hiddenReviewer]) for (const layout of LAYOUTS) {
    const { texts, boxes } = draw(story, layout);
    for (const t of texts) {
      assert.ok(t.y - t.size * .75 >= SAFE_TOP && t.y <= SAFE_BOTTOM, `${t.s} ${t.y}`);
      assert.ok(t.right <= 1081, `${t.s} ${t.right}`);
    }
    for (const [x, y, w, h] of boxes) assert.ok(x + w > 0 && x < 1080 && y + h > 0 && y < 1920);
  }
});

test('few facts fill the same space as many', () => {
  for (const layout of [0, 1]) {
    const lowest = story => Math.max(...draw(story, layout).texts.filter(t => !t.s.startsWith('Unofficial')).map(t => t.y));
    assert.ok(Math.abs(lowest(quiet) - lowest(busy)) < 60, `${lowest(quiet)} ${lowest(busy)}`);
  }
});

test('a calendar with only public work gives no fact on the card', () => {
  for (const story of [hiddenBusy, hiddenQuiet, hiddenReviewer]) for (const layout of LAYOUTS) {
    const { all, label } = draw(story, layout);
    assert.doesNotMatch(all + label, /contribution|streak|busiest|active day|alendar|NaN|undefined|Infinity/);
    assert.equal(all.includes(`${hiddenBusy.commits.toLocaleString('en-US')}`), story === hiddenBusy);
  }
});

test('without a calendar the card still has a full set of facts', () => {
  const card = draw(hiddenBusy, 0);
  assert.equal(valueOf(card, 'pull requests merged'), '774');
  assert.equal(valueOf(card, 'repositories'), '9');
  assert.match(card.all, /Commits by hour/);
  assert.match(draw(hiddenBusy, 1).all, /commits in 9 repositories/);
  assert.match(draw(hiddenBusy, 2).all, /774 pull requests merged\. Mostly Rust\./);
  assert.match(draw(hiddenReviewer, 1).all, /pull requests reviewed\n/);
  for (const layout of LAYOUTS) for (const { s } of draw(hiddenBusy, layout).texts.filter(t => !/^\d\d:00$/.test(t.s))) assert.ok(draw(hiddenBusy, layout).label.includes(s.replace(/\.$/, '')), s);
});

test('few facts without a calendar fill the same space', () => {
  for (const layout of [0, 1]) {
    const lowest = story => Math.max(...draw(story, layout).texts.filter(t => !t.s.startsWith('Unofficial')).map(t => t.y));
    for (const story of [hiddenQuiet, hiddenReviewer]) assert.ok(Math.abs(lowest(story) - lowest(hiddenBusy)) < 200, `${lowest(story)} ${lowest(hiddenBusy)}`);
  }
});
