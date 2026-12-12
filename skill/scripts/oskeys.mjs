// OS-level keyboard and app activation via JXA (osascript -l JavaScript) + CoreGraphics.
// Why not cliclick for keys: on macOS 27 / cliclick 5.1, `kp:esc` did not reach Chrome's bookmark
// bubble while a CGEvent with the same key code did (2026-12-07). Needs Accessibility for the
// terminal app (osascript inherits it), the same permission cliclick needs.
import { execFileSync } from 'node:child_process';

// US-ANSI virtual key codes.
const KEYCODES = {
  a: 0, s: 1, d: 2, f: 3, h: 4, g: 5, z: 6, x: 7, c: 8, v: 9, b: 11, q: 12, w: 13, e: 14, r: 15, y: 16, t: 17,
  1: 18, 2: 19, 3: 20, 4: 21, 6: 22, 5: 23, '=': 24, 9: 25, 7: 26, '-': 27, 8: 28, 0: 29, ']': 30, o: 31, u: 32,
  '[': 33, i: 34, p: 35, l: 37, j: 38, "'": 39, k: 40, ';': 41, '\\': 42, ',': 43, '/': 44, n: 45, m: 46, '.': 47, '`': 50,
  return: 36, tab: 48, space: 49, delete: 51, esc: 53, enter: 76, 'fwd-delete': 117, home: 115, end: 119,
  'page-up': 116, 'page-down': 121, 'arrow-left': 123, 'arrow-right': 124, 'arrow-down': 125, 'arrow-up': 126,
  f1: 122, f2: 120, f3: 99, f4: 118, f5: 96, f6: 97, f7: 98, f8: 100, f9: 101, f10: 109, f11: 103, f12: 111,
  f13: 105, f14: 107, f15: 113, f16: 106,
};
const ALIAS = { escape: 'esc', backspace: 'delete', del: 'fwd-delete', up: 'arrow-up', down: 'arrow-down', left: 'arrow-left',
  right: 'arrow-right', pageup: 'page-up', pagedown: 'page-down', ' ': 'space', plus: '=' };
// [flag mask, modifier key code]
const MODS = { cmd: [0x100000, 55], shift: [0x20000, 56], alt: [0x80000, 58], ctrl: [0x40000, 59], fn: [0x800000, 63] };
const MOD_ALIAS = { command: 'cmd', meta: 'cmd', control: 'ctrl', option: 'alt', opt: 'alt' };
export const KEY_NAMES = [...Object.keys(KEYCODES), ...Object.keys(ALIAS).filter(k => k !== ' ')];
export const MODIFIER_NAMES = [...Object.keys(MODS), ...Object.keys(MOD_ALIAS)];

/** "cmd+shift+t" -> { code, mods: ['cmd','shift'] }. Throws on unknown names. */
export function parseCombo(combo) {
  const raw = combo.trim();
  const parts = raw.toLowerCase().split('+').map(s => s.trim()).filter(Boolean);
  if (raw.endsWith('+') && raw.length > 1) parts.push('=');      // "cmd+" + "+" -> the = key (shift for +)
  const key = parts.pop();
  const mods = parts.map(m => { const k = MOD_ALIAS[m] ?? m; if (!MODS[k]) throw new Error(`unknown modifier "${m}" in "${combo}"`); return k; });
  const name = ALIAS[key] ?? key;
  const code = KEYCODES[name];
  if (code === undefined) throw new Error(`unknown key "${key}" in "${combo}" (letters, digits, punctuation, esc, return, enter, tab, space, delete, fwd-delete, home, end, page-up, page-down, arrow-*, f1–f16)`);
  return { code, mods };
}

function jxa(script) {
  const r = execFileSync('osascript', ['-l', 'JavaScript', '-e', script], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return r.trim();
}

export function accessibilityTrusted() {
  try { return jxa("ObjC.import('ApplicationServices'); $.AXIsProcessTrusted()") === 'true'; } catch { return false; }
}

/** Press combos in turn, e.g. ['cmd+l', 'esc']. */
export function pressKeys(combos, { gapMs = 60 } = {}) {
  const seq = combos.map(parseCombo);
  const script = `ObjC.import('CoreGraphics');
const seq = ${JSON.stringify(seq.map(s => ({ code: s.code, mods: s.mods.map(m => MODS[m]) })))};
function post(code, down, flags) { const e = $.CGEventCreateKeyboardEvent($(), code, down); $.CGEventSetFlags(e, flags); $.CGEventPost($.kCGHIDEventTap, e); }
for (const s of seq) {
  let flags = 0;
  for (const [mask, mcode] of s.mods) { flags |= mask; post(mcode, true, flags); delay(0.015); }
  post(s.code, true, flags); delay(0.03); post(s.code, false, flags);
  for (const [mask, mcode] of s.mods.slice().reverse()) { flags &= ~mask; delay(0.015); post(mcode, false, flags); }
  delay(${gapMs / 1000});
}
'ok'`;
  jxa(script);
}

/** Bring every window of the app with this pid above other apps' windows. */
export function activatePid(pid) {
  return jxa(`ObjC.import('AppKit');
const a = $.NSRunningApplication.runningApplicationWithProcessIdentifier(${Number(pid)});
a.isNil() ? 'missing' : (a.activateWithOptions($.NSApplicationActivateAllWindows), 'ok')`) === 'ok';
}
