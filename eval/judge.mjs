#!/usr/bin/env node
// judge.mjs <blind dir> <task> <out.json> [seed] → runs the cross-vendor judge on all blinded submissions of a task.
// Judge: agy (Gemini) because codex hit its quota on 2026-12-12; everything is inlined so the judge needs no tools.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const [blind, task, outFile, seed = 'a'] = process.argv.slice(2);
const dir = path.join(blind, task);
const labels = fs.readdirSync(path.join(dir, 'submissions')).sort((a, b) =>
  crypto.createHash('sha1').update(a + seed).digest('hex').localeCompare(crypto.createHash('sha1').update(b + seed).digest('hex')));
let prompt = fs.readFileSync(path.join(dir, 'prompt.md'), 'utf8')
  .replace(/Read every file under \.\/submissions\/ \(one folder per submission: [^)]*\)\. Do not run anything; judge only what the files show\./,
    `The submissions are inlined below (${labels.join(', ')}). Do not use any tools; judge only what is shown.`);
for (const l of labels) {
  prompt += `\n\n======== SUBMISSION ${l} ========\n`;
  for (const f of fs.readdirSync(path.join(dir, 'submissions', l)).sort())
    prompt += `\n--- ${f} ---\n${fs.readFileSync(path.join(dir, 'submissions', l, f), 'utf8').slice(0, 60000)}\n`;
}
prompt += `\n\nReply with ONLY the JSON object for ${labels.join(', ')}.`;
fs.writeFileSync(outFile.replace(/\.json$/, '.prompt.md'), prompt);
const r = spawnSync('agy', ['-p', prompt, '--model', 'gemini-4-neon-high', '--sandbox'], { encoding: 'utf8', timeout: 900000, maxBuffer: 1 << 26 });
const text = r.stdout ?? '';
const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
let parsed;
try { parsed = JSON.parse(json); } catch { console.error(`judge output not JSON (exit ${r.status}):\n${text.slice(0, 2000)}\n${r.stderr?.slice(0, 1000)}`); process.exit(1); }
const missing = labels.filter(l => !Number.isInteger(parsed[l]?.score));
if (missing.length) { console.error(`judge missed ${missing}`); process.exit(1); }
fs.writeFileSync(outFile, JSON.stringify(parsed, null, 1));
console.log(`judged ${labels.length} ${task} submissions → ${outFile}`);
