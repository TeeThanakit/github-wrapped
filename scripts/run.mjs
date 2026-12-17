import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { collect } from './collect.mjs';
import { isoDay } from './dates.mjs';
import { writePrivate } from './files.mjs';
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
  const { login, node_id: id } = await gh.rest('user');
  log(`Signed in as ${login}. A busy year can take a few minutes, because GitHub limits fast requests.`);

  const progressFile = join(out, `.progress-${login}-${year}.json`);
  const progress = openProgress(progressFile, { fresh: options.fresh, yearEnd: new Date(year + 1, 0, 1).getTime() });
  try {
    progress.set('check', true);
  } catch (error) {
    throw new UserError(`Cannot write to ${out}. Choose another folder with --out.\n${error.message}`);
  }
  if (progress.tooOld) log('Saved progress that is too old is not used.');
  const raw = await collect({ gh, login, id, year, today, progress, log });

  const file = join(out, `github-wrapped-${year}${options.hideNames ? '-no-names' : ''}.html`);
  writePrivate(file, buildPage(buildStory(raw, { login, year, today }), options));
  if (!raw.failed && !progress.clear()) raw.notes.push(`Could not delete ${progressFile}. It can contain private names. Delete it yourself.`);
  if (progress.savedAt) raw.notes.push(`Some data was saved at ${isoDay(progress.savedAt)} ${progress.savedAt.toTimeString().slice(0, 5)}. To read everything again, add --fresh.`);
  raw.notes.forEach(note => log(`Note: ${note}`));
  if (!options.hideNames) log('The page can show private repository and teammate names. The share card never does. For a page without these names, add --hide-names.');
  print(file);
  if (options.open) open(file);
}
