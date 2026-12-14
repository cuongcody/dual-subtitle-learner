(() => {
  const DEFAULT_SETTINGS = {
    enabled: true,
    sourceLang: 'auto',
    targetLang: 'vi',
    fontSize: 'medium', // 'small' | 'medium' | 'large'
    autoPauseOnLookup: true,
    hideNativeCaptions: true,
    showTranslation: true
  };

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
    SETTINGS_UPDATED: 'DSL_SETTINGS_UPDATED'
  };

  const api = {
    DEFAULT_SETTINGS,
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
