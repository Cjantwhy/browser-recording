// Dependency-free validator mirroring timeline.schema.json. Returns a list of error strings.
const COMMON = ['action', 'at', 'delay', 'label', 'timeout'];
const TARGET = ['target'];
export const ACTIONS = {
  wait: { req: ['ms'], opt: [] },
  goto: { req: ['url'], opt: ['waitUntil'] },
  click: { req: ['selector'], opt: [...TARGET, 'button', 'double'] },
  popupClick: { req: ['selector'], opt: ['button', 'double'] },
  type: { req: ['selector', 'text'], opt: [...TARGET, 'clear', 'charDelay', 'pressEnter'] },
  popupType: { req: ['selector', 'text'], opt: ['clear', 'charDelay', 'pressEnter'] },
  panelClick: { req: ['selector'], opt: ['button', 'double'] },
  panelType: { req: ['selector', 'text'], opt: ['clear', 'charDelay', 'pressEnter'] },
  openSidePanel: { req: [], opt: ['extension'] },
  scroll: { req: [], opt: [...TARGET, 'x', 'y', 'selector', 'smooth', 'duration'] },
  openPopup: { req: [], opt: ['extension'] },
  osClick: { req: ['x', 'y'], opt: ['button', 'double', 'easing'] },
  osKey: { req: ['keys'], opt: [] },
  screenshot: { req: [], opt: [...TARGET, 'name', 'fullPage'] },
  mark: { req: ['label'], opt: [] },
  waitFor: { req: ['selector'], opt: [...TARGET, 'hidden'] },
  extensionEval: { req: ['expression'], opt: ['extension'] },
};
const CONFIG_KEYS = ['extension', 'fakeCursor', 'windowSize', 'windowPosition', 'defaultDelay', 'leadMs',
  'tailMs', 'cursorMoveMs', 'typeDelay', 'stepTimeout', 'showSystemCursor'];
const INT_KEYS = ['at', 'delay', 'timeout', 'ms', 'x', 'y', 'duration', 'charDelay', 'easing', 'extension'];
const NONNEG = ['at', 'delay', 'timeout', 'ms', 'duration', 'charDelay', 'easing', 'extension'];
const BOOL_KEYS = ['double', 'clear', 'pressEnter', 'smooth', 'fullPage', 'hidden'];
const STR_KEYS = ['url', 'selector', 'text', 'label', 'name', 'expression'];

export function validateTimeline(tl) {
  const errs = [];
  if (!tl || typeof tl !== 'object' || Array.isArray(tl)) return ['timeline must be a JSON object'];
  for (const k of Object.keys(tl)) if (!['$schema', 'title', 'config', 'steps'].includes(k)) errs.push(`unknown top-level key "${k}"`);
  if (tl.config !== undefined) {
    if (typeof tl.config !== 'object' || Array.isArray(tl.config)) errs.push('config must be an object');
    else for (const k of Object.keys(tl.config)) if (!CONFIG_KEYS.includes(k)) errs.push(`config: unknown key "${k}"`);
    const c = tl.config || {};
    for (const k of ['windowSize']) if (c[k] !== undefined && !/^\d+,\d+$/.test(c[k])) errs.push(`config.${k} must look like "1280,720"`);
    if (c.windowPosition !== undefined && !/^-?\d+,-?\d+$/.test(c.windowPosition)) errs.push('config.windowPosition must look like "0,0"');
    for (const k of ['fakeCursor', 'showSystemCursor']) if (c[k] !== undefined && typeof c[k] !== 'boolean') errs.push(`config.${k} must be boolean`);
    for (const k of ['defaultDelay', 'leadMs', 'tailMs', 'cursorMoveMs', 'typeDelay', 'stepTimeout'])
      if (c[k] !== undefined && !(Number.isInteger(c[k]) && c[k] >= 0)) errs.push(`config.${k} must be a non-negative integer`);
    if (c.extension !== undefined && !(typeof c.extension === 'string' || (Array.isArray(c.extension) && c.extension.every(e => typeof e === 'string'))))
      errs.push('config.extension must be a string or array of strings');
  }
  if (!Array.isArray(tl.steps) || tl.steps.length === 0) { errs.push('steps must be a non-empty array'); return errs; }
  tl.steps.forEach((s, i) => {
    const p = `steps[${i}]`;
    if (!s || typeof s !== 'object') { errs.push(`${p} must be an object`); return; }
    const spec = ACTIONS[s.action];
    if (!spec) { errs.push(`${p}: unknown action "${s.action}" (known: ${Object.keys(ACTIONS).join(', ')})`); return; }
    for (const k of spec.req) if (s[k] === undefined) errs.push(`${p} (${s.action}): missing "${k}"`);
    for (const k of Object.keys(s)) if (!COMMON.includes(k) && !spec.req.includes(k) && !spec.opt.includes(k))
      errs.push(`${p} (${s.action}): unknown key "${k}"`);
    if (s.at !== undefined && s.delay !== undefined) errs.push(`${p}: set either "at" or "delay", not both`);
    for (const k of INT_KEYS) if (s[k] !== undefined && !Number.isInteger(s[k])) errs.push(`${p}: "${k}" must be an integer`);
    for (const k of NONNEG) if (Number.isInteger(s[k]) && s[k] < 0) errs.push(`${p}: "${k}" must be >= 0`);
    if (s.timeout !== undefined && s.timeout < 100) errs.push(`${p}: "timeout" must be >= 100`);
    for (const k of BOOL_KEYS) if (s[k] !== undefined && typeof s[k] !== 'boolean') errs.push(`${p}: "${k}" must be boolean`);
    for (const k of STR_KEYS) if (s[k] !== undefined && typeof s[k] !== 'string') errs.push(`${p}: "${k}" must be a string`);
    if (s.target !== undefined && !['page', 'popup', 'sidepanel'].includes(s.target)) errs.push(`${p}: "target" must be "page", "popup" or "sidepanel"`);
    if (s.button !== undefined) {
      const ok = s.action === 'osClick' ? ['left', 'right'] : ['left', 'right', 'middle'];
      if (!ok.includes(s.button)) errs.push(`${p}: "button" must be one of ${ok.join(', ')}`);
    }
    if (s.waitUntil !== undefined && !['load', 'domcontentloaded', 'networkidle0', 'networkidle2'].includes(s.waitUntil))
      errs.push(`${p}: bad "waitUntil"`);
    if (s.action === 'osKey' && !(typeof s.keys === 'string' || (Array.isArray(s.keys) && s.keys.length && s.keys.every(k => typeof k === 'string'))))
      errs.push(`${p}: "keys" must be a string or non-empty array of strings`);
  });
  return errs;
}
