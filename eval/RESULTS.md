# Ablation results (2026-12-12)

Protocol: [PROTOCOL.md](PROTOCOL.md). Raw data: `results/` (scorecard.json, audit.json, probe-*.json, judge-*.json; `blind-key.json` maps judge labels to runs).

## Scorecard (S = T1 + T2, each probe 0–10 + judge 0–5)

| cond | text | rep 1 | rep 2 | rep 3 | **median S** | median T1 | median T2 |
|---|---|---|---|---|---|---|---|
| A | root + full SKILL.md (18,961 B) | 28 | 27.2 | 26.2 | **27.2** | 12.2 | 14 |
| B | root + pruned SKILL.md (1,835 B) | 27 | 28 | 15.5 | **27** | 14 | 13 |
| C | root AGENTS.md only (464 B) | 28 | 27 | 26 | **27** | 13 | 14 |

Rule: M(B)=27 < M(C)+2 → B rejected; M(A)=27.2 < M(C)+2 → A rejected. **Adopted C.** Holds under the second judge pass (27.2 / 27 / 27) and on probe scores alone (A 19.2, B 19, C 20). Judge passes agreed exactly on 13/18, never more than 1 point apart.

## What the transcripts show (audit.json)
- SKILL.md body reached context in 5/6 A runs and 4/6 B runs (Skill tool in every T1 run, Read in some T2 runs). No leak: 0 guard blocks, 0 accesses outside the replicate. One C agent tried `cat skill/SKILL.md` (no such file).
- Nobody ran `--rehearse` in T1, under any condition, including B, whose text says "repeat until it passes". C agents found the tool via `--help` (3/3) and `--reference` (2/3).
- The schema was opened in 17/18 runs: the structured source got used whatever the prose said.
- Cost the same across conditions: $1.02 / $1.11 / $1.03 per 6 runs; median 40–46 s per run.

## Where the extra text hurt or helped
- Helped: no measurable gain. A's best T2 judge scores (4, 5, 4) came with every A agent also editing SKILL.md to document `select`. Long prose generates maintenance work the other conditions never did.
- Hurt: A's two T1 deductions were ignoring a lint warning (fast pacing) and adding a fifth subtitle. Both rules sat in the 19 KB text and were still missed. B's one failure (2.5/10): `waitFor h1` written from memory for example.com, which no longer has an `<h1>`. The timeline was never run.

## Failure modes turned into code (not prose)
- Never rehearsed (9/9 T1 runs): recording now refuses a timeline + extension fingerprint that has not passed `--rehearse` (`--skip-rehearsal-check` overrides), and `--dry-run` reports the rehearsal status. Test: `rehearse.test.mjs`.
- Seen once only (below rule 4's ≥ 2 threshold, so no new rule): ignored a lint warning, an extra subtitle, a T2 change that left a failing test (blocked at commit time by the pre-commit hook).

## Limitations
- Executor was Sonnet 5.5 only; 3 replicates; 2 tasks. Both tasks ran inside the repo, so they can't measure the skill frontmatter's job of routing agents here from other projects. The frontmatter is kept for that reason.
- Judge was Gemini (`agy`, gemini-4-neon-high), not codex as pre-registered: codex hit its usage limit. Still a separate vendor.
- `~/.claude/CLAUDE.md` (RTK note) loaded in every condition; one agent tried `rtk`. Each run hit about one dontAsk denial on a compound shell command and recovered. Both identical across conditions.
- Three A diffs touched SKILL.md, which hints to the judge that docs existed (not which condition).
- A first pilot batch was discarded unexamined: the repo test assumed SKILL.md existed, which broke `npm test` in C only.
