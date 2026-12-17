# Learning Tools — Plan Overview

Three features, one plan each. Hand each plan to an implementer (human or model) together
with the design doc: `docs/superpowers/specs/2026-12-17-learning-tools-design.md`.

| # | Plan | Depends on | Touches |
|---|------|-----------|---------|
| 1 | `2026-12-17-01-loop-and-speed.md` | — | new `shared/practice-utils.js`, `content/content.js`, `manifest.json`, `scripts/verify.mjs`, `popup/popup.html`, READMEs |
| 2 | `2026-12-17-02-speaking-score.md` | **Plan 1** (uses `shared/practice-utils.js` and the `.dsl-practice-controls` row) | `shared/practice-utils.js`, `content/content.js`, `scripts/verify.mjs`, `popup/popup.html`, READMEs |
| 3 | `2026-12-17-03-ai-grammar-breakdown.md` | — | `shared/constants.js`, `background/service-worker.js`, `content/content.js`, `scripts/verify.mjs`, `popup/popup.html`, READMEs |

## Order
Run **1 → 2 → 3** on one branch. Plan 3 can run in parallel with 1/2 on its own branch;
expect small merge conflicts only in `popup/popup.html` (tips list), the READMEs and
`scripts/verify.mjs` (each appends a section) — keep both sides.

## Branch
```bash
git switch main && git pull && git switch -c feat/learning-tools
```

## Project conventions every plan assumes
- Plain JavaScript MV3 extension, **no build step, no npm dependencies**. Shared files are IIFEs
  that publish an API on `globalThis.DSL_*` and also `module.exports` for Node tests.
- `content/content.js` is one big IIFE; add new functions **inside** it, next to related code.
  The overlay UI lives in a shadow root; its CSS is the `SHADOW_STYLES` template string.
- Build DOM with `document.createElement` + `textContent` only. **Never `innerHTML`.**
- The service worker keeps its **own copy** of `MESSAGE_TYPES` (top of
  `background/service-worker.js`); a new message type must be added there **and** in
  `shared/constants.js`.
- Identifiers: functions start with a verb; booleans start with `is`/`has`; files kebab-case.
- Commits: conventional (`feat:`, `fix:`, `docs:`), **no `Co-Authored-By` lines**.

## How to verify (every plan)
```bash
node scripts/verify.mjs          # manifest, syntax, CSP, unit tests → "✅ All ... checks passed!"
node scripts/build-browsers.mjs  # builds dist/ zips for Chrome, Edge, Firefox
```
Manual check: `chrome://extensions` → Developer mode → **Load unpacked** → repo root.
Open a YouTube video with English CC (e.g. any TED talk), turn CC on, then follow the plan's
manual checklist. Reload the extension and the YouTube tab after each code change.
