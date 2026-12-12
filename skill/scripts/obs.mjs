// OBS control over obs-websocket v5.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OBSWebSocket, EventSubscription } from 'obs-websocket-js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const AUTH_FAILED = 4009;
const NOT_READY = 207;

export function isObsRunning() {
  return spawnSync('pgrep', ['-x', 'OBS']).status === 0;
}

export const OBS_CONFIG_DIR = path.join(os.homedir(), 'Library/Application Support/obs-studio');

/** OBS keeps .sentinel/run_* while running and deletes it on a clean exit. After a crash or kill it stays, and
 * OBS 33 then opens a "not closed normally / safe mode" prompt at start, ignoring --disable-shutdown-check;
 * nobody can click that over SSH. Call only while OBS is not running. Returns the removed names. */
export function clearStaleSentinels(dir = path.join(OBS_CONFIG_DIR, '.sentinel')) {
  if (!fs.existsSync(dir)) return [];
  const stale = fs.readdirSync(dir).filter(f => f.startsWith('run_'));
  for (const f of stale) fs.rmSync(path.join(dir, f), { force: true });
  return stale;
}

/** Start OBS (when it is not running) without its unclean-shutdown prompt. Returns the cleared sentinel names. */
export function launchObs(env) {
  if (isObsRunning()) return [];
  const cleared = clearStaleSentinels();
  const args = ['-a', env.OBS_APP || '/Applications/OBS.app', '--args',
    '--profile', env.OBS_PROFILE, '--collection', env.OBS_COLLECTION, '--scene', env.OBS_SCENE,
    '--minimize-to-tray', '--disable-shutdown-check'];
  spawn('open', args, { stdio: 'ignore', detached: true }).unref();
  return cleared;
}

/** Connect, launching OBS first if it is not running, and wait until OBS accepts requests. */
export async function connectObs(env, log, { timeoutMs = 60000 } = {}) {
  const obs = new OBSWebSocket();
  const url = env.OBS_WS_URL || 'ws://127.0.0.1:4455';
  const tryConnect = async () => {
    try {
      await obs.connect(url, env.OBS_WS_PASSWORD || undefined, {
        eventSubscriptions: EventSubscription.General | EventSubscription.Outputs | EventSubscription.Config | EventSubscription.Scenes,
      });
      return true;
    } catch (e) {
      if (e.code === AUTH_FAILED) throw new Error(`OBS websocket rejected the password (check OBS_WS_PASSWORD in .env against OBS → Tools → WebSocket Server Settings)`);
      return false;
    }
  };
  let launched = false;
  if (!(await tryConnect())) {
    if (!isObsRunning()) {
      log('OBS not running; launching it');
      if (launchObs(env).length) log('OBS did not exit cleanly last time; cleared its crash marker so it starts without the safe-mode prompt');
      launched = true;
    } else {
      log('OBS is running but its websocket is not answering yet; waiting');
    }
    const deadline = Date.now() + timeoutMs;
    let ok = false;
    while (!ok && Date.now() < deadline) { await sleep(1000); ok = await tryConnect(); }
    if (!ok) throw new Error(`could not reach OBS websocket at ${url} within ${timeoutMs / 1000}s. ` +
      `Is the WebSocket server enabled (OBS → Tools → WebSocket Server Settings), and has OBS passed its permission window? ` +
      `Sandboxes that block loopback networking (e.g. agy --sandbox) cannot reach it: run outside them. node scripts/doctor.mjs checks the setup.`);
  }
  // Right after start OBS answers 207 "not ready" until the scene collection is loaded.
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try { await obs.call('GetRecordStatus'); break; }
    catch (e) {
      if (e.code !== NOT_READY || Date.now() > deadline) throw e;
      await sleep(500);
    }
  }
  return { obs, launched };
}

export function waitForEvent(obs, name, predicate, timeoutMs) {
  let off;
  const p = new Promise((resolve, reject) => {
    const t = setTimeout(() => { obs.off(name, h); reject(new Error(`timed out after ${timeoutMs}ms waiting for ${name}`)); }, timeoutMs);
    const h = data => { if (!predicate || predicate(data)) { clearTimeout(t); obs.off(name, h); resolve(data); } };
    obs.on(name, h);
    off = () => { clearTimeout(t); obs.off(name, h); };
  });
  p.cancel = off;
  return p;
}

