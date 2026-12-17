# AI Grammar Breakdown Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. If your agent has no such skill, work the tasks top to bottom and tick the boxes.

**Goal:** An "🧠 Explain grammar" button in the word popover asks the user's own Gemini or Claude key to explain the current sentence's grammar in the learner's language.

**Architecture:** A new message `DSL_EXPLAIN_GRAMMAR` goes from the content script to the service worker, which builds a prompt, calls Gemini (via the existing `fetchGeminiGenerate`) or Claude, and returns a normalized `{ structure, explanation, points, provider }`. The service-worker logic is tested in `scripts/verify.mjs` by loading the worker in a Node `vm` with stubbed `chrome` and `fetch`. The content script renders the result inside the popover's "Video Context" box and caches it per sentence.

**Tech Stack:** Plain JS MV3 extension; Gemini `generateContent` and Anthropic Messages APIs (user's own keys); Node `vm` + `assert`.

**Spec:** `docs/superpowers/specs/2026-12-17-learning-tools-design.md` (section 3). Independent of Plans 1–2. Read `.ai/plans/2026-12-17-00-learning-tools-overview.md` for conventions.

## Global Constraints
- **Own-key only:** available when `translationProvider` is `gemini` with a non-empty `geminiApiKey`, or `claude` with a non-empty `claudeApiKey`. Cloud AI (`vps_claude`, `vps_gemini`) and free providers show **no button**; the worker rejects them too.
- All explanation text is written in the learner's language = `getLangName(targetLang)`.
- Response shape: `{ structure: string, explanation: string, points: string[] (max 5), provider: 'gemini' | 'claude' }`.
- Sentence is trimmed and capped at **600 characters** before prompting.
- Output token cap: **700** for both providers.
- Use `fetchGeminiGenerate` (header `x-goog-api-key`, never `?key=` in the URL) and the existing Claude headers (`x-api-key`, `anthropic-version: 2023-06-01`, `anthropic-dangerous-direct-browser-access: true`).
- DOM via `createElement` + `textContent` only.

## Review Focus
1. **Popover closed or another word opened while waiting** → the late reply is dropped (lookup sequence check), nothing renders into the wrong popover. Task 2 step 4 + manual check 4.
2. **AI replies with prose or broken JSON** → "AI returned an unreadable explanation." inline message, button usable again. Pinned by the `unreadable` test in Task 1.
3. **Cloud AI user with an old Gemini/Claude key still saved** → no button (provider decides, not key presence). Pinned by the `vps_claude` rejection test in Task 1 + `hasOwnAiKey` in Task 2 + manual check 5.
4. **Same sentence explained twice** (reopen popover on another word in the same line) → served from cache, no second API charge. Manual check 3.
5. **AI returns more than 5 points or non-string points** → trimmed to 5 strings. Pinned by test in Task 1.

---

### Task 1: Service worker `explainGrammar` + message type

**Files:**
- Modify: `shared/constants.js` (`MESSAGE_TYPES`, ~line 118–128)
- Modify: `background/service-worker.js` — its own `MESSAGE_TYPES` copy (~line 55–65); new functions after `fetchAiWordContext` (~line 950); `onMessage` switch (end of file)
- Test: `scripts/verify.mjs`

**Interfaces:**
- Consumes (existing in `service-worker.js`): `getSettings()`, `getLangName(code)`, `resolveModelId(provider, settings)`, `extractJsonObject(rawText)`, `fetchGeminiGenerate({ model, apiKey, prompt, maxOutputTokens })`.
- Produces:
  - `MESSAGE_TYPES.EXPLAIN_GRAMMAR = 'DSL_EXPLAIN_GRAMMAR'` in **both** constant tables.
  - Message payload: `{ sentence: string, targetLang: string, previousLines?: string[], videoTitle?: string }` → response `{ ok: true, data: { structure, explanation, points, provider } }` or `{ ok: false, error }`.
  - `explainGrammar(payload): Promise<{ structure, explanation, points, provider }>`
  - `buildGrammarPrompt({ sentence, targetLang, previousLines, videoTitle }): string`
  - `normalizeGrammarExplanation(parsed: unknown): { structure, explanation, points } | null`

- [ ] **Step 1: Write the failing tests.** Add `import vm from 'node:vm';` to the imports at the top of `scripts/verify.mjs`, then append before the final `console.log`:

```js
// 12. Service worker: explainGrammar (own-key AI grammar breakdown)
function loadServiceWorker({ settings, fetchImpl }) {
  const store = { dsl_settings: settings };
  const context = {
    console: { warn() {}, error() {}, log() {} },
    URL,
    fetch: fetchImpl,
    chrome: {
      runtime: {
        onInstalled: { addListener() {} },
        onMessage: { addListener() {} },
        getURL: (p) => `chrome-extension://test/${p}`
      },
      storage: {
        local: { get: async (key) => ({ [key]: store[key] }), set: async () => {} },
        session: { get: async () => ({}), set: async () => {} }
      }
    }
  };
  vm.createContext(context);
  const swSource = fs.readFileSync(path.join(root, 'background/service-worker.js'), 'utf8');
  vm.runInContext(`${swSource}\nglobalThis.__sw = { explainGrammar };`, context);
  return context.__sw;
}

