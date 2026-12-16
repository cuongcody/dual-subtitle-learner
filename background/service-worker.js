const DEFAULT_SETTINGS = {
  enabled: true,
  sourceLang: 'auto',
  targetLang: 'vi',
  fontSize: 'medium',
  autoPauseOnLookup: true,
  hideNativeCaptions: true,
  showTranslation: true,
  translationProvider: 'free',
  aiScope: 'both',
  geminiApiKey: '',
  geminiModel: 'gemini-3.8-flash',
  geminiCustomModel: '',
  claudeApiKey: '',
  claudeModel: 'claude-haiku-5-5',
  claudeCustomModel: ''
};

const LANGUAGE_NAMES = {
  vi: 'Vietnamese',
  en: 'English',
  ja: 'Japanese',
  ko: 'Korean',
  'zh-CN': 'Chinese (Simplified)',
  'zh-TW': 'Chinese (Traditional)',
  fr: 'French',
  de: 'German',
  es: 'Spanish',
  th: 'Thai',
  id: 'Indonesian',
  ru: 'Russian'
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
  SETTINGS_UPDATED: 'DSL_SETTINGS_UPDATED',
  TEST_PROVIDER: 'DSL_TEST_PROVIDER'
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

async function getSettings() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  return { ...DEFAULT_SETTINGS, ...(data[STORAGE_KEYS.SETTINGS] || {}) };
}

function getLangName(code) {
  return LANGUAGE_NAMES[code] || code || 'Vietnamese';
}

