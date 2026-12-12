#!/usr/bin/env bash
# Record the MarginPulse side-panel demo (extension from ~/Projects/upwork-ai-validation case 01).
# Serves the mock storefront on 127.0.0.1:8790 (8765 is taken by other projects) for the duration of the run.
# Extra args go to run.mjs, e.g. --rehearse or --dry-run.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
CASE="$HOME/Projects/upwork-ai-validation/cases/01-ecommerce-profit-calc-ext/src"
[ -d "$CASE/mock-storefront" ] || { echo "missing $CASE (clone upwork-ai-validation first)"; exit 2; }
python3 -m http.server 8790 --bind 127.0.0.1 --directory "$CASE/mock-storefront" >/dev/null 2>&1 &
SRV=$!; trap 'kill $SRV 2>/dev/null' EXIT
for _ in $(seq 50); do curl -s -o /dev/null http://127.0.0.1:8790/ && break; sleep 0.1; done
node "$HERE/../skill/scripts/run.mjs" "$HERE/demo.json" "$@"
