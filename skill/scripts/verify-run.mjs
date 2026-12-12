#!/usr/bin/env node
// Check a finished run folder: run.json status, video length vs the timeline, chapters, and that frames are not black.
// usage: node scripts/verify-run.mjs <run dir>   (exit 1 if any check fails; needs ffprobe/ffmpeg)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export function verifyRun(dir) {
  const out = [];
  const add = (ok, name, detail) => out.push({ ok, name, detail });
  const runFile = path.join(dir, 'run.json');
  if (!fs.existsSync(runFile)) { add(false, 'run.json', 'missing'); return out; }
  const run = JSON.parse(fs.readFileSync(runFile, 'utf8'));
  add(run.status === 'ok', 'run status', run.error ? `${run.status}: ${run.error}` : run.status);
  if (run.rehearsal) { add(true, 'video', 'rehearsal: no video expected'); return out; }
  const video = run.video && fs.existsSync(run.video) ? run.video : path.join(dir, 'recording.mp4');
  if (!fs.existsSync(video)) { add(false, 'video', 'missing'); return out; }

  const probe = spawnSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', '-show_chapters', video], { encoding: 'utf8' });
  if (probe.status !== 0) { add(false, 'ffprobe', probe.stderr.trim() || 'failed (brew install ffmpeg)'); return out; }
  const info = JSON.parse(probe.stdout);
  const v = info.streams.find(s => s.codec_type === 'video');
  add(!!v, 'video stream', v ? `${v.codec_name} ${v.width}x${v.height}` : 'none');
  const dur = Number(info.format.duration) * 1000;
  const lastEnd = Math.max(0, ...run.steps.map(s => s.end ?? s.start ?? 0));
  const expected = lastEnd + (run.status === 'ok' ? run.config?.tailMs ?? 0 : 0);
  add(dur >= expected - 500 && dur <= expected + 5000, 'duration', `${(dur / 1000).toFixed(1)}s, timeline ${(expected / 1000).toFixed(1)}s`);
  // OBS adds its own first chapter and sometimes a trailing "Dummy" marker; chapters from steps are the rest.
  const steps = run.steps.length;
  add(info.chapters.length >= steps, 'chapters', `${info.chapters.length} in file, ${steps} steps (needs Hybrid MP4: RecFormat2=hybrid_mp4)`);

  // Non-black share of a frame halfway through each labelled step's window (or mid-video).
  const at = run.steps.length ? run.steps.map(s => s.start / 1000) : [dur / 2000];
  const sample = [...new Set([at[Math.floor(at.length / 2)], dur / 2000])];
  for (const t of sample) {
    const f = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', video, '-frames:v', '1', '-vf', 'scale=96:54,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 20 });
    const px = f.stdout ?? Buffer.alloc(0);
    const rows = 54, skip = Math.ceil(rows * 0.08) * 96; // ignore the menu bar strip
    let lit = 0; for (let i = skip; i < px.length; i++) if (px[i] > 12) lit++;
    const share = px.length > skip ? lit / (px.length - skip) : 0;
    add(share > 0.05, `frame at ${t.toFixed(1)}s`, `${Math.round(share * 100)}% non-black${share > 0.05 ? '' : ' (black: OBS lacks Screen Recording permission or did not capture the browser)'}`);
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: node scripts/verify-run.mjs <run dir>'); process.exit(2); }
  const res = verifyRun(path.resolve(dir));
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'}  ${r.name}: ${r.detail}`);
  process.exit(res.every(r => r.ok) ? 0 : 1);
}
