import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './browser.mjs';
import { account, busy, hiddenBusy, hiddenQuiet, hiddenReviewer, quiet, minimum } from './fixtures.mjs';

const { SLIDES, derive, render, shownSlides, ink, contrast, facts, spoken } = load(['slides.js'], 'SLIDES,derive,render,shownSlides,ink,contrast,facts,spoken');
const ids = story => [...shownSlides(derive(story))].map(s => s.id);
const withText = html => `${spoken(html)}\n${html}`;
const markup = (id, base, over) => render(SLIDES.find(s => s.id === id), derive(account(base, over)));
const slide = (...args) => withText(markup(...args));
const pageOf = story => { const d = derive(story); return [...shownSlides(d)].map(s => withText(render(s, d))).join('\n'); };

test('shows each slide when its rule is met', () => {
  assert.equal(SLIDES.length, 19);
  assert.equal(ids(busy).length, 18);
  assert.equal(ids(minimum).length, 18);
});

test('a quiet account gets a short story', () => {
  assert.deepEqual(ids(quiet), ['Cover', 'Total contributions', 'Personality', 'Share card']);
});

test('leaves a slide out just below its rule', () => {
  const less = {
    'Compared with last year': { last: { total: 9, streak: 1, active: 9 } }, 'Private and public': { priv: 0 },
    Question: { commits: 19 }, 'Commit clock': { commits: 19 }, 'Top repositories': { repoCount: 1 }, Languages: { langs: [] },
    'Features and fixes': { types: { feat: 10, fix: 9, labelled: 20 } }, 'Work with AI': { ai: { n: 4, tools: [] } },
    'Pull requests': { prs: { ...minimum.prs, opened: 2 } }, Reviews: { reviews: { n: 2, people: [2] } }, 'Closest teammate': { mate: { login: 'pat', you: 9, them: 2 } },
    'Longest streak': { days: [5, 5, ...Array.from({ length: 300 }, (_, i) => i % 2)] }, 'Biggest day': { days: Array.from({ length: 349 }, (_, i) => i < 3 ? 4 : i % 2) },
    'Two halves': { days: Array(181).fill(1) },
  };
  for (const [id, change] of Object.entries(less)) assert.ok(!ids(account(minimum, change)).includes(id), id);
});

test('has no broken values', () => {
  for (const story of [busy, quiet, minimum, hiddenBusy, hiddenQuiet, hiddenReviewer]) assert.doesNotMatch(pageOf(story), /NaN|undefined|null|Infinity/);
});

test('escapes names from GitHub', () => {
  const bad = '<img src=x onerror=alert(1)>';
  const d = derive({ ...busy, login: bad, repos: [{ n: `o/${bad}`, c: 9, priv: false }], langs: [{ n: bad, color: '#000000', c: 1 }], ai: { n: 9, tools: [[bad, 9]] }, mate: { login: bad, you: 5, them: 5 } });
  const html = shownSlides(d).map(s => render(s, d)).join('');
  assert.ok(!html.includes('<img'));
});

test('a year that is not complete says so', () => {
  assert.match(pageOf(busy), /2026 so far/);
  assert.doesNotMatch(pageOf({ ...busy, complete: true }), /so far/);
});

test('a long streak shows months, a short streak shows numbers', () => {
  const streak = days => slide('Longest streak', minimum, { days });
  assert.match(streak(Array(42).fill(7)), /Each number is/);
  const year = streak(Array(365).fill(7));
  assert.match(year, /Darker squares are busier days/);
  for (const month of ['Jan', 'Jun', 'Dec']) assert.ok(year.includes(`>${month}<`), month);
  assert.equal(year.match(/M\d\.09/g).length, 365);
});

