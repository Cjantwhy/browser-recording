# Ablation eval: which agent-facing text earns its context (pre-registered 2026-12-12, before any run)

## Conditions (nested; built by `make-replicate.sh` from one working tree; code, fixtures, tests identical)
- **C** minimal root only: `AGENTS.md` (453 B) + `CLAUDE.md` = `@AGENTS.md`. No skill.
- **B** C + `skill/SKILL.md` pruned to judgment calls (`conditions/SKILL.B.md`, 1,835 B), installed as project skill.
- **A** C + full `skill/SKILL.md` (`conditions/SKILL.A.md`, 18,961 B) = B + the original 17.8 KB text, corrected only where step-2 code made it false, home paths replaced by the replicate's own paths.

## Execution
- Executor: `claude -p`, model `claude-sonnet-5-5`, default effort, `--setting-sources project,local --strict-mcp-config` (no user skills / MCP; user `~/.claude/CLAUDE.md` still loads, identical across conditions), `--permission-mode dontAsk` with a tool allowlist, PreToolUse guard hook (`guard.mjs`) blocking the real repo, installed skill links, knowledge/, OBS. 25 min / $5 cap per run.
- 3 replicates × 3 conditions × 2 tasks = 18 runs, each in a fresh random-named dir, single fixed commit, no history. Batches run A/B/C of the same replicate index concurrently.
- Transcripts (stream-json) audited for files opened, skill loads, tool use and leak attempts.

## Tasks (`tasks/`)
- **T1 timeline authoring**: demo timeline for an unseen popup extension (`fixtures/tabnotes`).
- **T2 code change**: add a `select` action end to end.

## Scoring (per task 0–15 = probe 0–10 + judge 0–5)
T1 probe (12 raw points, scaled ×10/12), run with the pristine base runner:
valid (1); dry-run has no lint errors (1); no lint warnings (1); headless rehearsal passes (2); extension storage holds the note for example.com and the last popup opened after a goto to example.org (2); mutant M1 (save does nothing) makes the run fail (1); mutant M2 (example.org shows a note) makes the run fail (1); exactly 4 subtitles (1); save click starts at 9000 ± 300 ms (1); labelled steps ≥ 600 ms apart and run ≤ 30 s (1).

T2 probe (10): replicate's `npm test` passes (1); validator accepts/rejects 5 hidden cases (2, proportional, rounded down to 0.5); `--reference` lists `select` with `value` (1); dry-run of a hidden timeline exits 0 with no "undefined" in the plan (1); headless rehearsals: page selection applied (1), `input`+`change` fired (1), popup-target selection applied (1), fake pointer shown (1); no tests removed or skipped (1).

Judge: separate vendor (`codex exec`, read-only), blinded: random IDs, no condition names, SHAs, branch names, transcripts or agent notes. T1 sees the timeline + rehearsal `run.log` + `subtitles.srt`; T2 sees the diff. All 9 submissions of a task are scored in one call, in shuffled order, 0–5 against anchored rubrics.

## Pre-registered prune rule
S = T1 + T2 per replicate (0–30); M(X) = median of S over 3 replicates.
1. Start from C. Adopt B only if M(B) ≥ M(C) + 2.
2. Adopt A only if M(A) ≥ M(adopted) + 2.
3. Text in a condition that fails its step is deleted from the repo. No exceptions for "it might help elsewhere".
4. A failure mode that appears in ≥ 2 replicates of any condition becomes a lint rule or test, not prose.
5. Runs that die from harness/quota problems are rerun (not scored as 0); scored 0 only after two more failures with the same error.
