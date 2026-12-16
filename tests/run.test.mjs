import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from '../scripts/run.mjs';
import { asCommand, commits, fakeGitHub, pullRequests } from './fake-github.mjs';

const root = mkdtempSync(join(tmpdir(), 'wrapped-'));
after(() => rmSync(root, { recursive: true, force: true }));
const today = new Date(2026, 1, 10);
const fakeGh = count => asCommand(fakeGitHub({ days: { 2026: [{ date: '2026-01-03', contributionCount: count }] }, priv: 0 }));
function setup(gh, ...argv) {
  const out = mkdtempSync(join(root, 'run-')), logs = [], prints = [], opened = [];
  const deps = { today, gh, wait: async () => {}, log: t => logs.push(t), print: t => prints.push(t), open: f => opened.push(f) };
  return { out, logs, prints, opened, go: () => run(['--out', out, ...argv], deps) };
}

test('builds the page, prints only its path, and deletes progress', async () => {
  const t = setup(fakeGh(7), '--year', '2026');
  await t.go();
  const page = join(t.out, 'github-wrapped-2026.html');
  assert.deepEqual(t.prints, [page]);
  assert.deepEqual(t.opened, [page]);
  assert.deepEqual(readdirSync(t.out), ['github-wrapped-2026.html']);
  assert.match(readFileSync(page, 'utf8'), /GitHub Wrapped 2026/);
  assert.match(t.logs[0], /Showing 2026.*--year/s);
});

test('keeps progress when one part failed', async () => {
  const good = fakeGh(7);
  const t = setup(args => args.join(' ').includes('search/commits') ? { status: 1, stderr: '', stdout: 'HTTP/2.0 502 X\n\n{"message":"Server Error"}' } : good(args), '--year', '2026');
  await t.go();
  assert.equal(t.prints.length, 1);
  assert.match(t.logs.join('\n'), /Note: Could not read commits/);
  assert.deepEqual(readdirSync(t.out).sort(), ['.progress-me-2026.json', 'github-wrapped-2026.html']);
});

test('only the owner can read the page, also when it replaces an older one', { skip: process.platform === 'win32' && 'Windows has no such rights' }, async () => {
  const t = setup(fakeGh(7), '--year', '2026'), page = join(t.out, 'github-wrapped-2026.html'), rights = () => statSync(page).mode & 0o777;
  await t.go();
  assert.equal(rights(), 0o600);
  chmodSync(page, 0o644);
  await t.go();
  assert.equal(rights(), 0o600);
});

test('replaces a page that cannot be written to', async () => {
  const t = setup(fakeGh(7), '--year', '2026'), page = join(t.out, 'github-wrapped-2026.html');
  writeFileSync(page, 'old');
  chmodSync(page, 0o400);
  await t.go();
  assert.match(readFileSync(page, 'utf8'), /GitHub Wrapped 2026/);
});

test('the page without names does not replace the full page', async () => {
  const t = setup(fakeGh(7), '--year', '2026', '--hide-names');
  writeFileSync(join(t.out, 'github-wrapped-2026.html'), 'full');
  await t.go();
  assert.deepEqual(t.prints, [join(t.out, 'github-wrapped-2026-no-names.html')]);
  assert.equal(readFileSync(join(t.out, 'github-wrapped-2026.html'), 'utf8'), 'full');
});

function breakProgress(t) {
  const file = join(t.out, '.progress-me-2026.json');
  rmSync(file, { recursive: true });
  mkdirSync(file);
}

test('still builds the page when the progress file breaks during the run', async () => {
  const good = fakeGh(7);
  let broken = false;
  const t = setup(args => {
    if (!broken && args.join(' ').includes('is:pr')) { broken = true; breakProgress(t); }
    return good(args);
  }, '--year', '2026');
  await t.go();
  assert.deepEqual(t.prints, [join(t.out, 'github-wrapped-2026.html')]);
  const logs = t.logs.join('\n');
  assert.equal(logs.match(/Progress could not be saved/g).length, 1);
  assert.match(logs, /Could not delete .*\.progress-me-2026\.json/);
  assert.doesNotMatch(logs, /Could not read/);
});

