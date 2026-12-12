#!/usr/bin/env bash
# make-replicate.sh <A|B|C|base> <dest-parent>  → prints the new project dir.
# Builds an isolated copy of the current working tree that differs between conditions ONLY in agent-facing text:
#   C: root AGENTS.md (+ CLAUDE.md importing it)      B: C + skill/SKILL.md (pruned)      A: C + skill/SKILL.md (full)
# One commit with fixed author/date and no history, so nothing about other conditions is reachable via git.
set -euo pipefail
COND="$1"; PARENT="$2"
REPO="$(cd "$(dirname "$0")/.." && pwd)"
DIR="$PARENT/browser-recording"
rm -rf "$DIR"; mkdir -p "$DIR"
rsync -a --exclude node_modules --exclude .env --exclude SKILL.md --exclude .DS_Store "$REPO/skill" "$REPO/marginpulse" "$REPO/.githooks" "$REPO/.gitignore" "$DIR/"
mkdir -p "$DIR/fixtures" && cp -R "$REPO/eval/fixtures/tabnotes" "$DIR/fixtures/"
cp -c -R "$REPO/skill/node_modules" "$DIR/skill/node_modules" 2>/dev/null || cp -R "$REPO/skill/node_modules" "$DIR/skill/node_modules"
if [ "$COND" != base ]; then
  cp "$REPO/eval/conditions/AGENTS.md" "$DIR/AGENTS.md"; printf '@AGENTS.md\n' > "$DIR/CLAUDE.md"
fi
if [ "$COND" = A ] || [ "$COND" = B ]; then
  sed -e "s#{{SKILL_DIR}}#$DIR/skill#g" -e "s#{{REPO}}#$DIR#g" "$REPO/eval/conditions/SKILL.$COND.md" > "$DIR/skill/SKILL.md"
  mkdir -p "$DIR/.claude/skills" && ln -s ../../skill "$DIR/.claude/skills/browser-recording"
fi
CHROME="$(grep '^CHROME_PATH=' "$REPO/skill/.env" | cut -d= -f2-)"
cat > "$DIR/skill/.env" <<ENV
OBS_WS_URL=ws://127.0.0.1:4999
OBS_WS_PASSWORD=not-available-here
OBS_APP=/nonexistent/OBS.app
CHROME_PATH=$CHROME
WINDOW_SIZE=1280,720
WINDOW_POSITION=0,0
OUTPUT_ROOT=$PARENT/recordings
ENV
chmod 600 "$DIR/skill/.env"
cd "$DIR" && git init -q -b main && git add -A && \
  GIT_AUTHOR_DATE='2026-12-01T12:00:00Z' GIT_COMMITTER_DATE='2026-12-01T12:00:00Z' \
  git -c user.name=dev -c user.email=dev@example.com -c core.hooksPath=/dev/null commit -qm "initial" && git config core.hooksPath .githooks
echo "$DIR"
