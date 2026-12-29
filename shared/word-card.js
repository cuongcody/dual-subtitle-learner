(() => {
  const MAX_DICT_ENTRIES = 3;
  const CARD_STYLES = `
    :host { all: initial; display: block; }
    .card {
      box-sizing: border-box;
      max-height: 300px;
      overflow-y: auto;
      padding: 12px 14px;
      border: 1px solid #334155;
      border-radius: 12px;
      background: #0f172a;
      box-shadow: 0 12px 32px rgb(0 0 0 / 35%);
      color: #f8fafc;
      font: 13.5px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      text-align: left;
    }
    .header { display: flex; align-items: center; gap: 6px; }
    .title { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .word { font-size: 16px; font-weight: 700; }
    .phonetic { margin-left: 6px; color: #94a3b8; }
    .meaning { margin-top: 6px; font-size: 15px; font-weight: 600; color: #fde047; }
    .entry, .status { margin-top: 6px; }
    .status { color: #cbd5e1; }
    .stress { margin-top: 4px; font-size: 14.5px; }
    .stress-on { color: #fde047; font-weight: 700; }
    .stress-label, .stress-note { color: #94a3b8; font-size: 12px; }
    .part-of-speech {
      margin-right: 6px;
      padding: 1px 6px;
      border-radius: 5px;
      background: #312e81;
      color: #c7d2fe;
      font-size: 11.5px;
    }
    button {
      border: 1px solid #334155;
      border-radius: 8px;
      background: #1e293b;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    button:focus-visible { outline: 2px solid #818cf8; outline-offset: 2px; }
    .icon-btn { width: 30px; height: 30px; padding: 0; }
    .save-btn {
      width: 100%;
      margin-top: 10px;
      padding: 8px;
      border-color: transparent;
      background: #818cf8;
      color: #0f172a;
      font-weight: 700;
    }
    .save-btn:disabled { background: #1e293b; color: #34d399; cursor: default; }
  `;

  function createTextElement(tagName, className, text) {
    const el = document.createElement(tagName);
    el.className = className;
    el.textContent = text;
    return el;
  }

  function createButton(className, text, label, onClick) {
    const btn = createTextElement('button', className, text);
    btn.type = 'button';
    btn.setAttribute('aria-label', label);
    btn.addEventListener('click', (event) => {
      // Only a real press counts: a website must not be able to save words for the user
      if (event.isTrusted) onClick();
    });
    return btn;
  }

  function createDictEntry(entry) {
    const row = document.createElement('div');
    row.className = 'entry';
    if (entry.partOfSpeech) {
      row.append(createTextElement('span', 'part-of-speech', entry.partOfSpeech));
    }
    row.append(entry.terms.join(', '));
    return row;
  }

  function createSaveButton(word, isSaved, onSave) {
    const btn = createButton('save-btn', '+ Save to vocabulary', `Save ${word} to vocabulary`, async () => {
      btn.disabled = true;
      btn.textContent = 'Saving…';
      if (await onSave()) {
        showSaved();
        return;
      }
      btn.disabled = false;
      btn.textContent = 'Could not save. Try again';
    });
    const showSaved = () => {
      btn.disabled = true;
      btn.textContent = '✓ Saved';
      btn.setAttribute('aria-label', `${word} is saved`);
    };
    if (isSaved) showSaved();
    return btn;
  }

  /**
   * Dictionary card in its own shadow root, so it looks the same in the popup and on any website.
   * Pass `status` instead of `info` while loading or after an error.
   */
  function createWordCard({ word, info = null, status = '', isSaved = false, onSave, onSpeak, onClose }) {
    const host = document.createElement('div');
    const styleEl = document.createElement('style');
    styleEl.textContent = CARD_STYLES;

    const card = document.createElement('div');
    card.className = 'card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', `Meaning of ${word}`);

    const title = document.createElement('div');
    title.className = 'title';
    title.append(createTextElement('span', 'word', word));
    if (info?.phonetic) title.append(createTextElement('span', 'phonetic', info.phonetic));

    const header = document.createElement('div');
    header.className = 'header';
    header.append(
      title,
      createButton('icon-btn', '🔊', `Pronounce ${word}`, onSpeak),
      createButton('icon-btn', '×', 'Close', onClose)
    );
    card.append(header);

    // Missing when the page loaded before an update added the file
    const stressEl = info && globalThis.DSL_WORD_STRESS?.createStressElement(word, info.phonetic);
    if (stressEl) card.append(stressEl);

    if (status) card.append(createTextElement('div', 'status', status));
    if (info) {
      if (info.translation) card.append(createTextElement('div', 'meaning', info.translation));
      card.append(...(info.dictEntries || []).slice(0, MAX_DICT_ENTRIES).map(createDictEntry));
      card.append(createSaveButton(word, isSaved, onSave));
    }

    host.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    });
    host.attachShadow({ mode: 'closed' }).append(styleEl, card);
    return host;
  }

  /** Turn a LOOKUP_WORD reply into a SAVE_WORD payload. */
  function buildVocabularyEntry(info, { targetLang, contextSentence = '', contextTranslation = '' }) {
    const definition = info.definitions?.[0];
    return {
      word: info.word,
      phonetic: info.phonetic,
      audioUrl: info.audioUrl,
      partOfSpeech: definition?.partOfSpeech || info.dictEntries?.[0]?.partOfSpeech || '',
      translation: info.translation,
      definition: definition?.definition || '',
      contextSentence,
      contextTranslation,
      targetLang
    };
  }

  const api = { createWordCard, buildVocabularyEntry };

  if (typeof globalThis !== 'undefined') {
    globalThis.DSL_WORD_CARD = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
