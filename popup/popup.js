(() => {
  const {
    DEFAULT_SETTINGS,
    TARGET_LANGUAGES,
    SOURCE_LANGUAGES,
    STORAGE_KEYS
  } = globalThis.DSL_CONSTANTS;
  const {
    formatTimestamp,
    buildYouTubeTimestampUrl,
    vocabularyToCsv
  } = globalThis.DSL_TEXT_UTILS;

  const els = {
    toggleEnabled: document.getElementById('toggle-enabled'),
    targetLang: document.getElementById('target-lang'),
    sourceLang: document.getElementById('source-lang'),
    fontSize: document.getElementById('font-size'),
    toggleShowTranslation: document.getElementById('toggle-show-translation'),
    toggleAutopause: document.getElementById('toggle-autopause'),
    toggleHideNative: document.getElementById('toggle-hide-native'),
    tabButtons: Array.from(document.querySelectorAll('.tab-btn')),
    panelSettings: document.getElementById('panel-settings'),
    panelVocab: document.getElementById('panel-vocab'),
    vocabCount: document.getElementById('vocab-count'),
    vocabSearch: document.getElementById('vocab-search'),
    btnExportCsv: document.getElementById('btn-export-csv'),
    filterPills: Array.from(document.querySelectorAll('.pill')),
    vocabList: document.getElementById('vocab-list'),
    vocabEmpty: document.getElementById('vocab-empty')
  };

  const state = {
    settings: { ...DEFAULT_SETTINGS },
    vocabulary: [],
    filter: 'all',
    searchQuery: ''
  };

  function populateSelect(selectEl, options) {
    selectEl.replaceChildren();
    for (const opt of options) {
      const el = document.createElement('option');
      el.value = opt.code;
      el.textContent = opt.label;
      selectEl.appendChild(el);
    }
  }

  function syncSettingsUI() {
    els.toggleEnabled.checked = Boolean(state.settings.enabled);
    els.targetLang.value = state.settings.targetLang || 'vi';
    els.sourceLang.value = state.settings.sourceLang || 'auto';
    els.fontSize.value = state.settings.fontSize || 'medium';
    els.toggleShowTranslation.checked = Boolean(state.settings.showTranslation);
    els.toggleAutopause.checked = Boolean(state.settings.autoPauseOnLookup);
    els.toggleHideNative.checked = Boolean(state.settings.hideNativeCaptions);
  }

  async function saveSettings(partial) {
    state.settings = { ...state.settings, ...partial };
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

  function renderVocabulary() {
    els.vocabCount.textContent = String(state.vocabulary.length);
    const items = getFilteredVocabulary();
    els.vocabList.replaceChildren();

    if (items.length === 0) {
      els.vocabEmpty.hidden = false;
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
      speakBtn.title = 'Pronounce';
      speakBtn.addEventListener('click', () => speakWord(item.word, item.audioUrl));

      const masterBtn = document.createElement('button');
      masterBtn.type = 'button';
      masterBtn.className = 'mini-btn';
      if (item.mastered) masterBtn.classList.add('is-mastered');
      masterBtn.textContent = item.mastered ? '✓ Mastered' : '✓';
      masterBtn.title = item.mastered ? 'Mark as learning' : 'Mark as mastered';
      masterBtn.addEventListener('click', async () => {
        await toggleMastered(item.id);
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'mini-btn is-danger';
      deleteBtn.textContent = '✕';
      deleteBtn.title = 'Remove word';
      deleteBtn.addEventListener('click', async () => {
        await deleteWord(item.id);
      });

      actions.append(speakBtn, masterBtn, deleteBtn);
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

      fragment.appendChild(card);
    }

    els.vocabList.appendChild(fragment);
  }

  async function toggleMastered(id) {
    state.vocabulary = state.vocabulary.map((item) =>
      item.id === id ? { ...item, mastered: !item.mastered } : item
    );
    await chrome.storage.local.set({ [STORAGE_KEYS.VOCABULARY]: state.vocabulary });
    renderVocabulary();
  }

  async function deleteWord(id) {
    state.vocabulary = state.vocabulary.filter((item) => item.id !== id);
    await chrome.storage.local.set({ [STORAGE_KEYS.VOCABULARY]: state.vocabulary });
    renderVocabulary();
  }

  function exportCsv() {
    if (state.vocabulary.length === 0) return;
    const csv = vocabularyToCsv(state.vocabulary);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dual-subtitle-vocabulary-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function bindEvents() {
    els.toggleEnabled.addEventListener('change', () =>
      saveSettings({ enabled: els.toggleEnabled.checked })
    );
    els.targetLang.addEventListener('change', () =>
      saveSettings({ targetLang: els.targetLang.value })
    );
    els.sourceLang.addEventListener('change', () =>
      saveSettings({ sourceLang: els.sourceLang.value })
    );
    els.fontSize.addEventListener('change', () =>
      saveSettings({ fontSize: els.fontSize.value })
    );
    els.toggleShowTranslation.addEventListener('change', () =>
      saveSettings({ showTranslation: els.toggleShowTranslation.checked })
    );
    els.toggleAutopause.addEventListener('change', () =>
      saveSettings({ autoPauseOnLookup: els.toggleAutopause.checked })
    );
    els.toggleHideNative.addEventListener('change', () =>
      saveSettings({ hideNativeCaptions: els.toggleHideNative.checked })
    );

    for (const btn of els.tabButtons) {
      btn.addEventListener('click', () => {
        const targetTab = btn.dataset.tab;
        for (const other of els.tabButtons) {
          const active = other === btn;
          other.classList.toggle('is-active', active);
          other.setAttribute('aria-selected', active ? 'true' : 'false');
        }
        els.panelSettings.hidden = targetTab !== 'settings';
        els.panelVocab.hidden = targetTab !== 'vocab';
      });
    }

    els.vocabSearch.addEventListener('input', () => {
      state.searchQuery = els.vocabSearch.value;
      renderVocabulary();
    });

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
  }

  async function init() {
    populateSelect(els.targetLang, TARGET_LANGUAGES);
    populateSelect(els.sourceLang, SOURCE_LANGUAGES);

    const data = await chrome.storage.local.get([
      STORAGE_KEYS.SETTINGS,
      STORAGE_KEYS.VOCABULARY
    ]);
    state.settings = { ...DEFAULT_SETTINGS, ...(data[STORAGE_KEYS.SETTINGS] || {}) };
    state.vocabulary = Array.isArray(data[STORAGE_KEYS.VOCABULARY])
      ? data[STORAGE_KEYS.VOCABULARY]
      : [];

    syncSettingsUI();
    renderVocabulary();
    bindEvents();
  }

  init();
})();
