# GitHub Wrapped: design

Date: 2026-12-16
Status: built

## Goal

A person runs one command. The tool reads their GitHub activity for one year, private work included, and opens a story of up to 18 slides with a share card. It works for any GitHub.com account. It runs on the person's computer and uploads nothing.

Success means:

- A person with Node and a GitHub sign-in gets their page from one command.
- A person without an AI agent can do this from the README alone.
- An AI agent that can run commands can do it from the same instructions.
- A quiet account and a very busy account both get a correct, complete story.
- The story has motion and music, and it also works without them.
- The share card never shows a repository name, a teammate name or commit text.

## Ways to run it

| Way | Command or action |
|---|---|
| Directly | `npx --allow-git=root github:TeeThanakit/github-wrapped` |
| From a clone | `node scripts/wrapped.mjs` |
| Agent with skills support | Copy the folder into the agent's skills folder, then ask for "my GitHub Wrapped" |
| Any other agent | Ask it to read the README and run the tool |

npm 12 and newer refuse packages from git unless `--allow-git` is set. Older versions ignore the option or show a warning. The npm package named `github-wrapped` is another project.

Requirements: Node 18.3 or newer, Git, and the GitHub command line tool (`gh`), signed in with `gh auth login`. The tool has no other dependencies.

## Options

| Option | Effect | Default |
|---|---|---|
| `--year <year>` | Year to show | The current year. In January and February, the previous year |
| `--hide-names` | Replace private repository names and the teammate name. The file name gets `-no-names`, so the full page stays | Names are shown |
| `--out <folder>` | Output folder | `~/github-wrapped` |
| `--no-open` | Do not open the browser | The browser opens |
| `--fresh` | Ignore saved progress | Saved progress is used |
| `--help` | Show the options | |

The tool always prints the year it uses and how to choose another one. In January and February, `SKILL.md` tells the agent to ask the person which year they want, if they did not say. In other months the agent does not ask, and runs the command without `--year`.

The tool always reports on the signed-in account. It does not accept another username, because private data is only available for the signed-in account.

Progress messages go to stderr. The path of the finished page goes to stdout, so agents and scripts can read it.

## Repository contents

| Path | Purpose |
|---|---|
| `package.json` | Makes the `npx` command work. No dependencies |
| `scripts/wrapped.mjs` | Entry point: checks the Node version and shows errors |
| `scripts/run.mjs` | Runs the steps in order, writes the page and opens it |
| `scripts/options.mjs` | Reads the options and holds the help text |
| `scripts/github.mjs` | Calls `gh`, controls speed, waits and tries again |
| `scripts/collect.mjs` | Reads one year of activity from GitHub, part by part |
| `scripts/pulls.mjs` | Reads the pull requests that were opened and reviewed |
| `scripts/commits.mjs` | Finds the commits with search, and checks that none is missing |
| `scripts/history.mjs` | Reads the commits of many repositories from their history |
| `scripts/messages.mjs` | Reads the label and the AI co-authors of a commit message |
| `scripts/files.mjs` | Writes a file that only its owner can read |
| `scripts/dates.mjs` | Days, periods and the local time zone |
| `scripts/progress.mjs` | Saves progress between runs |
| `scripts/stats.mjs` | Turns raw records into the story data. No network or file access |
| `scripts/page.mjs` | Puts the story data, code and font into one HTML file |
| `assets/template.html` | The frame of the page |
| `assets/styles.css` | Layout, colours and motion |
| `assets/slides.js` | The slides, their rules and the personalities |
| `assets/card.js` | Draws the share card |
| `assets/music.js` | Makes the music and the small sounds live in the browser. No sound files |
| `assets/player.js` | Plays the story: start, pause, sound, keys and taps |
| `assets/fonts/` | Mona Sans font and its licence |
| `SKILL.md` | General instructions for any agent. Names no specific agent |
| `README.md` | Instructions, screenshots from invented data, privacy |
| `docs/images/` | Pictures for the README, from invented data |
| `tests/` | Automated tests with invented data |
| `LICENSE` | MIT |

Each script has one job. `stats.mjs` is separate so that tests can check every number without GitHub access.

