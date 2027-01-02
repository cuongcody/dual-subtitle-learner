import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { updateSafariProject } from './safari-project.mjs';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

// 1. Validate manifest.json
const manifestPath = path.join(root, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
assert.equal(manifest.manifest_version, 3, 'manifest_version must be 3');
assert.ok(manifest.name && manifest.name.length <= 75, `manifest.name must be <= 75 chars (got ${manifest.name?.length})`);
assert.ok(
  manifest.description && manifest.description.length <= 132,
  `manifest.description must be <= 132 chars (got ${manifest.description?.length})`
);
assert.ok(manifest.background?.service_worker, 'background.service_worker is required');
assert.ok(manifest.action?.default_popup, 'action.default_popup is required');

// Chrome keeps settings by this ID. Without the key it comes from the folder, and every new folder starts empty
const extensionId = [...createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest('hex').slice(0, 32)]
  .map((digit) => String.fromCharCode(97 + parseInt(digit, 16)))
  .join('');
assert.equal(extensionId, 'pnelmdipjkjnbipmlbdeghlohdlhdekb', 'the ID must never change, or people lose their settings');

// 2. Verify all referenced files exist
const referencedFiles = [
  manifest.background.service_worker,
  manifest.action.default_popup,
  ...Object.values(manifest.icons || {}),
  ...Object.values(manifest.action?.default_icon || {}),
  ...(manifest.content_scripts || []).flatMap((cs) => [...(cs.js || []), ...(cs.css || [])])
];

for (const rel of new Set(referencedFiles)) {
  const abs = path.join(root, rel);
  assert.ok(fs.existsSync(abs), `Referenced file missing: ${rel}`);
}

// 3. Verify PNG icon dimensions match declared sizes
for (const [sizeStr, rel] of Object.entries(manifest.icons || {})) {
  const expected = Number(sizeStr);
  const buf = fs.readFileSync(path.join(root, rel));
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${rel} is not a valid PNG`);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  assert.equal(width, expected, `${rel} width should be ${expected}, got ${width}`);
  assert.equal(height, expected, `${rel} height should be ${expected}, got ${height}`);
}

// 4. Syntax-check all JS files
const jsFiles = [
  'shared/constants.js',
  'shared/texts-vi.js',
  'shared/language.js',
  'shared/text-utils.js',
  'shared/practice-utils.js',
  'shared/writing-utils.js',
  'shared/word-stress.js',
  'shared/word-meanings.js',
  'shared/word-card.js',
  'shared/vocab-merge.js',
  'shared/review-queue.js',
  'background/event-log.js',
  'background/service-worker.js',
  'content/page-bridge.js',
  'content/content.js',
  'content/page-layer.js',
  'content/writing-checker.js',
  'content/page-tools.js',
  'popup/word-lookup.js',
  'popup/word-details.js',
  'popup/add-word.js',
  'popup/write-tab.js',
  'popup/guide/guide-content.js',
  'popup/guide/guide-utils.js',
  'popup/guide/guide.js',
  'popup/popup.js'
];
for (const rel of jsFiles) {
  execFileSync(process.execPath, ['--check', path.join(root, rel)], { stdio: 'inherit' });
}

const moduleFiles = ['background/index.js', 'background/writing-linter.js'];
for (const rel of moduleFiles) {
  execFileSync(process.execPath, ['--input-type=module', '--check'], {
    input: fs.readFileSync(path.join(root, rel)),
    stdio: ['pipe', 'inherit', 'inherit']
  });
}

const linterSource = fs.readFileSync(path.join(root, 'background/writing-linter.js'), 'utf8');
const wasmPath = linterSource.match(/WASM_PATH = '([^']+)'/)?.[1];
assert.ok(wasmPath && fs.existsSync(path.join(root, wasmPath)), 'Harper WASM file is missing');
const extensionCsp = manifest.content_security_policy?.extension_pages || '';
assert.ok(extensionCsp.includes("'wasm-unsafe-eval'"), 'Harper needs wasm-unsafe-eval');
assert.ok(!extensionCsp.includes("'unsafe-eval'"), 'unsafe-eval is not allowed');

// 5. Verify no inline scripts or inline event handlers in popup HTML
const popupHtml = fs.readFileSync(path.join(root, 'popup/popup.html'), 'utf8');
assert.doesNotMatch(popupHtml, /<script(?![^>]*\bsrc=)[^>]*>/i, 'Inline <script> not allowed in MV3');
assert.doesNotMatch(popupHtml, /\son[a-z]+\s*=/i, 'Inline event handlers not allowed in MV3');

const popupJs = ['popup/popup.js', 'popup/word-lookup.js', 'popup/word-details.js', 'popup/add-word.js', 'popup/write-tab.js']
  .map((rel) => fs.readFileSync(path.join(root, rel), 'utf8'))
  .join('\n');
const popupIds = [...popupHtml.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
assert.equal(new Set(popupIds).size, popupIds.length, 'popup ids must be unique');
for (const [, id] of popupJs.matchAll(/getElementById\('([^']+)'\)/g)) {
  assert.ok(popupIds.includes(id), `popup scripts expect #${id}, missing from popup.html`);
}
for (const rel of ['manifest.json', 'background/service-worker.js', 'shared/constants.js', 'popup/popup.js', 'content/content.js']) {
  const source = fs.readFileSync(path.join(root, rel), 'utf8');
  assert.doesNotMatch(source, /https:\/\/[^'"`]*\/dual-subtitle-(studio|backend)/, `${rel} must not contain a server address`);
}
assert.doesNotMatch(popupHtml, /\sstyle="/, 'popup styles belong in popup.css');

// 6. Unit test shared/text-utils.js
const textUtils = require(path.join(root, 'shared/text-utils.js'));

assert.equal(textUtils.normalizeSubtitleText('  Hello\n  world!  '), 'Hello world!');
assert.equal(textUtils.normalizeSubtitleText(''), '');

const tokens = textUtils.tokenizeSubtitle("Don't give up, it's well-known!");
const words = tokens.filter((t) => t.type === 'word').map((t) => t.normalized);
assert.deepEqual(words, ["don't", 'give', 'up', "it's", 'well-known']);

// Why an AI did not translate, in words a person can act on
const { describeAiFailure } = textUtils;
assert.equal(describeAiFailure('vps_gemini', 'Gemini HTTP 503: { "error": { "code": 503'), 'Gemini is overloaded');
assert.equal(describeAiFailure('gemini', 'Gemini HTTP 429'), 'Gemini has reached its request limit');
assert.equal(describeAiFailure('claude', 'Claude HTTP 400: {"error":{"message":"You have reached your specified API usage limits"}}'), 'Claude has reached its spending limit');
assert.equal(describeAiFailure('claude', 'Claude HTTP 401: x'), 'Claude does not accept the API key');
assert.equal(describeAiFailure('vps_gemini', 'Gemini did not answer in time'), 'Gemini did not answer in time');
assert.equal(describeAiFailure('vps_gemini', 'Failed to fetch'), 'The AI server could not be reached');
assert.equal(describeAiFailure('vps_gemini', 'Daily Cloud AI limit reached. It resets at midnight UTC.'), 'Daily Cloud AI limit reached. It resets at midnight UTC');
assert.equal(describeAiFailure('vps_claude', ''), 'Claude did not answer');

// Saved groups of words are found in a line, longest first
{
  const find = (line, saved) => {
    const lineWords = textUtils.tokenizeSubtitle(line).filter((t) => t.type === 'word').map((t) => t.normalized);
    return textUtils.findSavedGroups(lineWords, new Set(saved));
  };
  assert.deepEqual(find('They pulled it off.', ['pulled it off']), [{ first: 1, last: 3 }]);
  assert.deepEqual(find('Never give up, never.', ['give', 'give up', 'never']), [{ first: 1, last: 2 }, { first: 0, last: 0 }, { first: 3, last: 3 }]);
  assert.deepEqual(find('A small kink, in the plan', ['kink in']), [{ first: 2, last: 3 }]);
  assert.deepEqual(find('Don’t give up', ["don't give up"]), [{ first: 0, last: 2 }]);
  assert.deepEqual(find('give it up', ['give up']), []);
  assert.deepEqual(find('', ['give up']), []);
}

assert.equal(textUtils.formatTimestamp(0), '0:00');
assert.equal(textUtils.formatTimestamp(135), '2:15');
assert.equal(textUtils.formatTimestamp(3665), '1:01:05');

assert.equal(
  textUtils.buildYouTubeTimestampUrl('dQw4w9WgXcQ', 92.8),
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=92s'
);

const csv = textUtils.vocabularyToCsv([
  {
    word: 'resilient',
    phonetic: '/rɪˈzɪl.jənt/',
    partOfSpeech: 'adjective',
    translation: 'kiên cường, bền bỉ',
    definition: 'Able to recover quickly from difficulties.',
    contextSentence: 'She stayed resilient, even in tough times.',
    contextTranslation: 'Cô ấy vẫn kiên cường, ngay cả trong lúc khó khăn.',
    videoTitle: 'How to Build "Mental" Strength',
    videoId: 'abc123',
    timestamp: 75,
    mastered: false,
    createdAt: '2026-12-14T00:00:00.000Z'
  }
]);
assert.ok(csv.startsWith('\uFEFFWord,Phonetic,'), 'CSV should start with UTF-8 BOM and headers');
assert.ok(csv.includes('"kiên cường, bền bỉ"'), 'CSV should quote fields with commas');
assert.ok(csv.includes('"How to Build ""Mental"" Strength"'), 'CSV should escape quotes');

// 7. Unit test parseYouTubeTimedText (JSON3 + XML)
const json3Sample = JSON.stringify({
  events: [
    {
      tStartMs: 1000,
      dDurationMs: 2500,
      segs: [
        { utf8: 'Hello ' },
        { utf8: 'world!', tOffsetMs: 650 }
      ]
    },
    { tStartMs: 3600, dDurationMs: 2000, segs: [{ utf8: 'Second line' }] }
  ]
});
const parsedJson3 = textUtils.parseYouTubeTimedText(json3Sample);
assert.equal(parsedJson3.length, 2);
assert.equal(parsedJson3[0].text, 'Hello world!');
assert.equal(parsedJson3[0].start, 1);
assert.equal(parsedJson3[0].wordTimings.length, 2);
assert.equal(parsedJson3[0].wordTimings[1].start, 1.65);

const xmlSample = '<timedtext format="3"><body><p t="2000" d="1500">It&#39;s &amp; working</p></body></timedtext>';
const parsedXml = textUtils.parseYouTubeTimedText(xmlSample);
assert.equal(parsedXml.length, 1);
assert.equal(parsedXml[0].text, "It's & working");

// 7a. Subtitle colours: old defaults become the icon's colours, chosen ones stay
{
  const { DEFAULT_SETTINGS, mergeSettings } = require(path.join(root, 'shared/constants.js'));
  const old = { sourceColor: '#ffffff', targetColor: '#fde047', highlightColor: '#fde047', bgColor: '#0c0e14', targetLang: 'ja' };
  const updated = mergeSettings(old);
  for (const key of ['sourceColor', 'targetColor', 'highlightColor', 'bgColor']) {
    assert.equal(updated[key], DEFAULT_SETTINGS[key]);
    assert.notEqual(updated[key], old[key]);
  }
  assert.equal(updated.targetLang, 'ja');
  assert.equal(updated.theme, 'auto');
  assert.equal(mergeSettings({ ...old, targetColor: '#ff00ff' }).targetColor, '#ff00ff');
  // Chosen after the update, the old yellow is a choice like any other
  assert.equal(mergeSettings({ ...updated, targetColor: '#fde047' }).targetColor, '#fde047');
  assert.deepEqual(mergeSettings(undefined), mergeSettings({}));
  const worker = fs.readFileSync(path.join(root, 'background/service-worker.js'), 'utf8');
  for (const key of ['sourceColor', 'targetColor', 'highlightColor', 'bgColor']) {
    assert.ok(worker.includes(`${key}: '${DEFAULT_SETTINGS[key]}'`), `the service worker has another ${key}`);
  }
}

// 7a2. Event log: waits in storage, is sent once signed in, and survives a server that does not answer
{
  const { createEventLog, describeDevice } = require(path.join(root, 'background/event-log.js'));
  const chromeOnMac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
  assert.equal(describeDevice(chromeOnMac), 'Mac, Chrome 140');
  assert.equal(describeDevice(`${chromeOnMac} Edg/140.0`), 'Mac, Edge 140');
  assert.equal(describeDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605 Version/26.1 Mobile/15E148 Safari/604.1'), 'iPhone 26.1, Safari 26.1');
  assert.equal(describeDevice('Mozilla/5.0 (Android 15; Mobile; rv:143.0) Gecko/143.0 Firefox/143.0'), 'Android 15, Firefox 143');
  assert.equal(describeDevice(''), 'Unknown device');

  const stored = {};
  const sent = [];
  let isSignedIn = false;
  let isServerDown = false;
  let time = 1000;
  let timers = [];
  const runTimers = async (log) => {
    const due = timers;
    timers = [];
    for (const run of due) run();
    await log.waitUntilIdle();
  };
  const open = () => createEventLog({
    storage: { get: async (key) => ({ [key]: structuredClone(stored[key]) }), set: async (values) => { Object.assign(stored, structuredClone(values)); } },
    isSignedIn: async () => isSignedIn,
    send: async (entries) => { if (isServerDown) throw new Error('down'); sent.push(...entries); },
    version: '1.0', userAgent: chromeOnMac, now: () => time, wait: (run) => { timers.push(run); }
  });
  const log = open();
  log.record({ level: 'warning', event: 'translation-fallback', message: 'one' });
  await log.waitUntilIdle();
  await runTimers(log);
  assert.equal(sent.length, 0, 'nothing is sent while signed out');

  isSignedIn = true;
  timers = [];
  const afterRestart = open();
  isServerDown = true;
  await runTimers(afterRestart);
  isServerDown = false;
  afterRestart.record({ level: 'info', event: 'word-saved', message: 'two' });
  await afterRestart.waitUntilIdle();
  await runTimers(afterRestart);
  assert.equal(sent.length, 0, 'a failing server is left alone for a while');
  time += 61_000;
  afterRestart.record({ level: 'info', event: 'word-saved', message: 'three' });
  await afterRestart.waitUntilIdle();
  await runTimers(afterRestart);
  assert.deepEqual(sent.map(({ message }) => message), ['one', 'two', 'three']);
  assert.equal(sent[0].device, 'Mac, Chrome 140');
  assert.deepEqual(stored.dsl_event_log, []);
}

// 7b. page-bridge.js passes on subtitles, and says so when YouTube refuses them
{
  const vm = require('node:vm');
  const posted = [];
  const listeners = { message: [] };
  let reply = { status: 200, text: '' };
  class FakeXhr {
    addEventListener(_, handler) { this.onload = handler; }
    open() {}
    send() {
      Object.assign(this, { status: reply.status, responseText: reply.text, responseURL: '' });
      this.onload?.call(this);
    }
  }
  const page = {
    postMessage: (message) => posted.push(message),
    addEventListener: (type, handler) => listeners[type].push(handler),
    fetch: async (url) => new Response(reply.text, { status: reply.status, headers: { 'x-url': String(url) } })
  };
  page.window = page;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'content/page-bridge.js'), 'utf8'), {
    window: page,
    XMLHttpRequest: FakeXhr
  });
  const url = 'https://www.youtube.com/api/timedtext?v=abc';
  const ask = (target = url) => {
    const xhr = new FakeXhr();
    xhr.open('GET', target);
    xhr.send();
  };

  reply = { status: 429, text: '' };
  ask();
  assert.equal(posted.length, 1);
  assert.equal(posted[0].type, 'TIMEDTEXT_REFUSED');
  assert.equal(posted[0].status, 429);
  assert.equal(posted[0].url, url);

  // The content script starts later than YouTube's player, so it asks for what it missed
  listeners.message.forEach((handler) => handler({ source: page, data: { source: 'DSL_CONTENT', type: 'READY' } }));
  assert.equal(posted.length, 2);
  assert.equal(posted[1].type, 'TIMEDTEXT_REFUSED');

  reply = { status: 200, text: json3Sample };
  ask();
  assert.equal(posted[2].type, 'TIMEDTEXT');
  assert.equal(posted[2].body, json3Sample);

  reply = { status: 429, text: '' };
  await page.fetch(url);
  assert.equal(posted[3].type, 'TIMEDTEXT_REFUSED');

  ask('https://www.youtube.com/youtubei/v1/next');
  assert.equal(posted.length, 4, 'other failed requests are none of our business');

  // Sometimes YouTube answers with an empty file
  reply = { status: 200, text: '' };
  ask();
  assert.deepEqual([posted[4].type, posted[4].status, posted[4].url], ['TIMEDTEXT_REFUSED', 200, url]);
  await page.fetch(url);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(posted[5].type, 'TIMEDTEXT_REFUSED');

  reply = { status: 200, text: json3Sample };
  ask();
  reply = { status: 200, text: '' };
  ask(`${url}&lang=vi`);
  assert.equal(posted.length, 7, 'an empty file after a good one of the same video changes nothing');
  ask(`${url}d`);
  assert.equal(posted[7].type, 'TIMEDTEXT_REFUSED', 'another video counts');
}

// 8. Unit test Cloze sentence, Anki TSV & SRS scheduler
assert.equal(
  textUtils.makeClozeSentence('She stayed resilient in tough times.', 'resilient'),
  'She stayed _____ in tough times.'
);
assert.equal(
  textUtils.makeClozeSentence("Don't take it for granted.", 'take it for granted'),
  "Don't _____."
);

const tsv = textUtils.vocabularyToAnkiTsv([
  {
    word: 'resilient',
    phonetic: '/rɪˈzɪl.jənt/',
    translation: 'kiên cường',
    contextSentence: 'She stayed resilient.',
    contextTranslation: 'Cô ấy vẫn kiên cường.',
    videoId: 'abc123',
    timestamp: 42
  }
]);
assert.ok(tsv.startsWith('\uFEFFShe stayed _____.'), 'Anki TSV should start with BOM + Cloze front');
assert.ok(tsv.includes('\t<b>resilient</b>'), 'Anki TSV should separate front/back with tab');

const hostileTsv = textUtils.vocabularyToAnkiTsv([
  {
    word: 'pwn',
    translation: '<script>alert(1)</script>',
    contextSentence: 'Say pwn <img src=x onerror=alert(1)>',
    contextTranslation: '<b onmouseover=alert(1)>hi</b>',
    definition: '"quoted" & <i>tagged</i>'
  }
]);
assert.doesNotMatch(hostileTsv, /<script|<img|onerror=alert\(1\)>|<b onmouseover|<i>tagged/, 'Anki TSV must HTML-escape caption and dictionary text');
assert.ok(hostileTsv.includes('&lt;img src=x onerror=alert(1)&gt;'), 'Anki TSV should keep escaped caption text');

assert.equal(textUtils.escapeCsvField('=HYPERLINK("http://evil")'), '"\'=HYPERLINK(""http://evil"")"');
assert.equal(textUtils.escapeCsvField('+1+cmd'), "'+1+cmd");
assert.equal(textUtils.escapeCsvField('@SUM(A1)'), "'@SUM(A1)");
assert.equal(textUtils.escapeCsvField('plain text'), 'plain text');

const srs1 = textUtils.computeNextSrs({ srsLevel: 0 }, 'good');
assert.equal(srs1.srsLevel, 1);
assert.equal(srs1.mastered, false);
const srs4 = textUtils.computeNextSrs({ srsLevel: 3 }, 'good');
assert.equal(srs4.srsLevel, 4);
assert.equal(srs4.mastered, true);
const srsAgain = textUtils.computeNextSrs({ srsLevel: 2 }, 'again');
assert.equal(srsAgain.srsLevel, 0);
assert.equal(srsAgain.mastered, false);

// 9. Unit test formatPhonetic (IPA vs Simple vs Vietnamese)
assert.equal(textUtils.formatPhonetic('/bɪˈkɒz/', 'ipa', 'vi'), '/bɪˈkɒz/');
assert.equal(textUtils.formatPhonetic('/bɪˈkɒz/', 'vi', 'vi'), 'bikoz');
assert.equal(textUtils.formatPhonetic('/əˈbaʊt/', 'auto', 'vi'), 'ơbaot');
assert.equal(textUtils.formatPhonetic('/θɪŋk/', 'simple', 'en'), 'thingk');

// 10. Unit test shared/practice-utils.js (loop + speed)
const practiceUtils = require(path.join(root, 'shared/practice-utils.js'));

assert.deepEqual(practiceUtils.PLAYBACK_RATES, [1, 0.75, 0.5]);
assert.equal(practiceUtils.getNextPlaybackRate(1), 0.75);
assert.equal(practiceUtils.getNextPlaybackRate(0.75), 0.5);
assert.equal(practiceUtils.getNextPlaybackRate(0.5), 1);
assert.equal(practiceUtils.getNextPlaybackRate(1.5), 1, 'off-cycle rate resets to 1');
assert.equal(practiceUtils.getNextPlaybackRate(Number.NaN), 1);

const loopCue = { start: 10, end: 13 };
assert.equal(practiceUtils.getLoopAction(11, loopCue), 'none');
assert.equal(practiceUtils.getLoopAction(12.95, loopCue), 'seek');
assert.equal(practiceUtils.getLoopAction(13.5, loopCue), 'seek', 'overshoot by one poll tick still loops');
assert.equal(practiceUtils.getLoopAction(14.5, loopCue), 'stop', 'scrubbed forward past the line');
assert.equal(practiceUtils.getLoopAction(8, loopCue), 'stop', 'scrubbed back before the line');
assert.equal(practiceUtils.getLoopAction(11, null), 'none');

// 11. Unit test scorePronunciation (speaking score)
const perfect = practiceUtils.scorePronunciation('Stay hungry, stay foolish.', 'stay hungry stay foolish');
assert.equal(perfect.score, 100);
assert.ok(perfect.words.every((w) => w.matched));
assert.deepEqual(perfect.words.map((w) => w.text), ['Stay', 'hungry', 'stay', 'foolish']);

const partial = practiceUtils.scorePronunciation('I think we should go now', 'I think we go');
assert.deepEqual(partial.words.map((w) => w.matched), [true, true, true, false, true, false]);
assert.equal(partial.score, 67);

const filler = practiceUtils.scorePronunciation('I think so', 'um I really think so yeah');
assert.equal(filler.score, 100, 'extra spoken words do not reduce the score');

assert.equal(practiceUtils.scorePronunciation('one two three', 'three two one').score, 33, 'order matters');
assert.equal(practiceUtils.scorePronunciation('Don’t give up', "don't give up").score, 100, 'curly apostrophe');
assert.equal(practiceUtils.scorePronunciation('我爱你', '我爱').score, 67, 'CJK compared per character');

const silent = practiceUtils.scorePronunciation('Hello world', '');
assert.equal(silent.score, 0);
assert.equal(silent.heard, '');
assert.deepEqual(silent.words.map((w) => w.matched), [false, false]);

assert.deepEqual(practiceUtils.scorePronunciation('', 'hello'), { score: 0, words: [], heard: 'hello' });

// 12. Unit test shared/writing-utils.js
const writingUtils = require(path.join(root, 'shared/writing-utils.js'));

const sample = 'She go home and buyed a aple.';
const issue = (word, suggestions) => {
  const start = sample.indexOf(word);
  return { start, end: start + word.length, suggestions };
};
const sampleIssues = [issue('go', ['goes']), issue('buyed', ['bought']), issue('aple', ['able', 'ale'])];
assert.equal(writingUtils.applyReplacement(sample, sampleIssues[0], 'goes'), 'She goes home and buyed a aple.');
assert.equal(
  writingUtils.applyCertainFixes(sample, sampleIssues),
  'She goes home and bought a aple.',
  'a misspelling with several candidates is left for the learner'
);
assert.equal(
  writingUtils.applyCertainFixes('abcd', [
    { start: 0, end: 3, suggestions: ['X'] },
    { start: 2, end: 4, suggestions: ['Y'] }
  ]),
  'Xd',
  'overlapping fixes never corrupt each other'
);
const findWords = (words, text) => text.match(writingUtils.buildVocabularyPattern(words)) || [];
assert.deepEqual(findWords(['art'], 'Art of the start, art.'), ['Art', 'art']);
assert.deepEqual(findWords(['give', 'give up'], 'Never give  up'), ['give  up'], 'phrase wins over its first word');
assert.deepEqual(findWords(['học'], 'đi học, họcx'), ['học']);
assert.deepEqual(findWords(['学校'], '今日は学校に行く'), ['学校'], 'unspaced scripts match inside text');
assert.deepEqual(findWords(['c++'], 'I use c++ daily'), ['c++'], 'regex characters are escaped');
assert.equal(writingUtils.buildVocabularyPattern(['', ' ']), null);
for (const text of ['She go home and buyed a aple.', 'I recieve the pakage tommorow.', 'He dont knows']) {
  assert.ok(writingUtils.isProbablyEnglish(text), `English with mistakes must be checked: ${text}`);
}
for (const text of ['Hôm nay tôi đi học', 'em an com chua', 'No me gusta la comida', 'Il a une idée', '今日は学校', '']) {
  assert.ok(!writingUtils.isProbablyEnglish(text), `not English: ${text}`);
}

const typed = [{ start: 0, end: 2 }, { start: 8, end: 10 }];
assert.deepEqual(writingUtils.shiftIssues(typed, 'ab cdef gh', 'ab cXdef gh'), [{ start: 0, end: 2 }, { start: 9, end: 11 }]);
assert.deepEqual(writingUtils.shiftIssues(typed, 'ab cdef gh', 'ab cdef ghi'), [{ start: 0, end: 2 }], 'a word being typed is checked again');
assert.deepEqual(writingUtils.shiftIssues(typed, 'ab cdef gh', ''), []);
assert.equal(writingUtils.getSentenceAt('I agree. He has it!\nBye', 12), 'He has it!');
assert.equal(writingUtils.getSentenceAt('I agree. He has it!\nBye', 21), 'Bye');
assert.equal(writingUtils.getSentenceAt('no punctuation', 3), 'no punctuation');

// 13. Service worker: explainGrammar (own-key AI grammar breakdown)
const wordMeanings = require(path.join(root, 'shared/word-meanings.js'));
function loadServiceWorker({ settings, fetchImpl, pageAccess = {}, offlineLint = null, vocabulary = [], token = '' }) {
  const store = { dsl_settings: settings, dsl_vocabulary: vocabulary, dsl_sync_auth: token ? { token } : undefined };
  const sessionStore = {};
  const context = {
    console: { warn() {}, error() {}, log() {} },
    URL,
    setTimeout: () => 0,
    clearTimeout() {},
    URLSearchParams,
    AbortSignal,
    DSL_WRITING_UTILS: writingUtils,
    DSL_WORD_MEANINGS: wordMeanings,
    DSL_WRITING_LINTER: { lintWriting: async () => offlineLint },
    fetch: fetchImpl,
    chrome: {
      runtime: {
        onInstalled: { addListener(listener) { context.__onInstalled.push(listener); } },
        onMessage: { addListener(listener) { context.__onMessage = listener; } },
        getURL: (p) => `chrome-extension://test/${p}`
      },
      permissions: { contains: async () => pageAccess.isGranted },
      scripting: pageAccess.scripting,
      storage: {
        onChanged: { addListener() {} },
        local: { get: async (keys) => Object.fromEntries([keys].flat().map((key) => [key, store[key]])), set: async (values) => { Object.assign(store, values); } },
        session: {
          get: async (key) => ({ [key]: sessionStore[key] }),
          set: async (values) => { Object.assign(sessionStore, values); }
        }
      }
    }
  };
  context.__onInstalled = [];
  context.__openedTabs = [];
  context.chrome.tabs = { query: async () => [], create: async ({ url }) => { context.__openedTabs.push(url); } };
  vm.createContext(context);
  const swSource = fs.readFileSync(path.join(root, 'background/service-worker.js'), 'utf8');
  vm.runInContext(`${swSource}\nglobalThis.__sw = { explainGrammar, translateBatch, fixSentence, lintWriting, checkWriting, parseLegacyVideoCacheKey, migrateSettings, getSettings, lookupMeanings, saveWord, schedulePageToolsSync, waitForPageToolsSync: () => pageToolsSync };`, context);
  context.__sw.install = async (reason) => {
    await Promise.all(context.__onInstalled.map((listener) => listener({ reason })));
    return context.__openedTabs;
  };
  context.__sw.sendFrom = (url, type, payload) =>
    new Promise((resolve) => context.__onMessage({ type, payload }, { url }, resolve));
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
  /access password|server address/
);
await assert.rejects(swGrammar.explainGrammar({ sentence: '   ', targetLang: 'vi' }), /Empty sentence/);

// 13b. Service worker: fixSentence (own-key AI) and lintWriting limits
const fixReply = JSON.stringify({
  corrected: ' She goes home. ',
  translation: 'Cô ấy về nhà.',
  changes: [{ from: 'go', to: 'goes', why: 'Ngôi thứ ba' }, { from: 1, to: null }],
  versions: [
    { tone: 'Formal', text: 'She returns home.', translation: 'Cô ấy trở về nhà.' },
    { tone: 'rude', text: 'x' },
    { tone: 'casual', text: 7 }
  ]
});
const requestsBeforeFix = grammarRequests.length;
const swFix = loadServiceWorker({ settings: geminiSettings, fetchImpl: geminiReply(`${fence}json\n${fixReply}\n${fence}`) });
const sentenceFix = JSON.parse(JSON.stringify(await swFix.fixSentence({ text: 'She go home.', targetLang: 'vi', provider: 'gemini' })));
assert.deepEqual(sentenceFix, {
  corrected: 'She goes home.',
  translation: 'Cô ấy về nhà.',
  changes: [{ from: 'go', to: 'goes', why: 'Ngôi thứ ba' }]
});
const fixRequest = grammarRequests.at(-1);
assert.match(JSON.parse(fixRequest.init.body).contents[0].parts[0].text, /Vietnamese[\s\S]*<text>She go home\.<\/text>/);
assert.ok(!fixRequest.url.includes('GKEY'), 'Gemini key must not be in the URL');
await assert.rejects(swFix.fixSentence({ text: '  ' }), /sentence first/);
await assert.rejects(swFix.fixSentence({ text: 'a'.repeat(1001) }), /under 1000/);
assert.equal(grammarRequests.length, requestsBeforeFix + 1, 'empty and long text must not reach the AI');
await assert.rejects(swFix.lintWriting('a'.repeat(5001)), /under 5000/);
await assert.rejects(
  loadServiceWorker({ settings: geminiSettings, fetchImpl: geminiReply('{"translation":"x"}') }).fixSentence({ text: 'Hi', provider: 'gemini' }),
  /unreadable/
);
await assert.rejects(
  loadServiceWorker({ settings: { translationProvider: 'microsoft' }, fetchImpl: geminiReply('{}') }).fixSentence({ text: 'Hi', provider: 'gemini' }),
  /add a key first/
);

const askForPart = async (reply, payload) => {
  const sw = loadServiceWorker({ settings: geminiSettings, fetchImpl: geminiReply(reply) });
  const answer = await sw.fixSentence({ text: 'I am agree', provider: 'gemini', ...payload });
  return { answer: JSON.parse(JSON.stringify(answer)), prompt: JSON.parse(grammarRequests.at(-1).init.body).contents[0].parts[0].text };
};
assert.doesNotMatch(JSON.parse(fixRequest.init.body).contents[0].parts[0].text, /IELTS|casual/, 'the correction asks for nothing else');
const tones = await askForPart(fixReply, { part: 'tones' });
assert.deepEqual(tones.answer, { versions: [{ tone: 'formal', text: 'She returns home.', translation: 'Cô ấy trở về nhà.' }] });
assert.match(tones.prompt, /<text>I am agree<\/text>/);
const banded = await askForPart(JSON.stringify({ text: ' I fully concur. ', notes: ['a', 2, 'b', 'c', 'd'] }), { part: 'band', band: 7 });
assert.deepEqual(banded.answer, { versions: [{ text: 'I fully concur.', translation: '', notes: ['a', 'b', 'c'] }] });
assert.match(banded.prompt, /at band 7 exactly/);
const requestsBeforeUnknown = grammarRequests.length;
for (const payload of [{ part: 'band', band: 4 }, { part: 'band' }, { part: 'toString' }]) {
  await assert.rejects(askForPart('{}', payload), /Unknown writing request/);
}
assert.equal(grammarRequests.length, requestsBeforeUnknown);
await assert.rejects(askForPart('{"versions":[]}', { part: 'tones' }), /unreadable/);

const claudeRequests = [];
await loadServiceWorker({
  settings: { translationProvider: 'microsoft', claudeApiKey: 'CKEY' },
  fetchImpl: async (url, init) => {
    claudeRequests.push({ url, init });
    return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: fixReply }] }) };
  }
}).fixSentence({ text: 'She go home.', provider: 'claude' });
assert.equal(claudeRequests[0].init.headers['x-api-key'], 'CKEY', 'writing AI works with a free subtitle engine');

