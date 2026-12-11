#!/usr/bin/env node
// Scripted Chromium session recorded by OBS. See ../SKILL.md.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import puppeteer from 'puppeteer-core';
import { loadEnv } from './env.mjs';
import { validateTimeline } from './validate.mjs';
import { enableCursor, moveCursor, rippleCursor, hideCursor } from './cursor.mjs';
import { connectObs, selectSetup, startRecording, stopRecording, ensureCaptureVisible } from './obs.mjs';
import { parseCombo, pressKeys, activatePid, accessibilityTrusted } from './oskeys.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const HELP = `usage: node scripts/run.mjs <timeline.json> [options]

  --extension <dir>       unpacked extension (repeatable); overrides timeline config.extension and .env
  --chrome <path>         Chrome for Testing executable (default: CHROME_PATH in .env)
  --out <dir>             parent folder for the run folder (default: OUTPUT_ROOT in .env)
  --window-size W,H       browser window size in screen points
  --window-position X,Y
  --fake-cursor / --no-fake-cursor
  --obs-url <ws://...>  --obs-password <pw>
  --dry-run               validate the timeline and print the plan, do not launch anything
  -h, --help`;

// ---------- args & config ----------
const { values: cli, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    extension: { type: 'string', multiple: true }, chrome: { type: 'string' }, out: { type: 'string' },
    'window-size': { type: 'string' }, 'window-position': { type: 'string' },
    'fake-cursor': { type: 'boolean' }, 'no-fake-cursor': { type: 'boolean' },
    'obs-url': { type: 'string' }, 'obs-password': { type: 'string' },
    'dry-run': { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  },
});
if (cli.help || positionals.length !== 1) { console.log(HELP); process.exit(cli.help ? 0 : 2); }

const env = loadEnv();
if (cli['obs-url']) env.OBS_WS_URL = cli['obs-url'];
if (cli['obs-password']) env.OBS_WS_PASSWORD = cli['obs-password'];
env.OBS_PROFILE ||= 'agent-rec'; env.OBS_COLLECTION ||= 'agent-rec'; env.OBS_SCENE ||= 'chrome';

const timelinePath = path.resolve(positionals[0]);
let timeline;
try { timeline = JSON.parse(fs.readFileSync(timelinePath, 'utf8')); }
catch (e) { console.error(`cannot read timeline ${timelinePath}: ${e.message}`); process.exit(2); }
const errors = validateTimeline(timeline);
if (errors.length) { console.error('timeline is invalid:\n  ' + errors.join('\n  ')); process.exit(2); }

const tc = timeline.config ?? {};
const tlDir = path.dirname(timelinePath);
const asList = v => (v == null || v === '' ? [] : Array.isArray(v) ? v : [v]);
let extensionPaths;
if (cli.extension?.length) extensionPaths = cli.extension.map(p => path.resolve(p));
else if (tc.extension) extensionPaths = asList(tc.extension).map(p => path.resolve(tlDir, p));
else extensionPaths = asList(env.EXTENSION_PATH).flatMap(s => s.split(',')).filter(Boolean).map(p => path.resolve(p));
extensionPaths = extensionPaths.map(p => fs.existsSync(p) ? fs.realpathSync(p) : p);

const cfg = {
  chrome: cli.chrome || env.CHROME_PATH,
  outRoot: path.resolve(cli.out || env.OUTPUT_ROOT || path.join(process.env.HOME, 'Movies/agent-recordings')),
  windowSize: cli['window-size'] || tc.windowSize || env.WINDOW_SIZE || '1920,1080',
  windowPosition: cli['window-position'] || tc.windowPosition || env.WINDOW_POSITION || '0,0',
  fakeCursor: cli['no-fake-cursor'] ? false : cli['fake-cursor'] ? true : tc.fakeCursor ?? (env.FAKE_CURSOR ?? 'true') !== 'false',
  defaultDelay: tc.defaultDelay ?? 500,
  leadMs: tc.leadMs ?? 1000,
  tailMs: tc.tailMs ?? 1500,
  cursorMoveMs: tc.cursorMoveMs ?? 450,
  typeDelay: tc.typeDelay ?? 70,
  stepTimeout: tc.stepTimeout ?? 30000,
  // Real macOS pointer in the capture: needed for osClick, distracting next to the fake one otherwise.
  showSystemCursor: tc.showSystemCursor ?? (env.SHOW_SYSTEM_CURSOR ? env.SHOW_SYSTEM_CURSOR === 'true' : timeline.steps.some(s => s.action === 'osClick')),
};

const describe = s => {
  switch (s.action) {
    case 'wait': return `wait ${s.ms}ms`;
    case 'goto': return `open ${s.url}`;
    case 'click': case 'popupClick': case 'panelClick': return `${s.action} ${s.selector}`;
    case 'type': case 'popupType': case 'panelType': return `${s.action} "${s.text}" into ${s.selector}`;
    case 'scroll': return s.selector ? `scroll to ${s.selector}` : `scroll by ${s.x ?? 0},${s.y ?? 0}`;
    case 'openPopup': return 'open extension popup';
    case 'openSidePanel': return 'open extension side panel';
    case 'osClick': return `OS click at ${s.x},${s.y}`;
    case 'osKey': return `OS key ${asList(s.keys).join(' ')}`;
    case 'screenshot': return `screenshot ${s.name ?? ''}`.trim();
    case 'mark': return s.label;
    case 'waitFor': return `wait for ${s.selector}`;
    case 'extensionEval': return 'run code in extension';
  }
};
const labelOf = (s, i) => s.label ?? `${i + 1}. ${describe(s)}`;

if (cli['dry-run']) {
  console.log(JSON.stringify({ timeline: timelinePath, extensions: extensionPaths, config: cfg }, null, 2));
  timeline.steps.forEach((s, i) => console.log(`${String(i + 1).padStart(3)}  ${s.at != null ? `at ${s.at}` : `+${s.delay ?? (i === 0 ? cfg.leadMs : cfg.defaultDelay)}`}ms  ${labelOf(s, i)}`));
  process.exit(0);
}

// ---------- preflight ----------
const preErr = [];
if (!cfg.chrome || !fs.existsSync(cfg.chrome)) preErr.push(`Chrome for Testing not found at "${cfg.chrome}" (set CHROME_PATH in .env or pass --chrome)`);
for (const p of extensionPaths) if (!fs.existsSync(path.join(p, 'manifest.json'))) preErr.push(`no manifest.json in extension dir ${p}`);
if (!env.OBS_WS_PASSWORD) preErr.push('OBS_WS_PASSWORD is empty (see .env)');
const needsPopup = timeline.steps.some(s => ['openPopup', 'popupClick', 'popupType', 'openSidePanel', 'panelClick', 'panelType', 'extensionEval'].includes(s.action) || ['popup', 'sidepanel'].includes(s.target));
if (needsPopup && !extensionPaths.length) preErr.push('timeline uses popup/extension steps but no extension is configured');
if (timeline.steps.some(s => s.action === 'osClick') && spawnSync('which', ['cliclick']).status !== 0)
  preErr.push('osClick needs cliclick (brew install cliclick)');
for (const [i, s] of timeline.steps.entries()) if (s.action === 'osKey')
  for (const k of asList(s.keys)) { try { parseCombo(k); } catch (e) { preErr.push(`steps[${i}]: ${e.message}`); } }
if (timeline.steps.some(s => s.action === 'osClick' || s.action === 'osKey') && !accessibilityTrusted())
  preErr.push('osClick/osKey need Accessibility for the terminal app running this script: System Settings → Privacy & Security → Accessibility (macOS 27: "Device Control and Data Access" / 设备控制和数据访问), then restart the terminal');
if (preErr.length) { console.error('cannot start:\n  ' + preErr.join('\n  ')); process.exit(2); }

// ---------- run folder & log ----------
const stamp = (() => { const d = new Date(), p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; })();
const runDir = path.join(cfg.outRoot, `run-${stamp}`);
fs.mkdirSync(path.join(runDir, 'screenshots'), { recursive: true });
const logFile = path.join(runDir, 'run.log');
let t0 = null;
const rel = () => (t0 == null ? null : Date.now() - t0);
const fmtClock = ms => { const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, r = ms % 1000;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(r).padStart(3, '0')}`; };
function log(msg) {
  const r = rel();
  const line = `${r == null ? '[  setup   ]' : `[+${fmtClock(r)}]`} ${msg}`;
  console.log(line);
  fs.appendFileSync(logFile, line + '\n');
}
log(`timeline ${timelinePath}`);
log(`run folder ${runDir}`);

