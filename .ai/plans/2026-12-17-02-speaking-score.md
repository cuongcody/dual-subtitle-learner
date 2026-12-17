# Speaking Score Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. If your agent has no such skill, work the tasks top to bottom and tick the boxes.

**Goal:** A 🎤 button lets the learner say the current subtitle line; the extension shows each word as matched/missed, an overall % score, and what it heard.

**Architecture:** A pure `scorePronunciation(expectedText, spokenText)` in `shared/practice-utils.js` aligns words by longest common subsequence and is unit-tested. `content/content.js` adds a 🎤 button to the control row (from Plan 1), runs the browser's built-in `SpeechRecognition` once per click, and renders a score panel inside the subtitle box.

**Tech Stack:** Plain JS MV3 extension; Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`); Node `assert` tests.

**Spec:** `docs/superpowers/specs/2026-12-17-learning-tools-design.md` (section 2). **Requires Plan 1 merged** (`shared/practice-utils.js`, `.dsl-practice-controls`, `.dsl-ctrl-btn`, `state.practiceControlsEl`). Read `.ai/plans/2026-12-17-00-learning-tools-overview.md` for conventions.

## Global Constraints
- Word-level match only; no phoneme scoring, no paid APIs.
- 🎤 button shown **only** when `window.SpeechRecognition || window.webkitSpeechRecognition` exists (absent on Firefox → hidden, nothing else breaks).
- Recognition language: `auto` → `en-US`; otherwise the mapping table in Task 2.
- One-shot recognition: `continuous = false`, `interimResults = false`, `maxAlternatives = 3`; score = best of the alternatives.
- Clicking 🎤 pauses the video; it does **not** auto-resume.
- Score is `round(matchedExpectedWords / expectedWords × 100)`; comparison is case-insensitive, treats `’` as `'`, ignores punctuation and numbers.
- Chinese/Japanese characters are compared one character at a time.
- Score panel colours: ≥ 80 good (green), ≥ 50 ok (amber), else low (red).
- DOM via `createElement` + `textContent` only.

## Review Focus
1. **Microphone blocked or denied** (`not-allowed` / `service-not-allowed`) → clear toast telling the user to allow the mic for youtube.com, button returns to idle. Task 2 error table + manual check 4.
2. **Line changes while listening or after scoring** → the score is always for the line captured at click time; the panel hides once the displayed line changes. Task 2 step 6 + manual check 6.
3. **Silence** (`no-speech`) → "Didn't hear anything" toast, no empty panel. Manual check 5.
4. **Learner says the right words in a different order or adds filler** ("um, I think…") → extra spoken words don't lower the score; order matters via LCS. Pinned by tests in Task 1.
5. **Curly apostrophes in YouTube captions** (`Don’t`) vs recognizer output (`don't`) → treated as equal. Pinned by test in Task 1.

---

### Task 1: `scorePronunciation` in `shared/practice-utils.js`

**Files:**
- Modify: `shared/practice-utils.js`
- Test: `scripts/verify.mjs`

**Interfaces:**
- Consumes: `globalThis.DSL_TEXT_UTILS.tokenizeSubtitle(text)` → `[{ type: 'word' | 'separator', text, normalized }]` (already loaded before this file in the manifest and in `verify.mjs`).
- Produces: `scorePronunciation(expectedText: string, spokenText: string): { score: number /*0–100 int*/, words: Array<{ text: string, matched: boolean }>, heard: string }` — exported in the `api` object next to Plan 1's helpers.

- [ ] **Step 1: Write the failing tests** — append to `scripts/verify.mjs` before the final `console.log`:

```js
// 11. Unit test scorePronunciation (speaking score)
const perfect = practiceUtils.scorePronunciation('Stay hungry, stay foolish.', 'stay hungry stay foolish');
assert.equal(perfect.score, 100);
assert.ok(perfect.words.every((w) => w.matched));
assert.deepEqual(perfect.words.map((w) => w.text), ['Stay', 'hungry', 'stay', 'foolish']);

const partial = practiceUtils.scorePronunciation('I think we should go now', 'I think we go');
assert.deepEqual(partial.words.map((w) => w.matched), [true, true, true, false, true, false]);
assert.equal(partial.score, 67);

const filler = practiceUtils.scorePronunciation('I think so', 'um I really think so yeah');
assert.equal(filler.score, 100, 'extra spoken words do not reduce the score');

assert.equal(practiceUtils.scorePronunciation('one two three', 'three two one').score, 33, 'order matters');
assert.equal(practiceUtils.scorePronunciation('Don’t give up', "don't give up").score, 100, 'curly apostrophe');
assert.equal(practiceUtils.scorePronunciation('我爱你', '我爱').score, 67, 'CJK compared per character');

const silent = practiceUtils.scorePronunciation('Hello world', '');
assert.equal(silent.score, 0);
assert.equal(silent.heard, '');
assert.deepEqual(silent.words.map((w) => w.matched), [false, false]);

assert.deepEqual(practiceUtils.scorePronunciation('', 'hello'), { score: 0, words: [], heard: 'hello' });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node scripts/verify.mjs`
Expected: FAIL — `practiceUtils.scorePronunciation is not a function`.