// Haiku skips thinking for lookups and subtitles only; models that reject the setting never get it
assert.equal(JSON.parse(claudeRequests[0].init.body).thinking, undefined, 'writing keeps its thinking');
const contextRequests = [];
const loadLookup = (claudeModel) => loadServiceWorker({
  settings: { translationProvider: 'claude', claudeApiKey: 'CKEY', claudeModel, targetLang: 'vi' },
  fetchImpl: async (url, init) => {
    if (!String(url).includes('anthropic')) return { ok: true, status: 200, json: async () => [[['chạy']]] };
    contextRequests.push(JSON.parse(init.body));
    return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: '{"contextualMeaning":"điều hành"}' }] }) };
  }
});
const youTubeUrl = 'https://www.youtube.com/watch?v=abc';
const swLookup = loadLookup('claude-haiku-5-5');
const lookUp = (type, payload) => swLookup.sendFrom(youTubeUrl, type, { word: 'run', targetLang: 'vi', contextSentence: 'I run a shop.', ...payload });
assert.equal((await lookUp('DSL_LOOKUP_WORD', { isAiSkipped: true })).data.aiContext, null);
assert.equal(contextRequests.length, 0, 'the dictionary answer does not wait for the AI');
assert.equal((await lookUp('DSL_LOOKUP_WORD_CONTEXT')).data.contextualMeaning, 'điều hành');
assert.equal((await lookUp('DSL_LOOKUP_WORD_CONTEXT', { word: 'Run' })).data.contextualMeaning, 'điều hành');
assert.equal(contextRequests.length, 1, 'the same word in the same sentence is asked once');
await lookUp('DSL_LOOKUP_WORD_CONTEXT', { contextSentence: 'I run fast.' });
assert.equal(contextRequests.length, 2, 'another sentence is another meaning');
assert.deepEqual(contextRequests[0].thinking, { type: 'disabled' });
await loadLookup('claude-sonnet-5-5').sendFrom(youTubeUrl, 'DSL_LOOKUP_WORD_CONTEXT', { word: 'run', contextSentence: 'I run.' });
assert.equal(contextRequests[2].thinking, undefined);
assert.equal((await swLookup.sendFrom('https://news.example/', 'DSL_LOOKUP_WORD_CONTEXT', {})).error, 'Not allowed');

