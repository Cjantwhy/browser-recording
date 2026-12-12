// End-to-end: run timelines in headless Chrome for Testing with --rehearse (no OBS). Skipped without CHROME_PATH.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { SKILL } from './helpers.mjs';
import { loadEnv } from '../scripts/env.mjs';

const chrome = loadEnv().CHROME_PATH;
const skip = !chrome || !fs.existsSync(chrome) ? 'no Chrome for Testing (CHROME_PATH)' : false;
if (skip && process.env.CI) throw new Error('CI must set CHROME_PATH: the rehearsal tests would be skipped');
const run = (timeline, ...args) => {
  const out = args[0] === '--keep-out' ? args.splice(0, 2)[1] : fs.mkdtempSync(path.join(os.tmpdir(), 'br-test-'));
  const r = spawnSync('node', [path.join(SKILL, 'scripts/run.mjs'), timeline, '--out', out, ...args], { encoding: 'utf8', timeout: 90000 });
  const dir = fs.existsSync(out) ? fs.readdirSync(out).filter(d => d.startsWith('run-')).map(d => path.join(out, d)).pop() ?? null : null;
  return { ...r, dir, json: dir && fs.existsSync(path.join(dir, 'run.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'run.json'), 'utf8')) : null };
};

test('rehearsal runs page, popup and service-worker steps headless', { skip }, () => {
  const r = run(path.join(SKILL, 'test/fixtures/rehearse.json'), '--rehearse');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /rehearsal, headless/);
  assert.equal(r.json.status, 'ok');
  assert.equal(r.json.rehearsal, true);
  assert.equal(r.json.steps.length, 7);
  assert.match(fs.readFileSync(path.join(r.dir, 'run.log'), 'utf8'), /result: 2/);
  const srt = fs.readFileSync(path.join(r.dir, 'subtitles.srt'), 'utf8');
  assert.equal((srt.match(/-->/g) ?? []).length, 4, 'only labelled steps get subtitles');
});
test('a failing step exits 1 with a failure screenshot', { skip }, () => {
  const r = run(path.join(SKILL, 'examples/selftest-failure.json'), '--rehearse');
  assert.equal(r.status, 1);
  assert.equal(r.json.status, 'failed');
  assert.ok(fs.existsSync(path.join(r.dir, 'screenshots/failure-page.png')));
});
test('lint errors stop before anything launches', () => {
  const r = run(path.join(SKILL, 'test/fixtures/invalid-lint.json'), '--rehearse');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /\[popup-closed\]/);
  assert.equal(r.dir, null, 'no run folder');
});

test('recording refuses a timeline that has not passed --rehearse; a passing rehearsal is remembered', { skip }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'br-gate-'));
  const tl = path.join(SKILL, 'test/fixtures/rehearse.json');
  const rec = run(tl, '--keep-out', out);
  assert.equal(rec.status, 2);
  assert.match(rec.stderr, /has not passed a rehearsal/);
  assert.match(run(tl, '--keep-out', out, '--dry-run').stdout, /rehearsal: none/);
  assert.equal(run(tl, '--keep-out', out, '--rehearse').status, 0);
  assert.match(run(tl, '--keep-out', out, '--dry-run').stdout, /rehearsal: passed/);
});