## Data from GitHub

| Data | Source |
|---|---|
| Daily contributions, total, private count, this year and last year | GraphQL `contributionsCollection` for the signed-in account |
| Repositories with commits | REST `search/commits` by author and author date. Repositories of pull requests and contributions are added |
| Commits: time, message, repository, private or public | GraphQL `history` of the default branch by author, up to 10 repositories in one request. Search for the rest |
| Pull requests opened: dates, merged date, reviewers | GraphQL search |
| Pull requests reviewed: author | GraphQL search, `reviewed-by`, own pull requests excluded |
| Main language of each repository | GraphQL, in the same request as the history |

Rules:

- **Order.** The calendars of both years are one request. Then one request reads both lists of pull requests, 100 in a page, for the whole year. Commits are last, because pull requests show where to look for them. If a joined request fails, each part is read alone.
- **Commits.** Commit search is slow and limited, so the tool uses it only to find repositories and to check the result:
  1. Search the whole year. With 100 commits or fewer, the tool then reads only the history of known repositories that the search did not show, and stops.
  2. Read the history of each repository that is known.
  3. Search again without the repositories that were read. Repeat with new repositories, up to 5 times, until 100 results or fewer are left.
  4. Compare the histories with the totals of the searches. A repository counts only after a search showed it, and only up to its newest commit in search. So commits that search does not know cannot hide missing ones. If commits are missing, read the whole year with search and join both results.
  5. If the check itself fails, the commits from the histories are used. The tool says that commits can be missing, unless their number is equal to the total of the first search.
- **Finished years.** The history of an older year is read until 90 days after that year, because a rebase gives a commit a later date. The check in step 4 finds commits with an even later date.
- **Repositories that cannot be read.** A request that fails is cut in half until the repository with the problem is alone. That repository is never left out of the search, so search gives its commits. If no history can be read, search gives all commits. The search text has a limit. If it would be too long, the largest repositories are left out of the search, and search gives the rest.
- **Search limit.** GitHub returns at most 1,000 results for one search. If there are more, the tool cuts the dates in half and searches each half. If one day still has more, it uses the first 1,000 and says so.
- **Incomplete results.** If GitHub says that a search is incomplete, the tool asks up to 3 times. For commits of the whole year, it then searches each half of the year. If a search is still incomplete, or a list has fewer items than its total, the tool says so and does not save that part.
- **Speed.** Requests run one at a time. Commit searches start at least 2 seconds apart. Other requests have no pause. On a rate limit error, the tool waits for the time GitHub gives, or 60 seconds, and tries again up to 4 times. After that error it goes slower for the rest of the run: 10 seconds between commit searches, and 1.5 seconds after each GraphQL request.
- **Progress.** Each finished repository, list of pull requests and search is saved in the output folder. The next run continues from there. Saved progress is deleted after the page is built. If one type of data failed, it is kept, so the next run reads only what is missing. For a finished year, a saved part is used for one day. For the current year it is used for 2 hours, because new work can arrive. The tool says when it used saved data and how to read everything again. It also says when saved progress is too old.
- **Commit messages.** The tool reads a message only to find its label and AI co-authors. It does not save or show the message.
- **Labels.** A label is a word at the start of the first line, before a colon. A scope, a `!` and any letter case are accepted. A ticket number, text in brackets or an emoji can come first. "feat", "feature", "enhancement" and similar words count as features. "fix", "bug", "bugfix", "hotfix" and similar words count as fixes. `[fix]` and the gitmoji for features and fixes also count without a colon.
- **AI co-authors.** A co-author is an AI tool only when the email address, the GitHub account or the full name is the one that the tool writes. See "AI tools" below.
- **Commits counted.** Search and history both cover the default branch of each repository. Forks are left out, the same as in GitHub search. The README names the default branch.
- **Bots.** Accounts that GitHub marks as bots, names that end in `[bot]`, and a short list of bots with normal accounts are excluded from reviews and teammates. The whole username must match.
- **Settings of gh.** The tool removes `CLICOLOR_FORCE`, `GH_FORCE_TTY`, `GH_DEBUG` and `DEBUG` for `gh`, because they change its output.
- **Calendar without private work.** The calendar is marked as public only when GitHub reports no private contributions, but the tool found private commits, pull requests or reviews. These must be at least 5% of all the work, or there must be more commits and pull requests than contributions. So one private commit does not remove a calendar that is almost complete.
- **Dates and hours.** Hours use the time zone of the computer. Days in streaks and the calendar are the days that GitHub shows on the profile.