const grammarRequests = [];
const geminiReply = (text) => async (url, init) => {
  grammarRequests.push({ url: String(url), init });
  return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) };
};
const geminiSettings = { translationProvider: 'gemini', geminiApiKey: 'GKEY', targetLang: 'vi' };

const fence = '`'.repeat(3); // AI replies often wrap JSON in a markdown code fence
const swGrammar = loadServiceWorker({
  settings: geminiSettings,
  fetchImpl: geminiReply(`${fence}json\n{"structure":"S + V + O","explanation":"Câu đơn.","points":["a","b",3,"c","d","e","f"]}\n${fence}`)
});
const grammar = await swGrammar.explainGrammar({ sentence: 'I love you', targetLang: 'vi' });
assert.equal(grammar.structure, 'S + V + O');
assert.equal(grammar.explanation, 'Câu đơn.');
assert.deepEqual([...grammar.points], ['a', 'b', 'c', 'd', 'e'], 'non-strings dropped, max 5 points');
assert.equal(grammar.provider, 'gemini');
assert.ok(!grammarRequests[0].url.includes('key='), 'Gemini key must not be in the URL');
assert.equal(grammarRequests[0].init.headers['x-goog-api-key'], 'GKEY');
assert.match(JSON.parse(grammarRequests[0].init.body).contents[0].parts[0].text, /Vietnamese/);

