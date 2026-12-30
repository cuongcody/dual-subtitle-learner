(() => {
  /**
   * Normalize raw subtitle text scraped from YouTube caption segments.
   */
  function normalizeSubtitleText(raw) {
    if (!raw || typeof raw !== 'string') return '';
    return raw
      .replace(/\r?\n+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Tokenize a subtitle line into clickable word tokens and non-word separator tokens.
   * Preserves contractions (e.g., "don't", "it's") and hyphenated words ("well-known").
   */
  function tokenizeSubtitle(text) {
    if (!text || typeof text !== 'string') return [];
    const tokens = [];
    const regex = /([\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*)|([^\p{L}\p{M}]+)/gu;
    let match;
    while ((match = regex.exec(text)) !== null) {
      if (match[1]) {
        const clean = match[1].replace(/^['’-]+|['’-]+$/g, '');
        tokens.push({
          type: 'word',
          text: match[1],
          normalized: clean.toLowerCase()
        });
      } else if (match[2]) {
        tokens.push({
          type: 'separator',
          text: match[2],
          normalized: ''
        });
      }
    }
    return tokens;
  }

  /**
   * Format seconds into MM:SS or HH:MM:SS for YouTube timestamps.
   */
  function formatTimestamp(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
  }

  /**
   * Build a YouTube URL that jumps directly to the saved timestamp.
   */
  function buildYouTubeTimestampUrl(videoId, seconds) {
    if (!videoId) return '';
    const t = Math.max(0, Math.floor(Number(seconds) || 0));
    return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&t=${t}s`;
  }

  /**
   * Escape a single CSV field safely (RFC 4180).
   */
  function escapeCsvField(value) {
    let str = String(value ?? '');
    // Caption text is uploader-controlled: neutralize spreadsheet formula injection (OWASP CSV injection)
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  /**
   * Convert saved vocabulary entries into a UTF-8 CSV string (with BOM for Excel).
   */
  function vocabularyToCsv(items) {
    const headers = [
      'Word',
      'Phonetic',
      'Part of Speech',
      'Translation',
      'Definition',
      'Context Sentence',
      'Context Translation',
      'Video Title',
      'Timestamp',
      'YouTube Link',
      'Mastered',
      'Saved At'
    ];

    const rows = [headers.map(escapeCsvField).join(',')];
    for (const item of items || []) {
      const link = buildYouTubeTimestampUrl(item.videoId, item.timestamp);
      rows.push(
        [
          item.word,
          item.phonetic || '',
          item.partOfSpeech || '',
          item.translation || '',
          item.definition || '',
          item.contextSentence || '',
          item.contextTranslation || '',
          item.videoTitle || '',
          formatTimestamp(item.timestamp),
          link,
          item.mastered ? 'Yes' : 'No',
          item.createdAt || ''
        ]
          .map(escapeCsvField)
          .join(',')
      );
    }
    return `\uFEFF${rows.join('\r\n')}`;
  }

  /**
   * Parse YouTube /api/timedtext responses (both json3 and XML format 3 / legacy)
   * into a sorted array of { id, start, end, text } cues.
   */
  function parseYouTubeTimedText(body) {
    const raw = String(body || '').trim();
    if (!raw) return [];

    let cues = [];

    // 1. JSON3 format (most common on modern YouTube web, includes exact tOffsetMs per word!)
    if (raw.startsWith('{')) {
      try {
        const data = JSON.parse(raw);
        if (Array.isArray(data.events)) {
          for (const ev of data.events) {
            if (!Array.isArray(ev.segs) || typeof ev.tStartMs !== 'number') continue;
            const text = normalizeSubtitleText(
              ev.segs.map((s) => (typeof s?.utf8 === 'string' ? s.utf8 : '')).join('')
            );
            if (!text) continue;
            const start = ev.tStartMs / 1000;
            const duration = typeof ev.dDurationMs === 'number' && ev.dDurationMs > 0
              ? ev.dDurationMs / 1000
              : 3.5;

            // Extract exact per-word start times when YouTube provides tOffsetMs
            const wordTimings = [];
            for (const seg of ev.segs) {
              if (typeof seg?.utf8 !== 'string') continue;
              const segStart = start + (typeof seg.tOffsetMs === 'number' ? seg.tOffsetMs / 1000 : 0);
              const segWords = tokenizeSubtitle(seg.utf8).filter((t) => t.type === 'word');
              for (const w of segWords) {
                wordTimings.push({ word: w.normalized, start: segStart });
              }
            }

            cues.push({
              id: cues.length,
              start,
              end: start + duration,
              text,
              wordTimings: wordTimings.length > 0 ? wordTimings : null
            });
          }
        }
      } catch {
        // Fall through
      }
    }

    // 2. XML format 3 (<p t="" d="">) or legacy (<text start="" dur="">)
    if (cues.length === 0 && (raw.includes('<timedtext') || raw.includes('<transcript'))) {
      const decode = (s) =>
        String(s || '')
          .replace(/&#(\d+);/g, (_, c) => String.fromCodePoint(Number(c)))
          .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;|&apos;/g, "'")
          .replace(/&nbsp;/g, ' ');

      const pRegex = /<p\b([^>]*)>([\s\S]*?)<\/p>/g;
      let m;
      while ((m = pRegex.exec(raw)) !== null) {
        const tMatch = m[1].match(/\bt="(\d+)"/);
        if (!tMatch) continue;
        const dMatch = m[1].match(/\bd="(\d+)"/);
        const text = normalizeSubtitleText(decode(m[2].replace(/<[^>]+>/g, '')));
        if (!text) continue;
        const start = Number(tMatch[1]) / 1000;
        const dur = dMatch ? Number(dMatch[1]) / 1000 : 3.5;
        cues.push({ id: cues.length, start, end: start + dur, text });
      }

      if (cues.length === 0) {
        const textRegex = /<text\b([^>]*)>([\s\S]*?)<\/text>/g;
        while ((m = textRegex.exec(raw)) !== null) {
          const sMatch = m[1].match(/\bstart="([\d.]+)"/);
          if (!sMatch) continue;
          const dMatch = m[1].match(/\bdur="([\d.]+)"/);
          const text = normalizeSubtitleText(decode(m[2].replace(/<[^>]+>/g, '')));
          if (!text) continue;
          const start = Number(sMatch[1]);
          const dur = dMatch ? Number(dMatch[1]) : 3.5;
          cues.push({ id: cues.length, start, end: start + dur, text });
        }
      }
    }

    if (cues.length === 0) return [];

    cues.sort((a, b) => a.start - b.start);

    // Merge tiny consecutive ASR fragments into readable, coherent clauses (up to ~85 chars)
    const merged = [];
    for (const cue of cues) {
      const prev = merged[merged.length - 1];
      const gap = prev ? cue.start - prev.end : 999;
      const prevEndsSentence = prev ? /[.!?。！？]$/.test(prev.text) : true;
      const combinedLen = prev ? prev.text.length + 1 + cue.text.length : 0;

      if (
        prev &&
        !prevEndsSentence &&
        gap >= -0.2 &&
        gap <= 0.6 &&
        prev.text.length < 48 &&
        combinedLen <= 88 &&
        cue.end - prev.start <= 6.5
      ) {
        prev.text = `${prev.text} ${cue.text}`;
        prev.end = Math.max(prev.end, cue.end);
        if (Array.isArray(prev.wordTimings) && Array.isArray(cue.wordTimings)) {
          prev.wordTimings = prev.wordTimings.concat(cue.wordTimings);
        } else {
          prev.wordTimings = null;
        }
      } else {
        merged.push({
          ...cue,
          wordTimings: Array.isArray(cue.wordTimings) ? [...cue.wordTimings] : null
        });
      }
    }

    for (let i = 0; i < merged.length; i++) {
      merged[i].id = i;
      if (i < merged.length - 1 && merged[i].end > merged[i + 1].start) {
        merged[i].end = Math.max(merged[i].start + 0.25, merged[i + 1].start);
      }
    }
    return merged;
  }

  /**
   * Create a Cloze (fill-in-the-blank) sentence by masking the target word/phrase.
   */
  function makeClozeSentence(sentence, targetWord) {
    const src = String(sentence || '').trim();
    const word = String(targetWord || '').trim();
    if (!src || !word) return src;
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'gi');
    if (regex.test(src)) {
      return src.replace(regex, '_____');
    }
    // Fallback for phrases or non-ASCII boundaries
    const loose = new RegExp(escaped, 'gi');
    return src.replace(loose, '_____');
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Export vocabulary as Anki-ready UTF-8 TSV (Front: Cloze + Context, Back: Word + Meaning + Link).
   */
  function vocabularyToAnkiTsv(items) {
    // Anki renders fields as HTML (and runs scripts), so every caption/dictionary value is escaped
    const clean = (v) => escapeHtml(String(v ?? '').replace(/[\t\r\n]+/g, ' ').trim());
    const rows = [];
    for (const item of items || []) {
      const cloze = item.contextSentence
        ? makeClozeSentence(item.contextSentence, item.word)
        : item.word;
      const front = item.contextTranslation
        ? `${clean(cloze)}<br><small>${clean(item.contextTranslation)}</small>`
        : clean(cloze);
      const link = buildYouTubeTimestampUrl(item.videoId, item.timestamp);
      const backParts = [
        `<b>${clean(item.word)}</b>${item.phonetic ? ` <i>${clean(item.phonetic)}</i>` : ''}`,
        clean(item.translation)
      ];
      if (item.definition) backParts.push(clean(item.definition));
      if (link) backParts.push(`<a href="${escapeHtml(link)}">YouTube (${formatTimestamp(item.timestamp)})</a>`);
      rows.push(`${front}\t${backParts.filter(Boolean).join('<br>')}`);
    }
    return `\uFEFF${rows.join('\r\n')}`;
  }

  /**
   * Compute next SRS review state (intervals in days: 1 -> 3 -> 7 -> 14 -> mastered).
   */
  function computeNextSrs(item, rating) {
    const now = Date.now();
    const DAY_MS = 24 * 60 * 60 * 1000;
    const prevLevel = Number(item?.srsLevel) || 0;

    if (rating === 'again') {
      return {
        srsLevel: 0,
        mastered: false,
        nextReviewAt: new Date(now + 10 * 60 * 1000).toISOString(),
        lastReviewedAt: new Date(now).toISOString()
      };
    }

    const intervals = [1, 3, 7, 14, 30];
    const nextLevel = Math.min(intervals.length, prevLevel + 1);
    const days = intervals[Math.min(nextLevel - 1, intervals.length - 1)];
    return {
      srsLevel: nextLevel,
      mastered: nextLevel >= 4,
      nextReviewAt: new Date(now + days * DAY_MS).toISOString(),
      lastReviewedAt: new Date(now).toISOString()
    };
  }

  /**
   * Convert an IPA string into an easy-to-read respelling (Simple or Vietnamese-friendly)
   * with 0ms offline lookup.
   */
  function convertIpaToRespelling(ipa, mode = 'simple') {
    let s = String(ipa || '').trim().replace(/^[/[]|[/\]]$/g, '');
    if (!s) return '';

    const viMap = [
      ['tʃ', 'ch'], ['dʒ', 'gi'], ['eɪ', 'ây'], ['aɪ', 'ai'], ['ɔɪ', 'oi'],
      ['aʊ', 'ao'], ['əʊ', 'âu'], ['oʊ', 'âu'], ['ɪə', 'ia'], ['eə', 'e-ơ'],
      ['ʊə', 'ua'], ['iː', 'i'], ['uː', 'u'], ['ɑː', 'a'], ['ɔː', 'o'],
      ['ɜː', 'ơ'], ['ɝ', 'ơr'], ['ɚ', 'ơr'], ['juː', 'iu'], ['jʊ', 'iu'],
      ['θ', 'th'], ['ð', 'đ'], ['ʃ', 's'], ['ʒ', 'gi'], ['ŋ', 'ng'],
      ['æ', 'e'], ['ʌ', 'ơ'], ['ə', 'ơ'], ['ɒ', 'o'], ['ɔ', 'o'],
      ['ɪ', 'i'], ['ʊ', 'u'], ['ɛ', 'e'], ['ɑ', 'a'], ['ɹ', 'r'],
      ['j', 'd'], ['ɡ', 'g'], ['ː', ''], ['ˈ', ''], ['ˌ', ''], ['.', '-']
    ];

    const simpleMap = [
      ['tʃ', 'ch'], ['dʒ', 'j'], ['eɪ', 'ay'], ['aɪ', 'eye'], ['ɔɪ', 'oy'],
      ['aʊ', 'ow'], ['əʊ', 'oh'], ['oʊ', 'oh'], ['ɪə', 'eer'], ['eə', 'air'],
      ['ʊə', 'oor'], ['iː', 'ee'], ['uː', 'oo'], ['ɑː', 'ah'], ['ɔː', 'aw'],
      ['ɜː', 'ur'], ['ɝ', 'ur'], ['ɚ', 'er'], ['θ', 'th'], ['ð', 'th'],
      ['ʃ', 'sh'], ['ʒ', 'zh'], ['ŋ', 'ng'], ['æ', 'a'], ['ʌ', 'uh'],
      ['ə', 'uh'], ['ɒ', 'o'], ['ɔ', 'aw'], ['ɪ', 'i'], ['ʊ', 'oo'],
      ['ɛ', 'e'], ['ɑ', 'ah'], ['ɹ', 'r'], ['j', 'y'], ['ɡ', 'g'],
      ['ː', ''], ['ˈ', ''], ['ˌ', ''], ['.', '-']
    ];

    const table = mode === 'vi' ? viMap : simpleMap;
    for (const [from, to] of table) {
      s = s.split(from).join(to);
    }
    return s.replace(/-+/g, '-').replace(/^-|-$/g, '').trim();
  }

  function formatPhonetic(ipa, style = 'auto', targetLang = 'vi') {
    const raw = String(ipa || '').trim();
    if (!raw) return '';
    if (style === 'ipa') return raw;
    if (style === 'vi') return convertIpaToRespelling(raw, 'vi');
    if (style === 'simple') return convertIpaToRespelling(raw, 'simple');
    // Auto: match user's 2nd language
    return targetLang === 'vi'
      ? convertIpaToRespelling(raw, 'vi')
      : convertIpaToRespelling(raw, 'simple');
  }

  const AI_FAILURES = [
    [/failed to fetch|networkerror|load failed/i, () => 'The AI server could not be reached'],
    [/usage limits|credit balance|billing/i, (name) => `${name} has reached its spending limit`],
    [/HTTP 429/, (name) => `${name} has reached its request limit`],
    [/HTTP 5\d\d/, (name) => `${name} is overloaded`],
    [/HTTP 40[13]/, (name) => `${name} does not accept the API key`],
    [/HTTP 404/, (name) => `${name} does not have this model any more`],
    [/HTTP \d|no usable|empty|invalid batch/i, (name) => `${name} sent an answer that could not be used`]
  ];

  /** Why an AI did not translate, short enough to show over a video. Raw answers from its server are never shown. */
  function describeAiFailure(provider, reason) {
    const name = String(provider).includes('claude') ? 'Claude' : 'Gemini';
    const text = String(reason || '').trim();
    if (!text) return `${name} did not answer`;
    const known = AI_FAILURES.find(([pattern]) => pattern.test(text));
    return known ? known[1](name) : text.slice(0, 120).replace(/\.$/, '');
  }

  const MAX_GROUP_WORDS = 8;

  function normalizeApostrophes(word) {
    return word.replace(/’/g, "'");
  }

  /** Where saved words and groups of words are in a line. Longer ones first, so a phrase wins over a word inside it. */
  function findSavedGroups(lineWords, savedWords) {
    const words = lineWords.map(normalizeApostrophes);
    const saved = new Set([...savedWords].map((text) => tokenizeSubtitle(text).filter((t) => t.type === 'word').map((t) => normalizeApostrophes(t.normalized)).join(' ')));
    const isTaken = words.map(() => false);
    const groups = [];
    for (let length = Math.min(MAX_GROUP_WORDS, words.length); length > 0; length--) {
      for (let first = 0; first + length <= words.length; first++) {
        const last = first + length - 1;
        if (isTaken.slice(first, last + 1).includes(true) || !saved.has(words.slice(first, last + 1).join(' '))) continue;
        isTaken.fill(true, first, last + 1);
        groups.push({ first, last });
      }
    }
    return groups;
  }

  const api = {
    MAX_GROUP_WORDS,
    findSavedGroups,
    describeAiFailure,
    normalizeSubtitleText,
    tokenizeSubtitle,
    formatTimestamp,
    buildYouTubeTimestampUrl,
    escapeCsvField,
    vocabularyToCsv,
    parseYouTubeTimedText,
    makeClozeSentence,
    vocabularyToAnkiTsv,
    computeNextSrs,
    formatPhonetic
  };

  if (typeof globalThis !== 'undefined') {
    globalThis.DSL_TEXT_UTILS = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
