import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lintTimeline } from '../scripts/lint.mjs';

const rules = (steps, opts) => lintTimeline({ steps }, opts).map(f => `${f.level}:${f.rule}${f.step ? `@${f.step}` : ''}`);
const POPUP = { action: { default_popup: 'p.html' }, background: { service_worker: 'sw.js' } };
const PANEL = { side_panel: { default_path: 's.html' }, background: { service_worker: 'sw.js' } };

test('popup actions after a focus-stealing step need a new openPopup', () => {
  assert.deepEqual(rules([{ action: 'openPopup' }, { action: 'popupClick', selector: '#a' }, { action: 'waitFor', selector: '#x', target: 'popup' }]), []);
  for (const closer of [{ action: 'goto', url: 'u' }, { action: 'osKey', keys: 'esc' }, { action: 'osClick', x: 9, y: 9 }])
    assert.ok(rules([{ action: 'openPopup' }, closer, { action: 'popupClick', selector: '#a' }, { action: 'waitFor', selector: '#x' }]).includes('error:popup-closed@3'));
  assert.ok(rules([{ action: 'screenshot', target: 'popup' }]).includes('error:popup-closed@1'));
});
test('side panel actions need openSidePanel or a popup click first', () => {
  assert.ok(rules([{ action: 'panelClick', selector: '#a' }]).includes('error:panel-not-open@1'));
  assert.ok(!rules([{ action: 'openPopup' }, { action: 'popupClick', selector: '#open' }, { action: 'panelClick', selector: '#a' }]).some(r => r.includes('panel-not-open')));
});
test('sidePanel.open() in extensionEval is an error', () => {
  assert.ok(rules([{ action: 'extensionEval', expression: 'chrome.sidePanel.open({windowId: 1})' }]).includes('error:sidepanel-no-gesture@1'));
});
test('manifest-aware checks', () => {
  assert.ok(rules([{ action: 'openPopup' }], { manifests: [PANEL] }).includes('error:no-popup@1'));
  assert.ok(rules([{ action: 'openSidePanel' }], { manifests: [POPUP] }).includes('error:no-side-panel@1'));
  assert.ok(rules([{ action: 'openPopup', extension: 1 }], { manifests: [POPUP] }).includes('error:extension-index@1'));
  assert.ok(rules([{ action: 'extensionEval', expression: '1' }], { manifests: [{ action: { default_popup: 'p' } }] }).includes('error:no-service-worker@1'));
  assert.deepEqual(rules([{ action: 'openPopup' }, { action: 'popupClick', selector: '#a' }, { action: 'waitFor', selector: '#b', target: 'popup' }], { manifests: [POPUP] }), []);
});
test('bad osKey names are errors', () => {
  assert.ok(rules([{ action: 'osKey', keys: 'cmd+banana' }]).includes('error:bad-key@1'));
});
test('style warnings', () => {
  const r = rules([{ action: 'goto', url: 'u', at: 5000 }, { action: 'click', selector: '#a', label: 'Click', delay: 100 },
    { action: 'waitFor', selector: '#b', label: 'Wait' }, { action: 'mark', label: 'm', at: 1000 }, { action: 'osClick', x: 5, y: 2 }]);
  for (const w of ['warn:fast-pacing@2', 'warn:labelled-bookkeeping@3', 'warn:at-backwards@4', 'warn:menubar-zone@5']) assert.ok(r.includes(w), `${w} in ${r}`);
  assert.ok(rules([{ action: 'click', selector: '#a' }]).includes('warn:no-verification'));
});
