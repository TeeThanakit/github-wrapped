import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const asset = name => readFileSync(new URL(`../assets/${name}`, import.meta.url), 'utf8');

/* The page joins these files into one script, so tests load them the same way. */
export const load = (files, names, context = {}) => runInNewContext(`${files.map(asset).join('\n')}\n;({${names}})`, context);
