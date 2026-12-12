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

## Reference notes

Control and recording are separate, because CDP screencast cannot see browser chrome or extension popups:

- **Control**: Puppeteer over CDP (`pipe: true`) runs the timeline. Extension popups are opened by calling `chrome.action.openPopup()` in the extension's service worker; side panels (and popups of extensions without a worker) by CDP `Extensions.triggerAction`, the same as clicking the toolbar icon. Puppeteer then attaches to the popup / side panel page. Browser UI CDP cannot reach is driven at OS level: `osClick` via `cliclick`, `osKey` via native CGEvents (JXA). Before each OS-level step the browser is activated so its windows sit above every other app.
- **Recording**: OBS Studio, scene `chrome` holding a *macOS Screen Capture → application capture* of Chrome for Testing, controlled through obs-websocket v5. Every step adds a recording chapter.

Skill folder: `{{SKILL_DIR}}/` (`SKILL_DIR` below).

Installed for several agents as symlinks to this one folder: Claude Code `~/.claude/skills/browser-recording`, Antigravity editor `~/.gemini/config/skills/browser-recording`, Antigravity CLI `~/.gemini/antigravity-cli/skills/browser-recording`. Edit the real folder (`{{SKILL_DIR}}`) only.

**Running from Antigravity / agy:** do not run inside agy's sandbox (`--sandbox`): it blocks loopback networking, so the OBS websocket (127.0.0.1:4455) and any localhost demo page are unreachable. `osClick`/`osKey` need Accessibility for the app that actually runs the command (the Antigravity app for its built-in terminal, or the terminal app running `agy`).

## Run it

```bash
cd {{SKILL_DIR}}
node scripts/run.mjs examples/demo.json                 # the smoke test
node scripts/run.mjs path/to/timeline.json --extension path/to/unpacked-ext
node scripts/run.mjs path/to/timeline.json --dry-run    # validate + print the schedule, launch nothing
node scripts/stop-recording.mjs                          # emergency: stop an OBS recording left running
```

Options: `--extension <dir>` (repeatable), `--chrome <path>`, `--out <dir>`, `--window-size W,H`, `--window-position X,Y`, `--fake-cursor` / `--no-fake-cursor`, `--obs-url`, `--obs-password`. Precedence: CLI flag > timeline `config` > `.env`.

What a run does, in order:
1. Connects to OBS; if OBS is not running it launches it (`--profile agent-rec --collection agent-rec --scene chrome --minimize-to-tray --disable-shutdown-check`) and waits for the websocket. Refuses to start if OBS is already recording. Switches to the agent-rec profile/collection if needed and switches back at the end.
2. Launches Chrome for Testing: headed, `pipe: true`, throwaway profile (translate off), `--load-extension`, window at `WINDOW_POSITION` / `WINDOW_SIZE`.
3. **Recreates the OBS capture source** so it sees the new browser process, then checks the OBS frame is not empty (fails fast otherwise — see Troubleshooting).
4. `StartRecord`, and waits for `RecordStateChanged = OBS_WEBSOCKET_OUTPUT_STARTED`. Time 0 of the timeline is that moment.
5. Runs the steps. Each step: `CreateRecordChapter` (errors ignored), log line, subtitle entry.
6. `StopRecord`, moves the video into the run folder. On any error, Ctrl-C or SIGTERM: stop recording first, then close the browser, then exit non-zero.

Output: `OUTPUT_ROOT/run-YYYYMMDD-HHMMSS/` containing `recording.mp4`, `run.log` (`[+mm:ss.mmm]` relative to recording start), `subtitles.srt`, `run.json` (status, per-step start/end ms, error), `screenshots/` (from `screenshot` steps, plus `failure-*.png` on error).

Exit codes: 0 ok, 1 step/setup failed (video still saved if recording had started), 2 bad timeline/config, 130 interrupted.

## Timeline JSON

Schema: `scripts/timeline.schema.json` (reference it with `"$schema"` for editor checking). Examples: `examples/demo.json`, `examples/os-actions.json`, `examples/selftest-failure.json`.

```json
{
  "$schema": "../scripts/timeline.schema.json",
  "title": "Demo",
  "config": { "extension": "./my-extension", "fakeCursor": true },
  "steps": [
    { "action": "goto", "url": "https://example.com", "at": 1000, "label": "Open the site" },
    { "action": "openPopup", "delay": 1000, "label": "Open the extension" },
    { "action": "popupClick", "selector": "#btn", "delay": 1200, "label": "Click the button" },
    { "action": "mark", "label": "Done", "delay": 1500 }
  ]
}
```

