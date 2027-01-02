# Chrome Web Store Listing — Watchword CC

> Last Updated: 2026-12-24
> Upload the `-store.zip` file. The store refuses the `key` that gives the other packages their fixed ID.

## Store Listing

**Extension Name** [REQUIRED]
Watchword CC: Dual Subtitles, Vocabulary & Writing

**Short Description** [REQUIRED]
Learn a language as you watch, read and write: dual YouTube subtitles, word lookup, saved vocabulary and writing correction.

**Detailed Description** [REQUIRED]
Learn new languages naturally while watching YouTube with real-time bilingual subtitles and one-click contextual vocabulary saving.

Key Features
Display two subtitle lines simultaneously on YouTube videos (original captions + translated line in Vietnamese, English, Japanese, Korean, Chinese, French, German, Spanish, Thai, Indonesian, or Russian).
Click any word directly on the subtitle to view its translation, part-of-speech meanings, IPA pronunciation, audio playback, and the current sentence context.
Automatically pause the video while you inspect a word and resume playback when you close the dictionary card.
Save new words to your personal vocabulary book along with the video title and exact timestamp link so you can jump back to that moment anytime.
Automatically underline words you have already saved whenever they appear again in subtitles.
Search, filter (All, Learning, Mastered), pronounce, and export your entire vocabulary list to CSV for Excel, Google Sheets, or Anki.
Fix a sentence in the Write tab: correct grammar and spelling, see why, and get a translation.
Optionally check your English writing and highlight your saved words on other websites. Off until you turn it on.
Toggle dual subtitles on or off directly from the YouTube player bar with the built-in DS button, working in standard, theater, and fullscreen modes.

How to Use
1. Open any YouTube video and turn on captions using YouTube's CC button.
2. Dual subtitles appear automatically below the video.
3. Click any word on the original subtitle line to see its meaning in context and save it to your vocabulary list.
4. Click the extension icon in your toolbar to change target language, adjust subtitle font size, or manage and export your saved words.

Privacy
No account, no API key, and no tracking required. Your settings and saved vocabulary stay on your device unless you create an optional account to sync words and video transcripts. Caption text and clicked words are sent to translation and dictionary services to display meanings.

Disclaimer: Watchword CC is an independent tool and is not affiliated with, endorsed by, or sponsored by YouTube or Google.

**Category** [REQUIRED]
Productivity

**Single Purpose** [REQUIRED]
Helps people learn a language from the videos they watch, the pages they read and the text they write: bilingual YouTube subtitles, word lookup with a personal vocabulary, and writing correction.

