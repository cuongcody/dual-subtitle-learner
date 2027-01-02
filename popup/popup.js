(() => {
  const {
    PAGE_TOOLS_ORIGINS,
    DEFAULT_SETTINGS,
    mergeSettings,
    TRANSLATION_PROVIDER_GROUPS,
    AI_SCOPES,
    PHONETIC_STYLES,
    GEMINI_MODELS,
    CLAUDE_MODELS,
    TARGET_LANGUAGES,
    SOURCE_LANGUAGES,
    STORAGE_KEYS,
    MESSAGE_TYPES
  } = globalThis.DSL_CONSTANTS;
  const {
    formatTimestamp,
    buildYouTubeTimestampUrl,
    vocabularyToCsv,
    vocabularyToAnkiTsv,
    makeClozeSentence,
    computeNextSrs
  } = globalThis.DSL_TEXT_UTILS;
  const { UI_LANGUAGES, setLanguage, translate, createTreeTranslator } = globalThis.DSL_LANGUAGE;
  const { isWordDue, dropReviewedCards } = globalThis.DSL_REVIEW_QUEUE;
  const { isWordSaved } = globalThis.DSL_WORD_LOOKUP;
  const { createWordDetails } = globalThis.DSL_WORD_DETAILS;

  const LANGUAGE_CHOICE_KEY = 'dsl_ui_language';

  const els = {
    toggleEnabled: document.getElementById('toggle-enabled'),
    serverForm: document.getElementById('server-form'),
    serverUrl: document.getElementById('server-url'),
    btnSaveServer: document.getElementById('btn-save-server'),
    serverNote: document.getElementById('server-note'),
    serverStatus: document.getElementById('server-status'),
    syncLoggedOut: document.getElementById('sync-logged-out'),
    syncLoggedIn: document.getElementById('sync-logged-in'),
    syncEmail: document.getElementById('sync-email'),
    syncPassword: document.getElementById('sync-password'),
    btnSyncLogin: document.getElementById('btn-sync-login'),
    btnSyncRegister: document.getElementById('btn-sync-register'),
    syncUserEmail: document.getElementById('sync-user-email'),
    syncUserStats: document.getElementById('sync-user-stats'),
    btnSyncNow: document.getElementById('btn-sync-now'),
    btnSyncLogout: document.getElementById('btn-sync-logout'),
    syncStatus: document.getElementById('sync-status'),
    targetLang: document.getElementById('target-lang'),
    sourceLang: document.getElementById('source-lang'),
    translationProvider: document.getElementById('translation-provider'),
    freeConfigChromeAi: document.getElementById('free-config-chrome-ai'),
    btnTestChromeAi: document.getElementById('btn-test-chrome-ai'),
    chromeAiTestStatus: document.getElementById('chrome-ai-test-status'),
    aiScopeWrap: document.getElementById('ai-scope-wrap'),
    aiScope: document.getElementById('ai-scope'),
    aiConfigVps: document.getElementById('ai-config-vps'),
    vpsModelLabel: document.getElementById('vps-model-label'),
    vpsModel: document.getElementById('vps-model'),
    btnTestVps: document.getElementById('btn-test-vps'),
    vpsTestStatus: document.getElementById('vps-test-status'),
    engineKeyNote: document.getElementById('engine-key-note'),
    aiConfigGemini: document.getElementById('ai-config-gemini'),
    aiConfigClaude: document.getElementById('ai-config-claude'),
    geminiModel: document.getElementById('gemini-model'),
    geminiCustomModelWrap: document.getElementById('gemini-custom-model-wrap'),
    geminiCustomModel: document.getElementById('gemini-custom-model'),
    geminiApiKey: document.getElementById('gemini-api-key'),
    btnTestGemini: document.getElementById('btn-test-gemini'),
    geminiTestStatus: document.getElementById('gemini-test-status'),
    claudeModel: document.getElementById('claude-model'),
    claudeCustomModelWrap: document.getElementById('claude-custom-model-wrap'),
    claudeCustomModel: document.getElementById('claude-custom-model'),
    claudeApiKey: document.getElementById('claude-api-key'),
    btnTestClaude: document.getElementById('btn-test-claude'),
    claudeTestStatus: document.getElementById('claude-test-status'),
    fontSize: document.getElementById('font-size'),
    theme: document.getElementById('theme'),
    uiLanguage: document.getElementById('ui-language'),
    colorSource: document.getElementById('color-source'),
    colorTarget: document.getElementById('color-target'),
    colorHighlight: document.getElementById('color-highlight'),
    colorBg: document.getElementById('color-bg'),
    bgOpacity: document.getElementById('bg-opacity'),
    bgOpacityVal: document.getElementById('bg-opacity-val'),
    btnResetColors: document.getElementById('btn-reset-colors'),
    toggleShowTranslation: document.getElementById('toggle-show-translation'),
    toggleAutosave: document.getElementById('toggle-autosave'),
    togglePhonetics: document.getElementById('toggle-phonetics'),
    phoneticStyleWrap: document.getElementById('phonetic-style-wrap'),
    phoneticStyle: document.getElementById('phonetic-style'),
    toggleKaraoke: document.getElementById('toggle-karaoke'),
    toggleBlur: document.getElementById('toggle-blur'),
    toggleShadowing: document.getElementById('toggle-shadowing'),
    toggleAutopause: document.getElementById('toggle-autopause'),
    toggleHideNative: document.getElementById('toggle-hide-native'),
    groupPages: document.getElementById('group-pages'),
    summaryPages: document.getElementById('summary-pages'),
    togglePageChecker: document.getElementById('toggle-page-checker'),
    togglePageHighlight: document.getElementById('toggle-page-highlight'),
    btnClearCache: document.getElementById('btn-clear-cache'),
    tabButtons: Array.from(document.querySelectorAll('.tab-btn')),
    panels: {
      write: document.getElementById('panel-write'),
      words: document.getElementById('panel-words'),
      review: document.getElementById('panel-review'),
      settings: document.getElementById('panel-settings')
    },
    summaryEngine: document.getElementById('summary-engine'),
    summarySubtitles: document.getElementById('summary-subtitles'),
    summaryAccount: document.getElementById('summary-account'),
    vocabCount: document.getElementById('vocab-count'),
    dueCount: document.getElementById('due-count'),
    statTotal: document.getElementById('stat-total'),
    statToday: document.getElementById('stat-today'),
    statMastered: document.getElementById('stat-mastered'),
    vocabSearch: document.getElementById('vocab-search'),
    btnExportCsv: document.getElementById('btn-export-csv'),
    btnExportAnki: document.getElementById('btn-export-anki'),
    filterPills: Array.from(document.querySelectorAll('.pill')),
    vocabList: document.getElementById('vocab-list'),
    vocabEmpty: document.getElementById('vocab-empty'),
    vocabEmptyTitle: document.getElementById('vocab-empty-title'),
    vocabEmptyDesc: document.getElementById('vocab-empty-desc'),
    btnLookUpWord: document.getElementById('btn-look-up-word'),
    addWord: {
      panel: document.getElementById('add-word'),
      form: document.getElementById('add-word-form'),
      word: document.getElementById('new-word'),
      sentence: document.getElementById('new-word-sentence'),
      result: document.getElementById('new-word-result')
    },
    reviewCardWrap: document.getElementById('review-card-wrap'),
    reviewProgress: document.getElementById('review-progress'),
    btnReviewSpeak: document.getElementById('btn-review-speak'),
    reviewCloze: document.getElementById('review-cloze'),
    reviewHint: document.getElementById('review-hint'),
    reviewAnswer: document.getElementById('review-answer'),
    reviewWord: document.getElementById('review-word'),
    reviewPhonetic: document.getElementById('review-phonetic'),
    reviewMeaning: document.getElementById('review-meaning'),
    reviewFullSentence: document.getElementById('review-full-sentence'),
    btnShowAnswer: document.getElementById('btn-show-answer'),
    reviewRateRow: document.getElementById('review-rate-row'),
    btnRateAgain: document.getElementById('btn-rate-again'),
    btnOpenGuide: document.getElementById('btn-open-guide'),
    btnRateGood: document.getElementById('btn-rate-good'),
    reviewEmpty: document.getElementById('review-empty'),
    reviewEmptyTitle: document.getElementById('review-empty-title'),
    reviewEmptyDesc: document.getElementById('review-empty-desc'),
    btnPracticeAll: document.getElementById('btn-practice-all')
  };

  const DEFAULT_TAB = 'words';
  const TAB_KEY_STEPS = { ArrowLeft: -1, ArrowRight: 1 };

  const MAX_NEW_WORD_LENGTH = 60;

  const state = {
    settings: { ...DEFAULT_SETTINGS },
    hasSiteAccess: false,
    isSignedIn: false,
    /** The open word on the Words tab, with its details, which are kept while the list is drawn again. */
    openWord: null,
    vocabulary: [],
    filter: 'all',
    searchQuery: '',
    reviewQueue: [],
    reviewAgainIds: new Set(),
    isPracticingAll: false,
    isRating: false,
    reviewIndex: 0
  };

  function populateSelect(selectEl, options) {
    selectEl.replaceChildren();
    for (const opt of options) {
      const el = document.createElement('option');
      el.value = opt.code;
      el.textContent = translate(opt.label);
      selectEl.appendChild(el);
    }
  }

  function populateGroupedSelect(selectEl, groups) {
    selectEl.replaceChildren();
    for (const group of groups) {
      const optgroup = document.createElement('optgroup');
      optgroup.label = translate(group.label);
      for (const opt of group.options) {
        const el = document.createElement('option');
        el.value = opt.code;
        el.textContent = translate(opt.label);
        optgroup.appendChild(el);
      }
      selectEl.appendChild(optgroup);
    }
  }

  function syncProviderPanels() {
    const provider = state.settings.translationProvider || 'microsoft';
    const isVps = provider === 'vps_claude' || provider === 'vps_gemini';
    const isAiProvider = isVps || provider === 'gemini' || provider === 'claude';
    els.freeConfigChromeAi.hidden = provider !== 'chrome_ai';
    els.aiScopeWrap.hidden = !isAiProvider;
    els.aiConfigVps.hidden = !isVps;
    els.aiConfigGemini.hidden = provider !== 'gemini';
    els.aiConfigClaude.hidden = provider !== 'claude';
    els.geminiCustomModelWrap.hidden = els.geminiModel.value !== 'custom';
    els.claudeCustomModelWrap.hidden = els.claudeModel.value !== 'custom';

    if (isVps) {
      const isGemini = provider === 'vps_gemini';
      els.vpsModelLabel.textContent = isGemini ? translate('Gemini model') : translate('Claude model');
      const list = (isGemini ? GEMINI_MODELS : CLAUDE_MODELS).filter((m) => m.code !== 'custom');
      populateSelect(els.vpsModel, list);
      const safeGeminiModel =
        state.settings.geminiModel &&
        state.settings.geminiModel !== 'custom' &&
        !/^gemini-(1\.5|2\.0|2\.5)-/i.test(state.settings.geminiModel)
          ? state.settings.geminiModel
          : 'gemini-3.5-flash-lite';
      els.vpsModel.value = isGemini
        ? safeGeminiModel
        : state.settings.claudeModel && state.settings.claudeModel !== 'custom'
          ? state.settings.claudeModel
          : 'claude-haiku-5-5';
    }
  }

  async function refreshCacheButton() {
    const data = await chrome.storage.local.get(STORAGE_KEYS.VIDEO_CACHE);
    const store = data[STORAGE_KEYS.VIDEO_CACHE];
    const count = store && typeof store === 'object' ? Object.keys(store).length : 0;
    els.btnClearCache.textContent = translate('Clear cached video translations ({count})', { count });
    els.btnClearCache.disabled = count === 0;
  }

  function syncSettingsUI() {
    els.toggleEnabled.checked = Boolean(state.settings.enabled);
    els.targetLang.value = state.settings.targetLang || 'vi';
    els.sourceLang.value = state.settings.sourceLang || 'auto';
    els.translationProvider.value = state.settings.translationProvider || 'microsoft';
    els.aiScope.value = state.settings.aiScope || 'both';
    els.serverUrl.value = state.settings.serverUrl || '';
    const rawGeminiModel = state.settings.geminiModel || 'gemini-3.8-flash';
    els.geminiModel.value = /^gemini-(1\.5|2\.0|2\.5)-/i.test(rawGeminiModel)
      ? 'gemini-3.5-flash-lite'
      : rawGeminiModel;
    els.geminiCustomModel.value = state.settings.geminiCustomModel || '';
    els.geminiApiKey.value = state.settings.geminiApiKey || '';
    els.claudeModel.value = state.settings.claudeModel || 'claude-haiku-5-5';
    els.claudeCustomModel.value = state.settings.claudeCustomModel || '';
    els.claudeApiKey.value = state.settings.claudeApiKey || '';
    els.fontSize.value = state.settings.fontSize || 'medium';
    els.theme.value = state.settings.theme;
    els.uiLanguage.value = state.settings.uiLanguage;
    document.documentElement.dataset.theme = state.settings.theme;
    els.colorSource.value = state.settings.sourceColor || DEFAULT_SETTINGS.sourceColor;
    els.colorTarget.value = state.settings.targetColor || DEFAULT_SETTINGS.targetColor;
    els.colorHighlight.value = state.settings.highlightColor || DEFAULT_SETTINGS.highlightColor;
    els.colorBg.value = state.settings.bgColor || DEFAULT_SETTINGS.bgColor;
    const op = Number(state.settings.bgOpacity ?? 86);
    els.bgOpacity.value = String(op);
    els.bgOpacityVal.textContent = `${op}%`;
    els.toggleShowTranslation.checked = Boolean(state.settings.showTranslation);
    els.toggleAutosave.checked = Boolean(state.settings.autoSaveOnLookup);
    els.togglePhonetics.checked = Boolean(state.settings.showPhonetics);
    els.phoneticStyle.value = state.settings.phoneticStyle || 'ipa';
    els.phoneticStyleWrap.hidden = !state.settings.showPhonetics;
    els.toggleKaraoke.checked = Boolean(state.settings.karaokeHighlight);
    els.toggleBlur.checked = Boolean(state.settings.blurTranslation);
    els.toggleShadowing.checked = Boolean(state.settings.shadowingAutoPause);
    els.toggleAutopause.checked = Boolean(state.settings.autoPauseOnLookup);
    els.toggleHideNative.checked = Boolean(state.settings.hideNativeCaptions);
    syncProviderPanels();
    syncPageToolsUI();
    renderSettingsViews();
  }

  /** A tool counts as on only while the browser still grants access to websites. */
  function syncPageToolsUI() {
    const isCheckerOn = state.hasSiteAccess && state.settings.pageCheckerEnabled;
    const isHighlightOn = state.hasSiteAccess && state.settings.pageHighlightEnabled;
    els.togglePageChecker.checked = isCheckerOn;
    els.togglePageHighlight.checked = isHighlightOn;
    els.summaryPages.textContent = isCheckerOn || isHighlightOn ? translate('On') : translate('Off');
  }

  async function refreshSiteAccess() {
    const isSupported = Boolean(chrome.scripting?.registerContentScripts && chrome.permissions?.request);
    els.groupPages.hidden = !isSupported;
    if (!isSupported) return;
    state.hasSiteAccess = await chrome.permissions.contains({ origins: PAGE_TOOLS_ORIGINS });
    syncPageToolsUI();
  }

  async function togglePageTool(settingName, isOn) {
    // Without site access both tools show as off, so granting it must not revive the other one
    const otherToolsOff = state.hasSiteAccess ? {} : { pageCheckerEnabled: false, pageHighlightEnabled: false };
    // Saved before asking: the permission prompt can close this popup, and code after it would never run
    saveSettings({ ...otherToolsOff, [settingName]: isOn });
    if (isOn) {
      // Nothing may be awaited before this call, or the browser no longer sees it as a click
      state.hasSiteAccess = await chrome.permissions.request({ origins: PAGE_TOOLS_ORIGINS }).catch(() => false);
      if (!state.hasSiteAccess) await saveSettings({ [settingName]: false });
    }
    syncPageToolsUI();
  }

  function getSelectedLabel(selectEl) {
    return selectEl.selectedOptions[0]?.textContent || '';
  }

  /** Refresh everything that shows a setting outside its own control. */
  function renderSettingsViews() {
    renderGroupSummaries();
    globalThis.DSL_WRITE_TAB.renderEngines();
  }

  function renderEngineNote() {
    const { translationProvider, claudeApiKey, geminiApiKey } = state.settings;
    const cloudNote = !state.isSignedIn && 'Cloud AI needs your account. Sign in under Account & sync below.';
    const missing = {
      claude: !claudeApiKey && 'Add your Claude key above.',
      gemini: !geminiApiKey && 'Add your Gemini key above.',
      vps_claude: cloudNote,
      vps_gemini: cloudNote
    };
    const note = missing[translationProvider];
    els.engineKeyNote.hidden = !note;
    els.engineKeyNote.textContent = note ? `${translate(note)} ${translate('Until then, the free tools are used.')}` : '';
  }

  function renderGroupSummaries() {
    renderEngineNote();
    els.summaryEngine.textContent = getSelectedLabel(els.translationProvider).split(' (')[0];
    els.summarySubtitles.textContent = getSelectedLabel(els.fontSize);
  }

  function showTab(tabName) {
    const activeTab = Object.hasOwn(els.panels, tabName) ? tabName : DEFAULT_TAB;
    for (const btn of els.tabButtons) {
      const isActive = btn.dataset.tab === activeTab;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
      btn.tabIndex = isActive ? 0 : -1;
    }
    for (const [name, panel] of Object.entries(els.panels)) {
      panel.hidden = name !== activeTab;
    }
    if (activeTab === 'review') startReviewSession(false);
  }

  function selectTab(tabName) {
    showTab(tabName);
    chrome.storage.local.set({ [STORAGE_KEYS.POPUP_TAB]: tabName }).catch(() => {});
  }

  function moveTabFocus(event) {
    const step = TAB_KEY_STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const count = els.tabButtons.length;
    const nextBtn = els.tabButtons[(els.tabButtons.indexOf(event.currentTarget) + step + count) % count];
    selectTab(nextBtn.dataset.tab);
    nextBtn.focus();
  }

  async function runProviderTest(provider, apiKey, model, statusEl, buttonEl) {
    statusEl.hidden = false;
    statusEl.classList.remove('is-error');
    statusEl.textContent = translate('Testing connection…');
    buttonEl.disabled = true;
    try {
      const res = await chrome.runtime.sendMessage({
        type: MESSAGE_TYPES.TEST_PROVIDER,
        payload: {
          provider,
          apiKey: apiKey.trim(),
          model,
          targetLang: state.settings.targetLang || 'vi'
        }
      });
      if (res?.ok && res.data?.sample) {
        statusEl.textContent = `✓ Connected! Sample: "${res.data.sample}"`;
      } else {
        statusEl.classList.add('is-error');
        statusEl.textContent = `✗ ${translate(res?.error || 'Connection failed')}`;
      }
    } catch (err) {
      statusEl.classList.add('is-error');
      statusEl.textContent = `✗ ${translate(err?.message || 'Test failed')}`;
    } finally {
      buttonEl.disabled = false;
    }
  }

  async function saveSettings(partial) {
    state.settings = { ...state.settings, ...partial };
    renderSettingsViews();
    await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: state.settings });
  }

  function speakWord(word, audioUrl) {
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.play().catch(() => fallbackSpeak(word));
      return;
    }
    fallbackSpeak(word);
  }

  function fallbackSpeak(word) {
    if (typeof window.speechSynthesis === 'undefined') return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = 'en-US';
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore speech synthesis errors
    }
  }

  function getDueVocabulary() {
    const now = Date.now();
    return state.vocabulary.filter((item) => isWordDue(item, now));
  }

  function updateStats() {
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const total = state.vocabulary.length;
    const mastered = state.vocabulary.filter((v) => v.mastered).length;
    const todayCount = state.vocabulary.filter(
      (v) =>
        String(v.createdAt || '').startsWith(todayPrefix) ||
        String(v.lastReviewedAt || '').startsWith(todayPrefix)
    ).length;

    els.vocabCount.textContent = String(total);
    els.dueCount.textContent = String(getDueVocabulary().length);
    els.statTotal.textContent = String(total);
    els.statToday.textContent = String(todayCount);
    els.statMastered.textContent = String(mastered);
  }

  function getFilteredVocabulary() {
    const q = state.searchQuery.trim().toLowerCase();
    return state.vocabulary.filter((item) => {
      if (state.filter === 'learning' && item.mastered) return false;
      if (state.filter === 'mastered' && !item.mastered) return false;
      if (!q) return true;
      return (
        String(item.word || '').toLowerCase().includes(q) ||
        String(item.translation || '').toLowerCase().includes(q) ||
        String(item.contextSentence || '').toLowerCase().includes(q)
      );
    });
  }

  /** The searched text, when it is a word or phrase that can still be added. */
  function getNewWord() {
    const word = state.searchQuery.trim().replace(/\s+/g, ' ');
    const isWord = /\p{L}/u.test(word) && word.length <= MAX_NEW_WORD_LENGTH;
    return isWord && !isWordSaved(state.vocabulary, word, state.settings.targetLang) ? word : '';
  }

  function renderLookUpButton() {
    const word = getNewWord();
    els.btnLookUpWord.hidden = !word;
    els.btnLookUpWord.textContent = translate('+ Look up "{word}"', { word });
  }

  function lookUpNewWord() {
    const word = getNewWord();
    if (word) addWord.open(word);
  }

  function renderEmptyVocabulary() {
    const hasWords = state.vocabulary.length > 0;
    els.vocabEmptyTitle.textContent = hasWords ? translate('No matching words') : translate('No saved words yet');
    els.vocabEmptyDesc.hidden = hasWords;
    els.vocabEmpty.hidden = false;
  }

  function isAiReady() {
    const { translationProvider, geminiApiKey, claudeApiKey } = state.settings;
    const access = { gemini: geminiApiKey, claude: claudeApiKey, vps_claude: state.isSignedIn, vps_gemini: state.isSignedIn };
    return Boolean(access[translationProvider]);
  }

  function createDetailsButton(item, card) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mini-btn vocab-more';
    const sync = () => {
      const isOpen = state.openWord?.id === item.id;
      btn.textContent = isOpen ? translate('Show less') : translate('More about this word');
      btn.setAttribute('aria-expanded', String(isOpen));
      if (isOpen) btn.after(state.openWord.detailsEl);
    };
    btn.addEventListener('click', () => {
      const isOpen = state.openWord?.id === item.id;
      state.openWord?.detailsEl.remove();
      const previousBtn = els.vocabList.querySelector('.vocab-more[aria-expanded="true"]');
      state.openWord = isOpen ? null : { id: item.id, detailsEl: createWordDetails(item, { isAiReady: isAiReady() }) };
      if (previousBtn && previousBtn !== btn) {
        previousBtn.textContent = translate('More about this word');
        previousBtn.setAttribute('aria-expanded', 'false');
      }
      sync();
    });
    card.append(btn);
    sync();
  }

  function renderVocabulary() {
    updateStats();
    renderLookUpButton();
    const items = getFilteredVocabulary();
    els.vocabList.replaceChildren();

    if (items.length === 0) {
      renderEmptyVocabulary();
      return;
    }
    els.vocabEmpty.hidden = true;

    const fragment = document.createDocumentFragment();
    for (const item of items) {
      const card = document.createElement('article');
      card.className = 'vocab-card';
      if (item.mastered) card.classList.add('is-mastered');

      const top = document.createElement('div');
      top.className = 'vocab-card-top';

      const wordWrap = document.createElement('div');
      wordWrap.className = 'vocab-word-wrap';

      const wordEl = document.createElement('span');
      wordEl.className = 'vocab-word';
      wordEl.textContent = item.word;
      wordWrap.appendChild(wordEl);

      if (item.phonetic) {
        const phoneticEl = document.createElement('span');
        phoneticEl.className = 'vocab-phonetic';
        phoneticEl.textContent = item.phonetic;
        wordWrap.appendChild(phoneticEl);
      }

      const actions = document.createElement('div');
      actions.className = 'vocab-actions';

      const speakBtn = document.createElement('button');
      speakBtn.type = 'button';
      speakBtn.className = 'mini-btn';
      speakBtn.textContent = '🔊';
      speakBtn.title = translate('Pronounce');
      speakBtn.setAttribute('aria-label', `${speakBtn.title}: ${item.word}`);
      speakBtn.addEventListener('click', () => speakWord(item.word, item.audioUrl));

      const masterBtn = document.createElement('button');
      masterBtn.type = 'button';
      masterBtn.className = 'mini-btn is-quiet';
      if (item.mastered) masterBtn.classList.add('is-mastered');
      masterBtn.textContent = item.mastered ? translate('✓ Mastered') : '✓';
      masterBtn.title = item.mastered ? translate('Mark as learning') : translate('Mark as mastered');
      masterBtn.setAttribute('aria-label', `${masterBtn.title}: ${item.word}`);
      masterBtn.addEventListener('click', async () => {
        await toggleMastered(item.id);
      });

      const changeBtn = document.createElement('button');
      changeBtn.type = 'button';
      changeBtn.className = 'mini-btn is-quiet';
      changeBtn.textContent = '✎';
      changeBtn.title = translate('Change the meaning');
      changeBtn.setAttribute('aria-label', `${changeBtn.title}: ${item.word}`);
      changeBtn.addEventListener('click', () => addWord.open(item.word));

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'mini-btn is-quiet is-danger';
      deleteBtn.textContent = '✕';
      deleteBtn.title = translate('Remove word');
      deleteBtn.setAttribute('aria-label', `${deleteBtn.title}: ${item.word}`);
      deleteBtn.addEventListener('click', async () => {
        await deleteWord(item.id);
      });

      actions.append(deleteBtn, changeBtn, masterBtn, speakBtn);
      top.append(wordWrap, actions);
      card.appendChild(top);

      if (item.translation) {
        const meaningEl = document.createElement('div');
        meaningEl.className = 'vocab-meaning';
        meaningEl.textContent = item.translation;
        card.appendChild(meaningEl);
      }

      if (item.contextSentence) {
        const ctx = document.createElement('div');
        ctx.className = 'vocab-context';

        const src = document.createElement('div');
        src.textContent = item.contextSentence;
        ctx.appendChild(src);

        if (item.contextTranslation) {
          const tr = document.createElement('div');
          tr.className = 'vocab-context-tr';
          tr.textContent = item.contextTranslation;
          ctx.appendChild(tr);
        }
        card.appendChild(ctx);
      }

      if (item.videoId) {
        const link = document.createElement('a');
        link.className = 'vocab-video-link';
        link.href = buildYouTubeTimestampUrl(item.videoId, item.timestamp);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        const ts = formatTimestamp(item.timestamp);
        const title = item.videoTitle ? ` · ${item.videoTitle}` : '';
        link.textContent = `▶ ${ts}${title}`;
        card.appendChild(link);
      }
      createDetailsButton(item, card);

      fragment.appendChild(card);
    }

    els.vocabList.appendChild(fragment);
  }

  // --- Flashcard Review ---

  function startReviewSession(practiceAll = false) {
    const source = practiceAll ? [...state.vocabulary] : getDueVocabulary();
    state.reviewQueue = source;
    state.reviewAgainIds = new Set();
    state.isPracticingAll = practiceAll;
    state.reviewIndex = 0;
    renderReviewCard();
  }

  /** Words can be reviewed on another device while this session is open. */
  function dropCardsReviewedElsewhere() {
    if (state.isPracticingAll) return;
    const current = state.reviewQueue[state.reviewIndex];
    const isAnswerShown = !els.reviewAnswer.hidden;
    state.reviewQueue = dropReviewedCards(
      state.reviewQueue,
      state.reviewIndex + (isAnswerShown ? 1 : 0),
      state.vocabulary,
      state.reviewAgainIds,
      Date.now()
    );
    if (current && state.reviewQueue[state.reviewIndex] !== current) renderReviewCard();
  }

  /** Change one word in storage, leaving every other word as the latest sync left it. */
  async function updateStoredWord(id, change) {
    const data = await chrome.storage.local.get(STORAGE_KEYS.VOCABULARY);
    const latest = Array.isArray(data[STORAGE_KEYS.VOCABULARY]) ? data[STORAGE_KEYS.VOCABULARY] : [];
    state.vocabulary = latest.map((item) => (item.id === id ? { ...item, ...change(item) } : item));
    await chrome.storage.local.set({ [STORAGE_KEYS.VOCABULARY]: state.vocabulary });
  }

  function renderReviewCard() {
    updateStats();
    const item = state.reviewQueue[state.reviewIndex];
    if (!item) {
      els.reviewCardWrap.hidden = true;
      els.reviewEmpty.hidden = false;
      if (state.vocabulary.length === 0) {
        els.reviewEmptyTitle.textContent = translate('No words to review yet');
        els.reviewEmptyDesc.textContent =
          translate('Click any word while watching YouTube — it auto-saves into your review deck!');
        els.btnPracticeAll.hidden = true;
      } else {
        els.reviewEmptyTitle.textContent = translate('All caught up! 🎉');
        els.reviewEmptyDesc.textContent =
          translate('You have reviewed all due cards. Come back later or practice all saved words now.');
        els.btnPracticeAll.hidden = false;
      }
      return;
    }

    els.reviewEmpty.hidden = true;
    els.reviewCardWrap.hidden = false;
    els.reviewProgress.textContent = `${state.reviewIndex + 1} / ${state.reviewQueue.length}`;

    els.reviewCloze.textContent = item.contextSentence
      ? makeClozeSentence(item.contextSentence, item.word)
      : translate('What does "{meaning}" mean?', { meaning: item.translation });
    els.reviewHint.textContent = item.contextTranslation || item.translation || '';

    els.reviewWord.textContent = item.word;
    els.reviewPhonetic.textContent = item.phonetic || '';
    els.reviewMeaning.textContent = item.translation || '';
    els.reviewFullSentence.textContent = item.contextSentence || '';

    els.reviewAnswer.hidden = true;
    els.btnShowAnswer.hidden = false;
    els.reviewRateRow.hidden = true;
  }

  async function rateCurrentCard(rating) {
    const item = state.reviewQueue[state.reviewIndex];
    // A second quick click would rate the same card twice
    if (!item || state.isRating) return;
    state.isRating = true;
    try {
      await saveRating(item, rating);
    } finally {
      state.isRating = false;
    }
  }

  async function saveRating(item, rating) {
    const now = Date.now();
    let srsUpdate = computeNextSrs(item, rating);
    await updateStoredWord(item.id, (latest) => {
      srsUpdate = computeNextSrs(latest, rating);
      return { ...srsUpdate, updatedAt: now };
    });

    if (rating === 'again') {
      // Re-insert near the end of current session so learner practices it again
      state.reviewQueue.push({ ...item, ...srsUpdate, updatedAt: now });
      state.reviewAgainIds.add(item.id);
    }
    state.reviewIndex++;
    renderVocabulary();
    renderReviewCard();
    triggerVocabSyncSilently();
  }

  async function toggleMastered(id) {
    const now = Date.now();
    await updateStoredWord(id, (latest) => ({
      mastered: !latest.mastered,
      lastReviewedAt: new Date(now).toISOString(),
      updatedAt: now
    }));
    triggerVocabSyncSilently();
    renderVocabulary();
  }

  async function deleteWord(id) {
    addWord.close();
    const res = await chrome.runtime.sendMessage({
      type: MESSAGE_TYPES.REMOVE_WORD,
      payload: { id }
    }).catch(() => null);
    if (!res?.ok) {
      state.vocabulary = state.vocabulary.filter((item) => item.id !== id);
      await chrome.storage.local.set({ [STORAGE_KEYS.VOCABULARY]: state.vocabulary });
    } else {
      state.vocabulary = state.vocabulary.filter((item) => item.id !== id);
    }
    renderVocabulary();
  }

  function showSyncStatus(message, isError = false) {
    if (!els.syncStatus) return;
    els.syncStatus.textContent = message;
    els.syncStatus.classList.toggle('is-error', isError);
    els.syncStatus.classList.toggle('is-ok', !isError);
    els.syncStatus.hidden = !message;
  }

  function renderSyncAccount(authInfo) {
    const signedIn = Boolean(authInfo?.signedIn && authInfo?.user?.email);
    const hasServer = Boolean(state.settings.serverUrl);
    els.serverNote.hidden = hasServer;
    els.syncLoggedOut.hidden = signedIn || !hasServer;
    els.syncLoggedIn.hidden = !signedIn;
    state.isSignedIn = signedIn;
    renderSettingsViews();
    const signedOutLabel = hasServer ? translate('Signed out') : translate('Not set up');
    els.summaryAccount.textContent = signedIn ? authInfo.user.email : signedOutLabel;
    if (signedIn) {
      els.syncUserEmail.textContent = authInfo.user.email;
      const w = authInfo.stats?.vocabCount ?? state.vocabulary.length;
      const t = authInfo.stats?.transcriptCount ?? 0;
      els.syncUserStats.textContent = translate('{words} synced words · {transcripts} synced transcripts', { words: w, transcripts: t });
    }
  }

  function showServerStatus(message, isError = false) {
    els.serverStatus.textContent = message;
    els.serverStatus.classList.toggle('is-error', isError);
    els.serverStatus.hidden = !message;
  }

  /** Accepts "example.com" too. Returns only the origin, or null when it is not a usable address. */
  function toServerUrl(input) {
    const address = /^[a-z]+:\/\//i.test(input) ? input : `https://${input}`;
    const url = URL.canParse(address) ? new URL(address) : null;
    return url?.protocol === 'https:' ? url.origin : null;
  }

  async function checkIsServer(serverUrl) {
    try {
      const res = await fetch(`${serverUrl}/dual-subtitle-backend/api/auth/me`);
      const reply = await res.json();
      return typeof reply?.ok === 'boolean';
    } catch {
      return false;
    }
  }

  async function connectServer() {
    const input = els.serverUrl.value.trim();
    const serverUrl = input ? toServerUrl(input) : '';
    if (serverUrl === null) {
      showServerStatus(translate('Enter an address like https://example.com'), true);
      return;
    }
    if (serverUrl && !(await checkIsServer(serverUrl))) {
      showServerStatus(translate('No Watchword CC server answered at this address.'), true);
      return;
    }
    if (serverUrl !== state.settings.serverUrl) {
      // The sign-in belongs to the old server and must never reach another one
      await chrome.runtime.sendMessage({ type: MESSAGE_TYPES.AUTH_LOGOUT });
      await saveSettings({ serverUrl });
      syncSettingsUI();
    }
    await refreshSyncAccountStatus();
    showServerStatus(serverUrl ? translate('✓ Connected') : translate('Server removed. Your words stay in this browser.'));
  }

  async function submitServerForm(event) {
    event.preventDefault();
    els.btnSaveServer.disabled = true;
    showServerStatus(translate('Connecting…'));
    try {
      await connectServer();
    } catch (err) {
      showServerStatus(translate(err?.message || 'Could not connect.'), true);
    } finally {
      els.btnSaveServer.disabled = false;
    }
  }

  async function refreshSyncAccountStatus() {
    try {
      const res = await chrome.runtime.sendMessage({ type: MESSAGE_TYPES.AUTH_STATUS });
      if (res?.ok) {
        renderSyncAccount(res.data);
      }
    } catch {
      renderSyncAccount({ signedIn: false });
    }
  }

  async function reloadVocabularyFromStorage() {
    const data = await chrome.storage.local.get(STORAGE_KEYS.VOCABULARY);
    state.vocabulary = Array.isArray(data[STORAGE_KEYS.VOCABULARY]) ? data[STORAGE_KEYS.VOCABULARY] : [];
    renderVocabulary();
  }

  /** Words reviewed on another device would still look due without this. */
  async function syncAndShowVocabulary() {
    if (!state.isSignedIn) return;
    const res = await chrome.runtime.sendMessage({ type: MESSAGE_TYPES.SYNC_VOCAB_NOW });
    if (!res?.ok) return;
    await reloadVocabularyFromStorage();
    dropCardsReviewedElsewhere();
  }

  function triggerVocabSyncSilently() {
    syncAndShowVocabulary().catch(() => {});
  }

  async function handleAuthSubmit(mode) {
    const email = els.syncEmail.value.trim();
    const password = els.syncPassword.value;
    if (!email || !password) {
      showSyncStatus(translate('Enter email and password.'), true);
      return;
    }
    els.btnSyncLogin.disabled = true;
    els.btnSyncRegister.disabled = true;
    showSyncStatus(mode === 'register' ? translate('Creating account & syncing…') : translate('Signing in & syncing…'), false);
    try {
      const type = mode === 'register' ? MESSAGE_TYPES.AUTH_REGISTER : MESSAGE_TYPES.AUTH_LOGIN;
      const res = await chrome.runtime.sendMessage({ type, payload: { email, password } });
      if (!res?.ok) {
        showSyncStatus(translate(res?.error || 'Authentication failed.'), true);
        return;
      }
      els.syncPassword.value = '';
      await reloadVocabularyFromStorage();
      renderSyncAccount({ signedIn: true, user: res.data.user, stats: res.data.stats });
      const mw = Number(res.data.migratedWords) || 0;
      const mt = Number(res.data.migratedTranscripts) || 0;
      if (mw > 0 || mt > 0) {
        showSyncStatus(translate('✓ Signed in! Migrated {words} words & {videos} cached videos.', { words: mw, videos: mt }), false);
      } else {
        showSyncStatus(translate('✓ Signed in & synced!'), false);
      }
    } catch (err) {
      showSyncStatus(translate(err?.message || 'Authentication failed.'), true);
    } finally {
      els.btnSyncLogin.disabled = false;
      els.btnSyncRegister.disabled = false;
    }
  }

  function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCsv() {
    if (state.vocabulary.length === 0) return;
    downloadFile(
      vocabularyToCsv(state.vocabulary),
      `dual-subtitle-vocabulary-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  function exportAnki() {
    if (state.vocabulary.length === 0) return;
    downloadFile(
      vocabularyToAnkiTsv(state.vocabulary),
      `dual-subtitle-anki-${new Date().toISOString().slice(0, 10)}.tsv`,
      'text/tab-separated-values;charset=utf-8;'
    );
  }

  function bindEvents() {
    els.toggleEnabled.addEventListener('change', () =>
      saveSettings({ enabled: els.toggleEnabled.checked })
    );
    els.targetLang.addEventListener('change', () => {
      saveSettings({ targetLang: els.targetLang.value });
      addWord.close();
      renderLookUpButton();
    });
    els.sourceLang.addEventListener('change', () =>
      saveSettings({ sourceLang: els.sourceLang.value })
    );
    els.translationProvider.addEventListener('change', () => {
      saveSettings({ translationProvider: els.translationProvider.value });
      syncProviderPanels();
      globalThis.DSL_WRITE_TAB.followSettingsEngine();
    });
    els.btnTestChromeAi.addEventListener('click', () =>
      runProviderTest(
        'chrome_ai',
        '',
        '',
        els.chromeAiTestStatus,
        els.btnTestChromeAi
      )
    );
    els.aiScope.addEventListener('change', () =>
      saveSettings({ aiScope: els.aiScope.value })
    );
    els.vpsModel.addEventListener('change', () => {
      if (state.settings.translationProvider === 'vps_gemini') {
        saveSettings({ geminiModel: els.vpsModel.value });
      } else {
        saveSettings({ claudeModel: els.vpsModel.value });
      }
    });
    els.btnTestVps.addEventListener('click', async () => {
      const provider = state.settings.translationProvider;
      els.vpsTestStatus.hidden = false;
      els.vpsTestStatus.classList.remove('is-error');
      els.vpsTestStatus.textContent = translate('Testing connection…');
      els.btnTestVps.disabled = true;
      try {
        const res = await chrome.runtime.sendMessage({
          type: MESSAGE_TYPES.TEST_PROVIDER,
          payload: {
            provider,
            model: els.vpsModel.value,
            targetLang: state.settings.targetLang || 'vi'
          }
        });
        if (res?.ok && res.data?.sample) {
          els.vpsTestStatus.textContent = `✓ Connected! Sample: "${res.data.sample}"`;
        } else {
          els.vpsTestStatus.classList.add('is-error');
          els.vpsTestStatus.textContent = `✗ ${translate(res?.error || 'Connection failed')}`;
        }
      } catch (err) {
        els.vpsTestStatus.classList.add('is-error');
        els.vpsTestStatus.textContent = `✗ ${translate(err?.message || 'Connection failed')}`;
      } finally {
        els.btnTestVps.disabled = false;
      }
    });
    els.geminiModel.addEventListener('change', () => {
      saveSettings({ geminiModel: els.geminiModel.value });
      syncProviderPanels();
    });
    els.geminiCustomModel.addEventListener('input', () =>
      saveSettings({ geminiCustomModel: els.geminiCustomModel.value.trim() })
    );
    els.geminiApiKey.addEventListener('input', () =>
      saveSettings({ geminiApiKey: els.geminiApiKey.value.trim() })
    );
    els.btnTestGemini.addEventListener('click', () => {
      const model =
        els.geminiModel.value === 'custom'
          ? els.geminiCustomModel.value.trim()
          : els.geminiModel.value;
      runProviderTest(
        'gemini',
        els.geminiApiKey.value,
        model,
        els.geminiTestStatus,
        els.btnTestGemini
      );
    });
    els.claudeModel.addEventListener('change', () => {
      saveSettings({ claudeModel: els.claudeModel.value });
      syncProviderPanels();
    });
    els.claudeCustomModel.addEventListener('input', () =>
      saveSettings({ claudeCustomModel: els.claudeCustomModel.value.trim() })
    );
    els.claudeApiKey.addEventListener('input', () =>
      saveSettings({ claudeApiKey: els.claudeApiKey.value.trim() })
    );
    els.btnTestClaude.addEventListener('click', () => {
      const model =
        els.claudeModel.value === 'custom'
          ? els.claudeCustomModel.value.trim()
          : els.claudeModel.value;
      runProviderTest(
        'claude',
        els.claudeApiKey.value,
        model,
        els.claudeTestStatus,
        els.btnTestClaude
      );
    });
    els.uiLanguage.addEventListener('change', async () => {
      await saveSettings({ uiLanguage: els.uiLanguage.value });
      openInLanguage(els.uiLanguage.value);
    });
    els.theme.addEventListener('change', () => {
      document.documentElement.dataset.theme = els.theme.value;
      saveSettings({ theme: els.theme.value });
    });
    els.fontSize.addEventListener('change', () =>
      saveSettings({ fontSize: els.fontSize.value })
    );
    els.colorSource.addEventListener('input', () =>
      saveSettings({ sourceColor: els.colorSource.value })
    );
    els.colorTarget.addEventListener('input', () =>
      saveSettings({ targetColor: els.colorTarget.value })
    );
    els.colorHighlight.addEventListener('input', () =>
      saveSettings({ highlightColor: els.colorHighlight.value })
    );
    els.colorBg.addEventListener('input', () =>
      saveSettings({ bgColor: els.colorBg.value })
    );
    els.bgOpacity.addEventListener('input', () => {
      const val = Number(els.bgOpacity.value);
      els.bgOpacityVal.textContent = `${val}%`;
      saveSettings({ bgOpacity: val });
    });
    els.btnResetColors.addEventListener('click', async () => {
      await saveSettings({
        sourceColor: DEFAULT_SETTINGS.sourceColor,
        targetColor: DEFAULT_SETTINGS.targetColor,
        highlightColor: DEFAULT_SETTINGS.highlightColor,
        bgColor: DEFAULT_SETTINGS.bgColor,
        bgOpacity: DEFAULT_SETTINGS.bgOpacity
      });
      syncSettingsUI();
    });
    els.toggleShowTranslation.addEventListener('change', () =>
      saveSettings({ showTranslation: els.toggleShowTranslation.checked })
    );
    els.toggleAutosave.addEventListener('change', () =>
      saveSettings({ autoSaveOnLookup: els.toggleAutosave.checked })
    );
    els.togglePhonetics.addEventListener('change', () => {
      saveSettings({ showPhonetics: els.togglePhonetics.checked });
      els.phoneticStyleWrap.hidden = !els.togglePhonetics.checked;
    });
    els.phoneticStyle.addEventListener('change', () =>
      saveSettings({ phoneticStyle: els.phoneticStyle.value })
    );
    els.toggleKaraoke.addEventListener('change', () =>
      saveSettings({ karaokeHighlight: els.toggleKaraoke.checked })
    );
    els.toggleBlur.addEventListener('change', () =>
      saveSettings({ blurTranslation: els.toggleBlur.checked })
    );
    els.toggleShadowing.addEventListener('change', () =>
      saveSettings({ shadowingAutoPause: els.toggleShadowing.checked })
    );
    els.toggleAutopause.addEventListener('change', () =>
      saveSettings({ autoPauseOnLookup: els.toggleAutopause.checked })
    );
    els.toggleHideNative.addEventListener('change', () =>
      saveSettings({ hideNativeCaptions: els.toggleHideNative.checked })
    );
    els.togglePageChecker.addEventListener('change', () =>
      togglePageTool('pageCheckerEnabled', els.togglePageChecker.checked)
    );
    els.togglePageHighlight.addEventListener('change', () =>
      togglePageTool('pageHighlightEnabled', els.togglePageHighlight.checked)
    );
    els.btnClearCache.addEventListener('click', async () => {
      await chrome.storage.local.remove(STORAGE_KEYS.VIDEO_CACHE);
      await refreshCacheButton();
    });

    els.serverForm.addEventListener('submit', submitServerForm);
    els.btnSyncLogin.addEventListener('click', () => handleAuthSubmit('login'));
    els.btnSyncRegister.addEventListener('click', () => handleAuthSubmit('register'));
    els.btnSyncNow.addEventListener('click', async () => {
      els.btnSyncNow.disabled = true;
      showSyncStatus(translate('Syncing…'), false);
      try {
        const res = await chrome.runtime.sendMessage({ type: MESSAGE_TYPES.SYNC_VOCAB_NOW });
        if (!res?.ok) {
          showSyncStatus(translate(res?.error || 'Sync failed.'), true);
        } else {
          await reloadVocabularyFromStorage();
          await refreshSyncAccountStatus();
          showSyncStatus(translate('✓ Synced!'), false);
        }
      } catch (err) {
        showSyncStatus(translate(err?.message || 'Sync failed.'), true);
      } finally {
        els.btnSyncNow.disabled = false;
      }
    });
    els.btnSyncLogout.addEventListener('click', async () => {
      els.btnSyncLogout.disabled = true;
      try {
        await chrome.runtime.sendMessage({ type: MESSAGE_TYPES.AUTH_LOGOUT });
        renderSyncAccount({ signedIn: false });
        showSyncStatus(translate('Signed out (local words kept).'), false);
      } finally {
        els.btnSyncLogout.disabled = false;
      }
    });

    for (const btn of els.tabButtons) {
      btn.addEventListener('click', () => selectTab(btn.dataset.tab));
      btn.addEventListener('keydown', moveTabFocus);
    }

    els.vocabSearch.addEventListener('input', () => {
      state.searchQuery = els.vocabSearch.value;
      renderVocabulary();
    });
    els.vocabSearch.addEventListener('keydown', (event) => {
      // While typing Vietnamese or Japanese, Enter may only confirm the letters
      if (event.key === 'Enter' && !event.isComposing) lookUpNewWord();
    });
    els.btnLookUpWord.addEventListener('click', lookUpNewWord);

    for (const pill of els.filterPills) {
      pill.addEventListener('click', () => {
        state.filter = pill.dataset.filter;
        for (const other of els.filterPills) {
          other.classList.toggle('is-active', other === pill);
        }
        renderVocabulary();
      });
    }

    els.btnExportCsv.addEventListener('click', exportCsv);
    els.btnExportAnki.addEventListener('click', exportAnki);

    els.btnReviewSpeak.addEventListener('click', () => {
      const item = state.reviewQueue[state.reviewIndex];
      if (item) speakWord(item.word, item.audioUrl);
    });
    els.btnShowAnswer.addEventListener('click', () => {
      els.reviewAnswer.hidden = false;
      els.btnShowAnswer.hidden = true;
      els.reviewRateRow.hidden = false;
    });
    els.btnOpenGuide.addEventListener('click', () => {
      chrome.tabs.create({ url: chrome.runtime.getURL('popup/guide/guide.html') });
      window.close();
    });
    els.btnRateAgain.addEventListener('click', () => rateCurrentCard('again'));
    els.btnRateGood.addEventListener('click', () => rateCurrentCard('good'));
    els.btnPracticeAll.addEventListener('click', () => startReviewSession(true));
  }

  const tabHost = {
    getSettings: () => state.settings,
    isSignedIn: () => state.isSignedIn,
    saveSettings,
    getVocabulary: () => state.vocabulary,
    speakWord,
    refreshVocabulary: reloadVocabularyFromStorage
  };
  const addWord = globalThis.DSL_ADD_WORD.createAddWord(els.addWord, tabHost);

  function logCrash(error) {
    const details = { stack: String(error?.stack || '').slice(0, 1200), place: 'popup' };
    const payload = { level: 'error', event: 'crash', message: error?.message || 'Unknown error', details };
    chrome.runtime.sendMessage({ type: MESSAGE_TYPES.LOG_EVENT, payload }).catch(() => {});
  }
  window.addEventListener('error', (event) => logCrash(event.error));
  window.addEventListener('unhandledrejection', (event) => logCrash(event.reason));

  /** Known without waiting for the settings, so the popup never flashes in another language. */
  function readLanguageChoice() {
    return localStorage.getItem(LANGUAGE_CHOICE_KEY) ?? 'auto';
  }

  function openInLanguage(choice) {
    localStorage.setItem(LANGUAGE_CHOICE_KEY, choice);
    location.reload();
  }

  async function init() {
    document.documentElement.lang = setLanguage(readLanguageChoice());
    createTreeTranslator(document.body)();
    populateSelect(els.uiLanguage, UI_LANGUAGES);
    for (const option of els.uiLanguage.options) {
      // In its own language, so anyone can find theirs
      option.textContent = UI_LANGUAGES.find(({ code }) => code === option.value).ownName ?? option.textContent;
    }
    populateSelect(els.targetLang, TARGET_LANGUAGES);
    populateSelect(els.sourceLang, SOURCE_LANGUAGES);
    populateGroupedSelect(els.translationProvider, TRANSLATION_PROVIDER_GROUPS);
    populateSelect(els.aiScope, AI_SCOPES);
    populateSelect(els.phoneticStyle, PHONETIC_STYLES);
    populateSelect(els.geminiModel, GEMINI_MODELS);
    populateSelect(els.claudeModel, CLAUDE_MODELS);

    // Bind UI events immediately before any async storage calls so Popup is always responsive
    bindEvents();
    globalThis.DSL_WRITE_TAB.initWriteTab(tabHost);

    try {
      const data = await chrome.storage.local.get([
        STORAGE_KEYS.SETTINGS,
        STORAGE_KEYS.VOCABULARY,
        STORAGE_KEYS.POPUP_TAB,
        STORAGE_KEYS.SYNC_AUTH
      ]);
      state.settings = mergeSettings(data[STORAGE_KEYS.SETTINGS]);
      if (state.settings.uiLanguage !== readLanguageChoice()) {
        openInLanguage(state.settings.uiLanguage);
        return;
      }
      state.vocabulary = Array.isArray(data[STORAGE_KEYS.VOCABULARY])
        ? data[STORAGE_KEYS.VOCABULARY]
        : [];

      // Known at once from storage; refreshSyncAccountStatus() confirms it with the server
      state.isSignedIn = Boolean(state.settings.serverUrl && data[STORAGE_KEYS.SYNC_AUTH]?.token);
      syncSettingsUI();
      renderVocabulary();
      showTab(data[STORAGE_KEYS.POPUP_TAB]);
    } catch (err) {
      console.warn('[DSL] Popup init load failed:', err);
      syncSettingsUI();
      showTab(DEFAULT_TAB);
    }

    // Load cache count and sync account status asynchronously without blocking Popup interaction
    refreshCacheButton().catch(() => {});
    refreshSyncAccountStatus().catch(() => {});
    refreshSiteAccess().catch(() => {});
    triggerVocabSyncSilently();
  }

  init();
})();
