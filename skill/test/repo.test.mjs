// Repo-wide invariants: things that used to be prose rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { SKILL, REPO, read, timelines } from './helpers.mjs';
import { validateTimeline } from '../scripts/validate.mjs';
import { lintTimeline } from '../scripts/lint.mjs';
import { OPTIONS, HELP } from '../scripts/cli.mjs';
import { renderReference, loadSchema, SCHEMA_PATH } from '../scripts/reference.mjs';

const SKILL_BUDGET = 1000; // more prose must first win the ablation eval (eval/PROTOCOL.md)
const scripts = fs.readdirSync(path.join(SKILL, 'scripts')).filter(f => f.endsWith('.mjs'));

test('every timeline in the repo is valid, lint-error-free, and its $schema points at the real schema', () => {
  const all = timelines();
  assert.ok(all.length >= 4);
  for (const { path: p, json } of all) {
    assert.deepEqual(validateTimeline(json), [], p);
    const errs = lintTimeline(json).filter(f => f.level === 'error');
    assert.deepEqual(errs, [], p);
    // Relative and inside the repo: a path through ~/.claude/skills only works on one machine.
    if (json.$schema) assert.equal(path.resolve(path.dirname(p), json.$schema), SCHEMA_PATH, `${p} $schema must be a repo-relative path to the schema`);
  }
});
test('every CLI option is documented in --help', () => {
  for (const k of Object.keys(OPTIONS)) assert.ok(HELP.includes(`--${k}`), `--${k} missing from HELP`);
});
test('--reference covers every action, config key and description', () => {
  const s = loadSchema(), ref = renderReference(s);
  for (const b of s.$defs.step.oneOf) {
    assert.ok(b.description, `schema branch ${JSON.stringify(b.properties.action)} needs a description`);
    for (const n of b.properties.action.enum ?? [b.properties.action.const]) assert.ok(ref.includes(n), n);
  }
  for (const k of Object.keys(s.$defs.config.properties)) assert.ok(ref.includes(k), k);
});
test('no script calls GetInputPropertiesListPropertyItems (crashed OBS 33.0.3 on the screen_capture source)', () => {
  for (const f of scripts) assert.doesNotMatch(read(path.join(SKILL, 'scripts', f)), /call\(\s*['"`]GetInputPropertiesListPropertyItems/, f);
});
test('puppeteer launch keeps our signal handlers and hides the automation bar', () => {
  const run = read(path.join(SKILL, 'scripts/run.mjs'));
  for (const k of ['handleSIGINT: false', 'handleSIGTERM: false', 'handleSIGHUP: false', "'--enable-automation'", 'pipe: true'])
    assert.ok(run.includes(k), `run.mjs launch must have ${k}`);
});
test('cleanup stops the recording before closing the browser', () => {
  const run = read(path.join(SKILL, 'scripts/run.mjs'));
  const body = run.slice(run.indexOf('function cleanup()'));
  assert.ok(body.indexOf('stopRecording(obs)') < body.indexOf('browser.close()'));
});
test('secrets stay out of git', () => {
  assert.match(read(path.join(REPO, '.gitignore')), /^\.env$/m);
  for (const { path: p } of timelines()) assert.doesNotMatch(read(p), /obs-?password|OBS_WS_PASSWORD/i, p);
});
test('agent-facing markdown: referenced repo paths exist, skill text stays within its byte budget', () => {
  const mds = [];
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (['node_modules', '.git', 'eval'].includes(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (e.name.endsWith('.md')) mds.push(p);
  } };
  walk(REPO);
  for (const md of mds) {
    for (const [, ref] of read(md).matchAll(/`((?:scripts|examples|test|skill|marginpulse)\/[\w./-]+)/g)) {
      const hit = [path.dirname(md), SKILL, REPO].some(base => fs.existsSync(path.join(base, ref)));
      assert.ok(hit, `${path.relative(REPO, md)} references missing path ${ref}`);
    }
  }
  if (!fs.existsSync(path.join(SKILL, 'SKILL.md'))) return; // tool used without the skill wrapper
  const skill = read(path.join(SKILL, 'SKILL.md'));
  const fm = skill.match(/^---\nname: (.+)\ndescription: (.+)\n---\n/);
  assert.ok(fm, 'SKILL.md frontmatter with name and description');
  assert.equal(fm[1], 'browser-recording');
  assert.ok(Buffer.byteLength(skill) <= SKILL_BUDGET, `SKILL.md is ${Buffer.byteLength(skill)} bytes > ${SKILL_BUDGET}`);
});

const README_BUDGET = 3500; // for people landing on GitHub; options, actions and fixes stay in --help, --reference and doctor
test('README stays short and matches the code: flags, timeline examples, paths', () => {
  const md = read(path.join(REPO, 'README.md'));
  assert.ok(Buffer.byteLength(md) <= README_BUDGET, `README.md is ${Buffer.byteLength(md)} bytes > ${README_BUDGET}`);
  for (const [, flag] of md.matchAll(/(?<![\w-])--([a-z][\w-]*)/g))
    assert.ok(flag in OPTIONS, `README mentions --${flag}, which run.mjs does not accept`);
  const blocks = [...md.matchAll(/```json\n([\s\S]*?)```/g)].map(m => JSON.parse(m[1]));
  assert.ok(blocks.length >= 1, 'README shows a timeline');
  for (const tl of blocks) {
    assert.deepEqual(validateTimeline(tl), [], 'README timeline is valid');
    assert.deepEqual(lintTimeline(tl).filter(f => f.level === 'error'), [], 'README timeline has no lint errors');
  }
  // Paths in prose and in code blocks; commands after `cd skill` resolve inside skill/.
  // Generated files that git ignores (skill/.env from setup.sh) exist only after setup.
  const ignored = ref => spawnSync('git', ['check-ignore', '-q', ref], { cwd: REPO }).status === 0;
  for (const [, ref] of md.matchAll(/(?:^|[\s`(])((?:skill|eval|docs|scripts|examples)\/[\w./-]*\w)/gm)) {
    if (ignored(ref)) continue;
    assert.ok([REPO, SKILL].some(b => fs.existsSync(path.join(b, ref))), `README references missing path ${ref}`);
  }
  for (const f of ['AGENTS.md', '.github/workflows/test.yml', '.githooks/pre-commit'])
    assert.ok(!md.includes(f) || fs.existsSync(path.join(REPO, f)), `README references missing ${f}`);
});

test('headed runs put a static window behind the browser (else the translucent tab strip flickers with whatever is behind)', () => {
  const src = read(path.join(SKILL, 'scripts/run.mjs'));
  const launch = src.indexOf('page = (await browser.pages())[0]');
  assert.ok(src.indexOf('if (!headless) await addBackdropWindow(page);', launch) > launch, 'backdrop added right after the main page');
  assert.match(src, /Target\.createTarget', \{ url: 'about:blank', newWindow: true, background: true \}/);
});
