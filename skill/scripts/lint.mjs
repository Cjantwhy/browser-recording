// Semantic checks on a schema-valid timeline: mistakes that pass the schema but break or spoil a recording.
// Each finding: { level: 'error' | 'warn', rule, step (1-based or null), message }. Errors block a run.
// `manifests` (optional): parsed manifest.json per configured extension, in config order.
import { parseCombo } from './oskeys.mjs';

const asList = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
const surfaceOf = s => (s.action.startsWith('popup') ? 'popup' : s.action.startsWith('panel') ? 'sidepanel' : s.target ?? 'page');
const POPUP_CLOSERS = new Set(['osClick', 'osKey', 'goto']);
const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'scroll',
  'openPopup', 'openSidePanel', 'osClick', 'osKey']);
const BOOKKEEPING = new Set(['waitFor', 'screenshot', 'wait']);
const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType']);
export const MIN_VISIBLE_GAP_MS = 400;

export function lintTimeline(tl, { manifests = null } = {}) {
  const out = [];
  const add = (level, rule, step, message) => out.push({ level, rule, step, message });
  const steps = tl.steps;
  let popupOpen = false, popupClosedBy = null, panelMaybeOpen = false, lastAt = -1;

  steps.forEach((s, i) => {
    const n = i + 1, surf = surfaceOf(s), ext = s.extension ?? 0;
    const m = manifests ? manifests[ext] : undefined;

    if (manifests && ['openPopup', 'openSidePanel', 'extensionEval'].includes(s.action) && !m)
      add('error', 'extension-index', n, `${s.action}: no extension #${ext} (${manifests.length} configured)`);

    if (surf === 'popup' && !['openPopup'].includes(s.action) && !popupOpen)
      add('error', 'popup-closed', n, popupClosedBy
        ? `${s.action} acts in the popup, but step ${popupClosedBy.n} (${popupClosedBy.action}) closed it: the popup closes when it loses focus. Add an openPopup step before this one`
        : `${s.action} acts in the popup, but no openPopup step comes before it`);
    if (surf === 'sidepanel' && s.action !== 'openSidePanel' && !panelMaybeOpen)
      add('error', 'panel-not-open', n, `${s.action} acts in the side panel, but no openSidePanel (or popup click that opens it) comes before it`);

    if (s.action === 'openPopup') {
      popupOpen = true; popupClosedBy = null;
      if (m && !m.action?.default_popup) add('error', 'no-popup', n, `extension #${ext} has no action.default_popup${m.side_panel ? ' (it has a side panel: use openSidePanel)' : ''}`);
    }
    if (POPUP_CLOSERS.has(s.action) && popupOpen) { popupOpen = false; popupClosedBy = { n, action: s.action }; }
    if (s.action === 'openSidePanel') {
      panelMaybeOpen = true;
      if (m && !m.side_panel?.default_path) add('error', 'no-side-panel', n, `extension #${ext} has no side_panel.default_path`);
    }
    if (s.action === 'popupClick' || (s.action === 'click' && s.target === 'popup')) panelMaybeOpen = true;

    if (s.action === 'extensionEval') {
      if (/sidePanel\s*\.\s*open\s*\(/.test(s.expression))
        add('error', 'sidepanel-no-gesture', n, 'chrome.sidePanel.open() needs a user gesture and fails in extensionEval; use openSidePanel, or popupClick a button that opens it');
      if (m && !m.background?.service_worker) add('error', 'no-service-worker', n, `extensionEval needs a background.service_worker in extension #${ext}`);
    }
    if (s.action === 'osKey') for (const k of asList(s.keys)) {
      try { parseCombo(k); } catch (e) { add('error', 'bad-key', n, e.message); }
    }

    if (s.label != null && BOOKKEEPING.has(s.action))
      add('warn', 'labelled-bookkeeping', n, `${s.action} has a label, so it becomes a subtitle; leave bookkeeping steps unlabelled`);
    if (s.label != null && VISIBLE.has(s.action) && i > 0 && s.delay !== undefined && s.delay < MIN_VISIBLE_GAP_MS)
      add('warn', 'fast-pacing', n, `labelled visible step only ${s.delay}ms after the previous one; viewers need ~800-1500ms`);
    if (s.at !== undefined) {
      if (s.at < lastAt) add('warn', 'at-backwards', n, `at=${s.at} is earlier than a previous step's at=${lastAt}; this step will start late`);
      lastAt = Math.max(lastAt, s.at);
    }
    if (s.action === 'osClick' && s.y < 5) add('warn', 'menubar-zone', n, 'osClick at y < 5 reveals an auto-hidden menu bar');
  });

  if (steps.some(s => ACTS.has(s.action)) && !steps.some(s => s.action === 'waitFor'))
    add('warn', 'no-verification', null, 'no waitFor step: add one after key actions so a broken demo fails instead of recording silently');
  return out;
}

export function formatFindings(findings) {
  return findings.map(f => `${f.level === 'error' ? 'error' : 'warning'}${f.step ? ` steps[${f.step - 1}]` : ''} [${f.rule}]: ${f.message}`);
}
