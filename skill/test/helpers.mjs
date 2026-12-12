import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const REPO = path.resolve(SKILL, '..');
export const read = p => fs.readFileSync(p, 'utf8');
/** Every *.json timeline in the repo (has a "steps" array), skipping node_modules and test fixtures meant to be invalid. */
export function timelines(dir = REPO, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', 'eval'].includes(e.name) || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) timelines(p, out);
    else if (e.name.endsWith('.json') && !e.name.startsWith('invalid-')) {
      try { const j = JSON.parse(read(p)); if (Array.isArray(j.steps)) out.push({ path: p, json: j }); } catch {}
    }
  }
  return out;
}
