import { createHash } from 'node:crypto';
import { halves, period } from './dates.mjs';
import { SEARCH_LIMIT, stopsRun } from './github.mjs';
import { readHistories } from './history.mjs';
import { aiToolsOf, labelOf } from './messages.mjs';

const PAGE = 100;
const SEARCH_TRIES = 3;
const ROUNDS = 5;
const LONGEST_SKIP = 4000;

const record = (sha, d, repo, priv, message) => ({ sha, d, repo, priv, label: labelOf(message), ai: aiToolsOf(message) });
const byDate = (a, b) => Date.parse(a.d) - Date.parse(b.d) || (a.repo < b.repo ? -1 : 1);
const keyOf = c => `${c.repo} ${c.sha}`;
const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 16);
const finished = page => !page.incomplete && page.items.length >= page.total;

export async function readCommits({ gh, login, id, range, seeds, saved, keep, warn, log }) {
  const histories = new Map(), shown = new Map(), newest = new Map(), tried = new Set(), languages = {};
  let problem = null, partial = false;

  async function search(dates, names, page = 1) {
    const query = { q: `author:${login} author-date:${period(dates)}${names}`, sort: 'author-date', order: 'desc', per_page: PAGE, page };
    let r;
    for (let tries = 0; tries < SEARCH_TRIES && (!r || r.incomplete_results); tries++) r = await gh.searchCommits(query);
    return {
      total: r.total_count, incomplete: r.incomplete_results,
      items: r.items.map(c => record(c.sha, c.commit.author.date, c.repository.full_name, c.repository.private, c.commit.message)),
    };
  }

  async function searchYear(names) {
    let page = await search(range, names);
    if (page.incomplete && range.from !== range.to) {
      const [a, b] = halves(range), later = await search(b, names), earlier = await search(a, names);
      page = { split: true, total: later.total + earlier.total, incomplete: later.incomplete || earlier.incomplete, items: [...later.items, ...earlier.items] };
    }
    for (const c of page.items) {
      shown.set(c.repo, [...(shown.get(c.repo) ?? []), c]);
      newest.set(c.repo, Math.max(newest.get(c.repo) ?? 0, Date.parse(c.d)));
    }
    addNewer();
    return page;
  }

  // A saved history can be older than the search.
  function addNewer() {
    for (const [name, commits] of histories) {
      const last = Date.parse(commits.reduce((a, b) => byDate(a, b) > 0 ? a : b).d);
      const newer = new Map((shown.get(name) ?? []).filter(c => Date.parse(c.d) > last).map(c => [c.sha, c]));
      if (newer.size) histories.set(name, [...commits, ...newer.values()]);
    }
  }

  async function searchAll(dates, skip, first) {
    const key = `search:${dates.from}..${dates.to}${skip && `:${hash(skip)}`}`, done = saved(key);
    if (done) return done;
    log(`Reading commits: ${dates.from} to ${dates.to}`);
    let page = first ?? await search(dates, skip), { incomplete } = page;
    if (dates.from !== dates.to && (page.split || page.total > SEARCH_LIMIT)) {
      const [a, b] = halves(dates);
      return [...await searchAll(a, skip), ...await searchAll(b, skip)];
    }
    const items = [...page.items], expected = Math.min(page.total, SEARCH_LIMIT);
    if (page.total > SEARCH_LIMIT) warn.tooMany(dates);
    for (let n = 2; n <= Math.ceil(expected / PAGE) && page.items.length; n++) {
      page = await search(dates, skip, n);
      incomplete ||= page.incomplete;
      items.push(...page.items);
    }
    if (incomplete || new Set(items.map(keyOf)).size < expected) partial = true;
    else keep(key, items);
    return items;
  }

  async function attempt(work) {
    try { return await work(); } catch (error) {
      if (stopsRun(error)) throw error;
      problem = error;
      return null;
    }
  }

  async function readFrom(names) {
    const fresh = [...new Set(names)].filter(name => !tried.has(name));
    if (!fresh.length) return;
    log(`Reading commits in ${fresh.length} ${fresh.length === 1 ? 'repository' : 'repositories'}`);
    fresh.forEach(name => tried.add(name));
    for (const [name, { commits, language }] of await readHistories(fresh, { gh, id, range, saved, keep, record })) {
      languages[name] = language;
      if (commits.length) histories.set(name, commits);
    }
    addNewer();
  }

  function largestThatFit() {
    const names = [];
    let length = 0;
    for (const [name] of [...histories].sort((a, b) => b[1].length - a[1].length)) {
      const more = ` -repo:${name}`.length;
      if (length + more > LONGEST_SKIP) continue;
      length += more;
      names.push(name);
    }
    return names.sort();
  }

  // Commits newer than the newest one in search are not counted, because the search index can be behind.
  const count = names => names.reduce((n, name) => n + histories.get(name).filter(c => !(Date.parse(c.d) > newest.get(name))).length, 0);

  // A repository counts only after a search showed it, so commits that search does not know cannot hide missing ones.
  async function allRead(names, total) {
    for (;;) {
      const unseen = names.filter(name => !newest.has(name));
      if (count(names.filter(name => newest.has(name))) >= total) return true;
      if (!unseen.length) return false;
      await searchYear(unseen.map(name => ` repo:${name}`).join(''));
      if (unseen.every(name => !newest.has(name))) return false;
    }
  }

  log('Finding your commits');
  const first = await searchYear('');
  let page = first, left = [];
  await readFrom(finished(first) ? seeds.filter(name => !newest.has(name)) : [...first.items.map(c => c.repo), ...seeds]);
  for (let round = 0; round < ROUNDS && !finished(page); round++) {
    const next = largestThatFit();
    if (next.join() === left.join()) break;
    page = await attempt(() => searchYear(next.map(name => ` -repo:${name}`).join('')));
    if (!page) break;
    left = next;
    if (!finished(page)) await readFrom(page.items.map(c => c.repo));
  }

  const comparable = page && !page.incomplete && !first.incomplete;
  const complete = comparable ? await attempt(() => allRead(left, first.total - page.total)) : null;
  const sameTotal = complete !== false && !first.incomplete && count([...histories.keys()]) === first.total;
  let items = page?.items ?? [], join = false;
  if (complete && !finished(page)) {
    const rest = await attempt(() => searchAll(range, left.map(name => ` -repo:${name}`).join(''), page));
    if (rest) items = [...rest, ...items];
    else partial = true;
  } else if (!complete && !sameTotal) {
    const all = await attempt(() => searchAll(range, '', first));
    if (!all) partial = true;
    items = [...(all ?? []), ...first.items, ...items];
    join = true;
  }
  if (partial && !sameTotal) {
    if (problem && !histories.size) throw problem;
    warn.incomplete(range, 'commits');
  }

  const searched = new Map(items.map(c => [keyOf(c), c])), perRepo = new Map();
  for (const c of searched.values()) perRepo.set(c.repo, (perRepo.get(c.repo) ?? 0) + 1);
  const whole = new Set([...histories.keys()].filter(name => !join && count([name]) >= (perRepo.get(name) ?? 0)));
  const seen = new Set(), commits = [...[...histories.values()].flat(), ...[...searched.values()].filter(c => !whole.has(c.repo))]
    .sort(byDate).filter(c => !seen.has(c.sha) && seen.add(c.sha));
  return { commits, languages };
}
