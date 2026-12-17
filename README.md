# GitHub Wrapped

Your year on GitHub as a story, private work included. Run one command, watch up to 18 slides with motion and music, find your GitHub personality, and save a share card.

![Six slides: cover, last year, longest streak, commit clock, languages and reviews](docs/images/story.png)

It runs on your computer. It only reads from GitHub and uploads nothing.

## Start

You need [Node](https://nodejs.org) 18.3 or newer, [Git](https://git-scm.com) and the [GitHub CLI](https://cli.github.com).

1. Sign in to GitHub once:

   ```
   gh auth login
   ```

2. Make your story:

   ```
   npx --allow-git=root github:TeeThanakit/github-wrapped
   ```

If npx asks to install the package, press `y`. If npm shows a warning about `allow-git`, ignore it.

Do not use `npx github-wrapped`. The npm package with that name is another project.

Your page opens in the browser. It is one file, saved in the `github-wrapped` folder in your home folder. You can open it again at any time, also offline.

It usually takes a short time. A busy year takes longer, because GitHub limits fast requests. If it stops, run the same command again within 2 hours. It continues from where it stopped.

**Do you use an AI agent?** Paste this into any agent that can run commands on your computer:

```
Read https://github.com/TeeThanakit/github-wrapped and make my GitHub Wrapped.
```

### With or without names

**Default: with names.** Your page shows the real names. To hide them, add `--hide-names`, or ask your agent to make it "without names".

| | With names (default) | With `--hide-names` |
|---|---|---|
| Private repositories | Real names | "Private repository 1" |
| Closest teammate | Their username | "a teammate" |
| Public repositories, your username and your numbers | Shown | Shown |

The share card never shows repository or teammate names.

Your page stays on your computer. The tool uploads nothing. If you want to put it online, follow [DEPLOY.md](DEPLOY.md).

## What you get

All pictures here use invented data. Your story shows your own numbers.

![Ten more slides: total contributions, two halves of the year, private and public work, biggest day, a question, top repositories, features and fixes, work with AI, pull requests and closest teammate](docs/images/slides.png)

A slide is left out when there is too little data for it.

### Your GitHub personality

![The eight personalities, each with a picture made of squares](docs/images/personalities.png)

| Personality | When it fits |
|---|---|
| The Reviewer | You review more pull requests than you open |
| The Fixer | You make more fixes than features |
| The Night Owl | You often commit between 21:00 and 05:00 |
| The Shipper | You get a lot of pull requests merged |
| The Steady One | You contribute day after day |
| The Builder | You add many new features |
| The Starter | No other type fits yet |
| The Contributor | No other type fits, and some of your data could not be read |

### Your share card

Choose one of three layouts and save it as an image of 1080 x 1920 pixels. The card shows your username and totals. It never shows repository or teammate names.

![Three share cards: calendar, headline and personality](docs/images/share-cards.png)

### Controls

Press **Start** and the story plays by itself. It is best with sound on.

| To do this | Use |
|---|---|
| Go forward or back | Tap the right or left side, or use the arrow keys |
| Pause or play | The pause button, `P`, or press and hold |
| Turn sound on or off | The sound button, or `M` |

If your device is set to reduce motion, nothing moves, you change the slides yourself, and sound is off until you turn it on.

## Options

Add options at the end of the command. For example, another year without private names:

```
npx --allow-git=root github:TeeThanakit/github-wrapped --year 2025 --hide-names
```

| Option | Effect |
|---|---|
| `--year 2025` | Show another year. In January and February, the default is the previous year |
| `--hide-names` | Replace private repository names and your teammate's name. This page has its own file, for example `github-wrapped-2026-no-names.html`, so your full page stays |
| `--out <folder>` | Save the page in another folder |
| `--no-open` | Do not open the browser |
| `--fresh` | Ignore saved progress |
| `--help` | Show the options |

You can also run it from a copy of the repository, without npx:

```
git clone https://github.com/TeeThanakit/github-wrapped
cd github-wrapped
node scripts/wrapped.mjs
```

## Install it as an agent skill

This repository is also an [Agent Skill](https://agentskills.io). Install it once, start a new chat, and ask for "my GitHub Wrapped".

**Claude Code**

Mac or Linux:

```bash
git clone https://github.com/TeeThanakit/github-wrapped ~/.claude/skills/github-wrapped
```

Windows (PowerShell):

```powershell
git clone https://github.com/TeeThanakit/github-wrapped "$env:USERPROFILE\.claude\skills\github-wrapped"
```

**Codex, Cursor, GitHub Copilot and Gemini CLI**

Mac or Linux:

```bash
git clone https://github.com/TeeThanakit/github-wrapped ~/.agents/skills/github-wrapped
```

Windows (PowerShell):

```powershell
git clone https://github.com/TeeThanakit/github-wrapped "$env:USERPROFILE\.agents\skills\github-wrapped"
```

For another agent, clone it into the skills folder of that agent. To update, run `git pull` in the new folder.

## Privacy

- The tool uses your own GitHub CLI sign-in. It never asks for a password or token.
- It reads only your own account: the one that is active in the GitHub CLI. `gh auth status` shows the account, and `gh auth switch` changes it. If the environment variable `GH_TOKEN` or `GITHUB_TOKEN` is set, the tool uses that token in its place.
- The page can show private repository names and a teammate's username. If you do not want other people to see them, use `--hide-names` before you share the page.
- The share card never shows those names.
- The finished page makes no network requests. On Mac and Linux, only your user account can read the file.
- If a run stops or cannot read everything, a file whose name starts with `.progress-` stays in the output folder. It contains private repository names and usernames. Share only the HTML file, not the folder.

## How it works

The tool asks GitHub for your year through the GitHub CLI, counts everything on your computer, and writes one HTML file with the slides, font and music inside. It has no other packages to install.

- **Contributions** come from your GitHub contribution graph. They include commits, pull requests, reviews and issues. Private work is included when private contributions are turned on in your GitHub profile settings. If they are turned off, your GitHub calendar has only public work. Then the story and the card use your commits and other complete numbers, and the story tells you how to turn them on.
- **Commits** come from the default branch of each repository. The tool uses GitHub search to find the repositories you committed to, then reads your commits from their history. Where it cannot read the history, it uses the search results.
- **Languages** use the main language of each repository you committed to, counted by commits.
- **Features and fixes** use labels at the start of commit messages: `feat:`, `fix:` and similar words such as `feature`, `bugfix` and `hotfix`, in any case, also in brackets, after a ticket number (`ABC-123 fix:`) or as gitmoji.
- **Work with AI** uses commits that name an AI tool as a co-author. The tool must use its own address or exact name, so a person with a similar name is not counted.
- **Pull requests and reviews** use pull requests that were opened in that year. Bots are not counted.
- **Commit hours** use the time zone of your computer. **Days** in streaks and the calendar are the days that GitHub shows on your profile.

## Problems

| What you see | What to do |
|---|---|
| `EALLOWGIT`, or packages of type "git" are disabled | Use `--allow-git=root` as shown above. npm 12 needs it for packages from GitHub |
| PowerShell says that running scripts is disabled | Type `npx.cmd` in place of `npx` |
| The GitHub CLI (gh) is not installed | Install it from [cli.github.com](https://cli.github.com), then open a new terminal |
| You are not signed in | Run `gh auth login` |
| There are no contributions in the year | Try another year with `--year`, or turn on private contributions in your GitHub profile settings |
| GitHub asks us to slow down | The tool waits and tries again. If it stops, run the same command again within 2 hours. Saved progress is used for that time |
| GitHub has a problem | Run the same command again later |
| GitHub blocks this sign-in from some repositories | Run `gh auth refresh` and allow access for your company in the browser. If that does not work, ask your company to allow the GitHub CLI, or continue without that work |

It works with github.com. It does not work with GitHub Enterprise Server.

Did you find another problem? [Open an issue](https://github.com/TeeThanakit/github-wrapped/issues). Do not include private names.

## Licence and credit

The code has the [MIT licence](LICENSE). The Mona Sans font has the [SIL Open Font License](assets/fonts/OFL.txt).

The idea was inspired by [claude-wrapped](https://github.com/nateherkai/claude-wrapped) by Nate Herk.

This is an unofficial project. It is not affiliated with GitHub.