**Timing** — each step may set *one* of:
- `at`: start at this many ms after recording started (absolute). If the previous step overran, it starts immediately and the log notes how late it was.
- `delay`: start this many ms after the previous step *finished*.
- neither: `config.defaultDelay` (500) after the previous step; step 1 uses `config.leadMs` (1000).

**Common step keys**: `action`, `at` | `delay`, `label` (chapter name + subtitle text), `timeout` (ms, default `config.stepTimeout` 30000).

| action | keys | notes |
|---|---|---|
| `wait` | `ms` | sleep |
| `goto` | `url`, `waitUntil?` (`load`) | main tab |
| `click` | `selector`, `target?` (`page`\|`popup`\|`sidepanel`), `button?`, `double?` | CDP click at element centre; fake pointer glides there first |
| `type` | `selector`, `text`, `clear?`, `charDelay?` (70), `pressEnter?`, `target?` | clicks the field, then types |
| `scroll` | `y?`, `x?` (px by) or `selector?` (into view), `smooth?` (true), `duration?` (800), `target?` | |
| `openPopup` | `extension?` (index into config.extension, default 0) | needs a `background.service_worker` in the extension |
| `popupClick` / `popupType` | as `click` / `type` | act inside the open popup |
| `openSidePanel` | `extension?` | triggers the toolbar action; the extension must open its panel on action click (`chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`) and declare `side_panel.default_path` |
| `panelClick` / `panelType` | as `click` / `type` | act inside the open side panel (same as `target: "sidepanel"`) |
| `osClick` | `x`, `y` (global screen **points**), `button?` (`left`\|`right`), `double?`, `easing?` (30; 0 = jump) | real mouse via cliclick; needs Accessibility. Browser is activated first |
| `osKey` | `keys`: `"cmd+shift+t"` or `["cmd+l", "esc"]` | native CGEvents (US key codes); modifiers cmd/ctrl/alt(option)/shift/fn; keys: a–z, 0–9, US punctuation, esc, return, enter, tab, space, delete(backspace), fwd-delete, arrow-up/down/left/right (up…), home, end, page-up, page-down, f1–f16. Not for typing text — use `type`. Needs Accessibility. Browser is activated first |
| `screenshot` | `name?`, `fullPage?`, `target?` | CDP screenshot of page content only (no browser UI) into `screenshots/` |
| `mark` | `label` (required) | chapter + subtitle only |
| `waitFor` | `selector`, `hidden?`, `target?` | wait for element to appear / disappear |
| `extensionEval` | `expression`, `extension?` | JS run in the extension service worker (may return a promise); result is logged |

**config** keys: `extension` (string or list, relative to the timeline file), `fakeCursor` (true), `showSystemCursor` (default: true only if the timeline has `osClick`), `windowSize` `"W,H"`, `windowPosition` `"X,Y"`, `defaultDelay`, `leadMs`, `tailMs` (1500, idle time recorded after the last step), `cursorMoveMs` (450), `typeDelay`, `stepTimeout`.

Subtitles: if any step has a `label`, only labelled steps get subtitles; otherwise every non-`wait` step does. Each subtitle lasts until the next begins. Chapters are added for every step.

### Writing a good timeline
- Use `label` on the steps the viewer should notice; leave bookkeeping steps (`waitFor`, `screenshot`) unlabelled.
- Use `delay` for pacing between visible actions (800–1500 ms reads well); use `at` only to sync with narration.
- The popup closes as soon as it loses focus: any `osClick` outside it, `osKey` that focuses another UI, or `goto` closes it. Run `openPopup` again afterwards.
- `osClick` coordinates are screen points. Convert from a frame of the recording: `point = videoPixel × (screen width in points / 1920)`; with the default 1280×720-pt window at 0,0, divide video pixels by 1.5.
- Side panels: use `openSidePanel`. `chrome.sidePanel.open()` needs a user gesture, so it cannot be called from `extensionEval`; if the extension does not open its panel on action click, open it from a popup button with `popupClick` (a click inside the popup counts as a gesture) or `osClick` whatever control opens it.
- Each surface (page, popup, side panel) has its own fake pointer; the ones you are not acting on are hidden.
- Verify outcomes inside the timeline with `waitFor` (e.g. a result class) right after the action, so a broken demo fails instead of recording silently.

