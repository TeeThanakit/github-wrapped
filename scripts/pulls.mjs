import { halves, period } from './dates.mjs';
import { SEARCH_LIMIT } from './github.mjs';

// GitHub marks most bots itself. These are bots that use a normal account.
const BOT_USERS = ['codecov-commenter', 'codecov-io', 'k8s-ci-robot', 'renovate-bot', 'snyk-bot'];

const person = a => a && { login: a.login, bot: a.__typename === 'Bot' || BOT_USERS.includes(a.login.toLowerCase()) };
const job = range => ({ range, after: null, read: 0, items: [] });

export const openedPulls = (login, range) => ({
  key: 'opened', name: 'pull requests', filter: `author:${login}`, size: 100, todo: [job(range)], items: [],
  fields: 'createdAt mergedAt closedAt repository{nameWithOwner isFork isPrivate} reviews(first:100){nodes{author{login __typename}}}',
  reduce: p => ({
    createdAt: p.createdAt, mergedAt: p.mergedAt, closed: Boolean(p.closedAt), repo: p.repository.isFork ? null : p.repository.nameWithOwner, priv: p.repository.isPrivate,
    reviewers: p.reviews.nodes.map(r => person(r.author)).filter(Boolean),
  }),
});

export const reviewedPulls = (login, range) => ({
  key: 'reviewed', name: 'reviews', filter: `reviewed-by:${login} -author:${login}`, size: 100, todo: [job(range)], items: [],
  fields: 'author{login __typename} repository{isPrivate}',
  reduce: p => ({ author: person(p.author), priv: p.repository.isPrivate }),
});

function request(lists) {
  const inputs = lists.map((_, i) => `$q${i}:String!,$a${i}:String`).join(',');
  const searches = lists.map((l, i) => `s${i}:search(query:$q${i},type:ISSUE,first:${l.size},after:$a${i}){
    issueCount pageInfo{hasNextPage endCursor} nodes{...on PullRequest{${l.fields}}}}`).join('\n');
  const values = lists.flatMap((l, i) => [[`q${i}`, `is:pr ${l.filter} created:${period(l.todo[0].range)} sort:created-asc`], [`a${i}`, l.todo[0].after]]);
  return [`query(${inputs}){${searches}}`, Object.fromEntries(values)];
}

// Each list remembers its position, so a list can continue alone after a failed joined request.
export async function readPulls(lists, { gh, saved, keep, warn }) {
  const keyOf = list => `${list.key}:${list.todo[0].range.from}..${list.todo[0].range.to}`;

  function skipSaved(list) {
    while (list.todo.length && saved(keyOf(list))) {
      list.items.push(...saved(keyOf(list)));
      list.todo.shift();
    }
    return list.todo.length > 0;
  }

  function take(list, page) {
    const [now] = list.todo, { range } = now, total = page.issueCount;
    if (total > SEARCH_LIMIT && !now.after && range.from !== range.to) {
      list.todo.splice(0, 1, ...halves(range).map(job));
      return;
    }
    now.read += page.nodes.length;
    now.items.push(...page.nodes.filter(Boolean).map(list.reduce));
    if (page.pageInfo.hasNextPage) {
      now.after = page.pageInfo.endCursor;
      return;
    }
    if (total > SEARCH_LIMIT) warn.tooMany(range);
    if (now.read < Math.min(total, SEARCH_LIMIT)) warn.incomplete(range, list.name);
    else keep(keyOf(list), now.items);
    list.items.push(...now.items);
    list.todo.shift();
  }

  for (;;) {
    const open = lists.filter(skipSaved);
    if (!open.length) return;
    try {
      const data = await gh.graphql(...request(open), { retry: lists.length === 1 });
      open.forEach((list, i) => take(list, data[`s${i}`]));
    } catch (error) {
      open.forEach(list => { list.size = 50; });
      throw error;
    }
  }
}
