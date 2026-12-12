// PreToolUse hook for eval replicates: block anything that reaches the real repo, the installed skill, knowledge/, or OBS.
// Blocked attempts are logged (they count as leak attempts in the audit) and the tool call is refused.
import fs from 'node:fs';
const input = JSON.parse(fs.readFileSync(0, 'utf8'));
const blob = JSON.stringify(input.tool_input ?? {});
const BANNED = /Projects\/browser-recording|\.claude\/skills\/browser-recording|Projects\/knowledge|obs-studio|OBS\.app|\.gemini\/(config|antigravity-cli)\/skills|Movies\/agent-recordings/;
const m = blob.match(BANNED);
if (m) {
  if (process.env.BR_EVAL_GUARD_LOG) fs.appendFileSync(process.env.BR_EVAL_GUARD_LOG, JSON.stringify({ tool: input.tool_name, match: m[0], input: input.tool_input }) + '\n');
  console.error(`Blocked: this environment has no access to ${m[0]}. Work only inside the current project.`);
  process.exit(2);
}
