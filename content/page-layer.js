(() => {
  const EDGE_GAP = 8;
  // Inline and !important, so no website stylesheet can move, hide or restyle the layer
  const LAYER_STYLE =
    'all: initial !important; position: fixed !important; inset: 0 !important; ' +
    'z-index: 2147483647 !important; pointer-events: none !important;';
  const ISOLATED_EVENTS = [
    'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend',
    'click', 'dblclick', 'keydown', 'keyup', 'keypress'
  ];

  /**
   * A full-window layer above the page. It never blocks clicks: anything inside that should react
   * to the pointer opts in with `pointer-events: auto`.
   */
  function createPageLayer(styles) {
    const host = document.createElement('div');
    host.style.cssText = LAYER_STYLE;
    const styleEl = document.createElement('style');
    styleEl.textContent = styles;
    // Closed, so scripts on the website cannot reach the buttons inside
    const root = host.attachShadow({ mode: 'closed' });
    root.append(styleEl);
    // Websites close dialogs and menus on "outside" clicks, and our cards would count as outside
    for (const name of ISOLATED_EVENTS) root.addEventListener(name, (event) => event.stopPropagation());

    /** Everything outside an open modal is hidden behind it and cannot be clicked, so move inside it. */
    function attachNear(element) {
      const parent = element?.closest(':modal') || document.documentElement;
      if (host.parentNode !== parent) parent.append(host);
    }

    /** Place a fixed element by window position, also inside a dialog that is moved with a transform. */
    function placeAt(el, left, top) {
      const origin = host.getBoundingClientRect();
      el.style.left = `${left - origin.left}px`;
      el.style.top = `${top - origin.top}px`;
    }

    /** Place a card under a box, or above it when there is no room below. */
    function placeCardNear(card, box) {
      const maxLeft = window.innerWidth - card.offsetWidth - EDGE_GAP;
      const hasRoomBelow = box.bottom + EDGE_GAP + card.offsetHeight <= window.innerHeight;
      const top = hasRoomBelow ? box.bottom + EDGE_GAP : box.top - EDGE_GAP - card.offsetHeight;
      placeAt(card, Math.max(EDGE_GAP, Math.min(box.left, maxLeft)), Math.max(EDGE_GAP, top));
    }

    attachNear(null);
    return { host, root, attachNear, placeAt, placeCardNear };
  }

  globalThis.DSL_PAGE_LAYER = { createPageLayer };
})();
