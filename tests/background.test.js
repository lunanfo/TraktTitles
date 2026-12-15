const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'extension', 'background.js'), 'utf8');

function setup(fetchImpl, stored = {}) {
  let listener = null;
  const context = {
    URL,
    console,
    fetch: fetchImpl,
    chrome: {
      runtime: {
        openOptionsPage() {},
        onMessage: {
          addListener(fn) {
            listener = fn;
          },
        },
      },
      storage: {
        local: {
          async get(keys) {
            if (Array.isArray(keys)) {
              const out = {};
              keys.forEach((key) => {
                if (key in stored) out[key] = stored[key];
              });
              return out;
            }
            return keys in stored ? { [keys]: stored[keys] } : {};
          },
        },
      },
    },
  };
  vm.runInNewContext(source, context);
  assert(listener, 'background registers its message listener');
  return listener;
}

function send(listener, message) {
  return new Promise((resolve) => listener(message, {}, resolve));
}

(async () => {
  const calls = [];
  const listener = setup(async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).includes('api.trakt.tv/shows/tulsa-king')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ ids: { trakt: 128546, tmdb: 118357 } }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        logos: [
          { iso_639_1: 'en', file_path: '/english.png', vote_average: 9 },
          { iso_639_1: 'zh', file_path: '/chinese.png', vote_average: 8 },
        ],
      }),
    };
  }, { tmdb_api_key: 'tmdb-key' });

  const response = await send(listener, {
    type: 'trakt-titles:fetch-tmdb-logo',
    mediaType: 'show',
    slug: 'tulsa-king',
    traktApiKey: 'trakt-client-id',
  });

  assert.strictEqual(response.ok, true);
  assert.strictEqual(response.logoUrl, 'https://image.tmdb.org/t/p/original/chinese.png');
  assert.strictEqual(calls.length, 2);
  assert.ok(calls[0].url.includes('/shows/tulsa-king?extended=full'));
  assert.strictEqual(calls[0].options.headers['trakt-api-key'], 'trakt-client-id');
  assert.ok(calls[1].url.includes('/tv/118357/images?include_image_language=zh%2Cnull'));
  assert.ok(calls[1].url.includes('api_key=tmdb-key'));

  const missingCalls = [];
  const missingListener = setup(async (url) => {
    missingCalls.push(String(url));
    throw new Error('no network request should run without a stored key');
  });
  const missing = await send(missingListener, {
    type: 'trakt-titles:fetch-tmdb-logo',
    mediaType: 'show',
    slug: 'tulsa-king',
    traktApiKey: 'trakt-client-id',
  });
  assert.strictEqual(missing.ok, false);
  assert.strictEqual(missing.code, 'missing-tmdb-key');
  assert.strictEqual(missingCalls.length, 0);

  // 关闭 TMDB Logo 替换开关时，即便已配置 API Key 也不能发起网络请求。
  const disabledCalls = [];
  const disabledListener = setup(async (url) => {
    disabledCalls.push(String(url));
    throw new Error('no network request should run when tmdb_logo_enabled is false');
  }, { tmdb_api_key: 'tmdb-key', tmdb_logo_enabled: false, tmdb_logo_language: 'ja' });
  const disabled = await send(disabledListener, {
    type: 'trakt-titles:fetch-tmdb-logo',
    mediaType: 'show',
    slug: 'tulsa-king',
    traktApiKey: 'trakt-client-id',
  });
  assert.strictEqual(disabled.ok, false);
  assert.strictEqual(disabled.code, 'tmdb-logo-disabled');
  assert.strictEqual(disabledCalls.length, 0);

  // 指定非中文 Logo 语言（例如 ja）时，请求对应语言的 TMDB 图片并返回匹配 Logo。
  const jaCalls = [];
  const jaListener = setup(async (url) => {
    jaCalls.push(String(url));
    if (String(url).includes('api.trakt.tv/shows/tulsa-king')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ ids: { trakt: 128546, tmdb: 118357 } }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        logos: [
          { iso_639_1: 'zh', file_path: '/chinese.png', vote_average: 9 },
          { iso_639_1: 'ja', file_path: '/japanese.png', vote_average: 7 },
        ],
      }),
    };
  }, { tmdb_api_key: 'tmdb-key', tmdb_logo_enabled: true, tmdb_logo_language: 'ja' });
  const jaResp = await send(jaListener, {
    type: 'trakt-titles:fetch-tmdb-logo',
    mediaType: 'show',
    slug: 'tulsa-king',
    traktApiKey: 'trakt-client-id',
    language: 'zh',
    country: 'cn',
  });
  assert.strictEqual(jaResp.ok, true);
  assert.strictEqual(jaResp.logoUrl, 'https://image.tmdb.org/t/p/original/japanese.png');
  assert.ok(jaCalls[1].includes('include_image_language=ja%2Cnull'));

  // 默认 auto 跟随页面语言（例如页面传 ko）且支持地区偏好（zh-CN 优先 CN）。
  const autoCalls = [];
  const autoListener = setup(async (url) => {
    autoCalls.push(String(url));
    if (String(url).includes('api.trakt.tv/shows/tulsa-king')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ ids: { trakt: 128546, tmdb: 118357 } }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        logos: [
          { iso_639_1: 'zh', iso_3166_1: 'TW', file_path: '/tw.png', vote_average: 9 },
          { iso_639_1: 'zh', iso_3166_1: 'CN', file_path: '/cn.png', vote_average: 5 },
        ],
      }),
    };
  }, { tmdb_api_key: 'tmdb-key', tmdb_logo_language: 'auto' });
  const autoResp = await send(autoListener, {
    type: 'trakt-titles:fetch-tmdb-logo',
    mediaType: 'show',
    slug: 'tulsa-king',
    traktApiKey: 'trakt-client-id',
    language: 'zh',
    country: 'cn',
  });
  assert.strictEqual(autoResp.ok, true);
  assert.strictEqual(autoResp.logoUrl, 'https://image.tmdb.org/t/p/original/cn.png');

  console.log('[background] RESULT: ALL PASS');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