function extractJsonObject(rawText) {
  const text = String(rawText || '').trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

/**
 * Raw free Google Translate call.
 */
async function translateGoogleRaw(text, sourceLang = 'auto', targetLang = 'vi') {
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
    throw new Error(`Google Translate HTTP ${response.status}`);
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
 * Free context-aware translation: sends previous line + current line together so
 * pronouns and fragmented clauses translate more coherently, then extracts current line.
 */
async function translateFreeWithContext(text, sourceLang, targetLang, previousLines = []) {
  const cleanText = String(text || '').trim();
  if (!cleanText) return { translatedText: '', detectedLang: sourceLang, provider: 'free' };

  const lastLine = Array.isArray(previousLines) && previousLines.length > 0
    ? String(previousLines[previousLines.length - 1] || '').trim()
    : '';

  if (lastLine && lastLine !== cleanText && lastLine.length + cleanText.length < 360) {
    try {
      const combined = `${lastLine}\n${cleanText}`;
      const res = await translateGoogleRaw(combined, sourceLang, targetLang);
      const lines = res.translatedText.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length === 2 && lines[1]) {
        return { translatedText: lines[1], detectedLang: res.detectedLang, provider: 'free' };
      }
    } catch {
      // Fall through to single-line translate
    }
  }

  const res = await translateGoogleRaw(cleanText, sourceLang, targetLang);
  return { ...res, provider: 'free' };
}

function buildSubtitlePrompt({ text, targetLang, previousLines = [], videoTitle = '' }) {
  const targetName = getLangName(targetLang);
  const contextLines = Array.isArray(previousLines)
    ? previousLines.slice(-3).filter(Boolean)
    : [];

  let prompt = `You are a professional subtitle translator. Translate ONLY the CURRENT SUBTITLE line into natural, idiomatic ${targetName} that fits the video context and speaker tone.\n`;
  prompt += `Rules:\n- Output ONLY the translated ${targetName} line, with no quotes, labels, or explanations.\n- Keep it concise and easy to read as a subtitle.\n`;
  if (videoTitle) {
    prompt += `\nVideo title: ${videoTitle}\n`;
  }
  if (contextLines.length > 0) {
    prompt += `\nPrevious subtitle lines (for context only, do NOT translate these):\n${contextLines.map((l) => `- ${l}`).join('\n')}\n`;
  }
  prompt += `\nCURRENT SUBTITLE:\n${text}`;
  return prompt;
}

function resolveModelId(provider, settings) {
  if (provider === 'gemini') {
    if (settings.geminiModel === 'custom' && settings.geminiCustomModel?.trim()) {
      return settings.geminiCustomModel.trim();
    }
    return settings.geminiModel && settings.geminiModel !== 'custom'
      ? settings.geminiModel
      : 'gemini-3.8-flash';
  }
  if (provider === 'claude') {
    if (settings.claudeModel === 'custom' && settings.claudeCustomModel?.trim()) {
      return settings.claudeCustomModel.trim();
    }
    return settings.claudeModel && settings.claudeModel !== 'custom'
      ? settings.claudeModel
      : 'claude-haiku-5-5';
  }
  return '';
}

/**
 * Translate subtitle using Google Gemini API.
 */
async function translateWithGemini({ text, targetLang, previousLines, videoTitle, apiKey, model }) {
  const chosenModel = model || 'gemini-3.8-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(chosenModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const prompt = buildSubtitlePrompt({ text, targetLang, previousLines, videoTitle });

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 200
      }
    })
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini HTTP ${response.status}: ${errText.slice(0, 160)}`);
  }

  const data = await response.json();
  const out = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('')
    .trim();
  if (!out) throw new Error('Gemini returned empty response');

  return { translatedText: out.replace(/^["'“]|["'”]$/g, '').trim(), detectedLang: 'auto', provider: 'gemini' };
}

/**
 * Translate subtitle using Anthropic Claude API.
 */
async function translateWithClaude({ text, targetLang, previousLines, videoTitle, apiKey, model }) {
  const chosenModel = model || 'claude-haiku-5-5';
  const prompt = buildSubtitlePrompt({ text, targetLang, previousLines, videoTitle });

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model: chosenModel,
      max_tokens: 512,
      messages: [{ role: 'user', content: prompt }]
    })
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Claude HTTP ${response.status}: ${errText.slice(0, 160)}`);
  }

  const data = await response.json();
  const out = Array.isArray(data?.content)
    ? data.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim()
    : '';
  if (!out) throw new Error('Claude returned empty response');

  return { translatedText: out.replace(/^["'“]|["'”]$/g, '').trim(), detectedLang: 'auto', provider: 'claude' };
}

/**
 * Unified subtitle translation dispatcher supporting progressive 2-stage translation:
 * - forceProvider: 'free' -> fast context-aware Google Translate preview (~120ms)
 * - forceProvider: 'ai'   -> Claude/Gemini contextual upgrade (returns empty on failure so preview stays)
 */
async function translateSubtitle(payload) {
  const settings = await getSettings();
  const text = String(payload?.text || '').trim();
  if (!text) return { translatedText: '', detectedLang: payload?.sourceLang || 'auto', provider: 'free', isAi: false };

  const sourceLang = payload?.sourceLang || settings.sourceLang || 'auto';
  const targetLang = payload?.targetLang || settings.targetLang || 'vi';
  const previousLines = Array.isArray(payload?.previousLines) ? payload.previousLines : [];
  const videoTitle = String(payload?.videoTitle || '').trim();
  const provider = settings.translationProvider || 'free';
  const useAiForSubtitles = (settings.aiScope || 'both') === 'both';
  const forceProvider = payload?.forceProvider || '';

  if (forceProvider === 'free') {
    const res = await translateFreeWithContext(text, sourceLang, targetLang, previousLines);
    return { ...res, isAi: false };
  }

  if (useAiForSubtitles && provider === 'gemini' && settings.geminiApiKey?.trim()) {
    try {
      const res = await translateWithGemini({
        text,
        targetLang,
        previousLines,
        videoTitle,
        apiKey: settings.geminiApiKey.trim(),
        model: resolveModelId('gemini', settings)
      });
      return { ...res, isAi: true };
    } catch (err) {
      console.warn('[DSL] Gemini failed:', err?.message);
      if (forceProvider === 'ai') return { translatedText: '', provider: 'gemini', isAi: false };
    }
  } else if (useAiForSubtitles && provider === 'claude' && settings.claudeApiKey?.trim()) {
    try {
      const res = await translateWithClaude({
        text,
        targetLang,
        previousLines,
        videoTitle,
        apiKey: settings.claudeApiKey.trim(),
        model: resolveModelId('claude', settings)
      });
      return { ...res, isAi: true };
    } catch (err) {
      console.warn('[DSL] Claude failed:', err?.message);
      if (forceProvider === 'ai') return { translatedText: '', provider: 'claude', isAi: false };
    }
  }

  if (forceProvider === 'ai') {
    return { translatedText: '', provider: 'free', isAi: false };
  }

  const res = await translateFreeWithContext(text, sourceLang, targetLang, previousLines);
  return { ...res, isAi: false };
}

/**
 * Ask Gemini or Claude to explain a clicked word/idiom in its exact sentence context.
 */
async function fetchAiWordContext({ word, contextSentence, previousLines = [], videoTitle = '', targetLang, settings }) {
  const provider = settings.translationProvider || 'free';
  if (provider === 'free' || !contextSentence) return null;

  const targetName = getLangName(targetLang);
  const prompt = [
    `Explain the word "${word}" as it is used in the following YouTube subtitle sentence.`,
    videoTitle ? `Video title: ${videoTitle}` : '',
    previousLines.length ? `Previous context: ${previousLines.slice(-2).join(' | ')}` : '',
    `Sentence: "${contextSentence}"`,
    `Return ONLY valid JSON with these exact keys:`,
    `{"contextualMeaning": "concise meaning in ${targetName} specifically in this sentence", "phrase": "matching phrasal verb or idiom if any, otherwise empty string", "nuance": "1 short sentence in ${targetName} explaining usage or nuance in this context"}`
  ]
    .filter(Boolean)
    .join('\n');

  try {
    if (provider === 'gemini' && settings.geminiApiKey?.trim()) {
      const model = resolveModelId('gemini', settings);
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.geminiApiKey.trim())}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 250 }
        })
      });
      if (!res.ok) return null;
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      const parsed = extractJsonObject(raw);
      return parsed ? { ...parsed, provider: 'gemini' } : null;
    }

    if (provider === 'claude' && settings.claudeApiKey?.trim()) {
      const model = resolveModelId('claude', settings);
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': settings.claudeApiKey.trim(),
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify({
          model,
          max_tokens: 512,
          messages: [{ role: 'user', content: prompt }]
        })
      });
      if (!res.ok) return null;
      const data = await res.json();
      const raw = Array.isArray(data?.content)
        ? data.content.filter((b) => b.type === 'text').map((b) => b.text).join('')
        : '';
      const parsed = extractJsonObject(raw);
      return parsed ? { ...parsed, provider: 'claude' } : null;
    }
  } catch (err) {
    console.warn('[DSL] AI word context failed:', err?.message);
  }
  return null;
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
 * Look up a clicked word with dictionary info + optional AI contextual explanation.
 */
