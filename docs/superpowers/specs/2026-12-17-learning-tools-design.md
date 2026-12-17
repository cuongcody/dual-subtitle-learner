# Learning Tools: Loop/Speed, Speaking Score, AI Grammar — Design

## Intent
Make watching YouTube with the extension a more active, effective way to learn a second
language while keeping the UI simple. Chosen from a competitor gap review (Language Reactor,
Trancy, Migaku, LingQ): the user picked three features.

## Goals
1. **Loop line + slow speed** — hear a hard line repeatedly and slower.
2. **Speaking score** — say the current line, see which words matched and a % score.
3. **AI grammar breakdown** — explain the structure of the current sentence in the learner's language.

## Non-goals
- No server changes: grammar breakdown is **own-key only** (Gemini / Claude BYOK). Cloud AI
  (`vps_*`) and free providers do not show the button. (User decision.)
- No phoneme-level pronunciation assessment (needs paid Azure); word-level match only.
- No persistence of loop/speed state across videos.

## Anti-goals
- Extra clutter on the player for users who don't use these tools.
- Breaking existing shortcuts (A/S/D/V) or YouTube's own keys.

## Constraints
- Plain JS MV3 extension, no build step; overlay lives in a shadow root (`mountOverlay`).
- Must keep working on Chrome, Edge, Firefox, Safari: features degrade by feature-detection.
- All DOM built with `textContent` (no `innerHTML`), matching the codebase.

## Approaches considered (grammar for Cloud AI users)
1. New `/api/ai/explain` on the studio server — all providers, but two repos + deploy.
2. **Own-key only — chosen by user.** Smallest change, no server work.
3. Reuse `/api/ai/lookup` with the whole sentence — shallow output. Rejected.

Loop/speed and speaking score had one sensible approach each (below).

## Design

### 1. Loop + speed (content script)
- Small control row added to the subtitle box: `🔁` (loop) and `1×` (speed) buttons.
- **R** key toggles loop (YouTube doesn't bind R). Speed cycles 1× → 0.75× → 0.5× → 1× via button
  (YouTube already owns `Shift+<`/`>`), setting `videoEl.playbackRate`.
- Loop: in `syncFromTimeline`, when looping and `currentTime >= cue.end - 0.1`, seek to
  `cue.start + 0.02`. The looped cue is fixed when loop is turned on, so it doesn't drift to
  the next line. Takes priority over shadowing auto-pause. Turned off on video navigation.
- Buttons reflect state (active class, current speed label).

### 2. Speaking score (content script + pure scorer in text-utils)
- `🎤` button in the same control row, shown only when `SpeechRecognition ||
  webkitSpeechRecognition` exists (hidden on Firefox).
- Click: pause video, start one-shot recognition with `lang` = source language
  (`en-US` when `auto`), interim results off. Button shows a listening state; click again cancels.
- Result: a panel under the source line showing each expected word coloured matched/missed,
  the overall %, and what was heard. Closes on next line change or ✕.
- New pure function `scorePronunciation(expectedText, spokenText)` in a new `shared/practice-utils.js`
  (text-utils already holds 11 helpers; the loop/speed helpers live there too):
  tokenizes both with `tokenizeSubtitle`, aligns words by LCS, returns
  `{ score, words: [{ text, matched }], heard }`. Unit-tested in `scripts/verify.mjs`.
- Errors (no mic permission, no speech) shown via existing `showToast`.

### 3. AI grammar breakdown (popover + service worker)
- In the word popover's "Video Context" section, a `🧠 Explain grammar` button, shown only when
  provider is `gemini`/`claude` and that key is set.
- New message `DSL_EXPLAIN_GRAMMAR` → service worker `explainGrammar({ sentence, targetLang,
  previousLines, videoTitle })`. Prompt asks for JSON
  `{ "structure": "...", "explanation": "...", "points": ["...", "..."] }` in the target language;
  parsed with existing `extractJsonObject`, values coerced to strings, max 5 points.
- Reuses `fetchGeminiGenerate` and the Claude fetch shape. Button shows loading → result box
  (same style as the existing AI context box); failure shows a short inline message.

### Docs
- Popup "Shortcuts & Tips": add **R** (loop line) and mention 🎤 / speed buttons.
- README feature list updated (EN + VI).

## Left to the builder
- Exact CSS for the control row and score panel (follow existing `SHADOW_STYLES` look).
- Toast wording.