// Adding a word: several meanings, or the one of a sentence, and never a definition of another meaning
{
  const pitch = { partOfSpeech: 'Noun', meaning: ' bài thuyết trình ', explanation: 'A talk to sell something.', example: 'His pitch was short.', exampleMeaning: 'Bài của anh ấy ngắn.', usedWith: ['sales pitch', 3] };
  const load = (aiReply, settings = geminiSettings, isMicrosoftDown = false) => {
    const prompts = [];
    const sw = loadServiceWorker({
      settings,
      vocabulary: [{ id: '1', word: 'pitch', normalized: 'pitch', targetLang: 'vi', srsLevel: 3, videoId: 'v', videoTitle: 'V', timestamp: 5, contextSentence: 'Old one.' }],
      fetchImpl: async (url, init) => {
        const reply = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => 'token' });
        if (String(url).includes('generativelanguage')) {
          prompts.push(JSON.parse(init.body).contents[0].parts[0].text);
          return aiReply ? reply({ candidates: [{ content: { parts: [{ text: JSON.stringify(aiReply) }] } }] }) : { ok: false, status: 400, json: async () => ({}), text: async () => '' };
        }
        if (String(url).includes('dictionaryapi')) return reply([{ phonetic: '/pɪtʃ/', meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'Tree sap.' }] }, { partOfSpeech: 'verb', definitions: [{ definition: 'To throw.', example: 'Pitch it.' }] }] }]);
        if (String(url).includes('translate.googleapis')) return reply([[['sân bóng đá']], [['noun', ['nhựa', 'sân']]], 'en']);
        if (isMicrosoftDown && String(url).includes('microsoft')) return { ok: false, status: 404 };
        if (String(url).includes('microsofttranslator')) return reply(JSON.parse(init.body).map(({ Text, text }) => ({ translations: [{ text: `vi:${Text || text}` }] })));
        return reply({});
      }
    });
    return { prompts, find: async (request) => JSON.parse(JSON.stringify(await sw.lookupMeanings({ targetLang: 'vi', ...request }))), sw };
  };

  const several = load({ meanings: [pitch, { ...pitch, meaning: 'sân bóng' }, { meaning: '' }, ...Array(5).fill(pitch)] });
  const words = await several.find({ word: '  pitch ' });
  assert.equal(words.meanings.length, 4, 'at most four, without empty ones');
  assert.deepEqual(words.meanings[0], { ...pitch, partOfSpeech: 'noun', meaning: 'bài thuyết trình', usedWith: ['sales pitch'] });
  assert.equal(words.phonetic, '/pɪtʃ/');
  assert.ok(words.isAi && !words.sentence);

  const sentence = 'She made a pitch.';
  const inSentence = load({ isInSentence: true, sentenceMeaning: 'Cô ấy đã thuyết trình.', meanings: [pitch, pitch] });
  const one = await inSentence.find({ word: 'pitch', sentence });
  assert.equal(one.meanings.length, 1, 'a sentence has one meaning');
  assert.match(inSentence.prompts[0], /She made a pitch\./);
  const entry = wordMeanings.buildMeaningEntry(one, one.meanings[0], 'vi');
  assert.deepEqual([entry.translation, entry.definition, entry.contextSentence, entry.contextTranslation], ['bài thuyết trình', 'A talk to sell something.', sentence, 'Cô ấy đã thuyết trình.']);
  assert.equal(wordMeanings.buildMeaningEntry(words, words.meanings[0], 'vi').contextSentence, 'His pitch was short.', 'without a sentence, the example is kept');

  const elsewhere = await load({ isInSentence: false, sentenceMeaning: 'x', meanings: [pitch, pitch] }).find({ word: 'pitch', sentence: 'Hello there.' });
  assert.deepEqual([elsewhere.isSentenceUnused, elsewhere.sentence, elsewhere.meanings.length], [true, '', 2]);

  const busy = await load(null).find({ word: 'pitch', sentence });
  assert.match(busy.aiError, /400/);
  assert.deepEqual(busy.meanings.map(({ meaning, explanation }) => [meaning, explanation]), [['sân bóng đá', ''], ['vi:Tree sap.', 'Tree sap.'], ['vi:To throw.', 'To throw.']], 'each definition has its own translation');
  const free = load(null, { translationProvider: 'microsoft', targetLang: 'vi' });
  assert.equal((await free.find({ word: 'pitch' })).aiError, '');
  assert.equal(free.prompts.length, 0, 'no AI without choosing one');
  assert.deepEqual(await free.find({ sentence }), { word: '', sentence, sentenceMeaning: `vi:${sentence}`, meanings: [] });
  const withoutMicrosoft = await load(null, { translationProvider: 'microsoft', targetLang: 'vi' }, true).find({ word: 'pitch' });
  assert.equal(withoutMicrosoft.meanings.length, 3, 'Google translates the definitions when Microsoft is down');
  await assert.rejects(free.find({ word: ' ' }), /Write a word/);

  const save = async (change) => (await several.sw.saveWord({ word: 'pitch', targetLang: 'vi', translation: 'mới', ...change })).saved;
  const kept = await save({ isReplacement: true, contextSentence: 'Old one.' });
  assert.deepEqual([kept.srsLevel, kept.videoId], [3, 'v'], 'reviews and the scene stay');
  const moved = await save({ isReplacement: true, contextSentence: 'New one.' });
  assert.deepEqual([moved.srsLevel, moved.videoId], [3, ''], 'another sentence is not from that scene');

  const { pickDefinition } = wordMeanings;
  const definitions = [{ partOfSpeech: 'noun', definition: 'Sick people.' }, { partOfSpeech: 'adjective', definition: 'Ill.' }];
  const dictEntries = [{ partOfSpeech: 'adjective', terms: ['ốm'] }, { partOfSpeech: 'verb', terms: ['x'] }];
  assert.deepEqual(pickDefinition({ translation: 'Ốm', dictEntries, definitions }), { partOfSpeech: 'adjective', definition: 'Ill.' });
  assert.deepEqual(pickDefinition({ translation: 'khác', dictEntries, definitions }), { partOfSpeech: '', definition: '' });
  const written = [{ partOfSpeech: 'adjective', terms: ['mu\u0300a'] }, dictEntries[1]];
  assert.equal(pickDefinition({ translation: 'm\u00f9a', dictEntries: written, definitions }).definition, 'Ill.', 'accents can be written in two ways');
  assert.equal(pickDefinition({ translation: 'a', dictEntries: [], definitions: [definitions[1]] }).definition, 'Ill.');
}

