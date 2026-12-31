(() => {
  /** Small letters without accents, so “phu de” finds “phụ đề”. */
  function createSearchText(texts) {
    return texts.join(' ').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
  }

  /** The features whose title, steps or note have every word of the search. */
  function findGuideItems(topics, query, language) {
    const words = createSearchText([query]).trim().split(/\s+/);
    return topics
      .flatMap((topic) => topic.items)
      .filter(({ title, steps, note }) => {
        const text = createSearchText([title[language], ...steps[language], note?.[language] || '']);
        return words.every((word) => text.includes(word));
      });
  }

  /** Names of buttons are written **Name**. */
  function splitBold(text) {
    return text
      .split('**')
      .map((part, index) => ({ text: part, isBold: index % 2 === 1 }))
      .filter((part) => part.text);
  }

  function pickGuideLanguage(saved, browserLanguages) {
    if (saved === 'en' || saved === 'vi') return saved;
    return browserLanguages.some((language) => language.startsWith('vi')) ? 'vi' : 'en';
  }

  const api = { findGuideItems, splitBold, pickGuideLanguage };
  globalThis.DSL_GUIDE_UTILS = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
