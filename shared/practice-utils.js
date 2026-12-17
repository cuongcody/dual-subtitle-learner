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

  const CLIP_PRE_ROLL_SEC = 0.15;
  const CLIP_LINE_END_GUARD_SEC = 0.05;
  const CLIP_MIN_AUDIBLE_SEC = 0.05;
  const CLIP_DEGENERATE_LENGTH_SEC = 0.12;
  const CLIP_PARK_INSIDE_SEC = 0.05;

  // Park inside the clip, not on its start: a line's start equals the previous line's end,
  // and a seek can settle a hair early, either of which would select the previous line/word.
  function getParkTime(start, end) {
    return start + Math.min(CLIP_PARK_INSIDE_SEC, (end - start) / 2);
  }

  /**
   * Playback window for one word: exactly [word start, next word start], plus a muted pre-roll
   * (playFrom) so the decoder warms up without the previous word being heard.
   */
  function buildWordClip(slot, cue) {
    if (!slot || !cue) return null;
    const start = Math.max(cue.start, slot.start);
    const lineEnd = cue.end - CLIP_LINE_END_GUARD_SEC;
    let end = Math.min(lineEnd, slot.end);
    if (end - start < CLIP_MIN_AUDIBLE_SEC) {
      end = Math.min(lineEnd, start + CLIP_DEGENERATE_LENGTH_SEC);
    }
    return {
      playFrom: Math.max(0, start - CLIP_PRE_ROLL_SEC),
      start,
      end,
      parkAt: getParkTime(start, end),
      isApproximate: !slot.isExact
    };
  }

  /**
   * Playback window for a whole subtitle line, with the same muted pre-roll and parking as words.
   */
  function buildLineClip(cue) {
    if (!cue) return null;
    return {
      playFrom: Math.max(0, cue.start - CLIP_PRE_ROLL_SEC),
      start: cue.start,
      end: cue.end,
      parkAt: getParkTime(cue.start, cue.end),
      isApproximate: false
    };
  }

  const CJK_CHAR = /([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/gu;

  function toWordTokens(text) {
    const { tokenizeSubtitle } = globalThis.DSL_TEXT_UTILS;
    const prepared = String(text || '').replace(/’/g, "'").replace(CJK_CHAR, ' $1 ');
    return tokenizeSubtitle(prepared).filter((token) => token.type === 'word');
  }

  /**
   * Align spoken words to expected subtitle words with LCS and return a 0–100 word-level score.
   */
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
        lcs[i][j] =
          expected[i].normalized === spoken[j]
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

  const api = { PLAYBACK_RATES, getNextPlaybackRate, getLoopAction, buildWordClip, buildLineClip, scorePronunciation };

  if (typeof globalThis !== 'undefined') {
    globalThis.DSL_PRACTICE_UTILS = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
