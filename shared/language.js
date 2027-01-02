(() => {
  const TEXTS = { vi: globalThis.DSL_TEXTS_VI ?? (typeof require === 'function' ? require('./texts-vi.js') : {}) };
  const TRANSLATED_ATTRIBUTES = ['title', 'placeholder', 'aria-label'];
  const UI_LANGUAGES = [
    { code: 'auto', label: 'Same as browser' },
    { code: 'en', label: 'English', ownName: 'English' },
    { code: 'vi', label: 'Vietnamese', ownName: 'Tiếng Việt' }
  ];

  let language = 'en';

  /** `auto` follows the browser. Returns the language in use. */
  function setLanguage(choice) {
    const browserLanguage = globalThis.navigator?.language?.startsWith('vi') ? 'vi' : 'en';
    language = choice === 'en' || choice === 'vi' ? choice : browserLanguage;
    return language;
  }

  function getLanguage() {
    return language;
  }

  /** The English text is its own key. A message that is not known, such as one from a server, stays as it is. */
  function translate(text, values = {}) {
    const translated = TEXTS[language]?.[text] ?? text;
    return String(translated).replace(/\{(\w+)\}/g, (placeholder, name) => values[name] ?? placeholder);
  }

  function translateNode(node, english) {
    const [, before, text, after] = english.match(/^(\s*)([\s\S]*?)(\s*)$/);
    return before + translate(text.replace(/\s+/g, ' ')) + after;
  }

  /**
   * Remembers the English texts that are in `root` now, and returns a function that shows them in the current language.
   * Only for fixed texts: a subtitle or a saved word must never be taken for a label.
   */
  function createTreeTranslator(root) {
    const parts = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const english = node.data;
      if (english.trim()) parts.push(() => { node.data = translateNode(node, english); });
    }
    for (const el of [root, ...root.querySelectorAll('*')]) {
      for (const name of TRANSLATED_ATTRIBUTES) {
        const english = el.getAttribute?.(name);
        if (english) parts.push(() => el.setAttribute(name, translate(english)));
      }
    }
    return () => parts.forEach((show) => show());
  }

  const api = { UI_LANGUAGES, setLanguage, getLanguage, translate, createTreeTranslator };

  if (typeof globalThis !== 'undefined') {
    globalThis.DSL_LANGUAGE = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
