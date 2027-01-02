(() => {
  const { STORAGE_KEYS, mergeSettings } = globalThis.DSL_CONSTANTS;
  const { setLanguage, translate } = globalThis.DSL_LANGUAGE;
  const { findGuideItems, splitBold } = globalThis.DSL_GUIDE_UTILS;
  const topics = globalThis.DSL_GUIDE_TOPICS;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const LANGUAGES = { en: 'English', vi: 'Tiếng Việt' };
  const LABELS = {
    en: {
      title: 'Watchword CC guide',
      intro: 'What each part does and how to use it. Press a picture to see it work.',
      search: 'Search the guide',
      nothingFound: 'Nothing matches. Try fewer words.',
      play: 'Play the clip',
      pause: 'Pause the clip',
      credit: 'The clips show “Sprite Fright” © Blender Foundation, with Watchword’s subtitles added.'
    },
    vi: {
      title: 'Hướng dẫn Watchword CC',
      intro: 'Mỗi phần dùng để làm gì và dùng như thế nào. Bấm vào hình để xem cách dùng.',
      search: 'Tìm trong hướng dẫn',
      nothingFound: 'Không tìm thấy. Hãy thử ít từ hơn.',
      play: 'Phát đoạn phim',
      pause: 'Dừng đoạn phim',
      credit: 'Các đoạn phim có “Sprite Fright” © Blender Foundation, có thêm phụ đề của Watchword.'
    }
  };

  const els = {
    title: document.getElementById('guide-title'),
    intro: document.getElementById('guide-intro'),
    languages: document.getElementById('guide-languages'),
    search: document.getElementById('guide-search'),
    topics: document.getElementById('guide-topics'),
    items: document.getElementById('guide-items'),
    credit: document.getElementById('guide-credit')
  };
  let language = 'en';

  function createElement(tag, className = '', text = '') {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  /** Buttons are written **Name** in English, and shown as in the popup. Keys keep their names. */
  function nameButtons(text) {
    return text.replace(/\*\*(.+?)\*\*/g, (_, name) => `**${translate(name)}**`);
  }

  function createText(tag, className, text) {
    const el = createElement(tag, className);
    for (const part of splitBold(nameButtons(text))) {
      el.append(createElement(part.isBold ? 'strong' : 'span', '', part.text));
    }
    return el;
  }

  function createChoice(text, isChosen, onClick) {
    const btn = createElement('button', isChosen ? 'pill is-active' : 'pill', text);
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(isChosen));
    btn.addEventListener('click', onClick);
    return btn;
  }

  function createPlayIcon() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M8 5.5v13l10.5-6.5z');
    svg.append(path);
    return svg;
  }

  function createClip({ name, shape }, title) {
    const video = createElement('video');
    video.loop = true;
    video.playsInline = true;
    video.preload = 'none';
    video.poster = `clips/${name}.jpg`;
    video.src = `clips/${name}.mp4`;

    const btn = createElement('button', shape === 'tall' ? 'guide-clip is-tall' : 'guide-clip');
    btn.type = 'button';
    const showState = () => {
      btn.classList.toggle('is-playing', !video.paused);
      btn.setAttribute('aria-label', `${video.paused ? LABELS[language].play : LABELS[language].pause}: ${title}`);
    };
    video.addEventListener('play', showState);
    video.addEventListener('pause', showState);
    // Refused only when it was stopped again before it had started
    btn.addEventListener('click', () => (video.paused ? video.play().catch(showState) : video.pause()));
    btn.append(video, createPlayIcon());
    showState();
    return btn;
  }

  function createItem({ title, steps, note, clip, link }) {
    const article = createElement('article');
    const text = createElement('div', 'guide-text');
    const list = createElement('ol');
    list.append(...steps[language].map((step) => createText('li', '', step)));
    text.append(createElement('h2', '', title[language]), list);
    if (note) text.append(createText('p', 'guide-quiet', note[language]));
    if (link) {
      const anchor = createElement('a', 'btn-secondary guide-link', link.label[language]);
      anchor.href = link.url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      text.append(anchor);
    }
    article.append(text);
    if (clip) article.append(createClip(clip, title[language]));
    return article;
  }

  /** The topic is in the address, so going back and reloading keep it. */
  function getTopic() {
    return topics.find(({ id }) => id === location.hash.slice(1)) || topics[0];
  }

  function renderItems() {
    const query = els.search.value.trim();
    const items = query ? findGuideItems(topics, query, language, nameButtons) : getTopic().items;
    els.topics.replaceChildren(
      ...topics.map((topic) =>
        createChoice(topic.title[language], !query && topic === getTopic(), () => showTopic(topic.id))
      )
    );
    els.items.replaceChildren(
      ...(items.length ? items.map(createItem) : [createElement('p', 'guide-quiet', LABELS[language].nothingFound)])
    );
  }

  function render() {
    const labels = LABELS[language];
    document.documentElement.lang = language;
    document.title = labels.title;
    els.title.textContent = labels.title;
    els.intro.textContent = labels.intro;
    els.credit.textContent = labels.credit;
    els.search.placeholder = labels.search;
    els.search.setAttribute('aria-label', labels.search);
    els.topics.setAttribute('aria-label', labels.title);
    els.languages.replaceChildren(
      ...Object.entries(LANGUAGES).map(([code, name]) => createChoice(name, code === language, () => chooseLanguage(code)))
    );
    renderItems();
  }

  function focusChosen(group) {
    group.querySelector('[aria-pressed="true"]')?.focus();
  }

  function showTopic(id) {
    els.search.value = '';
    if (location.hash === `#${id}`) renderItems();
    else location.hash = id;
    // The buttons were drawn again, so keep the keyboard focus on the same one
    requestAnimationFrame(() => focusChosen(els.topics));
  }

  async function chooseLanguage(code) {
    language = setLanguage(code);
    render();
    focusChosen(els.languages);
    // The popup and the player follow
    const { [STORAGE_KEYS.SETTINGS]: settings } = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
    await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: mergeSettings({ ...settings, uiLanguage: code }) });
  }

  async function start() {
    const saved = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
    document.documentElement.dataset.theme = saved[STORAGE_KEYS.SETTINGS]?.theme || 'auto';
    language = setLanguage(saved[STORAGE_KEYS.SETTINGS]?.uiLanguage);
    els.search.addEventListener('input', renderItems);
    window.addEventListener('hashchange', () => {
      renderItems();
      window.scrollTo(0, 0);
    });
    render();
  }

  start().catch((err) => console.error('[DSL] The guide could not start:', err));
})();
