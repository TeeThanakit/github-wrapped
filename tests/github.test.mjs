import test from 'node:test';
import assert from 'node:assert/strict';
import { createGitHub, ghEnvironment, parseResponse } from '../scripts/github.mjs';

const reply = (body, { status = 0, code = 200, headers = [], stderr = '' } = {}) => ({
  status, stderr, stdout: [`HTTP/2.0 ${code} X`, ...headers, '', JSON.stringify(body)].join('\r\n'),
});
function setup(replies, seconds = 0) {
  const waits = [], calls = [];
  let time = 1_000_000;
  const gh = createGitHub({
    run: args => { calls.push(args); time += seconds * 1000; return replies.length > 1 ? replies.shift() : replies[0]; },
    wait: async ms => { waits.push(ms); time += ms; },
    now: () => time, log: () => {},
  });
  return { gh, waits, calls };
}

test('separates headers and body', () => {
  const r = parseResponse('HTTP/2.0 200 OK\r\nRetry-After: 5\r\n\r\n{"a":1}');
  assert.deepEqual([r.code, r.headers['retry-after'], r.body.a], [200, '5', 1]);
});

test('removes settings that change the output of gh, and keeps the others', () => {
  const env = ghEnvironment({ CLICOLOR_FORCE: '1', clicolor_force: '1', GH_FORCE_TTY: '100%', GH_DEBUG: 'api', DEBUG: '1', GH_HOST: 'other.example', GH_TOKEN: 'invented', PATH: 'p' });
  assert.deepEqual(env, { GH_TOKEN: 'invented', PATH: 'p', GH_HOST: 'github.com', GH_PROMPT_DISABLED: '1', NO_COLOR: '1', GH_PAGER: '' });
});

const limited = (headers = []) => reply({ message: 'You have exceeded a secondary rate limit' }, { status: 1, code: 403, headers });

test('returns the body without a pause', async () => {
  const { gh, waits, calls } = setup([reply({ data: { ok: 1 } })]);
  await gh.searchCommits({ q: 'a b', page: 2 });
  assert.deepEqual(await gh.graphql('query'), { ok: 1 });
  assert.deepEqual(await gh.graphql('query'), { ok: 1 });
  assert.deepEqual(waits, []);
  assert.deepEqual(calls[0], ['api', '-i', '-X', 'GET', 'search/commits', '-f', 'q=a b', '-f', 'page=2']);
});

test('starts commit searches at least 2 seconds apart', async () => {
  const { gh, waits } = setup([reply({ ok: 1 })], .5);
  await gh.searchCommits({});
  await gh.searchCommits({});
  assert.deepEqual(waits, [1500]);
  const slow = setup([reply({ data: {} })], 3);
  await slow.gh.searchCommits({});
  await slow.gh.searchCommits({});
  assert.deepEqual(slow.waits, []);
});

test('goes slower for the rest of the run after a limit', async () => {
  const { gh, waits } = setup([limited(), reply({ data: {} })]);
  await gh.graphql('query');
  await gh.graphql('query');
  assert.deepEqual(waits, [60_000, 1500, 1500]);
  const search = setup([limited(), reply({ ok: 1 })], 1);
  await search.gh.searchCommits({});
  await search.gh.searchCommits({});
  assert.deepEqual(search.waits, [60_000, 9000]);
});

test('can leave a server problem to the caller, but still waits for a limit', async () => {
  const down = reply({ message: 'We could not respond to your request in time.' }, { status: 1, code: 504 });
  const first = setup([down]);
  await assert.rejects(first.gh.graphql('query', {}, { retry: false }), { partOnly: true });
  assert.deepEqual([first.calls.length, first.waits], [1, []]);
  const second = setup([limited(), reply({ data: { ok: 1 } })]);
  assert.deepEqual(await second.gh.graphql('query', {}, { retry: false }), { ok: 1 });
  const both = setup([limited(), down, down, reply({ data: { ok: 1 } })]);
  await assert.rejects(both.gh.graphql('query', {}, { retry: false }), { partOnly: true });
  assert.equal(both.calls.length, 2);
});

test('waits for the time GitHub gives, then tries again', async () => {
  const { gh, waits } = setup([limited(['Retry-After: 30']), limited(['X-RateLimit-Remaining: 0', 'X-RateLimit-Reset: 1120']), limited(), reply({ ok: 1 })]);
  assert.deepEqual(await gh.rest('x'), { ok: 1 });
  assert.deepEqual(waits, [30_000, 91_000, 60_000]);
});