Real-world reference: `{{REPO}}/marginpulse/demo.json` drives a side-panel extension (content script on a local mock storefront served by `marginpulse/record.sh` → side panel sync → typed inputs → verdict checks → copy button), 16 steps, ~29 s.

## Environment setup

Everything below is automated by `scripts/setup.sh`, which is idempotent: it skips anything already installed, never overwrites an existing OBS profile, scene collection, websocket password or `.env`, and backs up `~/Library/Application Support/obs-studio/` to `obs-studio.backup-<timestamp>` before writing to it. If OBS config needs writing it refuses while OBS is running (OBS rewrites its config on exit). `UPDATE_CHROME=1 bash scripts/setup.sh` fetches a newer Chrome for Testing (then update `CHROME_PATH` in `.env`).

```bash
bash {{SKILL_DIR}}/scripts/setup.sh
```

What it sets up:
1. Homebrew: `node`, `cliclick`, `ffmpeg`, cask `obs`.
2. Chrome for Testing via `npx @puppeteer/browsers install chrome@stable --path ~/.cache/chrome-for-testing` (branded Chrome ignores `--load-extension`; CfT does not). Bundle id `com.google.chrome.for.testing`.
3. `npm install` in the skill folder (`puppeteer-core`, `obs-websocket-js`).
4. OBS config files (`~/Library/Application Support/obs-studio/`):
   - `user.ini`: `FirstRun=true` (skips the auto-config wizard), default profile/collection agent-rec — only if the file is absent.
   - `plugin_config/obs-websocket/config.json`: server enabled, port 4455, random password — only if absent; otherwise its password is reused.
   - `basic/profiles/agent-rec/basic.ini`: canvas and output 1920×1080, 30 fps, Simple output, `RecFormat2=hybrid_mp4`, `RecEncoder=apple_h264`, `FilePath=~/Movies/agent-recordings`.
   - `basic/scenes/agent-rec.json`: scene `chrome` with one `screen_capture` source (`type: 2` = application, `application: com.google.chrome.for.testing`, main display UUID), scaled to fit 1920×1080 (`bounds_type` 2).
