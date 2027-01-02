(() => {
  const DEFAULT_SETTINGS = {
    enabled: true,
    sourceLang: 'auto',
    targetLang: 'vi',
    fontSize: 'medium', // 'small' | 'medium' | 'large'
    autoPauseOnLookup: true,
    autoSaveOnLookup: true,
    blurTranslation: false,
    shadowingAutoPause: false,
    karaokeHighlight: true,
    showPhonetics: true,
    phoneticStyle: 'ipa', // 'ipa' | 'auto' | 'simple' | 'vi'
    hideNativeCaptions: true,
    showTranslation: true,
    subtitleOffsetX: 0,
    subtitleOffsetY: 0,
    sourceColor: '#fffdf5',
    targetColor: '#45cb7c',
    highlightColor: '#45cb7c',
    bgColor: '#1a1a20',
    colorsVersion: 2, // colours saved without this may be old defaults
    uiLanguage: 'auto', // 'auto' (follows the browser) | 'en' | 'vi'
    theme: 'auto', // 'auto' (follows the device) | 'light' | 'dark'
    bgOpacity: 86,
    translationProvider: 'microsoft', // 'microsoft' | 'free' | 'chrome_ai' | 'vps_claude' | 'vps_gemini' | 'gemini' | 'claude'
    aiScope: 'both', // 'both' | 'lookup_only'
    serverUrl: '', // typed in by the user; no server is built in
    geminiApiKey: '',
    geminiModel: 'gemini-3.8-flash',
    geminiCustomModel: '',
    claudeApiKey: '',
    claudeModel: 'claude-haiku-5-5',
    claudeCustomModel: '',
    writingBands: [], // IELTS bands to rewrite for, e.g. [6.5, 7]
    pageCheckerEnabled: false,
    pageHighlightEnabled: false
  };

  const OLD_DEFAULT_COLORS = {
    sourceColor: '#ffffff',
    targetColor: '#fde047',
    highlightColor: '#fde047',
    bgColor: '#0c0e14'
  };

  /** Saved settings on top of the defaults. All settings are saved together, so old default colours look like chosen ones. */
  function mergeSettings(saved) {
    const settings = { ...DEFAULT_SETTINGS, ...(saved || {}) };
    if (saved?.colorsVersion === DEFAULT_SETTINGS.colorsVersion) return settings;
    for (const [key, oldColor] of Object.entries(OLD_DEFAULT_COLORS)) {
      if (String(settings[key]).toLowerCase() === oldColor) settings[key] = DEFAULT_SETTINGS[key];
    }
    return { ...settings, colorsVersion: DEFAULT_SETTINGS.colorsVersion };
  }

  const TRANSLATION_PROVIDER_GROUPS = [
    {
      label: 'Free (No API Key)',
      options: [
        { code: 'microsoft', label: 'Microsoft Translate (Natural — Recommended)' },
        { code: 'free', label: 'Google Translate (Context-Aware)' },
        { code: 'chrome_ai', label: 'Chrome Built-in Translator (Offline)' }
      ]
    },
    {
      label: 'Cloud AI (Your Account)',
      options: [
        { code: 'vps_claude', label: 'Cloud · Claude AI (Your Account)' },
        { code: 'vps_gemini', label: 'Cloud · Gemini AI (Your Account)' }
      ]
    },
    {
      label: 'AI with Your API Key (Local)',
      options: [
        { code: 'gemini', label: 'Gemini AI (Google API Key)' },
        { code: 'claude', label: 'Claude AI (Anthropic API Key)' }
      ]
    }
  ];

  const TRANSLATION_PROVIDERS = TRANSLATION_PROVIDER_GROUPS.flatMap((g) => g.options);

  const AI_SCOPES = [
    { code: 'both', label: 'Everything, including subtitles' },
    { code: 'lookup_only', label: 'Everything except subtitles (saves cost)' }
  ];

  const GEMINI_MODELS = [
    { code: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Latest, Recommended)' },
    { code: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Ultra-fast)' },
    { code: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash (Stable)' },
    { code: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
    { code: 'gemini-4-argon', label: 'Gemini 4 Argon' },
    { code: 'gemini-4-neon', label: 'Gemini 4 Neon' },
    { code: 'gemini-4-carbon', label: 'Gemini 4 Carbon' },
    { code: 'custom', label: 'Custom model ID…' }
  ];

  const CLAUDE_MODELS = [
    { code: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (Fastest, Recommended)' },
    { code: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (Balanced)' },
    { code: 'claude-opus-5-5', label: 'Claude Opus 5.5 (Highest Quality)' },
    { code: 'claude-fable-5-2', label: 'Claude Fable 5.2 (Deep Reasoning)' },
    { code: 'claude-haiku-4-5', label: 'Claude Haiku 4.5 (Legacy)' },
    { code: 'claude-sonnet-4-5', label: 'Claude Sonnet 4.5 (Legacy)' },
    { code: 'custom', label: 'Custom model ID…' }
  ];

  const TARGET_LANGUAGES = [
    { code: 'vi', label: 'Vietnamese' },
    { code: 'en', label: 'English' },
    { code: 'ja', label: 'Japanese' },
    { code: 'ko', label: 'Korean' },
    { code: 'zh-CN', label: 'Chinese (Simplified)' },
    { code: 'zh-TW', label: 'Chinese (Traditional)' },
    { code: 'fr', label: 'French' },
    { code: 'de', label: 'German' },
    { code: 'es', label: 'Spanish' },
    { code: 'th', label: 'Thai' },
    { code: 'id', label: 'Indonesian' },
    { code: 'ru', label: 'Russian' }
  ];

  const SOURCE_LANGUAGES = [
    { code: 'auto', label: 'Auto-detect' },
    { code: 'en', label: 'English' },
    { code: 'ja', label: 'Japanese' },
    { code: 'ko', label: 'Korean' },
    { code: 'zh-CN', label: 'Chinese' },
    { code: 'fr', label: 'French' },
    { code: 'de', label: 'German' },
    { code: 'es', label: 'Spanish' }
  ];

  const STORAGE_KEYS = {
    SETTINGS: 'dsl_settings',
    VOCABULARY: 'dsl_vocabulary',
    IPA_CACHE: 'dsl_ipa_cache',
    WORD_CONTEXT_CACHE: 'dsl_word_context_cache',
    VIDEO_CACHE: 'dsl_video_cache',
    SYNC_AUTH: 'dsl_sync_auth',
    SYNC_TOMBSTONES: 'dsl_sync_tombstones',
    POPUP_TAB: 'dsl_popup_tab',
    WRITE_DRAFT: 'dsl_write_draft'
  };

  const MESSAGE_TYPES = {
    TRANSLATE_TEXT: 'DSL_TRANSLATE_TEXT',
    TRANSLATE_BATCH: 'DSL_TRANSLATE_BATCH',
    LOOKUP_WORD: 'DSL_LOOKUP_WORD',
    LOOKUP_WORD_CONTEXT: 'DSL_LOOKUP_WORD_CONTEXT',
    LOOKUP_MEANINGS: 'DSL_LOOKUP_MEANINGS',
    LOOKUP_PHONETICS: 'DSL_LOOKUP_PHONETICS',
    SAVE_WORD: 'DSL_SAVE_WORD',
    REMOVE_WORD: 'DSL_REMOVE_WORD',
    GET_VOCABULARY: 'DSL_GET_VOCABULARY',
    SETTINGS_UPDATED: 'DSL_SETTINGS_UPDATED',
    TEST_PROVIDER: 'DSL_TEST_PROVIDER',
    EXPLAIN_GRAMMAR: 'DSL_EXPLAIN_GRAMMAR',
    LINT_WRITING: 'DSL_LINT_WRITING',
    CHECK_WRITING: 'DSL_CHECK_WRITING',
    FIX_SENTENCE: 'DSL_FIX_SENTENCE',
    GET_PAGE_TOOLS_CONFIG: 'DSL_GET_PAGE_TOOLS_CONFIG',
    PAGE_TOOLS_CHANGED: 'DSL_PAGE_TOOLS_CHANGED',
    AUTH_REGISTER: 'DSL_AUTH_REGISTER',
    AUTH_LOGIN: 'DSL_AUTH_LOGIN',
    AUTH_LOGOUT: 'DSL_AUTH_LOGOUT',
    AUTH_STATUS: 'DSL_AUTH_STATUS',
    SYNC_VOCAB_NOW: 'DSL_SYNC_VOCAB_NOW',
    SYNC_PULL_TRANSCRIPT: 'DSL_SYNC_PULL_TRANSCRIPT',
    SYNC_PUSH_TRANSCRIPT: 'DSL_SYNC_PUSH_TRANSCRIPT',
    LOG_EVENT: 'DSL_LOG_EVENT'
  };

  const PHONETIC_STYLES = [
    { code: 'ipa', label: 'Standard IPA (/θɪŋk/) — Default' },
    { code: 'auto', label: 'Auto (Match target language)' },
    { code: 'simple', label: 'Easy Respelling (thingk)' },
    { code: 'vi', label: 'Vietnamese Guide (bikoz, ơbaot)' }
  ];

  // Asked for only when the user turns on a tool for other websites
  const PAGE_TOOLS_ORIGINS = ['https://*/*', 'http://*/*'];

  const IELTS_BANDS = [5.5, 6, 6.5, 7, 7.5, 8];
  const MAX_IELTS_BANDS = 3;

  const api = {
    IELTS_BANDS,
    MAX_IELTS_BANDS,
    PAGE_TOOLS_ORIGINS,
    DEFAULT_SETTINGS,
    TRANSLATION_PROVIDER_GROUPS,
    TRANSLATION_PROVIDERS,
    AI_SCOPES,
    PHONETIC_STYLES,
    GEMINI_MODELS,
    CLAUDE_MODELS,
    TARGET_LANGUAGES,
    SOURCE_LANGUAGES,
    STORAGE_KEYS,
    MESSAGE_TYPES,
    mergeSettings
  };

  if (typeof globalThis !== 'undefined') {
    globalThis.DSL_CONSTANTS = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
