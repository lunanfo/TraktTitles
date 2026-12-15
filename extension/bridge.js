/**
 * Bridge between the page-world title script and the extension service worker.
 *
 * content.js runs with `world: MAIN`, where chrome.runtime is not available.
 * This isolated-world script relays translation requests through postMessage.
 */
(() => {
  'use strict';

  const REQUEST_TYPE = 'trakt-titles:request-translations';
  const RESPONSE_TYPE = 'trakt-titles:translations-response';
  const TMDB_REQUEST_TYPE = 'trakt-titles:request-tmdb-logo';
  const TMDB_RESPONSE_TYPE = 'trakt-titles:tmdb-logo-response';
  const READY_TYPE = 'trakt-titles:bridge-ready';
  const READY_REQUEST_TYPE = 'trakt-titles:bridge-ready-request';

  // jsdom 的 MessageEvent 不提供 source，因此 source/origin 仅在存在时校验。
  function isPageMessage(event) {
    return (!event.source || event.source === window)
      && (!event.origin || event.origin === window.location.origin);
  }

  // MAIN world 脚本和隔离世界脚本的注入顺序并不固定。
  // 桥主动广播一次，同时响应页面脚本的 ready 询问。
  window.postMessage({ type: READY_TYPE }, window.location.origin);
  window.addEventListener('message', (event) => {
    if (isPageMessage(event) && event.data && event.data.type === READY_REQUEST_TYPE) {
      window.postMessage({ type: READY_TYPE }, window.location.origin);
    }
  });

  function respond(requestId, response, responseType = RESPONSE_TYPE) {
    window.postMessage({
      type: responseType,
      requestId,
      response: response || { ok: false },
    }, window.location.origin);
  }

  window.addEventListener('message', (event) => {
    if (!isPageMessage(event)) return;
    const message = event.data;
    if (!message || typeof message.requestId !== 'string') return;
    if (message.type !== REQUEST_TYPE && message.type !== TMDB_REQUEST_TYPE) return;
    const isTmdbRequest = message.type === TMDB_REQUEST_TYPE;
    const responseType = isTmdbRequest ? TMDB_RESPONSE_TYPE : RESPONSE_TYPE;

    // 扩展被重新加载/更新/卸载后，已注入的隔离世界脚本还活着，但 chrome.runtime 已经失效。
    // 这时直接 sendMessage 会抛 "Extension context invalidated."，每个标签页都冒一条
    // 未捕获异常；这里先探测再调用，失败也回一条错误，页面脚本不用干等 12 秒超时。
    let runtime = null;
    try {
      runtime = typeof chrome !== 'undefined' && chrome ? chrome.runtime : null;
    } catch (e) {
      runtime = null;
    }
    if (!runtime || !runtime.id) {
      respond(message.requestId, { ok: false, error: 'extension context invalidated' }, responseType);
      return;
    }

    try {
      runtime.sendMessage(
        isTmdbRequest
          ? {
              type: 'trakt-titles:fetch-tmdb-logo',
              mediaType: message.mediaType,
              slug: message.slug,
              traktApiKey: message.traktApiKey,
              language: message.language,
              country: message.country,
            }
          : {
              type: 'trakt-titles:fetch-translations',
              path: message.path,
              apiKey: message.apiKey,
              token: message.token,
            },
        (response) => {
          let relayed = { ok: false };
          try {
            relayed = runtime.lastError
              ? { ok: false, error: runtime.lastError.message }
              : (response || { ok: false });
          } catch (e) {
            relayed = { ok: false, error: String(e) };
          }
          respond(message.requestId, relayed, responseType);
        }
      );
    } catch (e) {
      // 读取 runtime 与 sendMessage 之间扩展刚好被重新加载时也会走到这里。
      respond(
        message.requestId,
        { ok: false, error: String(e && e.message ? e.message : e) },
        responseType
      );
    }
  });
})();
