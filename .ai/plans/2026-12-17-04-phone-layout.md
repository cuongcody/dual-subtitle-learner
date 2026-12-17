# Phone layout (m.youtube.com) — implementation plan

**Goal:** make the extension usable on iPhone Safari (and any phone browser that loads `m.youtube.com`).

**Why:** a simulator test of v1.7.0 on iPhone showed:

- Subtitles render and stay in sync.
- Every tap on a word lands on YouTube's own control layer. `#player-control-container` is a later sibling of `#player` inside the fixed `#player-container-id`, so our `z-index` inside `#movie_player` can never beat it.
- Landscape uses the desktop layout and covers most of the video.
- Fullscreen hands playback to the native iOS player, which shows no page content.

## Scope

Phone mode is active only when `location.hostname === 'm.youtube.com'`. Desktop and iPad (desktop site) are unchanged.

| Layout | When | What |
|---|---|---|
| `panel` | Portrait, on a `/watch` page | The overlay host is placed right **after** `#player-container-id` (a sibling, not a child: YouTube's tap layer is sized to that container and would stretch over a child). It is `position: fixed`, with its `top` kept at the container's bottom edge by a ResizeObserver plus a scroll listener. `html.dsl-phone-panel` adds `margin-bottom: var(--dsl-phone-panel-height)` to `.player-placeholder`, so the page below isn't hidden. |
| `fill` | Landscape, or the ⛶ button | `html.dsl-phone-fill` pins `#player-container-id` to the whole viewport. Subtitles overlay the bottom, above YouTube's control layer. Replaces iOS fullscreen. |

- **Rotating** resets the manual choice: landscape → fill, portrait → panel.
- **Tapping a word** opens the dictionary at once (no 240 ms double-click wait). Word speaking practice moves to a 🎤 button inside the dictionary popup. The 🎤 in the panel toolbar still practises the whole line.
- **HUD:** the ⛶ button, progress ring and DS pill share one row, and the pill no longer overlaps the ring. The keyboard-shortcut "?" pill is hidden on phones.
- **Fixed in passing:** the DOM-caption fallback no longer reads each line twice. `.caption-visual-line` contains `.ytp-caption-segment`, so both used to match.

## Fill-mode CSS (verified in a 874×402 mobile viewport)

```css
html.dsl-phone-fill #player-container-id {
  position: fixed !important; inset: 0 !important;
  width: 100vw !important; height: 100dvh !important;
  z-index: 2000 !important; background: #000 !important;
}
html.dsl-phone-fill #player-container-id #player { padding: 0 !important; }
html.dsl-phone-fill #player-container-id #player,
html.dsl-phone-fill #player-container-id #movie_player,
html.dsl-phone-fill #player-container-id .html5-video-container { width: 100% !important; height: 100% !important; }
html.dsl-phone-fill #player-container-id video.html5-main-video {
  width: 100% !important; height: 100% !important; left: 0 !important; top: 0 !important; object-fit: contain !important;
}
```

## Code shape (content/content.js)

```js
const IS_PHONE_SITE = location.hostname === 'm.youtube.com';
const landscapeQuery = window.matchMedia('(orientation: landscape)');

function pickPhoneLayout(isLandscape, fillOverride) {
  const isFill = fillOverride ?? isLandscape;
  return isFill ? 'fill' : 'panel';
}

function applyPhoneLayout() { /* moves the host (player / after container / into container), toggles host + <html> classes */ }
```

`applyPhoneLayout()` runs:

- at the end of `mountOverlay`
- in the existing 1.5 s attach poll, which catches mobile-site navigation
- on orientation change

`teardownDeadContext()` removes the `<html>` classes.

## Verification

1. `node scripts/verify.mjs` and `node scripts/build-browsers.mjs`.
2. iPhone simulator, Safari, `m.youtube.com/watch?v=arj7oStGLkU`, with a temporary copy of `ios-safari` holding the new files. Check that:
   - Portrait: the panel is below the video, a word tap opens the dictionary, the page content isn't hidden.
   - Landscape: fill mode, subtitles readable, word taps work, YouTube controls still reachable.
   - The ⛶ toggle works, and rotating back gives the panel.
