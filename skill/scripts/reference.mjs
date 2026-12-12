// Timeline reference generated from timeline.schema.json (and the osKey key table), printed by `run.mjs --reference`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KEY_NAMES, MODIFIER_NAMES } from './oskeys.mjs';

export const SCHEMA_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), 'timeline.schema.json');
export const loadSchema = () => JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8'));
const COMMON = new Set(['action', 'label', 'timeout', 'at', 'delay']);

function typeOf(p, defs) {
  if (p.$ref) return typeOf(defs[p.$ref.split('/').pop()], defs);
  if (p.enum) return p.enum.join('|');
  if (p.oneOf) return p.oneOf.map(o => (o.type === 'array' ? `${o.items.type}[]` : o.type)).join(' or ');
  return p.type ?? 'any';
}

export function renderReference(schema = loadSchema()) {
  const defs = schema.$defs, L = [];
  L.push('TIMELINE  { "$schema"?, "title"?, "config"?, "steps": [step, ...] }   schema: scripts/timeline.schema.json', '');
  L.push('EVERY STEP');
  for (const [k, p] of Object.entries({ ...defs.timing.properties, label: defs.common.label, timeout: defs.common.timeout }))
    L.push(`  ${k.padEnd(9)} ${typeOf(p, defs).padEnd(8)} ${p.description ?? ''}`);
  L.push('  (set at or delay, not both)', '', 'ACTIONS  (key? = optional)');
  for (const b of defs.step.oneOf) {
    const names = b.properties.action.const ? [b.properties.action.const] : b.properties.action.enum;
    const keys = Object.entries(b.properties).filter(([k]) => !COMMON.has(k) || (k === 'label' && b.required.includes('label')))
      .map(([k, p]) => `${k}${b.required.includes(k) ? '' : '?'}: ${typeOf(p, defs)}${p.description ? ` (${p.description.replace(/\.$/, '')})` : ''}`);
    L.push(`  ${names.join(' / ')}`);
    if (keys.length) L.push(...keys.map(k => `      ${k}`));
    L.push(`      ${b.description}`);
  }
  L.push('', 'osKey names', `  modifiers: ${MODIFIER_NAMES.join(', ')}`, `  keys: ${KEY_NAMES.join(' ')}`, '', 'CONFIG  ' + defs.config.description);
  for (const [k, p] of Object.entries(defs.config.properties))
    L.push(`  ${k.padEnd(16)} ${typeOf(p, defs).padEnd(17)} ${p.description ?? ''}`);
  return L.join('\n');
}