"Contributions" and "commits" are different numbers. The story never uses one word for the other.

## Story data

`stats.mjs` returns one object. The slides use only this object.

| Field | Content |
|---|---|
| `login`, `year`, `asOf` | Account, year, last day included |
| `days` | Contributions for each day |
| `streak` | Length, first day and last day of the longest streak |
| `last` | Total, longest streak and active days of the previous year, or null |
| `priv` | Number of private contributions |
| `publicOnly` | True when the calendar leaves out private work. Then no slide, card or personality uses `days`, `streak`, `last` or `priv` |
| `commitDays` | Commits for each day when `publicOnly` is true, or null |
| `commits`, `hours` | Number of commits, and commits for each hour |
| `repos` | Name, commits, private or public |
| `langs` | Language name, colour, and commits in repositories where it is the main language |
| `types` | Commits labelled as features, as fixes, and with any label. `mixed` is true when other words than "feat" and "fix" were counted |
| `ai` | Commits that name an AI co-author, for each AI tool, or null |
| `prs` | Opened, merged, open, and the day with the most merged |
| `reviews` | Pull requests reviewed, and the number for each author |
| `mate` | The teammate with the most reviews in both directions, or null |

## Slides

The slides are in `assets/slides.js`. Every picture uses contribution squares. One square stands for 1, 2, 5, 10 or more items, and the slide says which.

| # | Slide | Left out when |
|---|---|---|
| 1 | Cover | Never |
| 2 | Total contributions | Never |
| 3 | Compared with last year | Last year has fewer than 10 contributions |
| 4 | Two halves of the year | Fewer than 50 contributions, or the year has no day after June yet |
| 5 | Private and public | All contributions are private, or all are public |
| 6 | Biggest day | No day has 5 contributions |
| 7 | Longest streak | Under 3 days |
| 8 | Question: usual commit hour | Fewer than 20 commits |
| 9 | Commit clock | Fewer than 20 commits |
| 10 | Top repositories | Fewer than 2 repositories |
| 11 | Languages | No repository has a main language |
| 12 | Features and fixes | Under 25% of commits have labels, or fewer than 20 are "feat" or "fix" |
| 13 | Work with AI | Fewer than 5 commits name an AI co-author |
| 14 | Pull requests | Fewer than 3 opened |
| 15 | Reviews | Fewer than 3 reviewed |
| 16 | Closest teammate | You reviewed fewer than 3 of theirs, or they reviewed fewer than 3 of yours |
| 17 | Personality | Never |
| 18 | Share card | Never |

When the calendar leaves out private work, slides 2 to 7 are left out. One slide, "Your year", takes their place. It shows the commits of the year, the busiest month by commits, and how to turn on private contributions. Without commits, it shows pull requests that were opened or reviewed.

The text on slide 13 fits the share: under 5% is "a small part", under 20% is "some", from 20% is "together", from 75% is "most", and only 100% is "all". When no pull request is merged, slide 14 starts with the number of opened ones.

The longest streak slide shows the number of contributions for each day, up to 42 days. A longer streak shows small month calendars, where darker squares are busier days. A streak counts only days inside the chosen year.

If the calendar has no contributions in the year, the tool stops after the calendar request. It says so and does not build a page.

When the current year is not complete, slide 3 says "so far".

### Personality

Each type has a minimum. The type with the highest score is shown. The scores are in `assets/slides.js`. The Fixer and The Builder count only when at least 25% of commits have labels, the same rule as slide 12.

