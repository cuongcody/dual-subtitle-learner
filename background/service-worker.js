const DEFAULT_SETTINGS = {
  enabled: true,
  sourceLang: 'auto',
  targetLang: 'vi',
  fontSize: 'medium',
  autoPauseOnLookup: true,
  hideNativeCaptions: true,
  showTranslation: true
};

const STORAGE_KEYS = {
  SETTINGS: 'dsl_settings',
  VOCABULARY: 'dsl_vocabulary'
};

const MESSAGE_TYPES = {
  TRANSLATE_TEXT: 'DSL_TRANSLATE_TEXT',
  LOOKUP_WORD: 'DSL_LOOKUP_WORD',
  SAVE_WORD: 'DSL_SAVE_WORD',
  REMOVE_WORD: 'DSL_REMOVE_WORD',
  GET_VOCABULARY: 'DSL_GET_VOCABULARY',
  SETTINGS_UPDATED: 'DSL_SETTINGS_UPDATED'
};

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const existing = await chrome.storage.local.get([
      STORAGE_KEYS.SETTINGS,
      STORAGE_KEYS.VOCABULARY
    ]);
    const updates = {};
    if (!existing[STORAGE_KEYS.SETTINGS]) {
      updates[STORAGE_KEYS.SETTINGS] = { ...DEFAULT_SETTINGS };
    }
    if (!Array.isArray(existing[STORAGE_KEYS.VOCABULARY])) {
      updates[STORAGE_KEYS.VOCABULARY] = [];
    }
    if (Object.keys(updates).length > 0) {
      await chrome.storage.local.set(updates);
    }
  } catch (err) {
    console.error('[DSL] onInstalled init failed:', err);
  }
});

/**
 * Translate text using the free Google Translate endpoint (no API key required).
 */
async function translateText(text, sourceLang = 'auto', targetLang = 'vi') {
  const cleanText = String(text || '').trim();
  if (!cleanText) {
    return { translatedText: '', detectedLang: sourceLang };
  }

  const url = new URL('https://translate.googleapis.com/translate_a/single');
  url.searchParams.set('client', 'gtx');
  url.searchParams.set('sl', sourceLang || 'auto');
  url.searchParams.set('tl', targetLang || 'vi');
  url.searchParams.set('dt', 't');
  url.searchParams.set('q', cleanText);

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error(`Translation HTTP ${response.status}`);
  }

  const data = await response.json();
  const translatedText = Array.isArray(data?.[0])
    ? data[0]
        .map((segment) => (Array.isArray(segment) && typeof segment[0] === 'string' ? segment[0] : ''))
        .join('')
        .trim()
    : '';
  const detectedLang = typeof data?.[2] === 'string' ? data[2] : sourceLang;

  return { translatedText, detectedLang };
}

/**
 * Fetch word translation + part-of-speech meanings from Google Translate.
 */
async function fetchWordTranslation(word, sourceLang = 'auto', targetLang = 'vi') {
  const url = new URL('https://translate.googleapis.com/translate_a/single');
  url.searchParams.set('client', 'gtx');
  url.searchParams.set('sl', sourceLang || 'auto');
  url.searchParams.set('tl', targetLang || 'vi');
  url.searchParams.append('dt', 't');
  url.searchParams.append('dt', 'bd');
  url.searchParams.append('dt', 'rm');
  url.searchParams.set('q', word);

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error(`Word translate HTTP ${response.status}`);
  }

  const data = await response.json();
  const primaryTranslation = Array.isArray(data?.[0])
    ? data[0]
        .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
        .join('')
        .trim()
    : '';

  const detectedLang = typeof data?.[2] === 'string' ? data[2] : sourceLang;

  const dictEntries = [];
  if (Array.isArray(data?.[1])) {
    for (const group of data[1]) {
      const pos = typeof group?.[0] === 'string' ? group[0] : '';
      const terms = Array.isArray(group?.[1]) ? group[1].slice(0, 6) : [];
      if (terms.length > 0) {
        dictEntries.push({ partOfSpeech: pos, terms });
      }
    }
  }

  return { primaryTranslation, detectedLang, dictEntries };
}

/**
 * Fetch English IPA phonetic, audio URL, and definitions from Free Dictionary API.
 */
