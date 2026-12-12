# browser-recording

Scripted Chrome for Testing sessions recorded by OBS. The tool lives in `skill/` (linked into each agent's skills folder); start with `node skill/scripts/run.mjs --help`.

- Before finishing a change: `cd skill && npm test` (also the pre-commit hook; enable once with `git config core.hooksPath .githooks`).
- Turn a recurring failure into a lint rule (`skill/scripts/lint.mjs`) or a test (`skill/test/`), not into more prose here.