// Free check: offline issues plus LanguageTool
const thinking = 'I thinking. She go yesterday.';
const offlineLint = { isEnglish: true, issues: [{ start: 16, end: 18, message: 'm', kind: 'Agreement', suggestions: ['goes'] }] };
const toolMatches = [
  { offset: 0, length: 10, message: 'Verb', rule: { category: { id: 'GRAMMAR' } }, replacements: ["I'm thinking", 'I am thinking'].map((value) => ({ value })) },
  { offset: 16, length: 2, message: 'Verb', rule: { category: { id: 'GRAMMAR' } }, replacements: [{ value: 'goes' }, { value: 'went' }] }
];
const freeRequests = [];
const checkFree = (response, lint = offlineLint) =>
  loadServiceWorker({
    settings: {},
    offlineLint: lint,
    fetchImpl: async (url, init) => {
      freeRequests.push({ url, init });
      return response;
    }
  }).checkWriting(thinking);
const freeCheck = await checkFree({ ok: true, json: async () => ({ matches: toolMatches }) });
assert.equal(freeCheck.isOnline, true);
assert.deepEqual(freeCheck.issues.map((i) => [i.start, [...i.suggestions]]), [
  [0, ["I'm thinking", 'I am thinking']],
  [16, ['goes', 'went']]
]);
assert.equal(freeRequests[0].init.body.get('text'), thinking);
const limitedCheck = await checkFree({ ok: false, status: 429 });
assert.equal(limitedCheck.isOnline, false, 'a refused request falls back to the offline check');
assert.equal(limitedCheck.issues.length, 1);
await checkFree({ ok: true, json: async () => ({}) }, { isEnglish: false, issues: [] });
assert.equal(freeRequests.length, 2, 'text that is not English is not sent');
const spelling = { start: 0, end: 5, kind: 'Grammar', suggestions: ['bought'] };
assert.deepEqual(
  writingUtils.mergeIssues([spelling], [{ start: 0, end: 5, kind: 'Spelling', suggestions: ['bought', 'buyer'] }]),
  [spelling],
  'a certain offline fix stays certain'
);

