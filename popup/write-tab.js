(() => {
  const { MESSAGE_TYPES, STORAGE_KEYS } = globalThis.DSL_CONSTANTS;
  const { tokenizeSubtitle } = globalThis.DSL_TEXT_UTILS;
  const { scorePronunciation } = globalThis.DSL_PRACTICE_UTILS;
  const { applyReplacement, applyCertainFixes, pickCertainIssues, getSentenceAt } = globalThis.DSL_WRITING_UTILS;
  const { createWordCard, buildVocabularyEntry } = globalThis.DSL_WORD_CARD;

  const MAX_WRITING_LENGTH = 1000;
  const DRAFT_SAVE_DELAY_MS = 200;
  const COPIED_LABEL_MS = 1500;
  const TONE_LABELS = { formal: 'Formal', casual: 'Casual', clearer: 'Clearer' };
  const NOT_ENGLISH_MESSAGE =
    "This doesn't look like English. The free checker works for English sentences only. " +
    'Add your own Gemini or Claude key in Settings to fix other languages.';
  const ADD_KEY_MESSAGE =
    'Want formal and casual versions? Add your own Gemini or Claude key in Settings.';

  const els = {
    input: document.getElementById('write-input'),
    count: document.getElementById('write-count'),
    btnFix: document.getElementById('btn-fix-writing'),
    status: document.getElementById('write-status'),
    result: document.getElementById('write-result'),
    cardSlot: document.getElementById('word-card-slot')
  };

  let host = null; // { getSettings, getVocabulary, speakWord, refreshVocabulary } from popup.js
  let result = null;
  let requestId = 0;
  let lookupId = 0;
  let draftTimer = 0;

  async function requestBackground(type, payload) {
    const res = await chrome.runtime.sendMessage({ type, payload });
    if (!res?.ok) throw new Error(res?.error || 'Something went wrong. Try again.');
    return res.data;
  }

  function hasOwnAiKey(settings) {
    const keys = { gemini: settings.geminiApiKey, claude: settings.claudeApiKey };
    return Boolean(keys[settings.translationProvider]?.trim());
  }

  function createElement(tagName, className, text = '') {
    const el = document.createElement(tagName);
    el.className = className;
    el.textContent = text;
    return el;
  }

  function createButton(className, text, onClick) {
    const btn = createElement('button', className, text);
    btn.type = 'button';
    btn.addEventListener('click', onClick);
    return btn;
  }

  // --- Draft: the popup closes on any outside click, so nothing typed may live only in memory ---

  function saveDraft() {
    const draft = { text: els.input.value, result };
    chrome.storage.session.set({ [STORAGE_KEYS.WRITE_DRAFT]: draft }).catch(() => {});
  }

  function scheduleDraftSave() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraft, DRAFT_SAVE_DELAY_MS);
  }

  async function restoreDraft() {
    const data = await chrome.storage.session.get(STORAGE_KEYS.WRITE_DRAFT);
    const draft = data[STORAGE_KEYS.WRITE_DRAFT];
    // Never replace text typed while storage was loading
    if (!draft || els.input.value) return;
    els.input.value = draft.text || '';
    result = draft.result || null;
    syncInputState();
    renderResult();
  }

  // --- Status and input ---

  function showStatus(message, { isError = false, onRetry = null } = {}) {
    els.status.replaceChildren(message);
    els.status.classList.toggle('is-error', isError);
    els.status.hidden = !message;
    if (onRetry) els.status.append(' ', createButton('btn-secondary', 'Try again', onRetry));
  }

  function syncInputState() {
    const { length } = els.input.value;
    const isTooLong = length > MAX_WRITING_LENGTH;
    els.count.textContent = `${length} / ${MAX_WRITING_LENGTH}`;
    els.count.classList.toggle('is-error', isTooLong);
    els.btnFix.disabled = isTooLong || !els.input.value.trim();
  }

  // --- Fixing ---

  async function translateEnglish(text) {
    try {
      const data = await requestBackground(MESSAGE_TYPES.TRANSLATE_TEXT, {
        text,
        sourceLang: 'en',
        targetLang: host.getSettings().targetLang,
        forceProvider: 'free'
      });
      return data.translatedText || '';
    } catch {
      // A correction without a translation is still useful
      return '';
    }
  }

  async function buildFreeResult({ original, text, changes }) {
    const [lint, translation] = await Promise.all([
      requestBackground(MESSAGE_TYPES.LINT_WRITING, { text }),
      translateEnglish(text)
    ]);
    return { isAi: false, original, corrected: text, translation, changes, versions: [], issues: lint.issues };
  }

  function toChange(text, issue, replacement) {
    return { from: text.slice(issue.start, issue.end), to: replacement, why: issue.message };
  }

  async function fixForFree(text) {
    const lint = await requestBackground(MESSAGE_TYPES.LINT_WRITING, { text });
    if (!lint.isEnglish) return null;
    return buildFreeResult({
      original: text,
      text: applyCertainFixes(text, lint.issues),
      changes: pickCertainIssues(lint.issues).map((issue) => toChange(text, issue, issue.suggestions[0]))
    });
  }

  async function fixWithAi(text) {
    const fix = await requestBackground(MESSAGE_TYPES.FIX_SENTENCE, {
      text,
      targetLang: host.getSettings().targetLang
    });
    return { isAi: true, original: text, issues: [], ...fix };
  }

  function showResultStatus() {
    if (!result) {
      showStatus(NOT_ENGLISH_MESSAGE);
      return;
    }
    if (result.aiError) {
      showStatus(`AI failed (${result.aiError}). Showing the free check instead.`, { isError: true, onRetry: fixWriting });
      return;
    }
    showStatus('');
  }

  /** Run one request at a time: a slow old reply must never replace a newer one. */
  async function runFix(createResult) {
    const id = ++requestId;
    const isCurrent = () => id === requestId;
    closeWordCard();
    els.btnFix.disabled = true;
    showStatus('Checking…');
    try {
      const nextResult = await createResult();
      if (!isCurrent()) return;
      result = nextResult;
      renderResult();
      showResultStatus();
    } catch (err) {
      if (!isCurrent()) return;
      // The previous sentence's result must not look like the answer to this one
      result = null;
      renderResult();
      showStatus(err.message, { isError: true, onRetry: () => runFix(createResult) });
    } finally {
      if (isCurrent()) {
        syncInputState();
        saveDraft();
      }
    }
  }

  async function fixWithAiOrFree(text) {
    try {
      return await fixWithAi(text);
    } catch (err) {
      const freeResult = await fixForFree(text).catch(() => null);
      if (!freeResult) throw err;
      return { ...freeResult, aiError: err.message };
    }
  }

  function fixWriting() {
    const text = els.input.value.trim();
    if (!text || text.length > MAX_WRITING_LENGTH) return;
    const createResult = hasOwnAiKey(host.getSettings()) ? fixWithAiOrFree : fixForFree;
    runFix(() => createResult(text));
  }

  function applySuggestion(issue, suggestion) {
    const { original, corrected, changes } = result;
    runFix(() =>
      buildFreeResult({
        original,
        text: applyReplacement(corrected, issue, suggestion),
        changes: [...changes, toChange(corrected, issue, suggestion)]
      })
    );
  }

  // --- Word lookup ---

  function closeWordCard() {
    lookupId++;
    els.cardSlot.replaceChildren();
  }

  async function saveLookedUpWord(info, context) {
    try {
      const entry = buildVocabularyEntry(info, { ...context, targetLang: host.getSettings().targetLang });
      await requestBackground(MESSAGE_TYPES.SAVE_WORD, entry);
      await host.refreshVocabulary();
      return true;
    } catch {
      return false;
    }
  }

  function isWordSaved(word) {
    const { targetLang } = host.getSettings();
    const normalized = word.toLowerCase();
    return host.getVocabulary().some((item) => item.normalized === normalized && item.targetLang === targetLang);
  }

  async function openWordCard(word, wordBtn, { text, position, translation }) {
    closeWordCard();
    const id = lookupId;
    const contextSentence = getSentenceAt(text, position);
    const closeCard = () => {
      closeWordCard();
      wordBtn.focus();
    };
    const showCard = (options) => {
      const onSpeak = () => host.speakWord(word, options.info?.audioUrl);
      els.cardSlot.replaceChildren(createWordCard({ word, onSpeak, onClose: closeCard, ...options }));
    };

    showCard({ status: 'Looking up…' });
    try {
      const info = await requestBackground(MESSAGE_TYPES.LOOKUP_WORD, {
        word,
        targetLang: host.getSettings().targetLang,
        contextSentence,
        contextTranslation: contextSentence === text.trim() ? translation : ''
      });
      if (id !== lookupId) return;
      const context = { contextSentence, contextTranslation: info.contextTranslation };
      showCard({ info, isSaved: isWordSaved(word), onSave: () => saveLookedUpWord(info, context) });
    } catch (err) {
      if (id === lookupId) showCard({ status: err.message });
    }
  }

  // --- Rendering ---

  function getChangedWordFlags(original, corrected, wordCount) {
    const words = scorePronunciation(corrected, original).words;
    // Scripts without spaces are split differently there, so the positions would not line up
    return words.length === wordCount ? words.map((word) => !word.matched) : [];
  }

  function createClickableText({ text, translation, original = text }) {
    const wrap = createElement('p', 'write-text');
    const tokens = tokenizeSubtitle(text);
    const wordCount = tokens.filter((token) => token.type === 'word').length;
    const changedFlags = getChangedWordFlags(original, text, wordCount);
    let position = 0;
    let wordIndex = 0;
    for (const token of tokens) {
      const wordPosition = position;
      position += token.text.length;
      if (token.type !== 'word') {
        wrap.append(token.text);
        continue;
      }
      const btn = createButton('write-word', token.text, () =>
        openWordCard(token.text, btn, { text, position: wordPosition, translation })
      );
      btn.classList.toggle('is-changed', Boolean(changedFlags[wordIndex]));
      wordIndex++;
      wrap.append(btn);
    }
    return wrap;
  }

  function createCopyButton(text) {
    const btn = createButton('mini-btn', 'Copy', async () => {
      await navigator.clipboard.writeText(text);
      btn.textContent = '✓ Copied';
      setTimeout(() => {
        btn.textContent = 'Copy';
      }, COPIED_LABEL_MS);
    });
    return btn;
  }

  function createSectionHeader(title, copyText = '') {
    const header = createElement('div', 'write-section-header');
    header.append(createElement('h2', '', title));
    if (copyText) header.append(createCopyButton(copyText));
    return header;
  }

  function createCorrectedSection() {
    const { original, corrected, translation } = result;
    const section = createElement('section', 'write-section');
    section.append(
      createSectionHeader('Corrected', corrected),
      createClickableText({ text: corrected, translation, original })
    );
    if (translation) section.append(createElement('p', 'write-translation', translation));
    return section;
  }

  function createIssueItem(issue) {
    const item = createElement('div', 'write-item');
    const row = createElement('div', 'write-suggestions');
    row.append(createElement('strong', '', result.corrected.slice(issue.start, issue.end)));
    for (const suggestion of issue.suggestions) {
      row.append(createButton('pill', suggestion.trim() || 'Remove', () => applySuggestion(issue, suggestion)));
    }
    item.append(row, createElement('p', 'field-note', issue.message));
    return item;
  }

  function createChangeItem({ from, to, why }) {
    const item = createElement('div', 'write-item');
    const row = createElement('div', '');
    if (from.trim()) row.append(createElement('del', '', from.trim()));
    if (to.trim()) row.append(from.trim() ? ' → ' : '+ ', createElement('ins', '', to.trim()));
    item.append(row, createElement('p', 'field-note', why));
    return item;
  }

  function createVersionItem({ tone, text, translation }) {
    const item = createElement('div', 'write-item');
    item.append(createSectionHeader(TONE_LABELS[tone], text), createClickableText({ text, translation }));
    if (translation) item.append(createElement('p', 'write-translation', translation));
    return item;
  }

  function createListSection(title, items) {
    const section = createElement('section', 'write-section');
    section.append(createSectionHeader(title), ...items);
    return section;
  }

  function renderResult() {
    els.result.replaceChildren();
    if (!result) return;
    const { isAi, original, corrected, changes, versions, issues } = result;
    if (original === corrected && issues.length === 0) {
      els.result.append(createElement('p', 'write-praise', '✓ Looks good. No mistakes found.'));
    }
    els.result.append(createCorrectedSection());
    if (issues.length) els.result.append(createListSection('Please check', issues.map(createIssueItem)));
    if (changes.length) els.result.append(createListSection('Why', changes.map(createChangeItem)));
    if (versions.length) {
      els.result.append(createListSection('Other ways to say it', versions.map(createVersionItem)));
    }
    if (!isAi && !hasOwnAiKey(host.getSettings())) {
      els.result.append(createElement('p', 'field-note', ADD_KEY_MESSAGE));
    }
  }

  function initWriteTab(hostApi) {
    host = hostApi;
    els.input.addEventListener('input', () => {
      syncInputState();
      scheduleDraftSave();
    });
    els.input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      if (!els.btnFix.disabled) fixWriting();
    });
    els.btnFix.addEventListener('click', fixWriting);
    syncInputState();
    restoreDraft().catch(() => {});
  }

  globalThis.DSL_WRITE_TAB = { initWriteTab };
})();
