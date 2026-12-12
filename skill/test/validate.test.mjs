import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateTimeline, ACTIONS } from '../scripts/validate.mjs';
import { loadSchema } from '../scripts/reference.mjs';

const ok = steps => assert.deepEqual(validateTimeline({ steps }), []);
const bad = (steps, re, config) => {
  const errs = validateTimeline({ steps, ...(config ? { config } : {}) });
  assert.ok(errs.some(e => re.test(e)), `expected ${re} in ${JSON.stringify(errs)}`);
};

test('every schema action is known to the validator', () => {
  const names = loadSchema().$defs.step.oneOf.flatMap(b => b.properties.action.const ? [b.properties.action.const] : b.properties.action.enum);
  assert.deepEqual(Object.keys(ACTIONS).sort(), names.sort());
});
test('accepts valid steps', () => {
  ok([{ action: 'goto', url: 'https://x', at: 0, label: 'a' }, { action: 'click', selector: '#a', target: 'popup', delay: 5 },
    { action: 'osKey', keys: ['cmd+l', 'esc'] }, { action: 'osClick', x: 1, y: 2, button: 'right' }, { action: 'mark', label: 'x' }]);
});
test('rejects bad steps with readable messages', () => {
  bad([{ action: 'nope' }], /unknown action "nope"/);
  bad([{ action: 'click' }], /missing "selector"/);
  bad([{ action: 'click', selector: '#a', foo: 1 }], /unknown key "foo"/);
  bad([{ action: 'wait', ms: 1, at: 0, delay: 0 }], /either "at" or "delay"/);
  bad([{ action: 'wait', ms: -1 }], /"ms" must be >= 0/);
  bad([{ action: 'wait', ms: 1.5 }], /"ms" must be an integer/);
  bad([{ action: 'wait', ms: 1, timeout: 50 }], /"timeout" must be >= 100/);
  bad([{ action: 'osClick', x: 1, y: 1, button: 'middle' }], /"button" must be one of/);
  bad([{ action: 'osKey', keys: [] }], /"keys" must be/);
  bad([{ action: 'mark' }], /missing "label"/);
  bad([{ action: 'type', selector: '#a', text: 'x', clear: 'yes' }], /"clear" must be boolean/);
  bad([{ action: 'wait', ms: 1 }], /config\.windowSize must match/, { windowSize: '1280x720' });
  bad([{ action: 'wait', ms: 1 }], /config: unknown key "bogus"/, { bogus: 1 });
  assert.deepEqual(validateTimeline({ steps: [] }), ['steps must be a non-empty array']);
});
