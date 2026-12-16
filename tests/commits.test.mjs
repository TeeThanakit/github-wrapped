process.env.TZ = 'Asia/Bangkok';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readCommits } from '../scripts/commits.mjs';
import { UserError } from '../scripts/options.mjs';
import { commits, fakeGitHub, memory } from './fake-github.mjs';

const range = { from: '2026-01-01', to: '2026-12-16' };
const go = { name: 'Go', color: '#00ADD8' }, HOUR = 60;
const late = Date.UTC(2026, 10, 1), serverProblem = () => Object.assign(new UserError('GitHub has a problem.'), { partOnly: true });

function setup(repos, { seeds = [], saved = memory(), year = range } = {}) {
  const gh = fakeGitHub({ repos }), tooMany = [], incomplete = [];
  const warn = { tooMany: r => tooMany.push(r.from), incomplete: (r, name) => incomplete.push([r.from, r.to, name]) };
  return { gh, saved, tooMany, incomplete, read: () => readCommits({ gh, login: 'me', id: 'ID1', range: year, seeds, saved: saved.get, keep: saved.set, warn, log: () => {} }) };
}
const skipped = search => [...search.q.matchAll(/-repo:(\S+)/g)].map(m => m[1]);
const wholeYear = search => search.q.includes('2026-01-01T00:00:00+07:00..2026-12-16');
const historiesIn = ({ query }) => [...query.matchAll(/owner:"([^"]+)",name:"([^"]+)"/g)].map(m => `${m[1]}/${m[2]}`);
const sizes = t => t.gh.queries.map(q => historiesIn(q).length);

test('one search is enough for up to 100 commits', async () => {
  const t = setup({ 'me/app': { priv: true, commits: commits(100, 'a') } }, { seeds: ['me/app'] });
  const { commits: found } = await t.read();
  assert.equal(found.length, 100);
  assert.deepEqual(found[0], { sha: 'a0', d: '2026-01-02T00:00:00.000Z', repo: 'me/app', priv: true, label: 'feat', ai: [] });
  assert.deepEqual([t.gh.searches.length, t.gh.queries.length], [1, 0]);
  assert.equal(t.gh.searches[0].q, 'author:me author-date:2026-01-01T00:00:00+07:00..2026-12-16T23:59:59+07:00');
  assert.deepEqual((await setup({}).read()).commits, []);
});

test('reads each repository from its history, then searches without it', async () => {
  const t = setup({
    'me/app': { priv: true, language: go, commits: commits(250, 'a', { from: late }) },
    'me/old': { commits: commits(120, 'b') },
    'me/empty': {},
    'team/found-later': { language: null, commits: commits(5, 'c') },
  }, { seeds: ['me/old', 'me/empty'] });
  const { commits: found, languages } = await t.read();
  assert.equal(found.length, 375);
  assert.deepEqual(t.gh.searches.map(s => skipped(s).sort()), [[], ['me/app', 'me/old'], []]);
  assert.match(t.gh.searches[2].q, / repo:me\/old$/);
  assert.deepEqual(t.gh.queries.map(historiesIn), [['me/app', 'me/old', 'me/empty'], ['me/app', 'me/old'], ['me/app']]);
  assert.match(t.gh.queries[0].query, /author:\{id:"ID1"\},since:"2026-01-01T00:00:00\+07:00"/);
  assert.deepEqual([languages['me/app'], languages['me/old'], 'team/found-later' in languages], [{ n: 'Go', color: '#00ADD8' }, null, false]);
  assert.deepEqual(new Set(found.filter(c => c.repo === 'me/app').map(c => c.priv)), new Set([true]));
  assert.deepEqual(t.incomplete, []);
});

test('repeats until no unknown repository is left', async () => {
  const t = setup({
    'a/one': { commits: commits(150, 'a', { from: late }) },
    'a/two': { commits: commits(150, 'b', { from: Date.UTC(2026, 5, 1) }) },
    'a/three': { commits: commits(150, 'c') },
  });
  assert.equal((await t.read()).commits.length, 450);
  assert.deepEqual(t.gh.searches.map(s => skipped(s).length), [0, 1, 2, 3]);
});

