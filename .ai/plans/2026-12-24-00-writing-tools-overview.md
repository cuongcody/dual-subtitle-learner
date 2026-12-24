# Writing Tools — Overview

Three plans, built and shipped in this order. Each one leaves a working, releasable extension.

| # | Plan | Version | Result |
|---|---|---|---|
| 1 | [Popup redesign](2026-12-24-01-popup-redesign.md) | 1.10.0 | Clean popup: Words / Review / Settings, with settings in groups |
| 2 | [Sentence fixer](2026-12-24-02-sentence-fixer.md) | 1.11.0 | New **Write** tab: paste text, get it corrected, reworded and translated |
| 3 | [Page tools](2026-12-24-03-page-tools.md) | 1.12.0 | Writing checker, saved-word highlights and double-click lookup on any website |

The redesign goes first so the new features land in their final place. Plan 3 reuses the checker, helpers and word card from plan 2.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| Spelling and grammar engine | **Harper 3.2.0** (`harper.js`, Apache-2.0), bundled | Runs offline in ~5–30 ms per check, no key, and typed text never leaves the browser |
| Not LanguageTool's public API | Rejected | Its rules forbid automated requests, so checking while typing isn't allowed; it would also send everything typed to a third party |
| AI rewriting | Own Gemini / Claude key only | Same rule already chosen for 🧠 Explain grammar; Cloud AI would need a server change |
| Without a key | Harper fixes + free translation | The Write tab is still useful for everyone |
| Access to other websites | Optional, off by default, requested when switched on | A required all-sites permission would disable the extension for current users until they accept it |
| Page highlights | CSS Custom Highlight API | Doesn't change the page's HTML, so it can't break sites |

## Verified before planning (2026-12-24)

- Chrome 159, throwaway extension: Harper loads in a **module** service worker next to the current `service-worker.js`. Cold start plus first check: 425 ms.
- Same run: a content script can register a `::highlight()`.
- Harper flagged 12 of 15 mistakes in a small learner sample. It missed "Yesterday I go", "look forward to meet" and "peoples".
- Harper's own `isLikelyEnglish()` says no to short English with mistakes ("She go home and buyed a aple."), so plan 2 uses its own word-based check. On 34 samples it was wrong four times: it missed three short English ones ("Teh qick brwn fox", "ok thx", "Meeting tomorrow 9am") and accepted one Vietnamese sentence typed without accents.
- For "aple", Harper suggests able/ale/ample, **not apple**. Ambiguous fixes must therefore never be applied automatically.

**Not verified:** Firefox, Safari/iOS and Edge. Each plan lists what to check there.

## Costs and risks

- **Download size:** about 72 KB → about 8.5 MB (the checker is 20 MB unpacked).
- **English only:** the free checker handles English. AI fixing handles any language.
- **Chrome Web Store:** the listing's single purpose is YouTube subtitles. Checking writing on every site stretches that, and reviewers may object. Plan 3 rewrites the listing around "learn a language from what you watch, read and write". If it is still rejected, plans 1 and 2 stand on their own.
- **Privacy policy is already wrong:** `PRIVACY.md` says there are no accounts and no servers, but cloud sync shipped in v1.9.0. Fix this in plan 1, before the next store upload.

## Rules for every plan

- Plain JavaScript, no build step. Shared files are IIFEs that publish `globalThis.DSL_*` and `module.exports`.
- Build DOM with `textContent` / `createElement`. No `innerHTML`.
- Functions start with a verb, booleans with `is` / `has`. No nested ternaries. Comments explain only *why*.
- `DEFAULT_SETTINGS`, `STORAGE_KEYS` and `MESSAGE_TYPES` exist in **both** `shared/constants.js` and `background/service-worker.js`. Change both.
- Work on a branch. Conventional commits, no Co-Authored-By line.
- Done means `node scripts/build-browsers.mjs` passes **and** the plan's manual checks pass.