test('does not say that progress is saved when it is not', async () => {
  const good = fakeGh(7);
  const t = setup(args => {
    const call = args.join(' ');
    if (call.includes('is:pr')) breakProgress(t);
    if (!call.includes('search/commits')) return good(args);
    return { status: 1, stderr: '', stdout: 'HTTP/2.0 429 X\n\n{"message":"rate limit"}' };
  }, '--year', '2026');
  await assert.rejects(t.go(), error => /slow down/.test(error.message) && /Progress could not be saved/.test(error.message) && !/Progress is saved/.test(error.message));
});

test('does not open the browser with --no-open', async () => {
  const t = setup(fakeGh(7), '--year', '2026', '--no-open');
  await t.go();
  assert.deepEqual(t.opened, []);
});

test('explains a folder that cannot be written before it reads the year', async () => {
  const calls = [], good = fakeGh(7);
  const t = setup(args => { calls.push(args); return good(args); }, '--year', '2026', '--out', fileURLToPath(import.meta.url));
  await assert.rejects(t.go(), /Cannot write to .*--out/s);
  assert.equal(calls.length, 1);
});

test('explains a year without contributions', async () => {
  const t = setup(fakeGh(0), '--year', '2026');
  await assert.rejects(t.go(), /no contributions in 2026.*--year/s);
  assert.deepEqual(t.prints, []);
  assert.deepEqual(readdirSync(t.out), []);
});

test('the command shows help and explains wrong options', () => {
  const start = (...args) => spawnSync(process.execPath, ['scripts/wrapped.mjs', ...args], { encoding: 'utf8' });
  const help = start('--help');
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--hide-names/);
  assert.ok(help.stdout.includes('Usage: npx --allow-git=root github:TeeThanakit/github-wrapped [options]\n'));
  const wrong = start('--wrong');
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /--help/);
  assert.doesNotMatch(wrong.stderr, /at .*\.mjs/);
});

test('an unexpected error shows its stack only with DEBUG', () => {
  const broken = join(root, 'broken.cjs');
  writeFileSync(broken, "require('node:child_process').spawnSync = () => { throw new Error('Something broke'); };\nrequire('node:module').syncBuiltinESMExports();");
  const start = debug => {
    const env = { ...process.env };
    delete env.DEBUG;
    return spawnSync(process.execPath, ['--require', broken, 'scripts/wrapped.mjs', '--out', root], { encoding: 'utf8', env: debug ? { ...env, DEBUG: '1' } : env });
  };
  const plain = start(false);
  assert.equal(plain.status, 1);
  assert.match(plain.stderr, /\nSomething broke\nRun the same command again\.\n$/);
  assert.doesNotMatch(plain.stderr, /at .*\.mjs/);
  assert.match(start(true).stderr, /Something broke\n.*at .*github\.mjs/s);
});

const active = fakeGitHub({
  days: { 2026: [{ date: '2026-01-05', contributionCount: 11 }] }, priv: 4,
  repos: {
    'acme/secret-rocket': { priv: true, commits: commits(3, 'a') }, 'me/open-kite': { commits: commits(2, 'b') }, 'acme/hidden-lab': { priv: true, commits: commits(1, 'c') },
  },
  opened: pullRequests(5, { mergedAt: '2026-01-07T10:00:00Z', reviewers: ['kim-example'] }), reviewed: pullRequests(3, { author: 'kim-example' }),
});
const activeGh = args => args.join(' ').includes('y2025:') ? { status: 1, stderr: '', stdout: 'HTTP/2.0 400 X\n\n{"message":"Bad request"}' } : asCommand(active)(args);