test('asks for at most 10 repositories in one request', async () => {
  const names = Array.from({ length: 23 }, (_, i) => `me/r${i}`);
  const t = setup(Object.fromEntries(names.map((name, i) => [name, { commits: commits(10, `r${i}-`) }])), { seeds: names });
  assert.equal((await t.read()).commits.length, 230);
  assert.deepEqual(sizes(t), [10, 10, 3]);
});

test('reads a blocked repository from search and never leaves it out', async () => {
  const t = setup({ 'me/app': { commits: commits(150, 'a') }, 'team/closed': { unreadable: true, commits: commits(350, 'b') } }, { seeds: ['me/app'] });
  const { commits: found } = await t.read();
  assert.equal(found.length, 500);
  assert.ok(t.gh.searches.every(s => !skipped(s).includes('team/closed')));
  assert.deepEqual(t.gh.searches.map(s => s.page), [1, 1, 1, 2, 3, 4]);
});

test('cuts a slow request in half, and leaves a repository that still fails to search', async () => {
  const names = Array.from({ length: 10 }, (_, i) => `me/r${i}`);
  const t = setup(Object.fromEntries(names.map((name, i) => [name, { commits: commits(30, `r${i}-`) }])), { seeds: names });
  const { query } = t.gh;
  t.gh.query = text => { if (text.includes('"r3"')) throw serverProblem(); return query(text); };
  const { commits: found } = await t.read();
  assert.equal(found.length, 300);
  assert.deepEqual(sizes(t), [10, 5, 3, 2, 1, 1, 5]);
  assert.deepEqual(new Set(skipped(t.gh.searches[1])), new Set(names.filter(n => n !== 'me/r3')));
});

test('loses nothing when a later page of a history fails', async () => {
  const t = setup({ 'me/app': { commits: commits(250, 'a') }, 'me/lib': { commits: commits(20, 'b') } }, { seeds: ['me/app', 'me/lib'] });
  const { query } = t.gh;
  t.gh.query = text => { if (text.includes('after:"200"')) throw new Error('Resource limits for this query exceeded.'); return query(text); };
  assert.equal((await t.read()).commits.length, 270);
  assert.deepEqual(skipped(t.gh.searches[1]), ['me/lib']);
});

test('searches the whole year when no history can be read', async () => {
  const names = Array.from({ length: 60 }, (_, i) => `me/r${i}`);
  const t = setup(Object.fromEntries(names.map((name, i) => [name, { commits: commits(30, `r${i}-`, { minutes: 12 * HOUR }) }])), { seeds: names });
  t.gh.query = () => { throw serverProblem(); };
  assert.equal((await t.read()).commits.length, 1800);
  assert.ok(t.gh.queries.length < 20, `${t.gh.queries.length} requests`);
  assert.ok(t.gh.searches.every(s => !skipped(s).length));
  assert.deepEqual([t.tooMany, t.incomplete], [[], []]);
});

test('searches the whole year when GitHub refuses the shorter search', async () => {
  const t = setup({ 'me/app': { commits: commits(150, 'a', { from: late }) }, 'me/lib': { language: go, commits: commits(20, 'b') } }), { search } = t.gh;
  t.gh.search = p => { if (skipped(p).length) throw new Error('Validation Failed'); return search(p); };
  assert.equal((await t.read()).commits.length, 170);
  t.gh.search = p => { if (skipped(p).length) throw new UserError('GitHub asks us to slow down.'); return search(p); };
  await assert.rejects(t.read(), /slow down/);
});

test('searches the whole year when history misses commits', async () => {
  const t = setup({ 'me/app': { commits: [...commits(150, 'a'), ...commits(60, 'early', { committed: '2025-12-20T00:00:00Z' })] } });
  const { commits: found } = await t.read();
  assert.equal(found.length, 210);
  assert.deepEqual(t.gh.searches.map(s => [skipped(s).length, s.page]), [[0, 1], [1, 1], [0, 2], [0, 3]]);
});

