process.env.TZ = 'Asia/Bangkok';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStory, longestStreak } from '../scripts/stats.mjs';

const user = login => ({ login, bot: false }), bot = login => ({ login, bot: true });
const commit = (d, repo = 'me/app', over = {}) => ({ sha: d + repo, d, repo, priv: true, label: null, ai: [], ...over });
const base = { calendar: { days: [{ date: '2026-01-01', count: 2 }, { date: '2026-01-02', count: 0 }], priv: 1 }, last: null, commits: [], prs: [], reviewed: [], languages: {}, notes: [], missing: [] };
const build = (over, today = new Date(2026, 5, 1)) => buildStory({ ...base, ...over }, { login: 'me', year: 2026, today });

test('finds the longest streak', () => {
  assert.deepEqual(longestStreak([1, 1, 0, 1, 1, 1]), { days: 3, from: 3, to: 5 });
  assert.deepEqual(longestStreak([2, 2, 0, 1, 1]), { days: 2, from: 0, to: 1 });
  assert.equal(longestStreak([]).days, 0);
  assert.deepEqual(build({}).streak, { days: 1, from: 0, to: 0 });
});

test('fills missing days and handles leap years', () => {
  const s = buildStory({ ...base, calendar: { days: [{ date: '2024-12-31', count: 1 }], priv: 0 } }, { login: 'me', year: 2024, today: new Date(2026, 0, 1) });
  assert.equal(s.days.length, 366);
  assert.equal(s.days[365], 1);
  assert.equal(s.complete, true);
  const open = build({});
  assert.equal(open.days.length, 152);
  assert.equal(open.asOf, '2026-06-01');
  assert.equal(open.complete, false);
});

test('counts hours in the time zone of the computer', () => {
  const s = build({ commits: [commit('2026-01-05T16:30:00Z'), commit('2026-01-05T17:00:00Z')] });
  assert.equal(s.hours[23], 1);
  assert.equal(s.hours[0], 1);
});

test('ranks repositories and languages, and keeps 5 names', () => {
  const commits = Array.from({ length: 7 }, (_, r) => Array.from({ length: r + 1 }, (_, i) => commit(`2026-01-0${i + 1}T00:00:00Z`, `me/r${r}`))).flat();
  const s = build({ commits, languages: { 'me/r6': { n: 'Go', color: '#00ADD8' }, 'me/r0': { n: 'C', color: '#555555' }, 'me/r1': { n: 'C', color: '#555555' } } });
  assert.equal(s.repoCount, 7);
  assert.deepEqual(s.repos.map(r => r.c), [7, 6, 5, 4, 3]);
  assert.deepEqual(s.langs, [{ n: 'Go', color: '#00ADD8', c: 7 }, { n: 'C', color: '#555555', c: 3 }]);
});

test('counts labels and AI co-authors', () => {
  const s = build({ commits: [commit('a', 'x/y', { label: 'feat', ai: ['Claude', 'Copilot'] }), commit('b', 'x/y', { label: 'fix', ai: ['Claude'] }), commit('c', 'x/y', { label: 'docs' })] });
  assert.deepEqual(s.types, { feat: 1, fix: 1, labelled: 3, mixed: false });
  assert.deepEqual(s.ai, { n: 2, tools: [['Claude', 2], ['Copilot', 1]] });
  assert.equal(build({}).ai, null);
});

test('counts other words for features and fixes', () => {
  const s = build({ commits: ['feature', 'bugfix', 'fix', 'docs', null].map((label, i) => commit(String(i), 'x/y', { label })) });
  assert.deepEqual(s.types, { feat: 1, fix: 2, labelled: 4, mixed: true });
});

test('counts pull requests, reviews and the closest teammate without bots', () => {
  const pr = (mergedAt, closed, ...reviewers) => ({ createdAt: '2026-01-01T00:00:00Z', mergedAt, closed, reviewers });
  const s = build({
    prs: [pr('2026-01-02T18:00:00Z', true, user('ann'), user('ann'), bot('helper')), pr('2026-01-03T01:00:00Z', true, user('ann'), user('me')), pr(null, false, user('bo')), pr(null, true)],
    reviewed: [{ author: user('ann') }, { author: user('ann') }, { author: user('bo') }, { author: bot('dependabot') }, { author: null }],
  });
  assert.deepEqual(s.prs, { opened: 4, merged: 2, open: 1, best: { date: '2026-01-03', n: 2 } });
  assert.deepEqual(s.reviews, { n: 3, people: [2, 1] });
  assert.deepEqual(s.mate, { login: 'ann', you: 2, them: 2 });
  assert.equal(build({}).mate, null);
});