**Primary Language** [REQUIRED]
English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `icons/icon-128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 | ⬜ Not created | `store-assets/screenshot-1-dual-sub.png` |
| Screenshot 2 [RECOMMENDED] | 1280×800 | ⬜ Not created | `store-assets/screenshot-2-word-lookup.png` |
| Screenshot 3 [RECOMMENDED] | 1280×800 | ⬜ Not created | `store-assets/screenshot-3-vocab-popup.png` |
| Small Promo Tile [RECOMMENDED] | 440×280 | ⬜ Not created | `store-assets/promo-small-440x280.png` |

### Screenshot Notes
- **Screenshot 1 (`1280×800`)**: YouTube video playing with English captions on top and Vietnamese translated captions directly underneath, highlighting the `DS` toggle button in the player bar.
- **Screenshot 2 (`1280×800`)**: Video paused after clicking a word on the subtitle, showing the contextual dictionary card with IPA phonetic, audio button, meanings, sentence context, and `+ Save to Vocabulary` button.
- **Screenshot 3 (`1280×800`)**: Extension popup open on the `Vocabulary` tab showing saved words, search bar, `All / Learning / Mastered` filters, YouTube timestamp links, and `Export CSV` button.

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `storage` | permissions | Stores the user's subtitle preferences (target language, source language, font size, auto-pause toggle) and personal saved vocabulary book locally on the device. |
| `scripting` | permissions | Adds the optional writing checker and saved-word highlights to other websites, only after the user turns them on and grants access. |
| `https://*/*`, `http://*/*` | optional_host_permissions | Off by default. Requested when the user turns on "Check my writing" or "Highlight my saved words". Typed text is checked on the device and never sent. A double-click sends only that word for lookup. |
| `https://translate.googleapis.com/*` | host_permissions | Translates active YouTube subtitle lines and clicked words into the user's chosen target language (default free context-aware mode). |
| `https://edge.microsoft.com/*`, `https://api-edge.cognitive.microsofttranslator.com/*` | host_permissions | Optional free translation engine (Microsoft Translate) when selected by the user in Settings. |
| `https://api.dictionaryapi.dev/*`, `https://api.datamuse.com/*` | host_permissions | Retrieves English IPA phonetics (CMU Pronouncing Dictionary 134k+ words), audio pronunciation links, and dictionary definitions for subtitles and word lookup. |
| `https://generativelanguage.googleapis.com/*` | host_permissions | Optional: when the user supplies their own Google Gemini API key and selects Gemini AI mode, translates subtitles and explains clicked words using video context. |
| `https://api.anthropic.com/*` | host_permissions | Optional: when the user supplies their own Anthropic Claude API key and selects Claude AI mode, translates subtitles and explains clicked words using video context. |
| `https://www.youtube.com/*`, `https://m.youtube.com/*` | content_scripts | Reads active YouTube caption text on desktop and mobile video players, renders the dual-subtitle overlay and clickable word lookup card, and adds a quick toggle button to the player controls. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** Yes. Caption text and words are sent to translation and dictionary services. Text the user checks in the Write tab is sent to LanguageTool, or to the user's chosen AI. If the user creates an optional account, their email, vocabulary, video transcripts and a log of errors and actions are stored on the server whose address they enter.

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|-----------|------------------------|---------|---------------------------|
| Personally identifiable info | Yes (email, optional account only) | Yes (to the server the user connects to) | Account sign-in | No |
| Health info | No | No | — | No |
| Financial info | No | No | — | No |
| Authentication info | Yes (password, optional account only) | Yes (to the server the user connects to) | Account sign-in | No |
| Personal communications | No | No | — | No |
| Location | No | No | — | No |
| Web history | No | No | — | No |
| User activity | Yes (videos opened, words saved and errors, optional account only) | Yes (to the server the user connects to) | Finding problems | No |
| Website content | Yes (caption text, video title and ID, clicked words) | Yes (to the services listed above; with an account, also to the server the user connects to) | Subtitle translation, dictionary lookup and optional sync | Only to the translation and dictionary APIs to fulfill user-requested lookups |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
`https://<your-domain-or-github-pages-url>/privacy` *(Host `PRIVACY.md` on GitHub Pages or your website before submitting — must return HTTP 200)*

## Distribution

**Visibility**: Public
**Regions**: All regions

## Developer Info

**Publisher Name** [REQUIRED]
`<Your Chrome Web Store Developer Name>`

**Contact Email** [REQUIRED]
`<your-email@example.com>`

**Support URL / Email** [RECOMMENDED]
`<https://github.com/cuongcody/dual-subtitle-learner/issues>`

