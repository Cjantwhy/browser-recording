---
name: browser-recording
description: Drive a Chromium browser (Chrome for Testing) from a JSON timeline with Puppeteer while OBS records the real screen — browser UI, toolbar, extension popups and side panels included — and produce an MP4 with chapters, a timestamped log and SRT subtitles. Use when the user asks to "按脚本操作浏览器并录屏", "录制插件演示", record a browser/extension demo, make a scripted screen recording of a web flow, or capture an extension popup on video. Also covers installing and repairing the environment (OBS, obs-websocket, Chrome for Testing, cliclick, macOS permissions).
---

Run `node scripts/run.mjs --help` from this folder: workflow, options, outputs. `--reference` lists the timeline actions; `node scripts/doctor.mjs` checks the environment and prints fixes.
