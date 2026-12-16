import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { writePrivate } from './files.mjs';

const HOUR = 60 * 60_000;
const NO_DATA = ['notes', 'check'];

function load(file) {
  try {
    return Object.entries(JSON.parse(readFileSync(file, 'utf8')).parts);
  } catch {
    return [];
  }
}

// The current year still changes, so its saved parts are used for a shorter time.
export function openProgress(file, { fresh = false, yearEnd = Infinity, now = Date.now } = {}) {
  const time = now(), oldest = time < yearEnd ? time - 2 * HOUR : Math.max(yearEnd, time - 24 * HOUR);
  const found = fresh ? [] : load(file), parts = new Map(found.filter(([, part]) => part?.at >= oldest));
  const times = found.filter(([key, part]) => part?.at && !NO_DATA.includes(key)).map(([, part]) => part.at), used = times.filter(at => at >= oldest);
  return {
    savedAt: used.length ? new Date(Math.min(...used)) : null,
    tooOld: used.length < times.length,
    get: key => parts.get(key)?.value,
    set(key, value) {
      parts.set(key, { at: now(), value });
      mkdirSync(dirname(file), { recursive: true });
      writePrivate(file, JSON.stringify({ parts: Object.fromEntries(parts) }));
    },
    clear() {
      try {
        rmSync(file, { force: true });
        return true;
      } catch {
        return false;
      }
    },
  };
}
