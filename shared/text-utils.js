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

  const api = {
    normalizeSubtitleText,
    tokenizeSubtitle,
    formatTimestamp,
    buildYouTubeTimestampUrl,
    escapeCsvField,
    vocabularyToCsv
  };

  if (typeof globalThis !== 'undefined') {
    globalThis.DSL_TEXT_UTILS = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
