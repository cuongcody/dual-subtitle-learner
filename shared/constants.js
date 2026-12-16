(() => {
  const DEFAULT_SETTINGS = {
    enabled: true,
    sourceLang: 'auto',
    targetLang: 'vi',
    fontSize: 'medium', // 'small' | 'medium' | 'large'
    autoPauseOnLookup: true,
    hideNativeCaptions: true,
    showTranslation: true,
    translationProvider: 'free', // 'free' | 'gemini' | 'claude'
    aiScope: 'both', // 'both' | 'lookup_only'
    geminiApiKey: '',
    geminiModel: 'gemini-2.5-flash',
    claudeApiKey: '',
    claudeModel: 'claude-haiku-4-5'
  };

  const TRANSLATION_PROVIDERS = [
    { code: 'free', label: 'Free (Context-Aware Google Translate)' },
    { code: 'gemini', label: 'Gemini AI (Google API Key)' },
    { code: 'claude', label: 'Claude AI (Anthropic API Key)' }
  ];

  const AI_SCOPES = [
    { code: 'both', label: 'Subtitles + Word Lookup (Full AI)' },
    { code: 'lookup_only', label: 'Word Lookup Only (Free Subtitles — Save Cost)' }
  ];

  const GEMINI_MODELS = [
    { code: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Fast, Recommended)' },
    { code: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite (Ultra-fast)' },
    { code: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (Highest Quality)' }
  ];

  const CLAUDE_MODELS = [
    { code: 'claude-haiku-4-5', label: 'Claude Haiku 4.5 (Fast, Recommended)' },
    { code: 'claude-sonnet-4-5', label: 'Claude Sonnet 4.5 (Highest Quality)' }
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
    VOCABULARY: 'dsl_vocabulary'
  };

  const MESSAGE_TYPES = {
    TRANSLATE_TEXT: 'DSL_TRANSLATE_TEXT',
    LOOKUP_WORD: 'DSL_LOOKUP_WORD',
    SAVE_WORD: 'DSL_SAVE_WORD',
    REMOVE_WORD: 'DSL_REMOVE_WORD',
    GET_VOCABULARY: 'DSL_GET_VOCABULARY',
    SETTINGS_UPDATED: 'DSL_SETTINGS_UPDATED',
    TEST_PROVIDER: 'DSL_TEST_PROVIDER'
  };

  const api = {
    DEFAULT_SETTINGS,
    TRANSLATION_PROVIDERS,
    AI_SCOPES,
    GEMINI_MODELS,
    CLAUDE_MODELS,
    TARGET_LANGUAGES,
    SOURCE_LANGUAGES,
    STORAGE_KEYS,
    MESSAGE_TYPES
  };

  if (typeof globalThis !== 'undefined') {
    globalThis.DSL_CONSTANTS = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
