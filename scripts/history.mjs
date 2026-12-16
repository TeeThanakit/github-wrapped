import { endOf, startOf } from './dates.mjs';
import { stopsRun } from './github.mjs';

const BATCH = 10;
const MOST_FAILURES = 8;
const LATER_COMMITS = 90 * 24 * 60 * 60_000;

export const languageOf = repo => repo.primaryLanguage && { n: repo.primaryLanguage.name, color: repo.primaryLanguage.color };

export function repositoryQuery(names, fields) {
  return `{${names.map((full, i) => {
    const [owner, name] = full.split('/').map(s => JSON.stringify(s));
    return `r${i}:repository(owner:${owner},name:${name}){${fields(i)}}`;
  }).join('\n')}}`;
}

// Gives only the repositories that were read to the last page. The others are missing from the result.
export async function readHistories(names, { gh, id, range, saved, keep, record }) {
  const start = startOf(range), from = Date.parse(start), to = Date.parse(endOf(range));
  // A rebase gives a commit a later date, so the history is read some time past the end of the year.
  const until = to + LATER_COMMITS < Date.now() ? `,until:"${new Date(to + LATER_COMMITS).toISOString()}"` : '';
  const result = new Map(), todo = [];
  let failures = 0;
  for (const name of names) {
    const value = saved(`repo:${name}`);
    if (value) result.set(name, value);
    else todo.push({ name, after: null, commits: [] });
  }

  const historyFields = ({ after }) => `isPrivate primaryLanguage{name color} defaultBranchRef{target{...on Commit{
    history(first:100,author:{id:${JSON.stringify(id)}},since:"${start}"${until}${after ? `,after:${JSON.stringify(after)}` : ''}){
    pageInfo{hasNextPage endCursor} nodes{oid authoredDate message}}}}}`.replace(/\n\s*/g, '');

  async function ask(jobs) {
    try {
      const data = await gh.graphql(repositoryQuery(jobs.map(j => j.name), i => historyFields(jobs[i])), {}, { retry: false });
      failures = 0;
      return jobs.map((_, i) => data[`r${i}`]);
    } catch (error) {
      if (stopsRun(error)) throw error;
      failures++;
      if (jobs.length === 1 || failures > MOST_FAILURES) return jobs.map(() => null);
      const half = Math.ceil(jobs.length / 2);
      return [...await ask(jobs.slice(0, half)), ...await ask(jobs.slice(half))];
    }
  }

  while (todo.length) {
    const jobs = todo.splice(0, BATCH), answers = await ask(jobs), unfinished = [];
    jobs.forEach((job, i) => {
      const repo = answers[i], history = repo?.defaultBranchRef?.target?.history;
      if (!repo || (repo.defaultBranchRef && !history)) return;
      for (const c of history?.nodes ?? []) {
        const time = Date.parse(c.authoredDate);
        if (time >= from && time <= to) job.commits.push(record(c.oid, c.authoredDate, job.name, repo.isPrivate, c.message));
      }
      if (history?.pageInfo.hasNextPage) {
        unfinished.push({ ...job, after: history.pageInfo.endCursor });
        return;
      }
      const value = { commits: job.commits, language: languageOf(repo) };
      keep(`repo:${job.name}`, value);
      result.set(job.name, value);
    });
    todo.unshift(...unfinished);
  }
  return result;
}
