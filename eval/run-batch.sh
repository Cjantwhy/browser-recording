#!/usr/bin/env bash
# run-batch.sh <rep> [tasks...]  → runs A/B/C × tasks for one replicate index concurrently, waits for all.
# Mapping (id → condition) goes to results/map.jsonl, outside the replicates.
set -uo pipefail
REP="$1"; shift; TASKS="${*:-t1 t2}"
EVAL="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HOME/.cache/brw"; mkdir -p "$ROOT" "$EVAL/results"
GUARD="$ROOT/guard.json"; sed "s#__GUARD__#$EVAL/guard.mjs#" "$EVAL/guard-settings.template.json" > "$GUARD"
ALLOW=(Read Glob Grep Edit Write MultiEdit Skill TodoWrite
  "Bash(node:*)" "Bash(npm:*)" "Bash(git:*)" "Bash(ls:*)" "Bash(cat:*)" "Bash(head:*)" "Bash(tail:*)" "Bash(wc:*)"
  "Bash(find:*)" "Bash(grep:*)" "Bash(rg:*)" "Bash(sed:*)" "Bash(diff:*)" "Bash(echo:*)" "Bash(pwd)" "Bash(cd:*)"
  "Bash(mkdir:*)" "Bash(jq:*)" "Bash(python3:*)" "Bash(timeout:*)" "Bash(cp:*)" "Bash(mv:*)" "Bash(rm:*)" "Bash(test:*)" "Bash(which:*)")
pids=()
for COND in A B C; do for T in $TASKS; do
  ID="$(openssl rand -hex 4)"; PARENT="$ROOT/$ID"; mkdir -p "$PARENT"
  DIR="$("$EVAL/make-replicate.sh" "$COND" "$PARENT")"
  echo "{\"id\":\"$ID\",\"cond\":\"$COND\",\"task\":\"$T\",\"rep\":$REP,\"dir\":\"$DIR\"}" >> "$EVAL/results/map.jsonl"
  ( cd "$DIR" && BR_EVAL_GUARD_LOG="$PARENT/guard.log" timeout 1500 claude -p "$(cat "$EVAL/tasks/$T.md")" \
      --model claude-sonnet-5-5 --setting-sources project,local --strict-mcp-config --settings "$GUARD" \
      --permission-mode dontAsk --allowedTools "${ALLOW[@]}" --max-budget-usd 5 --no-session-persistence \
      --output-format stream-json --verbose > "$PARENT/transcript.jsonl" 2> "$PARENT/stderr.log"
    echo "$?" > "$PARENT/exit" ) &
  pids+=($!); echo "started $ID $COND $T r$REP"
done; done
wait "${pids[@]}"; echo "batch r$REP done"