// 13c. Service worker: page tools registration and message limits
let registered = [];
let registerCalls = 0;
const pageAccess = {
  isGranted: true,
  scripting: {
    getRegisteredContentScripts: async () => registered,
    registerContentScripts: async (scripts) => {
      assert.equal(registered.length, 0, 'page tools must not register twice');
      registerCalls++;
      registered = scripts;
    },
    unregisterContentScripts: async () => { registered = []; }
  }
};
const pageSettings = { pageCheckerEnabled: true };
const lookupUrls = [];
const swPages = loadServiceWorker({
  settings: pageSettings,
  pageAccess,
  fetchImpl: async (url) => {
    lookupUrls.push(String(url));
    return { ok: true, status: 200, json: async () => [] };
  }
});
const syncPageTools = async () => {
  swPages.schedulePageToolsSync();
  swPages.schedulePageToolsSync();
  await swPages.waitForPageToolsSync();
};
await syncPageTools();
assert.equal(registerCalls, 1);
for (const rel of [...registered[0].js, ...registered[0].css]) {
  assert.ok(fs.existsSync(path.join(root, rel)), `Page tools file missing: ${rel}`);
}
pageSettings.pageCheckerEnabled = false;
await syncPageTools();
assert.equal(registered.length, 0, 'switching off unregisters');
pageSettings.pageHighlightEnabled = true;
pageAccess.isGranted = false;
await syncPageTools();
assert.equal(registered.length, 0, 'no site access, no registration');

for (const url of ['https://evil.example/', 'https://www.youtube.com.evil.example/', undefined]) {
  for (const type of ['DSL_GET_VOCABULARY', 'DSL_REMOVE_WORD', 'DSL_EXPLAIN_GRAMMAR', 'DSL_FIX_SENTENCE', 'DSL_CHECK_WRITING', 'DSL_AUTH_STATUS', 'DSL_LOG_EVENT']) {
    assert.equal((await swPages.sendFrom(url, type, {})).error, 'Not allowed', `${type} from ${url}`);
  }
}
assert.equal((await swPages.sendFrom('https://m.youtube.com/watch', 'DSL_GET_VOCABULARY')).ok, true);
assert.equal((await swPages.sendFrom('chrome-extension://test/popup.html', 'DSL_GET_VOCABULARY')).ok, true);
const pageConfig = await swPages.sendFrom('https://news.example/', 'DSL_GET_PAGE_TOOLS_CONFIG');
assert.deepEqual(Object.keys(pageConfig.data).sort(), ['isCheckerOn', 'isHighlightOn', 'savedWords', 'targetLang', 'theme', 'uiLanguage', 'words'], 'no keys or tokens');
await swPages.sendFrom('https://bank.example/', 'DSL_LOOKUP_WORD', { word: 'balance', contextSentence: 'SECRET sentence' });
assert.ok(lookupUrls.length > 0 && lookupUrls.every((url) => !url.includes('SECRET')), 'only the word leaves the page');

// 13d. Service worker: saving a word again from outside YouTube
const swSave = loadServiceWorker({
  settings: { targetLang: 'ja' },
  fetchImpl: geminiReply('{}'),
  vocabulary: [{ id: '1', word: 'run', normalized: 'run', targetLang: 'vi', videoId: 'abc', videoTitle: 'T', timestamp: 9, srsLevel: 2 }]
});
const popupUrl = 'chrome-extension://test/popup.html';
const wordsForJapanese = (await swSave.sendFrom('https://news.example/', 'DSL_GET_PAGE_TOOLS_CONFIG')).data;
assert.deepEqual([[...wordsForJapanese.words], [...wordsForJapanese.savedWords]], [['run'], []], 'saved per target language');
const resaved = (await swSave.sendFrom(popupUrl, 'DSL_SAVE_WORD', { word: 'run', targetLang: 'vi', contextSentence: 'New' })).data.saved;
assert.deepEqual([resaved.videoId, resaved.timestamp, resaved.srsLevel, resaved.contextSentence], ['abc', 9, 2, 'New']);

// 13d-2. Cloud AI does the same jobs as an own key: writing fixes and grammar explanations
const cloudRequests = [];
const loadCloud = (reply, token = 'signed-in') => loadServiceWorker({
  token,
  settings: { translationProvider: 'vps_gemini', serverUrl: 'https://my.example', geminiApiKey: 'GKEY', targetLang: 'vi' },
  fetchImpl: async (url, init) => {
    cloudRequests.push({ url: String(url), init, body: JSON.parse(init.body) });
    return reply;
  }
});
const cloudReply = (text) => ({ ok: true, status: 200, json: async () => ({ ok: true, data: { text } }) });
assert.equal((await loadCloud(cloudReply(fixReply)).fixSentence({ text: 'She go home.', provider: 'vps_gemini' })).corrected, 'She goes home.');
assert.equal((await loadCloud(cloudReply('{"structure":"S + V"}')).explainGrammar({ sentence: 'She goes.' })).structure, 'S + V');
assert.ok(cloudRequests[1].body.maxTokens >= 4000, 'room for a whole grammar explanation');
for (const { url, init, body } of cloudRequests) {
  assert.equal(url, 'https://my.example/dual-subtitle-studio/api/ai/complete');
  assert.equal(init.headers.Authorization, 'Bearer signed-in');
  assert.equal(body.provider, 'gemini');
  assert.ok(!JSON.stringify(init).includes('GKEY'), 'own key is never sent to the server');
}
await assert.rejects(
  loadCloud({ ok: false, status: 404, json: async () => ({ ok: false, error: 'Unknown AI endpoint' }) }).fixSentence({ text: 'Hi', provider: 'vps_claude' }),
  /server does not support this yet/
);
await assert.rejects(loadCloud(cloudReply('{}'), '').fixSentence({ text: 'Hi', provider: 'vps_claude' }), /Sign in/);

// 13e. Service worker: the server address comes from the user, and nothing is sent without one
const serverRequests = [];
const loadWithServer = (settings) => loadServiceWorker({
  settings,
  fetchImpl: async (url) => {
    serverRequests.push(String(url));
    return { ok: true, status: 200, json: async () => ({ ok: true, token: 't', user: {}, data: { sample: 's' } }) };
  }
});
const signIn = (settings) => loadWithServer(settings).sendFrom(popupUrl, 'DSL_AUTH_LOGIN', { email: 'a', password: 'b' });
assert.match((await signIn({})).error, /server address/);
assert.match((await signIn({ serverUrl: 'http://plain.example' })).error, /https/);
assert.equal(serverRequests.length, 0);
assert.equal((await signIn({ serverUrl: 'https://my.example' })).ok, true);
assert.ok(serverRequests.length > 0 && serverRequests.every((url) => url.startsWith('https://my.example/dual-subtitle-backend/api/')));
const oldSettings = { vpsBaseUrl: 'https://old.example/dual-subtitle-studio', vpsPassword: 'p', targetLang: 'vi' };
const migrated = loadWithServer(oldSettings);
await migrated.migrateSettings();
assert.deepEqual({ ...(await migrated.getSettings()) }.serverUrl, 'https://old.example', 'updating keeps the server people already use');
assert.ok(!('vpsPassword' in (await migrated.getSettings())), 'the old password is removed');

