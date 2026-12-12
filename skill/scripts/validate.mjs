// Timeline validation driven by timeline.schema.json (the single source of truth): interprets the subset of
// JSON Schema the file uses and returns readable error strings. Semantic checks live in lint.mjs.
import { loadSchema } from './reference.mjs';

const schema = loadSchema();
const defs = schema.$defs;
const resolve = p => (p?.$ref ? defs[p.$ref.split('/').pop()] : p);
const COMMON = defs.common; // at, delay, label, timeout: branches list them as {} and inherit these

export const ACTIONS = {};
for (const b of defs.step.oneOf) {
  const names = b.properties.action.const ? [b.properties.action.const] : b.properties.action.enum;
  const props = {};
  for (const [k, p] of Object.entries(b.properties)) if (k !== 'action') props[k] = Object.keys(p).length ? resolve(p) : COMMON[k];
  for (const n of names) ACTIONS[n] = { req: b.required.filter(k => k !== 'action'), props };
}
const CONFIG = defs.config.properties;
const EXCLUSIVE = defs.timing.not.required; // ["at", "delay"]

const typeOk = (t, v) => (t === 'integer' ? Number.isInteger(v) : t === 'array' ? Array.isArray(v)
  : t === 'object' ? v !== null && typeof v === 'object' && !Array.isArray(v) : typeof v === t);
const article = t => (t === 'integer' || t === 'array' || t === 'object' ? `an ${t}` : t === 'boolean' ? 'boolean' : `a ${t}`);

function checkValue(p, v, where) {
  if (p.oneOf) {
    if (p.oneOf.some(o => checkValue(o, v, where).length === 0)) return [];
    return [`${where} must be ${p.oneOf.map(o => (o.type === 'array' ? `a${o.minItems ? ' non-empty' : 'n'} array of ${o.items.type}s` : article(o.type))).join(' or ')}`];
  }
  if (p.enum && !p.enum.includes(v)) return [`${where} must be one of ${p.enum.map(e => JSON.stringify(e)).join(', ')}`];
  if (p.const !== undefined && v !== p.const) return [`${where} must be ${JSON.stringify(p.const)}`];
  if (p.type && !typeOk(p.type, v)) return [`${where} must be ${article(p.type)}`];
  if (p.minimum !== undefined && v < p.minimum) return [`${where} must be >= ${p.minimum}`];
  if (p.pattern && !new RegExp(p.pattern).test(v)) return [`${where} must match ${p.pattern} (e.g. ${p.pattern.includes('-?') ? '"0,0"' : '"1280,720"'})`];
  if (p.minItems !== undefined && v.length < p.minItems) return [`${where} must have at least ${p.minItems} item(s)`];
  if (p.items) return v.flatMap((x, i) => checkValue(p.items, x, `${where}[${i}]`));
  return [];
}

export function validateTimeline(tl) {
  const errs = [];
  if (!tl || typeof tl !== 'object' || Array.isArray(tl)) return ['timeline must be a JSON object'];
  for (const k of Object.keys(tl)) if (!(k in schema.properties)) errs.push(`unknown top-level key "${k}"`);
  if (tl.title !== undefined && typeof tl.title !== 'string') errs.push('title must be a string');
  if (tl.config !== undefined) {
    if (!typeOk('object', tl.config)) errs.push('config must be an object');
    else for (const [k, v] of Object.entries(tl.config)) {
      if (!(k in CONFIG)) errs.push(`config: unknown key "${k}" (known: ${Object.keys(CONFIG).join(', ')})`);
      else errs.push(...checkValue(CONFIG[k], v, `config.${k}`));
    }
  }
  if (!Array.isArray(tl.steps) || tl.steps.length === 0) { errs.push('steps must be a non-empty array'); return errs; }
  tl.steps.forEach((s, i) => {
    const p = `steps[${i}]`;
    if (!typeOk('object', s)) { errs.push(`${p} must be an object`); return; }
    const spec = ACTIONS[s.action];
    if (!spec) { errs.push(`${p}: unknown action ${JSON.stringify(s.action)} (known: ${Object.keys(ACTIONS).join(', ')})`); return; }
    for (const k of spec.req) if (s[k] === undefined) errs.push(`${p} (${s.action}): missing "${k}"`);
    for (const [k, v] of Object.entries(s)) {
      if (k === 'action') continue;
      if (!(k in spec.props)) errs.push(`${p} (${s.action}): unknown key "${k}" (allowed: ${Object.keys(spec.props).join(', ')})`);
      else errs.push(...checkValue(spec.props[k], v, `${p}: "${k}"`));
    }
    if (EXCLUSIVE.every(k => s[k] !== undefined)) errs.push(`${p}: set either "${EXCLUSIVE.join('" or "')}", not both`);
  });
  return errs;
}
