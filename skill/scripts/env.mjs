// Minimal .env loader: KEY=VALUE lines, # comments. process.env wins over the file.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function loadEnv(file = path.join(SKILL_DIR, '.env')) {
  const env = {};
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      let v = m[2];
      if (/^(['"]).*\1$/.test(v)) v = v.slice(1, -1);
      env[m[1]] = v;
    }
  }
  for (const k of Object.keys(env)) if (process.env[k] !== undefined) env[k] = process.env[k];
  return env;
}
