---
name: github-wrapped
description: Builds a year-in-review story page from the user's own GitHub activity, private work included, with a share card. Use when the user asks for "github wrapped", "my GitHub Wrapped", "my year on GitHub", "my year in code", or a recap of their commits, pull requests and reviews for a year.
license: MIT
compatibility: Needs Node 18.3 or newer, the GitHub CLI (gh) signed in to github.com, and network access.
---

# GitHub Wrapped

A command reads the signed-in person's GitHub activity for one year and writes one HTML page. It only reads from GitHub and uploads nothing.

## Steps

1. Choose the year.
   - If the person named a year, use it.
   - If they did not, and it is January or February, ask which year they want.
   - In other months, do not ask and do not choose a year yourself. The command finds the current year.
2. Run the command from this folder. It is often short, but a busy year can take several minutes. Use a long time limit or run it in the background.

   With a year from the person:

   ```
   node scripts/wrapped.mjs --year <year>
   ```

   Without a year:

   ```
   node scripts/wrapped.mjs
   ```

3. If the command stops, it prints what to do. Tell the person. They must run `gh auth login` themselves, because it needs their sign-in. After a rate limit, run the same command again within 2 hours. It continues from saved progress. After 2 hours it can start again from the beginning.
4. The last line of the output is the path of the page. The page opens in the browser. Give the person the path, and any line that starts with "Note:".
5. Do not tell them the results. The story shows them.

## Options

- `--hide-names`: replaces private repository names and the teammate name. Use it when the person asks for a page without names. The file name then ends with `-no-names.html`, and the full page stays.
- `--out <folder>`: output folder. The default is `~/github-wrapped`.
- `--no-open`: does not open the browser.
- `--fresh`: ignores saved progress.

## Privacy

The page can show private repository names and a teammate's username. The share card never shows them, so it is safe to post. The command works only for the signed-in account. It cannot read another person's year.

The page stays on the person's computer. Do not upload or publish it unless they ask. If they ask, follow [DEPLOY.md](DEPLOY.md).
