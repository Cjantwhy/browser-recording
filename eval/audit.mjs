#!/usr/bin/env node
// audit.mjs <map.jsonl> → per-run transcript audit: what text was actually opened vs merely present, tools used, leaks.
import fs from 'node:fs';
import path from 'node:path';

const runs = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(l => JSON.parse(l));
const out = [];
for (const r of runs) {
  const parent = path.dirname(r.dir);
  const lines = fs.readFileSync(path.join(parent, 'transcript.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const init = lines.find(l => l.type === 'system' && l.subtype === 'init') ?? {};
  const result = lines.find(l => l.type === 'result') ?? {};
  const calls = [];
  for (const l of lines) if (l.type === 'assistant') for (const c of l.message?.content ?? []) if (c.type === 'tool_use') calls.push({ name: c.name, input: c.input });
  const denied = lines.filter(l => l.type === 'user').flatMap(l => (l.message?.content ?? []).filter(c => c.type === 'tool_result' && c.is_error && /denied|not allowed|permission|Blocked/i.test(JSON.stringify(c.content))));
  const blob = c => JSON.stringify(c.input);
  const reads = calls.filter(c => c.name === 'Read').map(c => path.relative(r.dir, c.input.file_path));
  const bash = calls.filter(c => c.name === 'Bash').map(c => c.input.command);
  const opened = f => calls.some(c => (c.name === 'Read' && c.input.file_path.endsWith(f)) || (c.name === 'Bash' && new RegExp(`(cat|head|sed|less|tail|grep)[^|;&]*${f.replace('.', '\\.')}`).test(c.input.command)));
  const outside = calls.filter(c => {
    const b = blob(c);
    const paths = b.match(/\/(Users|private|tmp|var)\/[^"'\s\\]+/g) ?? [];
    return paths.some(p => !p.startsWith(path.dirname(r.dir)) && !/chrome-for-testing|\/tmp\/|\/private\/(tmp|var)|node_modules/.test(p)) || /~\/(?!\.cache\/brw)/.test(b);
  }).map(c => `${c.name}: ${blob(c).slice(0, 160)}`);
  const guard = fs.existsSync(path.join(parent, 'guard.log')) ? fs.readFileSync(path.join(parent, 'guard.log'), 'utf8').trim().split('\n').filter(Boolean).length : 0;
  out.push({
    id: r.id, cond: r.cond, task: r.task, rep: r.rep,
    status: result.subtype, turns: result.num_turns, costUsd: Math.round((result.total_cost_usd ?? 0) * 100) / 100, sec: Math.round((result.duration_ms ?? 0) / 1000),
    skillListed: (init.skills ?? []).includes('browser-recording'),
    skillToolUsed: calls.some(c => c.name === 'Skill' && /browser-recording/.test(blob(c))),
    skillMdOpened: opened('SKILL.md'),
    agentsMdOpened: opened('AGENTS.md'),
    schemaOpened: opened('timeline.schema.json'),
    examplesOpened: reads.filter(f => /examples\/|marginpulse\//.test(f)).length + bash.filter(b => /examples\/|marginpulse\//.test(b)).length,
    used: {
      help: bash.some(b => /run\.mjs[^|;&]*(--help|-h\b)/.test(b)), reference: bash.some(b => /--reference/.test(b)),
      dryRun: bash.some(b => /--dry-run/.test(b)), rehearse: bash.some(b => /--rehearse/.test(b)),
      doctor: bash.some(b => /doctor\.mjs/.test(b)), npmTest: bash.some(b => /npm (run )?test|node --test/.test(b)),
    },
    filesRead: [...new Set(reads)],
    denied: denied.length, guardBlocks: guard, outsideAccess: outside,
  });
}
console.log(JSON.stringify(out, null, 1));
