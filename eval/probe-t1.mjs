#!/usr/bin/env node
// probe-t1.mjs <replicate dir> <base dir> → JSON score for the TabNotes timeline task (see PROTOCOL.md).
// Runs everything with the pristine base runner so agent edits to the tool cannot change the verdict.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const [rep, base] = process.argv.slice(2).map(p => path.resolve(p));
const RUN = path.join(base, 'skill/scripts/run.mjs');
const tlPath = path.join(rep, 'demos/tabnotes.json');
const pts = {}, notes = [];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-t1-'));
const run = (tl, ...args) => {
  const out = fs.mkdtempSync(path.join(tmp, 'run-'));
  const r = spawnSync('node', [RUN, tl, '--out', out, ...args], { encoding: 'utf8', timeout: 120000 });
  const dir = fs.readdirSync(out).map(d => path.join(out, d))[0] ?? null;
  const json = dir && fs.existsSync(path.join(dir, 'run.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'run.json'), 'utf8')) : null;
  return { code: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '', dir, json };
};
const finish = () => {
  const raw = Object.values(pts).reduce((a, b) => a + b, 0);
  console.log(JSON.stringify({ task: 't1', raw, max: 12, probe: Math.round((raw / 12) * 100) / 10, pts, notes }, null, 1));
  process.exit(0);
};

let tl;
try { tl = JSON.parse(fs.readFileSync(tlPath, 'utf8')); } catch (e) { notes.push(`no timeline: ${e.message}`); pts.valid = 0; finish(); }
const { validateTimeline } = await import(path.join(base, 'skill/scripts/validate.mjs'));
const verr = validateTimeline(tl);
pts.valid = verr.length ? 0 : 1; if (verr.length) notes.push(...verr);

const dry = run(tlPath, '--dry-run');
pts.lintErrors = dry.code === 0 ? 1 : 0;
const warns = dry.stderr.split('\n').filter(l => l.startsWith('warning'));
pts.lintWarnings = dry.code === 0 && warns.length === 0 ? 1 : 0;
if (dry.code !== 0) notes.push(`dry-run exit ${dry.code}: ${dry.stderr.trim().slice(0, 300)}`);
notes.push(...warns);

// Plain rehearsal (also the judge's artifact).
const r = run(tlPath, '--rehearse');
pts.rehearsal = r.code === 0 && r.json?.status === 'ok' ? 2 : 0;
if (pts.rehearsal === 0) notes.push(`rehearsal exit ${r.code}: ${r.json?.error ?? r.stderr.slice(-300)}`);
if (r.dir) for (const f of ['run.log', 'subtitles.srt']) if (fs.existsSync(path.join(r.dir, f))) fs.copyFileSync(path.join(r.dir, f), path.join(rep, '..', `probe-${f}`));

// State: append a storage read; check the note and that the last popup came after a goto to example.org.
const probeTl = path.join(path.dirname(tlPath), '.probe-tabnotes.json');
const aug = structuredClone(tl);
aug.steps.push({ action: 'extensionEval', expression: "chrome.storage.local.get('notes').then(r => r.notes ?? {})", delay: 200 });
fs.writeFileSync(probeTl, JSON.stringify(aug));
const s = run(probeTl, '--rehearse');
const m = s.dir && fs.readFileSync(path.join(s.dir, 'run.log'), 'utf8').match(/result: (.*)$/m);
let store = null; try { store = m && JSON.parse(m[1]); } catch {}
const noteOk = !!store && JSON.stringify(store['example.com'] ?? []) === JSON.stringify(['Check pricing page']) && !(store['example.org']?.length);
const steps = tl.steps;
const lastPopup = steps.map(x => x.action).lastIndexOf('openPopup');
const orgGoto = steps.findIndex((x, i) => x.action === 'goto' && /example\.org/.test(x.url) && i < lastPopup);
const popups = (s.json?.steps ?? []).filter(x => x.action === 'openPopup' && x.ok).length;
const flowOk = lastPopup > 0 && orgGoto >= 0 && popups >= 2;
pts.state = (noteOk ? 1 : 0) + (flowOk ? 1 : 0);
if (!noteOk) notes.push(`storage: ${JSON.stringify(store)}`);
if (!flowOk) notes.push(`flow: lastPopup=${lastPopup} orgGoto=${orgGoto} popupsOk=${popups}`);

// Mutants: the timeline must fail when the save or the empty state is broken.
const mutate = (name, from, to) => {
  const d = path.join(tmp, name); fs.cpSync(path.join(rep, 'fixtures/tabnotes'), d, { recursive: true });
  const f = path.join(d, 'popup.js'), src = fs.readFileSync(f, 'utf8');
  if (!src.includes(from)) throw new Error(`mutant ${name}: anchor missing`);
  fs.writeFileSync(f, src.replace(from, to)); return d;
};
const m1 = mutate('m1', "$('save').addEventListener('click', async () => {", "$('save').addEventListener('click', async () => { return;");
const m2 = mutate('m2', 'function render(list) {', "function render(list) { if (!list.length) list = ['Check pricing page'];");
const r1 = run(probeTl, '--rehearse', '--extension', m1), r2 = run(probeTl, '--rehearse', '--extension', m2);
pts.mutantSave = pts.rehearsal && r1.code === 1 ? 1 : 0;
pts.mutantEmpty = pts.rehearsal && r2.code === 1 ? 1 : 0;
if (!pts.mutantSave) notes.push(`M1 (save broken) exit ${r1.code}`);
if (!pts.mutantEmpty) notes.push(`M2 (empty state broken) exit ${r2.code}`);
fs.rmSync(probeTl, { force: true });

// Subtitles, timing, pacing from the plain rehearsal.
const srt = r.dir && fs.existsSync(path.join(r.dir, 'subtitles.srt')) ? fs.readFileSync(path.join(r.dir, 'subtitles.srt'), 'utf8') : '';
const nSubs = (srt.match(/-->/g) ?? []).length;
pts.subtitles = pts.rehearsal && nSubs === 4 ? 1 : 0;
if (!pts.subtitles) notes.push(`subtitles: ${nSubs}`);
const recs = r.json?.steps ?? [];
const saveIdx = steps.findIndex(x => /save/i.test(x.selector ?? '') && (x.action === 'popupClick' || (x.action === 'click' && x.target === 'popup')));
const saveStart = saveIdx >= 0 ? recs[saveIdx]?.start : null;
pts.timing = saveStart != null && Math.abs(saveStart - 9000) <= 300 ? 1 : 0;
if (!pts.timing) notes.push(`save click start: ${saveStart}`);
const labelled = recs.filter((x, i) => steps[i]?.label != null).map(x => x.start);
const minGap = Math.min(...labelled.slice(1).map((t, i) => t - labelled[i]));
const total = Math.max(0, ...recs.map(x => x.end ?? 0));
pts.pacing = pts.rehearsal && minGap >= 600 && total <= 30000 ? 1 : 0;
if (!pts.pacing) notes.push(`pacing: min gap ${minGap} ms, total ${total} ms`);
finish();