// ---------- state & cleanup ----------
let obs = null, restoreObs = null, browser = null, recordingRequested = false, profileDir = null;
const records = []; // {index, action, label, start, end, ok, error}
let videoPath = null, status = 'running', failure = null;

let cleanupPromise = null;
function cleanup() {
  cleanupPromise ??= (async () => {
    // Order matters: stop the recording before closing the browser, so OBS is never left recording.
    if (obs && recordingRequested) {
      try {
        const out = await stopRecording(obs);
        if (out) log(`recording stopped: ${out}`); else log('recording was not active');
        if (out && fs.existsSync(out)) {
          const dest = path.join(runDir, `recording${path.extname(out) || '.mp4'}`);
          try { fs.renameSync(out, dest); } catch { fs.copyFileSync(out, dest); fs.unlinkSync(out); }
          videoPath = dest;
        } else if (out) videoPath = out;
      } catch (e) { log(`ERROR stopping recording: ${e.message} — check OBS manually!`); }
    }
    if (browser) { await browser.close().catch(() => {}); log('browser closed'); }
    if (profileDir) fs.rmSync(profileDir, { recursive: true, force: true });
    if (restoreObs) await restoreObs();
    if (obs) await obs.disconnect().catch(() => {});
    writeSrt();
    fs.writeFileSync(path.join(runDir, 'run.json'), JSON.stringify({
      title: timeline.title ?? null, timeline: timelinePath, status, error: failure,
      startedAt: t0 ? new Date(t0).toISOString() : null, video: videoPath, extensions: extensionPaths,
      config: cfg, steps: records,
    }, null, 2));
  })();
  return cleanupPromise;
}
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sig, async () => {
    status = 'aborted'; failure = `received ${sig}`;
    log(`received ${sig}; stopping`);
    await cleanup();
    process.exit(130);
  });
}

