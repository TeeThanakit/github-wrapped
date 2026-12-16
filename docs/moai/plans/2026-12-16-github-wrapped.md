# GitHub Wrapped Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or build to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One command reads a person's GitHub year, private work included, and opens a self-contained story page with a share card.

**Architecture:** A Node command line tool calls `gh`, reduces the records to one story object, and writes one HTML file. Fetching, calculating and page building are separate modules, so every number can be tested without GitHub. The slides come from the approved mockup in `mockups/story`.

**Tech Stack:** Node 18.3 or newer (ES modules, `node:test`), GitHub CLI (`gh`), plain HTML, CSS and JavaScript. No runtime or development dependencies. The Mona Sans font is included as a file.

**Spec:** `docs/moai/specs/2026-12-16-github-wrapped-design.md`

---

## Rules for every task

- Work in the repository folder. Commands below are for Git Bash.
- Write few comments. Add one only when the reason is not clear from the code.
- Never commit real data. `mockups/story/data.local.js` is ignored by git. Keep it so.
- Use invented names in tests, fixtures, documents and commit messages.
- End every commit message with the attribution line that the session gives.
- The repository already has the correct author name and email in its own git settings. Do not change them.
- Do not create a GitHub repository and do not push.

## File map

| File | Responsibility |
|---|---|
| `package.json`, `LICENSE`, `.license-exceptions` | Package details and licences |
| `assets/fonts/` | Mona Sans files and licence |
| `scripts/wrapped.mjs` | Checks the Node version, then starts `run.mjs` |
| `scripts/run.mjs` | Joins the steps, prints messages, opens the page |
| `scripts/options.mjs` | Options, default year, `UserError` |
| `scripts/github.mjs` | Calls `gh`, waits, retries, explains errors |
| `scripts/progress.mjs` | Saves and loads finished parts |
| `scripts/collect.mjs` | Decides what to fetch and reduces each record |
| `scripts/stats.mjs` | Raw records to story object |
| `scripts/page.mjs` | Story object to one HTML file |
| `assets/template.html`, `styles.css`, `slides.js`, `card.js`, `player.js` | The page |
| `tests/fixtures.mjs`, `tests/browser.mjs`, `tests/*.test.mjs` | Invented data, helper, tests |
| `SKILL.md`, `README.md`, `docs/images/` | Instructions |

`run.mjs`, `options.mjs`, `progress.mjs` and `collect.mjs` are additions to the table in the spec. They keep each file to one job.

---

### Task 1: Package, licences and font

**Files:**
- Create: `package.json`, `LICENSE`, `.license-exceptions`, `.gitattributes`, `assets/fonts/mona-sans-latin.woff2`, `assets/fonts/mona-sans-latin-ext.woff2`, `assets/fonts/OFL.txt`

The owner approved `@fontsource-variable/mona-sans` 5.3.1 (OFL-1.1) in the conversation on 2026-12-16. Gate output before approval: `BLOCK npm @fontsource-variable/mona-sans@5.3.1 OFL-1.1`. It is copied as files. It is not a dependency in `package.json`.

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "github-wrapped",
  "version": "1.0.0",
  "description": "Your year on GitHub as a story, private work included. Runs on your computer.",
  "type": "module",
  "bin": { "github-wrapped": "scripts/wrapped.mjs" },
  "files": ["scripts", "assets", "SKILL.md"],
  "engines": { "node": ">=18.3" },
  "scripts": { "test": "node --test" },
  "license": "MIT"
}
```

- [ ] **Step 2: Create `LICENSE`**

```text
MIT License

Copyright (c) 2026 TeeThanakit

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

The Mona Sans font files in assets/fonts are licensed separately under the
SIL Open Font License 1.1. See assets/fonts/OFL.txt.
```

- [ ] **Step 3: Create `.license-exceptions` and `.gitattributes`**

`.license-exceptions`:

```text
npm/@fontsource-variable/mona-sans OFL-1.1  # Font files included in the page, with licence text. Approved by TeeThanakit, 2026-12-16
```

`.gitattributes` (the command must have LF line endings to run on Mac and Linux):

```text
* text=auto eol=lf
*.woff2 binary
*.png binary
```

- [ ] **Step 4: Copy the font files from the approved package**

```bash
T=$(mktemp -d) && (cd "$T" && npm pack --silent @fontsource-variable/mona-sans@5.3.1 && tar -xzf *.tgz && ls package/files | grep -E 'latin(-ext)?-wght-normal')
mkdir -p assets/fonts
cp "$T/package/files/mona-sans-latin-wght-normal.woff2" assets/fonts/mona-sans-latin.woff2
cp "$T/package/files/mona-sans-latin-ext-wght-normal.woff2" assets/fonts/mona-sans-latin-ext.woff2
cp "$T/package/LICENSE" assets/fonts/OFL.txt
head -5 assets/fonts/OFL.txt && ls -l assets/fonts
```

Expected: two file names are listed, the licence text names the SIL Open Font License, and both fonts are larger than 5 KB. If a file name is different, use the name from `package/files` that contains `latin`, `wght` and `normal`.

- [ ] **Step 5: Commit**

```bash
git add package.json LICENSE .license-exceptions .gitattributes assets/fonts
git commit -m "chore: add package details, licences and font"
```

---

### Task 2: Options and default year

**Files:**
- Create: `scripts/options.mjs`
- Test: `tests/options.test.mjs`

- [ ] **Step 1: Write the failing test**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOptions, defaultYear, UserError } from '../scripts/options.mjs';

const march = new Date(2027, 2, 1);

test('January and February use the previous year', () => {
  assert.equal(defaultYear(new Date(2027, 0, 5)), 2026);
  assert.equal(defaultYear(new Date(2027, 1, 28)), 2026);
  assert.equal(defaultYear(march), 2027);
});

test('reads every option', () => {
  const o = parseOptions(['--year', '2025', '--hide-names', '--out', 'x', '--no-open', '--fresh'], march);
  assert.equal(o.year, 2025);
  assert.equal(o.hideNames, true);
  assert.equal(o.open, false);
  assert.equal(o.fresh, true);
  assert.match(o.out, /x$/);
});

test('has safe defaults', () => {
  const o = parseOptions([], march);
  assert.deepEqual([o.year, o.hideNames, o.open, o.fresh, o.help], [2027, false, true, false, false]);
  assert.match(o.out, /github-wrapped$/);
  assert.equal(parseOptions(['--out', ''], march).out, o.out);
});

test('explains wrong input', () => {
  assert.throws(() => parseOptions(['--wrong'], march), UserError);
  for (const year of ['26', 'abcd', '2007', '2028']) assert.throws(() => parseOptions(['--year', year], march), /--year/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test tests/options.test.mjs`
Expected: FAIL with `Cannot find module` for `scripts/options.mjs`

- [ ] **Step 3: Write `scripts/options.mjs`**

```js
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

export class UserError extends Error {}

export const HELP = `GitHub Wrapped: your year on GitHub as a story.

Usage: github-wrapped [options]

  --year <year>    Year to show. Default: the current year, or the previous year in January and February
  --hide-names     Replace private repository names and the teammate name
  --out <folder>   Output folder. Default: ~/github-wrapped
  --no-open        Do not open the browser
  --fresh          Ignore saved progress
  --help           Show this help

You need the GitHub CLI (https://cli.github.com), signed in with: gh auth login`;

const FIRST_YEAR = 2008;

export const defaultYear = today => today.getFullYear() - (today.getMonth() < 2 ? 1 : 0);

export function parseOptions(argv, today) {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        year: { type: 'string' },
        'hide-names': { type: 'boolean' },
        out: { type: 'string' },
        'no-open': { type: 'boolean' },
        fresh: { type: 'boolean' },
        help: { type: 'boolean' },
      },
    }));
  } catch (error) {
    throw new UserError(`${error.message}\nRun the command with --help to see the options.`);
  }
  const year = values.year === undefined ? defaultYear(today) : Number(values.year);
  if (!Number.isInteger(year) || year < FIRST_YEAR || year > today.getFullYear()) {
    throw new UserError(`--year must be a year from ${FIRST_YEAR} to ${today.getFullYear()}.`);
  }
  return {
    year,
    hideNames: Boolean(values['hide-names']),
    out: resolve(values.out || join(homedir(), 'github-wrapped')),
    open: !values['no-open'],
    fresh: Boolean(values.fresh),
    help: Boolean(values.help),
  };
}
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test tests/options.test.mjs`
Expected: 4 tests pass

- [ ] **Step 5: Commit**

```bash
git add scripts/options.mjs tests/options.test.mjs
git commit -m "feat: read options and choose the year"
```

---

### Task 3: Calls to GitHub

**Files:**
- Create: `scripts/github.mjs`
- Test: `tests/github.test.mjs`

Facts checked with `gh` 2.101.0:
- `gh api -i` prints the status line and headers, an empty line, then the body. It does this for errors too.
- A missing sign-in gives exit code 4 and no headers.
- A GraphQL request that partly fails gives exit code 1, but the body still has `data`.

- [ ] **Step 1: Write the failing test**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGitHub, parseResponse } from '../scripts/github.mjs';

const reply = (body, { status = 0, code = 200, headers = [], stderr = '' } = {}) => ({
  status, stderr, stdout: [`HTTP/2.0 ${code} X`, ...headers, '', JSON.stringify(body)].join('\r\n'),
});
function setup(replies) {
  const waits = [], calls = [];
  const gh = createGitHub({
    run: args => { calls.push(args); return replies.length > 1 ? replies.shift() : replies[0]; },
    wait: async ms => { waits.push(ms); },
    now: () => 1_000_000, log: () => {},
  });
  return { gh, waits, calls };
}

test('separates headers and body', () => {
  const r = parseResponse('HTTP/2.0 200 OK\r\nRetry-After: 5\r\n\r\n{"a":1}');
  assert.deepEqual([r.code, r.headers['retry-after'], r.body.a], [200, '5', 1]);
});

test('returns the body and pauses after a request', async () => {
  const { gh, waits, calls } = setup([reply({ ok: 1 })]);
  assert.deepEqual(await gh.rest('search/commits', { q: 'a b', page: 2 }, 500), { ok: 1 });
  assert.deepEqual(waits, [500]);
  assert.deepEqual(calls[0], ['api', '-i', '-X', 'GET', 'search/commits', '-f', 'q=a b', '-f', 'page=2']);
});

test('waits for the time GitHub gives, then tries again', async () => {
  const limit = headers => reply({ message: 'You have exceeded a secondary rate limit' }, { status: 1, code: 403, headers });
  const { gh, waits } = setup([limit(['Retry-After: 30']), limit(['X-RateLimit-Remaining: 0', 'X-RateLimit-Reset: 1090']), limit([]), reply({ ok: 1 })]);
  assert.deepEqual(await gh.rest('x', {}, 0), { ok: 1 });
  assert.deepEqual(waits.filter(Boolean), [30_000, 91_000, 60_000]);
});

test('stops after 4 more tries', async () => {
  const { gh, calls } = setup([reply({ message: 'API rate limit exceeded' }, { status: 1, code: 403 })]);
  await assert.rejects(gh.rest('x', {}, 0), { partOnly: false, message: /slow down.*again later\. Progress is saved/ });
  assert.equal(calls.length, 5);
});

test('stops at once when the wait is too long', async () => {
  const { gh, calls } = setup([reply({ message: 'API rate limit exceeded' }, { status: 1, code: 403, headers: ['Retry-After: 3000'] })]);
  await assert.rejects(gh.rest('x', {}, 0), /50 minutes/);
  assert.equal(calls.length, 1);
});

test('uses the GitHub clock for the reset time', async () => {
  const headers = ['Date: Thu, 01 Jan 2026 00:00:00 GMT', 'X-RateLimit-Remaining: 0', `X-RateLimit-Reset: ${Date.UTC(2026, 0, 1) / 1000 + 30}`];
  const { gh, waits } = setup([reply({ message: 'API rate limit exceeded' }, { status: 1, code: 403, headers }), reply({ ok: 1 })]);
  await gh.rest('x', {}, 0);
  assert.deepEqual(waits.filter(Boolean), [31_000]);
});

test('tries again after a server problem, and does not call it a limit', async () => {
  const down = reply({ message: 'Server Error' }, { status: 1, code: 502 });
  const first = setup([down, reply({ ok: 1 })]);
  assert.deepEqual(await first.gh.rest('x', {}, 0), { ok: 1 });
  assert.deepEqual(first.waits.filter(Boolean), [15_000]);
  await assert.rejects(setup([down]).gh.rest('x', {}, 0), { partOnly: true, message: /problem \(status 502\).*again later/ });
});

test('explains missing tool, sign-in and network', async t => {
  const saved = { GH_TOKEN: process.env.GH_TOKEN, GITHUB_TOKEN: process.env.GITHUB_TOKEN };
  t.after(() => Object.entries(saved).forEach(([k, v]) => v === undefined ? delete process.env[k] : process.env[k] = v));
  delete process.env.GH_TOKEN;
  delete process.env.GITHUB_TOKEN;
  const fails = (r, text) => assert.rejects(setup([r]).gh.rest('x', {}, 0), text);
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
  await gh.rest('x', {}, 0);
  assert.equal(gh.blocked, true);
});

test('reports other errors', async () => {
  await assert.rejects(setup([reply({ message: 'Validation Failed', errors: [{ message: 'The query is too long' }] }, { status: 1, code: 422 })]).gh.rest('x', {}, 0), /Validation Failed The query is too long/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test tests/github.test.mjs`
