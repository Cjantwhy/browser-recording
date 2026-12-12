import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCombo } from '../scripts/oskeys.mjs';

test('parseCombo', () => {
  assert.deepEqual(parseCombo('cmd+shift+t'), { code: 17, mods: ['cmd', 'shift'] });
  assert.deepEqual(parseCombo('Escape'), { code: 53, mods: [] });
  assert.deepEqual(parseCombo('option+up'), { code: 126, mods: ['alt'] });
  assert.deepEqual(parseCombo('cmd++'), { code: 24, mods: ['cmd'] });
  assert.throws(() => parseCombo('hyper+a'), /unknown modifier/);
  assert.throws(() => parseCombo('cmd+f20'), /unknown key/);
});