test('the text is true for small, equal and incomplete numbers', () => {
  const flat = (n, days = 349) => Array(days).fill(n);
  assert.match(slide('Total contributions', minimum, { days: [1] }), / 1 contribution in 2026/);
  assert.match(slide('Compared with last year', minimum, { last: { total: 9000, streak: 1, active: 9 } }), /2026 so far, next to all of 2025/);
  assert.match(slide('Compared with last year', minimum, { complete: true, last: { total: 9000, streak: 1, active: 9 } }), /A quieter year/);
  assert.match(slide('Two halves', minimum, { days: flat(3, 183) }), /Your year so far.*July to December so far/s);
  assert.match(slide('Two halves', minimum, { days: [...flat(1, 181), ...flat(9, 10)], complete: true }), /You started the year fast/);
  assert.doesNotMatch(slide('Two halves', minimum, { days: [...flat(10, 181), ...flat(8, 184)] }), /dark square/);
  assert.match(slide('Two halves', minimum, { days: [...flat(10, 181), ...flat(2, 184)] }), /dark square/);
  assert.match(slide('Private and public', minimum, { days: flat(8), priv: 2791 }), /Over 99% of your work was private.*#8dd6ff.*2,791 private contributions.*1 public contribution</s);
  assert.match(slide('Private and public', minimum, { days: flat(8), priv: 1 }), /Under 1% of your work was private.*#56d364.*1 private contribution<.*2,791 public contributions/s);
  assert.match(slide('Languages', minimum, { commits: 120 }), /67% of your commits were in mainly Go/);
  assert.match(slide('Languages', minimum, {}), /All your commits/);
  assert.match(slide('Features and fixes', minimum, {}), /equal numbers/);
  assert.match(slide('Work with AI', minimum, { commits: 3000 }), /#5b21c9.*Under 1 of every 100 commits name an/s);
  assert.match(slide('Work with AI', minimum, { commits: 500 }), /1 of every 100 commits names an/);
  assert.match(slide('Pull requests', minimum, { prs: { opened: 3, merged: 1, open: 2, best: null } }), /pull requests was merged/);
});

test('does not use data that could not be read', () => {
  const reviewer = { reviews: { n: 40, people: [40] } };
  assert.equal(derive({ ...quiet, ...reviewer, missing: ['pull requests'] }).persona.name, 'The Contributor');
  assert.equal(derive({ ...quiet, missing: ['commits'] }).persona.name, 'The Contributor');
  assert.equal(derive({ ...quiet, missing: ['reviews'] }).persona.name, 'The Starter');
  assert.doesNotMatch(pageOf({ ...quiet, complete: true, year: 2025 }), /this year/);
});

const personaOf = over => derive(account(quiet, over)).persona;
const night = (n, all) => ({ commits: all, hours: Array.from({ length: 24 }, (_, h) => h === 23 ? n : h === 12 ? all - n : 0) });
const prs = (opened, merged) => ({ prs: { opened, merged, open: 0, best: null } });

test('each personality starts exactly at its minimum', () => {
  const cases = [
    ['The Reviewer', { reviews: { n: 20, people: [20] }, ...prs(19, 0) }, { reviews: { n: 19, people: [19] }, ...prs(18, 0) }],
    ['The Reviewer', { reviews: { n: 21, people: [21] }, ...prs(20, 0) }, { reviews: { n: 21, people: [21] }, ...prs(21, 0) }],
    ['The Fixer', { types: { feat: 19, fix: 20, labelled: 39 } }, { types: { feat: 18, fix: 19, labelled: 37 } }],
    ['The Night Owl', night(9, 20), night(8, 20)],
    ['The Night Owl', night(9, 20), night(19, 19)],
    ['The Shipper', prs(60, 50), prs(60, 49)],
    ['The Steady One', { days: Array(14).fill(1) }, { days: Array(13).fill(1) }],
    ['The Builder', { types: { feat: 20, fix: 20, labelled: 40 } }, { types: { feat: 19, fix: 19, labelled: 38 } }],
  ];
  for (const [name, enough, less] of cases) {
    assert.equal(personaOf(enough).name, name);
    assert.equal(personaOf(less).name, 'The Starter', name);
  }
});

test('labels count for a personality only when enough commits have them', () => {
  for (const types of [{ feat: 0, fix: 30, labelled: 30 }, { feat: 30, fix: 0, labelled: 30 }]) {
    assert.notEqual(personaOf({ commits: 120, types }).name, 'The Starter');
    assert.equal(personaOf({ commits: 121, types }).name, 'The Starter');
  }
});

test('one kind of work cannot hide a much stronger one', () => {
  assert.equal(personaOf({ types: { feat: 0, fix: 30, labelled: 30 }, days: Array(300).fill(1) }).name, 'The Steady One');
  assert.equal(personaOf({ types: { feat: 1, fix: 30, labelled: 31 }, days: Array(20).fill(1) }).name, 'The Fixer');
});

test('does not say that the person merged every pull request', () => {
  assert.match(personaOf(prs(60, 50)).why, /50 of your 60 pull requests were merged/);
  assert.doesNotMatch(pageOf(busy), /[Yy]ou merged/);
});

test('names the correct biggest day and busiest month', () => {
  const days = Array(349).fill(1);
  days[58] = 40;
  days[59] = 41;
  days[100] = 41;
  assert.match(slide('Biggest day', quiet, { days }), /1 March was your biggest day/);
  const april = Array.from({ length: 349 }, (_, i) => i >= 90 && i < 120 ? 3 : 1);
  assert.match(slide('Total contributions', quiet, { days: april }), /April was your busiest month, with 90/);
  assert.ok(facts(derive(account(quiet, { days: april }))).some(([value, label]) => value === 'April' && label === 'busiest month'));
});

test('shows the top repositories in order', () => {
  const html = slide('Top repositories', busy), at = busy.repos.map(r => html.indexOf(r.n.split('/')[1]));
  assert.ok(at.every(i => i > 0));
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
});

test('escapes a language name in every band', () => {
  const langs = Array.from({ length: 5 }, (_, i) => ({ n: `<b id=x${i}>`, color: '#336699', c: 10 - i }));
  const html = markup('Languages', busy, { langs });
  assert.ok(!html.includes('<b id'));
  for (let i = 0; i < 5; i++) assert.ok(html.includes(`&lt;b id=x${i}&gt;`), String(i));
});

test('text on any colour has a contrast of at least 4.5', () => {
  for (let r = 0; r < 256; r += 15) for (let g = 0; g < 256; g += 15) for (let b = 0; b < 256; b += 15) {
    const color = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
    assert.ok(contrast(color, ink(color)) >= 4.5, color);
  }
});

test('a half with no contributions has no square and true text', () => {
  const none = slide('Two halves', minimum, { days: [...Array(181).fill(0), ...Array(60).fill(2)] });
  assert.match(none, /Your year started after June/);
  assert.match(none, /no contributions from January to June/);
  assert.doesNotMatch(none, /sped up|dark square/);
  const early = slide('Two halves', minimum, { days: [...Array(181).fill(2), ...Array(184).fill(0)], complete: true });
  assert.match(early, /no contributions from July to December/);
  assert.doesNotMatch(early, /dark square/);
});

test('says what one square is on a very big day', () => {
  assert.doesNotMatch(slide('Biggest day', minimum, { days: [400, 1] }), /Each square/);
  assert.match(slide('Biggest day', minimum, { days: [401, 1] }), /Each square is 2 contributions/);
});

test('zero features or fixes draw no square', () => {
  const squares = types => slide('Features and fixes', minimum, { types }).split('class="sheet"').length - 1;
  assert.equal(squares({ feat: 10, fix: 10, labelled: 20 }), 2);
  assert.equal(squares({ feat: 0, fix: 20, labelled: 20 }), 1);
  assert.equal(squares({ feat: 20, fix: 0, labelled: 20 }), 1);
});

test('the reviews name both colours, and use one colour when nobody is first', () => {
  const reviews = people => slide('Reviews', minimum, { reviews: { n: people.reduce((a, b) => a + b), people } });
  const squares = (html, color) => [...html.matchAll(/<path fill="(#\w+)"[^>]* d="([^"]*)"/g)].filter(p => p[1] === color).reduce((n, p) => n + p[2].split('M').length - 1, 0);
  for (const [people, white, words] of [
    [[3, 1], 3, '3 for one person 1 for the other person'],
    [[2600, 900, 400], 260, '2,600 for one person 1,300 for the other 2 people'],
    [[2, ...Array(599).fill(1)], 1, '2 for one person 599 for the other 599 people'],
    [[4999, 1], 499, '4,999 for one person 1 for the other person'],
  ]) {
    const html = reviews(people);
    assert.equal(squares(html, '#ffffff'), white);
    assert.ok(squares(html, '#000000') > 0);
    assert.ok(spoken(html).endsWith(words), spoken(html));
  }
  for (const people of [[24], [2, 2]]) {
    assert.equal(squares(reviews(people), '#ffffff'), 0);
    assert.ok(spoken(reviews(people)).endsWith('pull requests reviewed'));
  }
});

test('private and public squares can be seen on their background', () => {
  const { bg } = SLIDES.find(s => s.id === 'Private and public');
  const dim = slide('Private and public', minimum).match(/#[0-9a-f]{6}/g).filter(c => c !== bg && c !== '#f0f6fc');
  assert.ok(dim.length && dim.every(c => contrast(c, bg) >= 3));
});

test('the spoken text has the final numbers and no pictures', () => {
  const d = derive(busy);
  for (const s of shownSlides(d)) {
    const text = spoken(render(s, d));
    assert.ok(text.length > 10, s.id);
    assert.doesNotMatch(text, /[<>]|&\w+;/);
  }
  assert.equal(spoken('<b>4</b><!--p--><i>0</i><!--/p--> &lt;b&gt; <i>one</i>.'), '4 <b> one.');
});

test('background squares and pictures are hidden from screen readers', () => {
  const d = derive(busy);
  for (const s of shownSlides(d)) {
    const visible = render(s, d).replace(/<!--p-->.*?<!--\/p-->/gs, m => { assert.match(m, /aria-hidden="true"/); return ''; });
    assert.doesNotMatch(visible, /<svg(?! viewBox="0 0 24 24" aria-hidden="true")/, s.id);
  }
});

test('long names and big numbers get a smaller size', () => {
  const size = html => Number(html.match(/font-size:([\d.]+)cqw/)[1]);
  const day = n => slide('Biggest day', minimum, { days: [n, 1] }).match(/class="n[^>]*font-size:([\d.]+)/)[1];
  assert.ok(Number(day(10_000)) < Number(day(900)));
  const cell = n => slide('Longest streak', minimum, { days: [n, n, n] }).match(/class="pop"[^>]*font-size:([\d.]+)/)[1];
  assert.ok(Number(cell(12_345)) < Number(cell(45)));
  assert.ok(size(slide('Cover', busy, { login: 'W'.repeat(39) })) < size(slide('Cover', quiet)));
});

const spokenPage = story => { const d = derive(story); return [...shownSlides(d)].map(s => spoken(render(s, d))).join('\n'); };

test('a calendar with only public work is not used in the story', () => {
  assert.deepEqual(ids(hiddenBusy), ['Cover', 'Your year', 'Question', 'Commit clock', 'Top repositories', 'Languages', 'Features and fixes', 'Work with AI', 'Pull requests', 'Reviews', 'Closest teammate', 'Personality', 'Share card']);
  assert.deepEqual(ids(hiddenQuiet), ['Cover', 'Your year', 'Languages', 'Personality', 'Share card']);
  for (const story of [hiddenBusy, hiddenQuiet, hiddenReviewer]) {
    assert.doesNotMatch(spokenPage(story), /contributed|\d contributions?\b|in a row/);
    assert.equal(spokenPage(story).match(/turn on private contributions in your GitHub profile settings/g).length, 1);
  }
  assert.doesNotMatch(spokenPage(busy), /turn on private contributions/);
});

test('the first facts without a calendar are commits, or other complete work', () => {
  const first = story => spoken(render(SLIDES.find(s => s.id === 'Your year'), derive(story)));
  assert.match(first(hiddenBusy), new RegExp(`${hiddenBusy.commits.toLocaleString('en-US')} commits in 2026`));
  assert.match(first(account(hiddenQuiet, { commits: 3, commitDays: [...Array(40).fill(0), 1, 2] })), /3 commits in 2026 February was your busiest month, with 3/);
  assert.match(first(hiddenReviewer), /4 pull requests reviewed in 2026/);
  assert.match(first(account(hiddenReviewer, prs(1, 0))), /1 pull request opened in 2026/);
});

test('a few days with commits are bright', () => {
  assert.match(slide('Your year', hiddenQuiet), /fill="#56d364"/);
});

test('a personality does not come from a calendar with only public work', () => {
  const steady = { days: Array(60).fill(1) };
  assert.equal(derive(account(quiet, steady)).persona.name, 'The Steady One');
  const { name, why } = derive(account(hiddenQuiet, steady)).persona;
  assert.equal(name, 'The Starter');
  assert.match(why, new RegExp(`^You made ${hiddenQuiet.commits} commits in 2026\\.`));
  assert.match(derive({ ...hiddenReviewer, missing: ['commits'] }).persona.why, /^You reviewed 4 pull requests in 2026\.$/);
});

test('the text about AI fits the share', () => {
  const heading = (n, commits) => spoken(markup('Work with AI', minimum, { commits, ai: { n, tools: [['Claude', n]] } }));
  for (const [n, text] of [[5, 'a small part of'], [49, 'a small part of'], [50, 'some of'], [199, 'some of']]) assert.ok(heading(n, 1000).includes(`AI helped with ${text} your commits.`), String(n));
  for (const n of [200, 500, 749]) assert.match(heading(n, 1000), /You and AI wrote code together\./);
  for (const n of [750, 999]) assert.match(heading(n, 1000), /AI co-authored most of your commits\./);
  assert.match(heading(1000, 1000), /AI co-authored all your commits\. Every commit names an AI co-author\./);
});

test('without merged pull requests, the opened ones come first', () => {
  const pulls = (opened, open) => spoken(markup('Pull requests', minimum, { prs: { opened, merged: 0, open, best: null } }));
  assert.match(pulls(12, 12), /12 pull requests opened\. .*All of them are still open\./);
  assert.match(pulls(12, 4), /4 of them are still open\./);
  assert.match(pulls(12, 1), /1 of them is still open\./);
  assert.doesNotMatch(pulls(12, 0), /still open|merged/);
  for (const open of [12, 4, 0]) assert.doesNotMatch(pulls(12, open), /\b0\b|Bright/);
  assert.match(spoken(markup('Pull requests', busy)), /^Pull requests 774 of your 812 pull requests were merged\./);
});

test('says when other words than "feat" and "fix" were counted', () => {
  assert.match(slide('Features and fixes', minimum), /Based on "feat" and "fix" commit labels\./);
  assert.match(slide('Features and fixes', minimum, { types: { ...minimum.types, mixed: true } }), /Based on commit labels such as "feat" and "fix"\./);
});

test('last year names what it counts, for a year so far and a complete year', () => {
  const last = { total: 254, streak: 1, active: 9 }, text = over => spoken(slide('Compared with last year', minimum, { last, ...over }));
  assert.match(text(), /contributions in 2025 .*contributions in 2026 so far Longest streak: 1 day in 2025, \d+ days? in 2026\.$/);
  assert.match(text({ complete: true }), /contributions in 2026 Longest/);
  assert.doesNotMatch(text(), /Each square/);
});

test('the pull request squares show a small part, and explain the colours only when there are two', () => {
  const pulls = (opened, merged) => {
    const html = slide('Pull requests', minimum, { prs: { opened, merged, open: 0, best: null } });
    const paths = [...html.matchAll(/<path fill="(#\w+)"[^>]* d="([^"]*)"/g)], count = color => paths.filter(p => p[1] === color).reduce((n, p) => n + p[2].split('M').length - 1, 0);
    return { text: spoken(html), bright: count('#5fed83'), all: count('#08572b') };
  };
  for (const [opened, merged] of [[2000, 1], [2000, 1999], [2000, 900], [3, 2]]) {
    const { text, bright, all } = pulls(opened, merged);
    assert.ok(bright > 0 && bright < all, `${merged} of ${opened}`);
    assert.match(text, /Bright squares are merged\.$/);
  }
  const { text, bright, all } = pulls(2000, 2000);
  assert.equal(bright, all);
  assert.doesNotMatch(text, /Bright|Each square/);
});

test('the teammate slide says who reviewed for whom', () => {
  for (const [login, name] of [['kim-example', '@kim-example'], [null, 'a teammate']]) {
    const text = spoken(slide('Closest teammate', minimum, { mate: { login, you: 1200, them: 3 } }));
    assert.ok(text.endsWith(`You and ${name} 1,200 you reviewed for them 3 they reviewed for you These are pull requests you reviewed for each other.`), text);
  }
});

test('when two blocks are compared, the larger number is never the smaller block', () => {
  const sizes = html => [...html.matchAll(/class="sheet" viewBox="0 0 ([\d.]+) ([\d.]+)"/g)].map(m => [Number(m[1]), Number(m[2])]).slice(-2);
  const pairs = [[182, 165], [165, 182], [250, 1], [249, 200], [2400, 1900]];
  for (const [a, b] of pairs) {
    const views = [slide('Closest teammate', minimum, { mate: { login: 'pat', you: a, them: Math.max(3, b) } }), slide('Compared with last year', minimum, { days: [b], last: { total: Math.max(10, a), streak: 1, active: 1 } })];
    for (const html of views) {
      const [[w1, h1], [w2, h2]] = sizes(html);
      if (Math.min(a, b) > 20) assert.equal(w1, w2, `${a} and ${b}`);
      assert.ok(a > b ? h1 >= h2 : h2 >= h1, `${a} and ${b}`);
    }
  }
});

test('top repositories, features and fixes say what they count, with squares of one size', () => {
  const types = (feat, fix, mixed = false) => slide('Features and fixes', minimum, { commits: feat + fix, types: { feat, fix, labelled: feat + fix, mixed } });
  for (const [feat, fix] of [[402, 988], [19, 1], [300, 301], [9000, 40]]) {
    const widths = [...types(feat, fix).matchAll(/class="sheet" viewBox="0 0 ([\d.]+)/g)].map(m => m[1]).slice(-2);
    assert.equal(widths[0], widths[1], `${feat} and ${fix}`);
  }
  assert.ok(spoken(types(30, 20)).endsWith('Based on "feat" and "fix" commit labels.'));
  assert.ok(spoken(types(30, 20, true)).endsWith('Based on commit labels such as "feat" and "fix".'));
  assert.ok(spoken(slide('Top repositories', busy)).endsWith('60 Your commits in each repository.'));
});
