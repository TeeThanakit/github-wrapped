import { chmodSync, writeFileSync } from 'node:fs';

const OWNER_ONLY = 0o600;

// The mode of writeFileSync works only for a new file, so an older file gets it first.
export function writePrivate(file, text) {
  try { chmodSync(file, OWNER_ONLY); } catch { /* There is no older file, or the disk has no such rights. */ }
  writeFileSync(file, text, { mode: OWNER_ONLY });
}
