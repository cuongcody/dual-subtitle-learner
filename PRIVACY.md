# Privacy Policy for Watchword CC

Last updated: December 31, 2026

## Overview

Watchword CC ("the Extension", formerly Dual Subtitle Learner for YouTube) displays bilingual subtitles on YouTube and helps you look up and save vocabulary words. It works without an account. If you choose to create one, your vocabulary and video transcripts sync to a Watchword CC server so you can use them on your other devices. We do not track your browsing activity.

## What Data Is Processed

1. **Preferences and saved vocabulary (stored in your browser)**
   - Your settings, including the translation engine, subtitle appearance and learning options.
   - Words you save, with their translation, pronunciation, definition, example sentence, video title, video ID, timestamp and review progress. Looked-up words are saved automatically unless you turn off "Auto-save looked-up words".
   - Translations of recently watched videos, so they load instantly next time.
2. **Captions and clicked words (sent to translation services)**
   - While dual subtitles are on, the video's caption text is sent to the translation engine you selected. This includes lines you have not reached yet, so translations are ready in time.
   - When you click a word, that word is sent to look up its translation, pronunciation and definition. Its sentence is also sent for translation, or to your AI provider if you use one.
   - English words in the captions are sent to look up their pronunciation when "Show pronunciation above words" is on.
3. **Text in the Write tab (only when you press "Fix it")**
   - If you choose Claude or Gemini, your text is sent to that provider using your own key. If you choose Cloud Claude or Cloud Gemini, it goes through the server you connected to. If the request fails, the free check below is used.
   - If you choose Free, your text is checked inside your browser and, when it is in English, also sent to LanguageTool. The corrected text is sent to the free translation service.
   - Your last text and its result are kept in the browser's memory until you close the browser. They are never synced. If you save a word, the sentence it came from is saved with it.
4. **Other websites (off by default)**
   - The Extension works on websites other than YouTube only if you turn on a tool under "On other websites" and allow access in your browser. You can remove that access at any time.
   - "Check my writing" reads the text box you are typing in and checks it inside your browser. The text is never sent anywhere or stored. Password, search and other single-line fields are never read.
   - "Highlight my saved words" compares the text on the page with your vocabulary inside your browser. When you double-click a word, only that word is sent to the dictionary and translation services. Because of how browsers draw highlights, a website you visit could detect which words on its own page are highlighted.
   - If you press "Save to vocabulary", the word and the sentence around it are saved, and synced if you have an account. Nothing is saved automatically on other websites.
5. **Account and sync data (only if you enter a server address and create an account)**
   - The Extension has no server built in. You enter the address yourself, and it is stored only in your browser.
   - Your email address and password, sent over HTTPS to register and sign in.
   - Your saved vocabulary, as listed above, and the words you delete.
   - For videos you watch with dual subtitles: the video ID, video title, caption text and translations.
   - A log for finding problems: errors, which translator was used, videos opened and words saved, with the time, the extension version, and your browser and system. It never contains passwords, API keys, or text from other websites or the Write tab. The server keeps it for 30 days, and you can delete it on the server's Logs page. The person who runs the server can read it on an admin page to fix problems. That page leaves out which words you saved.
   - Records the server makes itself: when your account was last used; failed sign-ins, with the email address that was entered; errors in the server; and when you deleted your log. Failed sign-ins, errors and deletions are kept for 30 days. If the person who runs the server signs out your devices, sets a new password, or suspends or restores your account, that is recorded too, without a time limit. Deleting your log does not remove these records. Technical error messages can stay longer in the server's own system log; they do not name your account. On the admin page, the person who runs the server sees these records, your name and email address, where you are signed in, and how many words, videos, talks, mistakes and grammar lessons you have saved, but not what is in them.

## How Data Is Stored

Without an account, your settings, vocabulary and cached translations stay in your browser's extension storage (`chrome.storage.local`). AI meanings of recently looked-up words, with their sentences, and your Write tab draft are kept only until you close the browser.

With an account, the data in item 5 is also stored on the server you connected to. Up to 200 log entries wait in your browser until you are signed in and they can be sent. The first time you sign in, words and cached translations already in your browser are uploaded too. Your settings and API keys are not synced.

## Third-Party Services

To provide translations and definitions, the Extension sends caption text, the video title or clicked words to these services:
- **Google Translate** (`https://translate.googleapis.com`) — word lookup, and subtitles when you select it or when another engine is unavailable. See Google's Privacy Policy: https://policies.google.com/privacy
- **Microsoft Translate** (`https://edge.microsoft.com`, `https://api-edge.cognitive.microsofttranslator.com`) — the default subtitle translation engine.
- **Free Dictionary API** (`https://api.dictionaryapi.dev`) — for English IPA phonetics, audio pronunciation URLs, and definitions.
- **LanguageTool** (`https://api.languagetool.org`) — grammar and spelling, only for English text you check with "Free" in the Write tab. See LanguageTool's Privacy Policy: https://languagetool.org/legal/privacy
- **Datamuse API** (`https://api.datamuse.com`) — for English pronunciation.
- **Google Gemini API** (`https://generativelanguage.googleapis.com`) — *optional, only if you select Gemini and enter your own API key*, including text you check with Gemini in the Write tab and sentences you ask to have explained with 🧠 Explain grammar.
- **Anthropic Claude API** (`https://api.anthropic.com`) — *optional, only if you select Claude and enter your own API key*, including text you check with Claude in the Write tab and sentences you ask to have explained with 🧠 Explain grammar.
- **The Watchword CC server you connect to** — *optional*. If your account is allowed to use Cloud AI, the server passes the captions, video title, looked-up words, sentences you ask to have explained and text you check in the Write tab to Claude or Gemini.
- **Your browser's speech recognition service** — *only when you press 🎤*. Audio is processed by the browser vendor (Chrome and Edge send it to Google's / Microsoft's speech service; Safari uses Apple's). The Extension only receives the recognized text, uses it to compute the score locally, and does not store it.

Your optional API keys are stored strictly locally in `chrome.storage.local` and are only sent directly to the respective AI provider when you choose that provider. We do not collect your browsing history or cookies.

## Data Sharing

We do not sell, rent, or share your personal data with third parties for advertising, analytics, or any purpose unrelated to the Extension's core subtitle translation and dictionary features.

## Data Retention and Deletion

Your settings and saved vocabulary remain in your browser until you delete words in the popup, clear the extension's storage, or uninstall the Extension. "Clear cached video translations" removes cached translations from your browser. You can export your vocabulary at any time.

If you have an account, deleting a word also deletes it from sync. Signing out stops syncing and keeps the words in your browser; it does not delete the data stored on the server.

## Changes to This Policy

If our data practices change in future versions, we will update this Privacy Policy and revise the "Last updated" date above.

## Contact

If you have questions about this Privacy Policy, please open an issue at https://github.com/cuongcody/dual-subtitle-learner/issues.
