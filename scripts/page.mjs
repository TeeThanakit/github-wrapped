import { readFileSync } from 'node:fs';

const read = (name, encoding) => readFileSync(new URL(`../assets/${name}`, import.meta.url), encoding);
const DEFAULT_COLOR = '#8b949e';
const safeColor = color => /^#[0-9a-f]{6}$/i.test(color) ? color : DEFAULT_COLOR;

function hidePrivate(story) {
  let count = 0;
  return {
    ...story,
    repos: story.repos.map(r => ({ ...r, n: r.priv ? `Private repository ${++count}` : r.n.split('/').pop() })),
    mate: story.mate && { ...story.mate, login: null },
  };
}

export function buildPage(story, { hideNames = false } = {}) {
  const safe = { ...story, langs: story.langs.map(l => ({ ...l, color: safeColor(l.color) })) };
  const parts = {
    year: story.year,
    icon: read('icon.svg', 'base64'),
    latin: read('fonts/mona-sans-latin.woff2', 'base64'),
    latinExt: read('fonts/mona-sans-latin-ext.woff2', 'base64'),
    styles: read('styles.css', 'utf8'),
    story: JSON.stringify(hideNames ? hidePrivate(safe) : safe).replace(/</g, '\\u003c'),
    code: ['slides.js', 'card.js', 'music.js', 'player.js'].map(name => read(name, 'utf8')).join('\n'),
  };
  return read('template.html', 'utf8').replace(/\{\{(\w+)\}\}/g, (_, key) => parts[key]);
}
