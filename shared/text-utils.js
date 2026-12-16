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
    const str = String(value ?? '');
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

    // 1. JSON3 format (most common on modern YouTube web)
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
            cues.push({ id: cues.length, start, end: start + duration, text });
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
      } else {
        merged.push({ ...cue });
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

  const api = {
    normalizeSubtitleText,
    tokenizeSubtitle,
    formatTimestamp,
    buildYouTubeTimestampUrl,
    escapeCsvField,
    vocabularyToCsv,
    parseYouTubeTimedText
  };

  if (typeof globalThis !== 'undefined') {
    globalThis.DSL_TEXT_UTILS = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
