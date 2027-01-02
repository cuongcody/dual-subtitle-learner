(() => {
  if (globalThis.__DSL_CONTENT_LOADED__) return;
  globalThis.__DSL_CONTENT_LOADED__ = true;

  const { getLanguage, setLanguage, translate } = globalThis.DSL_LANGUAGE;
  const { DEFAULT_SETTINGS, STORAGE_KEYS, MESSAGE_TYPES, mergeSettings } = globalThis.DSL_CONSTANTS;
  const {
    MAX_GROUP_WORDS,
    describeAiFailure,
    findSavedGroups,
    normalizeSubtitleText,
    tokenizeSubtitle,
    parseYouTubeTimedText,
    formatPhonetic
  } = globalThis.DSL_TEXT_UTILS;
  const { getNextPlaybackRate, getLoopAction, buildWordClip, buildLineClip, scorePronunciation } =
    globalThis.DSL_PRACTICE_UTILS;
  const { createStressElement } = globalThis.DSL_WORD_STRESS;

  const CLIP_EDGE_LATENCY_SEC = 0.02;
  const CLIP_SEEK_FALLBACK_MS = 300;
  const CLIP_UNMUTE_RESTORE_MS = 150;
  const CLIP_TIMEOUT_SLACK_MS = 800;

  const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition || null;

  // Phones get the mobile site; desktop and iPad (desktop site) keep the in-player overlay
  const IS_PHONE_SITE = location.hostname === 'm.youtube.com';
  const landscapeQuery = window.matchMedia('(orientation: landscape)');
  const SVG_NS = 'http://www.w3.org/2000/svg';
  /** Read now: after an update this page keeps the old copy of the extension, which may not even ask for it. */
  const EXTENSION_URL = chrome.runtime.getURL('');
  /** Ends every listener on the page when this copy stops. */
  const pageListeners = new AbortController();
  const ENTER_FILL_ICON_PATH = 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5';
  const EXIT_FILL_ICON_PATH = 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5';
  const SPEECH_LANGS = {
    auto: 'en-US',
    en: 'en-US',
    ja: 'ja-JP',
    ko: 'ko-KR',
    'zh-CN': 'zh-CN',
    fr: 'fr-FR',
    de: 'de-DE',
    es: 'es-ES'
  };
  const SPEECH_ERROR_MESSAGES = {
    'not-allowed': '🎤 Microphone blocked — allow it for youtube.com in the address bar',
    'service-not-allowed': '🎤 Speech recognition is blocked in this browser',
    'no-speech': "🎤 Didn't hear anything — try again",
    'audio-capture': '🎤 No microphone found',
    network: '🎤 Speech service unreachable — check your connection',
    aborted: '🎤 Cancelled'
  };

  const MAX_CACHE_SIZE = 20000;
  // A video takes two entries when its AI and free lines are both saved
  const MAX_PERSISTED_TRANSCRIPTS = 50;
  // chrome.storage.local caps at 10 MB; leave headroom so vocabulary and settings writes never hit quota
  const MAX_VIDEO_CACHE_BYTES = 4 * 1024 * 1024;
  const PREFETCH_WINDOW_SIZE = 15;
  const NOTICE_MS = 8000;
  const CLICK_AFTER_DRAG_MS = 300;
  const FIRST_AI_RETRY_MS = 60_000;
  const LONGEST_AI_RETRY_MS = 10 * 60_000;
  const PERSIST_INTERVAL_MS = 1500;
  const LOADING_CHECK_MS = 500;
  // A live stream never sends a list of its subtitles, so the loading sign must end
  const LONGEST_LOADING_MS = 20_000;
  const FREE_DEBOUNCE_MS = 100;
  const AI_DEBOUNCE_MS = 320;

  const state = {
    settings: { ...DEFAULT_SETTINGS },
    savedWords: new Set(), // normalized lowercase words
    translationCache: new Map(),
    grammarCache: new Map(),
    ipaCache: new Map(), // normalized word -> IPA string
    ipaRequested: new Set(),
    playerEl: null,
    videoEl: null,
    captionContainerEl: null,
    hostEl: null,
    shadowRoot: null,
    overlayRoot: null,
    sourceLineEl: null,
    targetLineEl: null,
    practiceControlsEl: null,
    speedBtnEl: null,
    loopBtnEl: null,
    micBtnEl: null,
    speechRecognition: null,
    speakingTargetText: '',
    speakingTargetBtn: null,
    speakingTargetWordIdx: -1,
    speakingTargetLineText: '',
    speakingPracticeSeq: 0,
    cancelActiveClip: null, // stops the Listen clip in progress
    isClipPlaying: false,
    wordClickTimer: null,
    scorePanelEl: null,
    scoreLineText: '',
    loopCue: null, // cue object locked for looping, or null
    isSpeedSetByExtension: false,
    popoverEl: null,
    toastEl: null,
    helpEl: null,
    progressEl: null,
    progressRingEl: null,
    progressTextEl: null,
    progressTooltipTitleEl: null,
    progressTooltipMetaEl: null,
    progressTooltipHintEl: null,
    playerToggleBtn: null,
    captionObserver: null,
    playerClassObserver: null,
    currentSourceText: '',
    currentTranslatedText: '',
    currentTranslationIsAi: false,
    blurRevealed: false,
    shadowPausedCueId: -1,
    lastClickedWordIdx: -1,
    pickedWords: { first: -1, last: -1, lineText: '' },
    wordDrag: null,
    wordDraggedAt: 0,
    renderedWordSlots: [], // [{ btn, start, end }] for zero-rebuild karaoke highlight
    lastActiveWordIdx: -1,
    toastTimer: null,
    recentLines: [], // rolling buffer of previous finalized subtitle lines
    timelineVideoId: '',
    timelineCues: [], // full captured video cues: [{ id, start, end, text }]
    activeTimelineIndex: -1,
    prefetchedWindows: new Set(),
    prefetchGeneration: 0,
    prefetchRunGeneration: -1, // the generation whose translations are on their way
    loadingMsLeft: 0, // how long to go on saying that the subtitles are loading
    loadingTimer: null,
    prefetchPausedByUser: false,
    sessionAiFallback: false,
    sessionAiFallbackReason: '',
    aiRetryTimer: 0,
    aiRetryMs: FIRST_AI_RETRY_MS,
    freeEngineInUse: '',
    loadedVideoCacheKey: '',
    isReady: false, // settings are loaded
    refusedVideoId: '', // YouTube would not give this video's subtitles
    noticeRetryTimer: null,
    syncedTranscriptBuckets: new Map(), // storage key -> how much of it the server already has
    persistCacheTimer: null,
    lastRenderedSourceText: '',
    lastSavedWordsVersion: 0,
    savedWordsVersion: 0,
    debounceTimer: null,
    aiDebounceTimer: null,
    translateSeq: 0,
    aiTranslateSeq: 0,
    lookupSeq: 0,
    pausedByLookup: false,
    popoverOpen: false,
    isSignedIn: false,
    lookupPracticeTarget: null, // { text, wordIdx, clip, lineText } for the popup's 🎤 on phones
    phoneLayout: '', // '' | 'panel' | 'fill'
    phoneFillOverride: null, // null follows orientation; true/false after the ⛶ button
    stopPhonePanelSync: null,
    fillBtnEl: null,
    renderScheduled: false,
    attachPollTimer: null,
    captionPollTimer: null
  };

  const SHADOW_STYLES = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }

    .dsl-stage {
      position: absolute;
      left: 50%;
      bottom: 58px;
      transform: translateX(-50%);
      max-width: min(92%, 920px);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      pointer-events: none;
      transition: bottom 0.2s ease;
    }

    .dsl-mobile-pill {
      position: absolute;
      top: 10px;
      right: 10px;
      pointer-events: auto;
      appearance: none;
      border: 1.5px solid rgba(255, 255, 255, 0.75);
      background: rgba(26, 26, 32, 0.72);
      color: #ffffff;
      border-radius: 999px;
      padding: 4px 10px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      cursor: pointer;
      z-index: 70;
    }

    .dsl-mobile-pill.is-active {
      border-color: #45cb7c;
      background: #45cb7c;
      color: #10231a;
    }

    .dsl-mobile-pill[hidden] {
      display: none;
    }

    /* Top-right HUD: Shortcuts Pill + Circular AI Translation Progress Indicator */
    .dsl-top-hud {
      position: absolute;
      top: 12px;
      right: 12px;
      z-index: 68;
      pointer-events: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .dsl-help-wrap,
    .dsl-progress-wrap {
      position: relative;
      pointer-events: auto;
      display: inline-flex;
      flex-direction: column;
      align-items: flex-end;
    }

    .dsl-help-wrap[hidden],
    .dsl-progress-wrap[hidden] {
      display: none;
    }

    .dsl-help-pill {
      appearance: none;
      border: 1px solid rgba(255, 255, 255, 0.18);
      background: rgba(26, 26, 32, 0.84);
      color: #fffdf5;
      border-radius: 999px;
      width: 28px;
      height: 28px;
      padding: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4);
      transition: border-color 0.2s ease, color 0.2s ease;
    }

    .dsl-help-pill:hover,
    .dsl-help-pill:focus-visible {
      border-color: rgba(127, 216, 163, 0.8);
      color: #ffffff;
      outline: none;
    }

    .dsl-help-tooltip {
      position: absolute;
      top: calc(100% + 8px);
      right: 0;
      width: 272px;
      padding: 10px 12px;
      border-radius: 10px;
      background: rgba(26, 26, 32, 0.96);
      border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.55);
      color: #fffdf5;
      font-size: 12px;
      line-height: 1.45;
      text-align: left;
      pointer-events: none;
      opacity: 0;
      transform: translateY(-4px);
      transition: opacity 0.16s ease, transform 0.16s ease;
    }

    .dsl-help-wrap:hover .dsl-help-tooltip,
    .dsl-help-wrap:focus-within .dsl-help-tooltip,
    .dsl-help-wrap.is-open .dsl-help-tooltip {
      opacity: 1;
      transform: translateY(0);
    }

    .dsl-help-list {
      margin: 4px 0 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .dsl-help-row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      color: #bdbdc8;
      font-size: 11.5px;
    }

    .dsl-help-key {
      flex-shrink: 0;
      padding: 1px 6px;
      border-radius: 5px;
      background: rgba(255, 255, 255, 0.1);
      border: 1px solid rgba(255, 255, 255, 0.16);
      color: #8fe0b0;
      font-weight: 700;
      font-size: 10.5px;
    }

    .dsl-progress-pill {
      appearance: none;
      border: 1px solid rgba(255, 255, 255, 0.18);
      background: rgba(26, 26, 32, 0.84);
      color: #fffdf5;
      border-radius: 999px;
      padding: 4px 10px 4px 6px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11.5px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      cursor: pointer;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4);
      transition: opacity 0.2s ease, border-color 0.2s ease;
    }

    .dsl-progress-pill:hover,
    .dsl-progress-pill:focus-visible {
      border-color: rgba(127, 216, 163, 0.8);
      outline: none;
    }

    .dsl-progress-wrap.is-done .dsl-progress-pill {
      border-color: rgba(69, 203, 124, 0.6);
    }

    .dsl-progress-wrap.is-working .dsl-ring-fg {
      stroke: #7fd8a3;
    }

    .dsl-progress-wrap.is-loading .dsl-ring-svg {
      animation: dsl-spin 1s linear infinite;
    }

    .dsl-progress-wrap.is-loading .dsl-progress-pill {
      cursor: default;
    }

    @keyframes dsl-spin {
      from { transform: rotate(-90deg); }
      to { transform: rotate(270deg); }
    }

    @media (prefers-reduced-motion: reduce) {
      .dsl-progress-wrap.is-loading .dsl-ring-svg {
        animation-duration: 4s;
      }
    }

    .dsl-progress-wrap.is-paused .dsl-progress-pill {
      opacity: 0.7;
    }

    .dsl-progress-tooltip {
      position: absolute;
      top: calc(100% + 8px);
      right: 0;
      width: 260px;
      padding: 10px 12px;
      border-radius: 10px;
      background: rgba(26, 26, 32, 0.96);
      border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.55);
      color: #fffdf5;
      font-size: 12px;
      line-height: 1.4;
      text-align: left;
      pointer-events: none;
      opacity: 0;
      transform: translateY(-4px);
      transition: opacity 0.16s ease, transform 0.16s ease;
    }

    .dsl-progress-wrap:hover .dsl-progress-tooltip,
    .dsl-progress-wrap:focus-within .dsl-progress-tooltip {
      opacity: 1;
      transform: translateY(0);
    }

    .dsl-tt-title {
      font-weight: 700;
      color: #ffffff;
      margin-bottom: 3px;
    }

    .dsl-tt-meta {
      color: #8fe0b0;
      font-size: 11.5px;
      margin-bottom: 6px;
    }

    .dsl-tt-desc {
      color: #bdbdc8;
      font-size: 11.5px;
      margin-bottom: 5px;
    }

    .dsl-tt-hint {
      color: #7fd8a3;
      font-size: 11px;
      font-weight: 600;
    }

    .dsl-ring-svg {
      width: 20px;
      height: 20px;
      transform: rotate(-90deg);
      flex-shrink: 0;
    }

    .dsl-ring-bg {
      fill: none;
      stroke: rgba(255, 255, 255, 0.18);
      stroke-width: 2.5;
    }

    .dsl-ring-fg {
      fill: none;
      stroke: #45cb7c;
      stroke-width: 2.5;
      stroke-linecap: round;
      transition: stroke-dashoffset 0.25s ease, stroke 0.25s ease;
    }

    .dsl-progress-wrap.is-done .dsl-ring-fg {
      stroke: #45cb7c;
    }

    .dsl-progress-label {
      color: #fffdf5;
      letter-spacing: 0.02em;
    }

    .dsl-progress-wrap.is-done .dsl-progress-label {
      color: #8fe0b0;
    }

    @media (max-width: 768px) {
      .dsl-progress-wrap {
        top: 6px;
        left: 6px;
        right: auto;
        align-items: flex-start;
      }
      .dsl-progress-pill {
        padding: 3px 8px 3px 5px;
        font-size: 10.5px;
      }
      .dsl-progress-tooltip {
        left: 0;
        right: auto;
        width: 230px;
      }
      .dsl-ring-svg {
        width: 16px;
        height: 16px;
      }
    }

    .dsl-stage.is-controls-hidden {
      bottom: 26px;
    }

    .dsl-stage.is-empty:not(.has-notice) {
      display: none;
    }

    .dsl-stage.is-empty .dsl-subtitle-box {
      display: none;
    }

    .dsl-subtitle-box {
      position: relative;
      pointer-events: auto;
      background: var(--dsl-bg-rgba, rgba(26, 26, 32, 0.86));
      border: 1px solid var(--dsl-border-rgba, rgba(255, 255, 255, 0.14));
      border-radius: 10px;
      padding: 8px 16px 10px 24px;
      text-align: center;
      box-shadow: var(--dsl-box-shadow, 0 6px 20px rgba(0, 0, 0, 0.45));
      user-select: text;
      max-width: 100%;
      contain: layout style;
    }

    .dsl-drag-handle {
      position: absolute;
      left: 5px;
      top: 50%;
      transform: translateY(-50%);
      width: 14px;
      height: 28px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: rgba(255, 255, 255, 0.25);
      font-size: 12px;
      letter-spacing: -1px;
      cursor: grab;
      user-select: none;
      border-radius: 4px;
      transition: color 0.15s ease, background-color 0.15s ease;
    }

    .dsl-subtitle-box:hover .dsl-drag-handle {
      color: rgba(255, 255, 255, 0.65);
    }

    .dsl-drag-handle:active {
      cursor: grabbing;
      color: #45cb7c;
    }

    .dsl-toast {
      pointer-events: none;
      background: rgba(26, 26, 32, 0.9);
      border: 1px solid rgba(127, 216, 163, 0.4);
      color: #fffdf5;
      font-size: 12px;
      font-weight: 600;
      padding: 4px 10px;
      border-radius: 999px;
      opacity: 0;
      transform: translateY(4px);
      transition: opacity 0.15s ease, transform 0.15s ease;
    }

    .dsl-toast.is-visible {
      opacity: 1;
      transform: translateY(0);
    }

    .dsl-target-line.is-blurred {
      filter: blur(6px);
      cursor: pointer;
      transition: filter 0.16s ease;
    }

    .dsl-target-line.is-blurred:hover {
      filter: blur(0);
    }

    .dsl-source-line {
      color: var(--dsl-source-color, #ffffff);
      font-weight: 600;
      line-height: 1.42;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.9);
      letter-spacing: 0.01em;
      word-wrap: break-word;
    }

    .dsl-target-line {
      margin-top: 4px;
      color: var(--dsl-target-color, #45cb7c);
      font-weight: 500;
      line-height: 1.38;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.9);
      word-wrap: break-word;
    }

    .dsl-target-line.is-loading {
      opacity: 0.65;
    }

    .dsl-target-line.is-hidden {
      display: none;
    }

    .dsl-ai-spark {
      color: #7fd8a3;
      font-size: 0.8em;
      margin-right: 4px;
      vertical-align: 1px;
    }

    /* Font sizes (Desktop) */
    .dsl-stage[data-size="small"] .dsl-source-line { font-size: 16px; }
    .dsl-stage[data-size="small"] .dsl-target-line { font-size: 14px; }
    .dsl-stage[data-size="medium"] .dsl-source-line { font-size: 21px; }
    .dsl-stage[data-size="medium"] .dsl-target-line { font-size: 18px; }
    .dsl-stage[data-size="large"] .dsl-source-line { font-size: 27px; }
    .dsl-stage[data-size="large"] .dsl-target-line { font-size: 22px; }

    /* Compact Mobile / iPhone Safari layout so subtitles never cover the video */
    @media (max-width: 768px) {
      .dsl-stage {
        left: 6px;
        right: 6px;
        bottom: 10px;
        transform: none;
        max-width: none;
        width: auto;
      }

      .dsl-stage.is-controls-hidden {
        bottom: 6px;
      }

      .dsl-subtitle-box {
        box-sizing: border-box;
        width: fit-content;
        max-width: 100%;
        max-height: 92px;
        overflow-y: auto;
        padding: 4px 10px 5px;
        border-radius: 8px;
        background: rgba(26, 26, 32, 0.78);
      }

      .dsl-source-line {
        line-height: 1.28;
      }

      .dsl-target-line {
        margin-top: 2px;
        line-height: 1.24;
      }

      .dsl-stage[data-size="small"] .dsl-source-line { font-size: 11px; }
      .dsl-stage[data-size="small"] .dsl-target-line { font-size: 10px; }
      .dsl-stage[data-size="medium"] .dsl-source-line { font-size: 13px; }
      .dsl-stage[data-size="medium"] .dsl-target-line { font-size: 11.5px; }
      .dsl-stage[data-size="large"] .dsl-source-line { font-size: 15px; }
      .dsl-stage[data-size="large"] .dsl-target-line { font-size: 13px; }

      .dsl-word {
        padding: 0 2px;
        margin: 0;
      }

      .dsl-mobile-pill {
        top: 6px;
        right: 6px;
        padding: 2px 7px;
        font-size: 10px;
        opacity: 0.78;
      }
    }

    /* Phone (m.youtube.com) — panel below the video, outside YouTube's tap layer */
    .dsl-top-hud .dsl-mobile-pill {
      position: static;
    }

    /* The HUD itself ignores taps (pointer-events: none); each control opts back in */
    .dsl-fill-btn {
      pointer-events: auto;
    }

    :host(.is-phone-panel) .dsl-help-wrap,
    :host(.is-phone-fill) .dsl-help-wrap,
    :host(.is-phone-panel) .dsl-drag-handle,
    :host(.is-phone-fill) .dsl-drag-handle {
      display: none !important;
    }

    :host(.is-phone-panel) .dsl-top-hud {
      top: 7px;
      right: 8px;
    }

    :host(.is-phone-panel) .dsl-stage {
      position: static;
      transform: none !important;
      max-width: none;
      width: auto;
      display: block;
      padding: 42px 10px 10px;
    }

    :host(.is-phone-panel) .dsl-stage.is-empty:not(.has-notice) {
      display: none;
    }

    :host(.is-phone-panel) .dsl-subtitle-box {
      position: static;
      contain: none;
      width: auto;
      max-width: none;
      max-height: none;
      overflow: visible;
      padding: 0;
      background: transparent;
      border: 0;
      box-shadow: none;
    }

    :host(.is-phone-panel) .dsl-practice-controls {
      top: 7px;
      left: 8px;
      right: auto;
      opacity: 1;
    }

    :host(.is-phone-panel) .dsl-toast {
      position: absolute;
      bottom: calc(100% + 8px);
      left: 50%;
      transform: translate(-50%, 4px);
      white-space: nowrap;
    }

    :host(.is-phone-panel) .dsl-toast.is-visible {
      transform: translate(-50%, 0);
    }

    :host(.is-phone-panel) .dsl-stage.has-notice .dsl-toast {
      position: static;
      transform: none;
      white-space: normal;
    }

    :host(.is-phone-panel) .dsl-stage[data-size="small"] .dsl-source-line { font-size: 15px; }
    :host(.is-phone-panel) .dsl-stage[data-size="small"] .dsl-target-line { font-size: 13px; }
    :host(.is-phone-panel) .dsl-stage[data-size="medium"] .dsl-source-line { font-size: 17px; }
    :host(.is-phone-panel) .dsl-stage[data-size="medium"] .dsl-target-line { font-size: 14.5px; }
    :host(.is-phone-panel) .dsl-stage[data-size="large"] .dsl-source-line { font-size: 20px; }
    :host(.is-phone-panel) .dsl-stage[data-size="large"] .dsl-target-line { font-size: 16.5px; }

    /* Phone — fill-the-screen mode (replaces iOS fullscreen, which shows no page content) */
    /* Top-centre: YouTube keeps its unmute button top-left and CC/settings top-right */
    :host(.is-phone-fill) .dsl-top-hud {
      top: 12px;
      left: 50%;
      right: auto;
      transform: translateX(-50%);
    }

    :host(.is-phone-fill) .dsl-stage {
      left: 50%;
      right: auto;
      bottom: 72px;
      transform: translateX(-50%) !important;
      width: max-content;
      max-width: min(88%, 760px);
    }

    /* No scroll clipping here: the 🔁 / speed / 🎤 row sits just above the box */
    :host(.is-phone-fill) .dsl-subtitle-box {
      box-sizing: border-box;
      max-width: 100%;
      max-height: none;
      overflow: visible;
      padding: 4px 12px 6px;
    }

    :host(.is-phone-fill) .dsl-practice-controls {
      opacity: 1;
    }

    :host(.is-phone-fill) .dsl-stage[data-size="small"] .dsl-source-line { font-size: 13px; }
    :host(.is-phone-fill) .dsl-stage[data-size="small"] .dsl-target-line { font-size: 11.5px; }
    :host(.is-phone-fill) .dsl-stage[data-size="medium"] .dsl-source-line { font-size: 15px; }
    :host(.is-phone-fill) .dsl-stage[data-size="medium"] .dsl-target-line { font-size: 13px; }
    :host(.is-phone-fill) .dsl-stage[data-size="large"] .dsl-source-line { font-size: 18px; }
    :host(.is-phone-fill) .dsl-stage[data-size="large"] .dsl-target-line { font-size: 15px; }

    /* Interactive word chips */
    .dsl-word {
      appearance: none;
      background: transparent;
      border: none;
      color: inherit;
      font: inherit;
      padding: 1px 3px;
      margin: 0 -1px;
      border-radius: 5px;
      cursor: pointer;
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      vertical-align: bottom;
      transition: background-color 0.12s ease, color 0.12s ease;
      touch-action: pan-y;
      user-select: none;
    }

    .dsl-word-ipa {
      display: none;
      font-size: 0.52em;
      font-weight: 500;
      line-height: 1.15;
      color: #c9ead3;
      opacity: 0.92;
      font-family: "Segoe UI", "Arial Unicode MS", "Lucida Sans Unicode", -apple-system, BlinkMacSystemFont, sans-serif;
      margin-bottom: 1px;
      white-space: nowrap;
      user-select: none;
    }

    .dsl-source-line.has-phonetics .dsl-word-ipa {
      display: block;
    }

    .dsl-source-line.has-phonetics .dsl-word {
      padding: 2px 4px 1px;
      margin: 0 1px;
    }

    .dsl-source-line.is-karaoke .dsl-word.is-speaking .dsl-word-ipa {
      color: var(--dsl-highlight-color, #45cb7c);
      opacity: 1;
    }

    .dsl-word:hover,
    .dsl-word:focus-visible {
      background: rgba(22, 163, 74, 0.45);
      color: #ffffff;
      outline: none;
    }

    .dsl-gap {
      white-space: pre-wrap;
    }

    /* Same height as the words, so a group has one line under it and one background */
    .dsl-gap.is-saved,
    .dsl-gap.is-picked {
      display: inline-block;
      vertical-align: bottom;
      padding: 1px 0;
      white-space: pre;
    }

    /* Closes the small space that pronunciation puts around each word */
    .dsl-source-line.has-phonetics .dsl-gap.is-saved,
    .dsl-source-line.has-phonetics .dsl-gap.is-picked {
      margin: 0 -1px;
      padding: 4px 1px 1px;
    }

    .dsl-word.is-saved,
    .dsl-gap.is-saved {
      border-radius: 0;
      box-shadow: inset 0 -2px 0 #45cb7c;
    }

    /* Karaoke word-by-word highlight synced with speaker */
    .dsl-source-line.is-karaoke .dsl-word {
      opacity: 0.62;
    }

    .dsl-source-line.is-karaoke .dsl-word.is-spoken {
      opacity: 1;
      color: var(--dsl-source-color, #ffffff);
    }

    .dsl-source-line.is-karaoke .dsl-word.is-speaking {
      opacity: 1;
      color: var(--dsl-highlight-color, #45cb7c);
      background: var(--dsl-highlight-bg, rgba(69, 203, 124, 0.22));
      border-radius: 5px;
    }

    /* The words being grouped or looked up, above karaoke colors */
    .dsl-source-line .dsl-word.is-picked.is-picked,
    .dsl-source-line .dsl-gap.is-picked {
      opacity: 1;
      border-radius: 0;
      background: #fffdf5;
      color: #1a1a20;
    }

    .dsl-source-line .dsl-word.is-picked.is-picked .dsl-word-ipa {
      color: #13773a;
    }

    /* Word Lookup Popover */
    .dsl-popover {
      --c-page: #1a1a20;
      --c-ink: #fffdf5;
      --c-dim: #bdbdc8;
      --c-edge: #55555f;
      --c-soft: #33333c;
      --c-tint: #1d3b2a;
      --c-accent: #45cb7c;
      --c-accent-ink: #10231a;
      --c-alert: #ff948c;
      color-scheme: light dark;
      position: fixed;
      z-index: 9999;
      width: min(360px, calc(100vw - 24px));
      max-height: min(70dvh, 480px);
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      background: var(--c-page);
      color: var(--c-ink);
      border: 1px solid var(--c-edge);
      border-radius: 14px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
      padding: 14px 16px;
      pointer-events: auto;
      font-size: 13.5px;
      line-height: 1.45;
      box-sizing: border-box;
    }

    @supports (color: light-dark(white, black)) {
      .dsl-popover {
        --c-page: light-dark(#fffdf5, #1a1a20);
        --c-ink: light-dark(#2b2b33, #fffdf5);
        --c-dim: light-dark(#5c5c68, #bdbdc8);
        --c-edge: light-dark(#cfcbbd, #55555f);
        --c-soft: light-dark(#f4f0e2, #33333c);
        --c-tint: light-dark(#dff2e4, #1d3b2a);
        --c-accent: light-dark(#13773a, #45cb7c);
        --c-accent-ink: light-dark(#ffffff, #10231a);
        --c-alert: light-dark(#c01f1f, #ff948c);
      }
    }
    :host([data-theme="light"]) .dsl-popover {
      color-scheme: light;
    }
    :host([data-theme="dark"]) .dsl-popover {
      color-scheme: dark;
    }
    .dsl-popover[hidden] {
      display: none;
    }

    .dsl-pop-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 8px;
    }

    .dsl-pop-title-group {
      display: flex;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 8px;
    }

    .dsl-pop-word {
      font-size: 19px;
      font-weight: 700;
      color: var(--c-ink);
    }

    .dsl-pop-phonetic {
      font-size: 13px;
      color: var(--c-accent);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }

    .dsl-popover .stress {
      margin: 4px 0 8px;
      font-size: 15px;
    }

    .dsl-popover .stress-on {
      color: var(--c-accent);
      font-weight: 700;
    }

    .dsl-popover .stress-label,
    .dsl-popover .stress-note {
      color: var(--c-dim);
      font-size: 12px;
    }

    .dsl-pop-actions-top {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }

    .dsl-icon-btn {
      appearance: none;
      border: 1px solid var(--c-edge);
      background: var(--c-soft);
      color: var(--c-ink);
      border-radius: 8px;
      width: 28px;
      height: 28px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      font-size: 14px;
      transition: background-color 0.15s ease;
    }

    .dsl-icon-btn:hover {
      background: var(--c-soft);
    }

    .dsl-pop-meaning {
      font-size: 16px;
      font-weight: 600;
      color: var(--c-accent);
      margin-bottom: 8px;
    }

    .dsl-ai-box {
      background: var(--c-tint);
      border: 1px solid var(--c-edge);
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 10px;
      font-size: 12.5px;
      color: var(--c-ink);
    }

    .dsl-ai-badge {
      display: inline-block;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      padding: 1px 6px;
      border-radius: 4px;
      background: var(--c-accent);
      color: var(--c-accent-ink);
      margin-bottom: 4px;
    }

    .dsl-ai-phrase {
      font-weight: 700;
      color: var(--c-accent);
      margin-bottom: 2px;
    }

    .dsl-pop-dict {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 10px;
      font-size: 12.5px;
      color: var(--c-ink);
    }

    .dsl-pos-tag {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 4px;
      background: var(--c-tint);
      color: var(--c-accent);
      font-size: 11px;
      font-weight: 600;
      margin-right: 6px;
      text-transform: lowercase;
    }

    .dsl-pop-def {
      color: var(--c-ink);
      font-size: 12.5px;
      margin-bottom: 10px;
      padding-left: 8px;
      border-left: 2px solid var(--c-accent);
    }

    .dsl-pop-context {
      background: var(--c-soft);
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 12px;
      font-size: 12px;
    }

    .dsl-pop-context-label {
      font-size: 10.5px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--c-dim);
      margin-bottom: 4px;
    }

    .dsl-pop-context-src {
      color: var(--c-ink);
      margin-bottom: 2px;
    }

    .dsl-pop-context-tr {
      color: var(--c-accent);
    }

    .dsl-pop-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .dsl-save-btn {
      appearance: none;
      flex: 1;
      border: none;
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      background: var(--c-accent);
      color: var(--c-accent-ink);
      transition: background-color 0.15s ease;
    }

    .dsl-save-btn:hover {
      background: var(--c-accent);
    }

    .dsl-save-btn.is-saved {
      background: var(--c-accent);
    }

    .dsl-save-btn.is-saved:hover {
      background: var(--c-alert);
    }

    .dsl-pop-status {
      color: var(--c-dim);
      font-size: 13px;
      padding: 10px 0;
    }

    .dsl-practice-controls {
      position: absolute;
      right: 6px;
      top: -30px;
      display: flex;
      gap: 4px;
      opacity: 0;
      transition: opacity 0.15s ease;
    }
    .dsl-subtitle-box:hover .dsl-practice-controls,
    .dsl-practice-controls:has(.is-active, .is-listening) {
      opacity: 1;
    }
    @media (hover: none) {
      .dsl-practice-controls {
        opacity: 0.85;
      }
    }
    .dsl-ctrl-btn {
      appearance: none;
      min-width: 26px;
      height: 24px;
      padding: 0 6px;
      border-radius: 6px;
      border: 1px solid rgba(255, 255, 255, 0.18);
      background: rgba(26, 26, 32, 0.86);
      color: #fffdf5;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .dsl-ctrl-btn:hover {
      background: rgba(43, 43, 51, 0.95);
    }
    .dsl-ctrl-btn.is-active {
      border-color: #45cb7c;
      color: #45cb7c;
    }
    .dsl-ctrl-btn.is-listening {
      border-color: #ff948c;
      color: #ff948c;
      animation: dsl-pulse 1s ease-in-out infinite;
    }
    .dsl-word.is-speaking-target {
      background: rgba(255, 148, 140, 0.28);
      outline: 1.5px solid #ff948c;
      border-radius: 6px;
      color: #fecaca;
    }
    .dsl-word.is-speaking-target.is-listening {
      animation: dsl-pulse 1s ease-in-out infinite;
    }
    @keyframes dsl-pulse {
      50% {
        opacity: 0.55;
      }
    }
    .dsl-score-panel {
      margin-top: 6px;
      padding: 6px 8px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.06);
      font-size: 13px;
      text-align: left;
    }
    .dsl-score-head {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-bottom: 4px;
    }
    .dsl-score-badge {
      font-weight: 700;
      padding: 1px 8px;
      border-radius: 999px;
    }
    .dsl-score-badge.is-good {
      background: #13773a;
      color: #fff;
    }
    .dsl-score-badge.is-ok {
      background: #d97706;
      color: #fff;
    }
    .dsl-score-badge.is-low {
      background: #dc2626;
      color: #fff;
    }
    .dsl-score-word.is-hit {
      color: #45cb7c;
    }
    .dsl-score-word.is-miss {
      color: #ff948c;
      text-decoration: underline wavy;
    }
    .dsl-score-heard {
      margin-top: 4px;
      color: #bdbdc8;
      font-size: 12px;
    }
    .dsl-grammar-btn {
      appearance: none;
      margin-top: 8px;
      width: 100%;
      border: 1px solid var(--c-edge);
      background: var(--c-tint);
      color: var(--c-ink);
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .dsl-grammar-btn:hover {
      background: var(--c-tint);
    }
    .dsl-grammar-btn:disabled {
      opacity: 0.6;
      cursor: wait;
    }
    .dsl-grammar-box {
      margin-top: 8px;
      margin-bottom: 0;
    }
    .dsl-grammar-points {
      margin: 6px 0 0;
      padding-left: 18px;
    }
    .dsl-grammar-error {
      margin-top: 6px;
      color: var(--c-alert);
      font-size: 12px;
    }
  `;

  /** The word card follows it. Subtitles stay on their dark box, which is readable on any video. */
  function applyTheme() {
    const host = state.shadowRoot?.host;
    if (host) host.dataset.theme = state.settings.theme;
  }

  function getCurrentVideoId() {
    try {
      const url = new URL(window.location.href);
      if (url.pathname.startsWith('/shorts/')) {
        return url.pathname.split('/')[2] || '';
      }
      return url.searchParams.get('v') || '';
    } catch {
      return '';
    }
  }

  function getCurrentVideoTitle() {
    const titleEl =
      document.querySelector('h1.ytd-watch-metadata yt-formatted-string') ||
      document.querySelector('h1.title yt-formatted-string') ||
      document.querySelector('h2.slim-video-information-title') ||
      document.querySelector('meta[name="title"]');
    if (titleEl) {
      return (titleEl.textContent || titleEl.getAttribute('content') || '').trim();
    }
    return document.title.replace(/\s*-\s*YouTube$/, '').trim();
  }

  /** False after an update or removal of the extension, until the page is loaded again. */
  function isExtensionAlive() {
    return Boolean(chrome.runtime?.id);
  }

  function teardownDeadContext() {
    if (pageListeners.signal.aborted) return;
    pageListeners.abort();
    // Never leave the video paused or muted
    closeWordPopover();
    stopSpeakerClip({ shouldPause: false });
    disconnectObservers();
    for (const timer of [state.aiRetryTimer, state.noticeRetryTimer, state.persistCacheTimer, state.wordClickTimer]) {
      clearTimeout(timer);
    }
    state.prefetchGeneration++;
    state.playerToggleBtn?.remove();
    state.playerToggleBtn = null;
    if (state.attachPollTimer) {
      clearInterval(state.attachPollTimer);
      state.attachPollTimer = null;
    }
    if (state.captionPollTimer) {
      clearInterval(state.captionPollTimer);
      state.captionPollTimer = null;
    }
    stopLoadingSubtitles();
    if (state.playerEl) {
      state.playerEl.classList.remove('dsl-hide-native');
    }
    clearPhoneLayout();
    if (state.hostEl) {
      state.hostEl.remove();
      state.hostEl = null;
    }
  }

  async function sendMessage(type, payload) {
    try {
      return await chrome.runtime.sendMessage({ type, payload });
    } catch (err) {
      const msg = err?.message || 'Extension context invalidated';
      if (msg.includes('Extension context invalidated')) {
        teardownDeadContext();
      }
      return { ok: false, error: msg };
    }
  }

  /** Kept for the log page on the Watchword website. */
  function logEvent(level, event, message, details = {}) {
    const payload = { level, event, message, details: { ...details, videoId: getCurrentVideoId(), site: location.hostname } };
    sendMessage(MESSAGE_TYPES.LOG_EVENT, payload);
  }

  /** YouTube's own errors arrive here too, and are not ours to report. */
  function logOwnError(error, message) {
    const stack = String(error?.stack || '');
    if (isExtensionAlive() && stack.includes(EXTENSION_URL)) {
      logEvent('error', 'crash', error?.message || message, { stack: stack.slice(0, 1200) });
    }
  }
  window.addEventListener('error', (event) => logOwnError(event.error, event.message), {
    signal: pageListeners.signal
  });
  window.addEventListener('unhandledrejection', (event) => logOwnError(event.reason, 'Unhandled rejection'), {
    signal: pageListeners.signal
  });

  async function loadInitialState() {
    try {
      const data = await chrome.storage.local.get([
        STORAGE_KEYS.SETTINGS,
        STORAGE_KEYS.VOCABULARY,
        STORAGE_KEYS.IPA_CACHE,
        STORAGE_KEYS.SYNC_AUTH
      ]);
      state.isSignedIn = Boolean(data[STORAGE_KEYS.SYNC_AUTH]?.token);
      state.settings = mergeSettings(data[STORAGE_KEYS.SETTINGS]);
      setLanguage(state.settings.uiLanguage);
      const vocab = Array.isArray(data[STORAGE_KEYS.VOCABULARY]) ? data[STORAGE_KEYS.VOCABULARY] : [];
      state.savedWords = new Set(vocab.map((v) => v.normalized || String(v.word || '').toLowerCase()));

      // Hydrate persistent IPA dictionary into RAM for 0ms pronunciation on all videos
      const storedIpa = data[STORAGE_KEYS.IPA_CACHE];
      if (storedIpa && typeof storedIpa === 'object') {
        for (const [w, ipa] of Object.entries(storedIpa)) {
          if (w && ipa) state.ipaCache.set(w, ipa);
        }
      }
    } catch (err) {
      console.warn('[DSL] Failed to load initial state:', err);
    }
  }

  function updateNativeCaptionVisibility() {
    if (!state.playerEl) return;
    const shouldHide =
      state.settings.enabled &&
      state.settings.hideNativeCaptions &&
      Boolean(state.currentSourceText);
    state.playerEl.classList.toggle('dsl-hide-native', shouldHide);
  }

  function syncPlayerToggleButton() {
    if (state.playerToggleBtn) {
      state.playerToggleBtn.classList.toggle('is-active', Boolean(state.settings.enabled));
      state.playerToggleBtn.setAttribute(
        'aria-pressed',
        state.settings.enabled ? 'true' : 'false'
      );
      state.playerToggleBtn.title = state.settings.enabled
        ? translate('Dual Subtitles: ON (Click to disable)')
        : translate('Dual Subtitles: OFF (Click to enable)');
    }
    if (state.mobilePillBtn) {
      state.mobilePillBtn.classList.toggle('is-active', Boolean(state.settings.enabled));
      state.mobilePillBtn.textContent = state.settings.enabled ? 'DS ON' : 'DS OFF';
      state.mobilePillBtn.hidden = Boolean(state.playerToggleBtn?.isConnected);
    }
  }

  function mountPlayerToggleButton() {
    if (!state.playerEl) return;
    const controls = state.playerEl.querySelector('.ytp-right-controls');
    if (!controls) return;
    if (controls.querySelector('.dsl-player-btn')) {
      state.playerToggleBtn = controls.querySelector('.dsl-player-btn');
      syncPlayerToggleButton();
      return;
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ytp-button dsl-player-btn';
    btn.setAttribute('aria-label', translate('Toggle Dual Subtitles'));

    const badge = document.createElement('span');
    badge.className = 'dsl-player-btn-badge';
    badge.textContent = 'DS';
    btn.appendChild(badge);

    btn.addEventListener('click', async (event) => {
      event.stopPropagation();
      state.settings.enabled = !state.settings.enabled;
      syncPlayerToggleButton();
      updateNativeCaptionVisibility();
      scheduleRender();
      try {
        await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: state.settings });
      } catch (err) {
        if (String(err?.message || '').includes('Extension context invalidated')) {
          teardownDeadContext();
        }
      }
    });

    const subtitlesBtn = controls.querySelector('.ytp-subtitles-button');
    if (subtitlesBtn && subtitlesBtn.parentNode === controls) {
      controls.insertBefore(btn, subtitlesBtn.nextSibling);
    } else {
      controls.prepend(btn);
    }

    state.playerToggleBtn = btn;
    syncPlayerToggleButton();
  }

  /** Draws the controls again, in another language. */
  function remountOverlay() {
    if (!state.playerEl || !state.hostEl) return;
    closeWordPopover();
    state.hostEl.remove();
    state.hostEl = null;
    state.lastRenderedSourceText = '';
    mountOverlay(state.playerEl);
  }

  function mountOverlay(playerEl) {
    if (state.hostEl && state.hostEl.parentElement === playerEl) {
      return;
    }
    if (state.hostEl) {
      state.hostEl.remove();
    }

    const host = document.createElement('div');
    host.id = 'dsl-overlay-host';
    const shadow = host.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = SHADOW_STYLES;

    const stage = document.createElement('div');
    stage.className = 'dsl-stage is-empty';
    stage.dataset.size = state.settings.fontSize || 'medium';

    const box = document.createElement('div');
    box.className = 'dsl-subtitle-box';

    const dragHandle = document.createElement('div');
    dragHandle.className = 'dsl-drag-handle';
    dragHandle.textContent = '⋮⋮';
    dragHandle.title = translate('Drag to move subtitles (Double-click to reset)');
    setupSubtitleDrag(dragHandle, stage);

    const sourceLine = document.createElement('div');
    sourceLine.className = 'dsl-source-line';
    setupWordGrouping(sourceLine);

    const targetLine = document.createElement('div');
    targetLine.className = 'dsl-target-line';
    targetLine.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.settings.blurTranslation) {
        state.blurRevealed = !state.blurRevealed;
        scheduleRender();
      }
    });

    const practiceControls = document.createElement('div');
    practiceControls.className = 'dsl-practice-controls';

    const loopBtn = document.createElement('button');
    loopBtn.type = 'button';
    loopBtn.className = 'dsl-ctrl-btn';
    loopBtn.textContent = '🔁';
    loopBtn.title = translate('Loop this line (R)');
    loopBtn.setAttribute('aria-label', translate('Loop current line'));
    loopBtn.addEventListener('click', () => toggleLoopLine());

    const speedBtn = document.createElement('button');
    speedBtn.type = 'button';
    speedBtn.className = 'dsl-ctrl-btn';
    speedBtn.textContent = '1×';
    speedBtn.title = translate('Playback speed');
    speedBtn.setAttribute('aria-label', translate('Change playback speed'));
    speedBtn.addEventListener('click', () => cyclePlaybackSpeed());

    practiceControls.append(loopBtn, speedBtn);

    let micBtn = null;
    if (SpeechRecognitionCtor) {
      micBtn = document.createElement('button');
      micBtn.type = 'button';
      micBtn.className = 'dsl-ctrl-btn';
      micBtn.textContent = '🎤';
      micBtn.title = translate('Say this line and get a score');
      micBtn.setAttribute('aria-label', translate('Practise speaking this line'));
      micBtn.addEventListener('click', () => startSpeakingPractice());
      practiceControls.append(micBtn);
    }

    const scorePanel = document.createElement('div');
    scorePanel.className = 'dsl-score-panel';
    scorePanel.hidden = true;
    scorePanel.setAttribute('aria-live', 'polite');

    const toast = document.createElement('div');
    toast.className = 'dsl-toast';

    box.append(dragHandle, practiceControls, sourceLine, targetLine, scorePanel);
    stage.append(toast, box);

    const popover = document.createElement('div');
    popover.className = 'dsl-popover';
    popover.hidden = true;
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', translate('Word dictionary'));

    // Prevent clicks inside our subtitle box or popover from toggling YouTube play/pause
    box.addEventListener('click', (e) => e.stopPropagation());
    popover.addEventListener('click', (e) => e.stopPropagation());

    const mobilePill = document.createElement('button');
    mobilePill.type = 'button';
    mobilePill.className = 'dsl-mobile-pill';
    mobilePill.textContent = 'DS ON';
    mobilePill.addEventListener('click', async (event) => {
      event.stopPropagation();
      state.settings.enabled = !state.settings.enabled;
      syncPlayerToggleButton();
      updateNativeCaptionVisibility();
      scheduleRender();
      try {
        await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: state.settings });
      } catch (err) {
        if (String(err?.message || '').includes('Extension context invalidated')) {
          teardownDeadContext();
        }
      }
    });

    // Top-right HUD: Shortcuts Pill (?) + Circular Translation Progress Indicator
    const topHud = document.createElement('div');
    topHud.className = 'dsl-top-hud';

    const helpWrap = document.createElement('div');
    helpWrap.className = 'dsl-help-wrap';
    helpWrap.hidden = !state.settings.enabled;

    const helpBtn = document.createElement('button');
    helpBtn.type = 'button';
    helpBtn.className = 'dsl-help-pill';
    helpBtn.textContent = '?';
    helpBtn.setAttribute('aria-label', translate('Watchword CC shortcuts'));
    helpBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      helpWrap.classList.toggle('is-open');
    });

    const helpTooltip = document.createElement('div');
    helpTooltip.className = 'dsl-help-tooltip';
    helpTooltip.setAttribute('role', 'tooltip');

    const helpTitle = document.createElement('div');
    helpTitle.className = 'dsl-tt-title';
    helpTitle.textContent = translate('Shortcuts & Controls');

    const helpList = document.createElement('ul');
    helpList.className = 'dsl-help-list';
    const shortcutRows = SpeechRecognitionCtor
      ? [
          [translate('Click word'), translate('Highlight & speak word')],
          [translate('Double-click'), translate('Look up & 🧠 Grammar')],
          [translate('Drag over words'), translate('Look up a phrase (or Shift + Click)')],
          ['R', translate('Loop current line (🔁)')],
          ['A / S / D', translate('Prev / Repeat / Next line')],
          ['V', translate('Reveal blurred line')],
          [translate('Hover subs'), translate('🔁 Loop · 1× Speed · 🎤 Line')]
        ]
      : [
          [translate('Click word'), translate('Look up & 🧠 Grammar')],
          [translate('Drag over words'), translate('Look up a phrase (or Shift + Click)')],
          ['R', translate('Loop current line (🔁)')],
          ['A / S / D', translate('Prev / Repeat / Next line')],
          ['V', translate('Reveal blurred line')],
          [translate('Hover subs'), translate('🔁 Loop · 1× Speed')]
        ];

    for (const [keyLabel, descLabel] of shortcutRows) {
      const li = document.createElement('li');
      li.className = 'dsl-help-row';
      const k = document.createElement('span');
      k.className = 'dsl-help-key';
      k.textContent = keyLabel;
      const d = document.createElement('span');
      d.textContent = descLabel;
      li.append(k, d);
      helpList.appendChild(li);
    }

    helpTooltip.append(helpTitle, helpList);
    helpWrap.append(helpBtn, helpTooltip);

    const progressWrap = document.createElement('div');
    progressWrap.className = 'dsl-progress-wrap';
    progressWrap.hidden = true;

    const progressBtn = document.createElement('button');
    progressBtn.type = 'button';
    progressBtn.className = 'dsl-progress-pill';
    progressBtn.setAttribute('aria-label', translate('Subtitle pre-translation progress'));

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'dsl-ring-svg');
    svg.setAttribute('aria-hidden', 'true');

    const bgCircle = document.createElementNS(svgNS, 'circle');
    bgCircle.setAttribute('cx', '12');
    bgCircle.setAttribute('cy', '12');
    bgCircle.setAttribute('r', '9.5');
    bgCircle.setAttribute('class', 'dsl-ring-bg');

    const fgCircle = document.createElementNS(svgNS, 'circle');
    fgCircle.setAttribute('cx', '12');
    fgCircle.setAttribute('cy', '12');
    fgCircle.setAttribute('r', '9.5');
    fgCircle.setAttribute('class', 'dsl-ring-fg');
    const circumference = 2 * Math.PI * 9.5;
    fgCircle.setAttribute('stroke-dasharray', String(circumference.toFixed(2)));
    fgCircle.setAttribute('stroke-dashoffset', String(circumference.toFixed(2)));

    svg.append(bgCircle, fgCircle);

    const progressText = document.createElement('span');
    progressText.className = 'dsl-progress-label';
    progressText.textContent = '0%';

    progressBtn.append(svg, progressText);
    progressBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      if (isLoadingSubtitles() && !state.timelineCues.length) return;
      state.prefetchPausedByUser = !state.prefetchPausedByUser;
      updateTranslationProgressUI();
      if (!state.prefetchPausedByUser) {
        ensurePrefetchLoopRunning();
      }
    });

    const tooltip = document.createElement('div');
    tooltip.className = 'dsl-progress-tooltip';
    tooltip.setAttribute('role', 'tooltip');

    const ttTitle = document.createElement('div');
    ttTitle.className = 'dsl-tt-title';
    ttTitle.textContent = translate('Subtitle Pre-Translation');

    const ttMeta = document.createElement('div');
    ttMeta.className = 'dsl-tt-meta';

    const ttDesc = document.createElement('div');
    ttDesc.className = 'dsl-tt-desc';
    ttDesc.textContent =
      translate('Translates upcoming lines ahead of playback for instant 0ms dual subtitles (continues even while paused).');

    const ttHint = document.createElement('div');
    ttHint.className = 'dsl-tt-hint';
    ttHint.textContent = translate('Click this ring to pause or resume background translation.');

    tooltip.append(ttTitle, ttMeta, ttDesc, ttHint);
    progressWrap.append(progressBtn, tooltip);

    topHud.append(helpWrap, progressWrap);

    shadow.append(styleEl, mobilePill, topHud, stage, popover);
    let fillBtn = null;
    if (IS_PHONE_SITE) {
      fillBtn = createFillButton();
      // One row for every HUD item: the DS pill used to overlap the progress ring on phones
      topHud.prepend(fillBtn);
      topHud.append(mobilePill);
    }
    playerEl.appendChild(host);

    state.hostEl = host;
    state.shadowRoot = shadow;
    applyTheme();
    state.mobilePillBtn = mobilePill;
    state.helpEl = helpWrap;
    state.progressEl = progressWrap;
    state.progressRingEl = fgCircle;
    state.progressTextEl = progressText;
    state.progressTooltipTitleEl = ttTitle;
    state.progressTooltipMetaEl = ttMeta;
    state.progressTooltipHintEl = ttHint;
    state.overlayRoot = stage;
    state.toastEl = toast;
    state.sourceLineEl = sourceLine;
    state.targetLineEl = targetLine;
    state.practiceControlsEl = practiceControls;
    state.loopBtnEl = loopBtn;
    state.speedBtnEl = speedBtn;
    state.micBtnEl = micBtn;
    state.scorePanelEl = scorePanel;
    state.popoverEl = popover;
    state.fillBtnEl = fillBtn;

    applySubtitleOffset();
    applySubtitleAppearance();
    syncControlsVisibility();
    syncPlayerToggleButton();
    syncSpeedButton();
    updateTranslationProgressUI();
    // A rebuilt host starts unplaced: drop the old layout, its panel sync and its <html> classes
    clearPhoneLayout();
    applyPhoneLayout();
  }

  function hexToRgb(hex, fallback = [12, 14, 20]) {
    const clean = String(hex || '').replace('#', '').trim();
    if (/^[0-9a-f]{6}$/i.test(clean)) {
      return [
        parseInt(clean.slice(0, 2), 16),
        parseInt(clean.slice(2, 4), 16),
        parseInt(clean.slice(4, 6), 16)
      ];
    }
    return fallback;
  }

  function applySubtitleAppearance() {
    if (!state.overlayRoot) return;
    const srcColor = state.settings.sourceColor || DEFAULT_SETTINGS.sourceColor;
    const tgtColor = state.settings.targetColor || DEFAULT_SETTINGS.targetColor;
    const hiColor = state.settings.highlightColor || DEFAULT_SETTINGS.highlightColor;
    const bgHex = state.settings.bgColor || DEFAULT_SETTINGS.bgColor;
    const opacityPct = Math.max(0, Math.min(100, Number(state.settings.bgOpacity ?? 86)));
    const alpha = +(opacityPct / 100).toFixed(2);

    const [br, bg, bb] = hexToRgb(bgHex, [12, 14, 20]);
    const [hr, hg, hb] = hexToRgb(hiColor, [253, 224, 71]);

    state.overlayRoot.style.setProperty('--dsl-source-color', srcColor);
    state.overlayRoot.style.setProperty('--dsl-target-color', tgtColor);
    state.overlayRoot.style.setProperty('--dsl-highlight-color', hiColor);
    state.overlayRoot.style.setProperty('--dsl-highlight-bg', `rgba(${hr}, ${hg}, ${hb}, 0.22)`);
    state.overlayRoot.style.setProperty('--dsl-bg-rgba', `rgba(${br}, ${bg}, ${bb}, ${alpha})`);
    state.overlayRoot.style.setProperty(
      '--dsl-border-rgba',
      alpha > 0.05 ? `rgba(255, 255, 255, ${(alpha * 0.16).toFixed(2)})` : 'transparent'
    );
    state.overlayRoot.style.setProperty(
      '--dsl-box-shadow',
      alpha > 0.05 ? `0 6px 20px rgba(0, 0, 0, ${(alpha * 0.5).toFixed(2)})` : 'none'
    );
  }

  function pickPhoneLayout(isLandscape, fillOverride) {
    const isFill = fillOverride ?? isLandscape;
    return isFill ? 'fill' : 'panel';
  }

  function createFillButton() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dsl-help-pill dsl-fill-btn';
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleFillScreen();
    });
    renderFillButtonIcon(btn, false);
    return btn;
  }

  function renderFillButtonIcon(btn, isFill) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', isFill ? EXIT_FILL_ICON_PATH : ENTER_FILL_ICON_PATH);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '2.2');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path);
    btn.replaceChildren(svg);
    btn.title = isFill ? translate('Exit fill screen') : translate('Fill the screen');
    btn.setAttribute('aria-label', btn.title);
  }

  /**
   * Phone layout: 'panel' puts subtitles in a strip under the video, 'fill' pins the player to the
   * whole screen with subtitles on top. Both keep our overlay outside YouTube's mobile tap layer.
   */
  function applyPhoneLayout() {
    if (!IS_PHONE_SITE || !state.hostEl || !state.playerEl) return;
    const playerContainer = state.playerEl.closest('#player-container-id');
    const isWatchPage = location.pathname === '/watch' && Boolean(playerContainer);
    const layout = isWatchPage ? pickPhoneLayout(landscapeQuery.matches, state.phoneFillOverride) : '';
    if (layout === state.phoneLayout) return;

    state.phoneLayout = layout;
    const isFill = layout === 'fill';
    const isPanel = layout === 'panel';
    placePhoneHost(layout, playerContainer);
    state.hostEl.classList.toggle('is-phone-fill', isFill);
    state.hostEl.classList.toggle('is-phone-panel', isPanel);
    document.documentElement.classList.toggle('dsl-phone-fill', isFill);
    document.documentElement.classList.toggle('dsl-phone-panel', isPanel);
    if (state.fillBtnEl) {
      renderFillButtonIcon(state.fillBtnEl, isFill);
    }
    syncPhonePanelPosition(isPanel ? playerContainer : null);
    closeWordPopover();
    // YouTube recomputes the <video> box on window resize
    window.dispatchEvent(new Event('resize'));
  }

  function placePhoneHost(layout, playerContainer) {
    const host = state.hostEl;
    if (layout === 'fill') {
      if (host.parentElement !== playerContainer) playerContainer.appendChild(host);
      return;
    }
    if (layout === 'panel') {
      // A child of the container would stretch YouTube's tap layer (sized to the container) over the panel
      if (host.previousElementSibling !== playerContainer) playerContainer.after(host);
      return;
    }
    if (host.parentElement !== state.playerEl) state.playerEl.appendChild(host);
  }

  function syncPhonePanelPosition(playerContainer) {
    state.stopPhonePanelSync?.();
    state.stopPhonePanelSync = null;
    if (!playerContainer || typeof ResizeObserver === 'undefined') return;

    const host = state.hostEl;
    const syncPanel = () => {
      host.style.top = `${Math.round(playerContainer.getBoundingClientRect().bottom)}px`;
      const panelHeight = Math.ceil(host.getBoundingClientRect().height);
      document.documentElement.style.setProperty('--dsl-phone-panel-height', `${panelHeight}px`);
    };
    const observer = new ResizeObserver(syncPanel);
    observer.observe(playerContainer);
    observer.observe(host);
    window.addEventListener('scroll', syncPanel, { passive: true });
    state.stopPhonePanelSync = () => {
      observer.disconnect();
      window.removeEventListener('scroll', syncPanel);
      host.style.top = '';
    };
    syncPanel();
  }

  function toggleFillScreen() {
    state.phoneFillOverride = state.phoneLayout !== 'fill';
    applyPhoneLayout();
  }

  function clearPhoneLayout() {
    state.stopPhonePanelSync?.();
    state.stopPhonePanelSync = null;
    state.phoneLayout = '';
    document.documentElement.classList.remove('dsl-phone-fill', 'dsl-phone-panel');
  }

  function applySubtitleOffset() {
    if (!state.overlayRoot) return;
    const ox = Number(state.settings.subtitleOffsetX) || 0;
    const oy = Number(state.settings.subtitleOffsetY) || 0;
    if (ox === 0 && oy === 0) {
      state.overlayRoot.style.transform = '';
    } else {
      state.overlayRoot.style.transform = `translate(calc(-50% + ${ox}px), ${oy}px)`;
    }
  }

  function setupSubtitleDrag(handleEl, stageEl) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let origOx = 0;
    let origOy = 0;

    handleEl.addEventListener('dblclick', async (event) => {
      event.stopPropagation();
      state.settings.subtitleOffsetX = 0;
      state.settings.subtitleOffsetY = 0;
      if (
        prevShowPhonetics !== state.settings.showPhonetics &&
        state.settings.showPhonetics &&
        state.currentSourceText
      ) {
        state.lastRenderedSourceText = '';
      }
      applySubtitleOffset();
      showToast(translate('Subtitle position reset'));
      try {
        await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: state.settings });
      } catch {
        // Ignore
      }
    });

    handleEl.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
      event.preventDefault();
      dragging = true;
      startX = event.clientX;
      startY = event.clientY;
      origOx = Number(state.settings.subtitleOffsetX) || 0;
      origOy = Number(state.settings.subtitleOffsetY) || 0;
      handleEl.setPointerCapture?.(event.pointerId);
    });

    handleEl.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      const dx = Math.round(event.clientX - startX);
      const dy = Math.round(event.clientY - startY);
      state.settings.subtitleOffsetX = Math.max(-500, Math.min(500, origOx + dx));
      state.settings.subtitleOffsetY = Math.max(-420, Math.min(120, origOy + dy));
      stageEl.style.transform = `translate(calc(-50% + ${state.settings.subtitleOffsetX}px), ${state.settings.subtitleOffsetY}px)`;
    });

    const finishDrag = async () => {
      if (!dragging) return;
      dragging = false;
      try {
        await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: state.settings });
      } catch {
        // Ignore
      }
    };

    handleEl.addEventListener('pointerup', finishDrag);
    handleEl.addEventListener('pointercancel', finishDrag);
  }

  function showToast(message, durationMs = 1500) {
    if (!state.toastEl) return;
    state.toastEl.textContent = message;
    state.toastEl.classList.add('is-visible');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(hideToast, durationMs);
  }

  function hideToast() {
    state.toastEl?.classList.remove('is-visible');
    state.overlayRoot?.classList.remove('has-notice');
  }

  /** A longer message that is also shown while there are no subtitles. */
  function showNotice(message) {
    clearTimeout(state.noticeRetryTimer);
    if (!state.toastEl?.isConnected) {
      // YouTube can refuse before its player is on the page
      state.noticeRetryTimer = setTimeout(() => showNotice(message), 500);
      return;
    }
    state.overlayRoot.classList.add('has-notice');
    showToast(message, NOTICE_MS);
  }

  function clearNotice() {
    clearTimeout(state.noticeRetryTimer);
    if (state.overlayRoot?.classList.contains('has-notice')) hideToast();
  }

  function getWordIndexAt(x, y) {
    const button = state.shadowRoot?.elementFromPoint(x, y)?.closest?.('.dsl-word');
    return button ? Number(button.dataset.index) : -1;
  }

  /** Shows which words are being grouped or looked up, as one piece. Kept when the line is drawn again. */
  function markPickedWords(first = -1, last = -1) {
    state.pickedWords = { first, last, lineText: state.currentSourceText };
    for (const el of state.sourceLineEl?.children || []) {
      const index = Number(el.dataset.index);
      const isWord = el.classList.contains('dsl-word');
      el.classList.toggle('is-picked', first >= 0 && index >= (isWord ? first : first + 1) && index <= last);
    }
  }

  function lookUpGroup(first, last) {
    const buttons = [...state.sourceLineEl.querySelectorAll('.dsl-word')].slice(first, last + 1);
    if (!buttons.length) return;
    openWordPopover(buttons.map((button) => button.dataset.word).join(' '), buttons[0]);
    markPickedWords(first, last);
  }

  /** Browsers cannot select text inside buttons, so dragging over the words is followed here. */
  function setupWordGrouping(sourceLineEl) {
    sourceLineEl.addEventListener('pointerdown', (event) => {
      const start = event.button === 0 ? getWordIndexAt(event.clientX, event.clientY) : -1;
      state.wordDrag = start < 0 ? null : { start, group: null, lineText: state.currentSourceText };
    });
    window.addEventListener('pointermove', (event) => {
      const drag = state.wordDrag;
      if (!drag) return;
      const index = getWordIndexAt(event.clientX, event.clientY);
      if (index < 0 || (index === drag.start && !drag.group)) return;
      if (!drag.group && state.videoEl && !state.videoEl.paused) {
        // The line must not move on while words are chosen. Closing the card plays the video again
        state.videoEl.pause();
        state.pausedByLookup = true;
      }
      const reach = Math.min(Math.abs(index - drag.start), MAX_GROUP_WORDS - 1);
      drag.group = index < drag.start ? { first: drag.start - reach, last: drag.start } : { first: drag.start, last: drag.start + reach };
      markPickedWords(drag.group.first, drag.group.last);
    }, { capture: true, signal: pageListeners.signal });
    window.addEventListener('pointerup', () => {
      const group = state.wordDrag?.lineText === state.currentSourceText ? state.wordDrag?.group : null;
      state.wordDrag = null;
      if (!group) return;
      // Browsers can send a click right after the drag
      state.wordDraggedAt = Date.now();
      lookUpGroup(group.first, group.last);
    }, { capture: true, signal: pageListeners.signal });
    window.addEventListener('pointercancel', () => {
      if (state.wordDrag?.group) markPickedWords();
      state.wordDrag = null;
    }, { capture: true, signal: pageListeners.signal });
  }

  function syncControlsVisibility() {
    if (!state.playerEl || !state.overlayRoot) return;
    const controlsHidden = state.playerEl.classList.contains('ytp-autohide');
    state.overlayRoot.classList.toggle('is-controls-hidden', controlsHidden);
  }

  function scheduleRender() {
    if (state.renderScheduled) return;
    state.renderScheduled = true;
    requestAnimationFrame(() => {
      state.renderScheduled = false;
      renderOverlay();
    });
  }

  function renderOverlay() {
    if (!state.overlayRoot || !state.sourceLineEl || !state.targetLineEl) return;

    state.overlayRoot.dataset.size = state.settings.fontSize || 'medium';

    if (!state.settings.enabled || !state.currentSourceText) {
      hideScorePanel();
      state.overlayRoot.classList.add('is-empty');
      updateNativeCaptionVisibility();
      return;
    }

    if (state.scoreLineText && state.scoreLineText !== state.currentSourceText) {
      hideScorePanel();
    }

    state.overlayRoot.classList.remove('is-empty');
    updateNativeCaptionVisibility();

    // Only rebuild source word buttons when source text or saved words actually changed
    if (
      state.lastRenderedSourceText !== state.currentSourceText ||
      state.lastSavedWordsVersion !== state.savedWordsVersion
    ) {
      state.lastRenderedSourceText = state.currentSourceText;
      state.lastSavedWordsVersion = state.savedWordsVersion;

      const tokens = tokenizeSubtitle(state.currentSourceText);
      const wordList = tokens.filter((t) => t.type === 'word');
      state.lastClickedWordIdx = -1;
      state.renderedWordSlots = [];
      state.lastActiveWordIdx = -1;
      let wordIdx = 0;
      const savedGroups = findSavedGroups(wordList.map((w) => w.normalized), state.savedWords);
      const isInSavedGroup = (index, isWord) =>
        savedGroups.some(({ first, last }) => index >= (isWord ? first : first + 1) && index <= last);

      // Compute per-word [start, end] timings from exact json3 wordTimings or proportional interpolation
      const activeCue =
        state.activeTimelineIndex >= 0 ? state.timelineCues[state.activeTimelineIndex] : null;
      const computedTimes = computeWordSlots(activeCue, wordList);

      const fragment = document.createDocumentFragment();
      const missingIpaWords = [];
      for (const token of tokens) {
        if (token.type === 'word') {
          const currentIdx = wordIdx++;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'dsl-word';
          btn.dataset.index = String(currentIdx);
          btn.classList.toggle('is-saved', isInSavedGroup(currentIdx, true));

          const ipaSpan = document.createElement('span');
          ipaSpan.className = 'dsl-word-ipa';
          const cachedIpa = state.ipaCache.get(token.normalized);
          if (cachedIpa) {
            ipaSpan.textContent = formatPhonetic(
              cachedIpa,
              state.settings.phoneticStyle || 'ipa',
              state.settings.targetLang || 'vi'
            );
          } else if (
            state.settings.showPhonetics &&
            /^[a-z][a-z'-]*$/i.test(token.normalized) &&
            !state.ipaRequested.has(token.normalized)
          ) {
            missingIpaWords.push(token.normalized);
          }

          const textSpan = document.createElement('span');
          textSpan.className = 'dsl-word-text';
          textSpan.textContent = token.text;

          btn.append(ipaSpan, textSpan);
          btn.dataset.word = token.text;
          btn.dataset.normalized = token.normalized;
          const isClickToPractise = SpeechRecognitionCtor && !IS_PHONE_SITE;
          const lookupHint = IS_PHONE_SITE ? translate('Tap to look up word') : translate('Click to look up word');
          btn.title = isClickToPractise ? translate('Click: practise speaking · Double-click: look up word') : lookupHint;
          btn.addEventListener('click', (event) => {
            event.stopPropagation();
            if (Date.now() - state.wordDraggedAt < CLICK_AFTER_DRAG_MS) return;
            if (event.shiftKey && state.lastClickedWordIdx >= 0 && state.lastClickedWordIdx !== currentIdx) {
              clearTimeout(state.wordClickTimer);
              state.wordClickTimer = null;
              const from = Math.min(state.lastClickedWordIdx, currentIdx);
              const to = Math.max(state.lastClickedWordIdx, currentIdx);
              if (to - from < MAX_GROUP_WORDS) {
                state.lastClickedWordIdx = currentIdx;
                lookUpGroup(from, to);
                return;
              }
            }
            state.lastClickedWordIdx = currentIdx;
            const wordClip = buildWordClip(computedTimes[currentIdx] || null, activeCue);

            // Phones have no reliable double-tap: a tap looks the word up and practice moves into the popup
            if (!isClickToPractise) {
              openWordPopover(token.text, btn, {
                text: token.text,
                wordIdx: currentIdx,
                clip: wordClip,
                lineText: state.currentSourceText
              });
              markPickedWords(currentIdx, currentIdx);
              return;
            }

            // Delay briefly so a double-click opens dictionary lookup without triggering mic
            clearTimeout(state.wordClickTimer);
            state.wordClickTimer = setTimeout(() => {
              state.wordClickTimer = null;
              startSpeakingPractice(token.text, currentIdx, wordClip, true);
            }, 240);
          });
          btn.addEventListener('dblclick', (event) => {
            event.stopPropagation();
            event.preventDefault();
            clearTimeout(state.wordClickTimer);
            state.wordClickTimer = null;
            stopSpeakerClip();
            state.speakingPracticeSeq++;
            if (state.speechRecognition) {
              const rec = state.speechRecognition;
              rec.onerror = null;
              rec.onresult = null;
              rec.abort();
            }
            clearSpeakingTargetHighlight();
            state.lastClickedWordIdx = currentIdx;
            openWordPopover(token.text, btn);
            markPickedWords(currentIdx, currentIdx);
          });
          if (computedTimes[currentIdx]) {
            state.renderedWordSlots.push({
              btn,
              start: computedTimes[currentIdx].start,
              end: computedTimes[currentIdx].end
            });
          }
          fragment.appendChild(btn);
        } else {
          // Belongs to a group only when the words on both sides do
          const gap = document.createElement('span');
          gap.className = 'dsl-gap';
          gap.dataset.index = String(wordIdx);
          gap.textContent = token.text;
          gap.classList.toggle('is-saved', isInSavedGroup(wordIdx, false));
          fragment.appendChild(gap);
        }
      }
      state.sourceLineEl.replaceChildren(fragment);
      // Saving a word draws the line again
      const { first, last, lineText } = state.pickedWords;
      if (lineText === state.currentSourceText) markPickedWords(first, last);

      // Rebuilt buttons (e.g. after saving a word) must keep the practised word highlighted
      if (state.speakingTargetWordIdx >= 0) {
        if (state.speakingTargetLineText === state.currentSourceText) {
          lockWordHighlight(state.speakingTargetWordIdx);
        } else {
          clearSpeakingTargetHighlight();
        }
      }

      if (state.settings.showPhonetics && missingIpaWords.length > 0) {
        requestPhoneticsForWords(missingIpaWords);
      }
    }

    state.sourceLineEl.classList.toggle('has-phonetics', Boolean(state.settings.showPhonetics));
    const karaokeOn = Boolean(state.settings.karaokeHighlight) && state.renderedWordSlots.length > 0;
    state.sourceLineEl.classList.toggle('is-karaoke', karaokeOn);
    if (karaokeOn && state.videoEl) {
      syncWordHighlight(state.videoEl.currentTime);
    }

    // Render translated line
    if (!state.settings.showTranslation) {
      state.targetLineEl.classList.add('is-hidden');
    } else {
      state.targetLineEl.classList.remove('is-hidden');
      const shouldBlur = Boolean(state.settings.blurTranslation) && !state.blurRevealed;
      state.targetLineEl.classList.toggle('is-blurred', shouldBlur);
      if (state.currentTranslatedText) {
        if (state.currentTranslationIsAi) {
          const spark = document.createElement('span');
          spark.className = 'dsl-ai-spark';
          spark.textContent = '✦';
          state.targetLineEl.replaceChildren(
            spark,
            document.createTextNode(state.currentTranslatedText)
          );
        } else {
          state.targetLineEl.textContent = state.currentTranslatedText;
        }
        state.targetLineEl.classList.remove('is-loading');
      } else {
        state.targetLineEl.textContent = '…';
        state.targetLineEl.classList.add('is-loading');
      }
    }
  }

  async function requestPhoneticsForWords(words) {
    const unique = Array.from(new Set(words)).filter((w) => !state.ipaRequested.has(w));
    if (unique.length === 0) return;
    for (const w of unique) state.ipaRequested.add(w);

    const res = await sendMessage(MESSAGE_TYPES.LOOKUP_PHONETICS, { words: unique });
    if (!res?.ok || !res.data) return;

    for (const [word, ipa] of Object.entries(res.data)) {
      state.ipaCache.set(word, ipa || '');
    }

    // Fill IPA spans in-place without rebuilding word buttons
    if (state.sourceLineEl) {
      const btns = state.sourceLineEl.querySelectorAll('.dsl-word');
      for (const btn of btns) {
        const norm = btn.dataset.normalized;
        const ipa = norm ? state.ipaCache.get(norm) : '';
        if (ipa) {
          const span = btn.querySelector('.dsl-word-ipa');
          if (span && !span.textContent) {
            span.textContent = formatPhonetic(
              ipa,
              state.settings.phoneticStyle || 'ipa',
              state.settings.targetLang || 'vi'
            );
          }
        }
      }
    }
  }

  function computeWordSlots(cue, wordList) {
    if (!cue || !wordList.length) return [];
    const totalWords = wordList.length;

    // 1. Exact YouTube json3 per-word timings when available and aligned
    if (Array.isArray(cue.wordTimings) && cue.wordTimings.length === totalWords) {
      const hasDistinctOffsets = cue.wordTimings.some((w, i) => i > 0 && w.start > cue.wordTimings[0].start);
      if (hasDistinctOffsets) {
        return cue.wordTimings.map((w, i) => ({
          start: w.start,
          end: i < totalWords - 1 ? Math.max(w.start + 0.05, cue.wordTimings[i + 1].start) : cue.end,
          isExact: true
        }));
      }
    }

    // 2. Smooth character-weighted interpolation across [cue.start, cue.end]
    const duration = Math.max(0.2, cue.end - cue.start);
    const weights = wordList.map((w) => Math.max(2, w.text.length + 1));
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    const slots = [];
    let cursor = cue.start;
    for (let i = 0; i < totalWords; i++) {
      const segDur = (weights[i] / totalWeight) * duration;
      const next = i === totalWords - 1 ? cue.end : cursor + segDur;
      slots.push({ start: cursor, end: next });
      cursor = next;
    }
    return slots;
  }

  function syncWordHighlight(currentTime) {
    if (!state.settings.karaokeHighlight || !state.renderedWordSlots.length) return;
    // Keep highlight locked on the selected word while practising or replaying its Listen clip
    if (state.speakingTargetBtn?.isConnected) return;
    let activeIdx = -1;
    const slots = state.renderedWordSlots;
    for (let i = 0; i < slots.length; i++) {
      if (currentTime >= slots[i].start) {
        activeIdx = i;
      } else {
        break;
      }
    }
    if (activeIdx === state.lastActiveWordIdx) return;
    state.lastActiveWordIdx = activeIdx;

    for (let i = 0; i < slots.length; i++) {
      const el = slots[i].btn;
      el.classList.toggle('is-speaking', i === activeIdx);
      el.classList.toggle('is-spoken', i < activeIdx);
    }
  }

  function isFullAiMode() {
    if (state.sessionAiFallback) return false;
    const provider = state.settings.translationProvider || 'microsoft';
    if (
      provider !== 'gemini' &&
      provider !== 'claude' &&
      provider !== 'vps_claude' &&
      provider !== 'vps_gemini'
    ) {
      return false;
    }
    if ((state.settings.aiScope || 'both') !== 'both') return false;
    if (provider === 'vps_claude' || provider === 'vps_gemini') {
      return hasCloudAccess();
    }
    if (provider === 'gemini') return Boolean(state.settings.geminiApiKey?.trim());
    if (provider === 'claude') return Boolean(state.settings.claudeApiKey?.trim());
    return false;
  }

  function getActiveFreeProvider() {
    const p = state.settings.translationProvider || 'microsoft';
    return p === 'free' || p === 'chrome_ai' ? p : 'microsoft';
  }

  /** For showing who translated a saved video. 'free' has always meant Google Translate in the settings. */
  function getEngineName(stage) {
    const provider = stage === 'ai' ? state.settings.translationProvider || '' : getActiveFreeProvider();
    // Google steps in when Microsoft does not answer
    if (stage !== 'ai' && state.freeEngineInUse === 'free') return 'google';
    const names = { free: 'google', vps_claude: 'claude', vps_gemini: 'gemini' };
    return names[provider] || provider;
  }

  function getCacheKey(text, stage = 'free') {
    const provider = stage === 'ai' ? state.settings.translationProvider || 'free' : getActiveFreeProvider();
    return `${provider}|${state.settings.sourceLang}|${state.settings.targetLang}|${text}`;
  }

  /**
   * Translation to show for a line, or null when it still has to be requested.
   * After a fallback a finished AI line stays as good as a free one, so neither is requested again.
   */
  function findCachedTranslation(text) {
    const isAiWanted = isFullAiMode();
    const aiText = isAiWanted || state.sessionAiFallback ? state.translationCache.get(getCacheKey(text, 'ai')) : '';
    if (aiText) return { text: aiText, isAi: true };
    const freeText = isAiWanted ? '' : state.translationCache.get(getCacheKey(text, 'free'));
    return freeText ? { text: freeText, isAi: false } : null;
  }

  function pushRecentLine(line) {
    const clean = String(line || '').trim();
    if (!clean || clean.length < 4) return;
    const prev = state.recentLines[state.recentLines.length - 1];
    if (prev === clean) return;
    // If the new line extends the previous streaming ASR line, replace it instead of duplicating
    if (prev && clean.startsWith(prev)) {
      state.recentLines[state.recentLines.length - 1] = clean;
      return;
    }
    state.recentLines.push(clean);
    if (state.recentLines.length > 4) {
      state.recentLines.shift();
    }
  }

  function getVideoPersistKey(videoId, stage) {
    if (!videoId) return '';
    const provider = stage === 'ai' ? state.settings.translationProvider || 'microsoft' : getActiveFreeProvider();
    return `${videoId}|${provider}|${state.settings.targetLang || 'vi'}`;
  }

  async function hydrateVideoTranslationCache(videoId = getCurrentVideoId()) {
    // The free lines are loaded as well: if the AI fails again, they are used instead of being translated again
    const stages = isFullAiMode() ? ['ai', 'free'] : ['free'];
    const vKey = getVideoPersistKey(videoId, stages[0]);
    if (!vKey || state.loadedVideoCacheKey === vKey) return;
    state.loadedVideoCacheKey = vKey;
    await Promise.all(stages.map((stage) => hydrateStage(videoId, stage)));
  }

  async function hydrateStage(videoId, stage) {
    try {
      const data = await chrome.storage.local.get(STORAGE_KEYS.VIDEO_CACHE);
      const entry = data[STORAGE_KEYS.VIDEO_CACHE]?.[getVideoPersistKey(videoId, stage)];
      let translations = entry?.map;

      // If not cached locally, try pulling from Cloud Sync server (when signed in)
      if (!translations) {
        const res = await sendMessage(MESSAGE_TYPES.SYNC_PULL_TRANSCRIPT, {
          videoId,
          targetLang: state.settings.targetLang || 'vi',
          stage
        });
        translations = res?.data?.translations;
      }

      for (const [srcText, translatedText] of Object.entries(translations || {})) {
        if (srcText && translatedText) setCache(getCacheKey(srcText, stage), translatedText);
      }
    } catch {
      // Nothing saved can be read: the lines are translated as for a new video
    }
  }

  function schedulePersistVideoCache() {
    const videoId = getCurrentVideoId();
    if (!videoId || !state.timelineCues.length) return;
    // Never postponed by the next batch, or leaving a long video early would lose every line
    if (state.persistCacheTimer) return;
    state.persistCacheTimer = setTimeout(async () => {
      state.persistCacheTimer = null;
      if (state.timelineVideoId !== videoId) return;
      // Lines the AI finished before it failed are kept too
      if (state.sessionAiFallback) await persistCurrentVideoCache(videoId, 'ai');
      await persistCurrentVideoCache(videoId, isFullAiMode() ? 'ai' : 'free');
    }, PERSIST_INTERVAL_MS);
  }

  async function persistCurrentVideoCache(videoId, stage) {
    const vKey = getVideoPersistKey(videoId, stage);
    if (!vKey || !state.timelineCues.length) return;

    const map = {};
    let count = 0;
    for (const cue of state.timelineCues) {
      const tr = state.translationCache.get(getCacheKey(cue.text, stage));
      if (tr) {
        map[cue.text] = tr;
        count++;
      }
    }
    if (count === 0) return;

    try {
      const data = await chrome.storage.local.get(STORAGE_KEYS.VIDEO_CACHE);
      const store =
        data[STORAGE_KEYS.VIDEO_CACHE] && typeof data[STORAGE_KEYS.VIDEO_CACHE] === 'object'
          ? { ...data[STORAGE_KEYS.VIDEO_CACHE] }
          : {};

      store[vKey] = {
        updatedAt: Date.now(),
        count,
        map
      };

      // LRU eviction: keep only the most recent MAX_PERSISTED_TRANSCRIPTS entries,
      // and retry with fewer entries if storage quota is tight on 2h+ videos.
      const entries = Object.entries(store).sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0));
      let limit = Math.min(entries.length, MAX_PERSISTED_TRANSCRIPTS);
      while (limit >= 1) {
        const trimmed = {};
        for (const [k, v] of entries.slice(0, limit)) {
          trimmed[k] = v;
        }
        const isOverBudget = new TextEncoder().encode(JSON.stringify(trimmed)).length > MAX_VIDEO_CACHE_BYTES;
        if (isOverBudget && limit > 1) {
          limit = Math.max(1, Math.floor(limit / 2));
          continue;
        }
        try {
          await chrome.storage.local.set({ [STORAGE_KEYS.VIDEO_CACHE]: trimmed });
          break;
        } catch (saveErr) {
          const msg = String(saveErr?.message || '');
          if (msg.includes('Extension context invalidated')) {
            teardownDeadContext();
            break;
          }
          if (limit === 1) break;
          limit = Math.max(1, Math.floor(limit / 2));
        }
      }

      // Push synced transcript + translations to Cloud Sync server (no-op if signed out)
      const isComplete = state.timelineCues.every((cue) => findCachedTranslation(cue.text));
      const syncBucket = isComplete ? `full:${count}` : String(Math.floor(count / 45));
      if (count >= 10 && syncBucket !== state.syncedTranscriptBuckets.get(vKey)) {
        state.syncedTranscriptBuckets.set(vKey, syncBucket);
        const compactCues = state.timelineCues.map((c) => ({
          start: c.start,
          end: c.end,
          text: c.text
        }));
        sendMessage(MESSAGE_TYPES.SYNC_PUSH_TRANSCRIPT, {
          videoId,
          sourceLang: state.settings.sourceLang || 'auto',
          targetLang: state.settings.targetLang || 'vi',
          providerStage: stage,
          engine: getEngineName(stage),
          videoTitle: getCurrentVideoTitle(),
          cues: compactCues,
          translations: map
        }).catch(() => {});
      }
    } catch (err) {
      if (String(err?.message || '').includes('Extension context invalidated')) {
        teardownDeadContext();
      }
    }
  }

  function setCache(key, value) {
    // Never evict cues belonging to the currently active video (even 6-10h livestreams!)
    const dynamicLimit = Math.max(MAX_CACHE_SIZE, state.timelineCues.length * 2 + 1000);
    if (state.translationCache.size >= dynamicLimit) {
      const oldestKey = state.translationCache.keys().next().value;
      state.translationCache.delete(oldestKey);
    }
    state.translationCache.set(key, value);
  }

  async function requestFreeTranslation(text) {
    if (!text || !state.settings.enabled || !state.settings.showTranslation) return;

    const freeKey = getCacheKey(text, 'free');
    if (state.translationCache.has(freeKey)) {
      if (state.currentSourceText === text && !state.currentTranslationIsAi) {
        state.currentTranslatedText = state.translationCache.get(freeKey);
        scheduleRender();
      }
      return;
    }

    const seq = ++state.translateSeq;
    const previousLines = state.recentLines.filter((l) => l !== text).slice(-3);
    const response = await sendMessage(MESSAGE_TYPES.TRANSLATE_TEXT, {
      text,
      sourceLang: state.settings.sourceLang,
      targetLang: state.settings.targetLang,
      previousLines,
      forceProvider: 'free'
    });

    if (response?.ok && response.data?.translatedText) {
      setCache(freeKey, response.data.translatedText);
      // Only update UI if AI hasn't already upgraded this exact line
      if (state.currentSourceText === text && !state.currentTranslationIsAi && seq === state.translateSeq) {
        state.currentTranslatedText = response.data.translatedText;
        scheduleRender();
      }
    }
  }

  async function requestAiUpgrade(text) {
    if (!text || !state.settings.enabled || !state.settings.showTranslation || !isFullAiMode()) return;

    const aiKey = getCacheKey(text, 'ai');
    if (state.translationCache.has(aiKey)) {
      if (state.currentSourceText === text) {
        state.currentTranslatedText = state.translationCache.get(aiKey);
        state.currentTranslationIsAi = true;
        scheduleRender();
      }
      return;
    }

    const seq = ++state.aiTranslateSeq;
    const previousLines = state.recentLines.filter((l) => l !== text).slice(-3);
    const response = await sendMessage(MESSAGE_TYPES.TRANSLATE_TEXT, {
      text,
      sourceLang: state.settings.sourceLang,
      targetLang: state.settings.targetLang,
      previousLines,
      videoTitle: getCurrentVideoTitle(),
      forceProvider: 'ai'
    });

    if (response?.ok && response.data?.translatedText) {
      setCache(aiKey, response.data.translatedText);
      if (state.currentSourceText === text && seq === state.aiTranslateSeq) {
        state.currentTranslatedText = response.data.translatedText;
        state.currentTranslationIsAi = true;
        scheduleRender();
      }
    }
  }

  function requestTranslation(text) {
    requestFreeTranslation(text);
    if (isFullAiMode()) {
      requestAiUpgrade(text);
    }
  }

  function isNativeCcActive() {
    if (!state.playerEl) return true;
    const ccBtn = state.playerEl.querySelector('.ytp-subtitles-button');
    if (ccBtn) {
      const pressed = ccBtn.getAttribute('aria-pressed');
      if (pressed === 'false') return false;
    }
    return true;
  }

  function findExactTimelineCueIndex(time) {
    const cues = state.timelineCues;
    if (!cues.length) return -1;
    let lo = 0;
    let hi = cues.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (time < cues[mid].start) {
        hi = mid - 1;
      } else if (time > cues[mid].end) {
        lo = mid + 1;
      } else {
        return mid;
      }
    }
    return -1;
  }

  function findTimelineCueIndex(time) {
    const cues = state.timelineCues;
    if (!cues.length) return -1;
    let lo = 0;
    let hi = cues.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (time < cues[mid].start) {
        hi = mid - 1;
      } else if (time > cues[mid].end) {
        lo = mid + 1;
      } else {
        return mid;
      }
    }
    return Math.min(cues.length - 1, Math.max(0, lo));
  }

  /** Only while they can arrive: YouTube sends none before the video plays, during an advert or with CC off. */
  function isLoadingSubtitles() {
    return (
      state.settings.enabled &&
      state.loadingMsLeft > 0 &&
      Boolean(state.videoEl) &&
      !state.videoEl.paused &&
      !state.playerEl.classList.contains('ad-showing') &&
      isNativeCcActive()
    );
  }

  function startLoadingSubtitles() {
    stopLoadingSubtitles();
    const videoId = getCurrentVideoId();
    if (!videoId || hasTimelineFor(videoId)) return;
    state.loadingMsLeft = LONGEST_LOADING_MS;
    state.loadingTimer = setInterval(() => {
      if (isLoadingSubtitles()) state.loadingMsLeft -= LOADING_CHECK_MS;
      if (state.loadingMsLeft <= 0) stopLoadingSubtitles();
      updateTranslationProgressUI();
    }, LOADING_CHECK_MS);
  }

  function stopLoadingSubtitles() {
    clearInterval(state.loadingTimer);
    state.loadingTimer = null;
    state.loadingMsLeft = 0;
  }

  function showLoadingProgress() {
    state.progressEl.hidden = false;
    state.progressEl.classList.remove('is-done', 'is-working', 'is-paused');
    state.progressRingEl.setAttribute('stroke-dashoffset', String((2 * Math.PI * 9.5 * 0.7).toFixed(2)));
    state.progressTextEl.textContent = translate('Loading subtitles');
    state.progressTooltipTitleEl.textContent = translate('Loading Subtitles…');
    state.progressTooltipMetaEl.textContent = translate('Waiting for YouTube to send the subtitles of this video');
    state.progressTooltipHintEl.textContent = translate('Translation starts as soon as they are here.');
  }

  function updateTranslationProgressUI() {
    if (state.helpEl) {
      state.helpEl.hidden = !state.settings.enabled;
    }
    if (!state.progressEl || !state.progressRingEl || !state.progressTextEl) return;

    const total = state.timelineCues.length;
    const isLoading = total === 0 && isLoadingSubtitles();
    state.progressEl.classList.toggle('is-loading', isLoading);
    if (isLoading) {
      showLoadingProgress();
      return;
    }
    if (!state.settings.enabled || !state.settings.showTranslation || total === 0) {
      state.progressEl.hidden = true;
      return;
    }

    const useAi = isFullAiMode();
    let translatedCount = 0;
    for (const cue of state.timelineCues) {
      if (findCachedTranslation(cue.text)) {
        translatedCount++;
      }
    }

    const pct = Math.min(100, Math.round((translatedCount / total) * 100));
    const circumference = 2 * Math.PI * 9.5;
    const offset = circumference * (1 - pct / 100);

    state.progressEl.hidden = false;
    state.progressEl.classList.toggle('is-done', pct >= 100);
    state.progressEl.classList.toggle('is-working', isPrefetching() && pct < 100);
    state.progressEl.classList.toggle('is-paused', state.prefetchPausedByUser && pct < 100);
    state.progressRingEl.setAttribute('stroke-dashoffset', String(offset.toFixed(2)));
    const prefix = state.prefetchPausedByUser && pct < 100 ? '⏸ ' : useAi ? '✦ ' : '';
    // Stays for as long as the free translation does, also after the message is gone
    const suffix = state.sessionAiFallback ? translate(' · Microsoft, not AI') : '';
    state.progressTextEl.textContent = `${prefix}${pct}%${suffix}`;

    const provider = state.settings.translationProvider || 'microsoft';
    const engineLabel = useAi
      ? provider === 'vps_claude'
        ? 'Cloud Claude AI'
        : provider === 'vps_gemini'
          ? 'Cloud Gemini AI'
          : provider === 'claude'
            ? 'Claude AI'
            : 'Gemini AI'
      : state.sessionAiFallback
        ? translate('{reason}. Microsoft Translate is used until it works again', { reason: translateAiFailure(state.sessionAiFallbackReason) })
        : provider === 'microsoft'
          ? translate('Microsoft Translate (Free)')
          : provider === 'chrome_ai'
            ? translate('Chrome Built-in AI (Offline)')
            : translate('Google Translate (Free)');

    if (state.progressTooltipTitleEl) {
      state.progressTooltipTitleEl.textContent =
        pct >= 100
          ? translate('All Subtitles Pre-Translated')
          : state.prefetchPausedByUser
            ? translate('Background Translation Paused')
            : translate('Pre-Translating Subtitles…');
    }
    if (state.progressTooltipMetaEl) {
      state.progressTooltipMetaEl.textContent = `${engineLabel} · ${translate('{done} of {total} lines', { done: translatedCount, total })} (${pct}%)`;
    }
    if (state.progressTooltipHintEl) {
      state.progressTooltipHintEl.textContent =
        pct >= 100
          ? translate('100% cached — instant 0ms playback & scrubbing.')
          : state.prefetchPausedByUser
            ? translate('Click this ring to resume background translation.')
            : translate('Click this ring anytime to pause background translation.');
    }
  }

  function pickNextPendingWindow() {
    const total = state.timelineCues.length;
    if (!total) return -1;
    const totalWindows = Math.ceil(total / PREFETCH_WINDOW_SIZE);
    const currentTime = state.videoEl ? state.videoEl.currentTime : 0;
    const curIdx = findTimelineCueIndex(currentTime);
    const startWin = Math.floor(Math.max(0, curIdx) / PREFETCH_WINDOW_SIZE);

    // Search forward from current playback position, then wrap around from 0.
    // Always verify translationCache directly so no missing/evicted cue is ever skipped.
    for (let offset = 0; offset < totalWindows; offset++) {
      const w = (startWin + offset) % totalWindows;
      const s = w * PREFETCH_WINDOW_SIZE;
      const e = Math.min(total, s + PREFETCH_WINDOW_SIZE);
      for (let i = s; i < e; i++) {
        if (!findCachedTranslation(state.timelineCues[i].text)) {
          return w;
        }
      }
    }
    return -1;
  }

  function isPrefetching() {
    return state.prefetchRunGeneration === state.prefetchGeneration;
  }

  async function ensurePrefetchLoopRunning() {
    // A request for the previous video can take long, and this video must not wait for it
    if (isPrefetching() || state.prefetchPausedByUser) return;
    if (!state.settings.enabled || !state.settings.showTranslation || !state.timelineCues.length) return;

    const gen = state.prefetchGeneration;
    state.prefetchRunGeneration = gen;
    updateTranslationProgressUI();

    try {
      while (
        gen === state.prefetchGeneration &&
        !state.prefetchPausedByUser &&
        state.settings.enabled &&
        state.settings.showTranslation
      ) {
        const nextWin = pickNextPendingWindow();
        if (nextWin === -1) break;

        const ok = await prefetchWindow(nextWin);
        if (gen !== state.prefetchGeneration) break;
        updateTranslationProgressUI();

        // Short breather between batches to avoid rate limits (longer pause if an error occurred)
        await new Promise((r) => setTimeout(r, ok ? 250 : 2500));
      }
    } finally {
      if (gen === state.prefetchGeneration) {
        state.prefetchRunGeneration = -1;
        updateTranslationProgressUI();
      }
    }
  }

  /** Free translation takes over for a while. The learner's choice in the settings stays, and AI is tried again. */
  function startAiFallback(reason) {
    state.sessionAiFallback = true;
    state.sessionAiFallbackReason = describeAiFailure(state.settings.translationProvider, reason);
    showNotice(
      translate('{reason}. Using Microsoft Translate until it works again.', {
        reason: translateAiFailure(state.sessionAiFallbackReason)
      })
    );
    updateTranslationProgressUI();
    scheduleAiRetry();
  }

  function resetAiFallback() {
    clearTimeout(state.aiRetryTimer);
    state.sessionAiFallback = false;
    state.sessionAiFallbackReason = '';
    state.aiRetryMs = FIRST_AI_RETRY_MS;
    state.freeEngineInUse = '';
  }

  function scheduleAiRetry() {
    clearTimeout(state.aiRetryTimer);
    state.aiRetryTimer = setTimeout(retryAi, state.aiRetryMs);
    state.aiRetryMs = Math.min(state.aiRetryMs * 2, LONGEST_AI_RETRY_MS);
  }

  /** Asks for the next few lines only. The free translations stay on screen until the AI has really answered. */
  async function retryAi() {
    if (!state.sessionAiFallback) return;
    const time = state.videoEl?.currentTime || 0;
    const cues = state.timelineCues
      .filter((cue) => cue.end >= time && !state.translationCache.has(getCacheKey(cue.text, 'ai')))
      .slice(0, PREFETCH_WINDOW_SIZE);
    if (!cues.length || state.videoEl?.paused || document.hidden) {
      scheduleAiRetry();
      return;
    }
    const gen = state.prefetchGeneration;
    const response = await sendMessage(MESSAGE_TYPES.TRANSLATE_BATCH, {
      cues: cues.map(({ id, text }) => ({ id, text })),
      sourceLang: state.settings.sourceLang,
      targetLang: state.settings.targetLang,
      videoTitle: getCurrentVideoTitle(),
      isFreeFallbackSkipped: true
    });
    if (gen !== state.prefetchGeneration) return;
    if (!response?.ok || !response.data?.isAi) {
      scheduleAiRetry();
      return;
    }
    for (const cue of cues) {
      const translated = String(response.data.translations[String(cue.id)] || '').trim();
      if (translated) setCache(getCacheKey(cue.text, 'ai'), translated);
    }
    resetAiFallback();
    showToast(translate('{name} is translating again', { name: getAiName() }), 4000);
    logEvent('info', 'ai-recovered', `${getAiName()} is translating again`);
    const current = findCachedTranslation(state.currentSourceText);
    if (current) {
      state.currentTranslatedText = current.text;
      state.currentTranslationIsAi = current.isAi;
      scheduleRender();
    }
    schedulePersistVideoCache();
    updateTranslationProgressUI();
    triggerPrefetchAroundCurrentTime();
  }

  /** "Claude is overloaded" is known as "{name} is overloaded". */
  function translateAiFailure(reason) {
    const name = /^(Claude|Gemini) /.exec(reason)?.[1];
    return name ? translate(reason.replace(name, '{name}'), { name }) : translate(reason);
  }

  function getAiName() {
    return state.settings.translationProvider.includes('claude') ? 'Claude' : 'Gemini';
  }

  /** An AI is chosen for subtitles, but there is no account or key to use it with. */
  function noticeMissingAiAccess() {
    const provider = state.settings.translationProvider || 'microsoft';
    const isAiChosen = ['gemini', 'claude', 'vps_gemini', 'vps_claude'].includes(provider);
    if (!isAiChosen || state.settings.aiScope === 'lookup_only' || hasAi() || !state.settings.showTranslation) return;
    const problem = provider.startsWith('vps_')
      ? '{name} needs you to sign in under Account & sync'
      : '{name} needs an API key in Settings';
    const reason = translate(problem, { name: getAiName() });
    showNotice(translate('{reason}. Using Microsoft Translate until it works again.', { reason }));
    logEvent('warning', 'ai-not-set-up', problem.replace('{name}', getAiName()));
  }

  async function prefetchWindow(windowIndex) {
    if (!state.settings.enabled || !state.settings.showTranslation) return false;
    if (!state.timelineCues.length || windowIndex < 0) return false;

    const start = windowIndex * PREFETCH_WINDOW_SIZE;
    if (start >= state.timelineCues.length) return true;
    const end = Math.min(state.timelineCues.length, start + PREFETCH_WINDOW_SIZE);

    const wantAi = isFullAiMode();
    const stage = wantAi ? 'ai' : 'free';
    const winKey = `${state.prefetchGeneration}|${stage}|${state.settings.targetLang}|${windowIndex}`;

    const batch = [];
    for (let i = start; i < end; i++) {
      const cue = state.timelineCues[i];
      if (!findCachedTranslation(cue.text)) {
        batch.push({ id: cue.id, text: cue.text });
      }
    }
    if (batch.length === 0) {
      state.prefetchedWindows.add(winKey);
      return true;
    }

    // Pre-fetch IPA phonetics for all upcoming words in this window in parallel (0ms display!)
    if (state.settings.showPhonetics) {
      const windowWords = [];
      for (let i = start; i < end; i++) {
        const toks = tokenizeSubtitle(state.timelineCues[i].text);
        for (const t of toks) {
          if (
            t.type === 'word' &&
            /^[a-z][a-z'-]*$/i.test(t.normalized) &&
            !state.ipaCache.has(t.normalized) &&
            !state.ipaRequested.has(t.normalized)
          ) {
            windowWords.push(t.normalized);
          }
        }
      }
      if (windowWords.length > 0) {
        requestPhoneticsForWords(windowWords);
      }
    }

    const hasSavedFreeLines =
      wantAi && batch.every(({ text }) => state.translationCache.has(getCacheKey(text, 'free')));
    const gen = state.prefetchGeneration;
    const response = await sendMessage(MESSAGE_TYPES.TRANSLATE_BATCH, {
      cues: batch,
      sourceLang: state.settings.sourceLang,
      targetLang: state.settings.targetLang,
      videoTitle: getCurrentVideoTitle(),
      isFreeFallbackSkipped: hasSavedFreeLines
    });

    if (gen !== state.prefetchGeneration) return false;
    if (!response?.ok || !response.data?.translations) {
      return false;
    }

    const map = response.data.translations;
    const resultStage = response.data.isAi ? 'ai' : 'free';
    let stored = 0;

    // If Cloud/AI failed (e.g. away from home IP), temporarily fall back to Microsoft Translate
    // for this video without changing the user's saved setting — auto-recovers on next video!
    if (wantAi && response.data.fallbackFromAi && !state.sessionAiFallback) {
      startAiFallback(response.data.fallbackReason);
    }
    if (!response.data.isAi) state.freeEngineInUse = response.data.provider || '';
    if (hasSavedFreeLines && response.data.fallbackFromAi) return true;

    for (const item of batch) {
      const translated = String(map[String(item.id)] || '').trim();
      if (!translated) continue;
      stored++;
      setCache(getCacheKey(item.text, resultStage), translated);
      if (state.currentSourceText === item.text) {
        state.currentTranslatedText = translated;
        state.currentTranslationIsAi = Boolean(response.data.isAi);
        scheduleRender();
      }
    }

    // Mark window complete when all cues got a non-empty translation (including Microsoft fallback)
    if (stored > 0) {
      schedulePersistVideoCache();
    }
    const effectiveWinKey = `${state.prefetchGeneration}|${resultStage}|${state.settings.targetLang}|${windowIndex}`;
    if (stored >= batch.length) {
      state.prefetchedWindows.add(effectiveWinKey);
      return true;
    }
    return stored > 0;
  }

  function triggerPrefetchAroundCurrentTime() {
    if (!state.timelineCues.length || state.prefetchPausedByUser) return;
    ensurePrefetchLoopRunning();
  }

  function syncFromTimeline() {
    if (!state.timelineCues.length || !state.videoEl) return false;
    if (state.timelineVideoId !== getCurrentVideoId()) return false;
    // Freeze the displayed line while a Listen clip plays (its muted pre-roll may start in the previous line)
    if (state.isClipPlaying) return true;

    // Respect user turning YouTube CC off
    if (!isNativeCcActive()) {
      if (state.currentSourceText) {
        state.currentSourceText = '';
        state.currentTranslatedText = '';
        state.currentTranslationIsAi = false;
        state.activeTimelineIndex = -1;
        scheduleRender();
      }
      return true;
    }

    const currentTime = state.videoEl.currentTime;
    const idx = findExactTimelineCueIndex(currentTime);
    const cue = idx >= 0 ? state.timelineCues[idx] : null;
    const nextText = cue ? cue.text : '';

    if (state.loopCue) {
      const loopAction = getLoopAction(currentTime, state.loopCue);
      if (loopAction === 'stop') {
        setLoopCue(null);
        showToast(translate('🔁 Loop off'));
      } else if (loopAction === 'seek' && !state.videoEl.paused) {
        state.videoEl.currentTime = state.loopCue.start + 0.02;
        return true;
      }
    }

    // Shadowing Mode: auto-pause right at the end of each subtitle line
    if (
      state.settings.shadowingAutoPause &&
      cue &&
      !state.videoEl.paused &&
      !state.popoverOpen &&
      state.shadowPausedCueId !== cue.id &&
      currentTime >= cue.end - 0.1
    ) {
      state.shadowPausedCueId = cue.id;
      state.videoEl.pause();
      showToast(translate('⏸ Shadowing pause — Space to continue, S to repeat'));
    }

    triggerPrefetchAroundCurrentTime();

    if (idx === state.activeTimelineIndex && nextText === state.currentSourceText) {
      syncWordHighlight(currentTime);
      // Check if background batch translation just finished for the currently displayed cue
      if (nextText && !state.currentTranslatedText) {
        const cached = findCachedTranslation(nextText);
        if (cached) {
          state.currentTranslatedText = cached.text;
          state.currentTranslationIsAi = cached.isAi;
          scheduleRender();
        }
      }
      return true;
    }

    if (state.currentSourceText && state.currentSourceText !== nextText) {
      pushRecentLine(state.currentSourceText);
    }

    state.activeTimelineIndex = idx;
    state.currentSourceText = nextText;
    state.blurRevealed = false;

    if (!nextText) {
      state.currentTranslatedText = '';
      state.currentTranslationIsAi = false;
      scheduleRender();
      return true;
    }

    const useAi = isFullAiMode();
    const cached = findCachedTranslation(nextText);

    if (cached) {
      // 0ms instant hit — no mid-reading replacement flicker!
      state.currentTranslatedText = cached.text;
      state.currentTranslationIsAi = cached.isAi;
      scheduleRender();
      return true;
    }

    // Not yet prefetched (e.g. user just opened video or scrubbed far ahead):
    if (useAi) {
      const freeFallback = state.translationCache.get(getCacheKey(nextText, 'free'));
      state.currentTranslatedText = freeFallback || '';
      state.currentTranslationIsAi = false;
      scheduleRender();
      // Immediately fetch this active line with AI (and Free if blank) so it never stays stuck without Vietnamese
      if (!freeFallback) {
        requestFreeTranslation(nextText);
      }
      requestAiUpgrade(nextText);
    } else {
      state.currentTranslatedText = '';
      state.currentTranslationIsAi = false;
      scheduleRender();
      requestFreeTranslation(nextText);
    }
    return true;
  }

  function isForVideo(url, videoId) {
    return !url || !url.includes('v=') || url.includes(`v=${videoId}`);
  }

  async function handleCapturedTimedText(url, body) {
    const currentVid = getCurrentVideoId();
    if (!currentVid || !isForVideo(url, currentVid)) return;

    const cues = parseYouTubeTimedText(body);
    if (cues.length < 2) return;

    state.refusedVideoId = '';
    clearNotice();
    await useTimeline(currentVid, cues);
  }

  function describeRefusal(status) {
    if (status === 429) return 'YouTube is limiting subtitles right now';
    return status === 200 ? 'YouTube sent an empty subtitle file' : 'YouTube could not load the subtitles';
  }

  /** YouTube sometimes limits subtitles (429) or sends none (200). The copy saved from an earlier visit still works then. */
  async function handleRefusedTimedText(url, status) {
    const currentVid = getCurrentVideoId();
    if (!currentVid || !isForVideo(url, currentVid) || state.refusedVideoId === currentVid) return;
    // Before the settings are known the language could be wrong. The bridge repeats this once they are
    if (!state.isReady || !state.settings.enabled || hasTimelineFor(currentVid)) return;
    state.refusedVideoId = currentVid;
    stopLoadingSubtitles();
    updateTranslationProgressUI();

    const cues = await loadSavedCues(currentVid);
    // The user may have moved on, or YouTube may have answered after all
    if (state.refusedVideoId !== currentVid || getCurrentVideoId() !== currentVid) return;

    const reason = describeRefusal(status);
    logEvent('warning', 'subtitles-refused', reason, { status, isSavedCopyShown: cues.length > 0 });
    if (cues.length) {
      showNotice(translate('{reason}. Showing your saved copy.', { reason: translate(reason) }));
      await useTimeline(currentVid, cues);
    } else {
      showNotice(translate('{reason}. Try again later.', { reason: translate(reason) }));
    }
  }

  function hasTimelineFor(videoId) {
    return state.timelineVideoId === videoId && state.timelineCues.length > 0;
  }

  /** The next video tries Cloud AI again, for example when back at home. */
  function forgetTimeline() {
    state.timelineVideoId = '';
    state.timelineCues = [];
    state.activeTimelineIndex = -1;
    state.prefetchedWindows.clear();
    state.prefetchGeneration++;
    resetAiFallback();
    state.loadedVideoCacheKey = '';
    state.refusedVideoId = '';
    clearNotice();
  }

  /** Lines with their times are saved on the sync server only, so this needs an account. */
  async function loadSavedCues(videoId) {
    const stages = isFullAiMode() ? ['ai', 'free'] : ['free', 'ai'];
    for (const stage of stages) {
      const res = await sendMessage(MESSAGE_TYPES.SYNC_PULL_TRANSCRIPT, {
        videoId,
        targetLang: state.settings.targetLang || 'vi',
        stage
      });
      const cues = Array.isArray(res?.data?.cues) ? res.data.cues : [];
      if (cues.length >= 2) {
        keepSavedTranslations(res.data.translations, stage);
        return cues.map((cue, id) => ({ ...cue, id, wordTimings: null }));
      }
    }
    return [];
  }

  /** Also as free ones: whichever engine is on now, a saved AI line is better than translating it again. */
  function keepSavedTranslations(translations, stage) {
    for (const [srcText, translatedText] of Object.entries(translations || {})) {
      if (!srcText || !translatedText) continue;
      setCache(getCacheKey(srcText, stage), translatedText);
      const freeKey = getCacheKey(srcText, 'free');
      if (!state.translationCache.has(freeKey)) setCache(freeKey, translatedText);
    }
  }

  async function useTimeline(videoId, cues) {
    logEvent('info', 'video-started', getCurrentVideoTitle(), { lines: cues.length, translator: state.settings.translationProvider });
    stopLoadingSubtitles();
    state.timelineVideoId = videoId;
    state.timelineCues = cues;
    setLoopCue(null);
    state.activeTimelineIndex = -1;
    state.prefetchedWindows.clear();
    state.prefetchGeneration++;
    resetAiFallback();
    state.loadedVideoCacheKey = '';

    // Hydrate previously translated cues for this video from chrome.storage.local (0 API calls!)
    await hydrateVideoTranslationCache(videoId);

    noticeMissingAiAccess();
    updateTranslationProgressUI();
    triggerPrefetchAroundCurrentTime();
    syncFromTimeline();
  }

  function extractCaptionText() {
    if (!state.playerEl) return '';
    const container =
      state.playerEl.querySelector('.ytp-caption-window-container') ||
      state.playerEl.querySelector('.caption-window') ||
      document.querySelector('.ytp-caption-window-container');
    if (container) {
      // The mobile site nests .ytp-caption-segment inside .caption-visual-line: matching both read lines twice
      let segments = container.querySelectorAll('.ytp-caption-segment');
      if (!segments.length) {
        segments = container.querySelectorAll('.captions-text span, .caption-visual-line');
      }
      if (segments.length) {
        const parts = [];
        for (const seg of segments) {
          const txt = seg.textContent || '';
          if (txt.trim()) parts.push(txt);
        }
        const joined = normalizeSubtitleText(parts.join(' '));
        if (joined) return joined;
      }
    }

    // Fallback for iOS Safari native HTML5 video textTracks
    if (state.videoEl?.textTracks) {
      const activeParts = [];
      for (const track of state.videoEl.textTracks) {
        if (track.mode === 'showing' && track.activeCues?.length) {
          for (const cue of track.activeCues) {
            if (cue.text) activeParts.push(String(cue.text).replace(/<[^>]+>/g, ''));
          }
        }
      }
      if (activeParts.length) {
        return normalizeSubtitleText(activeParts.join(' '));
      }
    }

    return '';
  }

  function handleCaptionMutation() {
    // Primary path: drive directly from captured full timeline (0ms AI hits, zero flicker!)
    if (syncFromTimeline()) return;

    // Fallback path (livestreams or before /api/timedtext is captured): read live DOM captions
    const nextText = extractCaptionText();
    if (nextText === state.currentSourceText) return;

    const prevText = state.currentSourceText;
    if (prevText && (!nextText || !nextText.startsWith(prevText))) {
      pushRecentLine(prevText);
    }

    state.currentSourceText = nextText;

    if (!nextText) {
      clearTimeout(state.debounceTimer);
      clearTimeout(state.aiDebounceTimer);
      state.currentTranslatedText = '';
      state.currentTranslationIsAi = false;
      scheduleRender();
      return;
    }

    const useAi = isFullAiMode();
    const aiKey = useAi ? getCacheKey(nextText, 'ai') : '';
    const freeKey = getCacheKey(nextText, 'free');

    // Trigger background batch prefetch for upcoming cues (~1-2 min ahead)
    triggerPrefetchAroundCurrentTime();

    // Best case: AI translation already cached (from prefetch or previous view) -> 0ms instant!
    if (useAi && state.translationCache.has(aiKey)) {
      clearTimeout(state.debounceTimer);
      clearTimeout(state.aiDebounceTimer);
      state.currentTranslatedText = state.translationCache.get(aiKey);
      state.currentTranslationIsAi = true;
      scheduleRender();
      return;
    }

    // Stage 1: instant Free preview (from cache or ~120ms fetch)
    state.currentTranslationIsAi = false;
    if (state.translationCache.has(freeKey)) {
      clearTimeout(state.debounceTimer);
      state.currentTranslatedText = state.translationCache.get(freeKey);
      scheduleRender();
    } else {
      scheduleRender();
      clearTimeout(state.debounceTimer);
      state.debounceTimer = setTimeout(() => {
        requestFreeTranslation(nextText);
      }, FREE_DEBOUNCE_MS);
    }

    // Stage 2: seamless AI contextual upgrade in parallel
    clearTimeout(state.aiDebounceTimer);
    if (useAi) {
      state.aiDebounceTimer = setTimeout(() => {
        requestAiUpgrade(nextText);
      }, AI_DEBOUNCE_MS);
    }
  }

  function speakWord(word, audioUrl, lang = 'en-US') {
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.play().catch(() => {
        fallbackSpeak(word, lang);
      });
      return;
    }
    fallbackSpeak(word, lang);
  }

  function fallbackSpeak(word, lang) {
    if (typeof window.speechSynthesis === 'undefined') return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = lang || 'en-US';
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore speech synthesis errors
    }
  }

  function positionPopover(anchorEl) {
    // Saving a word rebuilds the subtitle word buttons, detaching the original anchor (its rect would be 0,0)
    const target = anchorEl?.isConnected ? anchorEl : state.sourceLineEl;
    if (!state.popoverEl || !target) return;
    const rect = target.getBoundingClientRect();
    const popWidth = Math.min(360, window.innerWidth - 24);
    const popHeight = state.popoverEl.offsetHeight || 240;

    let left = rect.left + rect.width / 2 - popWidth / 2;
    left = Math.max(12, Math.min(left, window.innerWidth - popWidth - 12));

    let top = rect.top - popHeight - 12;
    if (top < 12) {
      top = Math.min(window.innerHeight - popHeight - 12, rect.bottom + 12);
    }

    state.popoverEl.style.left = `${Math.round(left)}px`;
    state.popoverEl.style.top = `${Math.round(top)}px`;
  }

  function createLookupPractiseButton() {
    const target = state.lookupPracticeTarget;
    if (!IS_PHONE_SITE || !SpeechRecognitionCtor || !target) return null;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dsl-icon-btn';
    btn.textContent = '🎤';
    btn.title = translate('Hear the speaker, then say this word');
    btn.setAttribute('aria-label', translate('Practise saying this word'));
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      // Stay paused: the speaker clip plays next and parks on the word
      state.pausedByLookup = false;
      closeWordPopover();
      if (target.lineText !== state.currentSourceText) {
        startSpeakingPractice(target.text);
        return;
      }
      startSpeakingPractice(target.text, target.wordIdx, target.clip, true);
    });
    return btn;
  }

  function closeWordPopover() {
    if (!state.popoverOpen) return;
    state.popoverOpen = false;
    markPickedWords();
    if (state.popoverEl) {
      state.popoverEl.hidden = true;
    }
    if (state.pausedByLookup && state.videoEl && state.videoEl.paused) {
      state.pausedByLookup = false;
      state.videoEl.play().catch(() => {});
    } else {
      state.pausedByLookup = false;
    }
  }

  async function openWordPopover(rawWord, anchorEl, practiceTarget = null) {
    if (!state.popoverEl) return;
    state.lookupPracticeTarget = practiceTarget;

    const cleanWord = String(rawWord || '').trim();
    if (!cleanWord) return;

    if (state.settings.autoPauseOnLookup && state.videoEl && !state.videoEl.paused) {
      state.videoEl.pause();
      state.pausedByLookup = true;
    }

    const contextSentence = state.currentSourceText;
    const contextTranslation = state.currentTranslatedText;
    const seq = ++state.lookupSeq;

    state.popoverOpen = true;
    state.popoverEl.hidden = false;

    // Loading state
    state.popoverEl.replaceChildren();
    const loadingHeader = document.createElement('div');
    loadingHeader.className = 'dsl-pop-header';
    const wordEl = document.createElement('span');
    wordEl.className = 'dsl-pop-word';
    wordEl.textContent = cleanWord;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'dsl-icon-btn';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', translate('Close'));
    closeBtn.addEventListener('click', closeWordPopover);
    loadingHeader.append(wordEl, closeBtn);

    const statusEl = document.createElement('div');
    statusEl.className = 'dsl-pop-status';
    statusEl.textContent = translate('Looking up meaning & context…');

    state.popoverEl.append(loadingHeader, statusEl);
    positionPopover(anchorEl);

    const request = {
      word: cleanWord,
      sourceLang: state.settings.sourceLang,
      targetLang: state.settings.targetLang,
      contextSentence,
      contextTranslation,
      previousLines: state.recentLines.slice(-3),
      videoTitle: getCurrentVideoTitle()
    };
    // Taken now: the video may have moved on by the time the word is saved
    const source = {
      videoTitle: request.videoTitle,
      videoId: getCurrentVideoId(),
      timestamp: state.videoEl ? state.videoEl.currentTime : 0,
      targetLang: request.targetLang
    };
    const isAiExpected = hasAi() && Boolean(contextSentence);
    // The AI takes longer than the dictionary, so it must not hold the dictionary back
    const aiRequest = isAiExpected ? sendMessage(MESSAGE_TYPES.LOOKUP_WORD_CONTEXT, request) : null;
    const response = await sendMessage(MESSAGE_TYPES.LOOKUP_WORD, { ...request, isAiSkipped: true });
    const isStillOpen = () => seq === state.lookupSeq && state.popoverOpen;

    if (!response?.ok || !response.data) {
      if (isStillOpen()) statusEl.textContent = translate('Unable to look up this word right now. Please try again.');
      return;
    }

    const info = response.data;
    const popover = isStillOpen() ? renderPopoverContent(info, anchorEl, source, isAiExpected) : null;

    if (isAiExpected) {
      const aiReply = await aiRequest;
      info.aiContext = aiReply?.data || null;
      info.translation = info.aiContext?.contextualMeaning || info.translation;
      if (isStillOpen()) popover?.showAiContext();
    }

    const isSaveNeeded = state.settings.autoSaveOnLookup && !state.savedWords.has(info.word.toLowerCase());
    if (isSaveNeeded && (await saveLookedUpWord(info, source))) popover?.markAutoSaved();
  }

  async function saveLookedUpWord(info, source) {
    const { partOfSpeech, definition } = globalThis.DSL_WORD_MEANINGS.pickDefinition(info);
    const res = await sendMessage(MESSAGE_TYPES.SAVE_WORD, {
      word: info.word,
      phonetic: info.phonetic,
      audioUrl: info.audioUrl,
      partOfSpeech,
      translation: info.translation,
      definition,
      contextSentence: info.contextSentence,
      contextTranslation: info.contextTranslation,
      ...source
    });
    if (!res?.ok) return false;
    state.savedWords.add(info.word.toLowerCase());
    state.savedWordsVersion++;
    scheduleRender();
    return true;
  }

  function hasCloudAccess() {
    return Boolean(state.settings.serverUrl && state.isSignedIn);
  }

  function hasAi() {
    const { translationProvider, geminiApiKey, claudeApiKey } = state.settings;
    const cloudAccess = hasCloudAccess();
    const access = { gemini: geminiApiKey, claude: claudeApiKey, vps_claude: cloudAccess, vps_gemini: cloudAccess };
    return Boolean(access[translationProvider]);
  }

  function buildGrammarResultBox(result) {
    const box = document.createElement('div');
    box.className = 'dsl-ai-box dsl-grammar-box';

    const badge = document.createElement('div');
    badge.className = 'dsl-ai-badge';
    badge.textContent = result.provider === 'claude' ? translate('Claude Grammar') : translate('Gemini Grammar');
    box.appendChild(badge);

    if (result.structure) {
      const structureEl = document.createElement('div');
      structureEl.className = 'dsl-ai-phrase';
      structureEl.textContent = result.structure;
      box.appendChild(structureEl);
    }

    if (result.explanation) {
      const explanationEl = document.createElement('div');
      explanationEl.textContent = result.explanation;
      box.appendChild(explanationEl);
    }

    if (Array.isArray(result.points) && result.points.length > 0) {
      const list = document.createElement('ul');
      list.className = 'dsl-grammar-points';
      for (const point of result.points) {
        const li = document.createElement('li');
        li.textContent = point;
        list.appendChild(li);
      }
      box.appendChild(list);
    }

    return box;
  }

  function appendGrammarSection(containerEl, sentence, anchorEl) {
    const cacheKey = `${state.settings.translationProvider}|${state.settings.targetLang}|${sentence}`;
    const cached = state.grammarCache.get(cacheKey);
    if (cached) {
      containerEl.appendChild(buildGrammarResultBox(cached));
      return;
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dsl-grammar-btn';
    btn.textContent = translate('🧠 Explain grammar');

    btn.addEventListener('click', async () => {
      const seq = state.lookupSeq;
      btn.disabled = true;
      btn.textContent = translate('Explaining…');
      containerEl.querySelector('.dsl-grammar-error')?.remove();

      const res = await sendMessage(MESSAGE_TYPES.EXPLAIN_GRAMMAR, {
        sentence,
        targetLang: state.settings.targetLang,
        previousLines: state.recentLines.slice(-2),
        videoTitle: getCurrentVideoTitle()
      });

      // Cache before the staleness check: the API call is already paid for even if the popover moved on
      if (res?.ok && res.data) {
        if (state.grammarCache.size >= 50) {
          const oldestKey = state.grammarCache.keys().next().value;
          state.grammarCache.delete(oldestKey);
        }
        state.grammarCache.set(cacheKey, res.data);
      }

      if (seq !== state.lookupSeq || !state.popoverOpen) return;

      if (res?.ok && res.data) {
        btn.replaceWith(buildGrammarResultBox(res.data));
        positionPopover(anchorEl);
      } else {
        btn.disabled = false;
        btn.textContent = translate('🧠 Explain grammar');
        const errEl = document.createElement('div');
        errEl.className = 'dsl-grammar-error';
        errEl.textContent = translate("Couldn't explain: {reason}", { reason: translate(res?.error || 'unknown error') });
        containerEl.appendChild(errEl);
        positionPopover(anchorEl);
      }
    });

    containerEl.appendChild(btn);
  }

  function buildAiContextBox(aiContext) {
    const box = document.createElement('div');
    box.className = 'dsl-ai-box';

    const badge = document.createElement('div');
    badge.className = 'dsl-ai-badge';
    badge.textContent = aiContext.provider === 'claude' ? translate('Claude Context') : translate('Gemini Context');
    box.appendChild(badge);

    if (aiContext.phrase) {
      const phraseEl = document.createElement('div');
      phraseEl.className = 'dsl-ai-phrase';
      phraseEl.textContent = aiContext.phrase;
      box.appendChild(phraseEl);
    }

    if (aiContext.nuance) {
      const nuanceEl = document.createElement('div');
      nuanceEl.textContent = aiContext.nuance;
      box.appendChild(nuanceEl);
    }
    return box;
  }

  function renderPopoverContent(info, anchorEl, source, isAiPending) {
    let autoSaved = false;
    state.popoverEl.replaceChildren();

    const normalized = info.word.toLowerCase();
    let isSaved = state.savedWords.has(normalized);

    // Header
    const header = document.createElement('div');
    header.className = 'dsl-pop-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'dsl-pop-title-group';

    const wordEl = document.createElement('span');
    wordEl.className = 'dsl-pop-word';
    wordEl.textContent = info.word;
    titleGroup.appendChild(wordEl);

    if (info.phonetic) {
      const phoneticEl = document.createElement('span');
      phoneticEl.className = 'dsl-pop-phonetic';
      phoneticEl.textContent = info.phonetic;
      titleGroup.appendChild(phoneticEl);
    }

    const topActions = document.createElement('div');
    topActions.className = 'dsl-pop-actions-top';

    const speakBtn = document.createElement('button');
    speakBtn.type = 'button';
    speakBtn.className = 'dsl-icon-btn';
    speakBtn.textContent = '🔊';
    speakBtn.title = translate('Pronounce');
    speakBtn.setAttribute('aria-label', translate('Pronounce word'));
    speakBtn.addEventListener('click', () => {
      speakWord(info.word, info.audioUrl, info.detectedLang || 'en-US');
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'dsl-icon-btn';
    closeBtn.textContent = '×';
    closeBtn.title = translate('Close (Esc)');
    closeBtn.setAttribute('aria-label', translate('Close'));
    closeBtn.addEventListener('click', closeWordPopover);

    topActions.append(speakBtn);
    const practiseBtn = createLookupPractiseButton();
    if (practiseBtn) {
      topActions.append(practiseBtn);
    }
    topActions.append(closeBtn);
    header.append(titleGroup, topActions);
    state.popoverEl.appendChild(header);

    const stressEl = createStressElement(info.word, info.phonetic);
    if (stressEl) state.popoverEl.appendChild(stressEl);

    const meaningEl = document.createElement('div');
    meaningEl.className = 'dsl-pop-meaning';
    meaningEl.textContent = info.translation;
    meaningEl.hidden = !info.translation;

    const aiSlot = document.createElement('div');
    if (isAiPending) {
      const pendingEl = document.createElement('div');
      pendingEl.className = 'dsl-pop-status';
      pendingEl.textContent = translate('Checking the meaning in this sentence…');
      aiSlot.appendChild(pendingEl);
    }
    state.popoverEl.append(meaningEl, aiSlot);

    // Dictionary entries by part of speech
    if (Array.isArray(info.dictEntries) && info.dictEntries.length > 0) {
      const dictWrap = document.createElement('div');
      dictWrap.className = 'dsl-pop-dict';
      for (const entry of info.dictEntries.slice(0, 3)) {
        const row = document.createElement('div');
        if (entry.partOfSpeech) {
          const tag = document.createElement('span');
          tag.className = 'dsl-pos-tag';
          tag.textContent = translate(entry.partOfSpeech);
          row.appendChild(tag);
        }
        row.appendChild(document.createTextNode(entry.terms.join(', ')));
        dictWrap.appendChild(row);
      }
      state.popoverEl.appendChild(dictWrap);
    }

    // English definition if available
    const matchingDefinition = globalThis.DSL_WORD_MEANINGS.pickDefinition(info);
    if (matchingDefinition.definition) {
      const defEl = document.createElement('div');
      defEl.className = 'dsl-pop-def';
      if (matchingDefinition.partOfSpeech) {
        const tag = document.createElement('span');
        tag.className = 'dsl-pos-tag';
        tag.textContent = translate(matchingDefinition.partOfSpeech);
        defEl.appendChild(tag);
      }
      defEl.appendChild(document.createTextNode(matchingDefinition.definition));
      state.popoverEl.appendChild(defEl);
    }

    // Context sentence
    if (info.contextSentence) {
      const ctxWrap = document.createElement('div');
      ctxWrap.className = 'dsl-pop-context';

      const ctxLabel = document.createElement('div');
      ctxLabel.className = 'dsl-pop-context-label';
      ctxLabel.textContent = translate('Video Context');

      const ctxSrc = document.createElement('div');
      ctxSrc.className = 'dsl-pop-context-src';
      ctxSrc.textContent = info.contextSentence;

      ctxWrap.append(ctxLabel, ctxSrc);

      if (info.contextTranslation) {
        const ctxTr = document.createElement('div');
        ctxTr.className = 'dsl-pop-context-tr';
        ctxTr.textContent = info.contextTranslation;
        ctxWrap.appendChild(ctxTr);
      }
      if (hasAi()) {
        appendGrammarSection(ctxWrap, info.contextSentence, anchorEl);
      }
      state.popoverEl.appendChild(ctxWrap);
    }

    // Footer save button
    const footer = document.createElement('div');
    footer.className = 'dsl-pop-footer';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'dsl-save-btn';

    const syncSaveBtn = () => {
      saveBtn.classList.toggle('is-saved', isSaved);
      saveBtn.textContent = isSaved
        ? autoSaved
          ? translate('✓ Auto-saved to Vocabulary (Click to remove)')
          : translate('✓ Saved (Click to remove)')
        : translate('+ Save to Vocabulary');
    };
    syncSaveBtn();

    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      try {
        if (isSaved) {
          const res = await sendMessage(MESSAGE_TYPES.REMOVE_WORD, { word: normalized });
          if (res?.ok) {
            isSaved = false;
            state.savedWords.delete(normalized);
            state.savedWordsVersion++;
            syncSaveBtn();
            scheduleRender();
          }
        } else {
          isSaved = await saveLookedUpWord(info, source);
          syncSaveBtn();
        }
      } finally {
        saveBtn.disabled = false;
      }
    });

    footer.appendChild(saveBtn);
    state.popoverEl.appendChild(footer);

    requestAnimationFrame(() => positionPopover(anchorEl));

    return {
      showAiContext() {
        meaningEl.textContent = info.translation;
        meaningEl.hidden = !info.translation;
        const hasDetails = Boolean(info.aiContext?.phrase || info.aiContext?.nuance);
        aiSlot.replaceChildren(...(hasDetails ? [buildAiContextBox(info.aiContext)] : []));
        positionPopover(anchorEl);
      },
      markAutoSaved() {
        autoSaved = true;
        isSaved = true;
        syncSaveBtn();
      }
    };
  }

  function observeCaptionContainer() {
    if (!state.playerEl) return false;
    const container =
      state.playerEl.querySelector('.ytp-caption-window-container') ||
      state.playerEl.querySelector('.caption-window');
    if (!container) return false;
    if (state.captionContainerEl === container && state.captionObserver) return true;

    if (state.captionObserver) {
      state.captionObserver.disconnect();
    }
    state.captionContainerEl = container;
    state.captionObserver = new MutationObserver(() => {
      handleCaptionMutation();
    });
    state.captionObserver.observe(container, {
      childList: true,
      subtree: true,
      characterData: true
    });
    handleCaptionMutation();
    return true;
  }

  function attachToPlayer(playerEl) {
    if (!playerEl) return;
    if (state.playerEl === playerEl && state.hostEl?.isConnected) {
      mountPlayerToggleButton();
      observeCaptionContainer();
      return;
    }

    disconnectObservers();

    state.playerEl = playerEl;
    state.videoEl = playerEl.querySelector('video');
    state.videoEl?.addEventListener('ratechange', syncSpeedButton);
    mountOverlay(playerEl);
    mountPlayerToggleButton();

    // Observe player class changes (e.g., ytp-autohide when controls fade)
    state.playerClassObserver = new MutationObserver(() => {
      syncControlsVisibility();
      if (!state.playerToggleBtn?.isConnected) {
        mountPlayerToggleButton();
      }
      if (!state.captionContainerEl?.isConnected) {
        observeCaptionContainer();
      }
    });
    state.playerClassObserver.observe(playerEl, {
      attributes: true,
      attributeFilter: ['class']
    });

    // Scope caption MutationObserver strictly to .ytp-caption-window-container
    // instead of the entire #movie_player (avoids firing on every progress bar / mouse tick).
    if (!observeCaptionContainer()) {
      // Wait lightly for YouTube to insert .ytp-caption-window-container (direct children only)
      state.captionObserver = new MutationObserver(() => {
        if (observeCaptionContainer()) {
          handleCaptionMutation();
        }
      });
      state.captionObserver.observe(playerEl, { childList: true });
    }

    // Only listen to native textTracks cuechange (for iOS Safari), not every timeupdate tick
    if (state.videoEl?.textTracks) {
      state.videoEl.textTracks.addEventListener?.('change', handleCaptionMutation);
    }

    handleCaptionMutation();
  }

  function disconnectObservers() {
    state.videoEl?.removeEventListener('ratechange', syncSpeedButton);
    if (state.videoEl?.textTracks) {
      state.videoEl.textTracks.removeEventListener?.('change', handleCaptionMutation);
    }
    if (state.captionObserver) {
      state.captionObserver.disconnect();
      state.captionObserver = null;
    }
    state.captionContainerEl = null;
    if (state.playerClassObserver) {
      state.playerClassObserver.disconnect();
      state.playerClassObserver = null;
    }
  }

  function findAndAttachPlayer() {
    if (pageListeners.signal.aborted) return;
    const playerEl =
      document.querySelector('#movie_player.html5-video-player') ||
      document.querySelector('#movie_player') ||
      document.querySelector('.html5-video-player') ||
      document.querySelector('#player-container-id');
    if (playerEl) {
      attachToPlayer(playerEl);
    }
  }

  // Close popover or shortcuts tooltip on outside click or Escape key
  document.addEventListener('click', () => {
    if (state.popoverOpen) closeWordPopover();
    state.helpEl?.classList.remove('is-open');
  }, { signal: pageListeners.signal });

  function formatPlaybackRate(rate) {
    return `${Number(Number(rate).toFixed(2))}×`;
  }

  function syncSpeedButton() {
    if (!state.speedBtnEl) return;
    const rate = state.videoEl?.playbackRate ?? 1;
    state.speedBtnEl.textContent = formatPlaybackRate(rate);
    state.speedBtnEl.classList.toggle('is-active', Math.abs(rate - 1) >= 0.01);
  }

  function cyclePlaybackSpeed() {
    if (!state.videoEl) return;
    const nextRate = getNextPlaybackRate(state.videoEl.playbackRate);
    state.videoEl.playbackRate = nextRate;
    state.isSpeedSetByExtension = true;
    syncSpeedButton();
    showToast(translate('Speed {rate}', { rate: formatPlaybackRate(nextRate) }));
  }

  function setLoopCue(cue) {
    state.loopCue = cue || null;
    state.loopBtnEl?.classList.toggle('is-active', Boolean(state.loopCue));
  }

  function getWordButton(wordIdx) {
    if (!state.sourceLineEl || wordIdx < 0) return null;
    return state.sourceLineEl.querySelectorAll('.dsl-word')[wordIdx] || null;
  }

  // Locks by word index (not element) so the highlight survives word-button rebuilds
  function lockWordHighlight(wordIdx) {
    const targetBtn = getWordButton(wordIdx);
    if (!targetBtn) return;
    const isListening = Boolean(state.speakingTargetBtn?.classList.contains('is-listening'));
    state.speakingTargetWordIdx = wordIdx;
    state.speakingTargetLineText = state.currentSourceText;
    state.speakingTargetBtn = targetBtn;
    state.lastActiveWordIdx = -1;
    for (const slot of state.renderedWordSlots) {
      slot.btn.classList.toggle('is-speaking', slot.btn === targetBtn);
      slot.btn.classList.remove('is-spoken');
    }
    targetBtn.classList.add('is-speaking-target');
    targetBtn.classList.toggle('is-listening', isListening);
  }

  function stopSpeakerClip({ shouldPause = true } = {}) {
    state.cancelActiveClip?.(shouldPause);
  }

  function playSpeakerClip(clip, onComplete = null, targetWordIdx = -1) {
    stopSpeakerClip();
    if (!clip || !state.videoEl) {
      onComplete?.();
      return;
    }
    // Pause any active mic so it does not capture the video speaker
    if (state.speechRecognition) {
      const rec = state.speechRecognition;
      rec.onerror = null;
      rec.onresult = null;
      rec.onend = null;
      rec.abort();
      state.speechRecognition = null;
      state.micBtnEl?.classList.remove('is-listening');
      state.speakingTargetBtn?.classList.remove('is-listening');
    }

    if (targetWordIdx >= 0) {
      lockWordHighlight(targetWordIdx);
    }

    const seq = ++state.speakingPracticeSeq;
    const video = state.videoEl;
    const wasMuted = video.muted;
    const rate = Math.max(0.25, video.playbackRate || 1);
    const maxWallMs = ((clip.end - clip.playFrom) / rate) * 1000 + CLIP_TIMEOUT_SLACK_MS;
    let frameId = 0;
    let seekFallbackId = 0;
    let deadlineId = 0;
    let hasStarted = false;
    let hasReachedWord = false;

    const release = () => {
      cancelAnimationFrame(frameId);
      clearTimeout(seekFallbackId);
      clearTimeout(deadlineId);
      video.removeEventListener('seeked', onSeeked);
      state.isClipPlaying = false;
      if (state.cancelActiveClip === cancel) {
        state.cancelActiveClip = null;
      }
    };

    const cancel = (shouldPause = true) => {
      release();
      if (shouldPause) {
        video.pause();
      }
      video.muted = wasMuted;
    };

    const complete = () => {
      release();
      // Mute before pausing: muting is instant, pause() lets a few ms of the next word through
      video.muted = true;
      video.pause();
      // Rest on the word so the line, karaoke and the next Listen all stay on it
      video.currentTime = clip.parkAt;
      setTimeout(() => {
        video.muted = wasMuted;
      }, CLIP_UNMUTE_RESTORE_MS);
      if (targetWordIdx >= 0) {
        lockWordHighlight(targetWordIdx);
      }
      onComplete?.();
    };

    const watchFrame = () => {
      if (seq !== state.speakingPracticeSeq) {
        cancel();
        return;
      }
      const now = video.currentTime;
      if (!hasReachedWord && now >= clip.start - CLIP_EDGE_LATENCY_SEC) {
        hasReachedWord = true;
        video.muted = wasMuted;
      }
      if (now >= clip.end - CLIP_EDGE_LATENCY_SEC) {
        complete();
        return;
      }
      frameId = requestAnimationFrame(watchFrame);
    };

    const startPlayback = () => {
      if (hasStarted || seq !== state.speakingPracticeSeq) return;
      hasStarted = true;
      clearTimeout(seekFallbackId);
      video.removeEventListener('seeked', onSeeked);
      video.play().catch(() => {});
      frameId = requestAnimationFrame(watchFrame);
      // Backstop: animation frames stop in background tabs, timers keep running (throttled)
      deadlineId = setTimeout(complete, maxWallMs);
    };

    const onSeeked = () => startPlayback();

    state.cancelActiveClip = cancel;
    state.isClipPlaying = true;
    // Muted pre-roll lets the decoder warm up without the previous word being heard
    video.muted = true;
    video.pause();
    video.addEventListener('seeked', onSeeked, { once: true });
    video.currentTime = clip.playFrom;
    seekFallbackId = setTimeout(startPlayback, CLIP_SEEK_FALLBACK_MS);
  }

  function clearSpeakingTargetHighlight() {
    if (state.speakingTargetBtn) {
      state.speakingTargetBtn.classList.remove('is-speaking-target', 'is-listening');
      state.speakingTargetBtn = null;
    }
    state.speakingTargetWordIdx = -1;
    state.speakingTargetLineText = '';
    state.speakingTargetText = '';
  }

  function hideScorePanel() {
    if (state.scorePanelEl) {
      state.scorePanelEl.hidden = true;
    }
    state.scoreLineText = '';
    if (!state.speechRecognition && !state.cancelActiveClip) {
      clearSpeakingTargetHighlight();
    }
  }

  function renderScorePanel(lineText, result, practiceText = '', practiceWordIdx = -1, practiceClip = null) {
    if (!state.scorePanelEl) return;
    state.scoreLineText = lineText;

    const head = document.createElement('div');
    head.className = 'dsl-score-head';

    const badge = document.createElement('span');
    const tier = result.score >= 80 ? 'is-good' : result.score >= 50 ? 'is-ok' : 'is-low';
    badge.className = `dsl-score-badge ${tier}`;
    badge.textContent = `🎤 ${result.score}%`;

    const listenBtn = document.createElement('button');
    listenBtn.type = 'button';
    listenBtn.className = 'dsl-ctrl-btn';
    listenBtn.textContent = practiceClip?.isApproximate ? translate('🔊 Listen ≈') : translate('🔊 Listen');
    listenBtn.title = practiceClip?.isApproximate
      ? translate("Replay the speaker — approximate: this video's captions have no per-word timing")
      : translate('Replay how the speaker pronounced this');
    listenBtn.hidden = !practiceClip;
    listenBtn.addEventListener('click', () => {
      if (!practiceClip) return;
      showToast(practiceText ? translate('🔊 Listening to "{text}"…', { text: practiceText }) : translate('🔊 Replaying line…'));
      playSpeakerClip(practiceClip, null, practiceWordIdx);
    });

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'dsl-ctrl-btn';
    retryBtn.textContent = translate('↻ Try again');
    retryBtn.addEventListener('click', () => startSpeakingPractice(practiceText, practiceWordIdx, practiceClip, false));

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'dsl-ctrl-btn';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', translate('Close score'));
    closeBtn.addEventListener('click', () => hideScorePanel());

    head.append(badge, listenBtn, retryBtn, closeBtn);

    const wordsRow = document.createElement('div');
    result.words.forEach((item, index) => {
      if (index > 0) wordsRow.append(document.createTextNode(' '));
      const span = document.createElement('span');
      span.className = `dsl-score-word ${item.matched ? 'is-hit' : 'is-miss'}`;
      span.textContent = item.text;
      wordsRow.append(span);
    });

    const heardRow = document.createElement('div');
    heardRow.className = 'dsl-score-heard';
    heardRow.textContent = result.heard ? translate('Heard: "{text}"', { text: result.heard }) : translate('Heard: (nothing)');

    state.scorePanelEl.replaceChildren(head, wordsRow, heardRow);
    state.scorePanelEl.hidden = false;
    // The line may have changed while listening; renderOverlay hides a score for a line no longer shown
    scheduleRender();
  }

  function startSpeakingPractice(targetText = '', targetWordIdx = -1, clip = null, playClipFirst = false) {
    if (!SpeechRecognitionCtor) return;
    const cleanTarget = String(targetText || '').trim();
    const isSameTarget =
      Boolean(state.speechRecognition) &&
      state.speakingTargetText === cleanTarget &&
      state.speakingTargetWordIdx === targetWordIdx;

    stopSpeakerClip();

    if (state.speechRecognition) {
      const prevRec = state.speechRecognition;
      if (isSameTarget) {
        prevRec.abort();
        return;
      }
      // Switching to a different word/line: silently cancel previous recognition first
      prevRec.onerror = null;
      prevRec.onresult = null;
      prevRec.onend = null;
      prevRec.abort();
      state.speechRecognition = null;
      state.micBtnEl?.classList.remove('is-listening');
    }

    clearSpeakingTargetHighlight();

    const lineText = state.currentSourceText;
    const expectedText = cleanTarget || lineText;
    if (!expectedText) {
      showToast(translate('No subtitle line to practise'));
      return;
    }

    // Default to full-line clip when practicing the whole line via 🎤 button
    let effectiveClip = clip;
    if (!effectiveClip && !cleanTarget && state.activeTimelineIndex >= 0) {
      effectiveClip = buildLineClip(state.timelineCues[state.activeTimelineIndex]);
    }

    state.speakingTargetText = cleanTarget;
    if (targetWordIdx >= 0) {
      lockWordHighlight(targetWordIdx);
    }

    const beginListening = () => {
      if (state.videoEl && !state.videoEl.paused) {
        state.videoEl.pause();
      }
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = SPEECH_LANGS[state.settings.sourceLang] || 'en-US';
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 3;

      recognition.onresult = (event) => {
        const transcripts = Array.from(event.results?.[0] || [], (alt) => alt.transcript);
        let best = scorePronunciation(expectedText, '');
        for (const transcript of transcripts) {
          const candidate = scorePronunciation(expectedText, transcript);
          if (candidate.score >= best.score) best = candidate;
        }
        renderScorePanel(lineText, best, cleanTarget, targetWordIdx, effectiveClip);
      };

      recognition.onerror = (event) => {
        showToast(translate(SPEECH_ERROR_MESSAGES[event.error] || '🎤 Speech recognition failed'));
      };

      recognition.onend = () => {
        if (state.speechRecognition === recognition) {
          state.speechRecognition = null;
        }
        state.micBtnEl?.classList.remove('is-listening');
        state.speakingTargetBtn?.classList.remove('is-listening');
      };

      state.speechRecognition = recognition;
      state.micBtnEl?.classList.add('is-listening');
      state.speakingTargetBtn?.classList.add('is-listening');
      showToast(cleanTarget ? translate('🎤 Your turn — say "{text}"', { text: cleanTarget }) : translate('🎤 Listening… say the line'));
      try {
        recognition.start();
      } catch {
        state.speechRecognition = null;
        state.micBtnEl?.classList.remove('is-listening');
        clearSpeakingTargetHighlight();
        showToast(translate('🎤 Speech recognition failed'));
      }
    };

    if (playClipFirst && effectiveClip && state.videoEl) {
      const invitation = effectiveClip.isApproximate ? '🔊 Listen to "{text}" (≈ timing)…' : '🔊 Listen to "{text}"…';
      showToast(cleanTarget ? translate(invitation, { text: cleanTarget }) : translate('🔊 Listen…'));
      playSpeakerClip(effectiveClip, beginListening, targetWordIdx);
    } else {
      beginListening();
    }
  }

  function toggleLoopLine() {
    if (state.loopCue) {
      setLoopCue(null);
      showToast(translate('🔁 Loop off'));
      return;
    }
    if (!state.timelineCues.length) {
      showToast(translate('Loop works once subtitles load — turn on CC'));
      return;
    }
    const cue = state.timelineCues[state.activeTimelineIndex];
    if (!cue) {
      showToast(translate('No subtitle line to loop here'));
      return;
    }
    setLoopCue(cue);
    state.shadowPausedCueId = -1;
    showToast(translate('🔁 Looping this line — press R to stop'));
    if (state.videoEl?.paused) {
      state.videoEl.play().catch(() => {});
    }
  }

  function jumpToSentence(delta) {
    if (delta !== 0) setLoopCue(null);
    if (!state.videoEl || !state.timelineCues.length) return;
    const curTime = state.videoEl.currentTime;
    const idx =
      state.activeTimelineIndex >= 0
        ? state.activeTimelineIndex
        : findTimelineCueIndex(curTime);
    const targetIdx = Math.max(0, Math.min(state.timelineCues.length - 1, idx + delta));
    const cue = state.timelineCues[targetIdx];
    if (!cue) return;
    state.shadowPausedCueId = -1;
    state.videoEl.currentTime = Math.max(0, cue.start + 0.02);
    if (state.videoEl.paused) {
      state.videoEl.play().catch(() => {});
    }
    showToast(delta < 0 ? translate('⏮ Previous line') : delta > 0 ? translate('⏭ Next line') : translate('↻ Repeat line'));
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.popoverOpen) {
      closeWordPopover();
      return;
    }

    if (!state.settings.enabled || state.popoverOpen || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    const activeEl = document.activeElement;
    if (
      activeEl &&
      (activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        activeEl.tagName === 'SELECT' ||
        activeEl.isContentEditable)
    ) {
      return;
    }

    const key = event.key.toLowerCase();
    if (key === 'v' && state.settings.blurTranslation) {
      event.preventDefault();
      state.blurRevealed = !state.blurRevealed;
      scheduleRender();
    } else if (state.timelineCues.length > 0 && (key === 'a' || key === 's' || key === 'd' || key === 'r')) {
      event.preventDefault();
      event.stopPropagation();
      if (key === 'a') jumpToSentence(-1);
      else if (key === 's') jumpToSentence(0);
      else if (key === 'd') jumpToSentence(1);
      else toggleLoopLine();
    }
  }, { signal: pageListeners.signal });

  // Receive full subtitle tracks passively captured by page-bridge.js (MAIN world)
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (data?.source === 'DSL_PAGE_BRIDGE' && data?.type === 'TIMEDTEXT') {
      handleCapturedTimedText(data.url, data.body);
    } else if (data?.source === 'DSL_PAGE_BRIDGE' && data?.type === 'TIMEDTEXT_REFUSED') {
      handleRefusedTimedText(data.url, data.status);
    }
  }, { signal: pageListeners.signal });

  // React to settings or vocabulary changes from Popup in real time
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;

    if (changes[STORAGE_KEYS.SYNC_AUTH]) {
      state.isSignedIn = Boolean(changes[STORAGE_KEYS.SYNC_AUTH].newValue?.token);
    }

    if (changes[STORAGE_KEYS.SETTINGS]?.newValue) {
      const prevTarget = state.settings.targetLang;
      const prevSource = state.settings.sourceLang;
      const prevProvider = state.settings.translationProvider;
      const prevScope = state.settings.aiScope;
      const prevShowPhonetics = state.settings.showPhonetics;
      const prevPhoneticStyle = state.settings.phoneticStyle;
      state.settings = mergeSettings(changes[STORAGE_KEYS.SETTINGS].newValue);
      const prevLanguage = getLanguage();
      if (setLanguage(state.settings.uiLanguage) !== prevLanguage) remountOverlay();
      applyTheme();
      if (
        (prevShowPhonetics !== state.settings.showPhonetics ||
          prevPhoneticStyle !== state.settings.phoneticStyle ||
          prevTarget !== state.settings.targetLang) &&
        state.settings.showPhonetics &&
        state.currentSourceText
      ) {
        state.lastRenderedSourceText = '';
      }
      applySubtitleOffset();
      applySubtitleAppearance();
      syncPlayerToggleButton();
      updateNativeCaptionVisibility();

      if (
        (prevTarget !== state.settings.targetLang ||
          prevSource !== state.settings.sourceLang ||
          prevProvider !== state.settings.translationProvider ||
          prevScope !== state.settings.aiScope)
      ) {
        state.prefetchedWindows.clear();
        state.prefetchGeneration++;
        resetAiFallback();
        state.loadedVideoCacheKey = '';
        hydrateVideoTranslationCache().then(() => {
          updateTranslationProgressUI();
          triggerPrefetchAroundCurrentTime();
          if (state.currentSourceText) {
            state.currentTranslatedText = '';
            state.currentTranslationIsAi = false;
            syncFromTimeline();
          }
        });
      }
      updateTranslationProgressUI();
      scheduleRender();
    }

    if (changes[STORAGE_KEYS.VOCABULARY]?.newValue) {
      const vocab = Array.isArray(changes[STORAGE_KEYS.VOCABULARY].newValue)
        ? changes[STORAGE_KEYS.VOCABULARY].newValue
        : [];
      state.savedWords = new Set(
        vocab.map((v) => v.normalized || String(v.word || '').toLowerCase())
      );
      state.savedWordsVersion++;
      scheduleRender();
    }
  });

  // Handle YouTube SPA navigation between videos
  window.addEventListener('yt-navigate-finish', () => {
    closeWordPopover();
    clearTimeout(state.wordClickTimer);
    state.wordClickTimer = null;
    // The <video> element is reused for the next video: never leave it paused or muted
    stopSpeakerClip({ shouldPause: false });
    state.speakingPracticeSeq++;
    if (state.speechRecognition) {
      // Silent stop: the 'aborted' error toast would otherwise appear on the new video
      state.speechRecognition.onerror = null;
      state.speechRecognition.abort();
    }
    clearSpeakingTargetHighlight();
    hideScorePanel();
    setLoopCue(null);
    if (state.isSpeedSetByExtension && state.videoEl) {
      state.videoEl.playbackRate = 1;
    }
    state.isSpeedSetByExtension = false;
    state.currentSourceText = '';
    state.currentTranslatedText = '';
    state.currentTranslationIsAi = false;
    state.recentLines = [];
    // YouTube can send the subtitles before it says that the page has changed
    if (!hasTimelineFor(getCurrentVideoId())) {
      forgetTimeline();
      startLoadingSubtitles();
      window.postMessage({ source: 'DSL_CONTENT', type: 'READY' }, '*');
    }
    updateTranslationProgressUI();
    // Otherwise the last line stays until this video has one of its own
    scheduleRender();
    setTimeout(findAndAttachPlayer, 300);
  }, { signal: pageListeners.signal });

  async function init() {
    await loadInitialState();
    findAndAttachPlayer();
    state.isReady = true;
    if (!hasTimelineFor(getCurrentVideoId())) {
      startLoadingSubtitles();
      window.postMessage({ source: 'DSL_CONTENT', type: 'READY' }, '*');
    }

    // Lightweight 70ms timeline & karaoke word-highlight sync (<0.02ms/tick)
    state.captionPollTimer = setInterval(() => {
      if (!state.settings.enabled || !state.playerEl?.isConnected) return;
      handleCaptionMutation();
    }, 70);

    if (IS_PHONE_SITE) {
      landscapeQuery.addEventListener('change', () => {
        state.phoneFillOverride = null;
        applyPhoneLayout();
      }, { signal: pageListeners.signal });
    }

    // Lightweight periodic check only when player or caption container isn't attached yet
    state.attachPollTimer = setInterval(() => {
      if (!isExtensionAlive()) {
        teardownDeadContext();
        return;
      }
      // Also catches mobile-site navigation (into and out of /watch)
      applyPhoneLayout();
      if (!state.playerEl || !state.playerEl.isConnected) {
        findAndAttachPlayer();
      } else {
        if (!state.playerToggleBtn?.isConnected) {
          mountPlayerToggleButton();
        }
        if (!state.captionContainerEl?.isConnected) {
          observeCaptionContainer();
        }
      }
    }, 1500);
  }

  init();
})();
