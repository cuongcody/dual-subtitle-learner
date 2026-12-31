(() => {
  if (window.__DSL_PAGE_BRIDGE_LOADED__) return;
  window.__DSL_PAGE_BRIDGE_LOADED__ = true;

  // Kept for the content script, which starts later than YouTube's player
  let lastMessage = null;

  function isTimedTextUrl(url) {
    return typeof url === 'string' && url.includes('/api/timedtext');
  }

  function post(message) {
    lastMessage = { source: 'DSL_PAGE_BRIDGE', ...message };
    window.postMessage(lastMessage, '*');
  }

  function getVideoId(url) {
    return url.match(/[?&]v=([^&]+)/)?.[1] || '';
  }

  function postTrack(url, body) {
    if (body && body.length >= 20) {
      post({ type: 'TIMEDTEXT', url, body });
      return;
    }
    // YouTube sometimes answers with an empty file. That is no reason to forget subtitles it sent before
    const hasTrack = lastMessage?.type === 'TIMEDTEXT' && getVideoId(lastMessage.url) === getVideoId(url);
    if (!hasTrack) postRefusal(url, 200);
  }

  // For example 429, when YouTube limits how many subtitles this network may load
  function postRefusal(url, status) {
    post({ type: 'TIMEDTEXT_REFUSED', url, status });
  }

  window.addEventListener('message', (event) => {
    const isReady = event.source === window && event.data?.source === 'DSL_CONTENT' && event.data?.type === 'READY';
    if (isReady && lastMessage) window.postMessage(lastMessage, '*');
  });

  // Passively observe fetch() responses for YouTube's /api/timedtext
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = async function (...args) {
      const response = await origFetch.apply(this, args);
      try {
        const reqUrl = typeof args[0] === 'string' ? args[0] : args[0]?.url || response.url || '';
        if (isTimedTextUrl(reqUrl) && response.ok) {
          response
            .clone()
            .text()
            .then((text) => postTrack(reqUrl, text))
            .catch(() => {});
        } else if (isTimedTextUrl(reqUrl) && response.status >= 400) {
          postRefusal(reqUrl, response.status);
        }
      } catch {
        // Never interfere with YouTube's own fetch
      }
      return response;
    };
  }

  // Passively observe XMLHttpRequest responses for YouTube's /api/timedtext
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__dslUrl = typeof url === 'string' ? url : String(url || '');
    return origOpen.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function (...args) {
    if (isTimedTextUrl(this.__dslUrl)) {
      this.addEventListener(
        'load',
        function () {
          try {
            const url = this.responseURL || this.__dslUrl;
            if (this.status >= 200 && this.status < 300 && typeof this.responseText === 'string') {
              postTrack(url, this.responseText);
            } else if (this.status >= 400) {
              postRefusal(url, this.status);
            }
          } catch {
            // Ignore
          }
        },
        { once: true }
      );
    }
    return origSend.apply(this, args);
  };
})();