/** Switch to the recording profile / collection / scene. Returns a function that restores the previous ones. */
export async function selectSetup(obs, env, log) {
  const restore = [];
  const prof = await obs.call('GetProfileList');
  if (prof.currentProfileName !== env.OBS_PROFILE) {
    if (!prof.profiles.includes(env.OBS_PROFILE)) throw new Error(`OBS profile "${env.OBS_PROFILE}" does not exist (run scripts/setup.sh)`);
    log(`switching OBS profile ${prof.currentProfileName} → ${env.OBS_PROFILE}`);
    await obs.call('SetCurrentProfile', { profileName: env.OBS_PROFILE });
    restore.push(() => obs.call('SetCurrentProfile', { profileName: prof.currentProfileName }));
  }
  const coll = await obs.call('GetSceneCollectionList');
  if (coll.currentSceneCollectionName !== env.OBS_COLLECTION) {
    if (!coll.sceneCollections.includes(env.OBS_COLLECTION)) throw new Error(`OBS scene collection "${env.OBS_COLLECTION}" does not exist (run scripts/setup.sh)`);
    log(`switching OBS scene collection ${coll.currentSceneCollectionName} → ${env.OBS_COLLECTION}`);
    const changed = waitForEvent(obs, 'CurrentSceneCollectionChanged', null, 15000);
    await obs.call('SetCurrentSceneCollection', { sceneCollectionName: env.OBS_COLLECTION });
    await changed.catch(() => {});
    restore.push(() => obs.call('SetCurrentSceneCollection', { sceneCollectionName: coll.currentSceneCollectionName }));
  }
  const scene = await obs.call('GetCurrentProgramScene');
  if (scene.currentProgramSceneName !== env.OBS_SCENE) {
    await obs.call('SetCurrentProgramScene', { sceneName: env.OBS_SCENE });
  }
  return async () => { for (const f of restore.reverse()) await f().catch(() => {}); };
}

const TRANSFORM_KEYS = ['positionX', 'positionY', 'rotation', 'scaleX', 'scaleY', 'alignment', 'boundsType',
  'boundsAlignment', 'boundsWidth', 'boundsHeight', 'cropLeft', 'cropRight', 'cropTop', 'cropBottom'];

/**
 * OBS's macOS Screen Capture (ScreenCaptureKit) source snapshots the list of running apps when the
 * source is created. Chrome for Testing is a new process on every run, so an "application capture"
 * source created earlier never finds it and records only the menu bar. Changing settings does not
 * refresh that snapshot (measured on OBS 33.0.3); recreating the input does. So: after the browser
 * is up, delete and recreate every screen_capture input in the scene with identical settings,
 * transform and stacking order. (Do not call GetInputPropertiesListPropertyItems on this source to
 * refresh it instead: that crashed OBS 33.0.3.)
 */
export async function refreshAppCapture(obs, env, log, { showCursor } = {}) {
  const scene = env.OBS_SCENE;
  const { sceneItems } = await obs.call('GetSceneItemList', { sceneName: scene });
  let n = 0;
  for (const it of sceneItems) {
    if (it.inputKind !== 'screen_capture') continue;
    const name = it.sourceName;
    const { inputSettings } = await obs.call('GetInputSettings', { inputName: name });
    if (showCursor !== undefined) inputSettings.show_cursor = showCursor;
    const { sceneItemTransform: tr } = await obs.call('GetSceneItemTransform', { sceneName: scene, sceneItemId: it.sceneItemId });
    const { sceneItemIndex } = await obs.call('GetSceneItemIndex', { sceneName: scene, sceneItemId: it.sceneItemId });
    await obs.call('RemoveInput', { inputName: name });
    // RemoveInput is asynchronous inside OBS; wait until the name is free.
    for (let i = 0; i < 20; i++) {
      const { inputs } = await obs.call('GetInputList', { inputKind: 'screen_capture' });
      if (!inputs.some(x => x.inputName === name)) break;
      await sleep(100);
    }
    const { sceneItemId } = await obs.call('CreateInput', {
      sceneName: scene, inputName: name, inputKind: 'screen_capture', inputSettings, sceneItemEnabled: it.sceneItemEnabled,
    });
    await obs.call('SetSceneItemTransform', { sceneName: scene, sceneItemId,
      sceneItemTransform: Object.fromEntries(TRANSFORM_KEYS.filter(k => tr[k] !== undefined).map(k => [k, tr[k]])) });
    await obs.call('SetSceneItemIndex', { sceneName: scene, sceneItemId, sceneItemIndex }).catch(() => {});
    n++;
  }
  if (n) log(`recreated ${n} screen capture source(s) so OBS sees the new browser process`);
  return n;
}

