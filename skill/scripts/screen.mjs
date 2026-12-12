// Sharing the Mac with the person using it: which steps need the screen, asking before taking it,
// handing focus back, and a lock so headed runs queue instead of colliding.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

// Extension popups close as soon as the browser loses focus, side panels open from the toolbar, and OS steps
// drive the real mouse and keyboard. Everything else (page steps over CDP, the OBS capture) works with the
// browser behind other windows.
const SCREEN_ACTIONS = new Set(['openPopup', 'popupClick', 'popupType', 'openSidePanel', 'panelClick', 'panelType', 'osClick', 'osKey']);
export const needsScreen = s => SCREEN_ACTIONS.has(s.action) || ['popup', 'sidepanel'].includes(s.target);

/** Rough lower bound of a timeline's length in ms, from its schedule. */
export function plannedMs(timeline, { leadMs = 1000, defaultDelay = 500, tailMs = 1500 } = {}) {
  let t = 0;
  timeline.steps.forEach((s, i) => {
    t = s.at ?? t + (s.delay ?? (i === 0 ? leadMs : defaultDelay));
    if (s.action === 'wait') t += s.ms;
    if (/type$/i.test(s.action) && s.text) t += s.text.length * (s.charDelay ?? 70);
  });
  return t + tailMs;
}

/** Pid of the app in front now (the person's terminal, usually), to give focus back to later. */
export function frontAppPid() {
  const asn = spawnSync('lsappinfo', ['front'], { encoding: 'utf8' }).stdout?.trim();
  if (!asn) return null;
  const m = spawnSync('lsappinfo', ['info', '-only', 'pid', asn], { encoding: 'utf8' }).stdout?.match(/=\s*(\d+)/);
  return m ? Number(m[1]) : null;
}

// Fixed path, not os.tmpdir(): agents in different sandboxes get different TMPDIRs but share one screen.
export const LOCK_PATH = `/tmp/browser-recording-screen-${process.getuid?.() ?? 'user'}.lock`;
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/**
 * One headed run at a time: OBS records one video, its capture shows every Chrome for Testing window, and
 * popups need focus. Waits for the holder to finish; takes over a lock whose process is gone.
 * Returns a release function (safe to call twice).
 */
export async function acquireScreenLock({ info = {}, onWait = () => {}, lockPath = LOCK_PATH, pollMs = 1000, maxWaitMs = 15 * 60000 } = {}) {
  const start = Date.now();
  let announced = false;
  for (;;) {
    try {
      const fd = fs.openSync(lockPath, 'wx');
      fs.writeSync(fd, JSON.stringify({ pid: process.pid, since: new Date().toISOString(), ...info }));
      fs.closeSync(fd);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        try { if (JSON.parse(fs.readFileSync(lockPath, 'utf8')).pid === process.pid) fs.rmSync(lockPath); } catch {}
      };
    } catch (e) { if (e.code !== 'EEXIST') throw e; }
    let holder = null, age = 0;
    try { age = Date.now() - fs.statSync(lockPath).mtimeMs; holder = JSON.parse(fs.readFileSync(lockPath, 'utf8')); } catch {}
    if (holder ? !alive(holder.pid) : age > 5000) { fs.rmSync(lockPath, { force: true }); continue; } // stale
    if (!announced) { onWait(holder); announced = true; }
    if (Date.now() - start > maxWaitMs) throw new Error(`gave up after ${Math.round(maxWaitMs / 60000)} min waiting for pid ${holder?.pid} (${holder?.timeline}); it holds ${lockPath}`);
    await sleep(pollMs);
  }
}

/** Seconds since the last keyboard or mouse input on this Mac, or null if unknown. */
export function inputIdleSeconds() {
  const m = spawnSync('ioreg', ['-c', 'IOHIDSystem', '-d', '4'], { encoding: 'utf8' }).stdout?.match(/"HIDIdleTime" = (\d+)/);
  return m ? Number(m[1]) / 1e9 : null;
}
export const AWAY_AFTER_S = 300;

/**
 * Is someone sitting at this Mac, so that taking the screen would interrupt them? Over SSH the person is
 * elsewhere (on a phone, say); locally, recent keyboard/mouse input means they are here.
 * SCREEN_ASK=always|never overrides (default auto).
 */
export function personAtMac(env = process.env, idle = inputIdleSeconds) {
  const mode = (env.SCREEN_ASK || 'auto').toLowerCase();
  if (mode === 'always') return { present: true, why: 'SCREEN_ASK=always' };
  if (mode === 'never') return { present: false, why: 'SCREEN_ASK=never' };
  if (env.SSH_CONNECTION || env.SSH_CLIENT || env.SSH_TTY) return { present: false, why: 'the session runs over SSH' };
  const s = idle();
  if (s == null) return { present: true, why: 'input idle time unknown' };
  return s < AWAY_AFTER_S ? { present: true, why: `keyboard/mouse used ${Math.round(s)} s ago` }
    : { present: false, why: `no keyboard/mouse input for ${Math.round(s / 60)} min` };
}

/** A locked screen records as black. */
export function screenLocked() {
  return /"CGSSessionScreenIsLocked"\s*=\s*Yes/.test(spawnSync('ioreg', ['-n', 'Root', '-d1'], { encoding: 'utf8' }).stdout ?? '');
}
