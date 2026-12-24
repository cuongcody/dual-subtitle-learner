import '../shared/writing-utils.js';
import { LocalLinter, createBinaryModuleFromUrl } from '../vendor/harper/index.js';

const WASM_PATH = 'vendor/harper/harper_wasm_slim_bg.wasm';
const MAX_SUGGESTIONS = 3;
// harper.js SuggestionKind: 0 replaces the span, 1 removes it, 2 inserts after it
const SUGGESTION_KIND = { REPLACE: 0, REMOVE: 1, INSERT_AFTER: 2 };

let linterPromise = null;

async function createLinter() {
  const binary = createBinaryModuleFromUrl(chrome.runtime.getURL(WASM_PATH), 'slim');
  const linter = new LocalLinter({ binary });
  await linter.setup();
  return linter;
}

function getLinter() {
  linterPromise ??= createLinter().catch((err) => {
    // A failed load must not block every later check
    linterPromise = null;
    throw err;
  });
  return linterPromise;
}

function toReplacement(suggestion, flaggedText) {
  const replacement = suggestion.get_replacement_text();
  return suggestion.kind() === SUGGESTION_KIND.INSERT_AFTER ? flaggedText + replacement : replacement;
}

function toIssue(lint, text) {
  const { start, end } = lint.span();
  const flaggedText = text.slice(start, end);
  const suggestions = lint.suggestions().map((suggestion) => toReplacement(suggestion, flaggedText));
  return {
    start,
    end,
    message: lint.message().replaceAll('`', '"'),
    kind: lint.lint_kind(),
    suggestions: [...new Set(suggestions)].slice(0, MAX_SUGGESTIONS)
  };
}

globalThis.DSL_WRITING_LINTER = {
  async lintWriting(text) {
    if (!globalThis.DSL_WRITING_UTILS.isProbablyEnglish(text)) return { isEnglish: false, issues: [] };
    const linter = await getLinter();
    const lints = await linter.lint(text);
    return { isEnglish: true, issues: lints.map((lint) => toIssue(lint, text)) };
  }
};
