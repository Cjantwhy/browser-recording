#!/usr/bin/env bash
# Idempotent environment setup for the browser-recording skill (macOS, Apple Silicon).
# Skips what is already installed/configured; never overwrites an existing OBS profile,
# scene collection or websocket password. Backs up the OBS config folder before writing to it.
# Does not touch System Settings: permissions are printed at the end for the user to grant.
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "$0")/.." && pwd)"
OBS_CFG="$HOME/Library/Application Support/obs-studio"
PROFILE=agent-rec; COLLECTION=agent-rec; SCENE=chrome
REC_DIR="$HOME/Movies/agent-recordings"
CFT_ROOT="$HOME/.cache/chrome-for-testing"
CFT_BUNDLE_ID=com.google.chrome.for.testing

say() { printf '\033[1m==> %s\033[0m\n' "$*"; }
skip() { printf '    skip: %s\n' "$*"; }

# ---------- 1. Homebrew packages ----------
command -v brew >/dev/null || { echo "Homebrew is required: https://brew.sh"; exit 1; }
for f in node cliclick ffmpeg; do
  if command -v "$f" >/dev/null; then skip "$f ($(command -v "$f"))"; else say "brew install $f"; brew install "$f"; fi
done
if [ -d /Applications/OBS.app ]; then skip "OBS ($(defaults read /Applications/OBS.app/Contents/Info.plist CFBundleShortVersionString))"
else say "brew install --cask obs"; brew install --cask obs; fi

# ---------- 2. Chrome for Testing ----------
CHROME_PATH="$(ls -d "$CFT_ROOT"/chrome/mac_arm-*/chrome-mac-arm64/"Google Chrome for Testing.app"/Contents/MacOS/"Google Chrome for Testing" 2>/dev/null | sort -V | tail -1 || true)"
if [ -n "$CHROME_PATH" ] && [ "${UPDATE_CHROME:-0}" != 1 ]; then skip "Chrome for Testing ($CHROME_PATH)  [UPDATE_CHROME=1 to fetch the latest stable]"
else
  say "installing Chrome for Testing (stable) into $CFT_ROOT"
  mkdir -p "$CFT_ROOT"
  CHROME_PATH="$(cd "$CFT_ROOT" && npx -y @puppeteer/browsers install chrome@stable --path "$CFT_ROOT" --format '{{path}}' | tail -1)"
fi

# ---------- 3. npm deps ----------
if [ -d "$SKILL_DIR/node_modules/puppeteer-core" ] && [ -d "$SKILL_DIR/node_modules/obs-websocket-js" ]; then skip "npm deps"
else say "npm install"; (cd "$SKILL_DIR" && npm install --no-audit --no-fund); fi

# ---------- 4. OBS config ----------
mkdir -p "$REC_DIR"
NEED_WRITE=0
[ -f "$OBS_CFG/basic/profiles/$PROFILE/basic.ini" ] || NEED_WRITE=1
[ -f "$OBS_CFG/basic/scenes/$COLLECTION.json" ] || NEED_WRITE=1
[ -f "$OBS_CFG/plugin_config/obs-websocket/config.json" ] || NEED_WRITE=1
[ -f "$OBS_CFG/user.ini" ] || NEED_WRITE=1
if [ "$NEED_WRITE" = 1 ] && pgrep -x OBS >/dev/null; then
  echo "OBS is running and its config needs writing. Quit OBS first (it rewrites its config on exit)."; exit 1
fi
if [ "$NEED_WRITE" = 1 ] && [ -d "$OBS_CFG" ]; then
  BK="$HOME/Library/Application Support/obs-studio.backup-$(date +%Y%m%d-%H%M%S)"
  say "backing up OBS config to $BK"; cp -R "$OBS_CFG" "$BK"
fi
mkdir -p "$OBS_CFG/basic/profiles/$PROFILE" "$OBS_CFG/basic/scenes" "$OBS_CFG/plugin_config/obs-websocket"