test('splits the dates above 1,000 results, and says when one day has more', async () => {
  const t = setup({ 'team/closed': { unreadable: true, commits: [...commits(900, 'a'), ...commits(1200, 'b', { from: Date.UTC(2026, 4, 31, 17), minutes: 1 })] } });
  const { commits: found } = await t.read();
  assert.equal(found.length, 1900);
  assert.deepEqual(t.tooMany, ['2026-06-01']);
});

test('uses the author date, and only days of the year', async () => {
  const inYear = { committed: '2026-06-01T00:00:00Z' };
  const t = setup({ 'me/app': { commits: [...commits(120, 'a'), { sha: 'old', date: '2025-12-31T16:59:59Z', ...inYear }, { sha: 'first', date: '2025-12-31T17:00:00Z', ...inYear }, { sha: 'future', date: '2026-12-17T00:00:00Z', committed: '2026-12-17T00:00:00Z' }] } });
  const shas = (await t.read()).commits.map(c => c.sha);
  assert.deepEqual([shas.length, shas[0], shas.includes('old'), shas.includes('future')], [121, 'first', false, false]);
});

test('counts a commit once and sorts by date, then by repository', async () => {
  const same = commits(1, 'same', { from: Date.UTC(2026, 2, 1) });
  const t = setup({ 'me/b': { commits: [...same, { ...same[0], sha: 'x' }] }, 'me/a': { commits: same } });
  assert.deepEqual((await t.read()).commits.map(c => [c.sha, c.repo]), [['same0', 'me/a'], ['x', 'me/b']]);
});

test('asks again for an incomplete search, then says so and does not save it', async () => {
  const t = setup({ 'me/app': { commits: commits(3, 'a') } }), { search } = t.gh;
  t.gh.search = p => ({ ...search(p), incomplete_results: true });
  assert.equal((await t.read()).commits.length, 3);
  assert.deepEqual(t.incomplete, [['2026-01-01', '2026-12-16', 'commits']]);
  assert.ok(!t.saved.keys().some(key => key.startsWith('search:')));
});

test('an incomplete search of the year is read in two halves', async () => {
  const t = setup({ 'me/app': { commits: commits(150, 'a') } }), { search } = t.gh;
  t.gh.search = p => ({ ...search(p), incomplete_results: !skipped(p).length && wholeYear(p) });
  assert.equal((await t.read()).commits.length, 150);
  assert.deepEqual(t.incomplete, []);
  assert.equal(t.gh.searches.length, 6);
});

test('continues after a stop without reading finished repositories again', async () => {
  const repos = { 'me/app': { language: go, commits: commits(250, 'a') }, 'me/lib': { commits: commits(90, 'b') } };
  const first = setup(repos, { seeds: ['me/app', 'me/lib'] }), { query } = first.gh;
  first.gh.query = text => { if (text.includes('after:')) throw new UserError('GitHub asks us to slow down.'); return query(text); };
  await assert.rejects(first.read(), /slow down/);
  assert.deepEqual(first.saved.keys(), ['repo:me/lib']);
  const second = setup(repos, { seeds: ['me/app', 'me/lib'], saved: first.saved });
  const { commits: found, languages } = await second.read();
  assert.deepEqual([found.length, languages['me/lib'], languages['me/app'].n], [340, null, 'Go']);
  assert.deepEqual(second.gh.queries.map(historiesIn), [['me/app'], ['me/app'], ['me/app']]);
});

test('saves finished dates of a search for the next run', async () => {
  const repos = { 'team/closed': { unreadable: true, commits: commits(1500, 'a', { minutes: 5 * HOUR }) } };
  const first = setup(repos), { search } = first.gh;
  first.gh.search = p => { if (first.gh.searches.length > 14) throw new UserError('GitHub asks us to slow down.'); return search(p); };
  await assert.rejects(first.read(), /slow down/);
  const second = setup(repos, { saved: first.saved });
  assert.equal((await second.read()).commits.length, 1500);
  assert.ok(second.gh.searches.length < 10, `${second.gh.searches.length} searches`);
});

