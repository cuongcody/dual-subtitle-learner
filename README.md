🌐 **English** | [Tiếng Việt](README.vi.md)

# Dual Subtitle Learner for YouTube

A free, zero-API-key Chrome Extension (Manifest V3) that displays **dual subtitles** directly on YouTube videos and lets you **click any word** to understand its meaning in context and save it to your personal vocabulary book.

## Features

- **Real-Time Dual Subtitles**: Turn on YouTube's built-in subtitles (CC) and see your target language (Vietnamese by default, plus 11 other languages) directly beneath the original subtitle.
- **Click-to-Lookup in Context**: Click any word on the subtitle to view its translation, part-of-speech dictionary entries, IPA phonetic, audio pronunciation, and the current video sentence context.
- **Auto-Pause & Resume**: Automatically pauses the video while you inspect a word and resumes when you close the dictionary card.
- **Personal Vocabulary Book**: Save words with their exact YouTube video title and timestamp link (`?t=...s`), highlight saved words in live subtitles, mark words as mastered, search, and **Export to CSV**.
- **Works Everywhere on YouTube**: Supports normal mode, theater mode, fullscreen mode, and includes a quick `DS` toggle button right inside the YouTube player bar.

## Installation (Load Unpacked)

1. Open Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this folder (`dual-subtitle-learner`).
4. Open any YouTube video, turn on **CC** (e.g., English subtitles), and enjoy dual subtitles!

## Verification

```bash
node scripts/verify.mjs
```
