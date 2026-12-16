import { longestStreak } from '../scripts/stats.mjs';

const DAYS = 349;
function random(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function year(seed, f) {
  const r = random(seed);
  return Array.from({ length: DAYS }, (_, i) => Math.max(0, Math.round(f(r(), i))));
}
export const account = (base, over = {}) => { const story = { ...base, ...over }; return { ...story, streak: longestStreak(story.days) }; };
const common = { year: 2026, asOf: '2026-12-15', complete: false, missing: [] };

export const busy = account(common, {
  login: 'a-very-long-github-username-of-39-chars',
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
});

export const quiet = account(common, {
  login: 'newdev', days: year(5, (r, i) => i > 200 && r > .86 ? r * 4 - 2.4 : 0), last: null, priv: 0, commits: 12,
  hours: Array.from({ length: 24 }, (_, h) => h === 8 ? 12 : 0), repoCount: 1, repos: [{ n: 'newdev/my-first-site', c: 12, priv: false }],
  langs: [], types: { feat: 0, fix: 0, labelled: 0 }, ai: null, prs: { opened: 0, merged: 0, open: 0, best: null }, reviews: { n: 0, people: [] }, mate: null,
});

// Every slide rule is met exactly.
export const minimum = account(common, {
  login: 'just-enough', days: Array.from({ length: DAYS }, (_, i) => i < 3 ? 5 : i >= 10 && i % 2 ? 1 : 0),
  last: { total: 10, streak: 1, active: 10 }, priv: 1, commits: 80, hours: Array.from({ length: 24 }, (_, h) => h === 9 ? 80 : 0), repoCount: 2,
  repos: [{ n: 'one/a', c: 79, priv: false }, { n: 'one/b', c: 1, priv: true }], langs: [{ n: 'Go', color: '#00ADD8', c: 80 }],
  types: { feat: 10, fix: 10, labelled: 20 }, ai: { n: 5, tools: [['Gemini', 5]] }, prs: { opened: 3, merged: 0, open: 3, best: null },
  reviews: { n: 3, people: [3] }, mate: { login: 'pat', you: 3, them: 3 },
});

// The profile hides private contributions, so the calendar has only a little public work.
const total = days => days.reduce((a, b) => a + b, 0);
const manyCommits = year(23, (r, i) => i % 7 > 4 ? 0 : r * 17), fewCommits = year(5, (r, i) => i > 200 && r > .94 ? 1 : 0);
export const hiddenBusy = account(busy, { publicOnly: true, priv: 0, days: year(3, r => r > .9 ? 3 : 0), commitDays: manyCommits, commits: total(manyCommits) });
export const hiddenQuiet = account(quiet, {
  publicOnly: true, days: year(9, (r, i) => i === 90 ? 2 : 0), commitDays: fewCommits, commits: total(fewCommits), repos: [{ n: 'newdev/my-first-site', c: total(fewCommits), priv: true }],
  hours: Array.from({ length: 24 }, (_, h) => h === 20 ? total(fewCommits) : 0), langs: [{ n: 'Go', color: '#00ADD8', c: total(fewCommits) }],
});
export const hiddenReviewer = account(quiet, { publicOnly: true, days: year(9, (r, i) => i === 90 ? 2 : 0), commitDays: Array(DAYS).fill(0), commits: 0, hours: Array(24).fill(0), repoCount: 0, repos: [], reviews: { n: 4, people: [4] } });
