(() => {
  const { MESSAGE_TYPES } = globalThis.DSL_CONSTANTS;
  const { setLanguage, translate } = globalThis.DSL_LANGUAGE;
  const { buildVocabularyPattern, getSentenceAt } = globalThis.DSL_WRITING_UTILS;
  const { createWordCard, buildVocabularyEntry } = globalThis.DSL_WORD_CARD;
  const { createPageLayer } = globalThis.DSL_PAGE_LAYER;
  const { startWritingChecker } = globalThis.DSL_WRITING_CHECKER;

  const HIGHLIGHT_NAME = 'dsl-vocabulary';
  const MAX_HIGHLIGHTS = 1500;
  const MAX_WORD_LENGTH = 40;
  const MAX_CONTEXT_LENGTH = 300;
  const RESCAN_DELAY_MS = 800;
  const SCAN_SLICE_MS = 8;
  const SINGLE_WORD = /^[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*$/u;
  const SKIPPED_ELEMENTS =
    'script, style, noscript, textarea, input, select, code, pre, [contenteditable]:not([contenteditable="false"])';
  const CODE_ELEMENTS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT']);
  const TEXT_BLOCKS = 'p, li, td, th, dd, dt, blockquote, figcaption, h1, h2, h3, h4, h5, h6, div, section, article, body';
  const LAYER_STYLES = '.word-card { position: fixed; width: min(320px, calc(100vw - 16px)); pointer-events: auto; }';

  const canHighlight = typeof Highlight !== 'undefined' && Boolean(CSS.highlights);

  let config = { isCheckerOn: false, isHighlightOn: false, targetLang: 'vi', words: [], savedWords: [] };
  let pageObserver = null;
  let rescanTimer = 0;
  let hasHiddenChanges = false;
  let scanId = 0;
  let layer = null;
  let cardHost = null;
  let lookupId = 0;
  let stopChecker = null;

  async function requestBackground(type, payload) {
    // After an extension update this page still runs the old script, which can no longer talk to it
    if (!chrome.runtime?.id) {
      stopPageTools();
      throw new Error(translate('The extension was updated.'));
    }
    const res = await chrome.runtime.sendMessage({ type, payload });
    if (!res?.ok) throw new Error(translate(res?.error || 'Something went wrong. Try again.'));
    return res.data;
  }

  // --- Saved-word highlights ---

  function waitForNextSlice() {
    return new Promise((resolve) => {
      if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(resolve, { timeout: 500 });
        return;
      }
      setTimeout(resolve, 16);
    });
  }

  function isReadableNode(node) {
    const parent = node.parentElement;
    return Boolean(parent) && !parent.closest(SKIPPED_ELEMENTS) && parent.checkVisibility?.() !== false;
  }

  function createMatchRanges(node, pattern) {
    // Checked first: pages can hold huge scripts, and searching them would freeze the page
    if (CODE_ELEMENTS.has(node.parentNode?.nodeName)) return [];
    const matches = [...node.data.matchAll(pattern)];
    if (matches.length === 0 || !isReadableNode(node)) return [];
    return matches.map((match) => {
      const range = new Range();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      return range;
    });
  }

  async function highlightSavedWords() {
    if (!canHighlight) return;
    const id = ++scanId;
    const pattern = buildVocabularyPattern(config.words);
    if (!pattern || !document.body) {
      CSS.highlights.delete(HIGHLIGHT_NAME);
      return;
    }

    const ranges = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let sliceStart = performance.now();
    while (walker.nextNode() && ranges.length < MAX_HIGHLIGHTS) {
      ranges.push(...createMatchRanges(walker.currentNode, pattern));
      if (performance.now() - sliceStart < SCAN_SLICE_MS) continue;
      await waitForNextSlice();
      if (id !== scanId) return;
      sliceStart = performance.now();
    }
    CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(...ranges.slice(0, MAX_HIGHLIGHTS)));
  }

  function scheduleRescan() {
    // Not restarted by later changes, so a page that never stops changing still gets rescanned
    hasHiddenChanges = document.hidden;
    if (rescanTimer || document.hidden) return;
    rescanTimer = setTimeout(() => {
      rescanTimer = 0;
      highlightSavedWords();
    }, RESCAN_DELAY_MS);
  }

  // --- Double-click lookup ---

  function getSelectedWord(event) {
    const target = event.composedPath()[0];
    if (!(target instanceof Element) || target.isContentEditable || target.closest('input, textarea, select')) return null;
    const selection = window.getSelection();
    const word = selection.toString().trim();
    if (!selection.rangeCount || word.length > MAX_WORD_LENGTH || !SINGLE_WORD.test(word)) return null;
    return { word, range: selection.getRangeAt(0).cloneRange() };
  }

  function getSentenceAround(range) {
    const { startContainer } = range;
    const element = startContainer instanceof Element ? startContainer : startContainer.parentElement;
    const block = element?.closest(TEXT_BLOCKS);
    if (!block) return '';
    const before = new Range();
    before.setStart(block, 0);
    before.setEnd(range.startContainer, range.startOffset);
    const sentence = getSentenceAt(block.textContent, before.toString().length);
    return sentence.replace(/\s+/g, ' ').slice(0, MAX_CONTEXT_LENGTH);
  }

  function closeWordCard() {
    lookupId++;
    cardHost?.remove();
    cardHost = null;
  }

  function showWordCard(anchor, options) {
    layer ??= createPageLayer(LAYER_STYLES);
    layer.attachNear(anchor.element);
    cardHost?.remove();
    cardHost = createWordCard({ theme: config.theme, onClose: closeWordCard, ...options });
    cardHost.className = 'word-card';
    layer.root.append(cardHost);
    layer.placeCardNear(cardHost, anchor.box);
  }

  function speakWord(word, audioUrl) {
    const speakAloud = () => {
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = 'en-US';
      window.speechSynthesis?.speak(utterance);
    };
    if (!audioUrl) {
      speakAloud();
      return;
    }
    // Some websites block audio from other servers
    new Audio(audioUrl).play().catch(speakAloud);
  }

  function isWordSaved(word) {
    return config.savedWords.includes(word.toLowerCase());
  }

  async function saveWord(info, contextSentence) {
    try {
      const entry = buildVocabularyEntry(info, { targetLang: config.targetLang, contextSentence });
      await requestBackground(MESSAGE_TYPES.SAVE_WORD, entry);
      config.words.unshift(info.word);
      config.savedWords.push(info.word.toLowerCase());
      highlightSavedWords();
      return true;
    } catch {
      return false;
    }
  }

  async function lookUpSelectedWord(event) {
    // A website can fake a double-click to look words up in the user's name
    if (!config.isHighlightOn || !event.isTrusted) return;
    const selected = getSelectedWord(event);
    if (!selected) return;

    closeWordCard();
    const id = lookupId;
    const { word, range } = selected;
    const anchor = { element: range.startContainer.parentElement, box: range.getBoundingClientRect() };
    const contextSentence = getSentenceAround(range);
    showWordCard(anchor, { word, status: translate('Looking up…'), onSpeak: () => speakWord(word) });
    try {
      const info = await requestBackground(MESSAGE_TYPES.LOOKUP_WORD, { word, targetLang: config.targetLang });
      if (id !== lookupId) return;
      showWordCard(anchor, {
        word,
        info,
        isSaved: isWordSaved(word),
        onSpeak: () => speakWord(word, info.audioUrl),
        onSave: () => saveWord(info, contextSentence)
      });
    } catch (err) {
      if (id === lookupId) showWordCard(anchor, { word, status: err.message, onSpeak: () => speakWord(word) });
    }
  }

  function closeCardOnOutsideClick(event) {
    if (cardHost && !event.composedPath().includes(layer.host)) closeWordCard();
  }

  function closeCardOnEscape(event) {
    if (cardHost && event.key === 'Escape') closeWordCard();
  }

  // --- Start, refresh, stop ---

  function applyConfig(nextConfig) {
    const isWordListChanged = nextConfig.words.join('\n') !== config.words.join('\n');
    const isHighlightChanged = nextConfig.isHighlightOn !== config.isHighlightOn;
    config = nextConfig;
    setLanguage(config.uiLanguage);

    if (config.isCheckerOn) {
      stopChecker ??= startWritingChecker({
        lintText: (text) => requestBackground(MESSAGE_TYPES.LINT_WRITING, { text })
      });
    } else {
      stopChecker?.();
      stopChecker = null;
    }

    if (!config.isHighlightOn) {
      stopHighlights();
      return;
    }
    if (isWordListChanged || isHighlightChanged) highlightSavedWords();
    if (pageObserver || !canHighlight) return;
    pageObserver = new MutationObserver(scheduleRescan);
    // Not <body>: some websites replace it when moving to another page
    pageObserver.observe(document.documentElement, { childList: true, characterData: true, subtree: true });
  }

  function stopHighlights() {
    scanId++;
    clearTimeout(rescanTimer);
    rescanTimer = 0;
    pageObserver?.disconnect();
    pageObserver = null;
    closeWordCard();
    if (canHighlight) CSS.highlights.delete(HIGHLIGHT_NAME);
  }

  async function refreshConfig() {
    if (document.hidden) return;
    applyConfig(await requestBackground(MESSAGE_TYPES.GET_PAGE_TOOLS_CONFIG));
  }

  function refreshOnReturn() {
    // Words saved or tools switched off elsewhere should show up when the user comes back
    refreshConfig().catch(() => {});
    if (hasHiddenChanges && pageObserver) scheduleRescan();
  }

  function refreshOnToolsChange(message) {
    if (message?.type === MESSAGE_TYPES.PAGE_TOOLS_CHANGED) refreshOnReturn();
  }

  function stopPageTools() {
    stopHighlights();
    stopChecker?.();
    stopChecker = null;
    layer?.host.remove();
    document.removeEventListener('dblclick', lookUpSelectedWord);
    document.removeEventListener('visibilitychange', refreshOnReturn);
    document.removeEventListener('pointerdown', closeCardOnOutsideClick, true);
    document.removeEventListener('keydown', closeCardOnEscape, true);
    window.removeEventListener('scroll', closeWordCard, true);
  }

  /** The Watchword website shows saved words and checks answers itself. Its address depends on who runs the server. */
  function isWatchwordWebsite() {
    return new URL(document.baseURI).pathname === '/watchword/' && Boolean(document.querySelector('app-root'));
  }

  function startPageTools() {
    // Also covers image and XML documents, which have no body to work on
    if (!document.body || isWatchwordWebsite()) return;
    document.addEventListener('dblclick', lookUpSelectedWord);
    document.addEventListener('visibilitychange', refreshOnReturn);
    document.addEventListener('pointerdown', closeCardOnOutsideClick, true);
    document.addEventListener('keydown', closeCardOnEscape, true);
    window.addEventListener('scroll', closeWordCard, { capture: true, passive: true });
    chrome.runtime.onMessage.addListener(refreshOnToolsChange);
    refreshOnReturn();
  }

  startPageTools();
})();