test('does not make the search text too long', async () => {
  const name = i => `an-organization-with-a-long-name/a-repository-with-a-long-name-${i}`;
  const repos = Object.fromEntries(Array.from({ length: 70 }, (_, i) => [name(i), { commits: commits(5, `r${i}-`, { minutes: 9 * HOUR }) }]));
  const known = setup(repos, { seeds: Object.keys(repos) });
  assert.equal((await known.read()).commits.length, 350);
  assert.equal(known.gh.searches.length, 2);
  const unknown = setup({ ...repos, 'me/hidden': { commits: commits(30, 'h') } }, { seeds: Object.keys(repos) });
  assert.equal((await unknown.read()).commits.length, 380);
  assert.ok(unknown.gh.searches.every(s => s.q.length < 4_300));
});

const early = n => commits(n, 'early', { committed: '2025-12-20T00:00:00Z' });

test('commits that search does not know never hide missing commits', async () => {
  const app = [...commits(150, 'a'), ...early(60)];
  const copy = setup({ 'me/app': { commits: app }, 'me/copy': { unindexed: true, commits: commits(150, 'a') } }, { seeds: ['me/copy'] });
  assert.equal((await copy.read()).commits.length, 210);
  const other = setup({ 'me/app': { commits: app }, 'me/other': { unindexed: true, commits: commits(60, 'b') } }, { seeds: ['me/other'] });
  assert.equal((await other.read()).commits.length, 270);
  const newer = setup({ 'me/app': { commits: [...app, ...commits(60, 'new', { from: late, unindexed: true })] } });
  assert.equal((await newer.read()).commits.length, 270);
});

test('new commits do not hide an unknown repository when the search text is full', async () => {
  const name = i => `an-organization-with-a-long-name/a-repository-with-a-long-name-${i}`;
  const repos = Object.fromEntries(Array.from({ length: 70 }, (_, i) => [name(i), { commits: commits(5, `r${i}-`, { from: late, minutes: 9 * HOUR }) }]));
  repos[name(0)].commits.push(...commits(40, 'new', { from: late, unindexed: true }));
  const t = setup({ ...repos, 'me/hidden': { commits: commits(30, 'h') } }, { seeds: Object.keys(repos) });
  assert.equal((await t.read()).commits.length, 420);
  assert.ok(t.gh.searches.every(s => s.q.length < 4_300));
});

test('finds missing commits when the search of the whole year is incomplete', async () => {
  const t = setup({ 'me/app': { commits: [...commits(150, 'a'), ...early(60)] } }), { search } = t.gh;
  t.gh.search = p => ({ ...search(p), incomplete_results: !skipped(p).length && wholeYear(p) });
  assert.equal((await t.read()).commits.length, 210);
  assert.deepEqual(t.incomplete, []);
});

test('says when the number of commits could not be checked', async () => {
  const t = setup({ 'me/app': { commits: [...commits(150, 'a'), ...early(60)] } }), { search } = t.gh;
  t.gh.search = p => ({ ...search(p), incomplete_results: !skipped(p).length });
  await t.read();
  assert.equal(t.incomplete.length, 1);
});

test('says when a search gives fewer commits than its total, and does not save it', async () => {
  const closed = setup({ 'team/closed': { unreadable: true, commits: commits(250, 'a') } }), { search } = closed.gh;
  closed.gh.search = p => p.page === 3 ? { ...search(p), items: [] } : search(p);
  assert.equal((await closed.read()).commits.length, 200);
  assert.equal(closed.incomplete.length, 1);
  assert.deepEqual(closed.saved.keys(), []);
  const cut = repo => {
    const t = setup({ 'me/app': repo }), { search } = t.gh;
    t.gh.search = p => ({ ...search(p), items: search(p).items.slice(0, 60) });
    return t;
  };
  const small = cut({ unreadable: true, commits: commits(80, 'a') });
  assert.equal((await small.read()).commits.length, 60);
  assert.equal(small.incomplete.length, 1);
  const readable = cut({ commits: commits(80, 'a') });
  assert.equal((await readable.read()).commits.length, 80);
  assert.deepEqual(readable.incomplete, []);
});

test('does not add old commits that search still has after a force push', async () => {
  const t = setup({ 'me/app': { commits: commits(150, 'new'), indexed: commits(150, 'old') } });
  assert.equal((await t.read()).commits.length, 150);
});