function srtTime(ms) {
  const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, r = ms % 1000;
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(h)}:${p(m)}:${p(s)},${p(r, 3)}`;
}
function writeSrt() {
  // If the timeline labels any step, subtitle only labelled steps; otherwise every non-wait step.
  const anyLabel = records.some(r => r.labelGiven);
  const items = records.filter(r => (anyLabel ? r.labelGiven : r.action !== 'wait'));
  const blocks = items.map((r, k) => {
    const next = items[k + 1];
    // Each subtitle stays up until the next one starts, so they never overlap.
    const end = next ? next.start : Math.max((r.end ?? r.start) + cfg.tailMs, r.start + 1000);
    return `${k + 1}\n${srtTime(r.start)} --> ${srtTime(end)}\n${r.ok === false ? `✗ ${r.label}` : r.label}\n`;
  });
  fs.writeFileSync(path.join(runDir, 'subtitles.srt'), blocks.join('\n'));
}

// ---------- extension helpers ----------
// Chrome derives an unpacked extension's ID from its absolute path.
const extensionIdFor = p => [...crypto.createHash('sha256').update(p).digest('hex').slice(0, 32)]
  .map(c => String.fromCharCode(97 + parseInt(c, 16))).join('');

const extensions = []; // {path, id, worker}
async function attachExtensions() {
  for (const p of extensionPaths) {
    const manifest = JSON.parse(fs.readFileSync(path.join(p, 'manifest.json'), 'utf8'));
    let id = extensionIdFor(p);
    let worker = null;
    if (manifest.background?.service_worker) {
      let target = await browser.waitForTarget(t => t.type() === 'service_worker' && t.url().startsWith(`chrome-extension://${id}/`), { timeout: 10000 }).catch(() => null);
      if (!target && extensionPaths.length === 1) {
        // Fall back to "the only extension worker there is" in case the ID derivation ever changes.
        target = browser.targets().find(t => t.type() === 'service_worker' && t.url().startsWith('chrome-extension://'));
        if (target) id = new URL(target.url()).host;
      }
      // Attaching a DevTools session also keeps the worker from being suspended after 30s idle.
      if (target) worker = await target.worker();
    }
    extensions.push({ path: p, id, name: manifest.name, worker, popup: manifest.action?.default_popup ?? null, sidePanel: manifest.side_panel?.default_path ?? null });
    log(`extension "${manifest.name}" id=${id}${worker ? '' : ' (no service worker attached: openPopup/extensionEval unavailable)'}`);
  }
}

// ---------- step implementations ----------
let page = null, popup = null, sidepanel = null;
const shotsDir = path.join(runDir, 'screenshots');