/** Share of non-black pixels in the current program output (0..1), from a small BMP screenshot. */
export async function programCoverage(obs, env) {
  const { imageData } = await obs.call('GetSourceScreenshot', { sourceName: env.OBS_SCENE, imageFormat: 'bmp', imageWidth: 192, imageHeight: 108 });
  const buf = Buffer.from(imageData.slice(imageData.indexOf(',') + 1), 'base64');
  const off = buf.readUInt32LE(10), w = buf.readInt32LE(18), h = Math.abs(buf.readInt32LE(22)), bpp = buf.readUInt16LE(28);
  const bytes = bpp / 8, stride = Math.ceil((w * bytes) / 4) * 4;
  let lit = 0, total = 0;
  // Skip the top 8% (menu bar is captured even when no app window is).
  for (let y = 0; y < h; y++) {
    const rowFromTop = buf.readInt32LE(22) > 0 ? h - 1 - y : y;
    if (rowFromTop < h * 0.08) continue;
    for (let x = 0; x < w; x++) {
      const i = off + y * stride + x * bytes;
      if (buf[i] + buf[i + 1] + buf[i + 2] > 30) lit++;
      total++;
    }
  }
  return total ? lit / total : 0;
}

/** Make sure OBS actually sees the browser before recording; refresh the capture if not. */
export async function ensureCaptureVisible(obs, env, log, { minCoverage = 0.05, timeoutMs = 8000, showCursor } = {}) {
  await refreshAppCapture(obs, env, log, { showCursor });
  const deadline = Date.now() + timeoutMs;
  let cov = 0, refreshedAgain = false;
  while (Date.now() < deadline) {
    await sleep(500);
    cov = await programCoverage(obs, env);
    if (cov >= minCoverage) { log(`capture shows the browser (${Math.round(cov * 100)}% of frame has content)`); return cov; }
    if (!refreshedAgain && Date.now() > deadline - timeoutMs / 2) { await refreshAppCapture(obs, env, log, { showCursor }); refreshedAgain = true; }
  }
  throw new Error(`OBS capture of scene "${env.OBS_SCENE}" is still empty (${Math.round(cov * 100)}% of frame has content). ` +
    `Check OBS has Screen & System Audio Recording permission (录屏与系统录音) and its source targets the browser app (bundle id com.google.chrome.for.testing), ` +
    `and that the browser window is on the captured display. OBS logs (~/Library/Application Support/obs-studio/logs/, line "Permission for screen capture") ` +
    `show the permission state; node scripts/doctor.mjs checks the rest.`);
}

/** Start recording and resolve only once OBS reports OBS_WEBSOCKET_OUTPUT_STARTED. */
export async function startRecording(obs, timeoutMs = 20000) {
  const started = waitForEvent(obs, 'RecordStateChanged', e => e.outputState === 'OBS_WEBSOCKET_OUTPUT_STARTED', timeoutMs);
  try { await obs.call('StartRecord'); }
  catch (e) { started.cancel(); throw e; }
  await started;
}

/** Stop recording if it is active (or starting) and return the finished file path, or null. */
export async function stopRecording(obs, timeoutMs = 60000) {
  let status = await obs.call('GetRecordStatus');
  if (!status.outputActive) {
    // StartRecord may have been sent but the output not up yet; give it a moment.
    await sleep(2000);
    status = await obs.call('GetRecordStatus');
    if (!status.outputActive) return null;
  }
  const stopped = waitForEvent(obs, 'RecordStateChanged', e => e.outputState === 'OBS_WEBSOCKET_OUTPUT_STOPPED', timeoutMs);
  let outputPath = null;
  try { ({ outputPath } = await obs.call('StopRecord')); }
  catch (e) { stopped.cancel(); throw e; }
  const ev = await stopped;
  return outputPath || ev.outputPath || null;
}