- [ ] **Step 3: Implement `scorePronunciation`** in `shared/practice-utils.js` and add it to `api`. Tokenize both sides with `tokenizeSubtitle` (words only), after replacing `’` with `'` and putting spaces around each CJK character so each becomes its own token. The alignment is a standard LCS; this backtrack marks which **expected** words were matched:

```js
const CJK_CHAR = /([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/gu;

function toWordTokens(text) {
  const { tokenizeSubtitle } = globalThis.DSL_TEXT_UTILS;
  const prepared = String(text || '').replace(/’/g, "'").replace(CJK_CHAR, ' $1 ');
  return tokenizeSubtitle(prepared).filter((token) => token.type === 'word');
}

function scorePronunciation(expectedText, spokenText) {
  const expected = toWordTokens(expectedText);
  const spoken = toWordTokens(spokenText).map((token) => token.normalized);
  const heard = String(spokenText || '').trim();
  if (expected.length === 0) return { score: 0, words: [], heard };

  const rows = expected.length;
  const cols = spoken.length;
  const lcs = Array.from({ length: rows + 1 }, () => new Array(cols + 1).fill(0));
  for (let i = rows - 1; i >= 0; i--) {
    for (let j = cols - 1; j >= 0; j--) {
      lcs[i][j] = expected[i].normalized === spoken[j]
        ? lcs[i + 1][j + 1] + 1
        : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  const matched = new Array(rows).fill(false);
  let i = 0;
  let j = 0;
  while (i < rows && j < cols) {
    if (expected[i].normalized === spoken[j]) {
      matched[i] = true;
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }

  const hits = matched.filter(Boolean).length;
  return {
    score: Math.round((hits / rows) * 100),
    words: expected.map((token, index) => ({ text: token.text, matched: matched[index] })),
    heard
  };
}
```

