(() => {
  const { MESSAGE_TYPES } = globalThis.DSL_CONSTANTS;
  const { translate } = globalThis.DSL_LANGUAGE;
  const { createWordCard, buildVocabularyEntry } = globalThis.DSL_WORD_CARD;

  async function requestBackground(type, payload) {
    const res = await chrome.runtime.sendMessage({ type, payload });
    if (!res?.ok) throw new Error(translate(res?.error || 'Something went wrong. Try again.'));
    return res.data;
  }

  function isWordSaved(vocabulary, word, targetLang) {
    const normalized = word.toLowerCase();
    return vocabulary.some((item) => item.normalized === normalized && item.targetLang === targetLang);
  }

  /** Looks words up and shows them in `slot`, one card at a time. `host` comes from popup.js. */
  function createWordLookup(slot, host) {
    let lookupId = 0;

    function closeCard() {
      lookupId++;
      slot.replaceChildren();
    }

    async function saveWord(info, context) {
      try {
        const entry = buildVocabularyEntry(info, context);
        await requestBackground(MESSAGE_TYPES.SAVE_WORD, entry);
        await host.refreshVocabulary();
        return true;
      } catch {
        return false;
      }
    }

    async function openCard(word, { onClosed, contextSentence = '', contextTranslation = '' }) {
      closeCard();
      const id = lookupId;
      const { targetLang } = host.getSettings();
      const onClose = () => {
        closeCard();
        onClosed();
      };
      const showCard = (options) => {
        const onSpeak = () => host.speakWord(word, options.info?.audioUrl);
        slot.replaceChildren(createWordCard({ word, theme: host.getSettings().theme, onSpeak, onClose, ...options }));
      };

      showCard({ status: translate('Looking up…') });
      try {
        const info = await requestBackground(MESSAGE_TYPES.LOOKUP_WORD, {
          word,
          targetLang,
          contextSentence,
          contextTranslation
        });
        if (id !== lookupId) return;
        const context = { targetLang, contextSentence, contextTranslation: info.contextTranslation };
        const isSaved = isWordSaved(host.getVocabulary(), word, targetLang);
        showCard({ info, isSaved, onSave: () => saveWord(info, context) });
      } catch (err) {
        if (id === lookupId) showCard({ status: err.message });
      }
    }

    return { openCard, closeCard };
  }

  globalThis.DSL_WORD_LOOKUP = { createWordLookup, isWordSaved, requestBackground };
})();
