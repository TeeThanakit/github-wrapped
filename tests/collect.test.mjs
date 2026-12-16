process.env.TZ = 'Asia/Bangkok';
import test from 'node:test';
import assert from 'node:assert/strict';
import { collect } from '../scripts/collect.mjs';
import { UserError } from '../scripts/options.mjs';
import { commits, fakeGitHub, memory, pullRequests } from './fake-github.mjs';

const account = {
  days: { 2026: [{ date: '2025-12-31', contributionCount: 9 }, { date: '2026-01-01', contributionCount: 2 }, { date: '2026-02-11', contributionCount: 5 }], 2025: [{ date: '2025-03-01', contributionCount: 4 }] },
  repos: { 'me/app': { priv: true, language: { name: 'Go', color: '#00ADD8' }, commits: commits(2, 'a') } },
  opened: pullRequests(2, { reviewers: ['helper[bot]', null] }), reviewed: pullRequests(2, { author: 'ann' }),
};
const start = (gh, progress = memory()) => collect({ gh, login: 'me', id: 'ID1', year: 2026, today: new Date(2026, 1, 10), progress, log: () => {} });
const failing = (word, error, gh = fakeGitHub(account)) => {
  const { query } = gh;
  gh.query = (text, v) => { if (text.includes(word)) throw error; return query(text, v); };
  return gh;
};
const serverProblem = () => Object.assign(new UserError('GitHub has a problem. Run the same command again later.'), { partOnly: true });

test('collects and reduces every part', async () => {
  const gh = fakeGitHub(account), raw = await start(gh);
  assert.deepEqual(raw.calendar, { days: [{ date: '2026-01-01', count: 2 }], priv: 1 });
  assert.deepEqual(raw.last, { days: [{ date: '2025-03-01', count: 4 }], priv: 1 });
  assert.equal(raw.commits.length, 2);
  assert.deepEqual(Object.keys(raw.commits[0]).sort(), ['ai', 'd', 'label', 'priv', 'repo', 'sha']);
  assert.deepEqual(raw.prs[0].reviewers, [{ login: 'helper[bot]', bot: true }]);
  assert.deepEqual(raw.reviewed[0], { author: { login: 'ann', bot: false }, priv: false });
  assert.deepEqual(raw.languages, { 'me/app': { n: 'Go', color: '#00ADD8' } });
  assert.deepEqual([raw.notes, raw.missing, raw.failed], [[], [], false]);
});

test('reads both calendars in one request, and alone when that fails', async () => {
  const gh = fakeGitHub(account);
  await start(gh);
  assert.equal(gh.queries.filter(q => q.query.includes('contributionsCollection')).length, 1);
  const raw = await start(failing('commitContributionsByRepository', new Error('blocked')));
  assert.deepEqual([raw.calendar.days.length, raw.last.days.length, raw.failed], [1, 1, false]);
});

test('asks again when the joined calendar is empty because of blocked access', async () => {
  const gh = fakeGitHub(account), { query } = gh;
  gh.query = (text, v) => text.includes('commitContributionsByRepository') ? { viewer: null } : query(text, v);
  const raw = await start(gh);
  assert.deepEqual([raw.calendar.days.length, raw.last.days.length, raw.failed], [1, 1, false]);
});

test('a problem with last year does not stop the run', async () => {
  const raw = await start(failing('y2025:', new Error('Bad request')));
  assert.equal(raw.calendar.days.length, 1);
  assert.deepEqual([raw.last, raw.missing], [null, ['last year']]);
});

test('a failed joined request for pull requests leaves out only the list that cannot be read', async () => {
  const raw = await start(failing('reviews(first', serverProblem()));
  assert.deepEqual([raw.prs.length, raw.reviewed.length, raw.missing], [0, 2, ['pull requests']]);
  const other = await start(failing('PullRequest{author', serverProblem()));
  assert.deepEqual([other.prs.length, other.reviewed.length, other.missing], [2, 0, ['reviews']]);
});

test('continues when commits fail, but stops for a person to act', async () => {
  const broken = error => Object.assign(fakeGitHub(account), { search: () => { throw error; } });
  const raw = await start(broken(serverProblem()));
  assert.match(raw.notes.join(), /commits: GitHub has a problem\. Run the same command again later\. Slides/);
  assert.deepEqual([raw.commits, raw.missing, raw.failed, raw.prs.length], [[], ['commits'], true, 2]);
  await assert.rejects(start(broken(new UserError('sign in'))), /sign in/);
  await assert.rejects(start(failing('contributionsCollection', new UserError('sign in'))), /sign in/);
});

test('a problem with languages leaves out only languages', async () => {
  const raw = await start(failing('primaryLanguage', new Error('broken')));
  assert.deepEqual([raw.commits.length, raw.missing], [2, ['languages']]);
});