test('the best merge day is inside the year', () => {
  const pr = mergedAt => ({ createdAt: '2025-12-30T00:00:00Z', mergedAt, closed: true, reviewers: [] });
  const prs = [pr('2025-12-31T01:00:00Z'), pr('2025-12-31T20:00:00Z'), pr('2026-01-01T01:00:00Z')];
  const s = buildStory({ ...base, prs }, { login: 'me', year: 2025, today: new Date(2026, 1, 1) });
  assert.deepEqual(s.prs.best, { date: '2025-12-31', n: 1 });
});

test('summarises last year', () => {
  assert.deepEqual(build({ last: { days: [{ date: '2025-01-01', count: 3 }, { date: '2025-01-02', count: 1 }, { date: '2025-01-03', count: 0 }] } }).last, { total: 4, streak: 2, active: 2 });
});

test('private contributions are never more than the total of the shown days', () => {
  assert.equal(build({ calendar: { ...base.calendar, priv: 9 } }).priv, 2);
  assert.equal(build({}).priv, 1);
});

test('keeps the two directions of teammate reviews apart', () => {
  const pr = { createdAt: '2026-01-01T00:00:00Z', mergedAt: null, closed: false, reviewers: [user('ann')] };
  assert.deepEqual(build({ prs: [pr, pr, pr, pr], reviewed: [{ author: user('ann') }, { author: user('ann') }] }).mate, { login: 'ann', you: 2, them: 4 });
});

test('passes on which data is missing', () => {
  assert.deepEqual(build({ missing: ['commits', 'reviews'] }).missing, ['commits', 'reviews']);
});

const day = (date, count) => ({ date, count }), withCalendar = (count, priv = 0) => ({ calendar: { days: [day('2026-01-01', count)], priv } });
const many = (n, priv) => Array.from({ length: n }, (_, i) => commit(`2026-02-01T00:00:${String(i % 60).padStart(2, '0')}Z`, 'me/app', { sha: String(i), priv }));
const pull = priv => ({ createdAt: '2026-01-01T00:00:00Z', mergedAt: null, closed: false, reviewers: [], priv });

test('knows that the calendar leaves out private work', () => {
  const publicOnly = over => build(over).publicOnly;
  assert.equal(publicOnly({ ...withCalendar(77), commits: many(600, true) }), true);
  assert.equal(publicOnly({ ...withCalendar(2), prs: [pull(true)] }), true);
  assert.equal(publicOnly({ ...withCalendar(2), reviewed: [{ author: user('ann'), priv: true }] }), true);
  assert.equal(publicOnly({ ...withCalendar(2), reviewed: [{ author: bot('helper'), priv: true }] }), false);
});

test('trusts the calendar of people with only public work or with private contributions turned on', () => {
  const publicOnly = over => build(over).publicOnly;
  assert.equal(publicOnly({ ...withCalendar(5), commits: many(600, false), prs: [pull(false)] }), false);
  assert.equal(publicOnly({ ...withCalendar(77, 1), commits: many(600, true) }), false);
  assert.equal(publicOnly({}), false);
});

test('a little hidden work does not remove the calendar', () => {
  const publicOnly = (total, hidden, open) => build({ ...withCalendar(total), commits: [...many(open, false), ...many(hidden, true)] }).publicOnly;
  assert.equal(publicOnly(1000, 1, 900), false);
  assert.equal(publicOnly(950, 49, 400), false);
  assert.equal(publicOnly(950, 50, 400), true);
  assert.equal(publicOnly(1000, 20, 990), true, 'more commits than contributions');
});

test('counts commits for each day only when the calendar cannot be used', () => {
  const commits = [commit('2026-01-01T18:00:00Z', 'a/b'), commit('2026-01-02T01:00:00Z', 'a/b'), commit('2026-01-03T01:00:00Z', 'a/b')];
  assert.deepEqual(build({ commits, calendar: { ...base.calendar, priv: 0 } }).commitDays.slice(0, 4), [0, 2, 1, 0]);
  assert.equal(build({ commits, calendar: { ...base.calendar, priv: 1 } }).commitDays, null);
});
