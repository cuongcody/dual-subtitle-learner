(() => {
  const EDGE_GAP = 8;
  // Inline and !important, so no website stylesheet can move, hide or restyle the layer
  const LAYER_STYLE =
    'all: initial !important; position: fixed !important; inset: 0 !important; ' +
    'z-index: 2147483647 !important; pointer-events: none !important;';

  /**
   * A full-window layer above the page with its own shadow root. It never blocks clicks:
   * anything inside that should react to the pointer opts in with `pointer-events: auto`.
   */
  function createPageLayer(styles) {
    const host = document.createElement('div');
    host.style.cssText = LAYER_STYLE;
    const styleEl = document.createElement('style');
    styleEl.textContent = styles;
    const root = host.attachShadow({ mode: 'open' });
    root.append(styleEl);
    document.documentElement.append(host);
    return { host, root };
  }

  /** Place a fixed card under a box, or above it when there is no room below. */
  function placeCardNear(card, box) {
    const maxLeft = window.innerWidth - card.offsetWidth - EDGE_GAP;
    const hasRoomBelow = box.bottom + EDGE_GAP + card.offsetHeight <= window.innerHeight;
    const top = hasRoomBelow ? box.bottom + EDGE_GAP : box.top - EDGE_GAP - card.offsetHeight;
    card.style.left = `${Math.max(EDGE_GAP, Math.min(box.left, maxLeft))}px`;
    card.style.top = `${Math.max(EDGE_GAP, top)}px`;
  }

  globalThis.DSL_PAGE_LAYER = { createPageLayer, placeCardNear };
})();
