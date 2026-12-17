# Put your GitHub Wrapped online

This is optional. Your page stays on your computer until you publish it. It is one static HTML file, so GitHub Pages can show it free of charge, without a build or a server.

**Everyone with the link can see everything on the page:** your username, your numbers, your working hours, and by default also private repository names and your closest teammate's username. Publish it only if you are happy to share that. To hide the names, make the page with `--hide-names` first. Its file name then ends with `-no-names.html`.

The examples use the year 2026 and a repository named `my-github-wrapped`. Change them if you need to.

## In the browser

1. Find your page in the `github-wrapped` folder in your home folder. Copy the HTML file and name the copy `index.html`.
2. On GitHub, [create a new repository](https://github.com/new). Name it `my-github-wrapped` and make it public.
3. Select **uploading an existing file**, add `index.html`, then select **Commit changes**. Do not upload the whole folder.
4. Open **Settings**, then **Pages**. Under **Branch**, choose `main`, then select **Save**.

After a few minutes, your page is at `https://<your-username>.github.io/my-github-wrapped/`.

## With commands

These commands work in PowerShell and in the Mac and Linux terminal. Run them in a folder where you keep your projects:

```
gh repo create my-github-wrapped --public --clone
cd my-github-wrapped
cp ~/github-wrapped/github-wrapped-2026.html index.html
git add index.html
git commit -m "My GitHub Wrapped"
git branch -M main
git push -u origin main
gh api -X POST "repos/{owner}/{repo}/pages" -f "source[branch]=main" -f "source[path]=/"
```

The last command turns on GitHub Pages. Type `{owner}` and `{repo}` exactly as they are: `gh` fills them in.

The commit contains the name and email address from your Git settings, and everyone can see them. To keep your address private, use the [no-reply address](https://github.com/settings/emails) that GitHub gives you.

## With an AI agent

Paste this:

```
Read https://github.com/TeeThanakit/github-wrapped/blob/main/DEPLOY.md and put my GitHub Wrapped online.
```

### Rules for the agent

1. Publish only when the person asks for it.
2. If there is no page yet, make it first. Use the page with names, unless the person asks for one without names.
3. Before you create the repository, tell the person which file you will publish, the name of the new public repository, and what everyone will be able to see. Wait for their yes.
4. Use the commands above. Do not change or overwrite a repository that already exists, unless it is the one they used for this page before.
5. Upload only `index.html`. The `github-wrapped` folder can also contain a progress file with private names.
6. Open the link after a few minutes. Give it to the person when the page works.

## Update or remove the page

To update it, copy the new file over `index.html` in the same repository, then commit and push.

To take it offline, delete the repository: open **Settings**, then **General**, and select **Delete this repository**. Copies that other people saved stay with them.