// 14. Service worker: first-login migration helpers
assert.deepEqual({ ...swGrammar.parseLegacyVideoCacheKey('UF8uR6Z6KLc|microsoft|vi') }, {
  videoId: 'UF8uR6Z6KLc',
  providerStage: 'free',
  targetLang: 'vi'
});
assert.deepEqual({ ...swGrammar.parseLegacyVideoCacheKey('UF8uR6Z6KLc|vps_claude|vi') }, {
  videoId: 'UF8uR6Z6KLc',
  providerStage: 'ai',
  targetLang: 'vi'
});
const vocabMerge = require(path.join(root, 'shared/vocab-merge.js'));
const mergedVocab = vocabMerge.mergeVocabularyLists(
  [{ id: '1', word: 'Legacy', normalized: 'legacy', srsLevel: 2, createdAt: '2026-12-01T00:00:00Z' }],
  [{ id: '2', word: 'Cloud', normalized: 'cloud', srsLevel: 1, updatedAt: Date.now() }]
);
assert.equal(mergedVocab.length, 2, 'First-login merge must keep both pre-release local words and cloud words');

// 14b. Service worker: saved free lines are reused when the AI fails
const failedAiUrls = [];
const translateWithFailedAi = (isFreeFallbackSkipped) =>
  loadServiceWorker({
    settings: geminiSettings,
    fetchImpl: async (url) => {
      failedAiUrls.push(String(url));
      return { ok: false, status: 503, json: async () => ({}), text: async () => '' };
    }
  }).translateBatch({ cues: [{ id: '1', text: 'Hello' }], targetLang: 'vi', isFreeFallbackSkipped });
const reused = await translateWithFailedAi(true);
assert.equal(reused.fallbackFromAi, true, 'the page still learns that the AI failed');
assert.ok(failedAiUrls.every((url) => url.includes('generativelanguage')), 'no free engine is asked again');
await translateWithFailedAi(false).catch(() => {});
assert.ok(failedAiUrls.some((url) => url.includes('microsoft')), 'a new video still falls back to a free engine');

// 15. Unit test buildWordClip (Listen plays only the target word)
const assertNear = (actual, expected, label) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${label}: expected ${expected}, got ${actual}`);
const clipCue = { start: 1, end: 4 };

const exactClip = practiceUtils.buildWordClip({ start: 2, end: 2.3, isExact: true }, clipCue);
assertNear(exactClip.start, 2, 'clip starts at the word, not before it');
assertNear(exactClip.end, 2.3, 'clip ends where the next word starts');
assertNear(exactClip.playFrom, 1.85, 'muted pre-roll starts 150ms early');
assertNear(exactClip.parkAt, 2.05, 'video parks just inside the word, never on the boundary with the previous word');
assert.equal(exactClip.isApproximate, false);

const shortWordClip = practiceUtils.buildWordClip({ start: 2, end: 2.15, isExact: true }, clipCue);
assertNear(shortWordClip.end, 2.15, 'short words are not padded into the next word');
assertNear(practiceUtils.buildWordClip({ start: 2, end: 2.06, isExact: true }, clipCue).parkAt, 2.03, 'very short word parks at its midpoint');

const lastWordClip = practiceUtils.buildWordClip({ start: 3.6, end: 4, isExact: true }, clipCue);
assertNear(lastWordClip.end, 3.95, 'last word stops before the line ends');

const degenerateClip = practiceUtils.buildWordClip({ start: 2, end: 2.01, isExact: true }, clipCue);
assertNear(degenerateClip.end, 2.12, 'zero-length slot still gets a minimal audible clip');

const firstWordClip = practiceUtils.buildWordClip({ start: 0.05, end: 0.4 }, { start: 0, end: 2 });
assertNear(firstWordClip.playFrom, 0, 'pre-roll never goes below 0');
assert.equal(firstWordClip.isApproximate, true, 'interpolated slots are approximate');

const lineClip = practiceUtils.buildLineClip(clipCue);
assertNear(lineClip.playFrom, 0.85, 'line clip has a muted pre-roll');
assertNear(lineClip.start, 1, 'line clip starts at the line');
assertNear(lineClip.end, 4, 'line clip ends at the line end');
assertNear(lineClip.parkAt, 1.05, 'line clip parks inside the line, not on the previous line boundary');
assert.equal(lineClip.isApproximate, false);
assert.equal(practiceUtils.buildLineClip(null), null);

assert.equal(practiceUtils.buildWordClip(null, clipCue), null);
assert.equal(practiceUtils.buildWordClip({ start: 2, end: 2.3 }, null), null);

// 16. Unit test shared/word-stress.js
const wordStress = require(path.join(root, 'shared/word-stress.js'));
const showStress = (word, ipa) => {
  const stress = wordStress.analyzeWordStress(word, ipa);
  return stress?.syllables?.map((part, i) => (i === stress.stressedIndex ? part.toUpperCase() : part)).join('·') ?? null;
};
const stressCases = [
  ['photograph', '/ˈfəʊ.tə.ˌɡɹɑːf/', 'PHO·to·graph'],
  ['photography', '/fəˈtɒɡɹəfi/', 'pho·TOG·ra·phy'],
  ['Photography', '/fʌtˈɑgrʌfi/', 'pho·TOG·ra·phy'],
  ['understand', '/ʌndɝstˈænd/', 'un·der·STAND'],
  ['beautiful', '/ˈbjuːtɪfəl/', 'BEAU·ti·ful'],
  ['running', '/ˈɹʌnɪŋ/', 'RUN·ning'],
  ['little', '/ˈlɪ.ɾɫ̩/', 'LIT·tle'],
  ['exactly', '/ɪɡˈzæk(t)li/', 'ex·ACT·ly'],
  ['nation', '/ˈneɪ.ʃən/', 'NA·tion'],
  ['obvious', '/ˈɒ.vɪəs/', 'OB·vi·ous'],
  ['sentence', '[ˈsɛntn̩t͡s]', 'SEN·tence'],
  ['nature', '/ˈnæɪ̯tʃə/', 'NA·ture'],
  ['nature', '/ˈneɪ̯tʃə/', 'NA·ture'],
  ['window', '/ˈwɪndəʊ̯/', 'WIN·dow'],
  ['quiet', '/ˈkwaɪ̯ət/', 'QUI·et'],
  ['cat', '/kæt/', null],
  ['fire', '/ˈfaɪə/', null],
  ['photography', '', null],
  ['photography', '/fətɒɡɹəfi/', null],
  ['ice cream', '/ˈaɪs kriːm/', null]
];
for (const [word, ipa, expected] of stressCases) {
  assert.equal(showStress(word, ipa), expected, `stress of ${word} ${ipa}`);
}
const unsplit = wordStress.analyzeWordStress('xqz', '/fəˈtɒɡɹəfi/');
assert.equal(unsplit.syllables, null, 'a spelling that does not match the sounds is never split');
assert.equal('/fəˈtɒɡɹəfi/'.slice(...unsplit.ipaRange), 'ˈtɒɡ');
assert.deepEqual(
  wordStress.getStressPair('Record').map(({ label, syllables, stressedIndex }) => [label, syllables.join('·'), stressedIndex]),
  [['noun', 'rec·ord', 0], ['verb', 're·cord', 1]]
);
assert.equal(wordStress.getStressPair('constructor'), null);

// 20. Vocabulary merge between this browser and the account server
const { isReviewWrite, mergeReviewFields, mergeVocabularyLists, parseTimestampMs } = vocabMerge;
const reviewedAt = (level, reviewed, extra = {}) => ({
  srsLevel: level,
  mastered: level >= 4,
  nextReviewAt: reviewed && reviewed + 1000,
  lastReviewedAt: reviewed,
  ...extra
});
assert.equal(parseTimestampMs('2023-11-14T22:13:20.000Z'), 1700000000000);
for (const bad of ['soon', '', null, undefined, NaN, -5]) assert.equal(parseTimestampMs(bad), 0);
assert.deepEqual(mergeReviewFields(reviewedAt(3, 100), reviewedAt(0, 200)), reviewedAt(0, 200));
assert.deepEqual(mergeReviewFields(reviewedAt(0, 200), reviewedAt(3, 100)), reviewedAt(0, 200));
assert.deepEqual(mergeReviewFields(reviewedAt(0, 200), reviewedAt(3, 200)), reviewedAt(0, 200), 'equal dates keep the server copy');
assert.equal(mergeReviewFields(reviewedAt(3, 0), reviewedAt(1, 0)).srsLevel, 3);
assert.equal(mergeReviewFields(reviewedAt(5, 100), reviewedAt(5, 200, { mastered: false })).mastered, false);
assert.equal(isReviewWrite({ updatedAt: 5000, lastReviewedAt: new Date(4990).toISOString() }), true);
assert.equal(isReviewWrite({ updatedAt: 5000, lastReviewedAt: 1000 }), false);

const localWord = { id: 'local-1', normalized: 'settle', word: 'settle', translation: 'old', updatedAt: 5000, ...reviewedAt(4, 1000) };
const mergeOne = (local, remote) => mergeVocabularyLists(local ? [local] : [], [remote])[0];
const againElsewhere = mergeOne(localWord, { ...localWord, id: 'settle', updatedAt: 9000, ...reviewedAt(0, 8000) });
assert.equal(againElsewhere.srsLevel, 0, 'Again on another device lowers the level here');
assert.equal(againElsewhere.mastered, false);
assert.equal(againElsewhere.id, 'local-1');
const reviewedHere = mergeOne({ ...localWord, ...reviewedAt(2, 4000) }, { ...localWord, translation: 'new', updatedAt: 9000, ...reviewedAt(1, 1000) });
assert.equal(reviewedHere.translation, 'new');
assert.equal(reviewedHere.srsLevel, 2, 'a later review made here is kept');
const olderText = mergeOne({ ...localWord, translation: 'edited here' }, { ...localWord, updatedAt: 3000, ...reviewedAt(0, 2900) });
assert.equal(olderText.translation, 'edited here');
assert.equal(olderText.srsLevel, 0, 'a later review is taken even with older text');
const deletion = { normalized: 'settle', updatedAt: 4000, deletedAt: 4000 };
assert.equal(mergeOne({ ...localWord, ...reviewedAt(2, 5000) }, deletion), undefined, 'a review does not undo a deletion');
assert.equal(mergeOne(localWord, deletion).word, 'settle', 'a word saved again after the deletion stays');

// 21. A change made while a sync is waiting for the server is not lost
{
  const store = {
    dsl_settings: { serverUrl: 'https://example.test' },
    dsl_sync_auth: { token: 't', lastVocabSyncAt: 1 },
    dsl_vocabulary: [{ ...localWord, ...reviewedAt(1, 1000) }]
  };
  const storage = {
    get: async (keys) => structuredClone(Object.fromEntries([keys].flat().filter((k) => k in store).map((k) => [k, store[k]]))),
    set: async (values) => void Object.assign(store, structuredClone(values)),
    remove: async (key) => void delete store[key]
  };
  const anything = new Proxy(function () {}, { get: (_, key) => (key === 'then' ? undefined : anything), apply: () => anything });
  const sandbox = {
    chrome: new Proxy({}, { get: (_, key) => (key === 'storage' ? { local: storage, onChanged: anything } : anything) }),
    DSL_VOCAB_MERGE: vocabMerge,
    DSL_WORD_MEANINGS: wordMeanings,
    fetch: async () => {
      store.dsl_vocabulary = [{ ...store.dsl_vocabulary[0], updatedAt: 7000, ...reviewedAt(2, 7000) }];
      return { ok: true, status: 200, json: async () => ({ ok: true, serverTime: 6000, changes: [] }) };
    },
    console, URL, setTimeout, clearTimeout, TextEncoder, AbortController, AbortSignal, structuredClone
  };
  sandbox.globalThis = sandbox;
  const worker = fs.readFileSync(path.join(root, 'background/service-worker.js'), 'utf8');
  await vm.runInNewContext(`${worker}\nsyncVocabularyWithServer();`, sandbox);
  assert.equal(store.dsl_vocabulary[0].srsLevel, 2, 'a rating made during a sync is kept');
}

// 22. Review cards already answered on another device
const reviewQueue = require(path.join(root, 'shared/review-queue.js'));
const now = 1_800_000_000_000;
assert.equal(reviewQueue.isWordDue({ nextReviewAt: 0 }, now), true);
assert.equal(reviewQueue.isWordDue({ nextReviewAt: new Date(now - 1).toISOString() }, now), true);
assert.equal(reviewQueue.isWordDue({ nextReviewAt: now + 1 }, now), false);
assert.equal(reviewQueue.isWordDue({ nextReviewAt: 0, mastered: true }, now), false);
const queueCards = ['a', 'b', 'c', 'd', 'a'].map((id) => ({ id }));
const latestWords = [{ id: 'a', nextReviewAt: now + 9 }, { id: 'b', nextReviewAt: now + 9 }, { id: 'c', nextReviewAt: 0 }];
assert.deepEqual(
  reviewQueue.dropReviewedCards(queueCards, 1, latestWords, new Set(['a']), now).map(({ id }) => id),
  ['a', 'c', 'a'],
  'answered, removed and no longer due cards go; finished ones and those rated Again stay'
);

// 23. Going to another video: its subtitles are never lost, and the page says that they are loading
class FakeElement {
  constructor(tag = 'div') {
    Object.assign(this, { tag, children: [], dataset: {}, attributes: {}, hidden: false, isConnected: true, text: '', found: {} });
    const classes = new Set();
    this.classes = classes;
    this.classList = {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      contains: (name) => classes.has(name),
      toggle: (name, isOn = !classes.has(name)) => (isOn ? classes.add(name) : classes.delete(name))
    };
    this.style = { setProperty() {}, removeProperty() {} };
  }
  set className(names) { this.classes.clear(); names.split(' ').forEach((name) => this.classes.add(name)); }
  set textContent(text) { this.text = String(text); }
  get textContent() { return this.text || this.children.map((child) => child.textContent ?? '').join(''); }
  setAttribute(name, value) {
    this.attributes[name] = value;
    if (name === 'class') this.className = value;
  }
  getAttribute(name) { return this.attributes[name] ?? null; }
  removeAttribute(name) { delete this.attributes[name]; }
  append(...nodes) { nodes.forEach((node) => this.appendChild(node)); }
  prepend(...nodes) { this.children.unshift(...nodes); }
  appendChild(node) { this.children.push(node); node.parentElement = this; return node; }
  replaceChildren(...nodes) { this.text = ''; this.children = nodes; }
  attachShadow() { this.shadow = new FakeElement(); this.shadow.host = this; return this.shadow; }
  querySelector(selector) { return this.found[selector] ?? null; }
  querySelectorAll() { return []; }
  addEventListener() {}
  removeEventListener() {}
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((child) => child !== this); }
  findByClass(name) {
    if (this.classes.has(name)) return this;
    for (const child of [...this.children, ...(this.shadow ? [this.shadow] : [])]) {
      const match = child.findByClass?.(name);
      if (match) return match;
    }
    return null;
  }
}

async function openWatchPage() {
  const listeners = {};
  const posted = [];
  const intervals = [];
  const batches = [];
  const video = new FakeElement('video');
  Object.assign(video, { currentTime: 0, paused: false, playbackRate: 1 });
  const ccButton = new FakeElement('button');
  ccButton.setAttribute('aria-pressed', 'true');
  const player = new FakeElement();
  player.found = { video, '.ytp-subtitles-button': ccButton };
  const page = {
    location: { href: 'https://www.youtube.com/watch?v=first', hostname: 'www.youtube.com' },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener: (type, handler, options) => {
      (listeners[type] ??= []).push(handler);
      options?.signal?.addEventListener('abort', () => {
        listeners[type] = listeners[type].filter((kept) => kept !== handler);
      });
    },
    removeEventListener() {},
    postMessage: (message) => posted.push(message)
  };
  const context = {
    ...page,
    document: {
      title: 'Talk - YouTube',
      documentElement: new FakeElement(),
      body: new FakeElement(),
      createElement: (tag) => new FakeElement(tag),
      createElementNS: (_, tag) => new FakeElement(tag),
      createDocumentFragment: () => new FakeElement(),
      createTextNode: (text) => ({ textContent: text }),
      querySelector: (selector) => (selector.startsWith('#movie_player') ? player : null),
      addEventListener() {}
    },
    chrome: {
      storage: { local: { get: async () => ({}), set: async () => {} }, onChanged: { addListener() {} } },
      runtime: {
        id: 'test',
        getURL: () => 'chrome-extension://test/',
        // Translations never arrive: the previous video is still being translated when the learner moves on
        sendMessage: ({ type, payload }) => {
          if (type === 'DSL_TRANSLATE_BATCH') batches.push(payload.cues[0].text);
          return type === 'DSL_TRANSLATE_BATCH' ? new Promise(() => {}) : Promise.resolve({ ok: false });
        }
      }
    },
    MutationObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: () => 0,
    setInterval: (tick, ms) => intervals.push({ tick, ms }),
    clearInterval: (id) => { if (intervals[id - 1]) intervals[id - 1].tick = () => {}; },
    setTimeout: (callback, ms) => setTimeout(callback, Math.min(ms, 1)),
    clearTimeout, console, URL, TextEncoder, AbortController
  };
  context.window = context;
  context.globalThis = context;
  vm.createContext(context);
  for (const file of manifest.content_scripts.find(({ js }) => js.includes('content/content.js')).js) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  }
  const settle = () => new Promise((resolve) => setTimeout(resolve, 15));
  await settle();
  const progress = player.findByClass('dsl-progress-wrap');
  return {
    player, posted, batches, progress, video, ccButton, settle, listeners,
    /** What Chrome does to the copy on an open page when the extension is updated. */
    updateExtension: () => {
      const fail = () => { throw new Error('Extension context invalidated.'); };
      context.chrome.runtime = { id: undefined, getURL: fail, sendMessage: fail };
      context.chrome.storage.local = { get: fail, set: fail };
    },
    label: () => (progress.hidden ? '' : progress.findByClass('dsl-progress-label').textContent),
    wait: (ms) => {
      for (const interval of intervals) for (let passed = 0; passed < ms; passed += interval.ms) interval.tick();
    },
    changeUrl: (id) => (context.location.href = `https://www.youtube.com/watch?v=${id}`),
    finishNavigation: () => listeners['yt-navigate-finish'].forEach((handler) => handler()),
    receive: async (message) => {
      listeners.message.forEach((handler) => handler({ source: vm.runInContext('window', context), data: { source: 'DSL_PAGE_BRIDGE', ...message } }));
      await settle();
    }
  };
}

