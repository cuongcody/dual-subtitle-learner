// What went wrong and when, sent to the user's own account server so it can be read on the Watchword website.
(() => {
  const STORAGE_KEY = 'dsl_event_log';
  const MAX_WAITING = 200;
  const MAX_AT_ONCE = 100;
  const SEND_DELAY_MS = 3000;
  const PAUSE_AFTER_FAILURE_MS = 60_000;

  const BROWSERS = [
    ['Edge', /Edg(?:A|iOS)?\/(\d+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
    ['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
    ['Safari', /Version\/(\d+(?:\.\d+)?).*Safari/]
  ];
  const SYSTEMS = [
    ['iPhone', /iPhone OS (\d+(?:_\d+)?)/],
    ['iPad', /iPad.*OS (\d+(?:_\d+)?)/],
    ['Android', /Android (\d+)/],
    ['Mac', /Macintosh/],
    ['Windows', /Windows/],
    ['ChromeOS', /CrOS/],
    ['Linux', /Linux/]
  ];

  function findName(list, userAgent) {
    for (const [name, pattern] of list) {
      const match = pattern.exec(userAgent);
      if (match) return match[1] ? `${name} ${match[1].replace('_', '.')}` : name;
    }
    return '';
  }

  function describeDevice(userAgent) {
    return [findName(SYSTEMS, userAgent), findName(BROWSERS, userAgent)].filter(Boolean).join(', ') || 'Unknown device';
  }

  /** Entries wait in storage until they are sent, so nothing is lost while offline, signed out or restarted. */
  function createEventLog({ storage, send, isSignedIn, version, userAgent, now = Date.now, wait = setTimeout }) {
    const device = describeDevice(userAgent);
    let waiting = null;
    let isSendPlanned = false;
    let pausedUntil = 0;
    let work = Promise.resolve();

    const inOrder = (task) => (work = work.then(task).catch(() => {}));

    async function load() {
      waiting ??= (await storage.get(STORAGE_KEY))[STORAGE_KEY] || [];
    }

    async function store() {
      waiting = waiting.slice(-MAX_WAITING);
      await storage.set({ [STORAGE_KEY]: waiting });
    }

    function planSend() {
      if (isSendPlanned) return;
      isSendPlanned = true;
      wait(() => {
        isSendPlanned = false;
        inOrder(sendWaiting);
      }, SEND_DELAY_MS);
    }

    async function sendWaiting() {
      await load();
      const entries = waiting.slice(0, MAX_AT_ONCE);
      if (!entries.length || now() < pausedUntil || !(await isSignedIn())) return;
      try {
        await send(entries);
      } catch {
        pausedUntil = now() + PAUSE_AFTER_FAILURE_MS;
        return;
      }
      waiting = waiting.slice(entries.length);
      await store();
      if (waiting.length) planSend();
    }

    function record({ level, event, message = '', details = {} }) {
      const entry = { app: 'extension', level, event, message: String(message).slice(0, 600), details, version, device, userAgent, at: now() };
      inOrder(async () => {
        await load();
        waiting.push(entry);
        await store();
        planSend();
      });
    }

    planSend();
    return { record, waitUntilIdle: () => work };
  }

  const api = { createEventLog, describeDevice };
  if (typeof globalThis !== 'undefined') globalThis.DSL_EVENT_LOG = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
