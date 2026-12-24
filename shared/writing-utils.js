(() => {
  const MAX_SUGGESTIONS = 3;
  const UNSPACED_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

  function applyReplacement(text, issue, replacement) {
    return text.slice(0, issue.start) + replacement + text.slice(issue.end);
  }

  /** Issues safe to fix without asking, in text order and never overlapping. */
  function pickCertainIssues(issues) {
    const picked = [];
    let previousEnd = 0;
    for (const issue of [...issues].sort((a, b) => a.start - b.start)) {
      if (issue.suggestions.length !== 1 || issue.start < previousEnd) continue;
      picked.push(issue);
      previousEnd = issue.end;
    }
    return picked;
  }

  /**
   * Apply only issues with exactly one suggestion. "aple" suggests able/ale/ample but not apple,
   * so ambiguous fixes must stay the learner's choice.
   */
  function applyCertainFixes(text, issues) {
    return pickCertainIssues(issues).reduceRight(
      (result, issue) => applyReplacement(result, issue, issue.suggestions[0]),
      text
    );
  }

  /** Keep underlines in place while typing: drop issues touched by the edit, move the ones after it. */
  function shiftIssues(issues, oldText, newText) {
    const maxShared = Math.min(oldText.length, newText.length);
    let prefix = 0;
    while (prefix < maxShared && oldText[prefix] === newText[prefix]) prefix++;
    let suffix = 0;
    while (suffix < maxShared - prefix && oldText.at(-1 - suffix) === newText.at(-1 - suffix)) suffix++;
    const editEnd = oldText.length - suffix;
    const offset = newText.length - oldText.length;
    return issues
      .filter((issue) => issue.end < prefix || issue.start > editEnd)
      .map((issue) =>
        issue.end < prefix ? issue : { ...issue, start: issue.start + offset, end: issue.end + offset }
      );
  }

  /** Convert a LanguageTool match to the same shape as an offline issue. */
  function toLanguageToolIssue(match) {
    return {
      start: match.offset,
      end: match.offset + match.length,
      message: match.message || '',
      kind: match.rule?.category?.id === 'TYPOS' ? 'Spelling' : 'Grammar',
      suggestions: (match.replacements || []).slice(0, MAX_SUGGESTIONS).map((replacement) => replacement.value)
    };
  }

  /**
   * Add online issues to the offline ones. Where both flag the same verb, keep both sets of forms:
   * offline alone turns "She go yesterday" into "goes", while "went" may be right.
   */
  function mergeIssues(offlineIssues, onlineIssues) {
    const merged = offlineIssues.map((issue) => {
      const same = onlineIssues.find((other) => other.start === issue.start && other.end === issue.end);
      if (!same || issue.kind !== 'Agreement') return issue;
      const suggestions = [...new Set([...issue.suggestions, ...same.suggestions])].slice(0, MAX_SUGGESTIONS);
      return { ...issue, suggestions };
    });
    const added = onlineIssues.filter(
      (issue) => !offlineIssues.some((other) => issue.start < other.end && other.start < issue.end)
    );
    return [...merged, ...added].sort((a, b) => a.start - b.start);
  }

  /** The sentence around a position, so saved words keep a short, useful example. */
  function getSentenceAt(text, position) {
    let sentenceStart = 0;
    for (const sentence of text.match(/[^.!?。！？\n]*[.!?。！？\n]*/g) || []) {
      const sentenceEnd = sentenceStart + sentence.length;
      if (position < sentenceEnd) return sentence.trim();
      sentenceStart = sentenceEnd;
    }
    return text.trim();
  }

  /**
   * Match saved words as whole words, longest first so phrases win over their first word.
   * Scripts written without spaces have no word boundaries to check.
   */
  function buildVocabularyPattern(words) {
    const sources = [...new Set(words.map((word) => String(word || '').trim()).filter(Boolean))]
      .sort((a, b) => b.length - a.length)
      .map((word) => {
        const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
        return UNSPACED_SCRIPT.test(word) ? escaped : `(?<![\\p{L}\\p{M}])${escaped}(?![\\p{L}\\p{M}])`;
      });
    return sources.length ? new RegExp(sources.join('|'), 'giu') : null;
  }

  // Left out on purpose: a, an, am, as, do, in, me, no, on, so, was — they are also common words in
  // Vietnamese typed without accents, Spanish, French, Italian or German
  const ENGLISH_FUNCTION_WORDS = new Set(
    ('the i you he she it we they him her us them my your his its our their this that these those ' +
      'is are were be been does did have has had will would can could should must don\'t dont ' +
      'and or but if because not to of at for with from by about than very just please thank ' +
      'what who when where why how there here before after').split(' ')
  );
  const MIN_FUNCTION_WORD_RATIO = 0.15;

  /** Harper's isLikelyEnglish() rejects short text with mistakes, which is exactly what learners write. */
  function isProbablyEnglish(text) {
    const words = String(text || '').toLowerCase().replace(/’/g, "'").match(/[\p{L}\p{M}']+/gu) || [];
    const hits = words.filter((word) => ENGLISH_FUNCTION_WORDS.has(word)).length;
    return words.length > 0 && hits / words.length >= MIN_FUNCTION_WORD_RATIO;
  }

  const api = {
    applyReplacement,
    pickCertainIssues,
    applyCertainFixes,
    shiftIssues,
    toLanguageToolIssue,
    mergeIssues,
    getSentenceAt,
    buildVocabularyPattern,
    isProbablyEnglish
  };

  if (typeof globalThis !== 'undefined') {
    globalThis.DSL_WRITING_UTILS = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