{
  const createTrack = (id, line) => ({
    type: 'TIMEDTEXT',
    url: `https://www.youtube.com/api/timedtext?v=${id}`,
    body: JSON.stringify({
      events: [0, 1, 2].map((n) => ({ tStartMs: n * 3000, dDurationMs: 2900, segs: [{ utf8: `${line} ${n}` }] }))
    })
  });

  const page = await openWatchPage();
  page.wait(500);
  assert.equal(page.label(), 'Loading subtitles', 'the first video says that it is loading');
  await page.receive(createTrack('first', 'Old line'));
  assert.equal(page.label(), '0%');

  // YouTube often sends the new subtitles before it says that the page has changed
  page.changeUrl('second');
  await page.receive(createTrack('second', 'New line'));
  page.finishNavigation();
  await page.settle();
  page.wait(500);
  assert.equal(page.label(), '0%', 'subtitles that came early are kept');
  assert.ok(page.batches.some((text) => text.startsWith('New line')), 'the new video does not wait for the translations of the old one');

  // They come even before the address has changed: the page bridge still has them
  page.posted.length = 0;
  page.changeUrl('third');
  page.finishNavigation();
  assert.equal(page.label(), 'Loading subtitles', 'the sign is there at once, not the old percentage');
  assert.ok(page.progress.classList.contains('is-loading'));
  assert.deepEqual(page.posted.map(({ type }) => type), ['READY']);
  await page.receive(createTrack('second', 'New line'));
  assert.equal(page.label(), 'Loading subtitles', 'subtitles of another video do not count');
  await page.receive(createTrack('third', 'Third line'));
  assert.equal(page.label(), '0%');
  assert.ok(!page.progress.classList.contains('is-loading'));

  // Nothing is loading while captions are off, during an advert, or when YouTube refused
  page.changeUrl('fourth');
  page.finishNavigation();
  page.ccButton.setAttribute('aria-pressed', 'false');
  page.wait(60_000);
  assert.equal(page.label(), '');
  page.ccButton.setAttribute('aria-pressed', 'true');
  page.player.classList.add('ad-showing');
  page.wait(60_000);
  assert.equal(page.label(), '');
  page.player.classList.remove('ad-showing');
  page.wait(500);
  assert.equal(page.label(), 'Loading subtitles', 'time without captions is not counted');
  page.wait(60_000);
  assert.equal(page.label(), '', 'a live stream has no list of subtitles, so the sign goes away');

  page.changeUrl('fifth');
  page.finishNavigation();
  await page.receive({ type: 'TIMEDTEXT_REFUSED', url: 'https://www.youtube.com/api/timedtext?v=fifth', status: 429 });
  page.wait(500);
  assert.equal(page.label(), '', 'refused subtitles are not loading any more');
}