test('reads a known repository that search does not have, also for few commits', async () => {
  for (const n of [100, 101]) {
    const t = setup({ 'me/app': { commits: commits(n, 'a') }, 'me/new': { unindexed: true, commits: commits(60, 'b') } }, { seeds: ['me/new'] });
    assert.equal((await t.read()).commits.length, n + 60);
  }
});

test('gives no warning when the full search finds everything after an incomplete one', async () => {
  const t = setup({ 'me/app': { commits: [...commits(150, 'a'), ...early(60)] } }), { search } = t.gh;
  t.gh.search = p => ({ ...search(p), incomplete_results: skipped(p).length > 0 });
  assert.equal((await t.read()).commits.length, 210);
  assert.deepEqual(t.incomplete, []);
});

test('keeps commits from history when the search that checks them fails or is incomplete', async () => {
  const checked = (repos, change, seeds) => {
    const t = setup(repos, { seeds }), { search } = t.gh;
    t.gh.search = p => t.gh.searches.length > 1 ? change(search(p)) : search(p);
    return t;
  };
  const fail = () => { throw serverProblem(); }, incomplete = r => ({ ...r, incomplete_results: true });
  const all = { 'me/app': { commits: commits(950, 'a', { from: late }) }, 'me/old': { commits: commits(20, 'b') } };
  for (const change of [fail, incomplete]) {
    const t = checked(all, change, ['me/old']);
    assert.equal((await t.read()).commits.length, 970);
    assert.deepEqual(t.incomplete, []);
    const part = checked({ 'me/app': { commits: [...commits(150, 'a'), ...early(60)] } }, change);
    assert.ok((await part.read()).commits.length >= 150);
    assert.equal(part.incomplete.length, 1);
  }
  await assert.rejects(checked({ 'team/closed': { unreadable: true, commits: commits(950, 'a') } }, fail).read(), /has a problem/);
});

test('continues a search that leaves out repositories after a stop', async () => {
  const repos = { 'me/app': { commits: commits(150, 'a') }, 'team/closed': { unreadable: true, commits: commits(3000, 'b', { minutes: 150 }) } };
  const saved = memory(), needed = [];
  for (let run = 0; run < 2; run++) {
    const t = setup(repos, { seeds: ['me/app'], saved }), { search } = t.gh;
    t.gh.search = p => { if (!run && t.gh.searches.length > 30) throw new UserError('GitHub asks us to slow down.'); return search(p); };
    if (run) assert.equal((await t.read()).commits.length, 3150);
    else await assert.rejects(t.read(), /slow down/);
    needed.push(t.gh.searches.length);
  }
  assert.ok(needed[1] < 20, `${needed[1]} searches`);
  assert.doesNotMatch(saved.keys().filter(key => key.startsWith('search:')).join(), /me\/app/);
});

test('does not read years of later commits for an older year', async () => {
  const from = Date.UTC(2020, 0, 2), rebased = { committed: '2021-02-01T00:00:00Z' };
  const t = setup({ 'me/app': { commits: [...commits(120, 'a', { from }), ...commits(5, 'r', { from, ...rebased }), ...commits(2000, 'later', { from: Date.UTC(2022, 0, 1) })] } }, { year: { from: '2020-01-01', to: '2020-12-31' } });
  assert.equal((await t.read()).commits.length, 125);
  assert.equal(t.gh.queries.length, 2);
});

test('leaves a slow history request to be cut, without a wait', async () => {
  const t = setup({ 'me/app': { commits: commits(150, 'a') } });
  await t.read();
  assert.deepEqual(t.gh.queries.map(q => q.options), [{ retry: false }, { retry: false }]);
});

test('adds a commit that is newer than a saved history without a full search', async () => {
  const saved = memory(), repo = { commits: commits(250, 'a') };
  await setup({ 'me/app': repo }, { saved }).read();
  const t = setup({ 'me/app': { commits: [...repo.commits, ...commits(1, 'new', { from: late })] } }, { saved });
  assert.equal((await t.read()).commits.length, 251);
  assert.deepEqual([t.gh.searches.length, t.gh.queries.length], [2, 0]);
});
