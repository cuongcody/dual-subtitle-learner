(() => {
  function isWordDue(item, now) {
    if (item.mastered) return false;
    if (!item.nextReviewAt) return true;
    return new Date(item.nextReviewAt).getTime() <= now;
  }

  /**
   * Take out the cards from `position` on that were reviewed or removed on another device.
   * Cards rated Again in this session stay, although they are not due yet.
   */
  function dropReviewedCards(queue, position, vocabulary, againIds, now) {
    const dueIds = new Set(vocabulary.filter((item) => isWordDue(item, now)).map((item) => item.id));
    return queue.filter((card, index) => index < position || dueIds.has(card.id) || againIds.has(card.id));
  }

  const api = { isWordDue, dropReviewedCards };

  if (typeof globalThis !== 'undefined') {
    globalThis.DSL_REVIEW_QUEUE = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