**Homepage URL** [RECOMMENDED]
`<https://github.com/cuongcody/dual-subtitle-learner>`

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 2.11.1 | 2027-01-02 | After an update, YouTube tabs that are still open no longer report "Extension context invalidated" or keep a button that does nothing. | Draft |
| 2.11.0 | 2027-01-02 | Menus and messages in English or Vietnamese. The Words tab also shows the stressed part, other meanings, the use in your sentence and the grammar. The tools for other websites leave the Watchword website alone. | Draft |
| 2.10.1 | 2026-12-31 | Shows your saved subtitles when YouTube sends an empty subtitle file. Counts the syllables of words like "nature" correctly. | Draft |
| 2.10.0 | 2026-12-31 | Adding a word shows several meanings with explanations and examples, or the exact one from your sentence. Saved meanings can be corrected. English definitions no longer belong to another meaning. | Draft |
| 2.9.0 | 2026-12-31 | A guide to every feature, step by step with short clips, in English and Vietnamese. It opens once after the first installation. | Draft |
| 2.8.1 | 2026-12-30 | Shows "Loading subtitles" when you change to another video. A fixed ID for the GitHub version, so its settings stay when you update. | Draft |
| 2.8.0 | 2026-12-30 | Says why AI did not translate and tries it again. Drag over words to look up a phrase; saved phrases are underlined. With an account, a log of problems for the server's Logs page. Privacy policy updated. | Draft |
| 2.7.0 | 2026-12-30 | New colors from the Watchword icon, and a light and a dark theme that follow your device or your choice. | Draft |
| 2.6.1 | 2026-12-30 | When YouTube limits subtitles, your saved copy is shown, or a message says why there are none. Saved videos remember who translated them. | Draft |
| 2.6.0 | 2026-12-29 | Add words yourself: type a word or short phrase in the Words tab, look up its meaning, then save it. | Draft |
| 2.5.1 | 2026-12-29 | Flashcard reviews stay correct across devices: pressing Again is no longer undone by syncing, due dates are kept, and opening the popup shows reviews made elsewhere. | Draft |
| 2.5.0 | 2026-12-29 | Word lookup shows which syllable to stress, with both versions for noun/verb pairs. Translated subtitles are kept when Cloud AI is unavailable, so reloading a video no longer translates it again. | Draft |
| 2.4.0 | 2026-12-24 | Faster AI: the Write tab shows the correction first and fills in the rest, the dictionary shows before the AI meaning, repeated lookups are instant, and grammar explanations are no longer cut off. | Draft |
| 2.3.0 | 2026-12-24 | One AI choice for subtitles, word lookup, grammar and writing, set up in one place. Cloud AI now covers grammar and the Write tab, and uses the account sign-in instead of a password. | Draft |
| 2.2.0 | 2026-12-24 | No server is built in any more: sync and Cloud AI use the server address the user enters in Settings. One less site permission. Privacy policy updated. | Draft |
| 2.1.0 | 2026-12-24 | Write tab: rewrite a sentence for chosen IELTS bands (5.5 to 8.0) with your own Claude / Gemini key, and edit any version. New AI keys section in Settings; the Write tab shows only the checkers that are set up. | Draft |
| 2.0.0 | 2026-12-24 | New name and logo: Watchword CC (formerly Dual Subtitle Learner). Redesigned popup with grouped settings. New Write tab: fixes grammar and spelling, explains the changes and translates, with a free English check (offline checker plus LanguageTool) or your own Claude / Gemini key for any language and formal, casual and clearer versions. Optional tools for other websites, off by default: on-device writing checker, saved-word highlights and double-click lookup. Privacy policy updated. | Draft |
| 1.6.1 | 2026-12-16 | Switched IPA lookup to Datamuse CMU Pronouncing Dictionary (134k+ words, no 429 rate-limit) with timeline batch pre-fetching & startup RAM hydration (4,000-word cache), fixed Windows IPA font rendering, and made Popup Settings open instantaneously on Windows. | Draft |
| 1.6.0 | 2026-12-16 | Added per-word pronunciation guide above English subtitles (Standard IPA default + Auto/Vietnamese/Simple respelling), persistent LRU video translation cache (40 videos, 0ms instant reload), and automatic Microsoft Translate fallback when Cloud/AI is unavailable (auto-recovers on next video when back on allowed network). | Draft |
| 1.5.0 | 2026-12-16 | Added password-protected Private Cloud AI option (Claude & Gemini keys kept securely on server with Home-IP allowlist; no API key stored in browser). | Draft |
| 1.4.0 | 2026-12-16 | Major learner upgrade: Microsoft Translate as default free engine + Chrome Built-in offline Translator, word-by-word Karaoke highlight synced with speech, auto-save on word lookup, Blur translation (V), sentence navigation (A/S/D) & Shadowing auto-pause, multi-word phrase lookup (Shift+Click / drag-select), draggable subtitle overlay, live color & opacity customization, Popup Flashcard Review (Cloze + SRS) & Anki TSV export. | Draft |
| 1.3.0 | 2026-12-16 | Full-timeline batch pre-fetch (0ms instant subtitles with zero mid-reading flicker), sentence-aware Free mode grouping, sequential background translation queue (runs while paused), and interactive circular progress indicator with explanatory hover tooltip. | Draft |
| 1.2.0 | 2026-12-16 | Progressive 2-stage translation (instant Free preview + seamless Claude/Gemini AI upgrade with ✦ badge), latest Claude 5.x & Gemini 3.8 model list + custom model ID support, resilient caption polling and dead-context auto-teardown. | Draft |
| 1.1.1 | 2026-12-16 | Added AI Usage Scope selector (`Subtitles + Word Lookup` vs `Word Lookup Only` hybrid mode) for personal local usage. | Draft |
| 1.1.0 | 2026-12-14 | Context-aware translation engine: rolling 3-line context for free mode, plus optional Bring-Your-Own-Key Gemini AI and Claude AI modes for idiomatic subtitle translation and contextual word/idiom explanations. | Draft |
| 1.0.1 | 2026-12-14 | Major Windows Chrome performance optimization: removed GPU-heavy backdrop-filter over video, scoped MutationObserver strictly to caption container, avoided redundant DOM rebuilds. | Draft |
| 1.0.0 | 2026-12-14 | Initial release: YouTube dual subtitles, click-to-lookup dictionary with context, auto-pause/resume, local vocabulary book with timestamp links and CSV export. | Draft |

## Review Notes

### Known Issues / Limitations
- Dual subtitles require the user to enable YouTube's built-in captions (CC) on videos that provide manual or auto-generated subtitles.
- Pronunciation falls back to browser speech synthesis when a dictionary audio clip is unavailable.
