(() => {
  const { MESSAGE_TYPES } = globalThis.DSL_CONSTANTS;
  const { translate } = globalThis.DSL_LANGUAGE;
  const { tokenizeSubtitle, MAX_GROUP_WORDS } = globalThis.DSL_TEXT_UTILS;
  const { requestBackground, isWordSaved } = globalThis.DSL_WORD_LOOKUP;
  const { buildMeaningEntry } = globalThis.DSL_WORD_MEANINGS;

  function createElement(tag, className = '', text = '') {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function createButton(className, text, onClick) {
    const btn = createElement('button', className, text);
    btn.type = 'button';
    btn.addEventListener('click', onClick);
    return btn;
  }

  /** "Add a word" on the Words tab. `host` comes from popup.js. */
  function createAddWord(els, host) {
    let requestId = 0;
    let filledSentence = '';

    const getWord = () => els.word.value.replace(/\s+/g, ' ').trim();
    const getSentence = () => els.sentence.value.replace(/\s+/g, ' ').trim();

    function findSavedWord(word) {
      const { targetLang } = host.getSettings();
      return host.getVocabulary().find((item) => item.normalized === word.toLowerCase() && item.targetLang === targetLang);
    }

    function clearResult() {
      requestId++;
      els.result.replaceChildren();
    }

    function showNote(text, isError = false) {
      const note = createElement('p', isError ? 'field-note is-error' : 'field-note', text);
      note.setAttribute('role', isError ? 'alert' : 'status');
      els.result.append(note);
    }

    function createSentenceWords(sentence) {
      const wrap = createElement('p', 'write-text sentence-words');
      const words = [];
      let start = -1;
      let end = -1;
      const markGroup = () => {
        const [from, to] = [Math.min(start, end), Math.max(start, end)];
        words.forEach((btn, index) => btn.classList.toggle('is-picked', start >= 0 && index >= from && index <= to));
      };
      const lookUpGroup = (from, to) => {
        const first = words[Math.min(from, to)];
        const last = words[Math.max(from, to)];
        els.word.value = sentence.slice(Number(first.dataset.start), Number(last.dataset.end));
        lookUp();
      };
      let position = 0;
      for (const token of tokenizeSubtitle(sentence)) {
        if (token.type === 'word') {
          const index = words.length;
          // A mouse or finger ends with pointerup below; this is for the keyboard
          const btn = createButton('write-word', token.text, (event) => event.detail === 0 && lookUpGroup(index, index));
          btn.dataset.index = String(index);
          btn.dataset.start = String(position);
          btn.dataset.end = String(position + token.text.length);
          words.push(btn);
          wrap.append(btn);
        } else {
          wrap.append(token.text);
        }
        position += token.text.length;
      }
      wrap.addEventListener('pointerdown', (event) => {
        const btn = event.target.closest('.write-word');
        if (!btn || event.button !== 0) return;
        start = end = Number(btn.dataset.index);
        // Without this the browser would select the text instead
        event.preventDefault();
        wrap.setPointerCapture(event.pointerId);
        markGroup();
      });
      wrap.addEventListener('pointermove', (event) => {
        const btn = start >= 0 && document.elementFromPoint(event.clientX, event.clientY)?.closest('.sentence-words .write-word');
        if (!btn) return;
        const index = Number(btn.dataset.index);
        end = start + Math.max(1 - MAX_GROUP_WORDS, Math.min(MAX_GROUP_WORDS - 1, index - start));
        markGroup();
      });
      wrap.addEventListener('pointerup', () => {
        if (start >= 0) lookUpGroup(start, end);
        start = -1;
      });
      wrap.addEventListener('pointercancel', () => {
        start = -1;
        markGroup();
      });
      return wrap;
    }

    function createMeaning(meaning, index, isChoice) {
      const row = createElement(isChoice ? 'label' : 'div', 'meaning-option');
      if (isChoice) {
        const radio = createElement('input');
        radio.type = 'radio';
        radio.name = 'new-word-meaning';
        radio.value = String(index);
        radio.checked = index === 0;
        row.append(radio);
      }
      const text = createElement('div', 'meaning-text');
      const head = createElement('div', 'vocab-meaning', meaning.meaning);
      if (meaning.partOfSpeech) head.append(' ', createElement('span', 'part-of-speech', translate(meaning.partOfSpeech)));
      text.append(head);
      if (meaning.explanation) text.append(createElement('div', '', meaning.explanation));
      if (meaning.example) text.append(createElement('div', 'meaning-example', `“${meaning.example}”`));
      if (meaning.exampleMeaning) text.append(createElement('div', 'field-note', meaning.exampleMeaning));
      if (meaning.usedWith.length) text.append(createElement('div', 'field-note', translate('Often used with: {words}', { words: meaning.usedWith.join(', ') })));
      row.append(text);
      return row;
    }

    function createHeading({ word, phonetic, audioUrl }) {
      const heading = createElement('div', 'vocab-card-top');
      const name = createElement('div', 'vocab-word-wrap');
      name.append(createElement('span', 'vocab-word', word));
      if (phonetic) name.append(createElement('span', 'vocab-phonetic', phonetic));
      const speakBtn = createButton('mini-btn', '🔊', () => host.speakWord(word, audioUrl));
      speakBtn.setAttribute('aria-label', `Pronounce: ${word}`);
      const actions = createElement('div', 'vocab-actions');
      actions.append(speakBtn);
      heading.append(name, actions);
      return heading;
    }

    function createSaveButton(found, targetLang, list) {
      const isReplacement = isWordSaved(host.getVocabulary(), found.word, targetLang);
      const label = isReplacement ? translate('Replace the saved meaning') : translate('+ Save to vocabulary');
      const btn = createButton('btn-primary full-width', label, async () => {
        const picked = list.querySelector('input[name="new-word-meaning"]:checked');
        const entry = buildMeaningEntry(found, found.meanings[Number(picked?.value || 0)], targetLang);
        btn.disabled = true;
        btn.textContent = translate('Saving…');
        try {
          await requestBackground(MESSAGE_TYPES.SAVE_WORD, { ...entry, isReplacement });
          btn.textContent = translate('✓ Saved');
          await host.refreshVocabulary();
        } catch {
          btn.disabled = false;
          btn.textContent = translate('Could not save. Try again');
        }
      });
      // Another choice can still be saved
      list.addEventListener('change', () => {
        if (btn.textContent !== translate('✓ Saved')) return;
        btn.disabled = false;
        btn.textContent = translate('Replace the saved meaning');
      });
      return btn;
    }

    function showMeanings(found, targetLang) {
      const hasChoice = found.meanings.length > 1;
      if (found.sentence) {
        els.result.append(createSentenceWords(found.sentence));
        if (found.sentenceMeaning) els.result.append(createElement('p', 'write-translation', found.sentenceMeaning));
      }
      if (found.aiError) showNote(translate('{reason}. These are dictionary meanings.', { reason: translate(found.aiError).replace(/\.$/, '') }));
      else if (!found.isAi) showNote(translate('For the meaning in your sentence and more details, choose Gemini or Claude under Settings, AI & translation.'));
      if (found.isSentenceUnused) showNote(translate('“{word}” is not in your sentence, so these are its usual meanings.', { word: found.word }));
      const card = createElement('section', 'vocab-card');
      card.setAttribute('aria-label', translate('Meanings of {word}', { word: found.word }));
      const list = createElement('div', 'meaning-list');
      list.setAttribute('role', hasChoice ? 'radiogroup' : 'group');
      list.setAttribute('aria-label', hasChoice ? translate('Choose the meaning to save') : translate('Meaning'));
      list.append(...found.meanings.map((meaning, index) => createMeaning(meaning, index, hasChoice)));
      card.append(createHeading(found), list, createSaveButton(found, targetLang, list));
      els.result.append(card);
    }

    function showSentence({ sentence, sentenceMeaning }) {
      els.result.append(createSentenceWords(sentence), createElement('p', 'write-translation', sentenceMeaning));
      showNote(translate('Press a word to look it up, or drag over several.'));
    }

    async function lookUp() {
      const word = getWord();
      const sentence = getSentence();
      const { targetLang } = host.getSettings();
      clearResult();
      if (!word && !sentence) {
        showNote(translate('Write a word or a sentence first.'), true);
        els.word.focus();
        return;
      }
      const id = requestId;
      showNote(translate('Looking up…'));
      try {
        const found = await requestBackground(MESSAGE_TYPES.LOOKUP_MEANINGS, { word, sentence, targetLang });
        if (id !== requestId) return;
        els.result.replaceChildren();
        if (found.word) showMeanings(found, targetLang);
        else showSentence(found);
      } catch (err) {
        if (id !== requestId) return;
        els.result.replaceChildren();
        showNote(err.message, true);
      }
    }

    /** A saved word brings its sentence, so a new meaning fits the place it came from. */
    function fillSavedSentence() {
      if (getSentence() && getSentence() !== filledSentence) return;
      useSavedSentence();
    }

    function useSavedSentence() {
      filledSentence = findSavedWord(getWord())?.contextSentence?.replace(/\s+/g, ' ').trim().slice(0, els.sentence.maxLength) || '';
      els.sentence.value = filledSentence;
    }

    function open(word) {
      els.panel.open = true;
      els.word.value = word;
      useSavedSentence();
      lookUp();
      els.panel.scrollIntoView({ block: 'nearest' });
    }

    els.word.addEventListener('input', clearResult);
    els.word.addEventListener('change', fillSavedSentence);
    els.sentence.addEventListener('input', clearResult);
    els.form.addEventListener('submit', (event) => {
      event.preventDefault();
      lookUp();
    });
    els.sentence.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
      event.preventDefault();
      lookUp();
    });

    return { open, close: clearResult };
  }

  globalThis.DSL_ADD_WORD = { createAddWord };
})();