async function lookupWord({
  word,
  sourceLang = 'auto',
  targetLang = 'vi',
  contextSentence = '',
  contextTranslation = '',
  previousLines = [],
  videoTitle = ''
}) {
  const cleanWord = String(word || '').trim();
  if (!cleanWord) {
    throw new Error('Empty word');
  }

  const settings = await getSettings();
  const shouldQueryEnglishDict = sourceLang === 'auto' || sourceLang === 'en';
  const [translateResult, englishDict, aiContext, sentenceResult] = await Promise.all([
    fetchWordTranslation(cleanWord, sourceLang, targetLang),
    shouldQueryEnglishDict ? fetchEnglishDictionary(cleanWord) : Promise.resolve(null),
    fetchAiWordContext({
      word: cleanWord,
      contextSentence,
      previousLines,
      videoTitle,
      targetLang,
      settings
    }),
    contextSentence && !contextTranslation
      ? translateFreeWithContext(contextSentence, sourceLang, targetLang, previousLines).catch(() => ({
          translatedText: ''
        }))
      : Promise.resolve({ translatedText: contextTranslation })
  ]);

  return {
    word: cleanWord,
    translation: aiContext?.contextualMeaning || translateResult.primaryTranslation,
    dictionaryTranslation: translateResult.primaryTranslation,
    aiContext: aiContext || null,
    detectedLang: translateResult.detectedLang,
    dictEntries: translateResult.dictEntries,
    phonetic: englishDict?.phonetic || '',
    audioUrl: englishDict?.audioUrl || '',
    definitions: englishDict?.definitions || [],
    contextSentence,
    contextTranslation: sentenceResult.translatedText || contextTranslation || ''
  };
}

/**
 * Test user-supplied Gemini or Claude API key from Popup settings.
 */
async function testProvider({ provider, apiKey, model, targetLang = 'vi' }) {
  const key = String(apiKey || '').trim();
  if (provider === 'free') {
    const res = await translateGoogleRaw('Stay hungry, stay foolish.', 'en', targetLang);
    return { provider: 'free', sample: res.translatedText };
  }
  if (!key) {
    throw new Error('Please enter an API key first.');
  }
  if (provider === 'gemini') {
    const res = await translateWithGemini({
      text: 'Stay hungry, stay foolish.',
      targetLang,
      previousLines: ['Steve Jobs concluded his speech with a famous quote.'],
      videoTitle: 'Stanford Commencement Address',
      apiKey: key,
      model
    });
    return { provider: 'gemini', sample: res.translatedText };
  }
  if (provider === 'claude') {
    const res = await translateWithClaude({
      text: 'Stay hungry, stay foolish.',
      targetLang,
      previousLines: ['Steve Jobs concluded his speech with a famous quote.'],
      videoTitle: 'Stanford Commencement Address',
      apiKey: key,
      model
    });
    return { provider: 'claude', sample: res.translatedText };
  }
  throw new Error('Unsupported provider');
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
          const result = await translateSubtitle(message.payload || {});
          sendResponse({ ok: true, data: result });
          break;
        }
        case MESSAGE_TYPES.LOOKUP_WORD: {
          const result = await lookupWord(message.payload || {});
          sendResponse({ ok: true, data: result });
          break;
        }
        case MESSAGE_TYPES.TEST_PROVIDER: {
          const result = await testProvider(message.payload || {});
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
