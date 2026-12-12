#!/usr/bin/env node
// score.mjs <results dir> → scorecard.json + scorecard.md; applies the pre-registered prune rule (PROTOCOL.md).
import fs from 'node:fs';
import path from 'node:path';

const R = process.argv[2];
const runs = fs.readFileSync(path.join(R, 'map.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const key = JSON.parse(fs.readFileSync(path.join(R, 'blind-key.json'), 'utf8'));
const byId = Object.fromEntries(Object.entries(key).map(([k, id]) => [id, k.split('/')[1]]));
const judge = t => JSON.parse(fs.readFileSync(path.join(R, `judge-${t}.json`), 'utf8'));
const recheck = t => { const p = path.join(R, `judge-${t}-recheck.json`); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; };
const J = { t1: judge('t1'), t2: judge('t2') }, J2 = { t1: recheck('t1'), t2: recheck('t2') };
const audit = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(R, 'audit.json'), 'utf8')).map(a => [a.id, a]));
const median = xs => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

const rows = runs.map(r => {
  const p = JSON.parse(fs.readFileSync(path.join(R, `probe-${r.id}.json`), 'utf8'));
  const label = byId[r.id], j = J[r.task][label].score, j2 = J2[r.task]?.[label]?.score ?? null;
  return { ...r, label, probe: p.probe, judge: j, judgeRecheck: j2, total: Math.round((p.probe + j) * 10) / 10, pts: p.pts, notes: p.notes, reason: J[r.task][label].reason, audit: audit[r.id] };
});
const conds = ['A', 'B', 'C'];
const S = {};
for (const c of conds) {
  const reps = [...new Set(rows.filter(r => r.cond === c).map(r => r.rep))].sort();
  const per = reps.map(rep => {
    const t1 = rows.find(r => r.cond === c && r.rep === rep && r.task === 't1'), t2 = rows.find(r => r.cond === c && r.rep === rep && r.task === 't2');
    return { rep, t1: t1.total, t2: t2.total, s: Math.round((t1.total + t2.total) * 10) / 10 };
  });
  S[c] = { per, M: median(per.map(x => x.s)), Mt1: median(per.map(x => x.t1)), Mt2: median(per.map(x => x.t2)) };
}
// Pre-registered rule.
let adopted = 'C'; const steps = [];
if (S.B.M >= S.C.M + 2) { adopted = 'B'; steps.push(`M(B)=${S.B.M} >= M(C)+2=${S.C.M + 2}: adopt B`); } else steps.push(`M(B)=${S.B.M} < M(C)+2=${S.C.M + 2}: B rejected`);
if (S.A.M >= S[adopted].M + 2) { steps.push(`M(A)=${S.A.M} >= M(${adopted})+2=${S[adopted].M + 2}: adopt A`); adopted = 'A'; } else steps.push(`M(A)=${S.A.M} < M(${adopted})+2=${S[adopted].M + 2}: A rejected`);

fs.writeFileSync(path.join(R, 'scorecard.json'), JSON.stringify({ S, adopted, steps, rows }, null, 1));
const md = [];
md.push('| cond | rep | T1 probe | T1 judge | T2 probe | T2 judge | S (0-30) |', '|---|---|---|---|---|---|---|');
for (const c of conds) for (const x of S[c].per) {
  const t1 = rows.find(r => r.cond === c && r.rep === x.rep && r.task === 't1'), t2 = rows.find(r => r.cond === c && r.rep === x.rep && r.task === 't2');
  md.push(`| ${c} | ${x.rep} | ${t1.probe} | ${t1.judge} | ${t2.probe} | ${t2.judge} | ${x.s} |`);
}
md.push('', '| cond | median S | median T1 | median T2 |', '|---|---|---|---|', ...conds.map(c => `| ${c} | ${S[c].M} | ${S[c].Mt1} | ${S[c].Mt2} |`), '', ...steps.map(s => `- ${s}`), `- **Adopted: ${adopted}**`);
fs.writeFileSync(path.join(R, 'scorecard.md'), md.join('\n') + '\n');
console.log(md.join('\n'));
