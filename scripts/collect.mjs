import { readCommits } from './commits.mjs';
import { isoDay, yearRange } from './dates.mjs';
import { SAVED_NOTE, stopsRun } from './github.mjs';
import { languageOf, repositoryQuery } from './history.mjs';
import { UserError } from './options.mjs';
import { openedPulls, readPulls, reviewedPulls } from './pulls.mjs';
import { hiddenWork } from './stats.mjs';

const LANGUAGE_BATCH = 50;
const HIDDEN_NOTE = 'You have private work, but your GitHub calendar shows no private contributions. To include them, turn on private contributions in your GitHub profile settings, then run the command again.';
const BLOCKED_NOTE = 'GitHub blocks this sign-in from some repositories, so that work can be missing.';
const UNSAVED_NOTE = 'Progress could not be saved. If you run the command again, it can take the full time.';

const CALENDAR = 'restrictedContributionsCount contributionCalendar{weeks{contributionDays{date contributionCount}}}';
const REPOSITORIES = 'commitContributionsByRepository(maxRepositories:100){repository{nameWithOwner isFork}}';
const calendarOf = (year, more = '') => `y${year}:contributionsCollection(from:"${year}-01-01T00:00:00Z",to:"${year}-12-31T23:59:59Z"){${CALENDAR} ${more}}`;

export async function collect({ gh, login, id, year, today, progress, log }) {
  const missing = [], notes = [...(progress.get('notes') ?? [])], note = text => { if (!notes.includes(text)) notes.push(text); };
  let unsaved = false, failed = false;
  const save = (key, value) => {
    try {
      progress.set(key, value);
      unsaved = false;
    } catch {
      unsaved = true;
    }
  };
  const keepNote = text => {
    note(text);
    save('notes', [...new Set([...(progress.get('notes') ?? []), text])]);
  };
  const keep = (key, value) => {
    if (gh.blocked) keepNote(BLOCKED_NOTE);
    save(key, value);
  };
  const warn = {
    tooMany: ({ from }) => keepNote(`${from} has over 1,000 results. The first 1,000 are included.`),
    incomplete({ from, to }, name) {
      failed = true;
      note(`GitHub returned only part of the ${name} for ${from === to ? from : `${from} to ${to}`}. Run the command again to read the rest.`);
    },
  };

  function stopIfNeeded(error) {
    if (!stopsRun(error)) return;
    if (unsaved) error.message = error.message.replace(SAVED_NOTE, UNSAVED_NOTE);
    throw error;
  }

  async function part(name, empty, work) {
    try { return await work(); } catch (error) {
      stopIfNeeded(error);
      failed = true;
      missing.push(name);
      note(`Could not read ${name}: ${error.message.replace(/\.$/, '')}. Slides that need this data are left out.`);
      return empty;
    }
  }

  async function viewer(fields, options) {
    const data = await gh.graphql(`{viewer{${fields}}}`, {}, options);
    if (!data?.viewer) throw new Error('GitHub did not give the calendar');
    return data.viewer;
  }

  async function calendars() {
    try {
      return await viewer(`${calendarOf(year, REPOSITORIES)} ${calendarOf(year - 1)}`, { retry: false });
    } catch (error) {
      stopIfNeeded(error);
      return { ...await viewer(calendarOf(year)), ...await part('last year', {}, () => viewer(calendarOf(year - 1))) };
    }
  }

  function daysOf(data, y) {
    const now = isoDay(today);
    const days = data.contributionCalendar.weeks.flatMap(w => w.contributionDays)
      .filter(d => d.date.startsWith(String(y)) && d.date <= now).map(d => ({ date: d.date, count: d.contributionCount }));
    return { days, priv: data.restrictedContributionsCount };
  }

  async function languagesOf(names) {
    const found = {};
    for (let i = 0; i < names.length; i += LANGUAGE_BATCH) {
      const batch = names.slice(i, i + LANGUAGE_BATCH), data = await gh.graphql(repositoryQuery(batch, () => 'primaryLanguage{name color}'));
      batch.forEach((name, k) => { found[name] = data[`r${k}`] && languageOf(data[`r${k}`]); });
    }
    return found;
  }

  log('Reading your contribution calendar');
  const years = await calendars(), calendar = daysOf(years[`y${year}`], year);
  if (!calendar.days.some(d => d.count)) {
    progress.clear();
    throw new UserError(`There are no contributions in ${year} on the GitHub calendar of ${login}.
Try another year with --year.
If your work is private, turn on private contributions in your GitHub profile settings, then run the command again.`);
  }
  const before = years[`y${year - 1}`], last = before ? daysOf(before, year - 1) : null;

  log('Reading your pull requests and reviews');
  const range = yearRange(year, today), deps = { gh, saved: progress.get, keep, warn };
  const opened = openedPulls(login, range), reviews = reviewedPulls(login, range);
  await readPulls([opened, reviews], deps).catch(stopIfNeeded);
  const readAlone = async list => {
    await readPulls([list], deps);
    return list.items;
  };
  const prs = await part(opened.name, [], () => readAlone(opened));
  const reviewed = await part(reviews.name, [], () => readAlone(reviews));

  const contributed = (years[`y${year}`].commitContributionsByRepository ?? []).map(c => c.repository);
  const seeds = [...contributed.filter(r => r && !r.isFork).map(r => r.nameWithOwner), ...prs.map(p => p.repo).filter(Boolean)];
  const { commits, languages: known } = await part('commits', { commits: [], languages: {} }, () => readCommits({ ...deps, login, id, range, seeds, log }));
  const unknown = [...new Set(commits.map(c => c.repo))].filter(name => !(name in known));
  const languages = await part('languages', {}, async () => ({ ...known, ...await languagesOf(unknown) }));

  if (gh.blocked) note(BLOCKED_NOTE);
  if (hiddenWork({ calendar, commits, prs, reviewed })) note(HIDDEN_NOTE);
  if (unsaved) note(UNSAVED_NOTE);
  return { calendar, last, commits, prs, reviewed, languages, notes, missing, failed };
}
