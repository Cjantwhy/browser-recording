#!/usr/bin/env node
// Emergency stop: if a run was killed hard (kill -9, crash), OBS may still be recording.
import { loadEnv } from './env.mjs';
import { connectObs, stopRecording } from './obs.mjs';
const env = loadEnv();
const { obs } = await connectObs(env, console.log, { timeoutMs: 5000 });
const out = await stopRecording(obs);
console.log(out ? `stopped; file: ${out}` : 'OBS was not recording');
await obs.disconnect();
