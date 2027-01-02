(() => {
  const { translate } = globalThis.DSL_LANGUAGE;
  const MAX_DICT_ENTRIES = 3;
  const CARD_STYLES = `
    :host {
      all: initial;
      display: block;
      color-scheme: light dark;
      --page: #1a1a20; --ink: #fffdf5; --dim: #bdbdc8; --edge: #55555f; --soft: #33333c;
      --tint: #1d3b2a; --accent: #45cb7c; --accent-ink: #10231a;
    }
    @supports (color: light-dark(white, black)) {
      :host {
        --page: light-dark(#fffdf5, #1a1a20);
        --ink: light-dark(#2b2b33, #fffdf5);
        --dim: light-dark(#5c5c68, #bdbdc8);
        --edge: light-dark(#cfcbbd, #55555f);
        --soft: light-dark(#f4f0e2, #33333c);
        --tint: light-dark(#dff2e4, #1d3b2a);
        --accent: light-dark(#13773a, #45cb7c);
        --accent-ink: light-dark(#ffffff, #10231a);
      }
    }
    :host([data-theme='light']) { color-scheme: light; }
    :host([data-theme='dark']) { color-scheme: dark; }
    .card {
      box-sizing: border-box;
      max-height: 300px;
      overflow-y: auto;
      padding: 12px 14px;
      border: 1px solid var(--edge);
      border-radius: 12px;
      background: var(--page);
      box-shadow: 0 12px 32px rgb(0 0 0 / 35%);
      color: var(--ink);
      font: 13.5px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      text-align: left;
    }
    .header { display: flex; align-items: center; gap: 6px; }
    .title { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .word { font-size: 16px; font-weight: 700; }
    .phonetic { margin-left: 6px; color: var(--dim); }
    .meaning { margin-top: 6px; font-size: 15px; font-weight: 600; color: var(--accent); }
    .entry, .status { margin-top: 6px; }
    .status { color: var(--dim); }
    .stress { margin-top: 4px; font-size: 14.5px; }
    .stress-on { color: var(--accent); font-weight: 700; }
    .stress-label, .stress-note { color: var(--dim); font-size: 12px; }
    .part-of-speech {
      margin-right: 6px;
      padding: 1px 6px;
      border-radius: 5px;
      background: var(--tint);
      color: var(--accent);
      font-size: 11.5px;
    }
    button {
      border: 1px solid var(--edge);
      border-radius: 8px;
      background: var(--soft);
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .icon-btn { width: 30px; height: 30px; padding: 0; }
    .save-btn {
      width: 100%;
      margin-top: 10px;
      padding: 8px;
      border-color: transparent;
      background: var(--accent);
      color: var(--accent-ink);
      font-weight: 700;
    }
    .save-btn:disabled { background: var(--soft); color: var(--accent); cursor: default; }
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
      row.append(createTextElement('span', 'part-of-speech', translate(entry.partOfSpeech)));
    }
    row.append(entry.terms.join(', '));
    return row;
  }

  function createSaveButton(word, isSaved, onSave) {
    const btn = createButton('save-btn', translate('+ Save to vocabulary'), translate('Save {word} to vocabulary', { word }), async () => {
      btn.disabled = true;
      btn.textContent = translate('Saving…');
      if (await onSave()) {
        showSaved();
        return;
      }
      btn.disabled = false;
      btn.textContent = translate('Could not save. Try again');
    });
    const showSaved = () => {
      btn.disabled = true;
      btn.textContent = translate('✓ Saved');
      btn.setAttribute('aria-label', translate('{word} is saved', { word }));
    };
    if (isSaved) showSaved();
    return btn;
  }

  /**
   * Dictionary card in its own shadow root, so it looks the same in the popup and on any website.
   * Pass `status` instead of `info` while loading or after an error.
   */
  function createWordCard({ word, info = null, status = '', isSaved = false, theme = 'auto', onSave, onSpeak, onClose }) {
    const host = document.createElement('div');
    host.dataset.theme = theme;
    const styleEl = document.createElement('style');
    styleEl.textContent = CARD_STYLES;

    const card = document.createElement('div');
    card.className = 'card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', translate('Meaning of {word}', { word }));

    const title = document.createElement('div');
    title.className = 'title';
    title.append(createTextElement('span', 'word', word));
    if (info?.phonetic) title.append(createTextElement('span', 'phonetic', info.phonetic));

    const header = document.createElement('div');
    header.className = 'header';
    header.append(
      title,
      createButton('icon-btn', '🔊', translate('Pronounce {word}', { word }), onSpeak),
      createButton('icon-btn', '×', translate('Close'), onClose)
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
    const { partOfSpeech, definition } = globalThis.DSL_WORD_MEANINGS.pickDefinition(info);
    return {
      word: info.word,
      phonetic: info.phonetic,
      audioUrl: info.audioUrl,
      partOfSpeech,
      translation: info.translation,
      definition,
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
