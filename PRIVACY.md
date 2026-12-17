# Privacy Policy for Dual Subtitle Learner for YouTube

Last updated: December 17, 2026

## Overview

Dual Subtitle Learner for YouTube ("the Extension") is designed to display bilingual subtitles on YouTube and help you look up and save vocabulary words. We do not run any backend servers, do not require user accounts, and do not track your browsing activity.

## What Data Is Processed

1. **User Preferences & Saved Vocabulary (Local Only)**
   - Your subtitle settings (enabled state, source language, target language, font size, auto-pause preference, native caption visibility).
   - Words you explicitly save to your vocabulary book, including their translation, phonetic transcription, dictionary definition, example sentence from the video, video title, video ID, and timestamp.
2. **Active Caption Text & Clicked Words (Ephemeral Transmission)**
   - When dual subtitles are enabled on a YouTube video, the currently displayed caption text is sent to translate it into your chosen target language.
   - When you click a word in the subtitle, that word is sent to retrieve its translation, phonetics, and dictionary definitions.

## How Data Is Stored

All user preferences and saved vocabulary are stored strictly locally in your browser using Chrome's local storage (`chrome.storage.local`). We do not collect, sync, or store your data on any developer-owned server.

## Third-Party Services

To provide instant translations and dictionary definitions, the Extension sends only the active subtitle line, recent subtitle context lines, video title, or clicked word to:
- **Google Translate** (`https://translate.googleapis.com`) — default free subtitle and word translation. See Google's Privacy Policy: https://policies.google.com/privacy
- **Microsoft Translate** (`https://edge.microsoft.com`, `https://api-edge.cognitive.microsofttranslator.com`) — *optional free translation engine when selected in Settings*.
- **Free Dictionary API** (`https://api.dictionaryapi.dev`) — for English IPA phonetics, audio pronunciation URLs, and definitions.
- **Google Gemini API** (`https://generativelanguage.googleapis.com`) — *optional, only if you select Gemini AI and enter your own API key in Settings*, including the sentence you ask to have explained with 🧠 Explain grammar.
- **Anthropic Claude API** (`https://api.anthropic.com`) — *optional, only if you select Claude AI and enter your own API key in Settings*, including the sentence you ask to have explained with 🧠 Explain grammar.
- **Your browser's speech recognition service** — *only when you press 🎤*. Audio is processed by the browser vendor (Chrome and Edge send it to Google's / Microsoft's speech service; Safari uses Apple's). The Extension only receives the recognized text, uses it to compute the score locally, and does not store it.

Your optional API keys are stored strictly locally in `chrome.storage.local` and are only sent directly to the respective AI provider when you choose that provider. No personal identifiers, browsing history, cookies, or account credentials are collected by the Extension developer.

## Data Sharing

We do not sell, rent, or share your personal data with third parties for advertising, analytics, or any purpose unrelated to the Extension's core subtitle translation and dictionary features.

## Data Retention and Deletion

Your settings and saved vocabulary remain in your browser until you delete individual words inside the Extension popup, clear extension storage, or uninstall the Extension. You can export your saved vocabulary to CSV at any time from the popup.

## Changes to This Policy

If our data practices change in future versions, we will update this Privacy Policy and revise the "Last updated" date above.

## Contact

If you have questions about this Privacy Policy, please contact: `<your-email@example.com>` (or open an issue at `https://github.com/cuongcody/dual-subtitle-learner/issues`).