Expected: FAIL with `Cannot find module` for `scripts/github.mjs`

- [ ] **Step 3: Write `scripts/github.mjs`**

```js
import { spawnSync } from 'node:child_process';
import { UserError } from './options.mjs';

const MORE_TRIES = 4;
const DEFAULT_WAIT = 60_000;
const SERVER_WAIT = 15_000;
const LONGEST_WAIT = 15 * 60_000;
const CALL_TIMEOUT = 120_000;
const GRAPHQL_PAUSE = 1_500;
const BLOCKED = /SAML|OAuth App access restrictions|IP allow list/i;
const SERVER_PROBLEM = /something went wrong|timed? ?out/i;

const noAccess = error => ['FORBIDDEN', 'NOT_FOUND'].includes(error.type) || BLOCKED.test(error.message);

export const sleep = ms => new Promise(done => setTimeout(done, ms));

export function runGh(args) {
  const r = spawnSync('gh', args, {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    timeout: CALL_TIMEOUT,
    env: { ...process.env, GH_HOST: 'github.com', GH_PROMPT_DISABLED: '1', NO_COLOR: '1', GH_PAGER: '' },
  });
  return { missing: r.error?.code === 'ENOENT', status: r.status, stdout: r.stdout ?? '', stderr: r.stderr || r.error?.message || '' };
}

export function parseResponse(text) {
  const clean = text.replace(/\r\n/g, '\n'), cut = clean.indexOf('\n\n');
  if (!clean.startsWith('HTTP/') || cut < 0) return { code: 0, headers: {}, body: null };
  const [first, ...lines] = clean.slice(0, cut).split('\n');
  const headers = Object.fromEntries(lines.map(line => {
    const at = line.indexOf(':');
    return [line.slice(0, at).toLowerCase(), line.slice(at + 1).trim()];
  }));
  let body = null;
  try { body = JSON.parse(clean.slice(cut + 2)); } catch { /* An empty or broken body is handled as an error below. */ }
  return { code: Number(first.split(' ')[1]), headers, body };
}

function signIn() {
  const token = ['GH_TOKEN', 'GITHUB_TOKEN'].find(name => process.env[name]);
  return new UserError(token
    ? `GitHub does not accept the token in the ${token} environment variable. Remove or replace it, then try again.`
    : 'You are not signed in to GitHub. Run this command, then try again:\n  gh auth login');
}

export function createGitHub({ run = runGh, wait = sleep, now = Date.now, log = console.error } = {}) {
  const state = { blocked: false };

  const waitTime = headers => {
    if (headers['retry-after']) return Number(headers['retry-after']) * 1000;
    if (headers['x-ratelimit-remaining'] === '0') return Math.max(0, Number(headers['x-ratelimit-reset']) * 1000 - (Date.parse(headers.date) || now())) + 1000;
    return DEFAULT_WAIT;
  };

  async function request(args, pause) {
    for (let tries = 0; ; tries++) {
      const r = run(['api', '-i', ...args]);
      if (r.missing) throw new UserError('The GitHub CLI (gh) is not installed. Get it from https://cli.github.com, then run:\n  gh auth login');
      if (r.status === 4) throw signIn();
      const { code, headers, body } = parseResponse(r.stdout);
      if (code === 401) throw signIn();
      if (!code || r.status === null) throw new UserError(`Could not reach GitHub. Check your connection, then run the command again.\n${r.stderr.trim()}`);

      const errors = body?.errors ?? [];
      const message = [body?.message, ...errors.map(e => e.message)].filter(Boolean).join(' ') || r.stderr.trim();
      if (headers['x-github-sso']?.startsWith('partial-results') || errors.some(e => e.type === 'FORBIDDEN') || (r.status && BLOCKED.test(message))) state.blocked = true;
      if ((r.status === 0 && body) || (body?.data && errors.length && errors.every(noAccess))) {
        await wait(pause);
        return body;
      }

      const limited = code === 429 || /rate limit/i.test(message);
      if (!limited && code < 500 && !SERVER_PROBLEM.test(message)) throw new Error(message || `GitHub returned status ${code}`);
      const ms = limited ? waitTime(headers) : SERVER_WAIT;
      const reason = limited ? 'GitHub asks us to slow down.' : `GitHub has a problem${code >= 500 ? ` (status ${code})` : ''}.`;
      if (tries === MORE_TRIES || ms > LONGEST_WAIT) {
        const when = ms > LONGEST_WAIT ? `in about ${Math.ceil(ms / 60_000)} minutes` : 'later';
        const error = new UserError(`${reason} Run the same command again ${when}.${limited ? ' Progress is saved.' : ''}`);
        throw Object.assign(error, { partOnly: !limited });
      }
      log(`${reason} Trying again in ${Math.ceil(ms / 1000)} seconds.`);
      await wait(ms);
    }
  }

  const fields = values => Object.entries(values).filter(([, v]) => v != null).flatMap(([k, v]) => ['-f', `${k}=${v}`]);
  return {
    get blocked() { return state.blocked; },
    rest: (path, params = {}, pause = 0) => request(['-X', 'GET', path, ...fields(params)], pause),
    graphql: async (query, variables = {}) => (await request(['graphql', ...fields({ query, ...variables })], GRAPHQL_PAUSE)).data,
  };
}
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test tests/github.test.mjs`
Expected: 14 tests pass

- [ ] **Step 5: Commit**

```bash
git add scripts/github.mjs tests/github.test.mjs
git commit -m "feat: call GitHub with waits, retries and clear errors"
```

---

### Task 4: Saved progress

**Files:**
- Create: `scripts/progress.mjs`
- Test: `tests/progress.test.mjs`

- [ ] **Step 1: Write the failing test**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openProgress } from '../scripts/progress.mjs';

const file = () => join(mkdtempSync(join(tmpdir(), 'wrapped-')), 'deep', 'progress.json');

test('continues after a stop', () => {
  const f = file();
  openProgress(f).set('commits:2026-01', [1, 2]);
  assert.deepEqual(openProgress(f).get('commits:2026-01'), [1, 2]);
});

test('fresh ignores saved parts, and clear deletes the file', () => {
  const f = file(), p = openProgress(f);
  p.set('a', 1);
  assert.equal(openProgress(f, { fresh: true }).get('a'), undefined);
  p.clear();
  assert.equal(existsSync(f), false);
});

test('ignores progress that started over a day ago', () => {
  const f = file(), start = Date.UTC(2026, 0, 1), hour = 3_600_000;
  openProgress(f, { now: start }).set('a', 1);
  openProgress(f, { now: start + 23 * hour }).set('b', 2);
  assert.equal(openProgress(f, { now: start + 23 * hour }).get('a'), 1);
  assert.equal(openProgress(f, { now: start + 25 * hour }).get('b'), undefined);
});

