process.env.TZ = 'Asia/Bangkok';
import test from 'node:test';
import assert from 'node:assert/strict';
import { dayRanges, halves, period, yearRange } from '../scripts/dates.mjs';

test('the year stops today', () => {
  const today = new Date(2026, 1, 10);
  assert.deepEqual(yearRange(2026, today), { from: '2026-01-01', to: '2026-02-10' });
  assert.deepEqual(yearRange(2025, today), { from: '2025-01-01', to: '2025-12-31' });
});

test('halves cover every day once, also in a leap year', () => {
  for (const range of [{ from: '2024-01-01', to: '2024-12-31' }, { from: '2026-01-30', to: '2026-01-31' }, { from: '2026-01-01', to: '2026-01-03' }]) {
    assert.deepEqual(halves(range).flatMap(dayRanges), dayRanges(range));
  }
  assert.equal(dayRanges({ from: '2024-01-01', to: '2024-12-31' }).length, 366);
});

test('a period uses the local time zone, also with a half-hour offset and summer time', () => {
  const before = process.env.TZ;
  assert.equal(period({ from: '2026-01-01', to: '2026-01-31' }), '2026-01-01T00:00:00+07:00..2026-01-31T23:59:59+07:00');
  process.env.TZ = 'America/St_Johns';
  try {
    assert.equal(period({ from: '2025-01-01', to: '2025-07-31' }), '2025-01-01T00:00:00-03:30..2025-07-31T23:59:59-02:30');
  } finally {
    process.env.TZ = before;
  }
});