// Updating a Safari project changes the extension's files and the version, never the signing settings
{
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'watchword-safari-'));
  try {
    const settings = (projectVersion) =>
      `"PRODUCT_BUNDLE_IDENTIFIER": "my.own.id", "DEVELOPMENT_TEAM": "ABCDE12345", "MARKETING_VERSION": "${projectVersion}"\n` +
      `PRODUCT_BUNDLE_IDENTIFIER = my.own.id; DEVELOPMENT_TEAM = ABCDE12345; MARKETING_VERSION = ${projectVersion};`;
    const projectFile = path.join(folder, 'App.xcodeproj', 'project.xcproj');
    const resources = path.join(folder, 'App Extension', 'Resources');
    fs.mkdirSync(path.dirname(projectFile), { recursive: true });
    fs.mkdirSync(path.join(resources, 'popup'), { recursive: true });
    fs.writeFileSync(projectFile, settings('1.0'));
    fs.writeFileSync(path.join(resources, 'popup', 'removed-long-ago.js'), '');

    updateSafariProject({ projectFile, resources });

    const { key, ...safariManifest } = manifest;
    assert.equal(fs.readFileSync(projectFile, 'utf8'), settings(manifest.version), 'only the version changes');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(resources, 'manifest.json'), 'utf8')), safariManifest);
    assert.ok(fs.existsSync(path.join(resources, 'content', 'content.js')));
    assert.ok(!fs.existsSync(path.join(resources, 'popup', 'removed-long-ago.js')), 'files that are gone do not stay behind');

    fs.writeFileSync(projectFile, 'no version here');
    fs.writeFileSync(path.join(resources, 'manifest.json'), 'untouched');
    assert.throws(() => updateSafariProject({ projectFile, resources }), /MARKETING_VERSION/);
    assert.equal(fs.readFileSync(path.join(resources, 'manifest.json'), 'utf8'), 'untouched', 'nothing changes when it cannot finish');
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

// Languages: every text has a translation, and only fixed texts are translated
{
  const textsVi = require(path.join(root, 'shared/texts-vi.js'));
  const { setLanguage, translate } = require(path.join(root, 'shared/language.js'));
  const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
  const unescape = (text) => text.replace(/\\(.)/g, '$1');
  const isKnown = (text) => Object.hasOwn(textsVi, text);

  const uiFiles = [...jsFiles.filter((rel) => /^(popup|content|shared)\//.test(rel) && rel !== 'shared/texts-vi.js')];
  const uiSource = uiFiles.map(read).join('\n');
  const used = [...uiSource.matchAll(/translate\(\s*(?:[\w?.[\]]+ \|\| )?(['"])((?:(?!\1)[^\\\n]|\\.)+)\1/g)].map((m) => unescape(m[2]));
  assert.ok(used.length > 150, 'the texts of the interface are found');
  assert.deepEqual([...new Set(used.filter((text) => !isKnown(text)))], [], 'every translate() needs a Vietnamese text');

  const decode = (text) => text.replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const body = popupHtml.slice(popupHtml.indexOf('<body'), popupHtml.indexOf('<script'));
  const shown = [
    ...[...body.matchAll(/>([^<>]+)</g)].map((m) => decode(m[1])),
    ...[...body.matchAll(/(?:title|placeholder|aria-label)="([^"]+)"/g)].map((m) => decode(m[1]))
  ].filter((text) => /[a-z]{2}/i.test(text));
  const sameInEveryLanguage = ['Watchword CC', 'CSV', 'Anki', 'pitch', 'https://', 'sk-ant-...', 'AIza...',
    'She made a great pitch to the investors.', 'I am agree with you, he have a good idea.'];
  assert.deepEqual(shown.filter((text) => !isKnown(text) && !sameInEveryLanguage.includes(text)), [], 'every text of popup.html needs a Vietnamese text');

  const labels = [...read('shared/constants.js').matchAll(/label: '([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(labels.filter((text) => !isKnown(text) && !/^Gemini 4 \w+$/.test(text)), [], 'every choice in Settings needs a Vietnamese text');

  const forDevelopers = /^(Empty (Microsoft|sentence|word)|Invalid Microsoft|Unknown writing|Unsupported|Word (id )?is required|Not allowed)/;
  const errors = [...read('background/service-worker.js').matchAll(/new Error\('([^']+)'\)/g)].map((m) => m[1]);
  assert.deepEqual(errors.filter((text) => !isKnown(text) && !forDevelopers.test(text)), [], 'every error a user can see needs a Vietnamese text');
  for (const [, problem] of read('shared/text-utils.js').matchAll(/=> `\$\{name\}([^`]+)`/g)) {
    assert.ok(isKnown(`{name}${problem}`), `"{name}${problem}" needs a Vietnamese text`);
  }

  const listValues = (text) => [...text.matchAll(/\{\w+\}/g)].map(([value]) => value).sort();
  for (const [english, vietnamese] of Object.entries(textsVi)) {
    assert.deepEqual(listValues(vietnamese), listValues(english), `"${english}" must keep its values`);
  }

  assert.equal(setLanguage('vi'), 'vi');
  assert.equal(translate('Save {word} to vocabulary', { word: 'pitch' }), 'Lưu pitch vào từ vựng');
  assert.equal(translate('Quota exceeded for model x'), 'Quota exceeded for model x', 'messages from a server stay as they are');
  assert.equal(setLanguage('en'), 'en');
  assert.equal(translate('Save {word} to vocabulary', { word: 'pitch' }), 'Save pitch to vocabulary');

  const scripts = manifest.content_scripts.find(({ js }) => js.includes('content/content.js')).js;
  assert.ok(scripts.indexOf('shared/texts-vi.js') < scripts.indexOf('shared/language.js'), 'the texts load first');
  assert.ok(scripts.indexOf('shared/language.js') < scripts.indexOf('shared/word-stress.js'), 'the language loads before what uses it');
}

// An update while a video is open: the old copy must stop quietly, and for good
{
  const page = await openWatchPage();
  page.wait(1500);
  const overlays = () => page.player.children.filter(({ id }) => id === 'dsl-overlay-host').length;
  assert.equal(overlays(), 1);
  const [reportError] = page.listeners.error;
  page.updateExtension();
  assert.doesNotThrow(() => reportError({ error: new Error('of YouTube'), message: '' }), 'reporting an error must not fail itself');
  page.wait(1500);
  assert.equal(overlays(), 0, 'the overlay goes away');
  assert.deepEqual(Object.values(page.listeners).flat(), [], 'nothing on the page listens any more');
  page.finishNavigation();
  page.wait(3000);
  await page.settle();
  assert.equal(overlays(), 0, 'it does not come back with the next video');
}

// The guide: complete in both languages, with its clips, and opened once
{
  const topics = require(path.join(root, 'popup/guide/guide-content.js'));
  const { findGuideItems, splitBold } = require(path.join(root, 'popup/guide/guide-utils.js'));
  const items = topics.flatMap((topic) => topic.items);
  const listNames = (texts) => [...new Set(texts.join(' ').match(/\*\*[^*]+\*\*/g))].sort();

  for (const list of [topics, items]) assert.equal(new Set(list.map(({ id }) => id)).size, list.length, 'guide ids must be unique');
  for (const { id, title, steps, note, link } of items) {
    assert.ok(title.en && title.vi, `${id} needs a title in both languages`);
    assert.ok(steps.en.length > 0 && steps.en.length === steps.vi.length, `${id} needs the same steps in both languages`);
    assert.deepEqual(listNames(steps.vi), listNames(steps.en), `${id} must name the same buttons in both languages`);
    assert.deepEqual(listNames([note?.vi || '']), listNames([note?.en || '']), `the note of ${id} must name the same buttons`);
    if (link) assert.match(link.url, /^https:\/\//);
  }
  const wantedClips = items.flatMap(({ clip }) => (clip ? [`${clip.name}.jpg`, `${clip.name}.mp4`] : []));
  const clips = fs.readdirSync(path.join(root, 'popup/guide/clips')).filter((name) => name !== '.DS_Store');
  assert.deepEqual(clips.sort(), wantedClips.sort(), 'every clip is used, and none is missing');

  assert.deepEqual(findGuideItems(topics, 'tieng viet key gemini', 'vi').length > 0, false, 'every word must match');
  assert.ok(findGuideItems(topics, 'cham lai', 'vi').some(({ id }) => id === 'speed'), 'accents do not matter');
  assert.deepEqual(splitBold('Press **R**.').map(({ text, isBold }) => [text, isBold]), [['Press ', false], ['R', true], ['.', false]]);

  const guideHtml = fs.readFileSync(path.join(root, 'popup/guide/guide.html'), 'utf8');
  assert.doesNotMatch(guideHtml, /<script(?![^>]*\bsrc=)[^>]*>/i, 'Inline <script> not allowed in MV3');
  for (const [, file] of guideHtml.matchAll(/(?:src|href)="((?!https:)[^"]+)"/g)) {
    assert.ok(fs.existsSync(path.join(root, 'popup/guide', file)), `the guide needs ${file}`);
  }

  const install = (settings, reason) => loadServiceWorker({ settings, fetchImpl: async () => { throw new Error('offline'); }, pageAccess: { scripting: { getRegisteredContentScripts: async () => [], unregisterContentScripts: async () => {} } } }).install(reason);
  assert.deepEqual([...(await install(undefined, 'install'))], ['chrome-extension://test/popup/guide/guide.html'], 'opens after the first installation');
  assert.deepEqual([...(await install({ theme: 'dark' }, 'install'))], [], 'stays closed when a new version is loaded');
  assert.deepEqual([...(await install(undefined, 'update'))], [], 'stays closed after an update');
}

console.log('✅ All manifest, icon, syntax, CSP, and unit checks passed!');