test('stops after 4 more tries', async () => {
  const { gh, calls } = setup([reply({ message: 'API rate limit exceeded' }, { status: 1, code: 403 })]);
  await assert.rejects(gh.rest('x'), { partOnly: false, message: /slow down.*again later\. Progress is saved for 2 hours\./ });
  assert.equal(calls.length, 5);
});

test('stops at once when the wait is too long', async () => {
  const { gh, calls } = setup([reply({ message: 'API rate limit exceeded' }, { status: 1, code: 403, headers: ['Retry-After: 3000'] })]);
  await assert.rejects(gh.rest('x'), /50 minutes/);
  assert.equal(calls.length, 1);
});

test('uses the GitHub clock for the reset time', async () => {
  const headers = ['Date: Thu, 01 Jan 2026 00:00:00 GMT', 'X-RateLimit-Remaining: 0', `X-RateLimit-Reset: ${Date.UTC(2026, 0, 1) / 1000 + 30}`];
  const { gh, waits } = setup([reply({ message: 'API rate limit exceeded' }, { status: 1, code: 403, headers }), reply({ ok: 1 })]);
  await gh.rest('x');
  assert.deepEqual(waits, [31_000]);
});

test('tries again after a server problem, and does not call it a limit', async () => {
  const down = reply({ message: 'Server Error' }, { status: 1, code: 502 });
  const first = setup([down, reply({ ok: 1 })]);
  assert.deepEqual(await first.gh.rest('x'), { ok: 1 });
  assert.deepEqual(first.waits, [15_000]);
  await assert.rejects(setup([down]).gh.rest('x'), { partOnly: true, message: /problem \(status 502\).*again later/ });
});

test('explains missing tool, sign-in and network', async t => {
  const saved = { GH_TOKEN: process.env.GH_TOKEN, GITHUB_TOKEN: process.env.GITHUB_TOKEN };
  t.after(() => Object.entries(saved).forEach(([k, v]) => v === undefined ? delete process.env[k] : process.env[k] = v));
  delete process.env.GH_TOKEN;
  delete process.env.GITHUB_TOKEN;
  const fails = (r, text) => assert.rejects(setup([r]).gh.rest('x'), text);
  await fails({ missing: true, stdout: '', stderr: '' }, /cli\.github\.com/);
  await fails({ status: 4, stdout: '', stderr: 'run: gh auth login' }, /gh auth login/);
  await fails(reply({ message: 'Bad credentials' }, { status: 1, code: 401 }), /gh auth login/);
  await fails({ status: 1, stdout: '', stderr: 'error connecting to api.github.com' }, /connection/);
  await fails({ status: null, stdout: '', stderr: 'spawnSync gh ETIMEDOUT' }, /connection/);
  process.env.GH_TOKEN = 'invented';
  await fails(reply({ message: 'Bad credentials' }, { status: 1, code: 401 }), /GH_TOKEN/);
});

test('keeps partial GraphQL data and remembers blocked access', async () => {
  const body = { data: { a: { x: 1 }, b: null }, errors: [{ message: 'Resource protected by organization SAML enforcement.' }] };
  const { gh } = setup([reply(body, { status: 1 })]);
  assert.deepEqual(await gh.graphql('query', {}), body.data);
  assert.equal(gh.blocked, true);
});

test('remembers items that a token cannot read', async () => {
  const body = { data: { r0: null }, errors: [{ type: 'FORBIDDEN', message: 'Resource not accessible by personal access token' }] };
  const { gh } = setup([reply(body, { status: 1 })]);
  await gh.graphql('query');
  assert.equal(gh.blocked, true);
});

test('returns data when every item is missing', async () => {
  const body = { data: { r0: null }, errors: [{ type: 'NOT_FOUND', message: 'Could not resolve to a Repository' }] };
  assert.deepEqual(await setup([reply(body, { status: 1 })]).gh.graphql('query'), { r0: null });
});

test('does not accept partial data after a server problem', async () => {
  const broken = reply({ data: { search: { nodes: [null] } }, errors: [{ message: 'Something went wrong while executing your query.' }] }, { status: 1 });
  const { gh, calls } = setup([broken, reply({ data: { search: { nodes: [1] } } })]);
  assert.deepEqual(await gh.graphql('query'), { search: { nodes: [1] } });
  assert.equal(calls.length, 2);
});

test('notices partial search results', async () => {
  const { gh } = setup([reply({ items: [] }, { headers: ['X-GitHub-SSO: partial-results; organizations=1'] })]);
  await gh.rest('x');
  assert.equal(gh.blocked, true);
});

test('reports other errors', async () => {
  await assert.rejects(setup([reply({ message: 'Validation Failed', errors: [{ message: 'The query is too long' }] }, { status: 1, code: 422 })]).gh.rest('x'), /Validation Failed The query is too long/);
});
