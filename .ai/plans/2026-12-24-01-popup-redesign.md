# Plan 1: Popup Redesign (v1.10.0)

**Goal:** make the popup easy to scan, and leave room for the Write tab.

**Problem today:** the popup opens on one long Settings page: a login form first, then about 20 controls and a tips card. Learning (Vocab, Review) comes second.

**Branch:** `feat/popup-redesign`

## Target layout

```text
┌──────────────────────────────────────┐
│ ▣ Dual Subtitle          Subtitles ◉ │
├──────────────────────────────────────┤
│   Words 128  │  Review 12  │ Settings│   plan 2 adds "Write" first
├──────────────────────────────────────┤
│  Languages                           │
│   I'm learning        [Auto-detect ▾]│
│   Translate to        [Vietnamese  ▾]│
│                                      │
│  ▸ Translation engine      Microsoft │
│  ▸ Subtitles                  Medium │
│  ▸ Learning                          │
│  ▸ Account & sync         Signed out │
│  ▸ Shortcuts & help                  │
└──────────────────────────────────────┘
```

- **Tabs:** `words`, `review`, `settings`. The popup reopens on the last tab used, and on `words` the first time.
- **Settings groups:** native `<details class="settings-group">`. Languages is always visible; the rest start closed. Each summary shows its current value, so opening it is often unnecessary.
- **Same controls, same behaviour:** only position and labels change.

| Group | Existing controls moved into it (keep every `id`) |
|---|---|
| Languages | `source-lang` ("I'm learning"), `target-lang` ("Translate to") |
| Translation engine | `translation-provider`, `free-config-chrome-ai`, `ai-scope-wrap`, `ai-config-vps`, `ai-config-gemini`, `ai-config-claude`, `btn-clear-cache` |
| Subtitles | `font-size`, colour grid, `bg-opacity`, `btn-reset-colors`, `toggle-show-translation`, `toggle-phonetics`, `phonetic-style-wrap`, `toggle-karaoke`, `toggle-blur`, `toggle-hide-native` |
| Learning | `toggle-autosave`, `toggle-autopause`, `toggle-shadowing` |
| Account & sync | everything in `sync-account-card` |
| Shortcuts & help | the `guide-card` list |

## Files

- Modify: `popup/popup.html`, `popup/popup.css`, `popup/popup.js`
- Modify: `shared/constants.js`, `background/service-worker.js` (one storage key)
- Modify: `scripts/verify.mjs`, `PRIVACY.md`, `manifest.json` (version)

## Tasks

### Task 1: Guard against losing a control

- [ ] Add to `scripts/verify.mjs`, after check 5:

```js
const popupJs = fs.readFileSync(path.join(root, 'popup/popup.js'), 'utf8');
const popupIds = [...popupHtml.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
assert.equal(new Set(popupIds).size, popupIds.length, 'popup ids must be unique');
for (const [, id] of popupJs.matchAll(/getElementById\('([^']+)'\)/g)) {
  assert.ok(popupIds.includes(id), `popup.js expects #${id}, missing from popup.html`);
}
assert.doesNotMatch(popupHtml, /\sstyle="/, 'popup styles belong in popup.css');
```

- [ ] Run `node scripts/verify.mjs`. Expected: fails on the inline styles only.

### Task 2: Regroup the markup

- [ ] Reorder tabs to Words, Review, Settings (`data-tab="words"`, `panel-words`; rename `panelVocab` in `popup.js` to match).
- [ ] Give each tab `aria-controls` and each panel `aria-labelledby`.
- [ ] Move controls into the groups above, using this shape:

```html
<details class="settings-group" id="group-engine">
  <summary><span>Translation engine</span><span id="summary-engine" class="group-value"></span></summary>
  <div class="group-body"><!-- existing controls --></div>
</details>
```

- [ ] Label the header switch "Subtitles", so it is clear what it turns off.
- [ ] Replace every inline `style` with a class.
- [ ] Run verify. Expected: pass.

### Task 3: Tabs and summaries

- [ ] Add `POPUP_TAB: 'dsl_popup_tab'` to `STORAGE_KEYS` in both files.
- [ ] Replace the tab click handler's body with `showTab(tabName)`, driven by a `{ words, review, settings }` panel map. It toggles `is-active`, `aria-selected`, `tabindex` and `hidden`, starts a review session when opening `review`, and saves the tab name. Unknown names fall back to `words`.
- [ ] Left/Right arrow keys move between tabs.
- [ ] Add `renderGroupSummaries()`, called at the end of `syncSettingsUI()` and `renderSyncAccount()`:
  - Engine: the provider's label up to the first ` (`
  - Subtitles: the selected font size
  - Account: the signed-in email, or "Signed out"
- [ ] `init()` restores the saved tab before the first render, to avoid a flash.

### Task 4: Visual clean-up

- [ ] Add spacing and radius tokens to `:root`, and use them in the rules you touch:

```css
--space-1: 4px;
--space-2: 8px;
--space-3: 12px;
--space-4: 16px;
--radius: 10px;
```

- [ ] Style `.settings-group` as one bordered list with divider lines, not separate floating cards. `.group-value` is muted, right-aligned and cut with an ellipsis.
- [ ] Add a visible `:focus-visible` outline using `--brand` for buttons, tabs, summaries and fields.
- [ ] Use one style per button type: `btn-primary` (one per view), `btn-secondary`, `mini-btn`. Remove duplicates.
- [ ] On word cards, show 🔊 all the time, and ✓ / ✕ on hover, on focus, and always on touch (`@media (hover: none)`).

### Task 5: Privacy policy and release

- [ ] Update `PRIVACY.md` to match v1.9.x: optional account, what syncs to `cuongcody.online` (email, vocabulary, cached transcripts), and password-protected Cloud AI. Microsoft is the default engine, not Google. Replace the `<your-email@example.com>` placeholder with an address **the owner supplies**. Ask how account deletion works before writing that part.
- [ ] Bump the version to 1.10.0 and run `node scripts/build-browsers.mjs`.
- [ ] Commit: `feat: redesign popup with grouped settings`

## Manual checks

1. Change every setting, close and reopen the popup: each value is kept, and YouTube reacts as before.
2. Choose each engine: the matching key or password fields appear, and Test works.
3. Sign in, sync, sign out: the Account summary follows.
4. Light and dark mode; keyboard only; a long email address; an empty word list.