# user.ini: only create it when absent (FirstRun=true skips the auto-configuration wizard).
if [ -f "$OBS_CFG/user.ini" ]; then skip "user.ini exists"
else say "writing user.ini"; cat > "$OBS_CFG/user.ini" <<EOF
[General]
FirstRun=true

[Basic]
Profile=$PROFILE
ProfileDir=$PROFILE
SceneCollection=$COLLECTION
SceneCollectionFile=$COLLECTION
EOF
fi

# websocket: reuse an existing password; create config only when absent.
WS="$OBS_CFG/plugin_config/obs-websocket/config.json"
if [ -f "$WS" ]; then
  skip "obs-websocket config exists (reusing its port/password)"
  node -e '
    const c = require(process.argv[1]);
    if (!c.server_enabled) console.error("    WARNING: obs-websocket server_enabled=false; enable it in OBS → Tools → WebSocket Server Settings");
    if (c.server_port !== 4455) console.error(`    note: websocket port is ${c.server_port}; .env will use it`);' "$WS"
  PW="$(node -e 'process.stdout.write(require(process.argv[1]).server_password || "")' "$WS")"
  PORT="$(node -e 'process.stdout.write(String(require(process.argv[1]).server_port || 4455))' "$WS")"
else
  PW="$(openssl rand -hex 16)"; PORT=4455
  say "enabling obs-websocket on port $PORT with a random password"
  printf '{"alerts_enabled":false,"auth_required":true,"first_load":false,"server_enabled":true,"server_password":"%s","server_port":%s}\n' "$PW" "$PORT" > "$WS"
  chmod 600 "$WS"
fi

if [ -f "$OBS_CFG/basic/profiles/$PROFILE/basic.ini" ]; then skip "profile $PROFILE exists"
else say "writing profile $PROFILE (1920x1080@30, Hybrid MP4, Apple VT H264)"; cat > "$OBS_CFG/basic/profiles/$PROFILE/basic.ini" <<EOF
[General]
Name=$PROFILE

[Video]
BaseCX=1920
BaseCY=1080
OutputCX=1920
OutputCY=1080
FPSType=0
FPSCommon=30
ScaleType=bicubic
ColorFormat=NV12
ColorSpace=709
ColorRange=Partial

[Output]
Mode=Simple

[SimpleOutput]
FilePath=$REC_DIR
RecFormat2=hybrid_mp4
RecQuality=Small
RecEncoder=apple_h264
StreamEncoder=apple_h264
FileNameWithoutSpace=true
EOF
fi

if [ -f "$OBS_CFG/basic/scenes/$COLLECTION.json" ]; then skip "scene collection $COLLECTION exists"
else
  say "writing scene collection $COLLECTION (scene '$SCENE': application capture of Chrome for Testing)"
  DISPLAY_UUID="$(swift - 2>/dev/null <<'EOF'
import CoreGraphics
import ColorSync
let u = CGDisplayCreateUUIDFromDisplayID(CGMainDisplayID())!.takeRetainedValue()
print(CFUUIDCreateString(nil, u)!)
EOF
)"
  SRC="$(uuidgen | tr A-Z a-z)"; SCN="$(uuidgen | tr A-Z a-z)"
  cat > "$OBS_CFG/basic/scenes/$COLLECTION.json" <<EOF
{
  "name": "$COLLECTION", "current_scene": "$SCENE", "current_program_scene": "$SCENE",
  "scene_order": [{"name": "$SCENE"}],
  "sources": [
    {"id": "screen_capture", "versioned_id": "screen_capture", "name": "Chrome for Testing", "uuid": "$SRC",
     "enabled": true, "flags": 0, "volume": 1.0, "muted": false, "mixers": 255,
     "settings": {"type": 2, "application": "$CFT_BUNDLE_ID", "display_uuid": "$DISPLAY_UUID",
                  "show_cursor": true, "show_hidden_windows": false, "show_empty_names": false, "hide_obs": false}},
    {"id": "scene", "versioned_id": "scene", "name": "$SCENE", "uuid": "$SCN", "enabled": true, "flags": 0, "volume": 1.0, "mixers": 0,
     "settings": {"id_counter": 1, "custom_size": false, "items": [
       {"name": "Chrome for Testing", "source_uuid": "$SRC", "id": 1, "visible": true, "locked": false,
        "pos": {"x": 0.0, "y": 0.0}, "rot": 0.0, "scale": {"x": 1.0, "y": 1.0}, "align": 5,
        "bounds_type": 2, "bounds_align": 0, "bounds": {"x": 1920.0, "y": 1080.0},
        "crop_left": 0, "crop_top": 0, "crop_right": 0, "crop_bottom": 0,
        "scale_filter": "disable", "blend_method": "default", "blend_type": "normal", "group_item_backup": false}]}}
  ],
  "groups": [], "quick_transitions": [], "transitions": [], "saved_projectors": [],
  "current_transition": "Fade", "transition_duration": 300, "preview_locked": false, "scaling_enabled": false
}
EOF
fi

