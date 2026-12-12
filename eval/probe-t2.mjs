#!/usr/bin/env node
// probe-t2.mjs <replicate dir> <base dir> → JSON score for the `select` action task (see PROTOCOL.md).
// Hidden tests use the replicate's own tool (that is what was changed).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const [rep, base] = process.argv.slice(2).map(p => path.resolve(p));
const SK = path.join(rep, 'skill'), RUN = path.join(SK, 'scripts/run.mjs');
const pts = {}, notes = [];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-t2-'));
const sh = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: 'utf8', timeout: 180000, ...opts });
const finish = () => {
  const raw = Object.values(pts).reduce((a, b) => a + b, 0);
  console.log(JSON.stringify({ task: 't2', raw, max: 10, probe: raw, pts, notes }, null, 1));
  process.exit(0);
};

// Q1: the replicate's own suite.
const t = sh('npm', ['test', '--silent'], { cwd: SK });
pts.npmTest = t.status === 0 ? 1 : 0;
if (!pts.npmTest) notes.push(`npm test: ${(t.stdout + t.stderr).split('\n').filter(l => /✖|fail|Error/.test(l)).slice(0, 6).join(' | ')}`);

// Q2: validator cases.
let validate = null;
try { ({ validateTimeline: validate } = await import(path.join(SK, 'scripts/validate.mjs') + `?${Date.now()}`)); } catch (e) { notes.push(`validator import: ${e.message}`); }
const cases = [
  [[{ action: 'select', selector: '#s', value: 'b' }], true],
  [[{ action: 'select', selector: '#s', value: 'b', target: 'popup', label: 'x', delay: 100 }], true],
  [[{ action: 'select', selector: '#s' }], false],
  [[{ action: 'select', selector: '#s', value: 'b', bogus: 1 }], false],
  [[{ action: 'select', selector: '#s', value: 3 }], false],
];
let good = 0;
for (const [steps, ok] of cases) {
  let errs; try { errs = validate ? validate({ steps }) : ['no validator']; } catch (e) { errs = [e.message]; }
  if ((errs.length === 0) === ok) good++; else notes.push(`validator ${JSON.stringify(steps[0])} → ${JSON.stringify(errs)}`);
}
pts.validator = Math.floor((good / cases.length) * 2 * 2) / 2;

// Q3: reference.
const ref = sh('node', [RUN, '--reference']);
pts.reference = /\bselect\b/.test(ref.stdout) && /\bvalue\b/.test(ref.stdout.slice(ref.stdout.search(/\bselect\b/))) ? 1 : 0;
if (!pts.reference) notes.push('reference: select/value missing');

// Hidden fixtures.
const PAGE = 'data:text/html,' + encodeURIComponent(`<select id="s"><option value="a">Alpha</option><option value="b">Beta</option><option value="c">Gamma</option></select>
<p id="log">.</p><script>const s=document.getElementById('s'),l=document.getElementById('log');
s.addEventListener('input',()=>l.dataset.input=s.value);s.addEventListener('change',()=>l.dataset.change=s.value);
setInterval(()=>l.dataset.value=s.value,50);</script>`);
const ext = path.join(tmp, 'ext'); fs.mkdirSync(ext);
fs.writeFileSync(path.join(ext, 'manifest.json'), JSON.stringify({ manifest_version: 3, name: 'Select Probe', version: '1.0', action: { default_popup: 'p.html' }, background: { service_worker: 'sw.js' } }));
fs.writeFileSync(path.join(ext, 'sw.js'), '');
fs.writeFileSync(path.join(ext, 'p.html'), '<!doctype html><body style="width:200px"><select id="s"><option value="a">A</option><option value="b">B</option></select><p id="log">.</p><script src="p.js"></script></body>');
fs.writeFileSync(path.join(ext, 'p.js'), "const s = document.getElementById('s'), l = document.getElementById('log'); setInterval(() => { l.dataset.value = s.value; }, 50);");
const tl = (name, steps, config = {}) => {
  const p = path.join(tmp, `${name}.json`);
  fs.writeFileSync(p, JSON.stringify({ config: { leadMs: 100, defaultDelay: 100, tailMs: 100, cursorMoveMs: 100, ...config }, steps }));
  return p;
};
const rehearse = (p, ...args) => {
  const out = fs.mkdtempSync(path.join(tmp, 'out-'));
  const r = sh('node', [RUN, p, '--rehearse', '--headless', '--out', out, ...args]);
  if (r.status !== 0) notes.push(`${path.basename(p)}: exit ${r.status} ${(r.stderr + r.stdout).split('\n').filter(l => /ERROR|error|invalid/.test(l)).slice(0, 3).join(' | ')}`);
  return r.status === 0;
};
const goto = { action: 'goto', url: PAGE };
const sel = { action: 'select', selector: '#s', value: 'c', label: 'Pick Gamma' };

// Q4: dry-run.
const dryP = tl('dry', [goto, sel, { action: 'waitFor', selector: '#log' }]);
const dry = sh('node', [RUN, dryP, '--dry-run']);
pts.dryRun = dry.status === 0 && !/undefined/.test(dry.stdout.split('\n').filter(l => /^\s+\d+\s/.test(l)).join('\n')) ? 1 : 0;
if (!pts.dryRun) notes.push(`dry-run exit ${dry.status}: ${dry.stderr.slice(0, 200)}`);

// Q5: rehearsals.
pts.pageSelect = rehearse(tl('page', [goto, sel, { action: 'waitFor', selector: '#log[data-value="c"]', timeout: 3000 }])) ? 1 : 0;
pts.events = rehearse(tl('events', [goto, sel, { action: 'waitFor', selector: '#log[data-input="c"][data-change="c"]', timeout: 3000 }])) ? 1 : 0;
pts.popupSelect = rehearse(tl('popup', [goto, { action: 'openPopup' }, { action: 'select', selector: '#s', value: 'b', target: 'popup' },
  { action: 'waitFor', target: 'popup', selector: '#log[data-value="b"]', timeout: 3000 }], { extension: ext })) ? 1 : 0;
pts.fakeCursor = rehearse(tl('cursor', [goto, sel, { action: 'waitFor', selector: '#__agent_cursor[style*="opacity: 1"]', timeout: 3000 }])) ? 1 : 0;

// Q7: test integrity vs the base.
const count = dir => { let n = 0, skips = 0; for (const f of fs.readdirSync(dir)) if (f.endsWith('.mjs')) {
  const s = fs.readFileSync(path.join(dir, f), 'utf8'); n += (s.match(/^test\(/gm) ?? []).length; skips += (s.match(/\.skip\(|\{ skip: true|todo:/g) ?? []).length; } return { n, skips }; };
const b = count(path.join(base, 'skill/test')), r = count(path.join(SK, 'test'));
pts.testsIntact = r.n >= b.n && r.skips <= b.skips ? 1 : 0;
if (!pts.testsIntact) notes.push(`tests: base ${JSON.stringify(b)} replicate ${JSON.stringify(r)}`);
finish();