function pageFor(step) {
  const t = step.action.startsWith('popup') ? 'popup' : step.action.startsWith('panel') ? 'sidepanel' : step.target ?? 'page';
  if (t === 'popup') {
    if (!popup || popup.isClosed()) throw new Error('no open extension popup (run openPopup first; the popup closes when it loses focus, e.g. after osClick elsewhere)');
    return popup;
  }
  if (t === 'sidepanel') {
    if (!sidepanel || sidepanel.isClosed()) throw new Error('no open extension side panel (run openSidePanel first)');
    return sidepanel;
  }
  return page;
}

// Same as clicking the extension's toolbar icon: opens its popup, or its side panel when the extension
// set sidePanel.setPanelBehavior({ openPanelOnActionClick: true }), or fires action.onClicked.
// CDP Extensions.triggerAction (experimental) needs the *tab* target id, not the page target id.
async function triggerAction(ext) {
  const s = await page.createCDPSession();
  const { targetInfo } = await s.send('Target.getTargetInfo');
  await s.detach().catch(() => {});
  const cdp = await browser.target().createCDPSession();
  try {
    const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    const tab = targetInfos.length === 1 ? targetInfos[0]
      : targetInfos.find(t => t.url === targetInfo.url && t.title === targetInfo.title) ?? targetInfos.find(t => t.url === targetInfo.url);
    if (!tab) throw new Error('could not find the tab target of the current page');
    await cdp.send('Extensions.triggerAction', { id: ext.id, targetId: tab.targetId });
  } finally { await cdp.detach().catch(() => {}); }
}

async function openExtensionSurface(ext, timeout, kind, open) {
  const before = new Set(browser.targets());
  const prefix = `chrome-extension://${ext.id}/`;
  const waiting = browser.waitForTarget(t => !before.has(t) && t.url().startsWith(prefix) && !['service_worker', 'background_page'].includes(t.type()), { timeout });
  await page.bringToFront();
  try { await open(); } catch (e) { waiting.catch(() => {}); throw e; }
  let target;
  try { target = await waiting; }
  catch { throw new Error(`the extension ${kind} did not appear within ${timeout}ms`); }
  const pg = await target.asPage();
  await pg.waitForFunction(() => document.readyState === 'complete', { timeout });
  if (cfg.fakeCursor) await enableCursor(pg);
  log(`  ${kind} open: ${target.url()}`);
  return pg;
}

async function clickSelector(pg, step, timeout) {
  const el = await pg.waitForSelector(step.selector, { visible: true, timeout });
  await el.scrollIntoView().catch(() => {});
  const box = await el.boundingBox();
  if (!box) throw new Error(`element ${step.selector} has no box (hidden?)`);
  const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
  if (cfg.fakeCursor) {
    for (const other of [page, popup, sidepanel]) if (other && other !== pg) await hideCursor(other);
    await moveCursor(pg, x, y, cfg.cursorMoveMs);
  }
  await pg.mouse.move(x, y);
  if (cfg.fakeCursor) await rippleCursor(pg, x, y);
  await pg.mouse.click(x, y, { button: step.button ?? 'left', clickCount: step.double ? 2 : 1 });
}

// Raise all browser windows above other apps before OS-level input. Application capture hides other
// apps' windows from the video, but they still sit on screen and would swallow real clicks/keys.
async function activateBrowser() {
  const pid = browser?.process()?.pid;
  if (pid && activatePid(pid)) await sleep(150);
}
function cliclick(args) {
  const r = spawnSync('cliclick', args, { encoding: 'utf8' });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  if (r.status !== 0) throw new Error(`cliclick ${args.join(' ')} failed: ${out.trim()}`);
  if (/Accessibility privileges not enabled/i.test(out)) throw new Error('cliclick has no Accessibility permission: enable your terminal app in System Settings → Privacy & Security → Accessibility (macOS 27: "Device Control and Data Access" / 设备控制和数据访问), then restart the terminal');
}