5. `.env` in the skill folder (mode 600): `OBS_WS_URL`, `OBS_WS_PASSWORD`, `OBS_APP`, `OBS_PROFILE`, `OBS_COLLECTION`, `OBS_SCENE`, `CHROME_PATH`, `WINDOW_SIZE` (main display's logical size, capped at 1920×1080), `WINDOW_POSITION`, `EXTENSION_PATH` (comma-separated), `OUTPUT_ROOT`, `FAKE_CURSOR`, `SHOW_SYSTEM_CURSOR`. Never put the password in code or timelines.

Manual steps (macOS will not let a script grant these). System Settings → Privacy & Security (隐私与安全性). Pane names change between macOS versions; on macOS 27 "Accessibility" (辅助功能) is renamed **Device Control and Data Access / 设备控制和数据访问** (it is still the `TCCServiceAccessibility` permission). If an app is not listed, add it with the + button:
- **Screen & System Audio Recording (zh: 录屏与系统录音) → OBS** on. Without it the recording is black. OBS 30+ also shows its own permission window at first launch; the websocket does not answer until that window is dismissed.
- **Accessibility (macOS 27: "Device Control and Data Access" / 设备控制和数据访问) → the terminal app that runs the script** (e.g. Ghostty, Terminal, iTerm) on — only needed for `osClick`/`osKey` (cliclick and osascript inherit it from the terminal). run.mjs checks it before starting when the timeline has OS steps. The terminal itself needs no screen-recording permission.
- After granting, fully quit and reopen the app (OBS, and the terminal for Accessibility).
- Check: `swift -e 'import ApplicationServices; print(AXIsProcessTrusted())'` from the terminal prints `true` once Accessibility works; `scripts/obs-check.mjs` prints the OBS settings as OBS actually loaded them.

Recommended for clean frames (System Settings, manual): **Desktop & Dock → "Automatically hide and show the Dock"** on (otherwise the Dock strip at the bottom records as black — application capture only draws the browser's windows), and **Menu Bar → "Automatically hide and show the menu bar" = Always** (otherwise the macOS menu bar is in every frame). With both, a window at `0,0` sized to the display's point size fills the whole frame. Check: `swift -e 'import AppKit; print(NSScreen.main!.visibleFrame)'` should equal the full screen size. With the menu bar hidden, keep `osClick` away from the top ~5 pt (it reveals the menu bar).

Window size: `--window-size` is in screen **points**. On a scaled display (e.g. 2560×1440 px shown "looks like 1280×720") a 1920×1080 window does not fit; use the display's point size (setup.sh does). OBS scales the capture to 1080p either way.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `capture ... is still empty` before recording, or a video with only the menu bar | OBS's application capture snapshots the running-app list when the source is created; run.mjs recreates the source after launching the browser to work around it. If it still fails: OBS lacks Screen Recording permission (check `~/Library/Application Support/obs-studio/logs/`, line `Permission for screen capture`), or the browser window is on another display/Space. |
| `could not reach OBS websocket` | OBS is stuck on its permission window, or websocket is disabled (OBS → Tools → WebSocket Server Settings). |
| `rejected the password` | `.env` OBS_WS_PASSWORD differs from OBS's; copy it from WebSocket Server Settings → Show Connect Info. |
| `OBS is already recording` | A previous run was killed hard. `node scripts/stop-recording.mjs`. |
| `chrome.action.openPopup() failed` | The browser window must be focused and not minimized; the extension needs an `action` with `default_popup` and a service worker. Don't open a popup while another browser dialog is up. |
| `no open extension popup` | The popup lost focus and closed (see "Writing a good timeline"). |
| `side panel did not appear` | The extension does not open its panel on action click; see `openSidePanel`. `Extensions.triggerAction` is experimental CDP — if Chrome changes it, fall back to `osClick` on the toolbar icon. |
| `need Accessibility` at start / cliclick: Accessibility privileges not enabled | Grant Accessibility (macOS 27: "Device Control and Data Access" / 设备控制和数据访问) to the terminal app and restart it. |
| `osClick` lands in another app / the video shows nothing happening | Another app's window (e.g. System Settings) overlaps the browser on screen. Application capture hides it from the video, but it still receives real clicks. run.mjs activates the browser before every OS step to raise it; if it still happens, move or close the other window. |
| `osKey` Esc etc. ignored by Chrome bubbles | Was the case with cliclick `kp:` (cliclick 5.1, macOS 27), which is why osKey uses CGEvents. |
| Two pointers in the video | Fake pointer (CDP clicks) plus the real one. The real one is hidden unless the timeline has `osClick`; force with `config.showSystemCursor`. |
| Translate / "save password" bubbles | Disabled in the throwaway profile; for others, add an `osKey` `esc` step. |
| Chapters missing | Only Hybrid MP4 supports chapters; check profile `RecFormat2=hybrid_mp4`. ffprobe also lists OBS's own "开始"/"Start" first chapter and a trailing "Dummy" end marker — expected. |
| Chapter times ~0.1 s later than `run.log` | Websocket latency; the log is measured from the STARTED event. Use `run.log`/`subtitles.srt` for precise timing. |
| Don't | call `GetInputPropertiesListPropertyItems` on the screen-capture source to "refresh" it — that crashed OBS 33.0.3. |

Verify a recording:
```bash
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,r_frame_rate -show_chapters -of compact run-*/recording.mp4
ffmpeg -v error -ss 6 -i run-*/recording.mp4 -frames:v 1 /tmp/frame.png   # then look at the frame
```

## Files

- `scripts/run.mjs` — main program
- `scripts/obs.mjs` — OBS connect/launch, profile switch, capture recreate + emptiness check, start/stop
- `scripts/oskeys.mjs` — OS keyboard (CGEvent via JXA), browser activation, Accessibility check
- `scripts/cursor.mjs` — fake pointer (DOM-only, works under strict CSP / Trusted Types)
- `scripts/validate.mjs` — timeline validation (derived from the schema, no deps)
- `scripts/timeline.schema.json` — timeline JSON schema
- `scripts/setup.sh` — environment setup; `scripts/obs-check.mjs` — print OBS settings; `scripts/stop-recording.mjs` — emergency stop
- `examples/test-extension/` — minimal MV3 extension (popup with a button, service worker)
