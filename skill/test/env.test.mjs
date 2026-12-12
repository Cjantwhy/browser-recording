import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadEnv } from '../scripts/env.mjs';

test('process.env wins over .env, and works without a .env file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'br-env-'));
  const file = path.join(dir, '.env');
  fs.writeFileSync(file, 'A_FROM_FILE=file\nBR_TEST_BOTH="file"\n');
  process.env.BR_TEST_BOTH = 'env';
  process.env.BR_TEST_ONLY_ENV = 'env';
  try {
    const e = loadEnv(file);
    assert.equal(e.A_FROM_FILE, 'file');
    assert.equal(e.BR_TEST_BOTH, 'env');
    assert.equal(e.BR_TEST_ONLY_ENV, 'env');
    assert.equal(loadEnv(path.join(dir, 'missing.env')).BR_TEST_ONLY_ENV, 'env');
  } finally { delete process.env.BR_TEST_BOTH; delete process.env.BR_TEST_ONLY_ENV; }
});