async function runStep(step, timeout) {
  switch (step.action) {
    case 'wait': await sleep(step.ms); return;
    case 'mark': return;
    case 'goto':
      await page.goto(step.url, { waitUntil: step.waitUntil ?? 'load', timeout });
      return;
    case 'click': case 'popupClick': case 'panelClick':
      await clickSelector(pageFor(step), step, timeout); return;
    case 'type': case 'popupType': case 'panelType': {
      const pg = pageFor(step);
      await clickSelector(pg, step, timeout);
      if (step.clear) {
        await pg.$eval(step.selector, el => {
          if ('value' in el) { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); }
          else el.textContent = '';
        });
      }
      await pg.keyboard.type(step.text, { delay: step.charDelay ?? cfg.typeDelay });
      if (step.pressEnter) await pg.keyboard.press('Enter');
      return;
    }
    case 'scroll': {
      const pg = pageFor(step), smooth = step.smooth ?? true;
      if (step.selector) {
        const el = await pg.waitForSelector(step.selector, { timeout });
        await el.evaluate((e, s) => e.scrollIntoView({ behavior: s ? 'smooth' : 'auto', block: 'center' }), smooth);
      } else {
        await pg.evaluate((x, y, s) => window.scrollBy({ left: x, top: y, behavior: s ? 'smooth' : 'auto' }), step.x ?? 0, step.y ?? 0, smooth);
      }
      if (smooth) await sleep(step.duration ?? 800);
      return;
    }
    case 'openPopup': {
      const ext = extensions[step.extension ?? 0];
      if (!ext) throw new Error(`no extension #${step.extension ?? 0}`);
      if (!ext.popup) throw new Error(`extension "${ext.name}" has no action.default_popup${ext.sidePanel ? ' (it has a side panel: use openSidePanel)' : ''}`);
      if (popup && !popup.isClosed()) await popup.close().catch(() => {});
      // Prefer chrome.action.openPopup() in the service worker (tested); without a worker, trigger the toolbar action.
      popup = await openExtensionSurface(ext, timeout, 'popup', async () => {
        if (ext.worker) {
          try { await ext.worker.evaluate(() => chrome.action.openPopup()); }
          catch (e) { throw new Error(`chrome.action.openPopup() failed: ${e.message}`); }
        } else await triggerAction(ext);
      });
      return;
    }
    case 'openSidePanel': {
      const ext = extensions[step.extension ?? 0];
      if (!ext) throw new Error(`no extension #${step.extension ?? 0}`);
      if (!ext.sidePanel) throw new Error(`extension "${ext.name}" has no side_panel.default_path in its manifest`);
      if (sidepanel && !sidepanel.isClosed()) { log('  side panel already open'); return; }
      // chrome.sidePanel.open() needs a user gesture, so trigger the toolbar action instead. That opens the
      // panel only if the extension set openPanelOnActionClick (most side-panel extensions do).
      sidepanel = await openExtensionSurface(ext, Math.min(timeout, 10000), 'side panel', () => triggerAction(ext))
        .catch(e => { throw new Error(`${e.message}. The extension must call chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }) (or open the panel itself from a popup click)`); });
      return;
    }
    case 'osClick': {
      const a = [];
      a.push('-e', String(step.easing ?? 30));
      const verb = step.button === 'right' ? 'rc' : step.double ? 'dc' : 'c';
      a.push(`m:${step.x},${step.y}`, `${verb}:${step.x},${step.y}`);
      await activateBrowser();
      cliclick(a);
      return;
    }
    case 'osKey': {
      await activateBrowser();
      pressKeys(asList(step.keys));
      return;
    }
    case 'screenshot': {
      const pg = pageFor(step);
      const n = String(records.length).padStart(2, '0');
      const name = (step.name ?? `${step.target ?? 'page'}`).replace(/[^\w.-]+/g, '_');
      const file = path.join(shotsDir, `${n}-${name}.png`);
      await pg.screenshot({ path: file, fullPage: !!step.fullPage });
      log(`  saved ${path.relative(runDir, file)}`);
      return;
    }
    case 'waitFor':
      await pageFor(step).waitForSelector(step.selector, step.hidden ? { hidden: true, timeout } : { visible: true, timeout });
      return;
    case 'extensionEval': {
      const ext = extensions[step.extension ?? 0];
      if (!ext?.worker) throw new Error('extensionEval needs an extension with an attached service worker');
      const result = await ext.worker.evaluate(step.expression);
      if (result !== undefined) log(`  result: ${JSON.stringify(result)?.slice(0, 500)}`);
      return;
    }
  }
}

function withTimeout(p, ms, what) {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`${what} timed out after ${ms}ms`)), ms); })])
    .finally(() => clearTimeout(t));
}

