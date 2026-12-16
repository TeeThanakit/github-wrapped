import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openProgress } from '../scripts/progress.mjs';

const root = mkdtempSync(join(tmpdir(), 'wrapped-'));
after(() => rmSync(root, { recursive: true, force: true }));
const file = () => join(mkdtempSync(join(root, 'progress-')), 'deep', 'progress.json');

test('continues after a stop', () => {
  const f = file();
  openProgress(f).set('repo:me/app', [1, 2]);
  assert.deepEqual(openProgress(f).get('repo:me/app'), [1, 2]);
});

test('fresh ignores saved parts, and clear deletes the file', () => {
  const f = file(), p = openProgress(f);
  p.set('a', 1);
  assert.equal(openProgress(f, { fresh: true }).get('a'), undefined);
  p.clear();
  assert.equal(existsSync(f), false);
});

const hour = 3_600_000, yearEnd = Date.UTC(2026, 0, 1), at = hours => ({ yearEnd, now: () => yearEnd + hours * hour });

test('a part of a finished year is used for one day', () => {
  const f = file();
  openProgress(f, at(1)).set('a', 1);
  openProgress(f, at(24)).set('b', 2);
  assert.equal(openProgress(f, at(24)).get('a'), 1);
  const late = openProgress(f, at(26));
  assert.deepEqual([late.get('a'), late.get('b')], [undefined, 2]);
});

test('a part of the current year is used for two hours', () => {
  const f = file();
  openProgress(f, at(-10)).set('a', 1);
  assert.equal(openProgress(f, at(-8.1)).get('a'), 1);
  assert.equal(openProgress(f, at(-7.9)).get('a'), undefined);
});

test('a part that was saved before the year ended is not used for the finished year', () => {
  const f = file();
  openProgress(f, at(-.2)).set('a', 1);
  assert.equal(openProgress(f, at(.2)).get('a'), undefined);
});

test('old parts leave the file at the next save', () => {
  const f = file();
  openProgress(f, at(-10)).set('private/name', 1);
  openProgress(f, at(-5)).set('b', 2);
  assert.doesNotMatch(readFileSync(f, 'utf8'), /private/);
});

test('ignores a file from an older version', () => {
  const f = file();
  openProgress(f).set('a', 1);
  writeFileSync(f, JSON.stringify({ started: Date.now(), parts: { a: [1], b: null } }));
  assert.equal(openProgress(f).get('a'), undefined);
});

test('a broken file counts as empty', () => {
  const f = file();
  openProgress(f).set('a', 1);
  writeFileSync(f, '{');
  assert.equal(openProgress(f).get('a'), undefined);
});
