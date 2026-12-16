(() => {
  if (window.__DSL_PAGE_BRIDGE_LOADED__) return;
  window.__DSL_PAGE_BRIDGE_LOADED__ = true;

  function isTimedTextUrl(url) {
    return typeof url === 'string' && url.includes('/api/timedtext');
  }

  function postTrack(url, body) {
    if (!body || body.length < 20) return;
    window.postMessage(
      {
        source: 'DSL_PAGE_BRIDGE',
        type: 'TIMEDTEXT',
        url,
        body
      },
      '*'
    );
  }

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
            if (this.status >= 200 && this.status < 300 && typeof this.responseText === 'string') {
              postTrack(this.responseURL || this.__dslUrl, this.responseText);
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
