import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { clearStaleSentinels } from '../scripts/obs.mjs';
import { SKILL, read } from './helpers.mjs';

test('stale OBS crash markers are cleared, other files kept', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'br-sentinel-'));
  for (const f of ['run_a', 'run_b', 'keep.txt']) fs.writeFileSync(path.join(dir, f), '');
  assert.deepEqual(clearStaleSentinels(dir).sort(), ['run_a', 'run_b']);
  assert.deepEqual(fs.readdirSync(dir), ['keep.txt']);
  assert.deepEqual(clearStaleSentinels(path.join(dir, 'missing')), []);
});

test('launchObs clears crash markers before starting OBS, never while it runs (safe-mode prompt blocks headless use)', () => {
  const src = read(path.join(SKILL, 'scripts/obs.mjs'));
  const body = src.slice(src.indexOf('export function launchObs'));
  const guard = body.indexOf('if (isObsRunning()) return'), clear = body.indexOf('clearStaleSentinels()'), open = body.indexOf("spawn('open'");
  assert.ok(guard >= 0 && guard < clear && clear < open, 'order: running guard, clear markers, launch');
});
