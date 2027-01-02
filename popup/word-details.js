(() => {
  const { MESSAGE_TYPES } = globalThis.DSL_CONSTANTS;
  const { translate } = globalThis.DSL_LANGUAGE;
  const { requestBackground } = globalThis.DSL_WORD_LOOKUP;
  const { createStressElement } = globalThis.DSL_WORD_STRESS;
  const MAX_DICT_ENTRIES = 3;

  function createElement(tag, className = '', text = '') {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function createTaggedRow(partOfSpeech, text) {
    const row = createElement('div', 'word-details-row');
    if (partOfSpeech) row.append(createElement('span', 'word-details-tag', translate(partOfSpeech)));
    row.append(text);
    return row;
  }

  function createAiBox(...texts) {
    const box = createElement('div', 'word-details-ai');
    box.append(...texts.filter(Boolean).map((text) => createElement('div', '', text)));
    return box;
  }

  function createGrammarBox({ structure, explanation, points = [] }) {
    const box = createAiBox(structure, explanation);
    if (points.length) {
      const list = createElement('ul');
      list.append(...points.map((point) => createElement('li', '', point)));
      box.append(list);
    }
    return box;
  }

  function createGrammarButton(item) {
    const wrap = createElement('div');
    const btn = createElement('button', 'btn-secondary', translate('Explain grammar'));
    const note = createElement('p', 'field-note is-error');
    btn.type = 'button';
    note.setAttribute('role', 'alert');
    note.hidden = true;
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      btn.textContent = translate('Explaining…');
      note.hidden = true;
      try {
        const answer = await requestBackground(MESSAGE_TYPES.EXPLAIN_GRAMMAR, {
          sentence: item.contextSentence,
          targetLang: item.targetLang,
          videoTitle: item.videoTitle
        });
        wrap.replaceChildren(createGrammarBox(answer));
      } catch (err) {
        btn.disabled = false;
        btn.textContent = translate('Explain grammar');
        note.textContent = err.message;
        note.hidden = false;
      }
    });
    wrap.append(btn, note);
    return wrap;
  }

  /** What the word card on YouTube also shows about a word: its stress, other meanings, use in the sentence and grammar. */
  function createWordDetails(item, { isAiReady }) {
    const details = createElement('div', 'word-details');
    const stressEl = createStressElement(item.word, item.phonetic);
    if (stressEl) details.append(stressEl);
    if (item.definition) details.append(createTaggedRow(item.partOfSpeech, item.definition));

    const contextSlot = createElement('div');
    const meaningsSlot = createElement('div');
    details.append(contextSlot, meaningsSlot);
    if (isAiReady && item.contextSentence) details.append(createGrammarButton(item));

    const request = {
      word: item.word,
      targetLang: item.targetLang,
      contextSentence: item.contextSentence || '',
      contextTranslation: item.contextTranslation || '',
      videoTitle: item.videoTitle || ''
    };
    loadMeanings(meaningsSlot, request);
    if (isAiReady && item.contextSentence) loadContext(contextSlot, request);
    return details;
  }

  async function loadMeanings(slot, request) {
    const status = createElement('p', 'field-note', translate('Looking up other meanings…'));
    status.setAttribute('role', 'status');
    slot.append(status);
    try {
      const { dictEntries = [] } = await requestBackground(MESSAGE_TYPES.LOOKUP_WORD, { ...request, isAiSkipped: true });
      const rows = dictEntries
        .slice(0, MAX_DICT_ENTRIES)
        .map(({ partOfSpeech, terms }) => createTaggedRow(partOfSpeech, terms.join(', ')));
      if (rows.length) {
        slot.replaceChildren(...rows);
        return;
      }
      status.textContent = translate('No other meanings were found.');
    } catch (err) {
      status.textContent = err.message;
    }
  }

  async function loadContext(slot, request) {
    const status = createElement('p', 'field-note', translate('Checking the meaning in this sentence…'));
    status.setAttribute('role', 'status');
    slot.append(status);
    // Only an extra: without an answer the saved meaning is still there
    const context = await requestBackground(MESSAGE_TYPES.LOOKUP_WORD_CONTEXT, request).catch(() => null);
    const hasContext = Boolean(context?.phrase || context?.nuance);
    slot.replaceChildren(...(hasContext ? [createAiBox(context.phrase, context.nuance)] : []));
  }

  globalThis.DSL_WORD_DETAILS = { createWordDetails };
})();
