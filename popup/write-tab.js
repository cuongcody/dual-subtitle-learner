(() => {
  const { translate } = globalThis.DSL_LANGUAGE;
  const { MESSAGE_TYPES, STORAGE_KEYS, IELTS_BANDS, MAX_IELTS_BANDS } = globalThis.DSL_CONSTANTS;
  const { tokenizeSubtitle } = globalThis.DSL_TEXT_UTILS;
  const { scorePronunciation } = globalThis.DSL_PRACTICE_UTILS;
  const { applyReplacement, applyCertainFixes, pickCertainIssues, getSentenceAt } = globalThis.DSL_WRITING_UTILS;
  const { createWordLookup, requestBackground } = globalThis.DSL_WORD_LOOKUP;

  const MAX_WRITING_LENGTH = 1000;
  const DRAFT_SAVE_DELAY_MS = 200;
  const COPIED_LABEL_MS = 1500;
  const TONE_LABELS = { formal: 'Formal', casual: 'Casual', clearer: 'Clearer' };
  const NOT_ENGLISH_MESSAGE =
    translate("This doesn't look like English. The free checker works for English sentences only.");
  const FREE_LIMIT_MESSAGE = 'No mistakes found, but the free check can miss some grammar mistakes.';
  const FREE_ENGINE = 'free';
  const AI_ENGINES = {
    claude: { label: 'Claude', hasAccess: (settings) => settings.claudeApiKey },
    gemini: { label: 'Gemini', hasAccess: (settings) => settings.geminiApiKey },
    vps_claude: { label: 'Cloud Claude', hasAccess: () => host.isSignedIn() },
    vps_gemini: { label: 'Cloud Gemini', hasAccess: () => host.isSignedIn() }
  };

  const els = {
    input: document.getElementById('write-input'),
    engines: document.getElementById('write-engines'),
    bands: document.getElementById('write-bands'),
    count: document.getElementById('write-count'),
    btnFix: document.getElementById('btn-fix-writing'),
    status: document.getElementById('write-status'),
    result: document.getElementById('write-result'),
    cardSlot: document.getElementById('word-card-slot')
  };

  let host = null; // { getSettings, isSignedIn, saveSettings, getVocabulary, speakWord, refreshVocabulary } from popup.js
  let result = null;
  let pickedEngine = ''; // only for this popup; Settings holds the one AI used everywhere
  let requestId = 0;
  let wordLookup = null;
  let draftTimer = 0;
  const partSlots = new Map(); // part of the shown result → its element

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

  // --- Choosing who checks: the free check, or an AI the user has a key for ---

  function getAvailableEngines() {
    const settings = host.getSettings();
    return [FREE_ENGINE, ...Object.keys(AI_ENGINES).filter((engine) => AI_ENGINES[engine].hasAccess(settings))];
  }

  function getAiHint(purpose) {
    const hasAi = getAvailableEngines().length > 1;
    const hints = {
      languages: hasAi
        ? 'Choose an AI above to fix other languages.'
        : 'Set up Claude or Gemini in Settings to fix other languages.',
      versions: hasAi
        ? 'Choose an AI above for formal, casual and IELTS versions.'
        : 'Set up Claude or Gemini in Settings for formal, casual and IELTS versions.'
    };
    return translate(hints[purpose]);
  }

  /** The AI from Settings, unless another one was picked here since the popup opened. */
  function getEngine() {
    const available = getAvailableEngines();
    const candidates = [pickedEngine, host.getSettings().translationProvider];
    return candidates.find((engine) => available.includes(engine)) || FREE_ENGINE;
  }

  function renderEngines() {
    const activeEngine = getEngine();
    const buttons = getAvailableEngines().map((engine) => {
      const btn = createButton('pill', AI_ENGINES[engine]?.label || translate('Free'), () => chooseEngine(engine));
      btn.classList.toggle('is-active', engine === activeEngine);
      btn.setAttribute('aria-pressed', String(engine === activeEngine));
      return btn;
    });
    els.engines.replaceChildren(createElement('span', 'field-note', translate('Check with')), ...buttons);
    renderBands();
  }

  function renderBands() {
    els.bands.hidden = getEngine() === FREE_ENGINE;
    const chosen = host.getSettings().writingBands;
    const buttons = IELTS_BANDS.map((band) => {
      const isChosen = chosen.includes(band);
      const btn = createButton('pill', band.toFixed(1), () => toggleBand(band));
      btn.classList.toggle('is-active', isChosen);
      btn.setAttribute('aria-pressed', String(isChosen));
      btn.disabled = !isChosen && chosen.length >= MAX_IELTS_BANDS;
      return btn;
    });
    els.bands.replaceChildren(createElement('span', 'field-note', 'IELTS band'), ...buttons);
  }

  function toggleBand(band) {
    const chosen = host.getSettings().writingBands;
    const isChosen = chosen.includes(band);
    host.saveSettings({ writingBands: isChosen ? chosen.filter((other) => other !== band) : [...chosen, band] });
    // The buttons were drawn again, so keep the keyboard focus on the same one
    els.bands.querySelectorAll('button')[IELTS_BANDS.indexOf(band)].focus();
  }

  function chooseEngine(engine) {
    pickedEngine = engine;
    renderEngines();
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
    // The popup closed before these arrived, and their replies went with it
    for (const part of result?.parts || []) {
      if (part.status === 'pending') Object.assign(part, { status: 'failed', error: translate('Not finished') });
    }
    syncInputState();
    renderResult();
  }

  // --- Status and input ---

  function showStatus(message, { isError = false, onRetry = null } = {}) {
    els.status.replaceChildren(message);
    els.status.classList.toggle('is-error', isError);
    els.status.hidden = !message;
    if (onRetry) els.status.append(' ', createButton('btn-secondary', translate('Try again'), onRetry));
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

  async function buildFreeResult({ original, text, changes, knownCheck = null }) {
    const [check, translation] = await Promise.all([
      knownCheck || requestBackground(MESSAGE_TYPES.CHECK_WRITING, { text }),
      translateEnglish(text)
    ]);
    return {
      engine: FREE_ENGINE,
      isOnline: check.isOnline,
      original,
      corrected: text,
      translation,
      changes,
      parts: [],
      issues: check.issues
    };
  }

  function toChange(text, issue, replacement) {
    return { from: text.slice(issue.start, issue.end), to: replacement, why: issue.message };
  }

  async function fixForFree(text) {
    const check = await requestBackground(MESSAGE_TYPES.CHECK_WRITING, { text });
    if (!check.isEnglish) return null;
    const fixedText = applyCertainFixes(text, check.issues);
    return buildFreeResult({
      original: text,
      text: fixedText,
      changes: pickCertainIssues(check.issues).map((issue) => toChange(text, issue, issue.suggestions[0])),
      knownCheck: fixedText === text ? check : null
    });
  }

  /** Load one extra part of a result, and show it only if that result is still on screen. */
  async function loadPart(owner, part) {
    part.status = 'pending';
    if (result === owner) renderPart(part);
    try {
      const { versions } = await requestBackground(MESSAGE_TYPES.FIX_SENTENCE, {
        text: owner.original,
        provider: owner.engine,
        targetLang: owner.targetLang,
        part: part.type,
        band: part.band
      });
      Object.assign(part, { status: 'ready', versions });
    } catch (err) {
      Object.assign(part, { status: 'failed', error: err.message });
    }
    if (result !== owner) return;
    renderPart(part);
    saveDraft();
  }

  async function fixWithAi(text, engine) {
    const { writingBands, targetLang } = host.getSettings();
    const bands = IELTS_BANDS.filter((band) => writingBands.includes(band));
    const parts = [...bands.map((band) => ({ type: 'band', band })), { type: 'tones' }];
    const fix = { engine, targetLang, original: text, issues: [], parts };
    parts.forEach((part) => loadPart(fix, part));
    const correction = await requestBackground(MESSAGE_TYPES.FIX_SENTENCE, { text, provider: engine, targetLang, part: 'correction' });
    return Object.assign(fix, correction);
  }

  function setSuggestionsDisabled(isDisabled) {
    for (const btn of els.result.querySelectorAll('.write-suggestions button')) btn.disabled = isDisabled;
  }

  function showResultStatus() {
    if (!result) {
      showStatus(`${translate(NOT_ENGLISH_MESSAGE)} ${getAiHint('languages')}`);
      return;
    }
    if (result.aiError) {
      showStatus(translate('AI failed ({reason}). Showing the free check instead.', { reason: translate(result.aiError) }), { isError: true, onRetry: fixWriting });
      return;
    }
    showStatus('');
  }

  /** Run one request at a time: a slow old reply must never replace a newer one. */
  async function runFix(createResult) {
    const id = ++requestId;
    const isCurrent = () => id === requestId;
    wordLookup.closeCard();
    els.btnFix.disabled = true;
    // A second fix picked now would be applied to the old text and undo the first one
    setSuggestionsDisabled(true);
    showStatus(translate('Checking…'));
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

  async function fixWithAiOrFree(text, engine) {
    try {
      return await fixWithAi(text, engine);
    } catch (err) {
      const freeResult = await fixForFree(text).catch(() => null);
      if (!freeResult) throw err;
      return { ...freeResult, aiError: err.message };
    }
  }

  function fixWriting() {
    const text = els.input.value.trim();
    if (!text || text.length > MAX_WRITING_LENGTH) return;
    const engine = getEngine();
    // The popup can close before the reply: never leave the old result saved under the new text
    result = null;
    renderResult();
    saveDraft();
    runFix(() => (engine === FREE_ENGINE ? fixForFree(text) : fixWithAiOrFree(text, engine)));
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

  function openWordCard(word, wordBtn, { text, position, translation }) {
    const contextSentence = getSentenceAt(text, position);
    wordLookup.openCard(word, {
      onClosed: () => wordBtn.focus(),
      contextSentence,
      contextTranslation: contextSentence === text.trim() ? translation : ''
    });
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
    let wordGroup = null;
    for (const token of tokens) {
      const wordPosition = position;
      position += token.text.length;
      if (token.type !== 'word') {
        // Browsers may break the line after a button, leaving "." alone on the next one
        const attached = wordGroup ? token.text.match(/^\S*/)[0] : '';
        wordGroup?.append(attached);
        wrap.append(token.text.slice(attached.length));
        wordGroup = null;
        continue;
      }
      const btn = createButton('write-word', token.text, () =>
        openWordCard(token.text, btn, { text, position: wordPosition, translation })
      );
      btn.classList.toggle('is-changed', Boolean(changedFlags[wordIndex]));
      wordIndex++;
      wordGroup = createElement('span', 'write-word-group');
      wordGroup.append(btn);
      wrap.append(wordGroup);
    }
    return wrap;
  }

  function createCopyButton(text) {
    const btn = createButton('mini-btn', translate('Copy'), async () => {
      await navigator.clipboard.writeText(text);
      btn.textContent = translate('✓ Copied');
      setTimeout(() => {
        btn.textContent = translate('Copy');
      }, COPIED_LABEL_MS);
    });
    return btn;
  }

  function editText(text) {
    els.input.value = text;
    syncInputState();
    saveDraft();
    els.input.focus();
    els.input.scrollIntoView({ block: 'center' });
  }

  function createSectionHeader(title, text = '') {
    const header = createElement('div', 'write-section-header');
    header.append(createElement('h2', '', title));
    if (!text) return header;
    const actions = createElement('div', 'write-header-actions');
    const editBtn = createButton('mini-btn', translate('Edit'), () => editText(text));
    editBtn.title = translate('Put this in the text box to change it');
    actions.append(editBtn, createCopyButton(text));
    header.append(actions);
    return header;
  }

  function createCorrectedSection() {
    const { original, corrected, translation, issues } = result;
    const title = issues.length ? translate('Almost there: choose the fixes below') : translate('Corrected');
    const section = createElement('section', 'write-section');
    section.append(
      createSectionHeader(title, corrected),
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
      row.append(createButton('pill', suggestion.trim() || translate('Remove'), () => applySuggestion(issue, suggestion)));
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

  function createVersionItem({ title, text, translation, notes = [] }) {
    const item = createElement('div', 'write-item');
    item.append(createSectionHeader(title, text), createClickableText({ text, translation }));
    if (translation) item.append(createElement('p', 'write-translation', translation));
    item.append(...notes.map((note) => createElement('p', 'field-note', `• ${note}`)));
    return item;
  }

  function createListSection(title, items) {
    const section = createElement('section', 'write-section');
    section.append(createSectionHeader(title), ...items);
    return section;
  }

  function createPartItems(part) {
    const title = part.type === 'band' ? translate('Band {band}', { band: part.band.toFixed(1) }) : '';
    if (part.status === 'ready') {
      return part.versions.map((version) => createVersionItem({ title: title || translate(TONE_LABELS[version.tone] ?? ''), ...version }));
    }
    const item = createElement('div', 'write-item');
    if (title) item.append(createSectionHeader(title));
    if (part.status === 'pending') {
      item.append(createElement('p', 'field-note', translate('Writing…')));
      return [item];
    }
    const owner = result;
    const note = createElement('p', 'field-note is-error', `${part.error}. `.replace('.. ', '. '));
    note.append(createButton('btn-secondary', translate('Try again'), () => loadPart(owner, part)));
    item.append(note);
    return [item];
  }

  /** Redraw one part only, so the text being read or clicked above it stays in place. */
  function renderPart(part) {
    partSlots.get(part)?.replaceChildren(...createPartItems(part));
  }

  function createPartSlots(parts) {
    return parts.map((part) => {
      const slot = createElement('div', 'write-part');
      partSlots.set(part, slot);
      renderPart(part);
      return slot;
    });
  }

  function renderResult() {
    els.result.replaceChildren();
    partSlots.clear();
    if (!result) return;
    const { engine, original, corrected, changes, issues, parts } = result;
    const isAi = Object.hasOwn(AI_ENGINES, engine);
    if (original === corrected && issues.length === 0) {
      els.result.append(createElement('p', 'write-praise', isAi ? translate('✓ Looks good. No mistakes found.') : translate(FREE_LIMIT_MESSAGE)));
    }
    els.result.append(createCorrectedSection());
    if (issues.length) els.result.append(createListSection(translate('Please check'), issues.map(createIssueItem)));
    if (changes.length) els.result.append(createListSection(translate('Why'), changes.map(createChangeItem)));
    const bandParts = parts.filter((part) => part.type === 'band');
    if (bandParts.length) {
      const note = createElement('p', 'field-note', translate('Written by AI to match each band. Not an official IELTS score.'));
      els.result.append(createListSection(translate('IELTS versions'), [...createPartSlots(bandParts), note]));
    }
    const toneParts = parts.filter((part) => part.type === 'tones');
    if (toneParts.length) els.result.append(createListSection(translate('Other ways to say it'), createPartSlots(toneParts)));
    els.result.append(createElement('p', 'field-note', getCheckedByText(result)));
  }

  function getCheckedByText({ engine, isOnline }) {
    if (AI_ENGINES[engine]) return translate('Checked by {name}.', { name: AI_ENGINES[engine].label });
    const checkedBy = isOnline
      ? translate('Checked by LanguageTool and the offline checker.')
      : translate('Checked by the offline checker only. LanguageTool was not reachable.');
    return `${checkedBy} ${getAiHint('versions')}`;
  }

  function initWriteTab(hostApi) {
    host = hostApi;
    wordLookup = createWordLookup(els.cardSlot, host);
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
    window.addEventListener('pagehide', saveDraft);
    renderEngines();
    syncInputState();
    restoreDraft().catch(() => {});
  }

  function followSettingsEngine() {
    pickedEngine = '';
    renderEngines();
  }

  globalThis.DSL_WRITE_TAB = { initWriteTab, renderEngines, followSettingsEngine };
})();
