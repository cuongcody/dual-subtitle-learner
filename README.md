🌐 **English** | [Tiếng Việt](README.vi.md)

# Watchword CC

*Formerly Dual Subtitle Learner for YouTube.*

A multi-browser Web Extension (Manifest V3) for **Chrome, Microsoft Edge, Brave, Opera, Vivaldi, Firefox (Desktop & Android), and Safari (macOS & iOS/iPadOS)** that displays **dual subtitles** on YouTube with **Standard IPA phonetics**, **Karaoke word highlight**, **0ms background pre-translation**, and **click-to-lookup vocabulary learning**.

## Features

- **Real-Time Dual Subtitles + 0ms Pre-Translation**: Pre-translates upcoming lines in the background (even while paused) with a circular `%` progress indicator and a local cache of up to 50 transcripts, reused when the AI is unavailable.
- **Free & AI Translation Engines**:
  - **Free**: Microsoft Translate (Natural — Default), Google Translate, and Chrome Built-in Offline Translator.
  - **AI**: Cloud AI (with an allowed account) or BYOK Gemini / Claude API keys with automatic Microsoft Translate fallback when offline/unavailable.
- **Standard IPA Phonetics & Karaoke Highlight**: Per-word IPA pronunciation (Datamuse CMU 134k+ dictionary) and real-time word-by-word highlight synced to speech.
- **Click / Shift+Click Word & Phrase Lookup**: Auto-pauses video, looks up meaning in sentence context, and auto-saves to your Vocabulary Book with Cloze Review + SRS + Anki `.tsv` / CSV export.
- **Add Words Yourself**: Type a word or short phrase in the popup's Words tab, look up its meaning, then save it.
- **Full Visual Customization**: Custom source/target/highlight/background colors, opacity (0–100%), draggable overlay, and keyboard shortcuts (`A/S/D/V`).
- **Loop & Slow Down**: Loop any subtitle line (`R` or 🔁) and slow playback to 0.75× / 0.5× to catch fast speech.
- **Word Stress**: The lookup card splits English words into syllables and highlights the stressed one (pho · **TOG** · ra · phy), with both versions for noun/verb pairs like *record*.
- **Speaking Score**: Click any word to highlight and practise saying it (double-click to look up meaning), or press 🎤 to speak the whole line and get a word-by-word % score (Chrome, Edge, Safari).
- **AI Grammar Breakdown**: One click in the word popup explains the sentence's structure, tense and idioms in your language (needs Claude or Gemini).
- **Write Tab — Sentence Fixer**: Paste a sentence in the popup to fix its grammar and spelling, see why, get a translation, and click any word to save it. Choose who checks: **Free** (LanguageTool plus an offline checker, English only), or **Claude** / **Gemini** with your own key for any language plus formal, casual, clearer and IELTS band versions. The AI you choose under Settings → AI & translation is used for subtitles, lookups, grammar and writing.
- **On Other Websites (optional, off by default)**: Underlines English spelling and grammar mistakes while you type (checked on your device), highlights your saved words on any page, and looks up any word on double-click.
- **Mobile Phone Layout (`m.youtube.com`)**: Portrait subtitle strip under the video + landscape fill-screen mode (`⛶` button) with tap-to-lookup dictionary and in-popup `🎤` word practice for iPhone Safari & Firefox Android.
- **Account Login & Cloud Sync**: Optional Register / Sign In (`dual-subtitle-backend`) to sync your Vocabulary Book (with SRS progress & deletions) and YouTube video transcripts across all your devices.
- **Guide**: Opens after the first installation, and from Settings → Shortcuts & help. It shows every feature step by step with short clips, in English and Vietnamese.

## Supported Browsers & Installation

Download the latest browser packages from [GitHub Releases](https://github.com/cuongcody/dual-subtitle-learner/releases):

- **Chrome / Brave / Opera / Vivaldi / Arc / Cốc Cốc**:
  - Download `dual-subtitle-learner-v<VER>-chrome.zip`, unzip it, open `chrome://extensions/` (or `brave://extensions/`), enable **Developer mode**, and click **Load unpacked**.
- **Microsoft Edge**:
  - Download `dual-subtitle-learner-v<VER>-edge.zip`, unzip it, open `edge://extensions/`, enable **Developer mode**, and click **Load unpacked**.
  - **To update, never remove the old version**: removing it is what deletes your settings. Unzip the new version, click **Load unpacked** again and choose the new folder. It takes the place of the old one and keeps your settings, words and login. (Coming from 2.8.0 or older, set it up one last time: those versions got a new ID from every folder.)
- **Mozilla Firefox (Desktop & Android 128+)**:
  - Download `dual-subtitle-learner-v<VER>-firefox.zip`. On Desktop, open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → select `manifest.json` inside the unzipped folder (or the `.zip`).
- **Safari (macOS & iOS/iPadOS)**:
  - Run `./scripts/convert-safari-macos.sh` (macOS) or `./scripts/convert-ios-safari.sh` (iOS/iPadOS), then build & run in Xcode. Run it again after every update: it only replaces the extension's files and the version, and keeps your signing team and app IDs.

**On a phone or a TV?** See [docs/mobile-and-tv-setup.md](docs/mobile-and-tv-setup.md) for step-by-step setup on iPhone, Android and TV.

## Build & Verification

```bash
# Run all manifest, syntax, CSP, and unit checks
node scripts/verify.mjs

# Build Chrome, Edge, and Firefox packages into dist/
./scripts/package.sh
```

## Credits

Offline grammar checking by [Harper](https://writewithharper.com) 3.2.0 (Automattic), used under the [Apache License 2.0](vendor/harper/LICENSE). The free check in the Write tab also uses the public [LanguageTool](https://languagetool.org) API.
