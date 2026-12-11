# MarginPulse recording (browser-recording skill)

Records the side-panel extension from `upwork-ai-validation/cases/01-ecommerce-profit-calc-ext` in real Chrome.
The mock storefront is a local page; start it yourself before recording (port 8790 avoids the 8765 conflict):

```bash
python3 -m http.server 8790 --bind 127.0.0.1 \
  --directory ~/Projects/upwork-ai-validation/cases/01-ecommerce-profit-calc-ext/src/mock-storefront &
node ~/.claude/skills/browser-recording/scripts/run.mjs ~/Projects/browser-recording/marginpulse/demo.json
kill %1
```