`toWordTokens` stays private (not in `api`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `node scripts/verify.mjs` → `✅ All ... checks passed!`

- [ ] **Step 5: Commit**

```bash
git add shared/practice-utils.js scripts/verify.mjs
git commit -m "feat: add word-level pronunciation scoring"
```

---

### Task 2: 🎤 button, recognition flow, score panel, docs

**Files:**
- Modify: `content/content.js` — imports, constants near the top of the IIFE, `state`, `SHADOW_STYLES`, `mountOverlay`, `renderOverlay` (~line 1217), `yt-navigate-finish` listener
- Modify: `popup/popup.html` (Shortcuts & Tips), `README.md`, `README.vi.md`, `PRIVACY.md`

**Interfaces:**
- Consumes: `scorePronunciation` (Task 1); from Plan 1: `state.practiceControlsEl`, `.dsl-ctrl-btn`, `.is-active`; existing `showToast`, `state.currentSourceText`, `state.settings.sourceLang`, `state.videoEl`.
- Produces: `startSpeakingPractice(): void`, `renderScorePanel(lineText: string, result): void`, `hideScorePanel(): void`.

- [ ] **Step 1: Constants and imports.** Add `scorePronunciation` to the `DSL_PRACTICE_UTILS` destructure. Near the other top-level constants add:

```js
const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition || null;

const SPEECH_LANGS = {
  auto: 'en-US', en: 'en-US', ja: 'ja-JP', ko: 'ko-KR', 'zh-CN': 'zh-CN',
  fr: 'fr-FR', de: 'de-DE', es: 'es-ES'
};

const SPEECH_ERROR_MESSAGES = {
  'not-allowed': '🎤 Microphone blocked — allow it for youtube.com in the address bar',
  'service-not-allowed': '🎤 Speech recognition is blocked in this browser',
  'no-speech': "🎤 Didn't hear anything — try again",
  'audio-capture': '🎤 No microphone found',
  network: '🎤 Speech service unreachable — check your connection',
  aborted: '🎤 Cancelled'
};
```

Unknown error codes → `'🎤 Speech recognition failed'`.

- [ ] **Step 2: State fields:** `micBtnEl: null`, `speechRecognition: null`, `scorePanelEl: null`, `scoreLineText: ''`.

- [ ] **Step 3: Styles** (append to `SHADOW_STYLES`):

```css
.dsl-ctrl-btn.is-listening { border-color: #f87171; color: #f87171; animation: dsl-pulse 1s ease-in-out infinite; }
@keyframes dsl-pulse { 50% { opacity: 0.55; } }
.dsl-score-panel {
  margin-top: 6px;
  padding: 6px 8px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.06);
  font-size: 13px;
  text-align: left;
}
.dsl-score-head { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; }
.dsl-score-badge { font-weight: 700; padding: 1px 8px; border-radius: 999px; }
.dsl-score-badge.is-good { background: #059669; color: #fff; }
.dsl-score-badge.is-ok { background: #d97706; color: #fff; }
.dsl-score-badge.is-low { background: #dc2626; color: #fff; }
.dsl-score-word.is-hit { color: #34d399; }
.dsl-score-word.is-miss { color: #f87171; text-decoration: underline wavy; }
.dsl-score-heard { margin-top: 4px; color: #9ca3af; font-size: 12px; }
```

- [ ] **Step 4: Build the button and panel in `mountOverlay`.**
  - Only if `SpeechRecognitionCtor`: create a `dsl-ctrl-btn` with text `🎤`, `title="Say this line and get a score"`, `aria-label="Practise speaking this line"`, click → `startSpeakingPractice()`; append it to the practice controls row; store `state.micBtnEl`.
  - Always: create `<div class="dsl-score-panel" hidden aria-live="polite">`, append it to `box` **after** `targetLine`; store `state.scorePanelEl`.

- [ ] **Step 5: Implement `startSpeakingPractice()`:**
  1. If `state.speechRecognition` exists → `state.speechRecognition.abort()` and return (second click cancels).
  2. `const lineText = state.currentSourceText;` if empty → toast `No subtitle line to practise`, return.
  3. Pause the video if playing.
  4. Create `new SpeechRecognitionCtor()`; set `lang = SPEECH_LANGS[state.settings.sourceLang] || 'en-US'`, `continuous = false`, `interimResults = false`, `maxAlternatives = 3`.
  5. `onresult`: take `Array.from(event.results[0] || [], (alt) => alt.transcript)`; score each with `scorePronunciation(lineText, transcript)`; keep the highest `score`; `renderScorePanel(lineText, best)`.
  6. `onerror`: `showToast(SPEECH_ERROR_MESSAGES[event.error] || '🎤 Speech recognition failed')`.
  7. `onend`: `state.speechRecognition = null`; remove `is-listening` from `state.micBtnEl`.
  8. Assign `state.speechRecognition`, add `is-listening` to the button, toast `🎤 Listening… say the line`, then `start()` inside `try/catch` (on throw: reset state + button, toast the generic failure).

- [ ] **Step 6: Implement `renderScorePanel(lineText, result)` and `hideScorePanel()`.**
  - `renderScorePanel`: `state.scoreLineText = lineText`; rebuild the panel with `replaceChildren()`:
    - head row: badge span `🎤 ${result.score}%` with class `dsl-score-badge` + `is-good` / `is-ok` / `is-low` (thresholds in Global Constraints); a `dsl-ctrl-btn` `↻ Try again` → `startSpeakingPractice()`; a `dsl-ctrl-btn` `×` (`aria-label="Close score"`) → `hideScorePanel()`.
    - words row: one `<span class="dsl-score-word is-hit|is-miss">` per `result.words` item, separated by text-node spaces.
    - heard row (`dsl-score-heard`): `Heard: "${result.heard}"`, or `Heard: (nothing)` when empty.
    - `panel.hidden = false`.
  - `hideScorePanel`: `hidden = true`, `state.scoreLineText = ''`.
  - In `renderOverlay`, right after the `is-empty` early-return block, add: if `state.scoreLineText && state.scoreLineText !== state.currentSourceText` → `hideScorePanel()`. Also call `hideScorePanel()` inside that early-return block (overlay empty).
  - In `yt-navigate-finish`: `state.speechRecognition?.abort(); hideScorePanel();`

- [ ] **Step 7: Docs.**
  - `popup/popup.html` Shortcuts & Tips: `<li><strong>🎤</strong> (hover subtitles): say the line and get a word-by-word score — Chrome, Edge &amp; Safari</li>`
  - `README.md` Features: `- **Speaking Score**: Press 🎤, say the subtitle line, and see which words you got right with a % score (Chrome, Edge, Safari).`
  - `README.vi.md` Features: `- **Chấm điểm phát âm**: Nhấn 🎤, đọc lại câu phụ đề và xem từ nào đúng/sai cùng điểm % (Chrome, Edge, Safari).`
  - `PRIVACY.md` → in "Third-Party Services", add: `- **Your browser's speech recognition service** — *only when you press 🎤*. Audio is processed by the browser vendor (Chrome and Edge send it to Google's / Microsoft's speech service; Safari uses Apple's). The Extension only receives the recognized text, uses it to compute the score locally, and does not store it.` Update "Last updated".

- [ ] **Step 8: Verify**

Run: `node scripts/verify.mjs` → passes. Run: `node scripts/build-browsers.mjs` → builds.

Manual checklist (Chrome, English CC on):
1. Hover subtitles → 🎤 appears next to 🔁 and the speed button.
2. Click 🎤 → video pauses, button pulses red, browser asks for the microphone for youtube.com → allow.
3. Say the line correctly → panel shows a green badge (≥ 80%), words green, "Heard: …" matches.
4. Block the mic (site settings) and click 🎤 → toast "Microphone blocked…", button stops pulsing.
5. Click 🎤 and stay silent → "Didn't hear anything" toast, no panel.
6. Get a score, press Space to resume → panel hides when the next line appears.
7. Click 🎤 then click again before speaking → listening stops (toast "Cancelled").
8. Firefox build (`dist/firefox/`, about:debugging) → no 🎤 button; 🔁 and speed still work.

- [ ] **Step 9: Commit**

```bash
git add content/content.js popup/popup.html README.md README.vi.md PRIVACY.md
git commit -m "feat: add speaking practice with word-level score"
```
