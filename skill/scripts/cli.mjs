// CLI options and help for run.mjs (kept separate so tests can check that every option is documented).
export const OPTIONS = {
  extension: { type: 'string', multiple: true }, chrome: { type: 'string' }, out: { type: 'string' },
  'window-size': { type: 'string' }, 'window-position': { type: 'string' },
  'fake-cursor': { type: 'boolean' }, 'no-fake-cursor': { type: 'boolean' },
  'obs-url': { type: 'string' }, 'obs-password': { type: 'string' },
  'dry-run': { type: 'boolean' }, rehearse: { type: 'boolean' }, headed: { type: 'boolean' }, headless: { type: 'boolean' },
  reference: { type: 'boolean' }, 'skip-rehearsal-check': { type: 'boolean' }, 'screen-ok': { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
};

export const HELP = `usage: node scripts/run.mjs <timeline.json> [options]
       node scripts/run.mjs --reference      print every action, key and config option (from the schema)

Records a scripted Chrome for Testing session with OBS (real screen: browser UI, popups, side panels).
Workflow: scripts/doctor.mjs → write the timeline (--reference, examples/) → --dry-run → --rehearse until it passes → record.

  --dry-run               validate + lint the timeline (reads extension manifests), print the schedule; launch nothing
  --rehearse              run the timeline in the browser without OBS or recording (no video; log, subtitles,
                          run.json, screenshots as usual). Headless unless the timeline needs a visible window
                          (side panel or osClick/osKey steps)
  --headed / --headless   force the rehearsal window mode (side panels need headed)
  --skip-rehearsal-check  record although this exact timeline + extension has not passed --rehearse
  --screen-ok             the user agreed to give up the screen for this run (asked for when someone is at the Mac
                          and steps take focus or the real mouse/keyboard: popups, side panels, osClick/osKey)
  --extension <dir>       unpacked extension (repeatable)
  --chrome <path>         Chrome for Testing executable
  --out <dir>             parent folder for the run folder
  --window-size W,H       browser window size in screen points (not pixels)
  --window-position X,Y   in screen points
  --fake-cursor / --no-fake-cursor
  --obs-url <ws://...>  --obs-password <pw>
  -h, --help

Precedence: CLI flag > timeline "config" > skill .env (process env overrides .env).
Before running: timeline errors (schema + lint) exit 2; lint warnings are printed and the run continues.
Output: <out>/run-YYYYMMDD-HHMMSS/ with recording.mp4 (not in rehearsals), run.log ([+mm:ss.mmm] from recording
  start), subtitles.srt, run.json (status, per-step start/end ms, error), screenshots/ (+ failure-*.png on error).
Screen: the browser runs behind your windows; the capture records it anyway. Steps that need focus or the real
  mouse/keyboard take the screen from the first such step to the end. If someone is at this Mac (local session,
  keyboard/mouse used in the last 5 min) that needs --screen-ok or y at the prompt; over SSH or when idle it
  proceeds. SCREEN_ASK=always|never in .env or the environment overrides. Headed runs (recordings, --headed
  rehearsals) queue: one at a time, others wait. Headless rehearsals run in parallel.
Exit: 0 ok, 1 step/setup failed (video kept if recording had started), 2 bad timeline/config/environment,
  3 screen not granted (ask the user, then rerun with --screen-ok), 130 interrupted.
On error or Ctrl-C the recording is stopped first, then the browser is closed.

Related: scripts/doctor.mjs (check the environment and print fixes), scripts/verify-run.mjs <run dir> (check a
recording), scripts/stop-recording.mjs (stop an OBS recording left running), scripts/setup.sh (install everything).`;
