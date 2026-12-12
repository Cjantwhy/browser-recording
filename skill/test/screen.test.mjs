import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { needsScreen, plannedMs, personAtMac, acquireScreenLock, AWAY_AFTER_S } from '../scripts/screen.mjs';
import { SKILL, read } from './helpers.mjs';

test('only focus and real-input steps need the screen', () => {
  const demo = JSON.parse(read(path.join(SKILL, 'examples/demo.json')));
  assert.deepEqual(demo.steps.map((s, i) => needsScreen(s) && i + 1).filter(Boolean), [3, 4, 5, 6, 7]);
  for (const s of [{ action: 'goto' }, { action: 'click' }, { action: 'type' }, { action: 'waitFor' }, { action: 'screenshot' }])
    assert.equal(needsScreen(s), false, s.action);
  for (const s of [{ action: 'osClick' }, { action: 'osKey' }, { action: 'openSidePanel' }, { action: 'click', target: 'popup' }])
    assert.equal(needsScreen(s), true, JSON.stringify(s));
  assert.equal(plannedMs({ steps: [{ action: 'goto', at: 1000 }, { action: 'wait', ms: 2000, delay: 500 }] }), 1000 + 500 + 2000 + 1500);
});

test('ask only when someone is at the Mac: recent local input; not over SSH or when idle', () => {
  const idle = s => () => s;
  assert.equal(personAtMac({}, idle(10)).present, true);
  assert.equal(personAtMac({}, idle(AWAY_AFTER_S + 1)).present, false);
  assert.equal(personAtMac({}, idle(null)).present, true, 'unknown: ask');
  assert.equal(personAtMac({ SSH_CONNECTION: '1.2.3.4 5 6.7.8.9 22' }, idle(10)).present, false);
  assert.equal(personAtMac({ SCREEN_ASK: 'always', SSH_TTY: '/dev/ttys001' }, idle(9999)).present, true);
  assert.equal(personAtMac({ SCREEN_ASK: 'never' }, idle(0)).present, false);
});

test('headed runs queue on one lock; a dead holder\'s lock is taken over', async () => {
  const lockPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'br-lock-')), 'screen.lock');
  const release = await acquireScreenLock({ lockPath, info: { timeline: 'a.json' } });
  let waitedFor = null, second = false;
  const p = acquireScreenLock({ lockPath, pollMs: 20, onWait: h => { waitedFor = h; } }).then(r => { second = true; return r; });
  await new Promise(r => setTimeout(r, 120));
  assert.equal(second, false, 'second run waits');
  assert.equal(waitedFor.timeline, 'a.json');
  release();
  (await p)();
  assert.equal(fs.existsSync(lockPath), false, 'released');
  fs.writeFileSync(lockPath, JSON.stringify({ pid: 2 ** 22 + 12345, timeline: 'crashed.json' }));
  const r = await acquireScreenLock({ lockPath, pollMs: 20, maxWaitMs: 500 });
  r();
});

const chrome = (await import('../scripts/env.mjs')).loadEnv().CHROME_PATH;
test('an agent run that needs the screen while someone is at the Mac exits 3 before launching anything', { skip: !chrome || !fs.existsSync(chrome) ? 'no Chrome for Testing' : false }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'br-screen-'));
  const r = spawnSync('node', [path.join(SKILL, 'scripts/run.mjs'), path.join(SKILL, 'test/fixtures/rehearse.json'), '--rehearse', '--headed', '--out', out],
    { encoding: 'utf8', env: { ...process.env, SCREEN_ASK: 'always' }, input: '', timeout: 30000 });
  assert.equal(r.status, 3, r.stdout + r.stderr);
  assert.match(r.stderr, /needs your screen from step \d+ \(openPopup\)/);
  assert.match(r.stderr, /rerun with --screen-ok/);
  assert.deepEqual(fs.readdirSync(out), [], 'no run folder: nothing launched');
});