async function fetchEnglishDictionary(word) {
  const cleanWord = String(word || '').trim().toLowerCase();
  if (!cleanWord || !/^[a-z][a-z'-]*$/i.test(cleanWord)) {
    return null;
  }

  try {
    const response = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleanWord)}`
    );
    if (!response.ok) return null;

    const entries = await response.json();
    const entry = Array.isArray(entries) ? entries[0] : null;
    if (!entry) return null;

    let phonetic = entry.phonetic || '';
    let audioUrl = '';

    if (Array.isArray(entry.phonetics)) {
      for (const item of entry.phonetics) {
        if (!phonetic && item.text) phonetic = item.text;
        if (!audioUrl && item.audio) {
          audioUrl = item.audio.startsWith('//') ? `https:${item.audio}` : item.audio;
        }
      }
    }

    const definitions = [];
    if (Array.isArray(entry.meanings)) {
      for (const meaning of entry.meanings.slice(0, 3)) {
        const firstDef = Array.isArray(meaning.definitions) ? meaning.definitions[0] : null;
        if (firstDef?.definition) {
          definitions.push({
            partOfSpeech: meaning.partOfSpeech || '',
            definition: firstDef.definition,
            example: firstDef.example || ''
          });
        }
      }
    }

    return { phonetic, audioUrl, definitions };
  } catch {
    return null;
  }
}

/**
 * Look up a clicked word with translation, dictionary info, and sentence context.
 */
async function lookupWord({ word, sourceLang = 'auto', targetLang = 'vi', contextSentence = '', contextTranslation = '' }) {
  const cleanWord = String(word || '').trim();
  if (!cleanWord) {
    throw new Error('Empty word');
  }

  const shouldQueryEnglishDict = sourceLang === 'auto' || sourceLang === 'en';
  const [translateResult, englishDict, sentenceResult] = await Promise.all([
    fetchWordTranslation(cleanWord, sourceLang, targetLang),
    shouldQueryEnglishDict ? fetchEnglishDictionary(cleanWord) : Promise.resolve(null),
    contextSentence && !contextTranslation
      ? translateText(contextSentence, sourceLang, targetLang).catch(() => ({ translatedText: '' }))
      : Promise.resolve({ translatedText: contextTranslation })
  ]);

  return {
    word: cleanWord,
    translation: translateResult.primaryTranslation,
    detectedLang: translateResult.detectedLang,
    dictEntries: translateResult.dictEntries,
    phonetic: englishDict?.phonetic || '',
    audioUrl: englishDict?.audioUrl || '',
    definitions: englishDict?.definitions || [],
    contextSentence,
    contextTranslation: sentenceResult.translatedText || contextTranslation || ''
  };
}

async function getVocabulary() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.VOCABULARY);
  return Array.isArray(data[STORAGE_KEYS.VOCABULARY]) ? data[STORAGE_KEYS.VOCABULARY] : [];
}

async function saveWord(entry) {
  const list = await getVocabulary();
  const normalized = String(entry.word || '').trim().toLowerCase();
  if (!normalized) {
    throw new Error('Word is required');
  }

  const targetLang = entry.targetLang || 'vi';
  const existingIndex = list.findIndex(
    (item) => item.normalized === normalized && item.targetLang === targetLang
  );

  const record = {
    id: existingIndex >= 0 ? list[existingIndex].id : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    word: String(entry.word).trim(),
    normalized,
    phonetic: entry.phonetic || '',
    audioUrl: entry.audioUrl || '',
    partOfSpeech: entry.partOfSpeech || '',
    translation: entry.translation || '',
    definition: entry.definition || '',
    contextSentence: entry.contextSentence || '',
    contextTranslation: entry.contextTranslation || '',
    videoTitle: entry.videoTitle || '',
    videoId: entry.videoId || '',
    timestamp: Number.isFinite(Number(entry.timestamp)) ? Math.floor(Number(entry.timestamp)) : 0,
    targetLang,
    mastered: existingIndex >= 0 ? Boolean(list[existingIndex].mastered) : false,
    createdAt: new Date().toISOString()
  };

  if (existingIndex >= 0) {
    list.splice(existingIndex, 1);
  }
  list.unshift(record);

  await chrome.storage.local.set({ [STORAGE_KEYS.VOCABULARY]: list });
  return { saved: record, total: list.length };
}

async function removeWord(idOrNormalized) {
  const list = await getVocabulary();
  const next = list.filter(
    (item) => item.id !== idOrNormalized && item.normalized !== String(idOrNormalized).toLowerCase()
  );
  await chrome.storage.local.set({ [STORAGE_KEYS.VOCABULARY]: next });
  return { total: next.length };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      switch (message?.type) {
        case MESSAGE_TYPES.TRANSLATE_TEXT: {
          const result = await translateText(
            message.payload?.text,
            message.payload?.sourceLang,
            message.payload?.targetLang
          );
          sendResponse({ ok: true, data: result });
          break;
        }
        case MESSAGE_TYPES.LOOKUP_WORD: {
          const result = await lookupWord(message.payload || {});
          sendResponse({ ok: true, data: result });
          break;
        }
        case MESSAGE_TYPES.SAVE_WORD: {
          const result = await saveWord(message.payload || {});
          sendResponse({ ok: true, data: result });
          break;
        }
        case MESSAGE_TYPES.REMOVE_WORD: {
          const result = await removeWord(message.payload?.id || message.payload?.word);
          sendResponse({ ok: true, data: result });
          break;
        }
        case MESSAGE_TYPES.GET_VOCABULARY: {
          const list = await getVocabulary();
          sendResponse({ ok: true, data: list });
          break;
        }
        default:
          sendResponse({ ok: false, error: 'Unknown message type' });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || 'Unexpected error' });
    }
  })();

  return true;
});
