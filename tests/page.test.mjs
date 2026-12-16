import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPage } from '../scripts/page.mjs';
import { busy } from './fixtures.mjs';

const storyIn = html => JSON.parse(html.match(/<script type="application\/json" id="story">(.*?)<\/script>/s)[1]);

test('makes one file that needs no network', () => {
  const html = buildPage(busy);
  assert.doesNotMatch(html, /\{\{\w+\}\}/);
  assert.doesNotMatch(html, /(src|href)="(?!data:)|url\((?!data:)|@import|fetch\(/);
  assert.deepEqual([...html.matchAll(/http-equiv="Content-Security-Policy" content="([^"]*)"/g)].map(m => m[1]),
    ["default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; img-src blob: data:"]);
  for (const part of ['const SLIDES', 'function drawCard', 'function createMusic', '<h1 class="hide">GitHub Wrapped 2026</h1>']) assert.ok(html.includes(part), part);
  assert.match(html, /<title>GitHub Wrapped 2026<\/title>/);
  assert.match(html, /url\(data:font\/woff2;base64,/);
  assert.match(html, /SIL Open Font License 1\.1/);
});

test('hides private names everywhere in the file', () => {
  const html = buildPage(busy, { hideNames: true });
  for (const name of ['an-extremely-long-repository-name-here', 'secret-plan', 'sample-maintainer']) assert.ok(!html.includes(name), name);
  assert.ok(html.includes('Private repository 1'));
  assert.ok(html.includes('Private repository 2'));
  assert.ok(html.includes('"engine"'));
  assert.ok(buildPage(busy).includes('secret-plan'));
});

test('a name cannot end the data block or use a replacement pattern', () => {
  const bad = "o/</script><script>alert(1)</script>$&$'{{code}}";
  const html = buildPage({ ...busy, repos: [{ n: bad, c: 5, priv: false }] });
  assert.ok(!html.includes('</script><script>alert'));
  assert.equal(storyIn(html).repos[0].n, bad);
});

test('keeps only safe language colours', () => {
  const colours = ['#00ADD8', null, 'red', '#fff', '#00add8;background:url(x)', '"><b>'];
  const html = buildPage({ ...busy, langs: colours.map((color, i) => ({ n: `L${i}`, color, c: 1 })) });
  assert.deepEqual(storyIn(html).langs.map(l => l.color), ['#00ADD8', ...Array(5).fill('#8b949e')]);
});

test('hidden names leave out the owner of a public repository, who can be the teammate', () => {
  const story = { ...busy, repos: [{ n: 'kim-example/thesis', c: 5, priv: false }], mate: { login: 'kim-example', you: 3, them: 5 } };
  const html = buildPage(story, { hideNames: true });
  assert.ok(html.includes('"thesis"'));
  assert.ok(!html.includes('kim-example'));
});

test('the browser tab has its own icon, inside the file', () => {
  const icon = buildPage(busy).match(/<link rel="icon" href="data:image\/svg\+xml;base64,([^"]+)">/);
  assert.match(Buffer.from(icon[1], 'base64').toString(), /^<svg .*<\/svg>\s*$/s);
});