test('a broken file counts as empty', () => {
  const f = file();
  openProgress(f).set('a', 1);
  writeFileSync(f, '{');
  assert.equal(openProgress(f).get('a'), undefined);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test tests/progress.test.mjs`
Expected: FAIL with `Cannot find module` for `scripts/progress.mjs`

- [ ] **Step 3: Write `scripts/progress.mjs`**

```js
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const ONE_DAY = 24 * 60 * 60_000;

function load(file, now) {
  try {
    const { started, parts } = JSON.parse(readFileSync(file, 'utf8'));
    return now - started < ONE_DAY && parts ? { started, parts } : null;
  } catch {
    return null;
  }
}

export function openProgress(file, { fresh = false, now = Date.now() } = {}) {
  const { started, parts } = (!fresh && load(file, now)) || { started: now, parts: {} };
  return {
    get: key => parts[key],
    set(key, value) {
      parts[key] = value;
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify({ started, parts }), { mode: 0o600 });
    },
    clear: () => rmSync(file, { force: true }),
  };
}
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test tests/progress.test.mjs`
Expected: 4 tests pass

- [ ] **Step 5: Commit**

```bash
git add scripts/progress.mjs tests/progress.test.mjs
git commit -m "feat: save progress between runs"
```

---

### Task 5: Collect the year

**Files:**
- Create: `scripts/collect.mjs`
- Test: `tests/collect.test.mjs`

`collect` returns:

```text
{ calendar: { days: [{date, count}], priv }, last: { days } | null,
  commits: [{sha, d, repo, priv, label, ai}], prs: [{createdAt, mergedAt, closed, reviewers}],
  reviewed: [{author}], languages: {repo: {n, color}}, notes: [text], missing: [part name], failed }
```

`reviewers` and `author` are `{ login, bot }`. A failed part is an empty list, `notes` and `missing` name it, and `failed` is true. Then the progress file is kept, so the next run reads only what is missing.

- [ ] **Step 1: Write the failing test**

```js
process.env.TZ = 'Asia/Bangkok';
import test from 'node:test';
import assert from 'node:assert/strict';
import { collect, dayRanges, labelOf, aiToolsOf, monthRanges } from '../scripts/collect.mjs';
import { UserError } from '../scripts/options.mjs';

const today = new Date(2026, 1, 10);
const memory = () => { const m = new Map(); return { get: k => m.get(k), set: (k, v) => m.set(k, v), keys: () => [...m.keys()] }; };
const commit = (sha, message = 'feat: x') => ({ sha, commit: { author: { date: '2026-01-05T10:00:00Z' }, message }, repository: { full_name: 'me/app', private: true } });
const calendar = { viewer: { contributionsCollection: { restrictedContributionsCount: 1, contributionCalendar: { weeks: [{ contributionDays: [{ date: '2025-12-31', contributionCount: 9 }, { date: '2026-01-01', contributionCount: 2 }, { date: '2026-02-11', contributionCount: 5 }] }] } } } };
const pull = { createdAt: '2026-01-02T00:00:00Z', mergedAt: null, closedAt: null, author: { login: 'ann', __typename: 'User' }, reviews: { nodes: [{ author: { login: 'helper', __typename: 'Bot' } }, { author: null }] } };

function fakeGitHub(over = {}) {
  const searches = [];
  return {
    searches, blocked: false,
    rest: over.rest ?? (async (path, p) => { searches.push(p.q); return { total_count: 1, items: [commit(p.q)] }; }),
    graphql: over.graphql ?? (async (query, v = {}) => {
      if (query.includes('contributionsCollection')) return calendar;
      if (query.includes('search(')) return { search: { issueCount: 1, pageInfo: { hasNextPage: false }, nodes: [pull] } };
      return { r0: { primaryLanguage: { name: 'Go', color: '#00ADD8' } } };
    }),
  };
}
const start = (gh, progress = memory()) => collect({ gh, login: 'me', year: 2026, today, progress, log: () => {} });

test('month ranges stop today', () => {
  assert.deepEqual(monthRanges(2026, today), [{ from: '2026-01-01', to: '2026-01-31' }, { from: '2026-02-01', to: '2026-02-10' }]);
  assert.equal(monthRanges(2025, today).length, 12);
  assert.equal(monthRanges(2024, today)[1].to, '2024-02-29');
  assert.equal(dayRanges({ from: '2026-01-30', to: '2026-01-31' }).length, 2);
});

test('reads labels and AI co-authors', () => {
  assert.equal(labelOf('feat(web)!: add page'), 'feat');
  assert.equal(labelOf('Fix: typo'), 'fix');
  assert.equal(labelOf('Update readme'), null);
  assert.deepEqual(aiToolsOf('x\n\nCo-authored-by: Claude Opus <a@b.c>\nCo-Authored-By: Copilot <c@d.e>'), ['Claude', 'Copilot']);
  assert.deepEqual(aiToolsOf('x\n\nCo-authored-by: Devin Smith <devin@example.com>\nCo-authored-by: Claude Martin <claude@example.com>'), []);
  assert.deepEqual(aiToolsOf('docs: explain Claude'), []);
});

test('collects and reduces every part', async () => {
  const raw = await start(fakeGitHub());
  assert.deepEqual(raw.calendar, { days: [{ date: '2026-01-01', count: 2 }], priv: 1 });
  assert.equal(raw.commits.length, 2);
  assert.deepEqual(Object.keys(raw.commits[0]).sort(), ['ai', 'd', 'label', 'priv', 'repo', 'sha']);
  assert.deepEqual(raw.prs[0].reviewers, [{ login: 'helper', bot: true }]);
  assert.deepEqual(raw.reviewed[0], { author: { login: 'ann', bot: false } });
  assert.deepEqual(raw.languages, { 'me/app': { n: 'Go', color: '#00ADD8' } });
  assert.deepEqual(raw.notes, []);
});

test('saves finished months, but not the current month', async () => {
  const progress = memory();
  await start(fakeGitHub(), progress);
  assert.ok(progress.keys().includes('commits:2026-01-01'));
  assert.ok(!progress.keys().includes('commits:2026-02-01'));
  const second = fakeGitHub();
  await start(second, progress);
  assert.equal(second.searches.length, 1);
});

test('searches by day when a month has over 1,000 results', async () => {
  const queries = [];
  const rest = async (path, p) => {
    queries.push(p.q);
    const [from, to] = p.q.split('author-date:')[1].split('..').map(time => time.slice(0, 10));
    return from === to ? { total_count: 1, items: [commit(p.q)] } : { total_count: 1001, items: [] };
  };
  const raw = await start(fakeGitHub({ rest }));
  assert.equal(raw.commits.length, 41);
  assert.equal(queries.length, 43);
});

test('says when one day has over 1,000 results', async () => {
  const rest = async (path, p) => ({ total_count: 1500, items: Array.from({ length: 100 }, (_, i) => commit(`${p.q}-${p.page}-${i}`)) });
  const raw = await start(fakeGitHub({ rest }));
  assert.equal(raw.commits.length, 41_000);
  assert.match(raw.notes.join(), /over 1,000/);
});

test('continues when one part fails, but stops for a person to act', async () => {
  const raw = await start(fakeGitHub({ rest: async () => { throw new Error('Validation Failed'); } }));
  assert.deepEqual(raw.commits, []);
  assert.match(raw.notes.join(), /commits/i);
  await assert.rejects(start(fakeGitHub({ rest: async () => { throw new UserError('sign in'); } })), UserError);
});

test('asks for local days, follows every page and leaves out own pull requests', async () => {
  const asked = [], gh = fakeGitHub(), other = gh.graphql;
  gh.graphql = async (query, v = {}) => {
    if (!query.includes('search(')) return other(query, v);
    asked.push(v);
    return { search: { issueCount: 2, pageInfo: { hasNextPage: !v.after, endCursor: 'next' }, nodes: [{ ...pull, author: { login: 'renovate', __typename: 'User' } }] } };
  };
  const raw = await start(gh);
  assert.equal(raw.prs.length, 4);
  assert.deepEqual(asked.slice(0, 2).map(v => v.after), [null, 'next']);
  assert.equal(asked[0].q, 'is:pr author:me created:2026-01-01T00:00:00+07:00..2026-01-31T23:59:59+07:00');
  assert.equal(asked[4].q, 'is:pr reviewed-by:me -author:me created:2026-01-01T00:00:00+07:00..2026-01-31T23:59:59+07:00');
  assert.equal(raw.reviewed[0].author.bot, true);
  assert.equal(gh.searches[0], 'author:me author-date:2026-01-01T00:00:00+07:00..2026-01-31T23:59:59+07:00');
});

test('counts a commit once', async () => {
  const raw = await start(fakeGitHub({ rest: async () => ({ total_count: 1, items: [commit('same')] }) }));
  assert.equal(raw.commits.length, 1);
});

test('says when the calendar leaves out private work', async () => {
  const gh = fakeGitHub(), other = gh.graphql;
  gh.graphql = async (query, v) => {
    const data = await other(query, v);
    if (!data.viewer) return data;
    return { viewer: { contributionsCollection: { ...data.viewer.contributionsCollection, restrictedContributionsCount: 0 } } };
  };
  assert.match((await start(gh)).notes.join(), /turn on private contributions/);
});

test('an incomplete month is fine when every day is complete', async () => {
  const rest = async (path, p) => {
    const [from, to] = p.q.split('author-date:')[1].split('..').map(time => time.slice(0, 10));
    return from === to ? { total_count: 1, items: [commit(p.q)] } : { total_count: 1001, incomplete_results: true, items: [] };
  };
  const raw = await start(fakeGitHub({ rest }));
  assert.deepEqual([raw.notes, raw.failed], [[], false]);
});

test('keeps notes about saved months for the next run', async () => {
  const progress = memory(), gh = fakeGitHub();
  gh.blocked = true;
  await start(gh, progress);
  assert.match((await start(fakeGitHub(), progress)).notes.join(), /blocks this sign-in/);
});

test('asks again for an incomplete search, then notes it and does not save the month', async () => {
  let calls = 0;
  const rest = async (path, p) => { calls++; return { total_count: 1, incomplete_results: true, items: [commit(p.q)] }; };
  const progress = memory(), raw = await start(fakeGitHub({ rest }), progress);
  assert.equal(calls, 6);
  assert.match(raw.notes.join(), /only part of the commits for 2026-01/);
  assert.ok(!progress.keys().includes('commits:2026-01-01'));
});

test('a server problem in one part does not stop the others', async () => {
  const rest = async () => { throw Object.assign(new UserError('GitHub has a problem. Run the same command again later.'), { partOnly: true }); };
  const raw = await start(fakeGitHub({ rest }));
  assert.match(raw.notes.join(), /commits: GitHub has a problem\. Run the same command again later\. Slides/);
  assert.equal(raw.failed, true);
  assert.deepEqual(raw.missing, ['commits']);
  assert.equal(raw.prs.length, 2);
  assert.equal((await start(fakeGitHub())).failed, false);
});

test('notes blocked repositories', async () => {
  const gh = fakeGitHub();
  gh.blocked = true;
  assert.match((await start(gh)).notes.join(), /blocks this sign-in/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test tests/collect.test.mjs`
Expected: FAIL with `Cannot find module` for `scripts/collect.mjs`

- [ ] **Step 3: Write `scripts/collect.mjs`**

```js
import { UserError } from './options.mjs';

const SEARCH_LIMIT = 1000;
const PAGE = 100;
const COMMIT_PAUSE = 10_000;
const SEARCH_TRIES = 3;
const LANGUAGE_BATCH = 50;
const HIDDEN_NOTE = 'You have private commits, but your GitHub calendar shows no private contributions. To include them, turn on private contributions in your GitHub profile settings, then run the command again.';
const BLOCKED_NOTE = 'GitHub blocks this sign-in from some repositories, so that work can be missing.';
const REVIEW_BOTS = /^(dependabot|renovate|coderabbitai|copilot|github-actions|sonarcloud|codecov)/i;
const AI_TOOLS = { Claude: /@anthropic\.com|claude (code|opus|sonnet|haiku|fable)/i, Copilot: /copilot/i, Cursor: /cursor/i, Codex: /codex/i, Gemini: /gemini/i, Devin: /devin-ai|devin\.ai/i };

const pad = n => String(n).padStart(2, '0');
export const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function monthRanges(year, today) {
  return Array.from({ length: 12 }, (_, m) => {
    const last = new Date(year, m + 1, 0);
    return { from: isoDay(new Date(year, m, 1)), to: isoDay(last < today ? last : today) };
  }).filter(r => r.from <= r.to);
}

export function dayRanges({ from, to }) {
  const [y, m, d] = from.split('-').map(Number), days = [];
  for (let i = 0; ; i++) {
    const day = isoDay(new Date(y, m - 1, d + i));
    if (day > to) return days;
    days.push({ from: day, to: day });
  }
}

function localTime(day, clock) {
  const offset = -new Date(`${day}T${clock}`).getTimezoneOffset(), size = Math.abs(offset);
  return `${day}T${clock}${offset < 0 ? '-' : '+'}${pad(Math.floor(size / 60))}:${pad(size % 60)}`;
}
const period = ({ from, to }) => `${localTime(from, '00:00:00')}..${localTime(to, '23:59:59')}`;

export const labelOf = message => message.match(/^([a-z]+)(\([^)]*\))?!?:/i)?.[1].toLowerCase() ?? null;

export function aiToolsOf(message) {
  const names = [...message.matchAll(/^co-authored-by:\s*(.+)/gim)].map(m => m[1]).join('\n');
  return Object.keys(AI_TOOLS).filter(tool => AI_TOOLS[tool].test(names));
}

const person = a => a && { login: a.login, bot: a.__typename === 'Bot' || REVIEW_BOTS.test(a.login) };

async function searchAll(range, fetchPage, warn) {
  let page = await fetchPage(range, null);
  if (page.total > SEARCH_LIMIT && range.from !== range.to) {
    const items = [];
    for (const day of dayRanges(range)) items.push(...await searchAll(day, fetchPage, warn));
    return items;
  }
  if (page.total > SEARCH_LIMIT) warn.tooMany(range);
  const items = [];
  for (;;) {
    if (page.incomplete) warn.incomplete(range);
    items.push(...page.items);
    if (!page.next) return items;
    page = await fetchPage(range, page.next);
  }
}

const CALENDAR = `query($from:DateTime!,$to:DateTime!){viewer{contributionsCollection(from:$from,to:$to){
  restrictedContributionsCount contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`;
const pulls = fields => `query($q:String!,$after:String){search(query:$q,type:ISSUE,first:50,after:$after){
  issueCount pageInfo{hasNextPage endCursor} nodes{...on PullRequest{${fields}}}}}`;
const OPENED = pulls('createdAt mergedAt closedAt reviews(first:50){nodes{author{login __typename}}}');
const REVIEWED = pulls('author{login __typename}');

export async function collect({ gh, login, year, today, progress, log }) {
  const missing = [], notes = [...(progress.get('notes') ?? [])], note = text => { if (!notes.includes(text)) notes.push(text); };
  const keepNote = text => {
    note(text);
    progress.set('notes', [...new Set([...(progress.get('notes') ?? []), text])]);
  };
  let incomplete = false, failed = false;
  const warn = {
    tooMany: ({ from }) => keepNote(`${from} has over 1,000 results. The first 1,000 are included.`),
    incomplete({ from }) {
      incomplete = failed = true;
      note(`GitHub returned only part of the commits for ${from.slice(0, 7)}.`);
    },
  };
  const now = isoDay(today);

  async function part(name, empty, work) {
    try { return await work(); } catch (error) {
      if (error instanceof UserError && !error.partOnly) throw error;
      failed = true;
      missing.push(name);
      note(`Could not read ${name}: ${error.message.replace(/\.$/, '')}. Slides that need this data are left out.`);
      return empty;
    }
  }

  async function calendarOf(y) {
    const data = await gh.graphql(CALENDAR, { from: `${y}-01-01T00:00:00Z`, to: `${y}-12-31T23:59:59Z` });
    const c = data.viewer.contributionsCollection;
    const days = c.contributionCalendar.weeks.flatMap(w => w.contributionDays)
      .filter(d => d.date.startsWith(String(y)) && d.date <= now).map(d => ({ date: d.date, count: d.contributionCount }));
    return { days, priv: c.restrictedContributionsCount };
  }

  async function byMonth(key, name, fetchPage) {
    const all = [];
    for (const range of monthRanges(year, today)) {
      const id = `${key}:${range.from}`;
      let items = progress.get(id);
      if (!items) {
        log(`Reading ${name}: ${range.from.slice(0, 7)}`);
        incomplete = false;
        items = await searchAll(range, fetchPage, warn);
        if (gh.blocked) keepNote(BLOCKED_NOTE);
        if (range.to < now && !incomplete) progress.set(id, items);
      }
      all.push(...items);
    }
    return all;
  }

  const commitPage = async (range, next) => {
    const page = next ?? 1;
    const query = { q: `author:${login} author-date:${period(range)}`, sort: 'author-date', order: 'asc', per_page: PAGE, page };
    let r = await gh.rest('search/commits', query, COMMIT_PAUSE);
    for (let tries = 1; r.incomplete_results && tries < SEARCH_TRIES; tries++) r = await gh.rest('search/commits', query, COMMIT_PAUSE);
    const more = r.items.length && page * PAGE < Math.min(r.total_count, SEARCH_LIMIT);
    return {
      total: r.total_count, incomplete: r.incomplete_results, next: more ? page + 1 : null,
      items: r.items.map(c => ({ sha: c.sha, d: c.commit.author.date, repo: c.repository.full_name, priv: c.repository.private, label: labelOf(c.commit.message), ai: aiToolsOf(c.commit.message) })),
    };
  };

  const pullPage = (query, filter, reduce) => async (range, after) => {
    const { search } = await gh.graphql(query, { q: `is:pr ${filter} created:${period(range)}`, after });
    return { total: search.issueCount, next: search.pageInfo.hasNextPage ? search.pageInfo.endCursor : null, items: search.nodes.filter(Boolean).map(reduce) };
  };

  async function languagesOf(repos) {
    const found = {};
    for (let i = 0; i < repos.length; i += LANGUAGE_BATCH) {
      const batch = repos.slice(i, i + LANGUAGE_BATCH);
      const query = batch.map((full, k) => {
        const [owner, name] = full.split('/').map(s => JSON.stringify(s));
        return `r${k}:repository(owner:${owner},name:${name}){primaryLanguage{name color}}`;
      }).join('\n');
      const data = await gh.graphql(`{${query}}`);
      batch.forEach((full, k) => {
        const l = data[`r${k}`]?.primaryLanguage;
        if (l) found[full] = { n: l.name, color: l.color ?? '#8b949e' };
      });
    }
    return found;
  }

  log('Reading your contribution calendar');
  const calendar = await calendarOf(year);
  const last = await part('last year', null, () => calendarOf(year - 1));
  const commits = await part('commits', [], async () => {
    const all = await byMonth('commits', 'commits', commitPage);
    return [...new Map(all.map(c => [c.sha, c])).values()];
  });
  const prs = await part('pull requests', [], () => byMonth('prs', 'pull requests', pullPage(OPENED, `author:${login}`, p => ({
    createdAt: p.createdAt, mergedAt: p.mergedAt, closed: Boolean(p.closedAt), reviewers: p.reviews.nodes.map(r => person(r.author)).filter(Boolean),
  }))));
  const reviewed = await part('reviews', [], () => byMonth('reviewed', 'reviews', pullPage(REVIEWED, `reviewed-by:${login} -author:${login}`, p => ({ author: person(p.author) }))));
  const languages = await part('languages', {}, () => languagesOf([...new Set(commits.map(c => c.repo))]));
  if (gh.blocked) note(BLOCKED_NOTE);
  if (!calendar.priv && commits.some(c => c.priv)) note(HIDDEN_NOTE);
  return { calendar, last, commits, prs, reviewed, languages, notes, missing, failed };
}
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test tests/collect.test.mjs`
Expected: 15 tests pass

- [ ] **Step 5: Commit**

```bash
git add scripts/collect.mjs tests/collect.test.mjs
git commit -m "feat: collect a year of GitHub activity"
```

---

### Task 6: Calculate the story

**Files:**
- Create: `scripts/stats.mjs`
- Test: `tests/stats.test.mjs`

The story object has the fields in the spec, plus `complete` (the year has ended), `repoCount` and `missing` (the types of data that could not be read). `repos` holds only the first 5, so the page never contains names that it does not show.

- [ ] **Step 1: Write the failing test**

```js
process.env.TZ = 'Asia/Bangkok';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStory, longestStreak } from '../scripts/stats.mjs';

const user = login => ({ login, bot: false }), bot = login => ({ login, bot: true });
const commit = (d, repo = 'me/app', over = {}) => ({ sha: d + repo, d, repo, priv: true, label: null, ai: [], ...over });
const base = { calendar: { days: [{ date: '2026-01-01', count: 2 }, { date: '2026-01-02', count: 0 }], priv: 1 }, last: null, commits: [], prs: [], reviewed: [], languages: {}, notes: [], missing: [] };
const build = (over, today = new Date(2026, 5, 1)) => buildStory({ ...base, ...over }, { login: 'me', year: 2026, today });

test('finds the longest streak', () => {
  assert.equal(longestStreak([1, 1, 0, 1, 1, 1]), 3);
  assert.equal(longestStreak([]), 0);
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
  assert.deepEqual(s.types, { feat: 1, fix: 1, labelled: 3 });
  assert.deepEqual(s.ai, { n: 2, tools: [['Claude', 2], ['Copilot', 1]] });
  assert.equal(build({}).ai, null);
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
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test tests/stats.test.mjs`
Expected: FAIL with `Cannot find module` for `scripts/stats.mjs`

- [ ] **Step 3: Write `scripts/stats.mjs`**

```js
import { dayRanges, isoDay } from './collect.mjs';

const NAMES_SHOWN = 5;
const sum = list => list.reduce((a, b) => a + b, 0);

export function longestStreak(days) {
  let run = 0, best = 0;
  for (const n of days) {
    run = n ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

function countBy(list, key) {
  const counts = new Map();
  for (const item of list) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

function fillDays(days, year, end) {
  const counts = new Map(days.map(d => [d.date, d.count]));
  return dayRanges({ from: `${year}-01-01`, to: end }).map(r => counts.get(r.from) ?? 0);
}

function languages(commits, byRepo) {
  const totals = new Map();
  for (const c of commits) {
    const l = byRepo[c.repo];
    if (l) totals.set(l.n, { ...l, c: (totals.get(l.n)?.c ?? 0) + 1 });
  }
  return [...totals.values()].sort((a, b) => b.c - a.c);
}

function closestTeammate(prs, authors, login) {
  const back = new Map(countBy(prs.flatMap(p => [...new Set(p.reviewers.filter(r => !r.bot && r.login !== login).map(r => r.login))]), x => x));
  return authors.map(([name, you]) => ({ login: name, you, them: back.get(name) ?? 0 }))
    .filter(m => m.them).sort((a, b) => Math.min(b.you, b.them) - Math.min(a.you, a.them))[0] ?? null;
}

export function buildStory(raw, { login, year, today }) {
  const yearEnd = `${year}-12-31`, now = isoDay(today), asOf = now < yearEnd ? now : yearEnd;
  const { commits, prs } = raw;
  const hours = Array(24).fill(0);
  for (const c of commits) {
    const h = new Date(c.d).getHours();
    if (h >= 0) hours[h]++;
  }
  const priv = new Map(commits.map(c => [c.repo, c.priv]));
  const repos = countBy(commits, c => c.repo);
  const labels = commits.map(c => c.label).filter(Boolean);
  const withAi = commits.filter(c => c.ai.length);
  const merged = prs.filter(p => p.mergedAt);
  const mergeDays = merged.map(p => isoDay(new Date(p.mergedAt))).filter(day => day.startsWith(String(year)));
  const best = countBy(mergeDays, day => day)[0];
  const authors = countBy(raw.reviewed.map(r => r.author).filter(a => a && !a.bot), a => a.login);
  const lastDays = raw.last?.days.map(d => d.count);
  return {
    login, year, asOf, complete: now > yearEnd, missing: raw.missing,
    days: fillDays(raw.calendar.days, year, asOf),
    last: lastDays ? { total: sum(lastDays), streak: longestStreak(lastDays), active: lastDays.filter(Boolean).length } : null,
    priv: raw.calendar.priv,
    commits: commits.length, hours,
    repoCount: repos.length,
    repos: repos.slice(0, NAMES_SHOWN).map(([n, c]) => ({ n, c, priv: priv.get(n) })),
    langs: languages(commits, raw.languages),
    types: { feat: labels.filter(l => l === 'feat').length, fix: labels.filter(l => l === 'fix').length, labelled: labels.length },
    ai: withAi.length ? { n: withAi.length, tools: countBy(withAi.flatMap(c => c.ai), x => x) } : null,
    prs: { opened: prs.length, merged: merged.length, open: prs.filter(p => !p.closed).length, best: best ? { date: best[0], n: best[1] } : null },
    reviews: { n: sum(authors.map(a => a[1])), people: authors.map(a => a[1]) },
    mate: closestTeammate(prs, authors, login),
  };
}
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test tests/stats.test.mjs`
Expected: 8 tests pass

- [ ] **Step 5: Commit**

```bash
git add scripts/stats.mjs tests/stats.test.mjs
git commit -m "feat: calculate the story from raw records"
```

---

### Task 7: Slides

**Files:**
- Create: `assets/slides.js` (from `mockups/story/slides.js`), `tests/fixtures.mjs`, `tests/browser.mjs`
- Test: `tests/slides.test.mjs`

- [ ] **Step 1: Write the fixtures and the helper**

`tests/fixtures.mjs`:

```js
const DAYS = 349;
function random(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function year(seed, f) {
  const r = random(seed);
  return Array.from({ length: DAYS }, (_, i) => Math.max(0, Math.round(f(r(), i))));
}
const common = { year: 2026, asOf: '2026-12-15', complete: false, missing: [] };

export const busy = {
  ...common, login: 'a-very-long-github-username-of-39-chars',
  days: year(11, (r, i) => r < .12 ? 0 : r * 26 * (1 + .4 * Math.sin(i / 40))),
  last: { total: 5310, streak: 64, active: 318 }, priv: 1200, commits: 3120,
  hours: [210, 160, 90, 40, 12, 4, 10, 60, 110, 140, 150, 160, 120, 130, 170, 180, 160, 140, 130, 170, 210, 230, 260, 274],
  repoCount: 9,
  repos: [
    { n: 'sample-org/an-extremely-long-repository-name-here', c: 1804, priv: true }, { n: 'sample-org/engine', c: 760, priv: false },
    { n: 'sample-org/secret-plan', c: 310, priv: true }, { n: 'someone/plugin', c: 146, priv: false }, { n: 'someone/dotfiles', c: 60, priv: false },
  ],
  langs: [{ n: 'Rust', color: '#dea584', c: 1804 }, { n: 'Jupyter Notebook', color: '#DA5B0B', c: 760 }, { n: 'C++', color: '#f34b7d', c: 310 }, { n: 'Lua', color: '#000080', c: 246 }],
  types: { feat: 402, fix: 988, labelled: 1900 }, ai: { n: 1300, tools: [['Copilot', 900], ['Claude', 520]] },
  prs: { opened: 812, merged: 774, open: 9, best: { date: '2026-03-18', n: 21 } },
  reviews: { n: 640, people: Array.from({ length: 80 }, (_, i) => Math.max(1, Math.round(120 / (i + 1)))) },
  mate: { login: 'sample-maintainer', you: 120, them: 212 },
};

export const quiet = {
  ...common, login: 'newdev', days: year(5, (r, i) => i > 200 && r > .86 ? r * 4 - 2.4 : 0), last: null, priv: 0, commits: 12,
  hours: Array.from({ length: 24 }, (_, h) => h === 8 ? 12 : 0), repoCount: 1, repos: [{ n: 'newdev/my-first-site', c: 12, priv: false }],
  langs: [], types: { feat: 0, fix: 0, labelled: 0 }, ai: null, prs: { opened: 0, merged: 0, open: 0, best: null }, reviews: { n: 0, people: [] }, mate: null,
};

// Every slide rule is met exactly.
export const minimum = {
  ...common, login: 'just-enough', days: Array.from({ length: DAYS }, (_, i) => i < 3 ? 5 : i >= 10 && i % 2 ? 1 : 0),
  last: { total: 10, streak: 1, active: 10 }, priv: 1, commits: 80, hours: Array.from({ length: 24 }, (_, h) => h === 9 ? 80 : 0), repoCount: 2,
  repos: [{ n: 'one/a', c: 79, priv: false }, { n: 'one/b', c: 1, priv: true }], langs: [{ n: 'Go', color: '#00ADD8', c: 80 }],
  types: { feat: 10, fix: 10, labelled: 20 }, ai: { n: 5, tools: [['Gemini', 5]] }, prs: { opened: 3, merged: 0, open: 3, best: null },
  reviews: { n: 3, people: [3] }, mate: { login: 'pat', you: 3, them: 3 },
};
```

`tests/browser.mjs`:

```js
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const asset = name => readFileSync(new URL(`../assets/${name}`, import.meta.url), 'utf8');

/* The page joins these files into one script, so tests load them the same way. */
export const load = (files, names, context = {}) => runInNewContext(`${files.map(asset).join('\n')}\n;({${names}})`, context);
```

- [ ] **Step 2: Write the failing test**

`tests/slides.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './browser.mjs';
import { busy, quiet, minimum } from './fixtures.mjs';

const { SLIDES, derive, render, shownSlides } = load(['slides.js'], 'SLIDES,derive,render,shownSlides');
const ids = story => [...shownSlides(derive(story))].map(s => s.id);
const pageOf = story => { const d = derive(story); return [...shownSlides(d)].map(s => render(s, d)).join('\n'); };

test('shows each slide when its rule is met', () => {
  assert.equal(SLIDES.length, 18);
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
  for (const [id, change] of Object.entries(less)) assert.ok(!ids({ ...minimum, ...change }).includes(id), id);
});

test('has no broken values', () => {
  for (const story of [busy, quiet, minimum]) assert.doesNotMatch(pageOf(story), /NaN|undefined|null|Infinity/);
});

test('escapes names from GitHub', () => {
  const bad = '<img src=x onerror=alert(1)>';
  const html = pageOf({ ...busy, login: bad, repos: [{ n: `o/${bad}`, c: 9, priv: false }], langs: [{ n: bad, color: '#000000', c: 1 }], mate: { login: bad, you: 5, them: 5 } });
  assert.ok(!html.includes('<img'));
});

test('a year that is not complete says so', () => {
  assert.match(pageOf(busy), /2026 so far/);
  assert.doesNotMatch(pageOf({ ...busy, complete: true }), /so far/);
});

test('a long streak shows months, a short streak shows numbers', () => {
  const streak = days => { const d = derive({ ...minimum, days }); return render(SLIDES.find(s => s.id === 'Longest streak'), d); };
  assert.match(streak(Array(42).fill(7)), /Each number is/);
  const year = streak(Array(365).fill(7));
  assert.match(year, /Darker squares are busier days/);
  for (const month of ['Jan', 'Jun', 'Dec']) assert.ok(year.includes(`>${month}<`), month);
  assert.equal(year.match(/<i /g).length, 365);
});

test('the text is true for small, equal and incomplete numbers', () => {
  const slide = (id, over) => { const d = derive({ ...minimum, ...over }); return render(SLIDES.find(s => s.id === id), d); };
  const flat = (n, days = 349) => Array(days).fill(n);
  assert.match(slide('Total contributions', { days: [1] }), />contribution in 2026/);
  assert.match(slide('Compared with last year', { last: { total: 9000, streak: 1, active: 9 } }), /2026 so far, next to all of 2025/);
  assert.match(slide('Compared with last year', { complete: true, last: { total: 9000, streak: 1, active: 9 } }), /A quieter year/);
  assert.match(slide('Two halves', { days: flat(3, 183) }), /Your year so far.*July to December so far/s);
  assert.match(slide('Two halves', { days: [...flat(1, 181), ...flat(9, 10)], complete: true }), /You started the year fast/);
  assert.doesNotMatch(slide('Two halves', { days: [...flat(10, 181), ...flat(8, 184)] }), /dark square/);
  assert.match(slide('Two halves', { days: [...flat(10, 181), ...flat(2, 184)] }), /dark square/);
  assert.match(slide('Private and public', { days: flat(8), priv: 2791 }), /Over 99% of your work was private.*The public one is bright.*#56d364/s);
  assert.match(slide('Private and public', { days: flat(8), priv: 1 }), /Under 1% of your work was private.*#26303b/s);
  assert.match(slide('Languages', { commits: 120 }), /67% of your commits were in mainly Go/);
  assert.match(slide('Languages', {}), /All your commits/);
  assert.match(slide('Features and fixes', {}), /equal numbers/);
  assert.match(slide('Work with AI', { commits: 3000 }), /#5b21c9.*Under 1 of every 100 commits name an/s);
  assert.match(slide('Work with AI', { commits: 500 }), /1 of every 100 commits names an/);
  assert.match(slide('Pull requests', { prs: { opened: 3, merged: 1, open: 2, best: null } }), /pull requests was merged/);
});

test('does not use data that could not be read', () => {
  const reviewer = { reviews: { n: 40, people: [40] } };
  assert.equal(derive({ ...quiet, ...reviewer, missing: ['pull requests'] }).persona.name, 'The Starter');
  assert.doesNotMatch(pageOf({ ...quiet, complete: true, year: 2025 }), /this year/);
});

test('chooses a personality from the data', () => {
  const name = over => derive({ ...quiet, ...over }).persona.name;
  assert.equal(name({}), 'The Starter');
  assert.equal(name({ reviews: { n: 40, people: [40] } }), 'The Reviewer');
  assert.equal(name({ types: { feat: 5, fix: 30, labelled: 35 } }), 'The Fixer');
  assert.equal(name({ types: { feat: 30, fix: 5, labelled: 35 } }), 'The Builder');
  assert.equal(name({ prs: { opened: 200, merged: 190, open: 0, best: null } }), 'The Shipper');
  assert.equal(name({ days: Array(60).fill(1) }), 'The Steady One');
  assert.equal(name({ commits: 40, hours: Array.from({ length: 24 }, (_, h) => h === 23 ? 40 : 0) }), 'The Night Owl');
});
```

- [ ] **Step 3: Run the test and see it fail**

Run: `node --test tests/slides.test.mjs`
Expected: FAIL with `ENOENT` for `assets/slides.js`

- [ ] **Step 4: Create `assets/slides.js` from the mockup**

```bash
cp mockups/story/slides.js assets/slides.js
```

Then make these edits in `assets/slides.js`:

1. Delete these declarations: `calendar`, `list`, `who`, `fine`, `yearEnd`, `cardGrid`, and `CARDS`. Keep `facts`, `GLYPH`, `LV` and `glyph`, because `card.js` and the Personality slide use them.

2. In `Top repositories`, replace the start of the slide, up to and including the `return` line's heading, so that it uses `repoCount` and needs no option:

```js
  { id: 'Top repositories', bg: '#0d1117', fg: '#f0f6fc', when: d => d.repoCount < 2 ? 'There is only one repository.' : '', html(d) {
    const top = d.repos, u = unitFor(top[0].c, 60), name = r => r.n.split('/').pop();
    return `<h3 class="r1">You committed to ${num(d.repoCount)} repositories.</h3><div class="push r2" style="display:grid;grid-template-columns:minmax(0,1fr);gap:5.4cqw">${top.map((r, i) => `<div><div class="repo"><span class="cut">${esc(name(r))}</span><span>${num(r.c)}</span></div>${block(Math.max(1, Math.round(r.c / u)), 84, 12, () => LV[i ? 3 : 4], 2.8)}</div>`).join('')}</div>
    <p class="t r3" style="margin-top:5cqw;font-size:4cqw">${unitText(u, 'commit')}</p>`;
  } },
```

3. In `Closest teammate`, replace `html(d, o)` with `html(d)`, and replace `name = o.hide ? 'a teammate' : '@' + d.mate.login` with:

```js
name = d.mate.login ? '@' + d.mate.login : 'a teammate'
```

4. Replace the `Share card` slide with:

```js
  { id: 'Share card', bg: '#101411', fg: '#f0f6fc', html: () => `<canvas class="card" width="1080" height="1920" role="img" aria-label="Share card"></canvas>
    <div class="layouts">${['Calendar', 'Headline', 'Personality'].map((name, i) => `<button type="button" data-layout="${i}">${name}</button>`).join('')}</div>
    <button type="button" class="save">Save image</button>` },
```

5. Replace the last line (`const render = ...`) with:

```js
const render = (s, d) => `<div class="s" style="background:${s.bg};color:${s.fg}"><div class="${s.bare ? 'bare' : 'pad'}">${s.html(d)}</div></div>`;
const shownSlides = d => SLIDES.filter(s => !s.when || !s.when(d));
```

- [ ] **Step 5: Run the test and see it pass**

Run: `node --test tests/slides.test.mjs`
Expected: 10 tests pass

- [ ] **Step 6: Commit**

```bash
git add assets/slides.js tests/fixtures.mjs tests/browser.mjs tests/slides.test.mjs
git commit -m "feat: add the story slides"
```

---

### Task 8: Share card

**Files:**
- Create: `assets/card.js`
- Test: `tests/card.test.mjs`

`card.js` runs in the same script as `slides.js` and uses its `num`, `pl`, `facts`, `GLYPH`, `LV` and `persona` results.

- [ ] **Step 1: Write the failing test**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './browser.mjs';
import { busy, quiet, minimum } from './fixtures.mjs';

const { drawCard, derive } = load(['slides.js', 'card.js'], 'drawCard,derive');

function draw(story, layout) {
  const texts = [], boxes = [];
  const size = font => Number(font.match(/([\d.]+)px/)[1]);
  const ctx = {
    font: '10px x', fillStyle: '', beginPath() {}, fill() {}, fillRect() {},
    roundRect: (x, y, w, h) => boxes.push([x, y, w, h]),
    measureText(s) { return { width: s.length * size(this.font) * .6 }; },
    fillText(s, x, y) { texts.push({ s, x, y, right: x + s.length * size(this.font) * .6 }); },
  };
  drawCard(ctx, derive(story), layout);
  return { texts, boxes, all: texts.map(t => t.s).join('\n') };
}

test('never shows repository or teammate names', () => {
  for (const story of [busy, minimum]) for (const layout of [0, 1, 2]) {
    const { all } = draw(story, layout);
    for (const r of story.repos) for (const word of r.n.split('/').filter(w => w.length > 3)) assert.ok(!all.includes(word), word);
    assert.ok(!all.includes(story.mate.login));
  }
});

test('shows the main facts and the notice', () => {
  for (const layout of [0, 1, 2]) {
    const { all } = draw(busy, layout);
    assert.ok(all.includes(busy.login));
    assert.ok(all.includes('Unofficial. Not affiliated with GitHub.'));
    assert.doesNotMatch(all, /NaN|undefined|null/);
  }
});

test('does not invent a commit hour', () => {
  assert.ok(!draw({ ...quiet, commits: 0, hours: Array(24).fill(0) }, 0).all.includes('commit hour'));
  assert.ok(draw({ ...minimum, prs: quiet.prs, reviews: quiet.reviews }, 0).all.includes('09:00'));
});

test('everything stays inside the card', () => {
  for (const story of [busy, quiet, minimum]) for (const layout of [0, 1, 2]) {
    const { texts, boxes } = draw(story, layout);
    for (const t of texts) assert.ok(t.right <= 1081 && t.y <= 1900, `${t.s} ${t.right} ${t.y}`);
    for (const [x, y, w, h] of boxes) assert.ok(x >= 0 && x + w <= 1080 && y + h <= 1920);
  }
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test tests/card.test.mjs`
Expected: FAIL with `ENOENT` for `assets/card.js`

- [ ] **Step 3: Write `assets/card.js`**

```js
const CARD_THEMES = [
  { bg: '#0d1117', fg: '#f0f6fc', soft: '#9198a1' },
  { bg: '#5fed83', fg: '#0a241b', soft: '#0a241b' },
  { bg: '#5b21c9', fg: '#ffffff', soft: '#e6d9ff' },
];

function drawCard(ctx, d, layout) {
  const theme = CARD_THEMES[layout], LEFT = 86, WIDTH = 908;
  const square = (x, y, size, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, size * .18);
    ctx.fill();
  };
  const text = (value, x, y, size, { color = theme.fg, weight = 700, max = WIDTH } = {}) => {
    const font = px => `${weight} ${px}px "Mona Sans", system-ui, sans-serif`;
    ctx.font = font(size);
    const width = ctx.measureText(value).width;
    if (width > max) ctx.font = font(size * max / width);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  const factList = (top, skip) => facts(d, skip).forEach(([value, label], i) => {
    const x = LEFT + (i % 2) * 464, y = top + Math.floor(i / 2) * 200;
    text(value, x, y, 88, { max: 430 });
    text(label, x, y + 52, 38, { color: theme.soft, weight: 500, max: 430 });
  });
  const halfYear = (from, to, top) => {
    const pitch = 33.5, offset = d.at(from).getDay();
    for (let i = from; i < to; i++) {
      const cell = i - from + offset;
      square(LEFT + Math.floor(cell / 7) * pitch, top + (cell % 7) * pitch, 27.7, LV[d.level(d.days[i] || 0)]);
    }
  };

  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, 1080, 1920);
  text(`${d.login}, ${d.year}`, LEFT, 150, 52);
  text('Unofficial. Not affiliated with GitHub.', LEFT, 1810, 32, { color: theme.soft, weight: 500 });

  if (layout === 0) {
    const july = HALF_YEAR(d.year), end = Math.round((Date.UTC(d.year + 1, 0, 1) - Date.UTC(d.year, 0, 1)) / 864e5);
    text(d.persona.name, LEFT, 290, 134);
    text(d.persona.card, LEFT, 362, 48, { color: theme.soft, weight: 500 });
    halfYear(0, july, 430);
    halfYear(july, end, 692);
    factList(1080, 0);
  }
  if (layout === 1) {
    text(num(d.total), LEFT, 560, 360);
    text(`${d.total === 1 ? 'contribution' : 'contributions'} on ${pl(d.active, 'day')}`, LEFT, 680, 86);
    factList(1080, 1);
  }
  if (layout === 2) {
    text(d.persona.name, LEFT, 320, 150);
    GLYPH[d.persona.g].forEach((row, y) => [...row].forEach((v, x) => square(LEFT + x * 79, 420 + y * 79, 68, v === '1' ? '#5fed83' : '#4a17ab')));
    text(d.persona.card, LEFT, 1260, 66);
    text(`${pl(d.total, 'contribution')}. ${d.streak}-day streak.`, LEFT, 1400, 50, { weight: 500 });
    if (d.langs[0]) text(`Mostly ${d.langs[0].n}.`, LEFT, 1468, 50, { weight: 500 });
  }
}
```

- [ ] **Step 4: Run the test and see it pass**

Run: `node --test tests/card.test.mjs`
Expected: 4 tests pass

- [ ] **Step 5: Commit**

```bash
git add assets/card.js tests/card.test.mjs
git commit -m "feat: draw the share card"
```

---

### Task 9: The page

**Files:**
- Create: `assets/template.html`, `assets/styles.css`, `assets/player.js`, `scripts/page.mjs`
- Test: `tests/page.test.mjs`, `tests/player.test.mjs`

- [ ] **Step 1: Write the failing test**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPage } from '../scripts/page.mjs';
import { busy } from './fixtures.mjs';

test('makes one file that needs no network', () => {
  const html = buildPage(busy);
  assert.doesNotMatch(html, /\{\{\w+\}\}/);
  assert.doesNotMatch(html, /(src|href)="|url\((?!data:)|@import|fetch\(/);
  assert.match(html, /default-src 'none'/);
  assert.match(html, /<title>GitHub Wrapped 2026<\/title>/);
  assert.match(html, /url\(data:font\/woff2;base64,/);
  assert.match(html, /SIL Open Font License 1\.1/);
});

test('hides private names everywhere in the file', () => {
  const html = buildPage(busy, { hideNames: true });
  for (const name of ['an-extremely-long-repository-name-here', 'secret-plan', 'sample-maintainer']) assert.ok(!html.includes(name), name);
  assert.ok(html.includes('Private repository 1'));
  assert.ok(html.includes('Private repository 2'));
  assert.ok(html.includes('sample-org/engine'));
  assert.ok(buildPage(busy).includes('secret-plan'));
});

test('a name cannot end the data block or use a replacement pattern', () => {
  const bad = "o/</script><script>alert(1)</script>$&$'{{code}}";
  const html = buildPage({ ...busy, repos: [{ n: bad, c: 5, priv: false }] });
  assert.ok(!html.includes('</script><script>alert'));
  const data = html.match(/<script type="application\/json" id="story">(.*?)<\/script>/s)[1];
  assert.equal(JSON.parse(data).repos[0].n, bad);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test tests/page.test.mjs`
Expected: FAIL with `Cannot find module` for `scripts/page.mjs`

- [ ] **Step 3: Write `scripts/page.mjs`**

```js
import { readFileSync } from 'node:fs';

const read = (name, encoding) => readFileSync(new URL(`../assets/${name}`, import.meta.url), encoding);

function hidePrivate(story) {
  let count = 0;
  return {
    ...story,
    repos: story.repos.map(r => r.priv ? { ...r, n: `Private repository ${++count}` } : r),
    mate: story.mate && { ...story.mate, login: null },
  };
}

export function buildPage(story, { hideNames = false } = {}) {
  const parts = {
    year: story.year,
    latin: read('fonts/mona-sans-latin.woff2', 'base64'),
    latinExt: read('fonts/mona-sans-latin-ext.woff2', 'base64'),
    styles: read('styles.css', 'utf8'),
    story: JSON.stringify(hideNames ? hidePrivate(story) : story).replace(/</g, '\\u003c'),
    code: ['slides.js', 'card.js', 'player.js'].map(name => read(name, 'utf8')).join('\n'),
  };
  return read('template.html', 'utf8').replace(/\{\{(\w+)\}\}/g, (_, key) => parts[key]);
}
```

- [ ] **Step 4: Write `assets/template.html`**

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; img-src blob: data:">
<title>GitHub Wrapped {{year}}</title>
<!-- Mona Sans font: Copyright 2022 The Mona Sans Project Authors (https://github.com/github/mona-sans). SIL Open Font License 1.1, https://openfontlicense.org -->
<style>
@font-face{font-family:"Mona Sans";font-weight:200 900;src:url(data:font/woff2;base64,{{latinExt}}) format("woff2");unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}
@font-face{font-family:"Mona Sans";font-weight:200 900;src:url(data:font/woff2;base64,{{latin}}) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
{{styles}}
</style>
</head>
<body>
<main>
<div id="progress" aria-hidden="true"></div>
<div id="stage"></div>
<p id="live" aria-live="polite"></p>
<button type="button" id="prev" aria-label="Previous slide">&#8592;</button>
<button type="button" id="next" aria-label="Next slide">&#8594;</button>
</main>
<script type="application/json" id="story">{{story}}</script>
<script>{{code}}</script>
</body>
</html>
```

- [ ] **Step 5: Write `assets/styles.css`**

```css
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%}
body{background:#080c09;color:#fff;font-family:"Mona Sans",system-ui,sans-serif;display:grid;place-items:center;overflow:hidden;-webkit-tap-highlight-color:transparent}
main{position:relative;width:min(100vw,calc((100dvh - 34px) * 9 / 16))}
button{font-family:inherit;cursor:pointer}
button:focus-visible{outline:3px solid #1a61fe;outline-offset:2px}
#progress{display:flex;gap:4px;padding:0 4px;margin-bottom:10px}
#progress i{flex:1;height:4px;border-radius:4px;background:#3b443d}
#progress i.on{background:#5fed83}
#prev,#next{position:absolute;top:50%;width:48px;height:48px;border-radius:50%;border:1px solid #909692;background:#101411;color:#fff;font-size:20px}
#prev{right:calc(100% + 20px)}
#next{left:calc(100% + 20px)}
@media(max-aspect-ratio:1/1){#prev,#next{opacity:0;pointer-events:none}#prev{right:auto;left:8px}#next{left:auto;right:8px}#prev:focus-visible,#next:focus-visible{opacity:1}}
#live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}

.s{position:relative;aspect-ratio:9/16;container-type:size;overflow:hidden;border-radius:12px;text-align:left;-webkit-user-select:none;user-select:none}
.pad,.bare{position:absolute;inset:0;display:flex;flex-direction:column}
.pad{padding:9cqw 8cqw}
.s h3{font-weight:700;font-size:9.6cqw;line-height:1.04;text-wrap:balance}
.n{font-weight:700;line-height:1;font-variant-numeric:tabular-nums}
.t{font-weight:500;font-size:4.5cqw;line-height:1.35;color:#9198a1}
.t b{color:#f0f6fc}
.c{font-weight:550;font-size:4cqw;line-height:1.35}
.push{margin-top:auto}
.two{display:grid;grid-template-columns:40cqw 40cqw;gap:4cqw}
.col{display:flex;flex-direction:column;justify-content:flex-end;gap:2cqw}
.cut{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.sq{display:grid}
.sq i{display:grid;place-items:center;aspect-ratio:1;border-radius:18%;font-style:normal;font-weight:650;line-height:1}
.sq span{text-align:center;font-weight:650;font-size:3.4cqw}
.bleed{position:absolute;inset:0 0 auto;grid-template-columns:repeat(13,1fr);gap:1cqw;padding:1cqw}
.strip{position:absolute;right:8cqw;top:9cqw;grid-template-columns:repeat(7,2.5cqw);gap:.54cqw}
.mon{position:absolute;right:32cqw;font-size:3.2cqw;font-weight:500;color:#9198a1;line-height:2.5cqw}
.l0{background:#151b23}.l1{background:#033a16}.l2{background:#196c2e}.l3{background:#2ea043}.l4{background:#56d364}
.half{position:relative;width:84cqw;height:84cqw;background:#dbbffd;border-radius:3cqw;color:#101411;overflow:hidden}
.half div{position:absolute;right:5cqw;top:5cqw;text-align:right}
.half div b{font-size:13cqw;line-height:1}
.half i{position:absolute;left:0;bottom:0;background:#101411;border-radius:0 3cqw 0 0}
.hour{display:flex;align-items:center;gap:.7cqw;height:4cqw;font-size:3cqw;font-weight:600}
.hour span{width:10cqw}
.hour i{width:2.95cqw;height:2.95cqw;border-radius:18%;background:currentColor}
.repo{display:flex;justify-content:space-between;gap:3cqw;font-weight:650;font-size:5cqw;margin-bottom:1.6cqw}
.band{display:flex;justify-content:space-between;align-items:flex-end;padding:0 8cqw 2.8cqw;font-weight:650;font-size:4.8cqw;line-height:1}
.band.lead{flex:1;flex-direction:column;align-items:flex-start;padding:9cqw 8cqw 6cqw}
.opt{font-weight:700;font-size:8cqw;line-height:1;text-align:left;padding:6cqw;border:0;border-radius:3cqw;background:#101411;color:#f2f5f3}
.opt.yes{background:#08872b}
.opt.no{background:#b6bfb8;color:#101411}
.card{display:block;height:132cqw;width:74.25cqw;margin:0 auto;border-radius:3cqw}
.layouts{display:grid;grid-template-columns:repeat(3,1fr);gap:2cqw;margin-top:5cqw}
.layouts button,.save{font-weight:650;font-size:3.8cqw;padding:3cqw 1cqw;border-radius:2cqw;border:1px solid #909692;background:none;color:inherit}
.layouts button[aria-pressed=true]{background:#f0f6fc;color:#101411}
.save{margin-top:2cqw;background:#5fed83;border-color:#5fed83;color:#0a241b}

@media(prefers-reduced-motion:no-preference){
.r1{animation:in .6s .15s both cubic-bezier(.2,.8,.2,1)}
.r2{animation:in .7s 1s both cubic-bezier(.2,.8,.2,1)}
.r3{animation:in .6s 2s both}
@keyframes in{from{opacity:0;transform:translateY(4cqw)}}
}
```

- [ ] **Step 6: Write `assets/player.js`**

```js
(() => {
  if (typeof document === 'undefined') return;
  const d = derive(JSON.parse(document.getElementById('story').textContent));
  const slides = shownSlides(d), stage = document.getElementById('stage'), progress = document.getElementById('progress'), live = document.getElementById('live');
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let current = -1;

  function countUp(el) {
    const end = Number(el.dataset.n), start = performance.now() + 1000;
    const frame = t => {
      if (!el.isConnected) return;
      const k = Math.min(1, Math.max(0, (t - start) / 900));
      el.textContent = num(Math.round(end * (1 - (1 - k) ** 3)));
      if (k < 1) requestAnimationFrame(frame);
    };
    frame(performance.now());
  }

  function question() {
    const options = stage.querySelectorAll('.opt');
    options.forEach(b => { b.onclick = () => options.forEach(o => o.classList.add(o.dataset.ok === '1' ? 'yes' : 'no')); });
  }

  function shareCard() {
    const canvas = stage.querySelector('canvas'), buttons = [...stage.querySelectorAll('[data-layout]')];
    const choose = layout => {
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === layout)));
      drawCard(canvas.getContext('2d'), d, layout);
    };
    buttons.forEach((b, i) => { b.onclick = () => choose(i); });
    stage.querySelector('.save').onclick = () => canvas.toBlob(blob => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `github-wrapped-${d.year}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    });
    Promise.all([500, 700].map(w => document.fonts.load(`${w} 50px "Mona Sans"`))).then(() => choose(0), () => choose(0));
  }

  function show(i) {
    const target = Math.max(0, Math.min(slides.length - 1, i));
    if (target === current) return;
    current = target;
    stage.innerHTML = render(slides[current], d);
    live.textContent = slides[current].id;
    progress.innerHTML = slides.map((_, k) => `<i class="${k <= current ? 'on' : ''}"></i>`).join('');
    if (!still) stage.querySelectorAll('[data-n]').forEach(countUp);
    question();
    if (stage.querySelector('canvas')) shareCard();
    try { history.replaceState(null, '', `#${current + 1}`); } catch { /* Safari limits how often the address can change. */ }
  }

  document.getElementById('prev').onclick = () => show(current - 1);
  document.getElementById('next').onclick = () => show(current + 1);
  stage.onclick = e => {
    if (e.target.closest('button')) return;
    const box = stage.getBoundingClientRect();
    show(current + (e.clientX - box.left < box.width / 3 ? -1 : 1));
  };
  addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight') show(current + 1);
    if (e.key === 'ArrowLeft') show(current - 1);
  });
  show((parseInt(location.hash.slice(1), 10) || 1) - 1);
})();
```

- [ ] **Step 7: Write `tests/player.test.mjs`**

This test runs the real player with a small stand-in for the browser page.

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './browser.mjs';
import { busy } from './fixtures.mjs';

const PARTS = { '.opt': /class="opt" data-ok="(\d)"/g, '[data-layout]': /data-layout="(\d)"/g, '[data-n]': /data-n="(\d+)"/g, canvas: /<canvas/g, '.save': /class="save"/g };
const ctx = new Proxy({}, { get: (_, key) => key === 'measureText' ? () => ({ width: 1 }) : () => {}, set: () => true });

class Element {
  constructor(value) { Object.assign(this, { value, attrs: {}, marks: [], found: {}, dataset: { ok: value, n: value }, isConnected: true, html: '', classList: { add: c => this.marks.push(c) } }); }
  set innerHTML(html) { this.html = html; this.found = {}; this.writes = (this.writes ?? 0) + 1; }
  get innerHTML() { return this.html; }
  querySelectorAll(selector) { return this.found[selector] ??= [...this.html.matchAll(PARTS[selector])].map(m => new Element(m[1])); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  setAttribute(name, value) { this.attrs[name] = value; }
  getContext() { return ctx; }
  toBlob(done) { done('image'); }
  click() { this.clicked = true; }
  getBoundingClientRect() { return { left: 100, width: 200 }; }
}

function open({ hash = '', still = true, historyFails = false } = {}) {
  const ids = Object.fromEntries(['story', 'stage', 'progress', 'live', 'prev', 'next'].map(id => [id, new Element()]));
  ids.story.textContent = JSON.stringify(busy);
  const page = { ids, stage: ids.stage, frames: [], links: [], hashes: [] };
  load(['slides.js', 'card.js', 'player.js'], '', {
    document: { getElementById: id => ids[id], createElement: () => { const link = new Element(); page.links.push(link); return link; }, fonts: { load: async () => [] } },
    matchMedia: () => ({ matches: still }), performance: { now: () => 0 }, requestAnimationFrame: f => page.frames.push(f),
    location: { hash }, history: { replaceState: (a, b, to) => { if (historyFails) throw new Error('too many calls'); page.hashes.push(to); } },
    addEventListener: (type, f) => { page[type] = f; }, URL: { createObjectURL: () => 'blob:1', revokeObjectURL() {} }, setTimeout() {},
  });
  page.press = (key, over = {}) => page.keydown({ key, ...over });
  return page;
}

test('arrow keys change the slide and stop at both ends', () => {
  const page = open();
  page.press('ArrowLeft');
  assert.equal(page.stage.writes, 1);
  page.press('ArrowRight');
  assert.equal(page.ids.live.textContent, 'Total contributions');
  assert.equal(page.hashes.at(-1), '#2');
  for (let i = 0; i < 40; i++) page.press('ArrowRight');
  assert.equal(page.stage.writes, 18);
});

test('a tap on the left goes back, and a tap on the right goes forward', () => {
  const page = open({ hash: '#3' }), tap = (part, button = null) => page.stage.onclick({ clientX: 100 + 200 * part, target: { closest: () => button } });
  tap(.9);
  assert.equal(page.hashes.at(-1), '#4');
  tap(.1);
  assert.equal(page.hashes.at(-1), '#3');
  tap(.9, {});
  assert.equal(page.hashes.at(-1), '#3');
});

test('browser shortcuts do not change the slide', () => {
  const page = open({ hash: '#3' });
  for (const key of ['altKey', 'ctrlKey', 'metaKey']) page.press('ArrowLeft', { [key]: true });
  assert.equal(page.stage.writes, 1);
});

test('the question shows the answer after a choice', () => {
  const page = open({ hash: '#8' }), options = page.stage.querySelectorAll('.opt');
  assert.equal(options.length, 4);
  assert.ok(options.every(o => !o.marks.length));
  options[0].onclick();
  assert.deepEqual(options.map(o => o.marks[0]).sort(), ['no', 'no', 'no', 'yes']);
});

test('numbers count up, but not with reduced motion', () => {
  assert.ok(open({ hash: '#2', still: false }).frames.length > 0);
  assert.equal(open({ hash: '#2' }).frames.length, 0);
});

test('the share card changes layout and saves, also when the address cannot change', async () => {
  const page = open({ hash: '#18', historyFails: true });
  await new Promise(setImmediate);
  const pressed = () => page.stage.querySelectorAll('[data-layout]').map(b => b.attrs['aria-pressed']);
  assert.deepEqual(pressed(), ['true', 'false', 'false']);
  page.stage.querySelectorAll('[data-layout]')[2].onclick();
  assert.deepEqual(pressed(), ['false', 'false', 'true']);
  page.stage.querySelector('.save').onclick();
  assert.deepEqual([page.links[0].download, page.links[0].clicked], ['github-wrapped-2026.png', true]);
});
```

Run: `node --test tests/player.test.mjs`
Expected: 6 tests pass

- [ ] **Step 8: Run the page test and see it pass**

Run: `node --test tests/page.test.mjs`
Expected: 3 tests pass. If the network test finds `href="`, look for a link in the template or slides and remove it. `link.href =` in `player.js` does not match the pattern.

- [ ] **Step 9: Look at the page in a browser**

```bash
mkdir -p "$TEMP/wrapped-check"
node -e "import('./scripts/page.mjs').then(async p=>{const f=await import('./tests/fixtures.mjs'),fs=await import('node:fs');for(const k of ['busy','quiet','minimum'])fs.writeFileSync(process.env.TEMP+'/wrapped-check/'+k+'.html',p.buildPage(f[k]))})"
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
W=$(cygpath -m "$TEMP/wrapped-check")
for k in busy quiet; do for s in 1 2 4 10 18; do "$CHROME" --headless=new --disable-gpu --user-data-dir="$W/profile" --force-prefers-reduced-motion --hide-scrollbars --window-size=900,900 --virtual-time-budget=4000 --screenshot="$W/$k-$s.png" "file:///$W/$k.html#$s" 2>/dev/null; done; done; ls "$W"
```

Open the images. Compare them with `mockups/story/index.html`. Check that the font is Mona Sans, no text overlaps, and slide 18 shows the card with four buttons. Take one more with `--window-size=390,844` and check that the slide fits a phone screen.

- [ ] **Step 10: Commit**

```bash
git add assets scripts/page.mjs tests/page.test.mjs tests/player.test.mjs
git commit -m "feat: build the self-contained story page"
```

---

### Task 10: The command

**Files:**
- Create: `scripts/run.mjs`, `scripts/wrapped.mjs`
- Test: `tests/run.test.mjs`

- [ ] **Step 1: Write the failing test**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from '../scripts/run.mjs';

const today = new Date(2026, 1, 10);
const ok = body => ({ status: 0, stderr: '', stdout: `HTTP/2.0 200 OK\n\n${JSON.stringify(body)}` });
const fakeGh = count => args => {
  const call = args.join(' ');
  if (call.endsWith(' user')) return ok({ login: 'me' });
  if (call.includes('contributionsCollection')) return ok({ data: { viewer: { contributionsCollection: { restrictedContributionsCount: 0, contributionCalendar: { weeks: [{ contributionDays: [{ date: '2026-01-03', contributionCount: count }] }] } } } } });
  if (call.includes('search/commits')) return ok({ total_count: 0, items: [] });
  return ok({ data: { search: { issueCount: 0, pageInfo: { hasNextPage: false }, nodes: [] } } });
};
function setup(gh, ...argv) {
  const out = mkdtempSync(join(tmpdir(), 'wrapped-')), logs = [], prints = [], opened = [];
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
});

test('the command shows help and explains wrong options', () => {
  const start = (...args) => spawnSync(process.execPath, ['scripts/wrapped.mjs', ...args], { encoding: 'utf8' });
  const help = start('--help');
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--hide-names/);
  const wrong = start('--wrong');
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /--help/);
  assert.doesNotMatch(wrong.stderr, /at .*\.mjs/);
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test tests/run.test.mjs`
Expected: FAIL with `Cannot find module` for `scripts/run.mjs`

- [ ] **Step 3: Write `scripts/run.mjs`**

```js
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { collect } from './collect.mjs';
import { createGitHub, runGh, sleep } from './github.mjs';
import { HELP, parseOptions, UserError } from './options.mjs';
import { buildPage } from './page.mjs';
import { openProgress } from './progress.mjs';
import { buildStory } from './stats.mjs';

const OPENERS = { win32: ['rundll32', 'url.dll,FileProtocolHandler'], darwin: ['open'] };

function openBrowser(file) {
  const [command, ...args] = OPENERS[process.platform] ?? ['xdg-open'];
  const child = spawn(command, [...args, file], { detached: true, stdio: 'ignore' });
  child.on('error', () => {});
  child.unref();
}

export async function run(argv, { today = new Date(), gh: call = runGh, wait = sleep, log = console.error, print = console.log, open = openBrowser } = {}) {
  const options = parseOptions(argv, today);
  if (options.help) return print(HELP);
  const { year, out } = options;
  log(`Showing ${year}. For another year, add --year followed by the year.`);

  const gh = createGitHub({ run: call, wait, log });
  const { login } = await gh.rest('user');
  log(`Signed in as ${login}. This can take a few minutes, because GitHub limits fast requests.`);

  const progress = openProgress(join(out, `.progress-${login}-${year}.json`), { fresh: options.fresh });
  try {
    progress.set('notes', progress.get('notes') ?? []);
  } catch (error) {
    throw new UserError(`Cannot write to ${out}. Choose another folder with --out.\n${error.message}`);
  }
  const raw = await collect({ gh, login, year, today, progress, log });
  if (!raw.calendar.days.some(d => d.count)) {
    progress.clear();
    throw new UserError(`${login} has no contributions in ${year}. Try another year with --year.`);
  }

  const file = join(out, `github-wrapped-${year}.html`);
  writeFileSync(file, buildPage(buildStory(raw, { login, year, today }), options));
  if (!raw.failed) progress.clear();
  raw.notes.forEach(note => log(`Note: ${note}`));
  if (!options.hideNames) log('The page can show private repository and teammate names. The share card never does.');
  print(file);
  if (options.open) open(file);
}
```

- [ ] **Step 4: Write `scripts/wrapped.mjs`**

```js
#!/usr/bin/env node
const [major, minor] = process.versions.node.split('.').map(Number);

if (major < 18 || (major === 18 && minor < 3)) {
  console.error(`GitHub Wrapped needs Node 18.3 or newer. You have ${process.versions.node}. Get a newer version from https://nodejs.org`);
  process.exitCode = 1;
} else {
  // Loaded here so that an old Node version shows the message above.
  import('./run.mjs').then(({ run }) => run(process.argv.slice(2))).catch(error => {
    console.error(`\n${error.constructor.name === 'UserError' ? error.message : error.stack}`);
    process.exitCode = 1;
  });
}
```

- [ ] **Step 5: Run all tests**

Run: `npm test`
Expected: all tests pass, 0 fail

- [ ] **Step 6: Commit**

```bash
git add scripts/run.mjs scripts/wrapped.mjs tests/run.test.mjs
git update-index --chmod=+x scripts/wrapped.mjs
git commit -m "feat: add the github-wrapped command"
```

---

### Task 11: Instructions and screenshots

**Files:**
- Create: `SKILL.md`, `README.md`, `docs/images/story.png`, `docs/images/cards.png`

Skill folders, checked in vendor documentation on 2026-12-16: Codex, Cursor, GitHub Copilot and Gemini CLI read `~/.agents/skills`. Claude Code reads `~/.claude/skills`. The [Agent Skills specification](https://agentskills.io/specification) needs `name` and `description`, and `name` must match the folder name.

- [ ] **Step 1: Write `SKILL.md`**

```markdown
---
name: github-wrapped
description: Builds a year-in-review story page from the user's own GitHub activity, private work included, with a share card. Use when the user asks for "github wrapped", "my GitHub Wrapped", "my year on GitHub", "my year in code", or a recap of their commits, pull requests and reviews for a year.
license: MIT
compatibility: Needs Node 18.3 or newer, the GitHub CLI (gh) signed in to github.com, and network access.
---

# GitHub Wrapped

A command reads the signed-in person's GitHub activity for one year and writes one HTML page. It only reads from GitHub and uploads nothing.

## Steps

1. Choose the year.
   - If the person named a year, use it.
   - If today is in January or February and they did not name a year, ask which year they want.
   - In other months, do not ask. The command uses the current year.
2. Run the command from this folder. It can take several minutes, so use a long time limit or run it in the background.

   ```
   node scripts/wrapped.mjs --year <year>
   ```

3. If the command stops, it prints what to do. Tell the person. They must run `gh auth login` themselves, because it needs their sign-in. After a rate limit, run the same command again later. It continues from saved progress.
4. The last line of the output is the path of the page. The page opens in the browser. Give the person the path, and any line that starts with "Note:".
5. Do not tell them the results. The story shows them.

## Options

- `--hide-names`: replaces private repository names and the teammate name. Use it when the person wants to send the whole page to someone.
- `--out <folder>`: output folder. The default is `~/github-wrapped`.
- `--no-open`: does not open the browser.
- `--fresh`: ignores saved progress.

## Privacy

The page can show private repository names and a teammate's username. The share card never shows them, so it is safe to post. The command works only for the signed-in account. It cannot read another person's year.
```

- [ ] **Step 2: Make the screenshots from invented data**

```bash
W=$(cygpath -m "$TEMP/wrapped-check"); mkdir -p docs/images
cat > "$TEMP/wrapped-check/shots.mjs" <<'E'
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const at = p => import(pathToFileURL(`${process.cwd()}/${p}`));
const { buildPage } = await at('scripts/page.mjs'), { busy } = await at('tests/fixtures.mjs'), dir = process.argv[2];
writeFileSync(`${dir}/sample.html`, buildPage({ ...busy, login: 'sample-dev' }, { hideNames: true }));
const frames = list => `<body style="margin:0;background:#e4ebe6;display:flex;gap:16px;padding:16px">${list.map(n => `<iframe src="sample.html#${n}" style="border:0;width:300px;height:567px"></iframe>`).join('')}`;
writeFileSync(`${dir}/story.html`, frames([1, 3, 7, 9, 11, 15]));
writeFileSync(`${dir}/cards.html`, frames([17, 18]));
E
node "$W/shots.mjs" "$W"
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
shot(){ "$CHROME" --headless=new --disable-gpu --user-data-dir="$W/profile" --force-prefers-reduced-motion --hide-scrollbars --window-size=$2 --virtual-time-budget=5000 --screenshot="$(cygpath -m "$PWD")/docs/images/$1.png" "file:///$W/$1.html" 2>/dev/null; }
shot story 1912,599; shot cards 648,599; ls -l docs/images
```

Open both images. Check that every slide is complete and all names are invented.

- [ ] **Step 3: Write `README.md`**

````markdown
# GitHub Wrapped

Your year on GitHub as a story, private work included. Run one command, tap through up to 18 slides, and save a share card.

![Slides: cover, last year, streak, commit clock, languages and reviews](docs/images/story.png)

Everything runs on your computer. The tool only reads from GitHub and uploads nothing.

## Before you start

1. Install [Node](https://nodejs.org) 18.3 or newer.
2. Install the [GitHub CLI](https://cli.github.com).
3. Sign in once:

   ```
   gh auth login
   ```

## Run it

```
npx github:TeeThanakit/github-wrapped
```

It takes about 3 to 5 minutes for a few thousand contributions, because GitHub limits fast requests. If it stops, run the same command again within a day. It continues from where it stopped.

Your page opens in the browser. It is one file, saved in the `github-wrapped` folder in your home folder. You can open it again at any time, also offline.

| Option | Effect |
|---|---|
| `--year 2025` | Show another year. In January and February, the default is the previous year |
| `--hide-names` | Replace private repository names and your teammate's name |
| `--out <folder>` | Save the page in another folder |
| `--no-open` | Do not open the browser |
| `--fresh` | Ignore saved progress |

## Use it with an AI agent

The folder is also an [Agent Skill](https://agentskills.io). Copy it into your agent's skills folder, start a new chat, and ask for "my GitHub Wrapped".

**Codex, Cursor, GitHub Copilot and Gemini CLI**

Mac or Linux:

```bash
git clone https://github.com/TeeThanakit/github-wrapped ~/.agents/skills/github-wrapped
```

Windows (PowerShell):

```powershell
git clone https://github.com/TeeThanakit/github-wrapped "$env:USERPROFILE\.agents\skills\github-wrapped"
```

**Claude Code**

Mac or Linux:

```bash
git clone https://github.com/TeeThanakit/github-wrapped ~/.claude/skills/github-wrapped
```

Windows (PowerShell):

```powershell
git clone https://github.com/TeeThanakit/github-wrapped "$env:USERPROFILE\.claude\skills\github-wrapped"
```

**Any other agent that can run commands:** paste this.

```
Read https://github.com/TeeThanakit/github-wrapped and run it for me.
```

## What you see

Total contributions, last year compared with this year, private and public work, your biggest day, your longest streak, the hour you commit, top repositories, languages, features and fixes, work with AI tools, pull requests, reviews, your closest teammate, and your GitHub personality.

A slide is left out when there is too little data for it.

![Personality slide and share card](docs/images/cards.png)

## Privacy

- The tool uses your own GitHub CLI sign-in. It never asks for a password or token.
- The page can show private repository names and a teammate's username. Use `--hide-names` before you send the page to someone.
- The share card never shows those names, so it is safe to post.
- The finished page makes no network requests.

## How it counts

- **Contributions** come from your GitHub contribution graph. They include commits, pull requests, reviews and issues. Private work is included when private contributions are turned on in your GitHub profile settings. The tool tells you if they seem to be turned off.
- **Commits** come from GitHub search, which covers the default branch of each repository.
- **Languages** use the main language of each repository you committed to, counted by commits.
- **Pull requests and reviews** use pull requests that were opened in that year. Bots are not counted.
- **Hours and days** use the time zone of your computer.

## Problems

| Message | What to do |
|---|---|
| The GitHub CLI (gh) is not installed | Install it from [cli.github.com](https://cli.github.com) |
| You are not signed in | Run `gh auth login` |
| GitHub asks us to slow down | The tool waits and tries again. If it stops, run the same command again later |
| GitHub has a problem | Run the same command again later |
| GitHub blocks this sign-in from some repositories | If they belong to your company, ask it to allow the GitHub CLI. You can also continue without that work |

It works with github.com. It does not work with GitHub Enterprise Server.

## Licence and credit

The code has the [MIT licence](LICENSE). The Mona Sans font has the [SIL Open Font License](assets/fonts/OFL.txt).

The idea comes from [claude-wrapped](https://github.com/nateherkai/claude-wrapped) by Nate Herk.

This is an unofficial project. It is not affiliated with GitHub.
````

- [ ] **Step 4: Commit**

```bash
git add SKILL.md README.md docs/images
git commit -m "docs: add instructions for people and agents"
```

---

### Task 12: Real run and checks before publishing

**Files:**
- Modify: `docs/moai/specs/2026-12-16-github-wrapped-design.md` (file table)
- Delete: `mockups/`

- [ ] **Step 1: Run it with the real account**

```bash
time node scripts/wrapped.mjs --year 2026 --out "$TEMP/wrapped-real"
```

Expected: exit code 0, and the last line is the page path. Compare the page with `mockups/story/index.html`, account "Your real data". Numbers can be a little higher, because time has passed. Commits, reviews, pull requests and languages must otherwise agree. Look into every difference that new activity does not explain. If the time is not 3 to 5 minutes, correct the README.

- [ ] **Step 2: Test a stop in the middle**

Start the command again with `--fresh`, stop it with Ctrl+C after "Reading commits: 2026-03", then run it without `--fresh`.
Expected: the second run does not print "Reading commits: 2026-01".

- [ ] **Step 3: Test the `npx` command without publishing**

```bash
D=$(mktemp -d) && npm pack --silent --pack-destination "$D" && (cd "$D" && npx --yes ./github-wrapped-1.0.0.tgz --help)
tar -tzf "$D/github-wrapped-1.0.0.tgz"
```

Expected: the help text. The list has `scripts`, `assets`, `SKILL.md`, `README.md`, `LICENSE` and `package.json` only.

- [ ] **Step 4: Remove the mockup and update the spec**

The slides now live in `assets/`, so the mockup is not needed. Before you delete `mockups/`, ask the owner, because `data.local.js` is not in git and cannot be restored.

```bash
git rm -r -q mockups
```

In the spec, replace the sentence "The visual reference is `mockups/story`." with "The slides are in `assets/slides.js`.", replace "The scores are in `mockups/story/slides.js`." with "The scores are in `assets/slides.js`.", and add these rows to the repository table:

```markdown
| `scripts/run.mjs` | Joins the steps, prints messages, opens the page |
| `scripts/options.mjs` | Options and default year |
| `scripts/progress.mjs` | Saves and loads finished parts |
| `scripts/collect.mjs` | Decides what to fetch and reduces each record |
```

- [ ] **Step 5: Check the whole history for private data**

Take the private names from the real page, not from this plan:

```bash
node -e "const h=require('fs').readFileSync(process.env.TEMP+'/wrapped-real/github-wrapped-2026.html','utf8');const s=JSON.parse(h.match(/id=\"story\">(.*?)<\/script>/s)[1]);console.log([...s.repos.filter(r=>r.priv).flatMap(r=>r.n.split('/')).filter(n=>n!==s.login),s.mate?.login].filter(Boolean).join('\n'))" | sort -u > "$TEMP/wrapped-real/names.txt"
git log --all -p | grep -n -i -F -f "$TEMP/wrapped-real/names.txt"; echo "found: $?"
git log --format='%an <%ae>' | sort | uniq -c
```

Expected: `found: 1` means no private name is in the history. Show the author list to the owner, because these addresses become public.

- [ ] **Step 6: Run all tests and commit**

```bash
npm test
git add -A docs && git commit -m "docs: update the design after the build"
rm -rf "$TEMP/wrapped-real" "$TEMP/wrapped-check"
git status --short
```

Expected: all tests pass, and the working folder is clean.

- [ ] **Step 7: Report to the owner**

List what still needs a person before publishing: the README steps on a second operating system, the page in Safari and Firefox, the name "GitHub Wrapped", and the email addresses in the commit history. Do not create a GitHub repository and do not push.
