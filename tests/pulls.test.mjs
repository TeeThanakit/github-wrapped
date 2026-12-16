process.env.TZ = 'Asia/Bangkok';
import test from 'node:test';
import assert from 'node:assert/strict';
import { openedPulls, readPulls, reviewedPulls } from '../scripts/pulls.mjs';
import { fakeGitHub, memory, pullRequests } from './fake-github.mjs';

const range = { from: '2026-01-01', to: '2026-02-10' };
function setup(account, saved = memory()) {
  const gh = fakeGitHub(account), tooMany = [], incomplete = [];
  const deps = { gh, saved: saved.get, keep: saved.set, warn: { tooMany: r => tooMany.push(r), incomplete: (r, name) => incomplete.push(name) } };
  const lists = [openedPulls('me', range), reviewedPulls('me', range)];
  return { gh, saved, lists, tooMany, incomplete, read: (...some) => readPulls(some.length ? some : lists, deps) };
}

test('reads both lists together, then only the list that is not finished', async () => {
  const t = setup({ opened: pullRequests(250, { reviewers: ['ann', 'helper[bot]', null] }), reviewed: pullRequests(120, { author: 'renovate-bot' }) });
  await t.read();
  assert.deepEqual(t.lists.map(l => l.items.length), [250, 120]);
  assert.equal(t.gh.queries.length, 3);
  assert.equal(t.gh.queries[0].q0, 'is:pr author:me created:2026-01-01T00:00:00+07:00..2026-02-10T23:59:59+07:00 sort:created-asc');
  assert.equal(t.gh.queries[0].q1, 'is:pr reviewed-by:me -author:me created:2026-01-01T00:00:00+07:00..2026-02-10T23:59:59+07:00 sort:created-asc');
  assert.equal(t.gh.queries[2].q1, undefined);
  assert.deepEqual(t.lists[0].items[0], { createdAt: '2026-01-02T00:00:00.000Z', mergedAt: null, closed: false, repo: 'me/app', priv: false, reviewers: [{ login: 'ann', bot: false }, { login: 'helper[bot]', bot: true }] });
  assert.deepEqual(t.lists[1].items[0], { author: { login: 'renovate-bot', bot: true }, priv: false });
  assert.deepEqual([t.tooMany, t.incomplete], [[], []]);
});

test('splits the dates when there are over 1,000 results', async () => {
  const t = setup({ opened: [...pullRequests(700), ...pullRequests(700, {}, Date.UTC(2026, 1, 2))] });
  await t.read();
  assert.equal(t.lists[0].items.length, 1400);
  assert.deepEqual(t.tooMany, []);
});

test('uses the first 1,000 of one day and says so', async () => {
  const t = setup({ opened: pullRequests(1100, {}, Date.UTC(2026, 0, 1, 17)) });
  await t.read();
  assert.equal(t.lists[0].items.length, 1000);
  assert.deepEqual(t.tooMany, [{ from: '2026-01-02', to: '2026-01-02' }]);
  assert.deepEqual(t.incomplete, []);
});

test('saves finished dates and does not read them again', async () => {
  const first = setup({ opened: pullRequests(3), reviewed: pullRequests(2, { author: 'ann' }) });
  await first.read();
  assert.deepEqual(first.saved.keys(), ['opened:2026-01-01..2026-02-10', 'reviewed:2026-01-01..2026-02-10']);
  const second = setup({}, first.saved);
  await second.read();
  assert.deepEqual(second.lists.map(l => l.items.length), [3, 2]);
  assert.equal(second.gh.queries.length, 0);
});

test('says when GitHub gives fewer items than its total, and does not save them', async () => {
  const t = setup({ opened: pullRequests(3) });
  const query = t.gh.query;
  t.gh.query = (...args) => { const data = query(...args); if (data.s0) data.s0.issueCount = 5; return data; };
  await t.read();
  assert.equal(t.lists[0].items.length, 3);
  assert.deepEqual(t.incomplete, ['pull requests']);
  assert.deepEqual(t.saved.keys(), ['reviewed:2026-01-01..2026-02-10']);
});

test('after a failed joined request, each list continues alone with smaller pages', async () => {
  const t = setup({ opened: pullRequests(150), reviewed: pullRequests(150, { author: 'ann' }) });
  const query = t.gh.query;
  t.gh.query = (text, v) => { if (text.includes('s1:') && v.a0) throw new Error('too slow'); return query(text, v); };
  await assert.rejects(t.read(), /too slow/);
  await t.read(t.lists[0]);
  await t.read(t.lists[1]);
  assert.deepEqual(t.lists.map(l => l.items.length), [150, 150]);
  assert.match(t.gh.queries.at(-1).query, /first:50,/);
});

test('does not offer a fork as a place to look for commits', async () => {
  const t = setup({ opened: pullRequests(1, { fork: true }) });
  await t.read();
  assert.equal(t.lists[0].items[0].repo, null);
});

test('a person with a name like a bot is a person', async () => {
  const t = setup({ opened: pullRequests(1, { reviewers: ['copilotfan', 'renovate-fan', 'codecov-commenter', 'helper[bot]'] }) });
  await t.read();
  assert.deepEqual(t.lists[0].items[0].reviewers.map(r => r.bot), [false, false, true, true]);
});

test('knows which pull requests are private', async () => {
  const t = setup({ opened: pullRequests(1, { priv: true }), reviewed: pullRequests(1, { author: 'ann', priv: true }) });
  await t.read();
  assert.deepEqual(t.lists.map(l => l.items[0].priv), [true, true]);
});