test('says when the calendar leaves out private work', async () => {
  assert.match((await start(fakeGitHub({ ...account, priv: 0 }))).notes.join(), /turn on private contributions/);
  const open = { ...account, priv: 0, repos: {} };
  assert.deepEqual((await start(fakeGitHub(open))).notes, []);
  assert.match((await start(fakeGitHub({ ...open, opened: pullRequests(2, { priv: true }) }))).notes.join(), /turn on private contributions/);
});

test('notes blocked repositories, also for saved parts in the next run', async () => {
  const progress = memory(), gh = fakeGitHub(account);
  gh.blocked = true;
  assert.match((await start(gh, progress)).notes.join(), /blocks this sign-in/);
  assert.match((await start(fakeGitHub(account), progress)).notes.join(), /blocks this sign-in/);
});

test('names the dates of an incomplete search and keeps progress', async () => {
  const gh = fakeGitHub(account), { query } = gh;
  gh.query = (...args) => { const data = query(...args); if (data.s1) data.s1.issueCount = 9; return data; };
  const raw = await start(gh);
  assert.match(raw.notes.join(), /only part of the reviews for 2026-01-01 to 2026-02-10\. Run the command again/);
  assert.deepEqual([raw.failed, raw.missing], [true, []]);
});

test('stops after the first calendar when the year is empty', async () => {
  const gh = fakeGitHub({ days: {} }), progress = memory();
  progress.set('notes', []);
  await assert.rejects(start(gh, progress), error => {
    assert.ok(error instanceof UserError);
    assert.match(error.message, /no contributions in 2026 on the GitHub calendar of me\./);
    assert.match(error.message, /another year with --year/);
    assert.match(error.message, /turn on private contributions in your GitHub profile settings/);
    return true;
  });
  assert.deepEqual([gh.queries.length, gh.searches.length], [1, 0]);
  assert.deepEqual(progress.keys(), []);
});

test('continues when progress cannot be saved, and says so once', async () => {
  const gh = fakeGitHub(account);
  gh.blocked = true;
  const raw = await start(gh, { ...memory(), set: () => { throw new Error('ENOSPC: no space left on device'); } });
  assert.deepEqual([raw.commits.length, raw.prs.length, raw.reviewed.length], [2, 2, 2]);
  assert.deepEqual([raw.missing, raw.failed], [[], false]);
  assert.equal(raw.notes.filter(n => /Progress could not be saved/.test(n)).length, 1);
  assert.doesNotMatch(raw.notes.join(), /Could not read|ENOSPC/);
  assert.match(raw.notes.join(), /blocks this sign-in/);
});

test('does not mention progress when a later save works', async () => {
  const good = memory();
  let fails = 1;
  const progress = { ...good, set: (k, v) => { good.set(k, v); if (fails-- > 0) throw new Error('EBUSY'); } };
  assert.deepEqual((await start(fakeGitHub(account), progress)).notes, []);
});

const busy = { ...account, repos: { 'me/app': { language: { name: 'Go', color: '#00ADD8' }, commits: commits(150, 'a') }, 'team/closed': { unreadable: true, commits: commits(600, 'b') } } };

test('shows no languages when only some of them could be read', async () => {
  const gh = fakeGitHub(busy), { query } = gh;
  gh.query = (text, v) => { if (text.includes('primaryLanguage') && !text.includes('history(')) throw new Error('broken'); return query(text, v); };
  const raw = await start(gh);
  assert.deepEqual([raw.commits.length, raw.languages, raw.missing], [750, {}, ['languages']]);
});

test('asks for a language only when the history did not give it', async () => {
  const gh = fakeGitHub(busy);
  assert.deepEqual((await start(gh)).languages['me/app'], { n: 'Go', color: '#00ADD8' });
  const asked = gh.queries.filter(q => q.query.includes('primaryLanguage') && !q.query.includes('history('));
  assert.equal(asked.length, 1);
  assert.doesNotMatch(asked[0].query, /name:"app"/);
});

test('does not count commits in a fork', async () => {
  const raw = await start(fakeGitHub({ ...account, repos: { 'me/app': { commits: commits(150, 'a') }, 'me/fork': { listed: true, fork: true, commits: commits(40, 'f') } } }));
  assert.equal(raw.commits.length, 150);
});

test('does not wait before it splits a slow joined request', async () => {
  const gh = fakeGitHub(account);
  await start(gh);
  assert.deepEqual(gh.queries.slice(0, 2).map(q => q.options), [{ retry: false }, { retry: false }]);
});

test('a limit during the joined pull request request stops the run', async () => {
  await assert.rejects(start(failing('s1:', new UserError('GitHub asks us to slow down.'))), /slow down/);
});
