# Loop Line + Slow Speed Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. If your agent has no such skill, work the tasks top to bottom and tick the boxes.

**Goal:** Let learners loop the current subtitle line (button or **R** key) and cycle playback speed 1× → 0.75× → 0.5× from a small control row on the subtitle box.

**Architecture:** Two pure helpers (`getNextPlaybackRate`, `getLoopAction`) live in a new shared file `shared/practice-utils.js` and are unit-tested in `scripts/verify.mjs`. `content/content.js` adds a hover-revealed control row to the subtitle box, hooks the loop check into the existing 70 ms `syncFromTimeline` tick, and resets state on navigation.

**Tech Stack:** Plain JS MV3 Web Extension, no build step; Node `assert` tests in `scripts/verify.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-17-learning-tools-design.md` (section 1). Read `.ai/plans/2026-12-17-00-learning-tools-overview.md` first for conventions.

## Global Constraints
- Speeds cycle exactly `1 → 0.75 → 0.5 → 1`. Any other current rate (e.g. 1.5 set from YouTube's menu) goes to `1`.
- **R** toggles loop. No new key for speed (YouTube owns `Shift+<` / `Shift+>`).
- Loop seeks back when `currentTime >= cue.end - 0.1`, to `cue.start + 0.02`.
- Loop is locked to the line active when it was turned on; it does not follow the video to the next line.
- Loop wins over shadowing auto-pause.
- Loop and extension-set speed reset on YouTube navigation (`yt-navigate-finish`).
- Loop needs the captured subtitle timeline (`state.timelineCues`); without it, show a toast, do nothing.
- DOM via `createElement` + `textContent` only.

## Review Focus
1. **User scrubs away while looping** → loop turns itself off (toast "🔁 Loop off") instead of yanking the video back. Pinned by `getLoopAction` tests (`'stop'` cases) in Task 1.
2. **YouTube's own speed menu changes the rate** → the `1×` button label follows (`ratechange` listener), and the next click goes to `1` if the rate isn't in the cycle. Pinned by `getNextPlaybackRate(1.5) === 1` test + manual check 6.
3. **Subtitle track is re-captured mid-loop** (user switches CC language) → loop resets, no stale cue reference. Task 3 step 3 + manual check 7.
4. **Shadowing mode on while looping** → no shadowing pause at line end, just loop. Manual check 5.
5. **Pressing R while typing in YouTube search/comments** → ignored (existing input guard in the keydown handler covers it). Manual check 8.

---

### Task 1: `shared/practice-utils.js` with speed + loop helpers

**Files:**
- Create: `shared/practice-utils.js`
- Modify: `manifest.json` (content_scripts JS list)
- Modify: `scripts/verify.mjs` (syntax list + new test section)

**Interfaces:**
- Produces (on `globalThis.DSL_PRACTICE_UTILS` and `module.exports`):
  - `PLAYBACK_RATES: number[]` = `[1, 0.75, 0.5]`
  - `getNextPlaybackRate(currentRate: number): number`
  - `getLoopAction(currentTime: number, cue: { start: number, end: number } | null): 'seek' | 'stop' | 'none'`
- Plan 2 will add `scorePronunciation` to this same file.

- [ ] **Step 1: Write the failing tests** — append to `scripts/verify.mjs`, before the final `console.log`:

```js
// 10. Unit test shared/practice-utils.js (loop + speed)
const practiceUtils = require(path.join(root, 'shared/practice-utils.js'));

assert.deepEqual(practiceUtils.PLAYBACK_RATES, [1, 0.75, 0.5]);
assert.equal(practiceUtils.getNextPlaybackRate(1), 0.75);
assert.equal(practiceUtils.getNextPlaybackRate(0.75), 0.5);
assert.equal(practiceUtils.getNextPlaybackRate(0.5), 1);
assert.equal(practiceUtils.getNextPlaybackRate(1.5), 1, 'off-cycle rate resets to 1');
assert.equal(practiceUtils.getNextPlaybackRate(Number.NaN), 1);

const loopCue = { start: 10, end: 13 };
assert.equal(practiceUtils.getLoopAction(11, loopCue), 'none');
assert.equal(practiceUtils.getLoopAction(12.95, loopCue), 'seek');
assert.equal(practiceUtils.getLoopAction(13.5, loopCue), 'seek', 'overshoot by one poll tick still loops');
assert.equal(practiceUtils.getLoopAction(14.5, loopCue), 'stop', 'scrubbed forward past the line');
assert.equal(practiceUtils.getLoopAction(8, loopCue), 'stop', 'scrubbed back before the line');
assert.equal(practiceUtils.getLoopAction(11, null), 'none');
```

Also add `'shared/practice-utils.js'` to the `jsFiles` array in section 4 of `verify.mjs`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node scripts/verify.mjs`
Expected: FAIL — `Cannot find module '.../shared/practice-utils.js'` (or `--check` fails on the missing file).

- [ ] **Step 3: Create `shared/practice-utils.js`**

Same IIFE/export pattern as `shared/text-utils.js`. Thresholds are fixed by the spec:

```js
(() => {
  const PLAYBACK_RATES = [1, 0.75, 0.5];
  const LOOP_SEEK_LEAD_SEC = 0.1;
  const LOOP_STOP_BEFORE_SEC = 0.5;
  const LOOP_STOP_AFTER_SEC = 1;

  /**
   * Next speed in the 1 → 0.75 → 0.5 cycle; any off-cycle rate returns to 1.
   */
  function getNextPlaybackRate(currentRate) {
    const index = PLAYBACK_RATES.findIndex((rate) => Math.abs(rate - Number(currentRate)) < 0.01);
    if (index === -1) return 1;
    return PLAYBACK_RATES[(index + 1) % PLAYBACK_RATES.length];
  }

  /**
   * Decide what the loop should do at this playback time for the locked cue.
   */
  function getLoopAction(currentTime, cue) {
    if (!cue) return 'none';
    const isOutsideLine =
      currentTime < cue.start - LOOP_STOP_BEFORE_SEC || currentTime > cue.end + LOOP_STOP_AFTER_SEC;
    if (isOutsideLine) return 'stop';
    if (currentTime >= cue.end - LOOP_SEEK_LEAD_SEC) return 'seek';
    return 'none';
  }

  const api = { PLAYBACK_RATES, getNextPlaybackRate, getLoopAction };

  if (typeof globalThis !== 'undefined') {
    globalThis.DSL_PRACTICE_UTILS = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
```

- [ ] **Step 4: Register the file in `manifest.json`** — in the second `content_scripts` entry, insert `"shared/practice-utils.js"` after `"shared/text-utils.js"` and before `"content/content.js"`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `node scripts/verify.mjs`
Expected: `✅ All manifest, icon, syntax, CSP, and unit checks passed!`

- [ ] **Step 6: Commit**

```bash
git add shared/practice-utils.js manifest.json scripts/verify.mjs
git commit -m "feat: add practice utils for loop and playback speed"
```

---

### Task 2: Control row + speed button

**Files:**
- Modify: `content/content.js` — imports (top, ~line 6), `state` (~line 21–80), `SHADOW_STYLES` (append before the closing backtick, ~line 746), `mountOverlay` (~line 899–1069), `attachToPlayer` (~line 2543), `disconnectObservers` (~line 2593), `yt-navigate-finish` listener (~line 2752)

**Interfaces:**
- Consumes: `DSL_PRACTICE_UTILS.getNextPlaybackRate`, `PLAYBACK_RATES` (Task 1).
- Produces for Task 3 and Plan 2:
  - DOM: `<div class="dsl-practice-controls">` inside `.dsl-subtitle-box`; buttons use class `dsl-ctrl-btn`, active state class `is-active`.
  - `state.practiceControlsEl` (the row), `state.speedBtnEl`, `state.loopBtnEl` (created here, wired in Task 3).
  - `cyclePlaybackSpeed(): void`, `syncSpeedButton(): void`.

- [ ] **Step 1: Import the helpers.** Under the existing `DSL_TEXT_UTILS` destructure add:

```js
const { getNextPlaybackRate, getLoopAction } = globalThis.DSL_PRACTICE_UTILS;
```

- [ ] **Step 2: Add state fields** to the `state` object:

```js
practiceControlsEl: null,
speedBtnEl: null,
loopBtnEl: null,
loopCue: null, // cue object locked for looping, or null
isSpeedSetByExtension: false,
```

- [ ] **Step 3: Add styles** to `SHADOW_STYLES`. The row floats above the box's top-right corner so it never changes the box's height, and only shows on hover (or always on touch devices, or while something is active):

```css
.dsl-practice-controls {
  position: absolute;
  right: 6px;
  top: -30px;
  display: flex;
  gap: 4px;
  opacity: 0;
  transition: opacity 0.15s ease;
}
.dsl-subtitle-box:hover .dsl-practice-controls,
.dsl-practice-controls:has(.is-active) {
  opacity: 1;
}
@media (hover: none) {
  .dsl-practice-controls { opacity: 0.85; }
}
.dsl-ctrl-btn {
  appearance: none;
  min-width: 26px;
  height: 24px;
  padding: 0 6px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(12, 14, 20, 0.86);
  color: #f3f4f6;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.dsl-ctrl-btn:hover { background: rgba(55, 65, 81, 0.95); }
.dsl-ctrl-btn.is-active { border-color: #fde047; color: #fde047; }
```

- [ ] **Step 4: Build the row in `mountOverlay`.** After `targetLine` is created and before `box.append(...)`, create the row with two buttons, both `type="button"` and class `dsl-ctrl-btn`:
  - loop button: text `🔁`, `title="Loop this line (R)"`, `aria-label="Loop current line"`, click → `toggleLoopLine()` (defined in Task 3; in this task leave the listener calling a function you add in Task 3 — to keep this task green, add an empty `function toggleLoopLine() {}` stub now, replaced in Task 3).
  - speed button: text `1×`, `title="Playback speed"`, `aria-label="Change playback speed"`, click → `cyclePlaybackSpeed()`.

  Change `box.append(dragHandle, sourceLine, targetLine)` to `box.append(dragHandle, practiceControls, sourceLine, targetLine)`. Store `state.practiceControlsEl`, `state.loopBtnEl`, `state.speedBtnEl`. At the end of `mountOverlay`, call `syncSpeedButton()`.
  The box already stops click propagation, so the buttons won't toggle YouTube play/pause.

- [ ] **Step 5: Implement speed functions** (inside the IIFE, near `jumpToSentence`):
  - `cyclePlaybackSpeed()`: return if no `state.videoEl`; set `state.videoEl.playbackRate = getNextPlaybackRate(state.videoEl.playbackRate)`; set `state.isSpeedSetByExtension = true`; `showToast(\`Speed ${formatPlaybackRate(rate)}\`)`.
  - `syncSpeedButton()`: return if no `state.speedBtnEl`; label = `formatPlaybackRate(state.videoEl?.playbackRate ?? 1)`; toggle `is-active` when rate !== 1.
  - `formatPlaybackRate(rate)` (local, not exported): `` `${Number(Number(rate).toFixed(2))}×` `` → `"1×"`, `"0.75×"`, `"0.5×"`.

- [ ] **Step 6: Keep the label in sync with YouTube's own speed menu.** In `attachToPlayer`, after `state.videoEl = ...`, add `state.videoEl?.addEventListener('ratechange', syncSpeedButton);` In `disconnectObservers`, add the matching `removeEventListener('ratechange', syncSpeedButton)` (before `state.videoEl` can change).

- [ ] **Step 7: Reset extension-set speed on navigation.** In the `yt-navigate-finish` listener add:

```js
if (state.isSpeedSetByExtension && state.videoEl) {
  state.videoEl.playbackRate = 1;
}
state.isSpeedSetByExtension = false;
```

- [ ] **Step 8: Verify**

Run: `node scripts/verify.mjs` → `✅ All ... checks passed!`
Manual: reload extension + YouTube tab; hover the subtitle box → `🔁` and `1×` appear above its top-right corner. Click `1×` → video slows, label `0.75×`, toast `Speed 0.75×`; again → `0.5×`; again → `1×`. Change speed via YouTube's ⚙ menu to 1.5 → label shows `1.5×`.

- [ ] **Step 9: Commit**

```bash
git add content/content.js
git commit -m "feat: add subtitle control row with playback speed button"
```

---

### Task 3: Loop current line (button + R key) and docs

**Files:**
- Modify: `content/content.js` — replace the `toggleLoopLine` stub; `syncFromTimeline` (~line 1960–1977); `handleCapturedTimedText` (~line 2051); keydown handler (~line 2662–2673); `yt-navigate-finish` listener
- Modify: `popup/popup.html` (Shortcuts & Tips list, ~line 209–214)
- Modify: `README.md`, `README.vi.md` (Features list)

**Interfaces:**
- Consumes: `getLoopAction` (Task 1); `state.loopBtnEl`, `state.loopCue`, `.dsl-ctrl-btn.is-active` (Task 2); existing `showToast`, `state.timelineCues`, `state.activeTimelineIndex`.
- Produces: `toggleLoopLine(): void`, `setLoopCue(cue | null): void`.

- [ ] **Step 1: Implement `setLoopCue(cue)` and `toggleLoopLine()`** (replace the stub):
  - `setLoopCue(cue)`: `state.loopCue = cue || null`; toggle `is-active` on `state.loopBtnEl`.
  - `toggleLoopLine()`:
    - if `state.loopCue` → `setLoopCue(null)`, toast `🔁 Loop off`, return.
    - if `!state.timelineCues.length` → toast `Loop works once subtitles load — turn on CC`, return.
    - `cue = state.timelineCues[state.activeTimelineIndex]`; if none → toast `No subtitle line to loop here`, return.
    - `setLoopCue(cue)`; `state.shadowPausedCueId = -1`; toast `🔁 Looping this line — press R to stop`; if video paused → `play().catch(() => {})`.

- [ ] **Step 2: Hook the loop into `syncFromTimeline`.** Right after `const nextText = cue ? cue.text : '';` and **before** the "Shadowing Mode" block, insert:

```js
if (state.loopCue) {
  const loopAction = getLoopAction(currentTime, state.loopCue);
  if (loopAction === 'stop') {
    setLoopCue(null);
    showToast('🔁 Loop off');
  } else if (loopAction === 'seek' && !state.videoEl.paused) {
    state.videoEl.currentTime = state.loopCue.start + 0.02;
    return true;
  }
}
```

Returning early on seek means the shadowing pause below never fires at a looped line's end (loop wins).

- [ ] **Step 3: Reset loop when the timeline changes or the user navigates.** Call `setLoopCue(null);` in `handleCapturedTimedText` next to `state.timelineCues = cues;`, and in the `yt-navigate-finish` listener.

- [ ] **Step 4: Add the R key.** In the keydown handler, extend the timeline branch so `r` is handled with the same guards (`preventDefault` + `stopPropagation`):

```js
} else if (state.timelineCues.length > 0 && (key === 'a' || key === 's' || key === 'd' || key === 'r')) {
  event.preventDefault();
  event.stopPropagation();
  if (key === 'a') jumpToSentence(-1);
  else if (key === 's') jumpToSentence(0);
  else if (key === 'd') jumpToSentence(1);
  else toggleLoopLine();
}
```

Also make `jumpToSentence` drop the loop when the user deliberately moves to another line: at its start, if `delta !== 0`, call `setLoopCue(null)`.

- [ ] **Step 5: Docs.** In `popup/popup.html` Shortcuts & Tips, after the A/S/D item, add:

```html
<li><strong>R</strong>: Loop the current line (hover the subtitles for 🔁 loop &amp; 1× / 0.75× / 0.5× speed)</li>
```

In `README.md` Features, add:
`- **Loop & Slow Down**: Loop any subtitle line (\`R\` or 🔁) and slow playback to 0.75× / 0.5× to catch fast speech.`

In `README.vi.md` Features, add the Vietnamese equivalent:
`- **Lặp câu & Giảm tốc độ**: Lặp lại một câu phụ đề (\`R\` hoặc 🔁) và giảm tốc độ phát xuống 0.75× / 0.5× để nghe rõ đoạn nói nhanh.`

- [ ] **Step 6: Verify**

Run: `node scripts/verify.mjs` → passes. Run: `node scripts/build-browsers.mjs` → builds three zips.

Manual checklist (English CC on):
1. Press **R** mid-line → toast "Looping this line", 🔁 highlighted, the line repeats ≥3 times.
2. Press **R** again → "Loop off", video continues to the next line.
3. Click 🔁 → same as R.
4. While looping, press **D** → jumps to next line and loop turns off.
5. Turn on Shadowing auto-pause in the popup, then loop → no pause at line end, just repeats.
6. While looping, drag the YouTube progress bar a minute ahead → "Loop off", no jump back.
7. While looping, switch CC language in YouTube settings → loop turns off (🔁 not highlighted).
8. Click into the YouTube search box, type "r" → letter types normally, loop unaffected.
9. Navigate to another video → loop off, speed back to 1× if it was set with the 1× button.
10. Turn CC off, press 🔁 → toast "Loop works once subtitles load — turn on CC" (only if no timeline was captured for this video).

- [ ] **Step 7: Commit**

```bash
git add content/content.js popup/popup.html README.md README.vi.md
git commit -m "feat: loop current subtitle line with R key and button"
```