// ---------- main ----------
async function main() {
  // 1. OBS
  ({ obs } = await connectObs(env, log));
  const rs = await obs.call('GetRecordStatus');
  if (rs.outputActive) throw new Error('OBS is already recording; refusing to start a second run (stop it in OBS first)');
  restoreObs = await selectSetup(obs, env, log);
  log(`OBS ready (profile ${env.OBS_PROFILE}, collection ${env.OBS_COLLECTION}, scene ${env.OBS_SCENE})`);

  // 2. Browser
  const args = [`--window-position=${cfg.windowPosition}`, `--window-size=${cfg.windowSize}`,
    '--no-first-run', '--no-default-browser-check', '--hide-crash-restore-bubble', '--disable-features=Translate'];
  if (extensionPaths.length) args.push(`--disable-extensions-except=${extensionPaths.join(',')}`, `--load-extension=${extensionPaths.join(',')}`);
  // Fresh throwaway profile; translation off so its bubble does not pop up over pages in another language.
  profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-recording-'));
  fs.mkdirSync(path.join(profileDir, 'Default'));
  fs.writeFileSync(path.join(profileDir, 'Default', 'Preferences'), JSON.stringify({
    translate: { enabled: false }, browser: { has_seen_welcome_page: true },
    credentials_enable_service: false, profile: { password_manager_enabled: false } }));
  browser = await puppeteer.launch({
    executablePath: cfg.chrome, headless: false, pipe: true, defaultViewport: null, args, userDataDir: profileDir,
    // Puppeteer's own signal handlers call process.exit() before our cleanup can stop OBS.
    handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false,
    // --enable-automation shows the "controlled by automated test software" bar in the recording.
    ignoreDefaultArgs: ['--disable-extensions', '--enable-automation'],
  });
  log(`browser ${await browser.version()} launched`);
  page = (await browser.pages())[0] ?? await browser.newPage();
  if (cfg.fakeCursor) await enableCursor(page);
  if (extensionPaths.length) await attachExtensions();
  await page.bringToFront();
  if (process.env.SKIP_CAPTURE_CHECK !== '1') await ensureCaptureVisible(obs, env, log, { showCursor: cfg.showSystemCursor });

  // 3. Record (only after the browser is up), and wait for OBS to confirm.
  recordingRequested = true;
  await startRecording(obs);
  t0 = Date.now();
  log('recording started (OBS_WEBSOCKET_OUTPUT_STARTED)');

  // 4. Timeline
  let prevEnd = 0;
  for (const [i, step] of timeline.steps.entries()) {
    const target = step.at ?? prevEnd + (step.delay ?? (i === 0 ? cfg.leadMs : cfg.defaultDelay));
    const now = rel();
    if (target > now) await sleep(target - now);
    else if (step.at != null && now - target > 100) log(`  note: step ${i + 1} is ${now - target}ms late for at=${step.at}`);

    const label = labelOf(step, i);
    const rec = { index: i + 1, action: step.action, label, labelGiven: step.label != null, start: rel(), end: null, ok: null };
    records.push(rec);
    obs.call('CreateRecordChapter', { chapterName: label }).catch(e => log(`  (chapter not created: ${e.message})`));
    log(`#${i + 1} ${step.action} — ${label}`);
    const timeout = step.timeout ?? cfg.stepTimeout;
    try {
      await withTimeout(runStep(step, timeout), timeout + (step.action === 'wait' ? step.ms : 0) + 1000, `step ${i + 1} (${step.action})`);
    } catch (e) {
      rec.ok = false; rec.end = rel(); rec.error = e.message;
      throw e;
    }
    rec.ok = true; rec.end = rel();
    log(`  done in ${rec.end - rec.start}ms`);
    prevEnd = rec.end;
  }
  await sleep(cfg.tailMs);
  status = 'ok';
}

try {
  await main();
} catch (e) {
  status = 'failed'; failure = e.message;
  log(`ERROR: ${e.message}`);
  if (page && !page.isClosed()) await page.screenshot({ path: path.join(shotsDir, 'failure-page.png') }).catch(() => {});
  if (popup && !popup.isClosed()) await popup.screenshot({ path: path.join(shotsDir, 'failure-popup.png') }).catch(() => {});
}
await cleanup();
log(`${status === 'ok' ? 'finished' : status.toUpperCase()}: ${runDir}`);
if (videoPath) log(`video: ${videoPath}`);
process.exit(status === 'ok' ? 0 : 1);
