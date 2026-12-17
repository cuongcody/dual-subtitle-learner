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
