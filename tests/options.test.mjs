import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOptions, defaultYear, UserError } from '../scripts/options.mjs';

const march = new Date(2027, 2, 1);

test('January and February use the previous year', () => {
  assert.equal(defaultYear(new Date(2027, 0, 5)), 2026);
  assert.equal(defaultYear(new Date(2027, 1, 28)), 2026);
  assert.equal(defaultYear(march), 2027);
});

test('reads every option', () => {
  const o = parseOptions(['--year', '2025', '--hide-names', '--out', 'x', '--no-open', '--fresh'], march);
  assert.equal(o.year, 2025);
  assert.equal(o.hideNames, true);
  assert.equal(o.open, false);
  assert.equal(o.fresh, true);
  assert.match(o.out, /x$/);
});

test('has safe defaults', () => {
  const o = parseOptions([], march);
  assert.deepEqual([o.year, o.hideNames, o.open, o.fresh, o.help], [2027, false, true, false, false]);
  assert.match(o.out, /github-wrapped$/);
  assert.equal(parseOptions(['--out', ''], march).out, o.out);
});

test('explains wrong input', () => {
  assert.throws(() => parseOptions(['--wrong'], march), UserError);
  for (const year of ['26', 'abcd', '2007', '2028']) assert.throws(() => parseOptions(['--year', year], march), /--year/);
});
