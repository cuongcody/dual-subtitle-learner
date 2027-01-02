(() => {
  const { shiftIssues } = globalThis.DSL_WRITING_UTILS;
  const { translate } = globalThis.DSL_LANGUAGE;
  const { createPageLayer } = globalThis.DSL_PAGE_LAYER;

  const CHECK_DELAY_MS = 600;
  const WATCH_INTERVAL_MS = 500;
  const MIN_LENGTH = 3;
  const MAX_LENGTH = 5000;
  const SPELLING_KINDS = new Set(['Spelling', 'Typo']);
  const BLOCK_TAGS = new Set(
    'ADDRESS BLOCKQUOTE DD DIV DL DT H1 H2 H3 H4 H5 H6 HR LI OL P PRE SECTION TABLE TD TR UL'.split(' ')
  );
  const MIRRORED_STYLES = [
    'box-sizing', 'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
    'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'font-family', 'font-size', 'font-style',
    'font-weight', 'font-stretch', 'font-variant', 'font-feature-settings', 'font-kerning', 'line-height',
    'letter-spacing', 'word-spacing', 'text-align', 'text-indent', 'text-transform', 'text-rendering',
    'tab-size', 'direction', 'white-space', 'word-break', 'overflow-wrap'
  ];
  const LAYER_STYLES = `
    .mirror { position: fixed; overflow: hidden; border-style: solid; visibility: hidden; }
    .underline { position: fixed; height: 2px; border-radius: 1px; background: #2563eb; }
    .underline.is-spelling { background: #dc2626; }
    .badge, .card {
      font: 13px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      pointer-events: auto;
    }
    .badge {
      position: fixed;
      min-width: 22px;
      height: 22px;
      padding: 0 6px;
      border: none;
      border-radius: 11px;
      background: #dc2626;
      color: #fff;
      font-weight: 700;
      line-height: 22px;
      cursor: pointer;
    }
    .card {
      position: fixed;
      box-sizing: border-box;
      width: min(320px, calc(100vw - 16px));
      max-height: 260px;
      overflow-y: auto;
      padding: 10px 12px;
      border: 1px solid #334155;
      border-radius: 12px;
      background: #0f172a;
      box-shadow: 0 12px 32px rgb(0 0 0 / 35%);
      color: #f8fafc;
    }
    .issue + .issue { margin-top: 10px; padding-top: 10px; border-top: 1px solid #334155; }
    .choices { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .choices strong { color: #fca5a5; }
    .message, .note { margin: 6px 0 0; color: #cbd5e1; }
    .note { color: #94a3b8; font-size: 11.5px; }
    .card button {
      padding: 4px 10px;
      border: 1px solid #475569;
      border-radius: 8px;
      background: transparent;
      color: #cbd5e1;
      font: inherit;
      cursor: pointer;
    }
    .card button.suggestion { border-color: transparent; background: #818cf8; color: #0f172a; font-weight: 700; }
    button:focus-visible { outline: 2px solid #818cf8; outline-offset: 2px; }
  `;

  // --- Reading a field: { text, getRange(issue) } for both field types ---

  function isTextarea(field) {
    return field instanceof HTMLTextAreaElement;
  }

  /** The text of a rich text box, with the text node behind every part of it. */
  function readRichText(field) {
    let text = '';
    const parts = [];
    const breakLine = () => {
      if (text && !text.endsWith('\n')) text += '\n';
    };
    const visit = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        parts.push({ node, start: text.length, end: text.length + node.length });
        // Editors use non-breaking spaces for normal ones; same length, so positions still match
        text += node.data.replaceAll('\u00a0', ' ');
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.tagName === 'BR') {
        text += '\n';
        return;
      }
      if (node !== field && node.contentEditable === 'false') {
        text += node.textContent;
        return;
      }
      const isBlock = node !== field && BLOCK_TAGS.has(node.tagName);
      if (isBlock) breakLine();
      node.childNodes.forEach(visit);
      if (isBlock) breakLine();
    };
    visit(field);
    return { text, parts };
  }

  function createRichTextRange(parts, { start, end }) {
    const first = parts.find((part) => start >= part.start && start < part.end);
    const last = parts.find((part) => end > part.start && end <= part.end);
    if (!first || !last) return null;
    const range = new Range();
    range.setStart(first.node, start - first.start);
    range.setEnd(last.node, end - last.start);
    return range;
  }

  function getFieldText(field) {
    return isTextarea(field) ? field.value : readRichText(field).text;
  }

  /** A textarea has no ranges, so its text is laid out again in an invisible copy at the same place. */
  function createMirror(field) {
    const mirror = document.createElement('div');
    mirror.className = 'mirror';
    const styles = getComputedStyle(field);
    for (const name of MIRRORED_STYLES) mirror.style.setProperty(name, styles.getPropertyValue(name));
    const scrollbarWidth =
      field.offsetWidth - field.clientWidth - parseFloat(styles.borderLeftWidth) - parseFloat(styles.borderRightWidth);
    mirror.style.boxSizing = 'border-box';
    mirror.style.width = `${field.offsetWidth - scrollbarWidth}px`;
    mirror.style.height = `${field.offsetHeight}px`;
    // A trailing line break only takes up space when something follows it
    mirror.append(field.value, '\u200b');
    return mirror;
  }

  function isCheckable(field) {
    if (field.spellcheck === false) return false;
    return !isTextarea(field) || (!field.readOnly && !field.disabled);
  }

  function findField(target) {
    if (!(target instanceof HTMLElement)) return null;
    let field = target;
    if (!isTextarea(field)) {
      if (!field.isContentEditable) return null;
      while (field.parentElement?.isContentEditable) field = field.parentElement;
    }
    return isCheckable(field) ? field : null;
  }

  function getActiveElement() {
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    return active;
  }

  /** The part of the field that can be seen inside every scrolling container around it. */
  function getVisibleBox(field) {
    const box = field.getBoundingClientRect();
    const visible = {
      left: Math.max(0, box.left),
      top: Math.max(0, box.top),
      right: Math.min(window.innerWidth, box.right),
      bottom: Math.min(window.innerHeight, box.bottom)
    };
    for (let el = field.parentElement; el && el !== document.body; el = el.parentElement) {
      if (getComputedStyle(el).overflow === 'visible') continue;
      const clip = el.getBoundingClientRect();
      visible.left = Math.max(visible.left, clip.left);
      visible.top = Math.max(visible.top, clip.top);
      visible.right = Math.min(visible.right, clip.right);
      visible.bottom = Math.min(visible.bottom, clip.bottom);
    }
    return visible;
  }

  // --- Changing a field ---

  function selectIssue(field, issue) {
    field.focus({ preventScroll: true });
    if (isTextarea(field)) {
      field.setSelectionRange(issue.start, issue.end);
      return true;
    }
    const range = createRichTextRange(readRichText(field).parts, issue);
    if (!range) return false;
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  }

  /** Cursor position in the field's text, or null when it is not in a text node. */
  function getCursor(field) {
    if (isTextarea(field)) return field.selectionEnd;
    const { focusNode, focusOffset } = window.getSelection();
    const part = readRichText(field).parts.find(({ node }) => node === focusNode);
    return part ? part.start + focusOffset : null;
  }

  function setCursor(field, position) {
    if (isTextarea(field)) {
      field.setSelectionRange(position, position);
      return;
    }
    const part = readRichText(field).parts.find(({ start, end }) => position >= start && position <= end);
    if (part) window.getSelection().collapse(part.node, position - part.start);
  }

  /** Fix an issue and put the cursor back, so typing goes on where the writer left off. */
  function fixIssue(field, issue, replacement) {
    const cursor = getCursor(field);
    const oldLength = getFieldText(field).length;
    replaceFieldText(field, issue, replacement);
    if (cursor === null || (cursor > issue.start && cursor < issue.end)) return;
    const offset = getFieldText(field).length - oldLength;
    setCursor(field, cursor >= issue.end ? cursor + offset : cursor);
  }

  /** execCommand is deprecated, but nothing else keeps the site's undo history and editor state right. */
  function replaceFieldText(field, issue, replacement) {
    if (!selectIssue(field, issue)) return;
    const isReplaced = replacement
      ? document.execCommand('insertText', false, replacement)
      : document.execCommand('delete');
    if (isReplaced || !isTextarea(field)) return;
    field.setRangeText(replacement, issue.start, issue.end, 'end');
    field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText' }));
  }

  function createButton(className, text, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = text;
    btn.addEventListener('click', onClick);
    return btn;
  }

  /**
   * Check the text box being typed in. Text goes only to `lintText`, which runs inside the extension.
   * Returns a function that stops the checker.
   */
  function startWritingChecker({ lintText }) {
    const layer = createPageLayer(LAYER_STYLES);
    const { host, root } = layer;
    const ignored = new Set();
    let field = null;
    let fieldText = '';
    let issues = [];
    let drawnBoxes = []; // { issue, box }
    let card = null;
    let checkTimer = 0;
    let watchTimer = 0;
    let drawFrame = 0;
    let checkId = 0;
    let fieldPosition = '';
    let isComposing = false; // the text is unfinished while composing Vietnamese, Japanese…

    const resizeObserver = new ResizeObserver(() => scheduleDraw());

    function getIgnoreKey(issue, text) {
      return `${issue.kind}:${text.slice(issue.start, issue.end).toLowerCase()}`;
    }

    function closeCard() {
      // Removing a focused button would drop the focus and end the check
      if (card?.contains(root.activeElement)) field?.focus({ preventScroll: true });
      card?.remove();
      card = null;
    }

    function clearDrawing() {
      drawnBoxes = [];
      root.querySelectorAll('.underline, .badge, .mirror').forEach((el) => el.remove());
    }

    function measureIssues() {
      if (isTextarea(field)) {
        const mirror = createMirror(field);
        root.append(mirror);
        const fieldBox = field.getBoundingClientRect();
        layer.placeAt(mirror, fieldBox.left, fieldBox.top);
        mirror.scrollTop = field.scrollTop;
        const parts = [{ node: mirror.firstChild, start: 0, end: fieldText.length }];
        const boxes = getIssueBoxes(parts);
        mirror.remove();
        return boxes;
      }
      return getIssueBoxes(readRichText(field).parts);
    }

    function getIssueBoxes(parts) {
      return issues.flatMap((issue) => {
        const range = createRichTextRange(parts, issue);
        return range ? [...range.getClientRects()].map((box) => ({ issue, box })) : [];
      });
    }

    function createUnderline({ issue, box }, visible) {
      const left = Math.max(box.left, visible.left);
      const right = Math.min(box.right, visible.right);
      const isVisible = right > left && box.bottom <= visible.bottom + 1 && box.top >= visible.top - 1;
      if (!isVisible) return null;
      const underline = document.createElement('div');
      underline.className = 'underline';
      underline.classList.toggle('is-spelling', SPELLING_KINDS.has(issue.kind));
      layer.placeAt(underline, left, box.bottom - 2);
      underline.style.width = `${right - left}px`;
      return underline;
    }

    function createBadge(visible) {
      const label = `${issues.length} writing ${issues.length === 1 ? 'suggestion' : 'suggestions'}`;
      const badge = createButton('badge', String(issues.length), () => {
        openCard(issues, badge.getBoundingClientRect());
      });
      badge.setAttribute('aria-label', label);
      layer.placeAt(badge, visible.right - 40, visible.bottom - 28);
      return badge;
    }

    function draw() {
      drawFrame = 0;
      clearDrawing();
      if (!field) return;
      if (!field.isConnected) {
        leaveField();
        return;
      }
      fieldPosition = getFieldPosition();
      const visible = getVisibleBox(field);
      if (!issues.length || visible.right <= visible.left || visible.bottom <= visible.top) return;
      drawnBoxes = measureIssues();
      const underlines = drawnBoxes.map((drawn) => createUnderline(drawn, visible)).filter(Boolean);
      root.append(...underlines, createBadge(visible));
    }

    function scheduleDraw() {
      if (!drawFrame) drawFrame = requestAnimationFrame(draw);
    }

    async function checkField() {
      clearTimeout(checkTimer);
      if (!field) return;
      const id = ++checkId;
      const text = getFieldText(field);
      fieldText = text;
      if (text.trim().length < MIN_LENGTH || text.length > MAX_LENGTH) {
        issues = [];
        scheduleDraw();
        return;
      }
      const lint = await lintText(text).catch(() => ({ issues: [] }));
      const isStale = id !== checkId || !field || getFieldText(field) !== text;
      if (isStale) return;
      issues = lint.issues.filter((issue) => !ignored.has(getIgnoreKey(issue, text)));
      scheduleDraw();
    }

    function getFieldPosition() {
      const { left, top } = field.getBoundingClientRect();
      return `${left},${top}`;
    }

    /** Sites can change, move or lock a field without any event, for example after sending a message. */
    function watchForSilentChanges() {
      if (!isCheckable(field)) {
        leaveField();
        return;
      }
      handleTextChange();
      if (issues.length && getFieldPosition() !== fieldPosition) scheduleDraw();
    }

    function handleTextChange() {
      if (!field || isComposing) return;
      const text = getFieldText(field);
      if (text === fieldText) return;
      issues = shiftIssues(issues, fieldText, text);
      fieldText = text;
      closeCard();
      scheduleDraw();
      clearTimeout(checkTimer);
      checkTimer = setTimeout(checkField, CHECK_DELAY_MS);
    }

    function startComposing() {
      isComposing = true;
    }

    function finishComposing() {
      isComposing = false;
      handleTextChange();
    }

    function applyFix(issue, replacement) {
      closeCard();
      const isUnchanged = field && isCheckable(field) && getFieldText(field) === fieldText;
      if (isUnchanged) fixIssue(field, issue, replacement);
      checkField();
    }

    function ignoreIssue(issue) {
      ignored.add(getIgnoreKey(issue, fieldText));
      issues = issues.filter((other) => !ignored.has(getIgnoreKey(other, fieldText)));
      closeCard();
      scheduleDraw();
    }

    function createIssueRow(issue) {
      const row = document.createElement('div');
      row.className = 'issue';
      const choices = document.createElement('div');
      choices.className = 'choices';
      const flagged = document.createElement('strong');
      flagged.textContent = fieldText.slice(issue.start, issue.end).trim();
      choices.append(
        flagged,
        ...issue.suggestions.map((suggestion) =>
          createButton('suggestion', suggestion.trim() || translate('Remove'), () => applyFix(issue, suggestion))
        ),
        createButton('', translate('Ignore'), () => ignoreIssue(issue))
      );
      const message = document.createElement('p');
      message.className = 'message';
      message.textContent = issue.message;
      row.append(choices, message);
      return row;
    }

    function openCard(shownIssues, box) {
      closeCard();
      card = document.createElement('div');
      card.className = 'card';
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-label', translate('Writing suggestions'));
      const note = document.createElement('p');
      note.className = 'note';
      note.textContent = translate('Checked on your device');
      card.append(...shownIssues.map(createIssueRow), note);
      root.append(card);
      layer.placeCardNear(card, box);
    }

    function openCardAtPointer(event) {
      if (event.composedPath().includes(host)) return;
      closeCard();
      if (!field || findField(event.composedPath()[0]) !== field) return;
      const { clientX: x, clientY: y } = event;
      const hit = drawnBoxes.find(
        ({ box }) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
      );
      if (hit) openCard([hit.issue], hit.box);
    }

    function enterField(event) {
      const nextField = findField(event.composedPath()[0]);
      if (nextField && nextField !== field) watchField(nextField);
    }

    function watchField(nextField) {
      leaveField();
      field = nextField;
      resizeObserver.observe(field);
      layer.attachNear(field);
      watchTimer = setInterval(watchForSilentChanges, WATCH_INTERVAL_MS);
      checkField();
    }

    function leaveField() {
      checkId++;
      isComposing = false;
      clearTimeout(checkTimer);
      clearInterval(watchTimer);
      if (field) resizeObserver.unobserve(field);
      field = null;
      fieldText = '';
      issues = [];
      closeCard();
      clearDrawing();
    }

    function leaveOnFocusOut(event) {
      if (event.relatedTarget !== host && event.relatedTarget !== field) leaveField();
    }

    function closeCardOnEscape(event) {
      if (!card || event.key !== 'Escape') return;
      // Escape should close the card, not the dialog the text box is in
      event.preventDefault();
      event.stopPropagation();
      closeCard();
    }

    function redrawOnScroll() {
      closeCard();
      if (issues.length) scheduleDraw();
    }

    const pageEvents = [
      [document, 'focusin', enterField],
      [document, 'focusout', leaveOnFocusOut],
      [document, 'input', handleTextChange],
      [document, 'compositionstart', startComposing],
      [document, 'compositionend', finishComposing],
      [document, 'click', openCardAtPointer],
      [document, 'keydown', closeCardOnEscape],
      [window, 'scroll', redrawOnScroll],
      [window, 'resize', redrawOnScroll]
    ];
    for (const [target, name, listener] of pageEvents) target.addEventListener(name, listener, true);
    // Keep the cursor in the text box while the badge and card are used
    root.addEventListener('mousedown', (event) => event.preventDefault());

    const activeField = findField(getActiveElement());
    if (activeField) watchField(activeField);

    return function stopWritingChecker() {
      leaveField();
      cancelAnimationFrame(drawFrame);
      resizeObserver.disconnect();
      for (const [target, name, listener] of pageEvents) target.removeEventListener(name, listener, true);
      host.remove();
    };
  }

  globalThis.DSL_WRITING_CHECKER = { startWritingChecker };
})();
