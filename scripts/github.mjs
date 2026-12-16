import { spawnSync } from 'node:child_process';
import { UserError } from './options.mjs';

export const SEARCH_LIMIT = 1000;
export const SAVED_NOTE = 'Progress is saved for 2 hours.';
const MORE_TRIES = 4;
const DEFAULT_WAIT = 60_000;
const SERVER_WAIT = 15_000;
const LONGEST_WAIT = 15 * 60_000;
const CALL_TIMEOUT = 120_000;
const SEARCH_GAP = 2_000;
const SLOW_SEARCH_GAP = 10_000;
const SLOW_GRAPHQL_PAUSE = 1_500;
const BLOCKED = /SAML|OAuth App access restrictions|IP allow list/i;
const SERVER_PROBLEM = /something went wrong|timed? ?out|respond to your request in time/i;

const noAccess = error => ['FORBIDDEN', 'NOT_FOUND'].includes(error.type) || BLOCKED.test(error.message);

export const stopsRun = error => error instanceof UserError && !error.partOnly;

export const sleep = ms => new Promise(done => setTimeout(done, ms));

const CHANGES_OUTPUT = ['CLICOLOR_FORCE', 'GH_FORCE_TTY', 'GH_DEBUG', 'DEBUG'];

// Windows ignores the case of these names, so it is ignored here too.
export const ghEnvironment = env => ({
  ...Object.fromEntries(Object.entries(env).filter(([name]) => !CHANGES_OUTPUT.includes(name.toUpperCase()))),
  GH_HOST: 'github.com', GH_PROMPT_DISABLED: '1', NO_COLOR: '1', GH_PAGER: '',
});

export function runGh(args) {
  const r = spawnSync('gh', args, {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    timeout: CALL_TIMEOUT,
    env: ghEnvironment(process.env),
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
  const state = { blocked: false, slow: false, sent: 0 };
  let nextSearch = 0;

  const waitTime = headers => {
    if (headers['retry-after']) return Number(headers['retry-after']) * 1000;
    if (headers['x-ratelimit-remaining'] === '0') return Math.max(0, Number(headers['x-ratelimit-reset']) * 1000 - (Date.parse(headers.date) || now())) + 1000;
    return DEFAULT_WAIT;
  };

  async function request(args, { retry = true } = {}) {
    for (let tries = 0; ; tries++) {
      state.sent = now();
      const r = run(['api', '-i', ...args]);
      if (r.missing) throw new UserError('The GitHub CLI (gh) is not installed. Get it from https://cli.github.com, then run:\n  gh auth login');
      if (r.status === 4) throw signIn();
      const { code, headers, body } = parseResponse(r.stdout);
      if (code === 401) throw signIn();
      if (!code || r.status === null) throw new UserError(`Could not reach GitHub. Check your connection, then run the command again.\n${r.stderr.trim()}`);

      const errors = body?.errors ?? [];
      const message = [body?.message, ...errors.map(e => e.message)].filter(Boolean).join(' ') || r.stderr.trim();
      if (headers['x-github-sso']?.startsWith('partial-results') || errors.some(e => e.type === 'FORBIDDEN') || (r.status && BLOCKED.test(message))) state.blocked = true;
      if ((r.status === 0 && body) || (body?.data && errors.length && errors.every(noAccess))) return body;

      const limited = code === 429 || /rate limit/i.test(message);
      if (!limited && code < 500 && !SERVER_PROBLEM.test(message)) throw new Error(message || `GitHub returned status ${code}`);
      if (limited) state.slow = true;
      const ms = limited ? waitTime(headers) : SERVER_WAIT;
      const reason = limited ? 'GitHub asks us to slow down.' : `GitHub has a problem${code >= 500 ? ` (status ${code})` : ''}.`;
      if (tries >= (limited || retry ? MORE_TRIES : 0) || ms > LONGEST_WAIT) {
        const when = ms > LONGEST_WAIT ? `in about ${Math.ceil(ms / 60_000)} minutes` : 'later';
        const error = new UserError(`${reason} Run the same command again ${when}.${limited ? ` ${SAVED_NOTE}` : ''}`);
        throw Object.assign(error, { partOnly: !limited });
      }
      log(`${reason} Trying again in ${Math.ceil(ms / 1000)} seconds.`);
      await wait(ms);
    }
  }

  const fields = values => Object.entries(values).filter(([, v]) => v != null).flatMap(([k, v]) => ['-f', `${k}=${v}`]);
  const rest = (path, params = {}) => request(['-X', 'GET', path, ...fields(params)]);
  return {
    get blocked() { return state.blocked; },
    rest,
    async searchCommits(params) {
      const ms = nextSearch - now();
      if (ms > 0) await wait(ms);
      const body = await rest('search/commits', params);
      nextSearch = state.sent + (state.slow ? SLOW_SEARCH_GAP : SEARCH_GAP);
      return body;
    },
    async graphql(query, variables = {}, options) {
      const { data } = await request(['graphql', ...fields({ query, ...variables })], options);
      if (state.slow) await wait(SLOW_GRAPHQL_PAUSE);
      return data;
    },
  };
}
