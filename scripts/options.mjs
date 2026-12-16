import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

export class UserError extends Error {}

export const HELP = `GitHub Wrapped: your year on GitHub as a story.

Usage: npx --allow-git=root github:TeeThanakit/github-wrapped [options]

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
