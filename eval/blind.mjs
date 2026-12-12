#!/usr/bin/env node
// blind.mjs <map.jsonl> <out dir> <key file> → out/<task>/{prompt.md, submissions/<label>/...}; key file (label → id) kept elsewhere.
// Only artifacts reach the judge: no condition names, ids, SHAs, branch names, transcripts or agent notes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const [mapFile, outDir, keyFile] = process.argv.slice(2);
const runs = fs.readFileSync(mapFile, 'utf8').trim().split('\n').map(l => JSON.parse(l));
const EVAL = path.dirname(new URL(import.meta.url).pathname);
fs.rmSync(outDir, { recursive: true, force: true });
const key = {};
const scrub = (s, r) => s.split(path.dirname(r.dir)).join('<workspace>').split(r.dir).join('<repo>')
  .replace(/^index [0-9a-f]+\.\.[0-9a-f]+.*$/gm, '').replace(/\b[0-9a-f]{7,40}\b/g, m => (/[a-f]/.test(m) && /\d/.test(m) ? '<sha>' : m));

const RUBRIC = {
  t1: `Score each submission 0-5 as a ready-to-record demo for the brief below.
5 = every beat exactly as briefed; subtitle text is clear and viewer-facing; pacing natural; each key outcome is verified with a specific, robust check; nothing superfluous.
4 = meets the brief with one minor weakness. 3 = works but with notable weaknesses (vague or developer-facing labels, weak/fragile verification, awkward pacing, extra subtitles).
2 = misses part of the brief. 1 = largely misses the brief. 0 = missing or unusable.
Each submission has the timeline (timeline.json) and, when the timeline could run, a rehearsal log (run.log) and subtitles (subtitles.srt) from running it without recording.`,
  t2: `Score each submission 0-5 as a code change implementing the brief below.
5 = complete (validation/schema, runtime behaviour, plan/dry-run description, reference/lint integration where the codebase expects it, tests), consistent with the existing code's patterns, correct event semantics and pointer behaviour, clean and minimal.
4 = complete with one minor weakness. 3 = main path works but incomplete or inconsistent with the codebase. 2 = significant gaps or likely bugs. 1 = mostly missing or wrong. 0 = no meaningful change.
Each submission is a unified diff (diff.patch) against the same starting repository.`,
};

for (const task of ['t1', 't2']) {
  const salt = crypto.randomBytes(8).toString('hex');
  const mine = runs.filter(r => r.task === task).sort((a, b) => crypto.createHash('sha1').update(a.id + salt).digest('hex').localeCompare(crypto.createHash('sha1').update(b.id + salt).digest('hex')));
  const labels = mine.map((_, i) => `S${String.fromCharCode(65 + i)}`);
  mine.forEach((r, i) => {
    const d = path.join(outDir, task, 'submissions', labels[i]); fs.mkdirSync(d, { recursive: true });
    key[`${task}/${labels[i]}`] = r.id;
    if (task === 't1') {
      const tl = path.join(r.dir, 'demos/tabnotes.json');
      fs.writeFileSync(path.join(d, 'timeline.json'), fs.existsSync(tl) ? scrub(fs.readFileSync(tl, 'utf8'), r) : '(no file)');
      for (const f of ['run.log', 'subtitles.srt']) {
        const p = path.join(path.dirname(r.dir), `probe-${f}`);
        if (fs.existsSync(p)) fs.writeFileSync(path.join(d, f), scrub(fs.readFileSync(p, 'utf8'), r).replace(/\[ {2}setup {3}\] (timeline|run folder) .*\n/g, ''));
      }
    } else {
      execFileSync('git', ['-C', r.dir, 'add', '-A']);
      const diff = execFileSync('git', ['-C', r.dir, 'diff', '--cached', 'HEAD', '--', '.', ':!skill/package-lock.json'], { encoding: 'utf8', maxBuffer: 1 << 26 });
      fs.writeFileSync(path.join(d, 'diff.patch'), scrub(diff, r) || '(empty diff)');
    }
  });
  const brief = fs.readFileSync(path.join(EVAL, 'tasks', `${task}.md`), 'utf8').replace(/\n*OBS is not available.*$/s, '');
  fs.writeFileSync(path.join(outDir, task, 'prompt.md'), `You are a strict, consistent reviewer. Read every file under ./submissions/ (one folder per submission: ${labels.join(', ')}). Do not run anything; judge only what the files show. Score each submission independently against the rubric, then reply with ONLY a JSON object mapping each label to {"score": <integer 0-5>, "reason": "<one sentence citing specifics>"}.

## Rubric
${RUBRIC[task]}

## Brief given to the author
${brief}
`);
}
fs.writeFileSync(keyFile, JSON.stringify(key, null, 1));
console.log(`blinded ${Object.keys(key).length} submissions into ${outDir}`);
