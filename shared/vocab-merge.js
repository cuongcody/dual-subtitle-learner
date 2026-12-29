(() => {
  const REVIEW_WRITE_TOLERANCE_MS = 1000;
  const MASTERED_LEVEL = 4;

  // The account server follows the same rules: dual-subtitle-backend/src/review-merge.mjs

  /** Read a date stored as epoch milliseconds or ISO text. Missing or invalid dates are 0. */
  function parseTimestampMs(value) {
    if (typeof value !== 'number' && typeof value !== 'string') return 0;
    const direct = Number(value);
    const ms = Number.isNaN(direct) ? Date.parse(value) : direct;
    return Number.isFinite(ms) && ms > 0 ? Math.floor(ms) : 0;
  }

  /** True when the item was last changed by a review, not by saving or editing the word. */
  function isReviewWrite(item) {
    const reviewedAt = parseTimestampMs(item?.lastReviewedAt);
    return reviewedAt > 0 && Math.abs(parseTimestampMs(item?.updatedAt) - reviewedAt) <= REVIEW_WRITE_TOLERANCE_MS;
  }

  function toReviewFields(item) {
    return {
      srsLevel: Math.max(0, Math.floor(Number(item?.srsLevel) || 0)),
      mastered: Boolean(item?.mastered),
      nextReviewAt: parseTimestampMs(item?.nextReviewAt),
      lastReviewedAt: parseTimestampMs(item?.lastReviewedAt)
    };
  }

  /** The later review supplies every review field. Equal dates keep the server's copy. */
  function mergeReviewFields(serverItem, localItem) {
    const local = toReviewFields(localItem);
    if (!serverItem) return local;
    const server = toReviewFields(serverItem);
    if (local.lastReviewedAt !== server.lastReviewedAt) {
      return local.lastReviewedAt > server.lastReviewedAt ? local : server;
    }
    if (server.lastReviewedAt > 0) return server;

    const srsLevel = Math.max(server.srsLevel, local.srsLevel);
    return {
      srsLevel,
      mastered: local.mastered || server.mastered || srsLevel >= MASTERED_LEVEL,
      nextReviewAt: Math.max(server.nextReviewAt, local.nextReviewAt),
      lastReviewedAt: 0
    };
  }

  function getNormalized(item) {
    return item.normalized || String(item.word || '').toLowerCase();
  }

  function mergeItem(local, remote, normalized) {
    if (!local) return { ...remote, id: remote.id || normalized, normalized };
    const isRemoteTextNewer = (Number(remote.updatedAt) || 0) >= (Number(local.updatedAt) || 0);
    return {
      ...local,
      ...(isRemoteTextNewer ? remote : {}),
      ...mergeReviewFields(remote, local),
      id: local.id || remote.id || normalized,
      normalized
    };
  }

  function getSortTime(item) {
    return Number(item.updatedAt) || Date.parse(item.createdAt) || 0;
  }

  /** Apply the server's changes to this browser's words, newest first. */
  function mergeVocabularyLists(localList, serverChanges) {
    const byNormalized = new Map();
    for (const item of localList || []) {
      const normalized = getNormalized(item);
      if (normalized) byNormalized.set(normalized, item);
    }
    for (const remote of serverChanges || []) {
      const normalized = getNormalized(remote);
      if (!normalized) continue;
      const local = byNormalized.get(normalized);
      if (!remote.deletedAt) {
        byNormalized.set(normalized, mergeItem(local, remote, normalized));
        continue;
      }
      const isSavedAgain =
        local && (Number(local.updatedAt) || 0) > (Number(remote.updatedAt) || 0) && !isReviewWrite(local);
      if (!isSavedAgain) byNormalized.delete(normalized);
    }
    return Array.from(byNormalized.values()).sort((a, b) => getSortTime(b) - getSortTime(a));
  }

  const api = { parseTimestampMs, isReviewWrite, mergeReviewFields, mergeVocabularyLists };

  if (typeof globalThis !== 'undefined') {
    globalThis.DSL_VOCAB_MERGE = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