async function activePage(...argv) {
  const t = setup(activeGh, '--year', '2026', ...argv);
  await t.go();
  const html = readFileSync(t.prints[0], 'utf8');
  return { html, story: JSON.parse(html.match(/<script type="application\/json" id="story">(.*?)<\/script>/s)[1]) };
}

test('--hide-names removes private names from the written page', async () => {
  const { html, story } = await activePage('--hide-names');
  for (const name of ['secret-rocket', 'hidden-lab', 'acme', 'kim-example']) assert.ok(!html.includes(name), name);
  assert.deepEqual(story.repos, [
    { n: 'Private repository 1', c: 3, priv: true }, { n: 'open-kite', c: 2, priv: false }, { n: 'Private repository 2', c: 1, priv: true },
  ]);
  assert.deepEqual([story.commits, story.priv, story.missing], [6, 4, ['last year']]);
  assert.deepEqual(story.mate, { login: null, you: 3, them: 5 });
});

test('the written page shows names without --hide-names', async () => {
  const { story } = await activePage();
  assert.deepEqual(story.repos.map(r => [r.n, r.priv]), [['acme/secret-rocket', true], ['me/open-kite', false], ['acme/hidden-lab', true]]);
  assert.deepEqual(story.mate, { login: 'kim-example', you: 3, them: 5 });
});

const HOUR = 3_600_000, progressIn = t => join(t.out, '.progress-me-2026.json');
const save = (t, parts, year = 2026) => writeFileSync(join(t.out, `.progress-me-${year}.json`), JSON.stringify({ parts }));

test('reads histories with the node id of the account', async () => {
  const fake = fakeGitHub({ repos: { 'me/app': { commits: commits(150, 'a') } } }), calls = [];
  await setup(args => { calls.push(args.join(' ')); return asCommand(fake)(args); }, '--year', '2026').go();
  assert.ok(calls.some(call => call.includes('author:{id:"ID1"}')));
  assert.equal(calls.filter(call => call.includes('search/commits')).length, 2);
});

test('uses saved parts of a finished year for one day, and says when they were saved', async () => {
  const fake = fakeGitHub({ days: { 2020: [{ date: '2020-01-05', contributionCount: 5 }] } });
  const t = setup(asCommand(fake), '--year', '2020'), pull = { createdAt: '2020-02-01T00:00:00Z', mergedAt: null, closed: false, repo: null, reviewers: [] };
  save(t, { 'opened:2020-01-01..2020-12-31': { at: Date.now() - 10 * HOUR, value: [pull, pull, pull] } }, 2020);
  await t.go();
  assert.match(readFileSync(t.prints[0], 'utf8'), /"opened":3/);
  assert.match(t.logs.join('\n'), /Note: Some data was saved at \d{4}-\d\d-\d\d \d\d:\d\d\. To read everything again, add --fresh\./);
});

test('says when saved progress is too old', async () => {
  const t = setup(fakeGh(7), '--year', '2026');
  save(t, { 'opened:2026-01-01..2026-02-10': { at: Date.now() - 3 * HOUR, value: [] } });
  await t.go();
  assert.match(t.logs.join('\n'), /Saved progress that is too old is not used/);
  assert.doesNotMatch(t.logs.join('\n'), /Some data was saved/);
  const fresh = setup(fakeGh(7), '--year', '2026');
  await fresh.go();
  assert.doesNotMatch(fresh.logs.join('\n'), /too old|Some data was saved/);
});

test('a saved note does not become newer at each start', async () => {
  const good = fakeGh(7), at = Date.now() - 1.5 * HOUR;
  const t = setup(args => args.includes('search/commits') ? { status: 1, stderr: '', stdout: 'HTTP/2.0 400 X\n\n{"message":"Bad request"}' } : good(args), '--year', '2026');
  save(t, { notes: { at, value: ['An old note.'] } });
  await t.go();
  assert.match(t.logs.join('\n'), /Note: An old note\./);
  assert.equal(JSON.parse(readFileSync(progressIn(t), 'utf8')).parts.notes.at, at);
});
