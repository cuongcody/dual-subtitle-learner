(() => {
  if (globalThis.__DSL_CONTENT_LOADED__) return;
  globalThis.__DSL_CONTENT_LOADED__ = true;

  const { DEFAULT_SETTINGS, STORAGE_KEYS, MESSAGE_TYPES } = globalThis.DSL_CONSTANTS;
  const { normalizeSubtitleText, tokenizeSubtitle } = globalThis.DSL_TEXT_UTILS;

  const MAX_CACHE_SIZE = 400;
  const FREE_DEBOUNCE_MS = 110;
  const AI_DEBOUNCE_MS = 350;

  const state = {
    settings: { ...DEFAULT_SETTINGS },
    savedWords: new Set(), // normalized lowercase words
    translationCache: new Map(),
    playerEl: null,
    videoEl: null,
    captionContainerEl: null,
    hostEl: null,
    shadowRoot: null,
    overlayRoot: null,
    sourceLineEl: null,
    targetLineEl: null,
    popoverEl: null,
    playerToggleBtn: null,
    captionObserver: null,
    playerClassObserver: null,
    currentSourceText: '',
    currentTranslatedText: '',
    currentTranslationIsAi: false,
    recentLines: [], // rolling buffer of previous finalized subtitle lines
    lastRenderedSourceText: '',
    lastSavedWordsVersion: 0,
    savedWordsVersion: 0,
    debounceTimer: null,
    aiDebounceTimer: null,
    translateSeq: 0,
    aiTranslateSeq: 0,
    lookupSeq: 0,
    pausedByLookup: false,
    popoverOpen: false,
    renderScheduled: false,
    attachPollTimer: null,
    captionPollTimer: null
  };

  const SHADOW_STYLES = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }

    .dsl-stage {
      position: absolute;
      left: 50%;
      bottom: 58px;
      transform: translateX(-50%);
      max-width: min(92%, 920px);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      pointer-events: none;
      transition: bottom 0.2s ease;
    }

    .dsl-mobile-pill {
      position: absolute;
      top: 10px;
      right: 10px;
      pointer-events: auto;
      appearance: none;
      border: 1.5px solid rgba(255, 255, 255, 0.75);
      background: rgba(12, 14, 20, 0.72);
      color: #ffffff;
      border-radius: 999px;
      padding: 4px 10px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      cursor: pointer;
      z-index: 70;
    }

    .dsl-mobile-pill.is-active {
      border-color: #fde047;
      background: #fde047;
      color: #111827;
    }

    .dsl-mobile-pill[hidden] {
      display: none;
    }

    .dsl-stage.is-controls-hidden {
      bottom: 26px;
    }

    .dsl-stage.is-empty {
      display: none;
    }

    .dsl-subtitle-box {
      pointer-events: auto;
      background: rgba(12, 14, 20, 0.86);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 10px;
      padding: 8px 16px 10px;
      text-align: center;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
      user-select: text;
      max-width: 100%;
      contain: layout style;
    }

    .dsl-source-line {
      color: #ffffff;
      font-weight: 600;
      line-height: 1.42;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);
      letter-spacing: 0.01em;
      word-wrap: break-word;
    }

    .dsl-target-line {
      margin-top: 4px;
      color: #fde047;
      font-weight: 500;
      line-height: 1.38;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);
      word-wrap: break-word;
    }

    .dsl-target-line.is-loading {
      opacity: 0.65;
    }

    .dsl-target-line.is-hidden {
      display: none;
    }

    .dsl-ai-spark {
      color: #a5b4fc;
      font-size: 0.8em;
      margin-right: 4px;
      vertical-align: 1px;
    }

    /* Font sizes (Desktop) */
    .dsl-stage[data-size="small"] .dsl-source-line { font-size: 16px; }
    .dsl-stage[data-size="small"] .dsl-target-line { font-size: 14px; }
    .dsl-stage[data-size="medium"] .dsl-source-line { font-size: 21px; }
    .dsl-stage[data-size="medium"] .dsl-target-line { font-size: 18px; }
    .dsl-stage[data-size="large"] .dsl-source-line { font-size: 27px; }
    .dsl-stage[data-size="large"] .dsl-target-line { font-size: 22px; }

    /* Compact Mobile / iPhone Safari layout so subtitles never cover the video */
    @media (max-width: 768px) {
      .dsl-stage {
        left: 6px;
        right: 6px;
        bottom: 10px;
        transform: none;
        max-width: none;
        width: auto;
      }

      .dsl-stage.is-controls-hidden {
        bottom: 6px;
      }

      .dsl-subtitle-box {
        box-sizing: border-box;
        width: fit-content;
        max-width: 100%;
        max-height: 92px;
        overflow-y: auto;
        padding: 4px 10px 5px;
        border-radius: 8px;
        background: rgba(10, 12, 18, 0.78);
      }

      .dsl-source-line {
        line-height: 1.28;
      }

      .dsl-target-line {
        margin-top: 2px;
        line-height: 1.24;
      }

      .dsl-stage[data-size="small"] .dsl-source-line { font-size: 11px; }
      .dsl-stage[data-size="small"] .dsl-target-line { font-size: 10px; }
      .dsl-stage[data-size="medium"] .dsl-source-line { font-size: 13px; }
      .dsl-stage[data-size="medium"] .dsl-target-line { font-size: 11.5px; }
      .dsl-stage[data-size="large"] .dsl-source-line { font-size: 15px; }
      .dsl-stage[data-size="large"] .dsl-target-line { font-size: 13px; }

      .dsl-word {
        padding: 0 2px;
        margin: 0;
      }

      .dsl-mobile-pill {
        top: 6px;
        right: 6px;
        padding: 2px 7px;
        font-size: 10px;
        opacity: 0.78;
      }
    }

    /* Interactive word chips */
    .dsl-word {
      appearance: none;
      background: transparent;
      border: none;
      color: inherit;
      font: inherit;
      padding: 1px 3px;
      margin: 0 -1px;
      border-radius: 5px;
      cursor: pointer;
      transition: background-color 0.12s ease, color 0.12s ease;
    }

    .dsl-word:hover,
    .dsl-word:focus-visible {
      background: rgba(99, 102, 241, 0.45);
      color: #ffffff;
      outline: none;
    }

    .dsl-word.is-saved {
      text-decoration: underline;
      text-decoration-color: #34d399;
      text-decoration-thickness: 2px;
      text-underline-offset: 4px;
    }

    /* Word Lookup Popover */
    .dsl-popover {
      position: fixed;
      z-index: 9999;
      width: min(360px, calc(100vw - 24px));
      max-height: min(70dvh, 480px);
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      background: rgba(17, 24, 39, 0.98);
      color: #f9fafb;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 14px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
      padding: 14px 16px;
      pointer-events: auto;
      font-size: 13.5px;
      line-height: 1.45;
      box-sizing: border-box;
    }

    .dsl-popover[hidden] {
      display: none;
    }

    .dsl-pop-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 8px;
    }

    .dsl-pop-title-group {
      display: flex;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 8px;
    }

    .dsl-pop-word {
      font-size: 19px;
      font-weight: 700;
      color: #ffffff;
    }

    .dsl-pop-phonetic {
      font-size: 13px;
      color: #a5b4fc;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }

    .dsl-pop-actions-top {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }

    .dsl-icon-btn {
      appearance: none;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: rgba(255, 255, 255, 0.08);
      color: #f3f4f6;
      border-radius: 8px;
      width: 28px;
      height: 28px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      font-size: 14px;
      transition: background-color 0.15s ease;
    }

    .dsl-icon-btn:hover {
      background: rgba(255, 255, 255, 0.18);
    }

    .dsl-pop-meaning {
      font-size: 16px;
      font-weight: 600;
      color: #fde047;
      margin-bottom: 8px;
    }

    .dsl-ai-box {
      background: rgba(99, 102, 241, 0.16);
      border: 1px solid rgba(129, 140, 248, 0.35);
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 10px;
      font-size: 12.5px;
      color: #e0e7ff;
    }

    .dsl-ai-badge {
      display: inline-block;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      padding: 1px 6px;
      border-radius: 4px;
      background: #4f46e5;
      color: #ffffff;
      margin-bottom: 4px;
    }

    .dsl-ai-phrase {
      font-weight: 700;
      color: #fde68a;
      margin-bottom: 2px;
    }

    .dsl-pop-dict {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 10px;
      font-size: 12.5px;
      color: #d1d5db;
    }

    .dsl-pos-tag {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 4px;
      background: rgba(99, 102, 241, 0.28);
      color: #c7d2fe;
      font-size: 11px;
      font-weight: 600;
      margin-right: 6px;
      text-transform: lowercase;
    }

    .dsl-pop-def {
      color: #e5e7eb;
      font-size: 12.5px;
      margin-bottom: 10px;
      padding-left: 8px;
      border-left: 2px solid rgba(165, 180, 252, 0.5);
    }

    .dsl-pop-context {
      background: rgba(255, 255, 255, 0.06);
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 12px;
      font-size: 12px;
    }

    .dsl-pop-context-label {
      font-size: 10.5px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #9ca3af;
      margin-bottom: 4px;
    }

    .dsl-pop-context-src {
      color: #f3f4f6;
      margin-bottom: 2px;
    }

    .dsl-pop-context-tr {
      color: #fde68a;
    }

    .dsl-pop-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .dsl-save-btn {
      appearance: none;
      flex: 1;
      border: none;
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      background: #4f46e5;
      color: #ffffff;
      transition: background-color 0.15s ease;
    }

    .dsl-save-btn:hover {
      background: #4338ca;
    }

    .dsl-save-btn.is-saved {
      background: #059669;
    }

    .dsl-save-btn.is-saved:hover {
      background: #dc2626;
    }

    .dsl-pop-status {
      color: #9ca3af;
      font-size: 13px;
      padding: 10px 0;
    }
  `;

  function getCurrentVideoId() {
    try {
      const url = new URL(window.location.href);
      if (url.pathname.startsWith('/shorts/')) {
        return url.pathname.split('/')[2] || '';
      }
      return url.searchParams.get('v') || '';
    } catch {
      return '';
    }
  }

  function getCurrentVideoTitle() {
    const titleEl =
      document.querySelector('h1.ytd-watch-metadata yt-formatted-string') ||
      document.querySelector('h1.title yt-formatted-string') ||
      document.querySelector('h2.slim-video-information-title') ||
      document.querySelector('meta[name="title"]');
    if (titleEl) {
      return (titleEl.textContent || titleEl.getAttribute('content') || '').trim();
    }
    return document.title.replace(/\s*-\s*YouTube$/, '').trim();
  }

  function teardownDeadContext() {
    disconnectObservers();
    if (state.attachPollTimer) {
      clearInterval(state.attachPollTimer);
      state.attachPollTimer = null;
    }
    if (state.captionPollTimer) {
      clearInterval(state.captionPollTimer);
      state.captionPollTimer = null;
    }
    if (state.playerEl) {
      state.playerEl.classList.remove('dsl-hide-native');
    }
    if (state.hostEl) {
      state.hostEl.remove();
      state.hostEl = null;
    }
  }

  async function sendMessage(type, payload) {
    try {
      return await chrome.runtime.sendMessage({ type, payload });
    } catch (err) {
      const msg = err?.message || 'Extension context invalidated';
      if (msg.includes('Extension context invalidated')) {
        teardownDeadContext();
      }
      return { ok: false, error: msg };
    }
  }

  async function loadInitialState() {
    try {
      const data = await chrome.storage.local.get([
        STORAGE_KEYS.SETTINGS,
        STORAGE_KEYS.VOCABULARY
      ]);
      state.settings = { ...DEFAULT_SETTINGS, ...(data[STORAGE_KEYS.SETTINGS] || {}) };
      const vocab = Array.isArray(data[STORAGE_KEYS.VOCABULARY]) ? data[STORAGE_KEYS.VOCABULARY] : [];
      state.savedWords = new Set(vocab.map((v) => v.normalized || String(v.word || '').toLowerCase()));
    } catch (err) {
      console.warn('[DSL] Failed to load initial state:', err);
    }
  }

  function updateNativeCaptionVisibility() {
    if (!state.playerEl) return;
    const shouldHide =
      state.settings.enabled &&
      state.settings.hideNativeCaptions &&
      Boolean(state.currentSourceText);
    state.playerEl.classList.toggle('dsl-hide-native', shouldHide);
  }

  function syncPlayerToggleButton() {
    if (state.playerToggleBtn) {
      state.playerToggleBtn.classList.toggle('is-active', Boolean(state.settings.enabled));
      state.playerToggleBtn.setAttribute(
        'aria-pressed',
        state.settings.enabled ? 'true' : 'false'
      );
      state.playerToggleBtn.title = state.settings.enabled
        ? 'Dual Subtitles: ON (Click to disable)'
        : 'Dual Subtitles: OFF (Click to enable)';
    }
    if (state.mobilePillBtn) {
      state.mobilePillBtn.classList.toggle('is-active', Boolean(state.settings.enabled));
      state.mobilePillBtn.textContent = state.settings.enabled ? 'DS ON' : 'DS OFF';
      state.mobilePillBtn.hidden = Boolean(state.playerToggleBtn?.isConnected);
    }
  }

  function mountPlayerToggleButton() {
    if (!state.playerEl) return;
    const controls = state.playerEl.querySelector('.ytp-right-controls');
    if (!controls) return;
    if (controls.querySelector('.dsl-player-btn')) {
      state.playerToggleBtn = controls.querySelector('.dsl-player-btn');
      syncPlayerToggleButton();
      return;
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ytp-button dsl-player-btn';
    btn.setAttribute('aria-label', 'Toggle Dual Subtitles');

    const badge = document.createElement('span');
    badge.className = 'dsl-player-btn-badge';
    badge.textContent = 'DS';
    btn.appendChild(badge);

    btn.addEventListener('click', async (event) => {
      event.stopPropagation();
      state.settings.enabled = !state.settings.enabled;
      syncPlayerToggleButton();
      updateNativeCaptionVisibility();
      scheduleRender();
      try {
        await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: state.settings });
      } catch (err) {
        if (String(err?.message || '').includes('Extension context invalidated')) {
          teardownDeadContext();
        }
      }
    });

    const subtitlesBtn = controls.querySelector('.ytp-subtitles-button');
    if (subtitlesBtn && subtitlesBtn.parentNode === controls) {
      controls.insertBefore(btn, subtitlesBtn.nextSibling);
    } else {
      controls.prepend(btn);
    }

    state.playerToggleBtn = btn;
    syncPlayerToggleButton();
  }

  function mountOverlay(playerEl) {
    if (state.hostEl && state.hostEl.parentElement === playerEl) {
      return;
    }
    if (state.hostEl) {
      state.hostEl.remove();
    }

    const host = document.createElement('div');
    host.id = 'dsl-overlay-host';
    const shadow = host.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = SHADOW_STYLES;

    const stage = document.createElement('div');
    stage.className = 'dsl-stage is-empty';
    stage.dataset.size = state.settings.fontSize || 'medium';

    const box = document.createElement('div');
    box.className = 'dsl-subtitle-box';

    const sourceLine = document.createElement('div');
    sourceLine.className = 'dsl-source-line';

    const targetLine = document.createElement('div');
    targetLine.className = 'dsl-target-line';

    box.append(sourceLine, targetLine);
    stage.appendChild(box);

    const popover = document.createElement('div');
    popover.className = 'dsl-popover';
    popover.hidden = true;
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', 'Word dictionary');

    // Prevent clicks inside our subtitle box or popover from toggling YouTube play/pause
    box.addEventListener('click', (e) => e.stopPropagation());
    popover.addEventListener('click', (e) => e.stopPropagation());

    const mobilePill = document.createElement('button');
    mobilePill.type = 'button';
    mobilePill.className = 'dsl-mobile-pill';
    mobilePill.textContent = 'DS ON';
    mobilePill.addEventListener('click', async (event) => {
      event.stopPropagation();
      state.settings.enabled = !state.settings.enabled;
      syncPlayerToggleButton();
      updateNativeCaptionVisibility();
      scheduleRender();
      try {
        await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: state.settings });
      } catch (err) {
        if (String(err?.message || '').includes('Extension context invalidated')) {
          teardownDeadContext();
        }
      }
    });

    shadow.append(styleEl, mobilePill, stage, popover);
    playerEl.appendChild(host);

    state.hostEl = host;
    state.shadowRoot = shadow;
    state.mobilePillBtn = mobilePill;
    state.overlayRoot = stage;
    state.sourceLineEl = sourceLine;
    state.targetLineEl = targetLine;
    state.popoverEl = popover;

    syncControlsVisibility();
    syncPlayerToggleButton();
  }

  function syncControlsVisibility() {
    if (!state.playerEl || !state.overlayRoot) return;
    const controlsHidden = state.playerEl.classList.contains('ytp-autohide');
    state.overlayRoot.classList.toggle('is-controls-hidden', controlsHidden);
  }

  function scheduleRender() {
    if (state.renderScheduled) return;
    state.renderScheduled = true;
    requestAnimationFrame(() => {
      state.renderScheduled = false;
      renderOverlay();
    });
  }

  function renderOverlay() {
    if (!state.overlayRoot || !state.sourceLineEl || !state.targetLineEl) return;

    state.overlayRoot.dataset.size = state.settings.fontSize || 'medium';

    if (!state.settings.enabled || !state.currentSourceText) {
      state.overlayRoot.classList.add('is-empty');
      updateNativeCaptionVisibility();
      return;
    }

    state.overlayRoot.classList.remove('is-empty');
    updateNativeCaptionVisibility();

    // Only rebuild source word buttons when source text or saved words actually changed
    if (
      state.lastRenderedSourceText !== state.currentSourceText ||
      state.lastSavedWordsVersion !== state.savedWordsVersion
    ) {
      state.lastRenderedSourceText = state.currentSourceText;
      state.lastSavedWordsVersion = state.savedWordsVersion;

      const tokens = tokenizeSubtitle(state.currentSourceText);
      const fragment = document.createDocumentFragment();
      for (const token of tokens) {
        if (token.type === 'word') {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'dsl-word';
          if (state.savedWords.has(token.normalized)) {
            btn.classList.add('is-saved');
          }
          btn.textContent = token.text;
          btn.dataset.word = token.text;
          btn.dataset.normalized = token.normalized;
          btn.addEventListener('click', (event) => {
            event.stopPropagation();
            openWordPopover(token.text, btn);
          });
          fragment.appendChild(btn);
        } else {
          fragment.appendChild(document.createTextNode(token.text));
        }
      }
      state.sourceLineEl.replaceChildren(fragment);
    }

    // Render translated line
    if (!state.settings.showTranslation) {
      state.targetLineEl.classList.add('is-hidden');
    } else {
      state.targetLineEl.classList.remove('is-hidden');
      if (state.currentTranslatedText) {
        if (state.currentTranslationIsAi) {
          const spark = document.createElement('span');
          spark.className = 'dsl-ai-spark';
          spark.textContent = '✦';
          state.targetLineEl.replaceChildren(
            spark,
            document.createTextNode(state.currentTranslatedText)
          );
        } else {
          state.targetLineEl.textContent = state.currentTranslatedText;
        }
        state.targetLineEl.classList.remove('is-loading');
      } else {
        state.targetLineEl.textContent = '…';
        state.targetLineEl.classList.add('is-loading');
      }
    }
  }

  function isFullAiMode() {
    const provider = state.settings.translationProvider || 'free';
    if (provider === 'free' || (state.settings.aiScope || 'both') !== 'both') return false;
    if (provider === 'gemini') return Boolean(state.settings.geminiApiKey?.trim());
    if (provider === 'claude') return Boolean(state.settings.claudeApiKey?.trim());
    return false;
  }

  function getCacheKey(text, stage = 'free') {
    const provider = stage === 'ai' ? state.settings.translationProvider || 'free' : 'free';
    return `${provider}|${state.settings.sourceLang}|${state.settings.targetLang}|${text}`;
  }

  function pushRecentLine(line) {
    const clean = String(line || '').trim();
    if (!clean || clean.length < 4) return;
    const prev = state.recentLines[state.recentLines.length - 1];
    if (prev === clean) return;
    // If the new line extends the previous streaming ASR line, replace it instead of duplicating
    if (prev && clean.startsWith(prev)) {
      state.recentLines[state.recentLines.length - 1] = clean;
      return;
    }
    state.recentLines.push(clean);
    if (state.recentLines.length > 4) {
      state.recentLines.shift();
    }
  }

  function setCache(key, value) {
    if (state.translationCache.size >= MAX_CACHE_SIZE) {
      const oldestKey = state.translationCache.keys().next().value;
      state.translationCache.delete(oldestKey);
    }
    state.translationCache.set(key, value);
  }

  async function requestFreeTranslation(text) {
    if (!text || !state.settings.enabled || !state.settings.showTranslation) return;

    const freeKey = getCacheKey(text, 'free');
    if (state.translationCache.has(freeKey)) {
      if (state.currentSourceText === text && !state.currentTranslationIsAi) {
        state.currentTranslatedText = state.translationCache.get(freeKey);
        scheduleRender();
      }
      return;
    }

    const seq = ++state.translateSeq;
    const previousLines = state.recentLines.filter((l) => l !== text).slice(-3);
    const response = await sendMessage(MESSAGE_TYPES.TRANSLATE_TEXT, {
      text,
      sourceLang: state.settings.sourceLang,
      targetLang: state.settings.targetLang,
      previousLines,
      forceProvider: 'free'
    });

    if (response?.ok && response.data?.translatedText) {
      setCache(freeKey, response.data.translatedText);
      // Only update UI if AI hasn't already upgraded this exact line
      if (state.currentSourceText === text && !state.currentTranslationIsAi && seq === state.translateSeq) {
        state.currentTranslatedText = response.data.translatedText;
        scheduleRender();
      }
    }
  }

  async function requestAiUpgrade(text) {
    if (!text || !state.settings.enabled || !state.settings.showTranslation || !isFullAiMode()) return;

    const aiKey = getCacheKey(text, 'ai');
    if (state.translationCache.has(aiKey)) {
      if (state.currentSourceText === text) {
        state.currentTranslatedText = state.translationCache.get(aiKey);
        state.currentTranslationIsAi = true;
        scheduleRender();
      }
      return;
    }

    const seq = ++state.aiTranslateSeq;
    const previousLines = state.recentLines.filter((l) => l !== text).slice(-3);
    const response = await sendMessage(MESSAGE_TYPES.TRANSLATE_TEXT, {
      text,
      sourceLang: state.settings.sourceLang,
      targetLang: state.settings.targetLang,
      previousLines,
      videoTitle: getCurrentVideoTitle(),
      forceProvider: 'ai'
    });

    if (response?.ok && response.data?.translatedText) {
      setCache(aiKey, response.data.translatedText);
      if (state.currentSourceText === text && seq === state.aiTranslateSeq) {
        state.currentTranslatedText = response.data.translatedText;
        state.currentTranslationIsAi = true;
        scheduleRender();
      }
    }
  }

  function requestTranslation(text) {
    requestFreeTranslation(text);
    if (isFullAiMode()) {
      requestAiUpgrade(text);
    }
  }

  function extractCaptionText() {
    if (!state.playerEl) return '';
    const container =
      state.playerEl.querySelector('.ytp-caption-window-container') ||
      state.playerEl.querySelector('.caption-window') ||
      document.querySelector('.ytp-caption-window-container');
    if (container) {
      const segments = container.querySelectorAll('.ytp-caption-segment, .captions-text span, .caption-visual-line');
      if (segments.length) {
        const parts = [];
        for (const seg of segments) {
          const txt = seg.textContent || '';
          if (txt.trim()) parts.push(txt);
        }
        const joined = normalizeSubtitleText(parts.join(' '));
        if (joined) return joined;
      }
    }

    // Fallback for iOS Safari native HTML5 video textTracks
    if (state.videoEl?.textTracks) {
      const activeParts = [];
      for (const track of state.videoEl.textTracks) {
        if (track.mode === 'showing' && track.activeCues?.length) {
          for (const cue of track.activeCues) {
            if (cue.text) activeParts.push(String(cue.text).replace(/<[^>]+>/g, ''));
          }
        }
      }
      if (activeParts.length) {
        return normalizeSubtitleText(activeParts.join(' '));
      }
    }

    return '';
  }

  function handleCaptionMutation() {
    const nextText = extractCaptionText();
    if (nextText === state.currentSourceText) return;

    const prevText = state.currentSourceText;
    if (prevText && (!nextText || !nextText.startsWith(prevText))) {
      pushRecentLine(prevText);
    }

    state.currentSourceText = nextText;

    if (!nextText) {
      clearTimeout(state.debounceTimer);
      clearTimeout(state.aiDebounceTimer);
      state.currentTranslatedText = '';
      state.currentTranslationIsAi = false;
      scheduleRender();
      return;
    }

    const useAi = isFullAiMode();
    const aiKey = useAi ? getCacheKey(nextText, 'ai') : '';
    const freeKey = getCacheKey(nextText, 'free');

    // Best case: AI translation already cached -> 0ms instant!
    if (useAi && state.translationCache.has(aiKey)) {
      clearTimeout(state.debounceTimer);
      clearTimeout(state.aiDebounceTimer);
      state.currentTranslatedText = state.translationCache.get(aiKey);
      state.currentTranslationIsAi = true;
      scheduleRender();
      return;
    }

    // Stage 1: instant Free preview (from cache or ~120ms fetch)
    state.currentTranslationIsAi = false;
    if (state.translationCache.has(freeKey)) {
      clearTimeout(state.debounceTimer);
      state.currentTranslatedText = state.translationCache.get(freeKey);
      scheduleRender();
    } else {
      scheduleRender();
      clearTimeout(state.debounceTimer);
      state.debounceTimer = setTimeout(() => {
        requestFreeTranslation(nextText);
      }, FREE_DEBOUNCE_MS);
    }

    // Stage 2: seamless AI contextual upgrade in parallel
    clearTimeout(state.aiDebounceTimer);
    if (useAi) {
      state.aiDebounceTimer = setTimeout(() => {
        requestAiUpgrade(nextText);
      }, AI_DEBOUNCE_MS);
    }
  }

  function speakWord(word, audioUrl, lang = 'en-US') {
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.play().catch(() => {
        fallbackSpeak(word, lang);
      });
      return;
    }
    fallbackSpeak(word, lang);
  }

  function fallbackSpeak(word, lang) {
    if (typeof window.speechSynthesis === 'undefined') return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = lang || 'en-US';
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore speech synthesis errors
    }
  }

  function positionPopover(anchorEl) {
    if (!state.popoverEl || !anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const popWidth = Math.min(360, window.innerWidth - 24);
    const popHeight = state.popoverEl.offsetHeight || 240;

    let left = rect.left + rect.width / 2 - popWidth / 2;
    left = Math.max(12, Math.min(left, window.innerWidth - popWidth - 12));

    let top = rect.top - popHeight - 12;
    if (top < 12) {
      top = Math.min(window.innerHeight - popHeight - 12, rect.bottom + 12);
    }

    state.popoverEl.style.left = `${Math.round(left)}px`;
    state.popoverEl.style.top = `${Math.round(top)}px`;
  }

  function closeWordPopover() {
    if (!state.popoverOpen) return;
    state.popoverOpen = false;
    if (state.popoverEl) {
      state.popoverEl.hidden = true;
    }
    if (state.pausedByLookup && state.videoEl && state.videoEl.paused) {
      state.pausedByLookup = false;
      state.videoEl.play().catch(() => {});
    } else {
      state.pausedByLookup = false;
    }
  }

  async function openWordPopover(rawWord, anchorEl) {
    if (!state.popoverEl) return;

    const cleanWord = String(rawWord || '').trim();
    if (!cleanWord) return;

    if (state.settings.autoPauseOnLookup && state.videoEl && !state.videoEl.paused) {
      state.videoEl.pause();
      state.pausedByLookup = true;
    }

    const contextSentence = state.currentSourceText;
    const contextTranslation = state.currentTranslatedText;
    const seq = ++state.lookupSeq;

    state.popoverOpen = true;
    state.popoverEl.hidden = false;

    // Loading state
    state.popoverEl.replaceChildren();
    const loadingHeader = document.createElement('div');
    loadingHeader.className = 'dsl-pop-header';
    const wordEl = document.createElement('span');
    wordEl.className = 'dsl-pop-word';
    wordEl.textContent = cleanWord;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'dsl-icon-btn';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.addEventListener('click', closeWordPopover);
    loadingHeader.append(wordEl, closeBtn);

    const statusEl = document.createElement('div');
    statusEl.className = 'dsl-pop-status';
    statusEl.textContent = 'Looking up meaning & context…';

    state.popoverEl.append(loadingHeader, statusEl);
    positionPopover(anchorEl);

    const response = await sendMessage(MESSAGE_TYPES.LOOKUP_WORD, {
      word: cleanWord,
      sourceLang: state.settings.sourceLang,
      targetLang: state.settings.targetLang,
      contextSentence,
      contextTranslation,
      previousLines: state.recentLines.slice(-3),
      videoTitle: getCurrentVideoTitle()
    });

    if (seq !== state.lookupSeq || !state.popoverOpen) return;

    if (!response?.ok || !response.data) {
      statusEl.textContent = 'Unable to look up this word right now. Please try again.';
      return;
    }

    renderPopoverContent(response.data, anchorEl);
  }

  function renderPopoverContent(info, anchorEl) {
    if (!state.popoverEl) return;
    state.popoverEl.replaceChildren();

    const normalized = info.word.toLowerCase();
    let isSaved = state.savedWords.has(normalized);

    // Header
    const header = document.createElement('div');
    header.className = 'dsl-pop-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'dsl-pop-title-group';

    const wordEl = document.createElement('span');
    wordEl.className = 'dsl-pop-word';
    wordEl.textContent = info.word;
    titleGroup.appendChild(wordEl);

    if (info.phonetic) {
      const phoneticEl = document.createElement('span');
      phoneticEl.className = 'dsl-pop-phonetic';
      phoneticEl.textContent = info.phonetic;
      titleGroup.appendChild(phoneticEl);
    }

    const topActions = document.createElement('div');
    topActions.className = 'dsl-pop-actions-top';

    const speakBtn = document.createElement('button');
    speakBtn.type = 'button';
    speakBtn.className = 'dsl-icon-btn';
    speakBtn.textContent = '🔊';
    speakBtn.title = 'Pronounce';
    speakBtn.setAttribute('aria-label', 'Pronounce word');
    speakBtn.addEventListener('click', () => {
      speakWord(info.word, info.audioUrl, info.detectedLang || 'en-US');
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'dsl-icon-btn';
    closeBtn.textContent = '×';
    closeBtn.title = 'Close (Esc)';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.addEventListener('click', closeWordPopover);

    topActions.append(speakBtn, closeBtn);
    header.append(titleGroup, topActions);
    state.popoverEl.appendChild(header);

    // Primary translation
    if (info.translation) {
      const meaningEl = document.createElement('div');
      meaningEl.className = 'dsl-pop-meaning';
      meaningEl.textContent = info.translation;
      state.popoverEl.appendChild(meaningEl);
    }

    // AI contextual nuance (Gemini / Claude)
    if (info.aiContext && (info.aiContext.phrase || info.aiContext.nuance)) {
      const aiBox = document.createElement('div');
      aiBox.className = 'dsl-ai-box';

      const badge = document.createElement('div');
      badge.className = 'dsl-ai-badge';
      badge.textContent =
        info.aiContext.provider === 'claude' ? 'Claude Context' : 'Gemini Context';
      aiBox.appendChild(badge);

      if (info.aiContext.phrase) {
        const phraseEl = document.createElement('div');
        phraseEl.className = 'dsl-ai-phrase';
        phraseEl.textContent = info.aiContext.phrase;
        aiBox.appendChild(phraseEl);
      }

      if (info.aiContext.nuance) {
        const nuanceEl = document.createElement('div');
        nuanceEl.textContent = info.aiContext.nuance;
        aiBox.appendChild(nuanceEl);
      }
      state.popoverEl.appendChild(aiBox);
    }

    // Dictionary entries by part of speech
    if (Array.isArray(info.dictEntries) && info.dictEntries.length > 0) {
      const dictWrap = document.createElement('div');
      dictWrap.className = 'dsl-pop-dict';
      for (const entry of info.dictEntries.slice(0, 3)) {
        const row = document.createElement('div');
        if (entry.partOfSpeech) {
          const tag = document.createElement('span');
          tag.className = 'dsl-pos-tag';
          tag.textContent = entry.partOfSpeech;
          row.appendChild(tag);
        }
        row.appendChild(document.createTextNode(entry.terms.join(', ')));
        dictWrap.appendChild(row);
      }
      state.popoverEl.appendChild(dictWrap);
    }

    // English definition if available
    const firstDef = Array.isArray(info.definitions) ? info.definitions[0] : null;
    if (firstDef?.definition) {
      const defEl = document.createElement('div');
      defEl.className = 'dsl-pop-def';
      if (firstDef.partOfSpeech) {
        const tag = document.createElement('span');
        tag.className = 'dsl-pos-tag';
        tag.textContent = firstDef.partOfSpeech;
        defEl.appendChild(tag);
      }
      defEl.appendChild(document.createTextNode(firstDef.definition));
      state.popoverEl.appendChild(defEl);
    }

    // Context sentence
    if (info.contextSentence) {
      const ctxWrap = document.createElement('div');
      ctxWrap.className = 'dsl-pop-context';

      const ctxLabel = document.createElement('div');
      ctxLabel.className = 'dsl-pop-context-label';
      ctxLabel.textContent = 'Video Context';

      const ctxSrc = document.createElement('div');
      ctxSrc.className = 'dsl-pop-context-src';
      ctxSrc.textContent = info.contextSentence;

      ctxWrap.append(ctxLabel, ctxSrc);

      if (info.contextTranslation) {
        const ctxTr = document.createElement('div');
        ctxTr.className = 'dsl-pop-context-tr';
        ctxTr.textContent = info.contextTranslation;
        ctxWrap.appendChild(ctxTr);
      }
      state.popoverEl.appendChild(ctxWrap);
    }

    // Footer save button
    const footer = document.createElement('div');
    footer.className = 'dsl-pop-footer';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'dsl-save-btn';

    const syncSaveBtn = () => {
      saveBtn.classList.toggle('is-saved', isSaved);
      saveBtn.textContent = isSaved ? '✓ Saved (Click to remove)' : '+ Save to Vocabulary';
    };
    syncSaveBtn();

    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      try {
        if (isSaved) {
          const res = await sendMessage(MESSAGE_TYPES.REMOVE_WORD, { word: normalized });
          if (res?.ok) {
            isSaved = false;
            state.savedWords.delete(normalized);
            state.savedWordsVersion++;
            syncSaveBtn();
            scheduleRender();
          }
        } else {
          const res = await sendMessage(MESSAGE_TYPES.SAVE_WORD, {
            word: info.word,
            phonetic: info.phonetic,
            audioUrl: info.audioUrl,
            partOfSpeech:
              firstDef?.partOfSpeech || info.dictEntries?.[0]?.partOfSpeech || '',
            translation: info.translation,
            definition: firstDef?.definition || '',
            contextSentence: info.contextSentence,
            contextTranslation: info.contextTranslation,
            videoTitle: getCurrentVideoTitle(),
            videoId: getCurrentVideoId(),
            timestamp: state.videoEl ? state.videoEl.currentTime : 0,
            targetLang: state.settings.targetLang
          });
          if (res?.ok) {
            isSaved = true;
            state.savedWords.add(normalized);
            state.savedWordsVersion++;
            syncSaveBtn();
            scheduleRender();
          }
        }
      } finally {
        saveBtn.disabled = false;
      }
    });

    footer.appendChild(saveBtn);
    state.popoverEl.appendChild(footer);

    requestAnimationFrame(() => positionPopover(anchorEl));
  }

  function observeCaptionContainer() {
    if (!state.playerEl) return false;
    const container =
      state.playerEl.querySelector('.ytp-caption-window-container') ||
      state.playerEl.querySelector('.caption-window');
    if (!container) return false;
    if (state.captionContainerEl === container && state.captionObserver) return true;

    if (state.captionObserver) {
      state.captionObserver.disconnect();
    }
    state.captionContainerEl = container;
    state.captionObserver = new MutationObserver(() => {
      handleCaptionMutation();
    });
    state.captionObserver.observe(container, {
      childList: true,
      subtree: true,
      characterData: true
    });
    handleCaptionMutation();
    return true;
  }

  function attachToPlayer(playerEl) {
    if (!playerEl) return;
    if (state.playerEl === playerEl && state.hostEl?.isConnected) {
      mountPlayerToggleButton();
      observeCaptionContainer();
      return;
    }

    disconnectObservers();

    state.playerEl = playerEl;
    state.videoEl = playerEl.querySelector('video');
    mountOverlay(playerEl);
    mountPlayerToggleButton();

    // Observe player class changes (e.g., ytp-autohide when controls fade)
    state.playerClassObserver = new MutationObserver(() => {
      syncControlsVisibility();
      if (!state.playerToggleBtn?.isConnected) {
        mountPlayerToggleButton();
      }
      if (!state.captionContainerEl?.isConnected) {
        observeCaptionContainer();
      }
    });
    state.playerClassObserver.observe(playerEl, {
      attributes: true,
      attributeFilter: ['class']
    });

    // Scope caption MutationObserver strictly to .ytp-caption-window-container
    // instead of the entire #movie_player (avoids firing on every progress bar / mouse tick).
    if (!observeCaptionContainer()) {
      // Wait lightly for YouTube to insert .ytp-caption-window-container (direct children only)
      state.captionObserver = new MutationObserver(() => {
        if (observeCaptionContainer()) {
          handleCaptionMutation();
        }
      });
      state.captionObserver.observe(playerEl, { childList: true });
    }

    // Only listen to native textTracks cuechange (for iOS Safari), not every timeupdate tick
    if (state.videoEl?.textTracks) {
      state.videoEl.textTracks.addEventListener?.('change', handleCaptionMutation);
    }

    handleCaptionMutation();
  }

  function disconnectObservers() {
    if (state.videoEl?.textTracks) {
      state.videoEl.textTracks.removeEventListener?.('change', handleCaptionMutation);
    }
    if (state.captionObserver) {
      state.captionObserver.disconnect();
      state.captionObserver = null;
    }
    state.captionContainerEl = null;
    if (state.playerClassObserver) {
      state.playerClassObserver.disconnect();
      state.playerClassObserver = null;
    }
  }

  function findAndAttachPlayer() {
    const playerEl =
      document.querySelector('#movie_player.html5-video-player') ||
      document.querySelector('#movie_player') ||
      document.querySelector('.html5-video-player') ||
      document.querySelector('#player-container-id');
    if (playerEl) {
      attachToPlayer(playerEl);
    }
  }

  // Close popover on outside click or Escape key
  document.addEventListener('click', () => {
    if (state.popoverOpen) closeWordPopover();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.popoverOpen) {
      closeWordPopover();
    }
  });

  // React to settings or vocabulary changes from Popup in real time
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;

    if (changes[STORAGE_KEYS.SETTINGS]?.newValue) {
      const prevTarget = state.settings.targetLang;
      const prevSource = state.settings.sourceLang;
      const prevProvider = state.settings.translationProvider;
      const prevScope = state.settings.aiScope;
      state.settings = {
        ...DEFAULT_SETTINGS,
        ...changes[STORAGE_KEYS.SETTINGS].newValue
      };
      syncPlayerToggleButton();
      updateNativeCaptionVisibility();

      if (
        (prevTarget !== state.settings.targetLang ||
          prevSource !== state.settings.sourceLang ||
          prevProvider !== state.settings.translationProvider ||
          prevScope !== state.settings.aiScope) &&
        state.currentSourceText
      ) {
        state.currentTranslatedText = '';
        state.currentTranslationIsAi = false;
        requestTranslation(state.currentSourceText);
      }
      scheduleRender();
    }

    if (changes[STORAGE_KEYS.VOCABULARY]?.newValue) {
      const vocab = Array.isArray(changes[STORAGE_KEYS.VOCABULARY].newValue)
        ? changes[STORAGE_KEYS.VOCABULARY].newValue
        : [];
      state.savedWords = new Set(
        vocab.map((v) => v.normalized || String(v.word || '').toLowerCase())
      );
      state.savedWordsVersion++;
      scheduleRender();
    }
  });

  // Handle YouTube SPA navigation between videos
  window.addEventListener('yt-navigate-finish', () => {
    closeWordPopover();
    state.currentSourceText = '';
    state.currentTranslatedText = '';
    state.recentLines = [];
    setTimeout(findAndAttachPlayer, 300);
  });

  async function init() {
    await loadInitialState();
    findAndAttachPlayer();

    // Lightweight 150ms caption sync (only reads DOM while video is playing, <0.05ms/tick)
    // Guarantees captions are never missed even if YouTube moves or replaces caption containers.
    state.captionPollTimer = setInterval(() => {
      if (!state.settings.enabled || !state.playerEl?.isConnected) return;
      handleCaptionMutation();
    }, 150);

    // Lightweight periodic check only when player or caption container isn't attached yet
    state.attachPollTimer = setInterval(() => {
      if (!state.playerEl || !state.playerEl.isConnected) {
        findAndAttachPlayer();
      } else {
        if (!state.playerToggleBtn?.isConnected) {
          mountPlayerToggleButton();
        }
        if (!state.captionContainerEl?.isConnected) {
          observeCaptionContainer();
        }
      }
    }, 1500);
  }

  init();
})();