| Type | Minimum |
|---|---|
| The Reviewer | 20 reviews, and more reviews than pull requests opened |
| The Fixer | 20 fixes, and more fixes than features |
| The Night Owl | 20 commits, and over 40% between 21:00 and 05:00 |
| The Shipper | 50 pull requests merged |
| The Steady One | A streak of 14 days, in a calendar with all the work |
| The Builder | 20 features |
| The Starter | Shown when no other type fits |
| The Contributor | Shown in place of The Starter when commits or pull requests could not be read |

### Player

- The cover has a Start button. Nothing plays or moves on before the person starts. The same press allows sound in the browser.
- Each slide stays for 6 to 9 seconds, longer when there is more to read. The progress bar shows the time.
- The story stops on the question until the person answers or skips it. After an answer it moves on in about 2 seconds. It also stops on the share slide, which has a Replay button.
- A pause button and a sound button are on every slide after the cover. Press and hold also pauses. A hidden tab pauses the story and the sound.
- Pausing ends the entrance of the slide, so a paused slide is always complete.
- Opening an address with a slide number, for example after a reload, shows that slide silent and paused until the person acts.
- The page works on a phone screen and offline. The slide is never narrower than 300 pixels. On a low screen, the page scrolls.

| Action | Control |
|---|---|
| Forward | Tap on the right, arrow right, Space, Enter, Page Down |
| Back | Tap on the left third, arrow left, Page Up |
| First and last slide | Home, End |
| Pause or play | Pause button, P, press and hold |
| Sound on or off | Sound button, M |

A tap on the share slide does not change the slide. Repeated key events from a held key are ignored.

For screen readers, each change announces the slide number and the final text once. Pictures made of squares and background squares are hidden from them. The share card has a description with the same facts as the picture.

### Motion

- The main content is visible within about 0.6 seconds, and everything within about 1.8 seconds. The personality slide is the exception, because it builds tension for 2.4 seconds.
- Each slide builds its picture in its own way. The calendar fills from January to December, columns grow from below, and the biggest day fills up.
- Background squares in the colours of the slide drift slowly in the free space between the title and the picture. They are never behind text. The slides about private work, the commit clock and the closest teammate are calm and have no drifting squares.
- Looping motion uses only transform and opacity. Squares of one colour are one path, and large groups move as a whole, so slow phones can follow.
- The personality slide shows its label, then draws the picture square by square. Then the colour changes and the name appears together with a musical hit.

### Sound

- Web Audio makes the music in the browser. It is our own piece, "Night Drive": 112 beats per minute, C major, eight bars.
- Each slide has an energy from 1 to 5. More energy adds bass, drums and a melody, and makes the music louder. Calm slides have less.
- The music rises before the personality and has a hit at the reveal. There are small sounds for a tap, a correct answer, a wrong answer and the share slide.
- Sound fades when it is muted, paused or continued.
- Without Web Audio, the story works silently and has no sound button.

### Reduced motion

With the reduced motion setting there is no animation and no drifting. Everything is visible at once, and the story does not move on by itself, so there is no pause button. Sound is off until the person turns it on.

### Share card

- Three layouts: calendar, headline and personality. When the calendar leaves out private work, the first layout shows commits by hour, and all layouts use commits, pull requests, reviews, languages and repositories.
- "Save image" creates a PNG of 1080 x 1920 pixels. The card is drawn on a canvas, so it looks the same in every browser. The file name includes the layout.
- "Share" opens the share menu of the device. It is shown only where the browser can share files.
- All text stays out of the top and bottom 250 pixels, because other apps cover them.
- It shows the username, totals, top language and personality. It also says "Unofficial. Not affiliated with GitHub."

## Problems and messages

Each message says what is wrong and what to do. The tool then stops with a non-zero exit code.

| Problem | Message tells the person to |
|---|---|
| Node is too old | Install a newer version from nodejs.org |
| `gh` is missing | Install it from cli.github.com |
| Not signed in | Run `gh auth login` |
| No network | Check the connection and run the command again |
| Rate limit continues after 4 tries | Run the command again later. Progress is saved for 2 hours |
| No contributions in the year | Try another year with `--year`. If the work is private, turn on private contributions in the GitHub profile settings |
| Unexpected error | Run the same command again. The stack trace is shown only when `DEBUG` is set |

Three problems do not stop the tool. It prints a note and continues:

