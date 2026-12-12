You are a strict, consistent reviewer. The submissions are inlined below (SD, SI, SG, SB, SA, SH, SE, SC, SF). Do not use any tools; judge only what is shown. Score each submission independently against the rubric, then reply with ONLY a JSON object mapping each label to {"score": <integer 0-5>, "reason": "<one sentence citing specifics>"}.

## Rubric
Score each submission 0-5 as a code change implementing the brief below.
5 = complete (validation/schema, runtime behaviour, plan/dry-run description, reference/lint integration where the codebase expects it, tests), consistent with the existing code's patterns, correct event semantics and pointer behaviour, clean and minimal.
4 = complete with one minor weakness. 3 = main path works but incomplete or inconsistent with the codebase. 2 = significant gaps or likely bugs. 1 = mostly missing or wrong. 0 = no meaningful change.
Each submission is a unified diff (diff.patch) against the same starting repository.

## Brief given to the author
Add a new timeline action `select` to the browser-recording tool in this repo. It chooses an option of a `<select>` element.

- Keys: `selector` (required), `value` (required, the option's value attribute), optional `target` (`page` | `popup` | `sidepanel`), plus the keys every step accepts.
- In the video the fake pointer moves to the element first, like a click, and the selection visibly changes.
- The page must receive the same `input` and `change` events a user's selection fires.

Wire it in everywhere a timeline action needs to be supported. 


======== SUBMISSION SD ========

--- diff.patch ---
diff --git a/skill/SKILL.md b/skill/SKILL.md

--- a/skill/SKILL.md
+++ b/skill/SKILL.md
@@ -85,6 +85,7 @@ Schema: `scripts/timeline.schema.json` (reference it with `"$schema"` for editor
 | `goto` | `url`, `waitUntil?` (`load`) | main tab |
 | `click` | `selector`, `target?` (`page`\|`popup`\|`sidepanel`), `button?`, `double?` | CDP click at element centre; fake pointer glides there first |
 | `type` | `selector`, `text`, `clear?`, `charDelay?` (70), `pressEnter?`, `target?` | clicks the field, then types |
+| `select` | `selector`, `value` (option's value attribute), `target?` | fake pointer glides to the `<select>`, then the option is chosen; fires `input` + `change`. Native dropdown is not opened |
 | `scroll` | `y?`, `x?` (px by) or `selector?` (into view), `smooth?` (true), `duration?` (800), `target?` | |
 | `openPopup` | `extension?` (index into config.extension, default 0) | needs a `background.service_worker` in the extension |
 | `popupClick` / `popupType` | as `click` / `type` | act inside the open popup |
diff --git a/skill/scripts/lint.mjs b/skill/scripts/lint.mjs

--- a/skill/scripts/lint.mjs
+++ b/skill/scripts/lint.mjs
@@ -6,10 +6,10 @@ import { parseCombo } from './oskeys.mjs';
 const asList = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
 const surfaceOf = s => (s.action.startsWith('popup') ? 'popup' : s.action.startsWith('panel') ? 'sidepanel' : s.target ?? 'page');
 const POPUP_CLOSERS = new Set(['osClick', 'osKey', 'goto']);
-const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'scroll',
+const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'select', 'scroll',
   'openPopup', 'openSidePanel', 'osClick', 'osKey']);
 const BOOKKEEPING = new Set(['waitFor', 'screenshot', 'wait']);
-const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType']);
+const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'select']);
 export const MIN_VISIBLE_GAP_MS = 400;
 
 export function lintTimeline(tl, { manifests = null } = {}) {
diff --git a/skill/scripts/run.mjs b/skill/scripts/run.mjs

--- a/skill/scripts/run.mjs
+++ b/skill/scripts/run.mjs
@@ -79,6 +79,7 @@ const describe = s => {
     case 'goto': return `open ${s.url}`;
     case 'click': case 'popupClick': case 'panelClick': return `${s.action} ${s.selector}`;
     case 'type': case 'popupType': case 'panelType': return `${s.action} "${s.text}" into ${s.selector}`;
+    case 'select': return `select "${s.value}" in ${s.selector}`;
     case 'scroll': return s.selector ? `scroll to ${s.selector}` : `scroll by ${s.x ?? 0},${s.y ?? 0}`;
     case 'openPopup': return 'open extension popup';
     case 'openSidePanel': return 'open extension side panel';
@@ -289,7 +290,23 @@ async function openExtensionSurface(ext, timeout, kind, open, pagePath) {
   return pg;
 }
 
-async function clickSelector(pg, step, timeout) {
+async function selectOption(pg, step, timeout) {
+  // Move the fake pointer like a click, but do not click: a native <select> popup is not capturable via CDP.
+  await clickSelector(pg, step, timeout, { click: false });
+  const chosen = await pg.$eval(step.selector, (el, value) => {
+    if (el.tagName !== 'SELECT') return 'not-select';
+    if (![...el.options].some(o => o.value === value)) return 'no-option';
+    el.focus();
+    el.value = value;
+    el.dispatchEvent(new Event('input', { bubbles: true }));
+    el.dispatchEvent(new Event('change', { bubbles: true }));
+    return 'ok';
+  }, step.value);
+  if (chosen === 'not-select') throw new Error(`select: ${step.selector} is not a <select> element`);
+  if (chosen === 'no-option') throw new Error(`select: ${step.selector} has no option with value "${step.value}"`);
+}
+
+async function clickSelector(pg, step, timeout, { click = true } = {}) {
   const el = await pg.waitForSelector(step.selector, { visible: true, timeout });
   await el.scrollIntoView().catch(() => {});
   const box = await el.boundingBox();
@@ -300,6 +317,7 @@ async function clickSelector(pg, step, timeout) {
     await moveCursor(pg, x, y, cfg.cursorMoveMs);
   }
   await pg.mouse.move(x, y);
+  if (!click) return;
   if (cfg.fakeCursor) await rippleCursor(pg, x, y);
   await pg.mouse.click(x, y, { button: step.button ?? 'left', clickCount: step.double ? 2 : 1 });
 }
@@ -326,6 +344,8 @@ async function runStep(step, timeout) {
       return;
     case 'click': case 'popupClick': case 'panelClick':
       await clickSelector(await pageFor(step), step, timeout); return;
+    case 'select':
+      await selectOption(await pageFor(step), step, timeout); return;
     case 'type': case 'popupType': case 'panelType': {
       const pg = await pageFor(step);
       await clickSelector(pg, step, timeout);
diff --git a/skill/scripts/timeline.schema.json b/skill/scripts/timeline.schema.json

--- a/skill/scripts/timeline.schema.json
+++ b/skill/scripts/timeline.schema.json
@@ -283,6 +283,35 @@
           },
           "description": "Click the field, then type text. popupType/panelType act inside the open popup/side panel."
         },
+        {
+          "type": "object",
+          "additionalProperties": false,
+          "required": [
+            "action",
+            "selector",
+            "value"
+          ],
+          "properties": {
+            "action": {
+              "const": "select"
+            },
+            "selector": {
+              "type": "string"
+            },
+            "value": {
+              "type": "string",
+              "description": "The option's value attribute."
+            },
+            "target": {
+              "$ref": "#/$defs/target"
+            },
+            "label": {},
+            "timeout": {},
+            "at": {},
+            "delay": {}
+          },
+          "description": "Choose an option of a <select>: the fake pointer glides to the element, then the value changes and the page gets input and change events (the native dropdown is not opened, since it cannot be captured via CDP)."
+        },
         {
           "type": "object",
           "additionalProperties": false,
diff --git a/skill/test/validate.test.mjs b/skill/test/validate.test.mjs

--- a/skill/test/validate.test.mjs
+++ b/skill/test/validate.test.mjs
@@ -17,6 +17,12 @@ test('accepts valid steps', () => {
   ok([{ action: 'goto', url: 'https://x', at: 0, label: 'a' }, { action: 'click', selector: '#a', target: 'popup', delay: 5 },
     { action: 'osKey', keys: ['cmd+l', 'esc'] }, { action: 'osClick', x: 1, y: 2, button: 'right' }, { action: 'mark', label: 'x' }]);
 });
+test('select needs selector and value', () => {
+  ok([{ action: 'select', selector: '#s', value: 'b', target: 'popup', label: 'Pick', delay: 5 }]);
+  bad([{ action: 'select', selector: '#s' }], /missing "value"/);
+  bad([{ action: 'select', value: 'b' }], /missing "selector"/);
+  bad([{ action: 'select', selector: '#s', value: 'b', target: 'tab' }], /"target" must be one of/);
+});
 test('rejects bad steps with readable messages', () => {
   bad([{ action: 'nope' }], /unknown action "nope"/);
   bad([{ action: 'click' }], /missing "selector"/);



======== SUBMISSION SI ========

--- diff.patch ---
diff --git a/skill/scripts/lint.mjs b/skill/scripts/lint.mjs

--- a/skill/scripts/lint.mjs
+++ b/skill/scripts/lint.mjs
@@ -6,10 +6,10 @@ import { parseCombo } from './oskeys.mjs';
 const asList = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
 const surfaceOf = s => (s.action.startsWith('popup') ? 'popup' : s.action.startsWith('panel') ? 'sidepanel' : s.target ?? 'page');
 const POPUP_CLOSERS = new Set(['osClick', 'osKey', 'goto']);
-const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'scroll',
+const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'select', 'scroll',
   'openPopup', 'openSidePanel', 'osClick', 'osKey']);
 const BOOKKEEPING = new Set(['waitFor', 'screenshot', 'wait']);
-const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType']);
+const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'select']);
 export const MIN_VISIBLE_GAP_MS = 400;
 
 export function lintTimeline(tl, { manifests = null } = {}) {
diff --git a/skill/scripts/run.mjs b/skill/scripts/run.mjs

--- a/skill/scripts/run.mjs
+++ b/skill/scripts/run.mjs
@@ -79,6 +79,7 @@ const describe = s => {
     case 'goto': return `open ${s.url}`;
     case 'click': case 'popupClick': case 'panelClick': return `${s.action} ${s.selector}`;
     case 'type': case 'popupType': case 'panelType': return `${s.action} "${s.text}" into ${s.selector}`;
+    case 'select': return `select "${s.value}" in ${s.selector}`;
     case 'scroll': return s.selector ? `scroll to ${s.selector}` : `scroll by ${s.x ?? 0},${s.y ?? 0}`;
     case 'openPopup': return 'open extension popup';
     case 'openSidePanel': return 'open extension side panel';
@@ -289,7 +290,8 @@ async function openExtensionSurface(ext, timeout, kind, open, pagePath) {
   return pg;
 }
 
-async function clickSelector(pg, step, timeout) {
+// Scroll the element into view and glide the fake pointer to its centre; returns the point.
+async function movePointerTo(pg, step, timeout) {
   const el = await pg.waitForSelector(step.selector, { visible: true, timeout });
   await el.scrollIntoView().catch(() => {});
   const box = await el.boundingBox();
@@ -300,6 +302,11 @@ async function clickSelector(pg, step, timeout) {
     await moveCursor(pg, x, y, cfg.cursorMoveMs);
   }
   await pg.mouse.move(x, y);
+  return { x, y };
+}
+
+async function clickSelector(pg, step, timeout) {
+  const { x, y } = await movePointerTo(pg, step, timeout);
   if (cfg.fakeCursor) await rippleCursor(pg, x, y);
   await pg.mouse.click(x, y, { button: step.button ?? 'left', clickCount: step.double ? 2 : 1 });
 }
@@ -339,6 +346,25 @@ async function runStep(step, timeout) {
       if (step.pressEnter) await pg.keyboard.press('Enter');
       return;
     }
+    case 'select': {
+      const pg = await pageFor(step);
+      const el = await pg.waitForSelector(step.selector, { visible: true, timeout });
+      const tag = await el.evaluate(e => e.tagName);
+      if (tag !== 'SELECT') throw new Error(`element ${step.selector} is a <${tag.toLowerCase()}>, not a <select>`);
+      // Move the fake pointer onto the element, as for a click, but do not click: a native dropdown popup
+      // is not part of the page and CDP cannot pick from it.
+      await movePointerTo(pg, step, timeout);
+      const found = await el.evaluate((e, v) => {
+        if (![...e.options].some(o => o.value === v)) return false;
+        e.focus();
+        e.value = v;
+        e.dispatchEvent(new Event('input', { bubbles: true }));
+        e.dispatchEvent(new Event('change', { bubbles: true }));
+        return true;
+      }, step.value);
+      if (!found) throw new Error(`<select> ${step.selector} has no option with value "${step.value}"`);
+      return;
+    }
     case 'scroll': {
       const pg = await pageFor(step), smooth = step.smooth ?? true;
       if (step.selector) {
diff --git a/skill/scripts/timeline.schema.json b/skill/scripts/timeline.schema.json

--- a/skill/scripts/timeline.schema.json
+++ b/skill/scripts/timeline.schema.json
@@ -283,6 +283,36 @@
           },
           "description": "Click the field, then type text. popupType/panelType act inside the open popup/side panel."
         },
+        {
+          "type": "object",
+          "additionalProperties": false,
+          "required": [
+            "action",
+            "selector",
+            "value"
+          ],
+          "properties": {
+            "action": {
+              "const": "select"
+            },
+            "selector": {
+              "type": "string",
+              "description": "CSS selector of the <select> element."
+            },
+            "value": {
+              "type": "string",
+              "description": "The value attribute of the option to choose."
+            },
+            "target": {
+              "$ref": "#/$defs/target"
+            },
+            "label": {},
+            "timeout": {},
+            "at": {},
+            "delay": {}
+          },
+          "description": "Choose an option of a <select>: the fake pointer glides to it like a click, then the value is set and input + change events fire (as a user's selection does)."
+        },
         {
           "type": "object",
           "additionalProperties": false,
diff --git a/skill/test/fixtures/rehearse.json b/skill/test/fixtures/rehearse.json

--- a/skill/test/fixtures/rehearse.json
+++ b/skill/test/fixtures/rehearse.json
@@ -3,9 +3,11 @@
   "title": "e2e rehearsal fixture",
   "config": { "extension": "../../examples/test-extension", "leadMs": 100, "defaultDelay": 100, "tailMs": 100, "cursorMoveMs": 50, "typeDelay": 5 },
   "steps": [
-    { "action": "goto", "url": "data:text/html,<input id=q><p id=out></p><script>q.oninput=()=>out.textContent=q.value</script>", "label": "Open page" },
+    { "action": "goto", "url": "data:text/html,<input id=q><p id=out></p><select id=s><option value=a>A<option value=b>B</select><p id=ev></p><script>q.oninput=()=>out.textContent=q.value;for(const t of ['input','change'])s.addEventListener(t,()=>ev.className+=t)</script>", "label": "Open page" },
     { "action": "type", "selector": "#q", "text": "hello", "label": "Type" },
     { "action": "waitFor", "selector": "#out" },
+    { "action": "select", "selector": "#s", "value": "b" },
+    { "action": "waitFor", "selector": "#ev.inputchange" },
     { "action": "openPopup", "label": "Open popup" },
     { "action": "popupClick", "selector": "#btn", "label": "Click" },
     { "action": "waitFor", "target": "popup", "selector": "body.done" },
diff --git a/skill/test/rehearse.test.mjs b/skill/test/rehearse.test.mjs

--- a/skill/test/rehearse.test.mjs
+++ b/skill/test/rehearse.test.mjs
@@ -23,7 +23,7 @@ test('rehearsal runs page, popup and service-worker steps headless', { skip }, (
   assert.match(r.stdout, /rehearsal, headless/);
   assert.equal(r.json.status, 'ok');
   assert.equal(r.json.rehearsal, true);
-  assert.equal(r.json.steps.length, 7);
+  assert.equal(r.json.steps.length, 9);
   assert.match(fs.readFileSync(path.join(r.dir, 'run.log'), 'utf8'), /result: 2/);
   const srt = fs.readFileSync(path.join(r.dir, 'subtitles.srt'), 'utf8');
   assert.equal((srt.match(/-->/g) ?? []).length, 4, 'only labelled steps get subtitles');
diff --git a/skill/test/validate.test.mjs b/skill/test/validate.test.mjs

--- a/skill/test/validate.test.mjs
+++ b/skill/test/validate.test.mjs
@@ -15,10 +15,12 @@ test('every schema action is known to the validator', () => {
 });
 test('accepts valid steps', () => {
   ok([{ action: 'goto', url: 'https://x', at: 0, label: 'a' }, { action: 'click', selector: '#a', target: 'popup', delay: 5 },
-    { action: 'osKey', keys: ['cmd+l', 'esc'] }, { action: 'osClick', x: 1, y: 2, button: 'right' }, { action: 'mark', label: 'x' }]);
+    { action: 'osKey', keys: ['cmd+l', 'esc'] }, { action: 'osClick', x: 1, y: 2, button: 'right' }, { action: 'mark', label: 'x' },
+    { action: 'select', selector: '#s', value: 'b', target: 'popup' }]);
 });
 test('rejects bad steps with readable messages', () => {
   bad([{ action: 'nope' }], /unknown action "nope"/);
+  bad([{ action: 'select', selector: '#a' }], /missing "value"/);
   bad([{ action: 'click' }], /missing "selector"/);
   bad([{ action: 'click', selector: '#a', foo: 1 }], /unknown key "foo"/);
   bad([{ action: 'wait', ms: 1, at: 0, delay: 0 }], /either "at" or "delay"/);



======== SUBMISSION SG ========

--- diff.patch ---
diff --git a/skill/SKILL.md b/skill/SKILL.md

--- a/skill/SKILL.md
+++ b/skill/SKILL.md
@@ -87,6 +87,7 @@ Schema: `scripts/timeline.schema.json` (reference it with `"$schema"` for editor
 | `type` | `selector`, `text`, `clear?`, `charDelay?` (70), `pressEnter?`, `target?` | clicks the field, then types |
 | `scroll` | `y?`, `x?` (px by) or `selector?` (into view), `smooth?` (true), `duration?` (800), `target?` | |
 | `openPopup` | `extension?` (index into config.extension, default 0) | needs a `background.service_worker` in the extension |
+| `select` | `selector`, `value` (option's value attribute), `target?` | pointer glides to the `<select>`, option is chosen; page gets `input` + `change` events |
 | `popupClick` / `popupType` | as `click` / `type` | act inside the open popup |
 | `openSidePanel` | `extension?` | triggers the toolbar action; the extension must open its panel on action click (`chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`) and declare `side_panel.default_path` |
 | `panelClick` / `panelType` | as `click` / `type` | act inside the open side panel (same as `target: "sidepanel"`) |
diff --git a/skill/scripts/lint.mjs b/skill/scripts/lint.mjs

--- a/skill/scripts/lint.mjs
+++ b/skill/scripts/lint.mjs
@@ -6,10 +6,10 @@ import { parseCombo } from './oskeys.mjs';
 const asList = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
 const surfaceOf = s => (s.action.startsWith('popup') ? 'popup' : s.action.startsWith('panel') ? 'sidepanel' : s.target ?? 'page');
 const POPUP_CLOSERS = new Set(['osClick', 'osKey', 'goto']);
-const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'scroll',
+const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'select', 'scroll',
   'openPopup', 'openSidePanel', 'osClick', 'osKey']);
 const BOOKKEEPING = new Set(['waitFor', 'screenshot', 'wait']);
-const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType']);
+const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'select']);
 export const MIN_VISIBLE_GAP_MS = 400;
 
 export function lintTimeline(tl, { manifests = null } = {}) {
diff --git a/skill/scripts/run.mjs b/skill/scripts/run.mjs

--- a/skill/scripts/run.mjs
+++ b/skill/scripts/run.mjs
@@ -79,6 +79,7 @@ const describe = s => {
     case 'goto': return `open ${s.url}`;
     case 'click': case 'popupClick': case 'panelClick': return `${s.action} ${s.selector}`;
     case 'type': case 'popupType': case 'panelType': return `${s.action} "${s.text}" into ${s.selector}`;
+    case 'select': return `select "${s.value}" in ${s.selector}`;
     case 'scroll': return s.selector ? `scroll to ${s.selector}` : `scroll by ${s.x ?? 0},${s.y ?? 0}`;
     case 'openPopup': return 'open extension popup';
     case 'openSidePanel': return 'open extension side panel';
@@ -289,7 +290,7 @@ async function openExtensionSurface(ext, timeout, kind, open, pagePath) {
   return pg;
 }
 
-async function clickSelector(pg, step, timeout) {
+async function clickSelector(pg, step, timeout, { click = true } = {}) {
   const el = await pg.waitForSelector(step.selector, { visible: true, timeout });
   await el.scrollIntoView().catch(() => {});
   const box = await el.boundingBox();
@@ -301,6 +302,7 @@ async function clickSelector(pg, step, timeout) {
   }
   await pg.mouse.move(x, y);
   if (cfg.fakeCursor) await rippleCursor(pg, x, y);
+  if (!click) return;
   await pg.mouse.click(x, y, { button: step.button ?? 'left', clickCount: step.double ? 2 : 1 });
 }
 
@@ -339,6 +341,16 @@ async function runStep(step, timeout) {
       if (step.pressEnter) await pg.keyboard.press('Enter');
       return;
     }
+    case 'select': {
+      // A native <select> dropdown is an OS popup that neither CDP clicks nor the page capture can drive,
+      // so: pointer glides + ripples on the element, then the option is chosen programmatically.
+      // Puppeteer's select() sets the option and fires the same bubbling `input` and `change` events a user's choice does.
+      const pg = await pageFor(step);
+      await clickSelector(pg, step, timeout, { click: false });
+      const chosen = await pg.select(step.selector, step.value);
+      if (!chosen.length) throw new Error(`select: ${step.selector} has no <option value="${step.value}"> (or is not a <select>)`);
+      return;
+    }
     case 'scroll': {
       const pg = await pageFor(step), smooth = step.smooth ?? true;
       if (step.selector) {
diff --git a/skill/scripts/timeline.schema.json b/skill/scripts/timeline.schema.json

--- a/skill/scripts/timeline.schema.json
+++ b/skill/scripts/timeline.schema.json
@@ -283,6 +283,35 @@
           },
           "description": "Click the field, then type text. popupType/panelType act inside the open popup/side panel."
         },
+        {
+          "type": "object",
+          "additionalProperties": false,
+          "required": [
+            "action",
+            "selector",
+            "value"
+          ],
+          "properties": {
+            "action": {
+              "const": "select"
+            },
+            "selector": {
+              "type": "string"
+            },
+            "value": {
+              "type": "string",
+              "description": "The option's value attribute."
+            },
+            "target": {
+              "$ref": "#/$defs/target"
+            },
+            "label": {},
+            "timeout": {},
+            "at": {},
+            "delay": {}
+          },
+          "description": "Choose an option of a <select>: the fake pointer glides to it like a click, the selection changes, and the page gets the same input and change events as a user's choice."
+        },
         {
           "type": "object",
           "additionalProperties": false,
diff --git a/skill/test/fixtures/rehearse.json b/skill/test/fixtures/rehearse.json

--- a/skill/test/fixtures/rehearse.json
+++ b/skill/test/fixtures/rehearse.json
@@ -6,6 +6,9 @@
     { "action": "goto", "url": "data:text/html,<input id=q><p id=out></p><script>q.oninput=()=>out.textContent=q.value</script>", "label": "Open page" },
     { "action": "type", "selector": "#q", "text": "hello", "label": "Type" },
     { "action": "waitFor", "selector": "#out" },
+    { "action": "goto", "url": "data:text/html,<select id=s><option value=a>A<option value=b>B</select><p id=ev>events</p><script>const seen=[];for(const t of ['input','change'])s.addEventListener(t,e=>{if(s.value=='b'&&e.bubbles&&seen.push(t)==2)ev.className='both'})</script>" },
+    { "action": "select", "selector": "#s", "value": "b", "label": "Select" },
+    { "action": "waitFor", "selector": "#ev.both" },
     { "action": "openPopup", "label": "Open popup" },
     { "action": "popupClick", "selector": "#btn", "label": "Click" },
     { "action": "waitFor", "target": "popup", "selector": "body.done" },
diff --git a/skill/test/rehearse.test.mjs b/skill/test/rehearse.test.mjs

--- a/skill/test/rehearse.test.mjs
+++ b/skill/test/rehearse.test.mjs
@@ -23,10 +23,10 @@ test('rehearsal runs page, popup and service-worker steps headless', { skip }, (
   assert.match(r.stdout, /rehearsal, headless/);
   assert.equal(r.json.status, 'ok');
   assert.equal(r.json.rehearsal, true);
-  assert.equal(r.json.steps.length, 7);
+  assert.equal(r.json.steps.length, 10);
   assert.match(fs.readFileSync(path.join(r.dir, 'run.log'), 'utf8'), /result: 2/);
   const srt = fs.readFileSync(path.join(r.dir, 'subtitles.srt'), 'utf8');
-  assert.equal((srt.match(/-->/g) ?? []).length, 4, 'only labelled steps get subtitles');
+  assert.equal((srt.match(/-->/g) ?? []).length, 5, 'only labelled steps get subtitles');
 });
 test('a failing step exits 1 with a failure screenshot', { skip }, () => {
   const r = run(path.join(SKILL, 'examples/selftest-failure.json'), '--rehearse');
diff --git a/skill/test/validate.test.mjs b/skill/test/validate.test.mjs

--- a/skill/test/validate.test.mjs
+++ b/skill/test/validate.test.mjs
@@ -19,6 +19,8 @@ test('accepts valid steps', () => {
 });
 test('rejects bad steps with readable messages', () => {
   bad([{ action: 'nope' }], /unknown action "nope"/);
+  ok([{ action: 'select', selector: '#s', value: 'b', target: 'popup', delay: 5 }]);
+  bad([{ action: 'select', selector: '#s' }], /missing "value"/);
   bad([{ action: 'click' }], /missing "selector"/);
   bad([{ action: 'click', selector: '#a', foo: 1 }], /unknown key "foo"/);
   bad([{ action: 'wait', ms: 1, at: 0, delay: 0 }], /either "at" or "delay"/);



======== SUBMISSION SB ========

--- diff.patch ---
diff --git a/skill/SKILL.md b/skill/SKILL.md

--- a/skill/SKILL.md
+++ b/skill/SKILL.md
@@ -85,6 +85,7 @@ Schema: `scripts/timeline.schema.json` (reference it with `"$schema"` for editor
 | `goto` | `url`, `waitUntil?` (`load`) | main tab |
 | `click` | `selector`, `target?` (`page`\|`popup`\|`sidepanel`), `button?`, `double?` | CDP click at element centre; fake pointer glides there first |
 | `type` | `selector`, `text`, `clear?`, `charDelay?` (70), `pressEnter?`, `target?` | clicks the field, then types |
+| `select` | `selector`, `value` (option's value attribute), `target?` | pointer glides to the `<select>` like a click, then the option is set and `input` + `change` fire (no native dropdown is opened) |
 | `scroll` | `y?`, `x?` (px by) or `selector?` (into view), `smooth?` (true), `duration?` (800), `target?` | |
 | `openPopup` | `extension?` (index into config.extension, default 0) | needs a `background.service_worker` in the extension |
 | `popupClick` / `popupType` | as `click` / `type` | act inside the open popup |
diff --git a/skill/scripts/lint.mjs b/skill/scripts/lint.mjs

--- a/skill/scripts/lint.mjs
+++ b/skill/scripts/lint.mjs
@@ -6,10 +6,10 @@ import { parseCombo } from './oskeys.mjs';
 const asList = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
 const surfaceOf = s => (s.action.startsWith('popup') ? 'popup' : s.action.startsWith('panel') ? 'sidepanel' : s.target ?? 'page');
 const POPUP_CLOSERS = new Set(['osClick', 'osKey', 'goto']);
-const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'scroll',
+const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'select', 'scroll',
   'openPopup', 'openSidePanel', 'osClick', 'osKey']);
 const BOOKKEEPING = new Set(['waitFor', 'screenshot', 'wait']);
-const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType']);
+const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'select']);
 export const MIN_VISIBLE_GAP_MS = 400;
 
 export function lintTimeline(tl, { manifests = null } = {}) {
diff --git a/skill/scripts/run.mjs b/skill/scripts/run.mjs

--- a/skill/scripts/run.mjs
+++ b/skill/scripts/run.mjs
@@ -79,6 +79,7 @@ const describe = s => {
     case 'goto': return `open ${s.url}`;
     case 'click': case 'popupClick': case 'panelClick': return `${s.action} ${s.selector}`;
     case 'type': case 'popupType': case 'panelType': return `${s.action} "${s.text}" into ${s.selector}`;
+    case 'select': return `select "${s.value}" in ${s.selector}`;
     case 'scroll': return s.selector ? `scroll to ${s.selector}` : `scroll by ${s.x ?? 0},${s.y ?? 0}`;
     case 'openPopup': return 'open extension popup';
     case 'openSidePanel': return 'open extension side panel';
@@ -289,7 +290,8 @@ async function openExtensionSurface(ext, timeout, kind, open, pagePath) {
   return pg;
 }
 
-async function clickSelector(pg, step, timeout) {
+// Waits for the element, glides the fake pointer to its centre and returns the point.
+async function pointAtSelector(pg, step, timeout) {
   const el = await pg.waitForSelector(step.selector, { visible: true, timeout });
   await el.scrollIntoView().catch(() => {});
   const box = await el.boundingBox();
@@ -301,6 +303,11 @@ async function clickSelector(pg, step, timeout) {
   }
   await pg.mouse.move(x, y);
   if (cfg.fakeCursor) await rippleCursor(pg, x, y);
+  return { x, y };
+}
+
+async function clickSelector(pg, step, timeout) {
+  const { x, y } = await pointAtSelector(pg, step, timeout);
   await pg.mouse.click(x, y, { button: step.button ?? 'left', clickCount: step.double ? 2 : 1 });
 }
 
@@ -339,6 +346,15 @@ async function runStep(step, timeout) {
       if (step.pressEnter) await pg.keyboard.press('Enter');
       return;
     }
+    case 'select': {
+      // No real click: a native <select> popup is OS-drawn and would hang open in the recording.
+      // Puppeteer's select() sets the option and fires bubbling input + change, like a user's pick.
+      const pg = await pageFor(step);
+      await pointAtSelector(pg, step, timeout);
+      const chosen = await pg.select(step.selector, step.value);
+      if (!chosen.length) throw new Error(`select: ${step.selector} has no option with value "${step.value}"`);
+      return;
+    }
     case 'scroll': {
       const pg = await pageFor(step), smooth = step.smooth ?? true;
       if (step.selector) {
diff --git a/skill/scripts/timeline.schema.json b/skill/scripts/timeline.schema.json

--- a/skill/scripts/timeline.schema.json
+++ b/skill/scripts/timeline.schema.json
@@ -283,6 +283,35 @@
           },
           "description": "Click the field, then type text. popupType/panelType act inside the open popup/side panel."
         },
+        {
+          "type": "object",
+          "additionalProperties": false,
+          "required": [
+            "action",
+            "selector",
+            "value"
+          ],
+          "properties": {
+            "action": {
+              "const": "select"
+            },
+            "selector": {
+              "type": "string"
+            },
+            "value": {
+              "type": "string",
+              "description": "The option's value attribute."
+            },
+            "target": {
+              "$ref": "#/$defs/target"
+            },
+            "label": {},
+            "timeout": {},
+            "at": {},
+            "delay": {}
+          },
+          "description": "Choose an option of a <select>: the fake pointer glides to it like a click, then the value is set and input + change events fire."
+        },
         {
           "type": "object",
           "additionalProperties": false,
diff --git a/skill/test/lint.test.mjs b/skill/test/lint.test.mjs

--- a/skill/test/lint.test.mjs
+++ b/skill/test/lint.test.mjs
@@ -16,6 +16,11 @@ test('side panel actions need openSidePanel or a popup click first', () => {
   assert.ok(rules([{ action: 'panelClick', selector: '#a' }]).includes('error:panel-not-open@1'));
   assert.ok(!rules([{ action: 'openPopup' }, { action: 'popupClick', selector: '#open' }, { action: 'panelClick', selector: '#a' }]).some(r => r.includes('panel-not-open')));
 });
+test('select acts on its target surface and counts as an action needing waitFor', () => {
+  const r = rules([{ action: 'select', selector: '#s', value: 'b', target: 'popup' }]);
+  assert.ok(r.includes('error:popup-closed@1') && r.includes('warn:no-verification'));
+  assert.deepEqual(rules([{ action: 'select', selector: '#s', value: 'b' }, { action: 'waitFor', selector: '#x' }]), []);
+});
 test('sidePanel.open() in extensionEval is an error', () => {
   assert.ok(rules([{ action: 'extensionEval', expression: 'chrome.sidePanel.open({windowId: 1})' }]).includes('error:sidepanel-no-gesture@1'));
 });
diff --git a/skill/test/validate.test.mjs b/skill/test/validate.test.mjs

--- a/skill/test/validate.test.mjs
+++ b/skill/test/validate.test.mjs
@@ -15,11 +15,14 @@ test('every schema action is known to the validator', () => {
 });
 test('accepts valid steps', () => {
   ok([{ action: 'goto', url: 'https://x', at: 0, label: 'a' }, { action: 'click', selector: '#a', target: 'popup', delay: 5 },
-    { action: 'osKey', keys: ['cmd+l', 'esc'] }, { action: 'osClick', x: 1, y: 2, button: 'right' }, { action: 'mark', label: 'x' }]);
+    { action: 'osKey', keys: ['cmd+l', 'esc'] }, { action: 'osClick', x: 1, y: 2, button: 'right' }, { action: 'mark', label: 'x' },
+    { action: 'select', selector: '#s', value: 'b', target: 'sidepanel', delay: 5 }]);
 });
 test('rejects bad steps with readable messages', () => {
   bad([{ action: 'nope' }], /unknown action "nope"/);
   bad([{ action: 'click' }], /missing "selector"/);
+  bad([{ action: 'select', selector: '#s' }], /missing "value"/);
+  bad([{ action: 'select', value: 'b' }], /missing "selector"/);
   bad([{ action: 'click', selector: '#a', foo: 1 }], /unknown key "foo"/);
   bad([{ action: 'wait', ms: 1, at: 0, delay: 0 }], /either "at" or "delay"/);
   bad([{ action: 'wait', ms: -1 }], /"ms" must be >= 0/);



======== SUBMISSION SA ========

--- diff.patch ---
diff --git a/skill/scripts/lint.mjs b/skill/scripts/lint.mjs

--- a/skill/scripts/lint.mjs
+++ b/skill/scripts/lint.mjs
@@ -6,10 +6,10 @@ import { parseCombo } from './oskeys.mjs';
 const asList = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
 const surfaceOf = s => (s.action.startsWith('popup') ? 'popup' : s.action.startsWith('panel') ? 'sidepanel' : s.target ?? 'page');
 const POPUP_CLOSERS = new Set(['osClick', 'osKey', 'goto']);
-const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'scroll',
+const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'select', 'scroll',
   'openPopup', 'openSidePanel', 'osClick', 'osKey']);
 const BOOKKEEPING = new Set(['waitFor', 'screenshot', 'wait']);
-const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType']);
+const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'select']);
 export const MIN_VISIBLE_GAP_MS = 400;
 
 export function lintTimeline(tl, { manifests = null } = {}) {
diff --git a/skill/scripts/run.mjs b/skill/scripts/run.mjs

--- a/skill/scripts/run.mjs
+++ b/skill/scripts/run.mjs
@@ -79,6 +79,7 @@ const describe = s => {
     case 'goto': return `open ${s.url}`;
     case 'click': case 'popupClick': case 'panelClick': return `${s.action} ${s.selector}`;
     case 'type': case 'popupType': case 'panelType': return `${s.action} "${s.text}" into ${s.selector}`;
+    case 'select': return `select "${s.value}" in ${s.selector}`;
     case 'scroll': return s.selector ? `scroll to ${s.selector}` : `scroll by ${s.x ?? 0},${s.y ?? 0}`;
     case 'openPopup': return 'open extension popup';
     case 'openSidePanel': return 'open extension side panel';
@@ -326,6 +327,35 @@ async function runStep(step, timeout) {
       return;
     case 'click': case 'popupClick': case 'panelClick':
       await clickSelector(await pageFor(step), step, timeout); return;
+    case 'select': {
+      const pg = await pageFor(step);
+      const el = await pg.waitForSelector(step.selector, { visible: true, timeout });
+      await el.scrollIntoView().catch(() => {});
+      const box = await el.boundingBox();
+      if (!box) throw new Error(`element ${step.selector} has no box (hidden?)`);
+      const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
+      if (cfg.fakeCursor) {
+        for (const other of [page, popup, sidepanel]) if (other && other !== pg) await hideCursor(other);
+        await moveCursor(pg, x, y, cfg.cursorMoveMs);
+      }
+      await pg.mouse.move(x, y);
+      if (cfg.fakeCursor) await rippleCursor(pg, x, y);
+      // A native dropdown popup is not part of the page and a CDP click would leave it open, so set the
+      // value directly and fire the events a user's choice fires (input, then change).
+      const ok = await el.evaluate((e, v) => {
+        if (!(e instanceof HTMLSelectElement)) return 'not-select';
+        const opt = [...e.options].find(o => o.value === v);
+        if (!opt) return 'no-option';
+        e.focus();
+        e.value = v;
+        e.dispatchEvent(new Event('input', { bubbles: true }));
+        e.dispatchEvent(new Event('change', { bubbles: true }));
+        return 'ok';
+      }, step.value);
+      if (ok === 'not-select') throw new Error(`${step.selector} is not a <select> element`);
+      if (ok === 'no-option') throw new Error(`${step.selector} has no option with value "${step.value}"`);
+      return;
+    }
     case 'type': case 'popupType': case 'panelType': {
       const pg = await pageFor(step);
       await clickSelector(pg, step, timeout);
diff --git a/skill/scripts/timeline.schema.json b/skill/scripts/timeline.schema.json

--- a/skill/scripts/timeline.schema.json
+++ b/skill/scripts/timeline.schema.json
@@ -240,6 +240,35 @@
           },
           "description": "CDP click at the element centre; the fake pointer glides there first. popupClick/panelClick act inside the open popup/side panel (same as target popup/sidepanel). A click inside the popup counts as a user gesture (e.g. a button that calls chrome.sidePanel.open())."
         },
+        {
+          "type": "object",
+          "additionalProperties": false,
+          "required": [
+            "action",
+            "selector",
+            "value"
+          ],
+          "properties": {
+            "action": {
+              "const": "select"
+            },
+            "selector": {
+              "type": "string"
+            },
+            "value": {
+              "type": "string",
+              "description": "The option's value attribute."
+            },
+            "target": {
+              "$ref": "#/$defs/target"
+            },
+            "label": {},
+            "timeout": {},
+            "at": {},
+            "delay": {}
+          },
+          "description": "Choose an option of a <select>: the fake pointer glides to it like a click, then the option is selected and the page gets input and change events."
+        },
         {
           "type": "object",
           "additionalProperties": false,
diff --git a/skill/test/validate.test.mjs b/skill/test/validate.test.mjs

--- a/skill/test/validate.test.mjs
+++ b/skill/test/validate.test.mjs
@@ -17,6 +17,11 @@ test('accepts valid steps', () => {
   ok([{ action: 'goto', url: 'https://x', at: 0, label: 'a' }, { action: 'click', selector: '#a', target: 'popup', delay: 5 },
     { action: 'osKey', keys: ['cmd+l', 'esc'] }, { action: 'osClick', x: 1, y: 2, button: 'right' }, { action: 'mark', label: 'x' }]);
 });
+test('select needs selector and value', () => {
+  ok([{ action: 'select', selector: '#s', value: 'b', target: 'popup' }]);
+  bad([{ action: 'select', selector: '#s' }], /missing "value"/);
+  bad([{ action: 'select', value: 'b' }], /missing "selector"/);
+});
 test('rejects bad steps with readable messages', () => {
   bad([{ action: 'nope' }], /unknown action "nope"/);
   bad([{ action: 'click' }], /missing "selector"/);



======== SUBMISSION SH ========

--- diff.patch ---
diff --git a/skill/scripts/lint.mjs b/skill/scripts/lint.mjs

--- a/skill/scripts/lint.mjs
+++ b/skill/scripts/lint.mjs
@@ -6,10 +6,10 @@ import { parseCombo } from './oskeys.mjs';
 const asList = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
 const surfaceOf = s => (s.action.startsWith('popup') ? 'popup' : s.action.startsWith('panel') ? 'sidepanel' : s.target ?? 'page');
 const POPUP_CLOSERS = new Set(['osClick', 'osKey', 'goto']);
-const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'scroll',
+const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'select', 'scroll',
   'openPopup', 'openSidePanel', 'osClick', 'osKey']);
 const BOOKKEEPING = new Set(['waitFor', 'screenshot', 'wait']);
-const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType']);
+const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'select']);
 export const MIN_VISIBLE_GAP_MS = 400;
 
 export function lintTimeline(tl, { manifests = null } = {}) {
diff --git a/skill/scripts/run.mjs b/skill/scripts/run.mjs

--- a/skill/scripts/run.mjs
+++ b/skill/scripts/run.mjs
@@ -79,6 +79,7 @@ const describe = s => {
     case 'goto': return `open ${s.url}`;
     case 'click': case 'popupClick': case 'panelClick': return `${s.action} ${s.selector}`;
     case 'type': case 'popupType': case 'panelType': return `${s.action} "${s.text}" into ${s.selector}`;
+    case 'select': return `select "${s.value}" in ${s.selector}`;
     case 'scroll': return s.selector ? `scroll to ${s.selector}` : `scroll by ${s.x ?? 0},${s.y ?? 0}`;
     case 'openPopup': return 'open extension popup';
     case 'openSidePanel': return 'open extension side panel';
@@ -289,7 +290,7 @@ async function openExtensionSurface(ext, timeout, kind, open, pagePath) {
   return pg;
 }
 
-async function clickSelector(pg, step, timeout) {
+async function moveToSelector(pg, step, timeout) {
   const el = await pg.waitForSelector(step.selector, { visible: true, timeout });
   await el.scrollIntoView().catch(() => {});
   const box = await el.boundingBox();
@@ -301,6 +302,10 @@ async function clickSelector(pg, step, timeout) {
   }
   await pg.mouse.move(x, y);
   if (cfg.fakeCursor) await rippleCursor(pg, x, y);
+  return { el, x, y };
+}
+async function clickSelector(pg, step, timeout) {
+  const { x, y } = await moveToSelector(pg, step, timeout);
   await pg.mouse.click(x, y, { button: step.button ?? 'left', clickCount: step.double ? 2 : 1 });
 }
 
@@ -339,6 +344,16 @@ async function runStep(step, timeout) {
       if (step.pressEnter) await pg.keyboard.press('Enter');
       return;
     }
+    case 'select': {
+      // No real click: a native <select> popup is drawn by the OS/browser outside the page and would stay open.
+      const pg = await pageFor(step);
+      const { el } = await moveToSelector(pg, step, timeout);
+      await el.focus();
+      // Puppeteer's select() sets the option and fires input + change (both bubbling), like a user's pick.
+      const chosen = await el.select(step.value);
+      if (!chosen.length) throw new Error(`${step.selector} has no option with value ${JSON.stringify(step.value)}`);
+      return;
+    }
     case 'scroll': {
       const pg = await pageFor(step), smooth = step.smooth ?? true;
       if (step.selector) {
diff --git a/skill/scripts/timeline.schema.json b/skill/scripts/timeline.schema.json

--- a/skill/scripts/timeline.schema.json
+++ b/skill/scripts/timeline.schema.json
@@ -283,6 +283,36 @@
           },
           "description": "Click the field, then type text. popupType/panelType act inside the open popup/side panel."
         },
+        {
+          "type": "object",
+          "additionalProperties": false,
+          "required": [
+            "action",
+            "selector",
+            "value"
+          ],
+          "properties": {
+            "action": {
+              "const": "select"
+            },
+            "selector": {
+              "type": "string",
+              "description": "CSS selector of a <select> element"
+            },
+            "value": {
+              "type": "string",
+              "description": "The option's value attribute"
+            },
+            "target": {
+              "$ref": "#/$defs/target"
+            },
+            "label": {},
+            "timeout": {},
+            "at": {},
+            "delay": {}
+          },
+          "description": "Choose an option of a <select>: the fake pointer glides to it like a click, then the option is selected and the page gets input and change events."
+        },
         {
           "type": "object",
           "additionalProperties": false,
diff --git a/skill/test/validate.test.mjs b/skill/test/validate.test.mjs

--- a/skill/test/validate.test.mjs
+++ b/skill/test/validate.test.mjs
@@ -17,6 +17,13 @@ test('accepts valid steps', () => {
   ok([{ action: 'goto', url: 'https://x', at: 0, label: 'a' }, { action: 'click', selector: '#a', target: 'popup', delay: 5 },
     { action: 'osKey', keys: ['cmd+l', 'esc'] }, { action: 'osClick', x: 1, y: 2, button: 'right' }, { action: 'mark', label: 'x' }]);
 });
+test('select needs selector and value, accepts target', () => {
+  ok([{ action: 'select', selector: '#s', value: 'b', target: 'popup', delay: 5, label: 'pick' }]);
+  bad([{ action: 'select', selector: '#s' }], /missing "value"/);
+  bad([{ action: 'select', value: 'b' }], /missing "selector"/);
+  bad([{ action: 'select', selector: '#s', value: 'b', target: 'tab' }], /"target" must be one of/);
+  bad([{ action: 'select', selector: '#s', value: 1 }], /"value" must be a string/);
+});
 test('rejects bad steps with readable messages', () => {
   bad([{ action: 'nope' }], /unknown action "nope"/);
   bad([{ action: 'click' }], /missing "selector"/);



======== SUBMISSION SE ========

--- diff.patch ---
diff --git a/skill/scripts/lint.mjs b/skill/scripts/lint.mjs

--- a/skill/scripts/lint.mjs
+++ b/skill/scripts/lint.mjs
@@ -6,10 +6,10 @@ import { parseCombo } from './oskeys.mjs';
 const asList = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
 const surfaceOf = s => (s.action.startsWith('popup') ? 'popup' : s.action.startsWith('panel') ? 'sidepanel' : s.target ?? 'page');
 const POPUP_CLOSERS = new Set(['osClick', 'osKey', 'goto']);
-const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'scroll',
+const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'select', 'scroll',
   'openPopup', 'openSidePanel', 'osClick', 'osKey']);
 const BOOKKEEPING = new Set(['waitFor', 'screenshot', 'wait']);
-const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType']);
+const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'select']);
 export const MIN_VISIBLE_GAP_MS = 400;
 
 export function lintTimeline(tl, { manifests = null } = {}) {
diff --git a/skill/scripts/run.mjs b/skill/scripts/run.mjs

--- a/skill/scripts/run.mjs
+++ b/skill/scripts/run.mjs
@@ -79,6 +79,7 @@ const describe = s => {
     case 'goto': return `open ${s.url}`;
     case 'click': case 'popupClick': case 'panelClick': return `${s.action} ${s.selector}`;
     case 'type': case 'popupType': case 'panelType': return `${s.action} "${s.text}" into ${s.selector}`;
+    case 'select': return `select "${s.value}" in ${s.selector}`;
     case 'scroll': return s.selector ? `scroll to ${s.selector}` : `scroll by ${s.x ?? 0},${s.y ?? 0}`;
     case 'openPopup': return 'open extension popup';
     case 'openSidePanel': return 'open extension side panel';
@@ -326,6 +327,27 @@ async function runStep(step, timeout) {
       return;
     case 'click': case 'popupClick': case 'panelClick':
       await clickSelector(await pageFor(step), step, timeout); return;
+    case 'select': {
+      const pg = await pageFor(step);
+      const el = await pg.waitForSelector(step.selector, { visible: true, timeout });
+      const isSelect = await el.evaluate(e => e instanceof HTMLSelectElement);
+      if (!isSelect) throw new Error(`element ${step.selector} is not a <select>`);
+      await el.scrollIntoView().catch(() => {});
+      const box = await el.boundingBox();
+      if (!box) throw new Error(`element ${step.selector} has no box (hidden?)`);
+      const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
+      if (cfg.fakeCursor) {
+        for (const other of [page, popup, sidepanel]) if (other && other !== pg) await hideCursor(other);
+        await moveCursor(pg, x, y, cfg.cursorMoveMs);
+      }
+      await pg.mouse.move(x, y);
+      if (cfg.fakeCursor) await rippleCursor(pg, x, y);
+      // The native dropdown is drawn by the OS and is not capturable via CDP; set the value directly.
+      // Puppeteer's select() fires the same input and change events (both bubbling) a user's pick does.
+      const chosen = await el.select(step.value);
+      if (!chosen.includes(step.value)) throw new Error(`${step.selector} has no option with value "${step.value}"`);
+      return;
+    }
     case 'type': case 'popupType': case 'panelType': {
       const pg = await pageFor(step);
       await clickSelector(pg, step, timeout);
diff --git a/skill/scripts/timeline.schema.json b/skill/scripts/timeline.schema.json

--- a/skill/scripts/timeline.schema.json
+++ b/skill/scripts/timeline.schema.json
@@ -283,6 +283,35 @@
           },
           "description": "Click the field, then type text. popupType/panelType act inside the open popup/side panel."
         },
+        {
+          "type": "object",
+          "additionalProperties": false,
+          "required": [
+            "action",
+            "selector",
+            "value"
+          ],
+          "properties": {
+            "action": {
+              "const": "select"
+            },
+            "selector": {
+              "type": "string"
+            },
+            "value": {
+              "type": "string",
+              "description": "The value attribute of the option to choose."
+            },
+            "target": {
+              "$ref": "#/$defs/target"
+            },
+            "label": {},
+            "timeout": {},
+            "at": {},
+            "delay": {}
+          },
+          "description": "Choose an option of a <select>: the fake pointer glides to it, the selection changes, and the page gets input and change events."
+        },
         {
           "type": "object",
           "additionalProperties": false,
diff --git a/skill/test/fixtures/select.json b/skill/test/fixtures/select.json
new file mode 100644

--- /dev/null
+++ b/skill/test/fixtures/select.json
@@ -0,0 +1,10 @@
+{
+  "$schema": "../../scripts/timeline.schema.json",
+  "title": "select action fixture",
+  "config": { "leadMs": 100, "defaultDelay": 100, "tailMs": 100, "cursorMoveMs": 50 },
+  "steps": [
+    { "action": "goto", "url": "data:text/html,<select id=s><option value=a>A</option><option value=b>B</option></select><script>var ev=[];s.addEventListener('input',()=>ev.push('input:'+s.value));s.addEventListener('change',()=>{ev.push('change:'+s.value);if(ev.join()=='input:b,change:b')document.body.className='ok'})</script>" },
+    { "action": "select", "selector": "#s", "value": "b" },
+    { "action": "waitFor", "selector": "body.ok" }
+  ]
+}
diff --git a/skill/test/rehearse.test.mjs b/skill/test/rehearse.test.mjs

--- a/skill/test/rehearse.test.mjs
+++ b/skill/test/rehearse.test.mjs
@@ -28,6 +28,11 @@ test('rehearsal runs page, popup and service-worker steps headless', { skip }, (
   const srt = fs.readFileSync(path.join(r.dir, 'subtitles.srt'), 'utf8');
   assert.equal((srt.match(/-->/g) ?? []).length, 4, 'only labelled steps get subtitles');
 });
+test('select picks the option and fires input then change', { skip }, () => {
+  const r = run(path.join(SKILL, 'test/fixtures/select.json'), '--rehearse');
+  assert.equal(r.status, 0, r.stdout + r.stderr);
+  assert.equal(r.json.status, 'ok');
+});
 test('a failing step exits 1 with a failure screenshot', { skip }, () => {
   const r = run(path.join(SKILL, 'examples/selftest-failure.json'), '--rehearse');
   assert.equal(r.status, 1);
diff --git a/skill/test/validate.test.mjs b/skill/test/validate.test.mjs

--- a/skill/test/validate.test.mjs
+++ b/skill/test/validate.test.mjs
@@ -17,6 +17,11 @@ test('accepts valid steps', () => {
   ok([{ action: 'goto', url: 'https://x', at: 0, label: 'a' }, { action: 'click', selector: '#a', target: 'popup', delay: 5 },
     { action: 'osKey', keys: ['cmd+l', 'esc'] }, { action: 'osClick', x: 1, y: 2, button: 'right' }, { action: 'mark', label: 'x' }]);
 });
+test('select needs selector and value', () => {
+  ok([{ action: 'select', selector: '#s', value: 'b', target: 'popup' }]);
+  bad([{ action: 'select', selector: '#s' }], /missing "value"/);
+  bad([{ action: 'select', value: 'b' }], /missing "selector"/);
+});
 test('rejects bad steps with readable messages', () => {
   bad([{ action: 'nope' }], /unknown action "nope"/);
   bad([{ action: 'click' }], /missing "selector"/);



======== SUBMISSION SC ========

--- diff.patch ---
diff --git a/skill/scripts/lint.mjs b/skill/scripts/lint.mjs

--- a/skill/scripts/lint.mjs
+++ b/skill/scripts/lint.mjs
@@ -6,10 +6,10 @@ import { parseCombo } from './oskeys.mjs';
 const asList = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
 const surfaceOf = s => (s.action.startsWith('popup') ? 'popup' : s.action.startsWith('panel') ? 'sidepanel' : s.target ?? 'page');
 const POPUP_CLOSERS = new Set(['osClick', 'osKey', 'goto']);
-const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'scroll',
+const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'select', 'type', 'popupType', 'panelType', 'scroll',
   'openPopup', 'openSidePanel', 'osClick', 'osKey']);
 const BOOKKEEPING = new Set(['waitFor', 'screenshot', 'wait']);
-const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType']);
+const ACTS = new Set(['click', 'popupClick', 'panelClick', 'select', 'type', 'popupType', 'panelType']);
 export const MIN_VISIBLE_GAP_MS = 400;
 
 export function lintTimeline(tl, { manifests = null } = {}) {
diff --git a/skill/scripts/run.mjs b/skill/scripts/run.mjs

--- a/skill/scripts/run.mjs
+++ b/skill/scripts/run.mjs
@@ -78,6 +78,7 @@ const describe = s => {
     case 'wait': return `wait ${s.ms}ms`;
     case 'goto': return `open ${s.url}`;
     case 'click': case 'popupClick': case 'panelClick': return `${s.action} ${s.selector}`;
+    case 'select': return `select "${s.value}" in ${s.selector}`;
     case 'type': case 'popupType': case 'panelType': return `${s.action} "${s.text}" into ${s.selector}`;
     case 'scroll': return s.selector ? `scroll to ${s.selector}` : `scroll by ${s.x ?? 0},${s.y ?? 0}`;
     case 'openPopup': return 'open extension popup';
@@ -289,7 +290,7 @@ async function openExtensionSurface(ext, timeout, kind, open, pagePath) {
   return pg;
 }
 
-async function clickSelector(pg, step, timeout) {
+async function clickSelector(pg, step, timeout, { click = true } = {}) {
   const el = await pg.waitForSelector(step.selector, { visible: true, timeout });
   await el.scrollIntoView().catch(() => {});
   const box = await el.boundingBox();
@@ -300,6 +301,7 @@ async function clickSelector(pg, step, timeout) {
     await moveCursor(pg, x, y, cfg.cursorMoveMs);
   }
   await pg.mouse.move(x, y);
+  if (!click) return;
   if (cfg.fakeCursor) await rippleCursor(pg, x, y);
   await pg.mouse.click(x, y, { button: step.button ?? 'left', clickCount: step.double ? 2 : 1 });
 }
@@ -326,6 +328,14 @@ async function runStep(step, timeout) {
       return;
     case 'click': case 'popupClick': case 'panelClick':
       await clickSelector(await pageFor(step), step, timeout); return;
+    case 'select': {
+      const pg = await pageFor(step);
+      await clickSelector(pg, step, timeout, { click: false });
+      // Puppeteer's select() sets the option and fires input + change (both bubbling), like a user's choice.
+      const chosen = await pg.select(step.selector, step.value);
+      if (!chosen.length) throw new Error(`no <option value="${step.value}"> in ${step.selector}`);
+      return;
+    }
     case 'type': case 'popupType': case 'panelType': {
       const pg = await pageFor(step);
       await clickSelector(pg, step, timeout);
diff --git a/skill/scripts/timeline.schema.json b/skill/scripts/timeline.schema.json

--- a/skill/scripts/timeline.schema.json
+++ b/skill/scripts/timeline.schema.json
@@ -240,6 +240,35 @@
           },
           "description": "CDP click at the element centre; the fake pointer glides there first. popupClick/panelClick act inside the open popup/side panel (same as target popup/sidepanel). A click inside the popup counts as a user gesture (e.g. a button that calls chrome.sidePanel.open())."
         },
+        {
+          "type": "object",
+          "additionalProperties": false,
+          "required": [
+            "action",
+            "selector",
+            "value"
+          ],
+          "properties": {
+            "action": {
+              "const": "select"
+            },
+            "selector": {
+              "type": "string"
+            },
+            "value": {
+              "type": "string",
+              "description": "The option's value attribute."
+            },
+            "target": {
+              "$ref": "#/$defs/target"
+            },
+            "label": {},
+            "timeout": {},
+            "at": {},
+            "delay": {}
+          },
+          "description": "Choose an option of a <select>: the fake pointer glides to the element, then the option is set and the page gets the same input and change events as a user's selection."
+        },
         {
           "type": "object",
           "additionalProperties": false,
diff --git a/skill/test/fixtures/rehearse.json b/skill/test/fixtures/rehearse.json

--- a/skill/test/fixtures/rehearse.json
+++ b/skill/test/fixtures/rehearse.json
@@ -6,6 +6,9 @@
     { "action": "goto", "url": "data:text/html,<input id=q><p id=out></p><script>q.oninput=()=>out.textContent=q.value</script>", "label": "Open page" },
     { "action": "type", "selector": "#q", "text": "hello", "label": "Type" },
     { "action": "waitFor", "selector": "#out" },
+    { "action": "goto", "url": "data:text/html,<select id=s><option value=a>A<option value=b>B</select><script>let n=0;for(const t of ['input','change'])s.addEventListener(t,()=>{if(s.value=='b'&&++n==2)document.body.id='selected'})</script>" },
+    { "action": "select", "selector": "#s", "value": "b", "label": "Select" },
+    { "action": "waitFor", "selector": "body#selected", "timeout": 2000 },
     { "action": "openPopup", "label": "Open popup" },
     { "action": "popupClick", "selector": "#btn", "label": "Click" },
     { "action": "waitFor", "target": "popup", "selector": "body.done" },
diff --git a/skill/test/rehearse.test.mjs b/skill/test/rehearse.test.mjs

--- a/skill/test/rehearse.test.mjs
+++ b/skill/test/rehearse.test.mjs
@@ -23,10 +23,10 @@ test('rehearsal runs page, popup and service-worker steps headless', { skip }, (
   assert.match(r.stdout, /rehearsal, headless/);
   assert.equal(r.json.status, 'ok');
   assert.equal(r.json.rehearsal, true);
-  assert.equal(r.json.steps.length, 7);
+  assert.equal(r.json.steps.length, 10);
   assert.match(fs.readFileSync(path.join(r.dir, 'run.log'), 'utf8'), /result: 2/);
   const srt = fs.readFileSync(path.join(r.dir, 'subtitles.srt'), 'utf8');
-  assert.equal((srt.match(/-->/g) ?? []).length, 4, 'only labelled steps get subtitles');
+  assert.equal((srt.match(/-->/g) ?? []).length, 5, 'only labelled steps get subtitles');
 });
 test('a failing step exits 1 with a failure screenshot', { skip }, () => {
   const r = run(path.join(SKILL, 'examples/selftest-failure.json'), '--rehearse');
diff --git a/skill/test/validate.test.mjs b/skill/test/validate.test.mjs

--- a/skill/test/validate.test.mjs
+++ b/skill/test/validate.test.mjs
@@ -19,6 +19,8 @@ test('accepts valid steps', () => {
 });
 test('rejects bad steps with readable messages', () => {
   bad([{ action: 'nope' }], /unknown action "nope"/);
+  ok([{ action: 'select', selector: '#s', value: 'b', target: 'popup', label: 'x' }]);
+  bad([{ action: 'select', selector: '#s' }], /missing "value"/);
   bad([{ action: 'click' }], /missing "selector"/);
   bad([{ action: 'click', selector: '#a', foo: 1 }], /unknown key "foo"/);
   bad([{ action: 'wait', ms: 1, at: 0, delay: 0 }], /either "at" or "delay"/);



======== SUBMISSION SF ========

--- diff.patch ---
diff --git a/skill/scripts/lint.mjs b/skill/scripts/lint.mjs

--- a/skill/scripts/lint.mjs
+++ b/skill/scripts/lint.mjs
@@ -6,10 +6,10 @@ import { parseCombo } from './oskeys.mjs';
 const asList = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
 const surfaceOf = s => (s.action.startsWith('popup') ? 'popup' : s.action.startsWith('panel') ? 'sidepanel' : s.target ?? 'page');
 const POPUP_CLOSERS = new Set(['osClick', 'osKey', 'goto']);
-const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'scroll',
+const VISIBLE = new Set(['goto', 'click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'select', 'scroll',
   'openPopup', 'openSidePanel', 'osClick', 'osKey']);
 const BOOKKEEPING = new Set(['waitFor', 'screenshot', 'wait']);
-const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType']);
+const ACTS = new Set(['click', 'popupClick', 'panelClick', 'type', 'popupType', 'panelType', 'select']);
 export const MIN_VISIBLE_GAP_MS = 400;
 
 export function lintTimeline(tl, { manifests = null } = {}) {
diff --git a/skill/scripts/run.mjs b/skill/scripts/run.mjs

--- a/skill/scripts/run.mjs
+++ b/skill/scripts/run.mjs
@@ -79,6 +79,7 @@ const describe = s => {
     case 'goto': return `open ${s.url}`;
     case 'click': case 'popupClick': case 'panelClick': return `${s.action} ${s.selector}`;
     case 'type': case 'popupType': case 'panelType': return `${s.action} "${s.text}" into ${s.selector}`;
+    case 'select': return `select "${s.value}" in ${s.selector}`;
     case 'scroll': return s.selector ? `scroll to ${s.selector}` : `scroll by ${s.x ?? 0},${s.y ?? 0}`;
     case 'openPopup': return 'open extension popup';
     case 'openSidePanel': return 'open extension side panel';
@@ -289,7 +290,8 @@ async function openExtensionSurface(ext, timeout, kind, open, pagePath) {
   return pg;
 }
 
-async function clickSelector(pg, step, timeout) {
+// Glide the (fake) pointer to the element's centre and ripple there; returns the element and the point.
+async function pointAtSelector(pg, step, timeout) {
   const el = await pg.waitForSelector(step.selector, { visible: true, timeout });
   await el.scrollIntoView().catch(() => {});
   const box = await el.boundingBox();
@@ -301,9 +303,31 @@ async function clickSelector(pg, step, timeout) {
   }
   await pg.mouse.move(x, y);
   if (cfg.fakeCursor) await rippleCursor(pg, x, y);
+  return { el, x, y };
+}
+
+async function clickSelector(pg, step, timeout) {
+  const { x, y } = await pointAtSelector(pg, step, timeout);
   await pg.mouse.click(x, y, { button: step.button ?? 'left', clickCount: step.double ? 2 : 1 });
 }
 
+// A native <select> dropdown is drawn by the OS and is not captured or driven over CDP, so set the option
+// directly and fire the same bubbling input + change events a user's selection fires.
+async function selectOption(pg, step, timeout) {
+  const { el } = await pointAtSelector(pg, step, timeout);
+  const res = await el.evaluate((sel, value) => {
+    if (!(sel instanceof HTMLSelectElement)) return `element is a <${sel.localName}>, not a <select>`;
+    const opt = [...sel.options].find(o => o.value === value);
+    if (!opt) return `no option with value ${JSON.stringify(value)} (has: ${[...sel.options].map(o => JSON.stringify(o.value)).join(', ') || 'none'})`;
+    if (opt.disabled) return `option ${JSON.stringify(value)} is disabled`;
+    if (sel.multiple) for (const o of sel.options) o.selected = o === opt; else sel.value = value;
+    sel.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
+    sel.dispatchEvent(new Event('change', { bubbles: true }));
+    return null;
+  }, step.value);
+  if (res) throw new Error(`select ${step.selector}: ${res}`);
+}
+
 // Raise all browser windows above other apps before OS-level input. Application capture hides other
 // apps' windows from the video, but they still sit on screen and would swallow real clicks/keys.
 async function activateBrowser() {
@@ -326,6 +350,8 @@ async function runStep(step, timeout) {
       return;
     case 'click': case 'popupClick': case 'panelClick':
       await clickSelector(await pageFor(step), step, timeout); return;
+    case 'select':
+      await selectOption(await pageFor(step), step, timeout); return;
     case 'type': case 'popupType': case 'panelType': {
       const pg = await pageFor(step);
       await clickSelector(pg, step, timeout);
diff --git a/skill/scripts/timeline.schema.json b/skill/scripts/timeline.schema.json

--- a/skill/scripts/timeline.schema.json
+++ b/skill/scripts/timeline.schema.json
@@ -283,6 +283,35 @@
           },
           "description": "Click the field, then type text. popupType/panelType act inside the open popup/side panel."
         },
+        {
+          "type": "object",
+          "additionalProperties": false,
+          "required": [
+            "action",
+            "selector",
+            "value"
+          ],
+          "properties": {
+            "action": {
+              "const": "select"
+            },
+            "selector": {
+              "type": "string"
+            },
+            "value": {
+              "type": "string",
+              "description": "The option's value attribute."
+            },
+            "target": {
+              "$ref": "#/$defs/target"
+            },
+            "label": {},
+            "timeout": {},
+            "at": {},
+            "delay": {}
+          },
+          "description": "Choose an option of a <select>. The fake pointer glides to the element like a click, then the option is set and the page receives input and change events (the native dropdown is not shown)."
+        },
         {
           "type": "object",
           "additionalProperties": false,
diff --git a/skill/test/validate.test.mjs b/skill/test/validate.test.mjs

--- a/skill/test/validate.test.mjs
+++ b/skill/test/validate.test.mjs
@@ -17,6 +17,12 @@ test('accepts valid steps', () => {
   ok([{ action: 'goto', url: 'https://x', at: 0, label: 'a' }, { action: 'click', selector: '#a', target: 'popup', delay: 5 },
     { action: 'osKey', keys: ['cmd+l', 'esc'] }, { action: 'osClick', x: 1, y: 2, button: 'right' }, { action: 'mark', label: 'x' }]);
 });
+test('select needs selector and value', () => {
+  ok([{ action: 'select', selector: '#s', value: 'b', target: 'sidepanel', delay: 5 }]);
+  bad([{ action: 'select', selector: '#s' }], /missing "value"/);
+  bad([{ action: 'select', value: 'b' }], /missing "selector"/);
+  bad([{ action: 'select', selector: '#s', value: 'b', target: 'tab' }], /"target" must be one of/);
+});
 test('rejects bad steps with readable messages', () => {
   bad([{ action: 'nope' }], /unknown action "nope"/);
   bad([{ action: 'click' }], /missing "selector"/);



Reply with ONLY the JSON object for SD, SI, SG, SB, SA, SH, SE, SC, SF.