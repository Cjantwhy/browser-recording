#!/usr/bin/env bash
# Probe every finished run in results/map.jsonl that has no probe result yet.
cd "$(dirname "$0")"; BASE="$HOME/.cache/brw/base/browser-recording"
while read -r line; do
  id=$(jq -r .id <<<"$line"); t=$(jq -r .task <<<"$line"); dir=$(jq -r .dir <<<"$line")
  [ -f "results/probe-$id.json" ] && continue; [ -f "$(dirname "$dir")/exit" ] || continue
  node "probe-$t.mjs" "$dir" "$BASE" > "results/probe-$id.json.tmp" && mv "results/probe-$id.json.tmp" "results/probe-$id.json" && echo "probed $id $t"
done < results/map.jsonl