- GitHub blocks the sign-in from some repositories, for example because of a company rule. The note says that this work can be missing.
- One type of data fails. The tool leaves out the slides that need it. The note names the type of data that could not be read.
- Progress cannot be saved during the run. The note says so. A folder that cannot be written at the start still stops the tool.

## Privacy and safety

- The tool only reads from GitHub. It never writes to GitHub and sends nothing to any other service.
- The finished page makes no network requests. The font is inside the page.
- The page and the saved progress have mode 0600, so only their owner can read them. Windows has no such mode, and uses the rights of the folder.
- Names from GitHub are escaped before they go into the page, so a name cannot run code.
- The repository holds invented data only. Files that match `*.local.js` are ignored by git.
- The README says that the page can show private names and that the share card is safe to post.

## AI tools

Each address or account comes from the documentation, the source code or the GitHub account of the tool.

| Tool | Source |
|---|---|
| Claude | [Claude Code changelog](https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md) for the name, [a report in its repository](https://github.com/anthropics/claude-code/issues/22585) for the address, account `claude[bot]` |
| Copilot | [VS Code source](https://github.com/microsoft/vscode/blob/main/extensions/git/src/repository.ts), accounts `Copilot` (two ids) |
| Cursor | [Cloud agent docs](https://cursor.com/docs/cloud-agent/security-network), account `cursoragent` |
| Codex | [Codex source](https://github.com/openai/codex/blob/main/codex-rs/app-server/tests/suite/v2/git_attribution.rs) |
| Gemini | Account `gemini-code-assist[bot]`. Gemini CLI adds no co-author itself, so its name is matched |
| Devin | [Devin docs](https://docs.devin.ai), account `devin-ai-integration[bot]` |
| Jules | [Jules changelog](https://jules.google/docs/changelog/2026-02-19), account `google-labs-jules[bot]` |
| Aider | [Aider source](https://github.com/Aider-AI/aider/blob/main/aider/repo.py) |
| Amp | [Amp docs](https://ampcode.com/docs/github) |
| OpenHands | [OpenHands source, 1.0.0](https://github.com/OpenHands/OpenHands/blob/1.0.0/openhands/agenthub/codeact_agent/prompts/system_prompt.j2) |
| Qwen Code | [Qwen Code source](https://github.com/QwenLM/qwen-code/blob/main/packages/core/src/config/config.ts) |
| Crush | [Crush source](https://github.com/charmbracelet/crush/blob/main/internal/agent/tools/bash.md.tpl) |
| Droid | [Factory docs](https://docs.factory.com/enterprise/hierarchical-settings-and-org-control), account `factory-droid[bot]` |
| Warp | [A pull request in the Warp repository](https://github.com/warpdotdev/warp/pull/10390) |

OpenCode, Junie, Windsurf and Cline are left out, because no official source for their co-author line was found.

## Name and credit

The project is unofficial. It uses no GitHub logo or Octocat. The README says it is not affiliated with GitHub, and thanks claude-wrapped for the idea. The code is our own.

## Tests

Tests use the test runner in Node, with invented data:

- `stats.mjs`: totals, streaks, hours, labels, AI co-authors, bots, teammate, and leap years.
- Slides: a busy account, a quiet account, and an account with every minimum exactly met.
- Player: start, moving on, pause, hold, question, end, keys, reload and reduced motion, with a fake clock.
- Music: every sound stops, more energy has more sounds, and the story works without Web Audio.
- `github.mjs`: a rate limit, a failed request and the time between requests, with a fake `gh`.
- Reading the year: an invented account in memory, with blocked repositories, slow requests, missing commits, more than 1,000 results, and continuing after a stop.
- Privacy: no repository or teammate name in any share card, and none of the private ones in the page with `--hide-names`.
- Safety: a repository name that contains HTML.

Before publishing, a person also checks the README steps on Windows and on one other system, and checks the page in Chrome, Safari and Firefox.

## Not in version 1

Comparing with a friend, a website, other accounts, and GitHub Enterprise Server.

## Publishing

Before each push to `github.com/TeeThanakit/github-wrapped`, check every commit for private names, real data and the author email address.
