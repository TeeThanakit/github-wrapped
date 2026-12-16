const user = login => ({ login, __typename: login.endsWith('[bot]') ? 'Bot' : 'User' });
const page = (list, size, after) => {
  const start = Number(after ?? 0), end = start + size;
  return { pageInfo: { hasNextPage: end < list.length, endCursor: String(end) }, nodes: list.slice(start, end) };
};
const within = (time, [from, to]) => Date.parse(time) >= Date.parse(from) && Date.parse(time) <= Date.parse(to);
const spanIn = (text, word) => text.match(new RegExp(`(?:^| )${word}:(\\S+)`))[1].split('..');

// An invented GitHub account in memory. It understands only the requests that the tool sends.
export function fakeGitHub({ days = { 2026: [{ date: '2026-01-05', contributionCount: 2 }], 2025: [{ date: '2025-01-05', contributionCount: 1 }] }, priv = 1, repos = {}, opened = [], reviewed = [] } = {}) {
  const commitsOf = name => repos[name].commits ?? [];
  const pulls = { opened, reviewed };

  function years(query) {
    const viewer = {};
    for (const [, key, year] of query.matchAll(/(y(\d{4})):contributionsCollection/g)) {
      viewer[key] = { restrictedContributionsCount: priv, contributionCalendar: { weeks: [{ contributionDays: days[year] ?? [] }] } };
      if (query.includes('commitContributionsByRepository')) {
        if (Number(query.match(/maxRepositories:(\d+)/)[1]) > 100) throw new Error('maxRepositories must be at most 100');
        viewer[key].commitContributionsByRepository = Object.keys(repos).filter(name => repos[name].listed).map(nameWithOwner => ({ repository: { nameWithOwner, isFork: Boolean(repos[nameWithOwner].fork) } }));
      }
    }
    return { viewer };
  }

  function pullSearches(query, v) {
    return Object.fromEntries([...query.matchAll(/(s(\d)):search\(query:\$q\d,type:ISSUE,first:(\d+)/g)].map(([, key, i, size]) => {
      const q = v[`q${i}`], span = spanIn(q, 'created');
      const found = pulls[q.includes('reviewed-by:') ? 'reviewed' : 'opened'].filter(p => within(p.createdAt, span)).map(p => ({
        createdAt: p.createdAt, mergedAt: p.mergedAt ?? null, closedAt: p.mergedAt ?? null, author: user(p.author ?? 'me'),
        repository: { nameWithOwner: p.repo ?? 'me/app', isFork: Boolean(p.fork), isPrivate: Boolean(p.priv) }, reviews: { nodes: (p.reviewers ?? []).map(login => ({ author: login && user(login) })) },
      }));
      return [key, { issueCount: found.length, ...page(found.slice(0, 1000), Number(size), v[`a${i}`]) }];
    }));
  }

  function repositories(query) {
    const data = {};
    for (const [line, key, owner, name] of query.matchAll(/(r\d+):repository\(owner:"([^"]+)",name:"([^"]+)"\).*/g)) {
      const full = `${owner}/${name}`, repo = repos[full];
      data[key] = !repo || repo.unreadable ? null : { primaryLanguage: repo.language ?? null, isPrivate: Boolean(repo.priv), defaultBranchRef: null };
      if (!data[key] || !line.includes('history(') || !repo.commits) continue;
      if (!line.includes('author:{id:"ID1"}')) throw new Error('Could not resolve to a node');
      const since = line.match(/since:"([^"]+)"/)[1], until = line.match(/until:"([^"]+)"/)?.[1] ?? '9999-12-31', after = line.match(/after:"([^"]+)"/)?.[1];
      const found = commitsOf(full).filter(c => within(c.committed ?? c.date, [since, until]));
      const history = page(found, 100, after);
      data[key].defaultBranchRef = { target: { history: { ...history, nodes: history.nodes.map(c => ({ oid: c.sha, authoredDate: c.date, message: c.message ?? 'feat: x' })) } } };
    }
    return data;
  }

  const fake = {
    blocked: false, searches: [], queries: [],
    search({ q, per_page, page: number }) {
      const span = spanIn(q, 'author-date'), named = sign => [...q.matchAll(new RegExp(` ${sign}repo:(\\S+)`, 'g'))].map(m => m[1]), left = named('-'), only = named('');
      const found = Object.keys(repos).filter(name => !left.includes(name) && (!only.length || only.includes(name)) && !repos[name].unindexed && !repos[name].fork)
        .flatMap(name => (repos[name].indexed ?? commitsOf(name)).filter(c => !c.unindexed && within(c.date, span)).map(c => ({ sha: c.sha, commit: { author: { date: c.date }, message: c.message ?? 'feat: x' }, repository: { full_name: name, private: Boolean(repos[name].priv) } })))
        .sort((a, b) => Date.parse(b.commit.author.date) - Date.parse(a.commit.author.date));
      return { total_count: found.length, incomplete_results: false, items: found.slice(0, 1000).slice((number - 1) * per_page, number * per_page) };
    },
    query(query, v = {}) {
      if (query.includes('contributionsCollection')) return years(query);
      return query.includes('search(') ? pullSearches(query, v) : repositories(query);
    },
    searchCommits: async p => { fake.searches.push(p); return fake.search(p); },
    graphql: async (query, v, options) => { fake.queries.push({ query, options, ...v }); return fake.query(query, v); },
  };
  return fake;
}

// The same account behind the command line arguments of gh.
export const asCommand = fake => args => {
  const ok = body => ({ status: 0, stderr: '', stdout: `HTTP/2.0 200 OK\n\n${JSON.stringify(body)}` });
  const v = Object.fromEntries(args.flatMap((a, i) => args[i - 1] === '-f' ? [[a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]] : []));
  if (args.includes('user')) return ok({ login: 'me', node_id: 'ID1' });
  if (args.includes('search/commits')) return ok(fake.search({ ...v, per_page: Number(v.per_page), page: Number(v.page) }));
  return ok({ data: fake.query(v.query, v) });
};

export const memory = () => {
  const m = new Map();
  return { get: key => m.get(key), set: (key, value) => { m.set(key, value); }, keys: () => [...m.keys()], clear: () => m.clear() };
};

export const commits = (n, prefix, { from = Date.UTC(2026, 0, 2), minutes = 10, ...more } = {}) => Array.from({ length: n }, (_, i) => ({ sha: `${prefix}${i}`, date: new Date(from + i * minutes * 60_000).toISOString(), ...more }));
export const pullRequests = (n, more = {}, from = Date.UTC(2026, 0, 2)) => Array.from({ length: n }, (_, i) => ({ createdAt: new Date(from + i * 60_000).toISOString(), ...more }));