# ---------- 5. .env ----------
# Window size in screen points: the main display's logical size, capped at 1920x1080.
WINDOW_SIZE="$(swift - 2>/dev/null <<'EOF'
import AppKit
let f = NSScreen.main!.frame
print("\(min(Int(f.width), 1920)),\(min(Int(f.height), 1080))")
EOF
)"
ENV="$SKILL_DIR/.env"
if [ -f "$ENV" ]; then
  skip ".env exists (not rewritten); checking values"
  grep -q "^OBS_WS_PASSWORD=$PW\$" "$ENV" || echo "    WARNING: OBS_WS_PASSWORD in .env differs from OBS's websocket password"
  grep -q '^CHROME_PATH=.' "$ENV" || echo "    WARNING: CHROME_PATH missing in .env (found: $CHROME_PATH)"
else
  say "writing .env"
  cat > "$ENV" <<EOF
# browser-recording skill config. Private: holds the OBS websocket password.
OBS_WS_URL=ws://127.0.0.1:$PORT
OBS_WS_PASSWORD=$PW
OBS_APP=/Applications/OBS.app
OBS_PROFILE=$PROFILE
OBS_COLLECTION=$COLLECTION
OBS_SCENE=$SCENE
CHROME_PATH=$CHROME_PATH
# Logical points (not pixels), from the main display's size
WINDOW_SIZE=${WINDOW_SIZE:-1920,1080}
WINDOW_POSITION=0,0
EXTENSION_PATH=
OUTPUT_ROOT=$REC_DIR
FAKE_CURSOR=true
# true|false; unset = only when the timeline has osClick steps
SHOW_SYSTEM_CURSOR=
EOF
  chmod 600 "$ENV"
fi

# ---------- 6. Permissions (manual) ----------
term_app() {  # first ancestor process that lives inside an .app bundle
  local p=$$ c
  while [ "$p" -gt 1 ]; do
    p=$(ps -o ppid= -p "$p" | tr -d ' ')
    c=$(ps -o comm= -p "$p")
    if [[ "$c" == *.app/* ]]; then c="${c%%.app/*}.app"; echo "${c##*/}"; return; fi
  done
}
TERM_APP="$(term_app)"
AX="$(swift -e 'import ApplicationServices; print(AXIsProcessTrusted())' 2>/dev/null | tail -1 || echo unknown)"
cat <<EOF

Setup done. Grant these by hand (System Settings → Privacy & Security), then fully quit and reopen the app:
  • Screen & System Audio Recording (录屏与系统录音) → OBS   (without it the recording is black)
  • Accessibility (macOS 27: Device Control and Data Access / 设备控制和数据访问) → ${TERM_APP:-your terminal app}
      (needed only for osClick/osKey; currently trusted: $AX). Not listed? Add it with the + button.
Recommended for clean frames: Desktop & Dock → auto-hide the Dock (else a black strip at the bottom),
  Menu Bar → auto-hide the menu bar: Always (else the macOS menu bar is in every frame).
Verify with:  node "$SKILL_DIR/scripts/run.mjs" "$SKILL_DIR/examples/demo.json"
EOF
