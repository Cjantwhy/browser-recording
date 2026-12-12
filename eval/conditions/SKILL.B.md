---
name: browser-recording
description: Drive a Chromium browser (Chrome for Testing) from a JSON timeline with Puppeteer while OBS records the real screen — browser UI, toolbar, extension popups and side panels included — and produce an MP4 with chapters, a timestamped log and SRT subtitles. Use when the user asks to "按脚本操作浏览器并录屏", "录制插件演示", record a browser/extension demo, make a scripted screen recording of a web flow, or capture an extension popup on video. Also covers installing and repairing the environment (OBS, obs-websocket, Chrome for Testing, cliclick, macOS permissions).
---

# browser-recording

Run everything from this skill's folder.

1. `node scripts/doctor.mjs` checks the environment and prints a fix for each problem. On a new machine run `bash scripts/setup.sh` first, then grant the macOS permissions doctor names: no script can grant them.
2. `node scripts/run.mjs --reference` lists every action, key and config option. Start from `examples/demo.json` (popup) or `../marginpulse/demo.json` (side panel).
3. `node scripts/run.mjs <timeline> --dry-run` lints it. `--rehearse` runs it in the browser without recording; repeat until it passes. Then record with no flag. `--help` covers options, output files and exit codes.

Judgment the checks cannot make:
- Label only the steps a viewer should notice: labels become the subtitles and chapters. Pace visible actions with `delay` (800–1500 ms). Use `at` only to sync with narration.
- After each key action, `waitFor` its visible outcome, so a broken demo fails instead of recording silently.
- Use `osClick`/`osKey` only for browser UI that CDP cannot reach (toolbar, bookmark bubble, menus). They move the user's real mouse and keyboard.
- A recording takes over the screen for the whole timeline. Rehearse first.
