import { dayRanges, isoDay } from './dates.mjs';
import { kindOf } from './messages.mjs';

const NAMES_SHOWN = 5;
const HIDDEN_SHARE = .05;
const sum = list => list.reduce((a, b) => a + b, 0);

export function longestStreak(days) {
  let run = 0;
  const best = { days: 0, from: 0, to: 0 };
  days.forEach((n, i) => {
    run = n ? run + 1 : 0;
    if (run > best.days) Object.assign(best, { days: run, from: i - run + 1, to: i });
  });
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

// Private work that the calendar does not have, because the profile hides it.
export const hiddenWork = ({ calendar, commits, prs, reviewed }) =>
  calendar.priv ? 0 : [...commits, ...prs, ...reviewed.filter(r => r.author && !r.author.bot)].filter(x => x.priv).length;

// One new or unusual private commit must not remove the whole calendar, so a small share is accepted.
function isPublicOnly(raw, total) {
  const hidden = hiddenWork(raw);
  return hidden > 0 && (hidden >= HIDDEN_SHARE * (total + hidden) || raw.commits.length + raw.prs.length > total);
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
  const kinds = labels.map(kindOf), count = kind => kinds.filter(k => k === kind).length;
  const withAi = commits.filter(c => c.ai.length);
  const merged = prs.filter(p => p.mergedAt);
  const mergeDays = merged.map(p => isoDay(new Date(p.mergedAt))).filter(day => day.startsWith(String(year)));
  const best = countBy(mergeDays, day => day)[0];
  const authors = countBy(raw.reviewed.map(r => r.author).filter(a => a && !a.bot), a => a.login);
  const days = fillDays(raw.calendar.days, year, asOf);
  const publicOnly = isPublicOnly(raw, sum(days)), commitDates = () => countBy(commits, c => isoDay(new Date(c.d))).map(([date, count]) => ({ date, count }));
  const lastDays = raw.last?.days.map(d => d.count);
  return {
    login, year, asOf, complete: now > yearEnd, missing: raw.missing,
    days, streak: longestStreak(days),
    last: lastDays ? { total: sum(lastDays), streak: longestStreak(lastDays).days, active: lastDays.filter(Boolean).length } : null,
    publicOnly, commitDays: publicOnly ? fillDays(commitDates(), year, asOf) : null,
    priv: Math.min(raw.calendar.priv, sum(days)),
    commits: commits.length, hours,
    repoCount: repos.length,
    repos: repos.slice(0, NAMES_SHOWN).map(([n, c]) => ({ n, c, priv: priv.get(n) })),
    langs: languages(commits, raw.languages),
    types: { feat: count('feat'), fix: count('fix'), labelled: labels.length, mixed: labels.some(l => kindOf(l) && l !== kindOf(l)) },
    ai: withAi.length ? { n: withAi.length, tools: countBy(withAi.flatMap(c => c.ai), x => x) } : null,
    prs: { opened: prs.length, merged: merged.length, open: prs.filter(p => !p.closed).length, best: best ? { date: best[0], n: best[1] } : null },
    reviews: { n: sum(authors.map(a => a[1])), people: authors.map(a => a[1]) },
    mate: closestTeammate(prs, authors, login),
  };
}