await assert.rejects(
  loadServiceWorker({ settings: geminiSettings, fetchImpl: geminiReply('Sorry, I cannot help.') })
    .explainGrammar({ sentence: 'I love you', targetLang: 'vi' }),
  /unreadable/
);
await assert.rejects(
  loadServiceWorker({ settings: { translationProvider: 'vps_claude', claudeApiKey: 'CKEY' }, fetchImpl: geminiReply('{}') })
    .explainGrammar({ sentence: 'I love you', targetLang: 'vi' }),
  /own Gemini or Claude/
);
await assert.rejects(swGrammar.explainGrammar({ sentence: '   ', targetLang: 'vi' }), /Empty sentence/);
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node scripts/verify.mjs`
Expected: FAIL — `ReferenceError: explainGrammar is not defined`.

- [ ] **Step 3: Add the message type** `EXPLAIN_GRAMMAR: 'DSL_EXPLAIN_GRAMMAR'` to `MESSAGE_TYPES` in `shared/constants.js` **and** in the copy at the top of `background/service-worker.js`.

- [ ] **Step 4: Implement `buildGrammarPrompt`.** Exact prompt copy (join non-empty lines with `\n`; previous lines = last 2, joined with ` | `):

```
You are a friendly language teacher. Explain the grammar of this sentence from a YouTube video to a learner whose native language is ${targetName}.
Video title: ${videoTitle}                      ← only if present
Previous lines (context only): ${previous}       ← only if present
Sentence: "${sentence}"
Return ONLY valid JSON with these exact keys, every value written in ${targetName}:
{"structure": "the sentence broken into its parts using its own words, e.g. 'I (subject) + love (verb) + you (object)'", "explanation": "2-3 short sentences on how the sentence works, including tense or mood", "points": ["up to 4 short notes on notable grammar: tenses, phrasal verbs, idioms, articles, word order"]}
```

- [ ] **Step 5: Implement `normalizeGrammarExplanation(parsed)`:** return `null` if `parsed` isn't a non-null object; `structure` / `explanation` = the value trimmed when it is a string, else `''`; `points` = array items that are non-empty strings after trim, first 5; return `null` when all three are empty.

- [ ] **Step 6: Implement `explainGrammar({ sentence, targetLang, previousLines = [], videoTitle = '' })`:**
  1. `const settings = await getSettings();`
  2. `cleanSentence = String(sentence || '').trim().slice(0, 600)`; empty → `throw new Error('Empty sentence')`.
  3. Build the prompt with `targetLang || settings.targetLang || 'vi'`.
  4. Provider `gemini` with key → `fetchGeminiGenerate({ model: resolveModelId('gemini', settings), apiKey, prompt, maxOutputTokens: 700 })`; `!res.ok` → `throw new Error(\`Gemini HTTP ${res.status}\`)`; raw text = `candidates[0].content.parts[].text` joined (same as `fetchAiWordContext`).
  5. Provider `claude` with key → `POST https://api.anthropic.com/v1/messages` with the Claude headers from Global Constraints, body `{ model: resolveModelId('claude', settings), max_tokens: 700, messages: [{ role: 'user', content: prompt }] }`; `!res.ok` → `throw new Error(\`Claude HTTP ${res.status}\`)`; raw = text blocks joined.
  6. Anything else → `throw new Error('Grammar explanations need your own Gemini or Claude API key.')`.
  7. `result = normalizeGrammarExplanation(extractJsonObject(raw))`; `null` → `throw new Error('AI returned an unreadable explanation.')`.
  8. Return `{ ...result, provider }`.

- [ ] **Step 7: Route the message.** In the `onMessage` switch add:

```js
case MESSAGE_TYPES.EXPLAIN_GRAMMAR: {
  const result = await explainGrammar(message.payload || {});
  sendResponse({ ok: true, data: result });
  break;
}
```

- [ ] **Step 8: Run tests to verify they pass**

Run: `node scripts/verify.mjs` → `✅ All ... checks passed!`

- [ ] **Step 9: Commit**

```bash
git add shared/constants.js background/service-worker.js scripts/verify.mjs
git commit -m "feat: add AI grammar explanation for own-key providers"
```

---

### Task 2: "Explain grammar" button in the popover + docs

**Files:**
- Modify: `content/content.js` — `state`, `SHADOW_STYLES`, `renderPopoverContent` (context section ~line 2430–2452), new helpers near `renderPopoverContent`
- Modify: `popup/popup.html` (Shortcuts & Tips), `README.md`, `README.vi.md`, `PRIVACY.md`

**Interfaces:**
- Consumes: `MESSAGE_TYPES.EXPLAIN_GRAMMAR` and response shape (Task 1); existing `sendMessage(type, payload)`, `positionPopover(anchorEl)`, `state.lookupSeq`, `state.popoverOpen`, `state.recentLines`, `getCurrentVideoTitle()`, `.dsl-ai-box`, `.dsl-ai-badge`, `.dsl-ai-phrase` styles.
- Produces: `hasOwnAiKey(): boolean`, `appendGrammarSection(containerEl, sentence, anchorEl): void`.

- [ ] **Step 1: State + styles.** Add `grammarCache: new Map()` to `state` (key `${provider}|${targetLang}|${sentence}`, keep at most **50** entries — delete the oldest key when over). Append to `SHADOW_STYLES`:

```css
.dsl-grammar-btn {
  appearance: none;
  margin-top: 8px;
  width: 100%;
  border: 1px solid rgba(129, 140, 248, 0.45);
  background: rgba(99, 102, 241, 0.14);
  color: #e0e7ff;
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.dsl-grammar-btn:hover { background: rgba(99, 102, 241, 0.28); }
.dsl-grammar-btn:disabled { opacity: 0.6; cursor: wait; }
.dsl-grammar-box { margin-top: 8px; margin-bottom: 0; }
.dsl-grammar-points { margin: 6px 0 0; padding-left: 18px; }
.dsl-grammar-error { margin-top: 6px; color: #fca5a5; font-size: 12px; }
```

- [ ] **Step 2: `hasOwnAiKey()`:** true only when `translationProvider === 'gemini'` and `geminiApiKey?.trim()`, or `translationProvider === 'claude'` and `claudeApiKey?.trim()` (from `state.settings`).

- [ ] **Step 3: Hook into `renderPopoverContent`.** Inside the existing `if (info.contextSentence) { ... }` block, after `ctxWrap` is complete and before it's appended, add: `if (hasOwnAiKey()) appendGrammarSection(ctxWrap, info.contextSentence, anchorEl);`

- [ ] **Step 4: Implement `appendGrammarSection(containerEl, sentence, anchorEl)`:**
  - Cache key from `state.settings.translationProvider`, `state.settings.targetLang`, `sentence`. If cached → render the result box immediately (no button) and return.
  - Otherwise append a `<button type="button" class="dsl-grammar-btn">🧠 Explain grammar</button>`. On click:
    1. `const seq = state.lookupSeq;` disable button, text `Explaining…`, remove any previous `.dsl-grammar-error`.
    2. `const res = await sendMessage(MESSAGE_TYPES.EXPLAIN_GRAMMAR, { sentence, targetLang: state.settings.targetLang, previousLines: state.recentLines.slice(-2), videoTitle: getCurrentVideoTitle() });`
    3. If `seq !== state.lookupSeq || !state.popoverOpen` → return (stale).
    4. Success → store in cache, replace the button with the result box, `positionPopover(anchorEl)` (popover grew).
    5. Failure → re-enable button with original text; append `<div class="dsl-grammar-error">` with `Couldn't explain: ${res?.error || 'unknown error'}`.
  - Result box (`<div class="dsl-ai-box dsl-grammar-box">`): badge `.dsl-ai-badge` with `Claude Grammar` or `Gemini Grammar`; `structure` in a `.dsl-ai-phrase` div (if non-empty); `explanation` in a div (if non-empty); `points` as `<ul class="dsl-grammar-points">` of `<li>` (if any).

- [ ] **Step 5: Docs.**
  - `popup/popup.html` Shortcuts & Tips: `<li><strong>🧠 Explain grammar</strong> (word popup): AI breakdown of the sentence — needs your own Gemini or Claude key</li>`
  - `README.md` Features: `- **AI Grammar Breakdown**: One click in the word popup explains the sentence's structure, tense and idioms in your language (own Gemini / Claude key).`
  - `README.vi.md` Features: `- **Phân tích ngữ pháp bằng AI**: Một cú nhấp trong popup từ vựng giải thích cấu trúc câu, thì và thành ngữ bằng ngôn ngữ của bạn (cần API key Gemini / Claude riêng).`
  - `PRIVACY.md`: extend the Gemini and Claude bullets: "…including the sentence you ask to have explained with 🧠 Explain grammar." Update "Last updated".

- [ ] **Step 6: Verify**

Run: `node scripts/verify.mjs` → passes. Run: `node scripts/build-browsers.mjs` → builds.

Manual checklist (popup: provider = Gemini AI or Claude AI with a valid key):
1. Click a subtitle word → popover shows "🧠 Explain grammar" inside Video Context.
2. Click it → "Explaining…", then a box with badge, structure, explanation and bullet points in your target language; popover stays on screen.
3. Close, click another word in the **same** line → explanation appears instantly (cached, no button).
4. Click "Explain grammar", then press Esc immediately → no error, nothing renders later.
5. Switch provider to Microsoft or Cloud AI → no button.
6. Enter an invalid key → "Couldn't explain: Gemini HTTP 400" (or Claude 401), button usable again.

- [ ] **Step 7: Commit**

```bash
git add content/content.js popup/popup.html README.md README.vi.md PRIVACY.md
git commit -m "feat: show AI grammar breakdown in word popover"
```
