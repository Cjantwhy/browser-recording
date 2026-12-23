# browser-recording

Turn a JSON script into a screen recording of a real Chrome session, browser toolbar and extension popups included. Puppeteer drives Chrome for Testing step by step while OBS records the window. Each run produces an MP4 with chapters, subtitles taken from the step labels, and a timestamped log.

## Status (2026-12-23)

Recording works (last real run 2026-12-12) and `npm test` passes. Broken: the `marginpulse/record.sh` demo needs `~/Projects/upwork-ai-validation`, missing on the author's machine. Nothing runs on a schedule. No next step is recorded.

![A recorded run: example.com opens, scrolls, the extension popup opens and its button is clicked](docs/demo.gif)

*`skill/examples/demo.json`, recorded with this tool.*

## Why OBS

Chrome's own screen capture only sees the page. It can't see the toolbar, extension popups or side panels, which are usually what an extension demo is about. So Puppeteer only controls the browser, and OBS records what is actually on screen.

## Requirements

- macOS, with Homebrew and Node 24 or newer
- Two permissions that macOS won't let a script grant: Screen Recording for OBS, and Accessibility for your terminal (only for timelines that click or type outside the page)

## Quick start

```bash
bash skill/scripts/setup.sh     # OBS, Chrome for Testing, cliclick, ffmpeg; writes skill/.env
node skill/scripts/doctor.mjs   # checks permissions and settings, prints a fix for each problem
cd skill
node scripts/run.mjs examples/demo.json --rehearse   # headless run, no recording
node scripts/run.mjs examples/demo.json              # record
```

Each run writes a folder, by default under `~/Movies/agent-recordings`, with `recording.mp4`, `subtitles.srt`, `run.log`, `run.json` and screenshots. Recording refuses a timeline that hasn't passed `--rehearse` since it last changed.

The browser records behind your other windows. Steps that need the screen (extension popups, real mouse and keyboard) take it from that step to the end; if you're at the Mac, the run asks first (`--screen-ok`). Recordings queue, one at a time; headless rehearsals run in parallel.

## A timeline

```json
{
  "config": { "extension": "./test-extension" },
  "steps": [
    { "action": "goto", "url": "https://example.com", "at": 1000, "label": "Open example.com" },
    { "action": "openPopup", "delay": 1000, "label": "Open the extension popup" },
    { "action": "popupClick", "selector": "#btn", "delay": 1200, "label": "Click the button" },
    { "action": "waitFor", "target": "popup", "selector": "body.done" }
  ]
}
```

Steps run in order. A `label` becomes a chapter and a subtitle; `waitFor` makes a broken demo fail instead of recording quietly. All actions and options: `node scripts/run.mjs --reference`. All flags: `--help`.

## As an agent skill

`skill/` is a Claude Code skill. Link it into your agent's skills folder, for example `ln -s "$PWD/skill" ~/.claude/skills/browser-recording`. Agents start from `--help`; repo rules for agents are in `AGENTS.md`.

## Why the docs are this short

Rules for agents live in code: a timeline linter (`skill/scripts/lint.mjs`), the environment doctor, and tests. In a blinded eval, agents did as well without the old 18 KB skill text as with it. Details in `eval/RESULTS.md`; open `eval/changes.html` locally for the visual version.

## Development

`cd skill && npm test`. GitHub Actions runs it on every push; `git config core.hooksPath .githooks` also runs it before each commit.
