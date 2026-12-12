#!/usr/bin/env node
// Check the recording environment and print a fix for every problem. Never changes anything.
// Exit 1 if any check FAILs (WARN = recording works but something is degraded or only some steps need it).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { loadEnv, SKILL_DIR } from './env.mjs';
import { accessibilityTrusted } from './oskeys.mjs';

const HOME = os.homedir();
const OBS_CFG = path.join(HOME, 'Library/Application Support/obs-studio');
const ACCESSIBILITY = 'System Settings → Privacy & Security → Accessibility (macOS 27: "Device Control and Data Access" / 设备控制和数据访问)';
const SCREEN_REC = 'System Settings → Privacy & Security → Screen & System Audio Recording (录屏与系统录音)';
const results = [];
const check = (level, name, detail = '', fix = '') => results.push({ level, name, detail, fix });
const sh = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8' });
const has = cmd => sh('which', [cmd]).status === 0;

function readIni(file) {
  const out = {}; let sec = '';
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\[(.+)\]\s*$/); if (m) { sec = m[1]; continue; }
    const kv = line.match(/^([^=]+)=(.*)$/); if (kv) out[`${sec}.${kv[1].trim()}`] = kv[2].trim();
  }
  return out;
}

export async function runChecks() {
  const env = loadEnv();
  const profile = env.OBS_PROFILE || 'agent-rec', collection = env.OBS_COLLECTION || 'agent-rec', scene = env.OBS_SCENE || 'chrome';
  const setup = `bash ${path.join(SKILL_DIR, 'scripts/setup.sh')}`;

  // Node dependencies
  const req = createRequire(path.join(SKILL_DIR, 'package.json'));
  for (const dep of ['puppeteer-core', 'obs-websocket-js']) {
    try { req.resolve(dep); check('ok', `npm ${dep}`); } catch { check('fail', `npm ${dep}`, 'not installed', `cd ${SKILL_DIR} && npm install`); }
  }

  // .env
  const envFile = path.join(SKILL_DIR, '.env');
  if (!fs.existsSync(envFile)) check('fail', '.env', 'missing', setup);
  else {
    const mode = fs.statSync(envFile).mode & 0o777;
    check(mode & 0o077 ? 'warn' : 'ok', '.env permissions', mode.toString(8), `chmod 600 ${envFile} (it holds the OBS password)`);
    for (const k of ['OBS_WS_PASSWORD', 'CHROME_PATH']) if (!env[k]) check('fail', `.env ${k}`, 'empty', setup);
  }
  if (env.CHROME_PATH) {
    if (fs.existsSync(env.CHROME_PATH)) check('ok', 'Chrome for Testing', env.CHROME_PATH.match(/mac_\w+-[\d.]+/)?.[0] ?? env.CHROME_PATH);
    else check('fail', 'Chrome for Testing', `not found: ${env.CHROME_PATH}`, `${setup}, then update CHROME_PATH in .env (branded Chrome ignores --load-extension)`);
  }

  // Tools
  check(has('cliclick') ? 'ok' : 'warn', 'cliclick', has('cliclick') ? '' : 'missing (only osClick needs it)', 'brew install cliclick');
  check(has('ffprobe') ? 'ok' : 'warn', 'ffmpeg/ffprobe', has('ffprobe') ? '' : 'missing (verify-run.mjs needs it)', 'brew install ffmpeg');
  const ax = accessibilityTrusted();
  check(ax ? 'ok' : 'warn', 'Accessibility for this terminal', ax ? '' : 'not granted (only osClick/osKey need it)',
    `${ACCESSIBILITY} → enable the app running this command (Terminal, Ghostty, the Antigravity app…), then fully quit and reopen it`);

  // OBS install and config files (written by setup.sh)
  const obsApp = env.OBS_APP || '/Applications/OBS.app';
  if (!fs.existsSync(obsApp)) check('fail', 'OBS app', `not found: ${obsApp}`, 'brew install --cask obs');
  const ini = path.join(OBS_CFG, `basic/profiles/${profile}/basic.ini`);
  if (!fs.existsSync(ini)) check('fail', `OBS profile ${profile}`, 'missing', setup);
  else {
    const c = readIni(ini);
    const fmt = c['Output.Mode'] === 'Advanced' ? c['AdvOut.RecFormat2'] : c['SimpleOutput.RecFormat2'];
    check(fmt === 'hybrid_mp4' ? 'ok' : 'warn', 'OBS recording format', fmt ?? 'unset',
      `set RecFormat2=hybrid_mp4 in ${ini} with OBS quit (only Hybrid MP4 keeps chapters)`);
  }
  const coll = path.join(OBS_CFG, `basic/scenes/${collection}.json`);
  if (!fs.existsSync(coll)) check('fail', `OBS scene collection ${collection}`, 'missing', setup);
  else {
    const j = JSON.parse(fs.readFileSync(coll, 'utf8'));
    const caps = (j.sources ?? []).filter(s => s.id === 'screen_capture');
    const app = caps.find(s => s.settings?.type === 2 && s.settings?.application === 'com.google.chrome.for.testing');
    check(app ? 'ok' : 'fail', `OBS scene "${scene}" captures Chrome for Testing`, app ? app.name : `${caps.length} screen capture source(s), none in application mode for com.google.chrome.for.testing`,
      `with OBS quit, move ${coll} aside and re-run ${setup}`);
  }
  const ws = path.join(OBS_CFG, 'plugin_config/obs-websocket/config.json');
  if (fs.existsSync(ws)) {
    const j = JSON.parse(fs.readFileSync(ws, 'utf8'));
    check(j.server_enabled ? 'ok' : 'fail', 'obs-websocket enabled', '', 'OBS → Tools → WebSocket Server Settings → Enable');
    if (env.OBS_WS_PASSWORD && j.server_password && j.server_password !== env.OBS_WS_PASSWORD)
      check('fail', 'obs-websocket password', '.env OBS_WS_PASSWORD differs from OBS', 'copy it from OBS → Tools → WebSocket Server Settings → Show Connect Info into .env');
  } else check('fail', 'obs-websocket config', 'missing', setup);

  // Screen recording permission for OBS: only visible in OBS's own log.
  const logs = path.join(OBS_CFG, 'logs');
  const last = fs.existsSync(logs) ? fs.readdirSync(logs).filter(f => f.endsWith('.txt')).sort().pop() : null;
  const permLine = last && fs.readFileSync(path.join(logs, last), 'utf8').match(/Permission for screen capture (\w+)/);
  if (!permLine) check('warn', 'OBS screen capture permission', 'unknown (no OBS log yet)', `start OBS once; grant ${SCREEN_REC} → OBS, then restart OBS`);
  else check(permLine[1] === 'granted' ? 'ok' : 'fail', 'OBS screen capture permission', `${permLine[1]} (log ${last})`,
    `${SCREEN_REC} → OBS on, then fully quit and reopen OBS (without it the recording is black)`);

  // Clean frames: application capture records the Dock area as black and always shows the menu bar.
  const dock = sh('defaults', ['read', 'com.apple.dock', 'autohide']).stdout.trim();
  check(dock === '1' ? 'ok' : 'warn', 'Dock auto-hide', dock === '1' ? '' : 'off: a black strip records at the bottom', 'System Settings → Desktop & Dock → Automatically hide and show the Dock');
  const bar = sh('defaults', ['read', 'NSGlobalDomain', '_HIHideMenuBar']).stdout.trim();
  check(bar === '1' ? 'ok' : 'warn', 'Menu bar auto-hide', bar === '1' ? '' : 'off: the menu bar is in every frame', 'System Settings → Menu Bar → Automatically hide and show the menu bar: Always');

  // Window size is in screen points and must fit the main display.
  const scr = sh('osascript', ['-l', 'JavaScript', '-e', "ObjC.import('AppKit'); const f=$.NSScreen.mainScreen.frame; f.size.width+','+f.size.height"]).stdout.trim();
  const [sw, sh_] = scr.split(',').map(Number), [ww, wh] = (env.WINDOW_SIZE || '1920,1080').split(',').map(Number);
  if (sw) check(ww <= sw && wh <= sh_ ? 'ok' : 'warn', 'WINDOW_SIZE fits the display', `${ww}x${wh} pt in ${sw}x${sh_} pt`,
    `set WINDOW_SIZE=${Math.min(sw, 1920)},${Math.min(sh_, 1080)} in .env (sizes are points, not pixels)`);

  // Skill installed for each agent as a link to this folder.
  for (const link of ['.claude/skills/browser-recording', '.gemini/config/skills/browser-recording', '.gemini/antigravity-cli/skills/browser-recording']) {
    const p = path.join(HOME, link);
    let real = null; try { real = fs.realpathSync(p); } catch {}
    check(real === fs.realpathSync(SKILL_DIR) ? 'ok' : 'warn', `skill link ~/${link}`, real ? `→ ${real}` : 'missing', `ln -sfn ${SKILL_DIR} ~/${link}`);
  }
  return results;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = await runChecks();
  const tag = { ok: 'ok  ', warn: 'WARN', fail: 'FAIL' };
  for (const r of res) {
    console.log(`${tag[r.level]}  ${r.name}${r.detail ? `: ${r.detail}` : ''}`);
    if (r.level !== 'ok' && r.fix) console.log(`      fix: ${r.fix}`);
  }
  console.log('Recommended settings for clean frames are WARN items; FAIL items block recording.');
  process.exit(res.some(r => r.level === 'fail') ? 1 : 0);
}
