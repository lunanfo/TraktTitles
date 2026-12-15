/**
 * Trakt Titles - 扩展后台。
 *
 * tvtime.trakt.tv 的 content script 跑在页面环境（world: MAIN），受同源策略约束，
 * 直接请求 api.trakt.tv 会被 CORS 挡掉。
 * 这里把译名请求放到扩展自己的上下文里发（扩展有 host_permissions，不受页面 CORS 限制），
 * 再通过消息把结果回传给 content script。
 */
const API_VERSION = '2';

function isBearerToken(value) {
  return /^eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\./.test(value);
}

function traktFetchJson(path, apiKey) {
  return fetch(`https://api.trakt.tv${path}`, {
    headers: {
      'trakt-api-key': apiKey,
      'trakt-api-version': API_VERSION,
      accept: 'application/json',
    },
  });
}

const TMDB_SETTINGS_KEYS = ['tmdb_api_key', 'tmdb_logo_enabled', 'tmdb_logo_language'];

function parseLocaleTag(raw, fallbackLanguage = 'zh', fallbackCountry = '') {
  const normalized = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
  if (!normalized || normalized === 'auto') {
    const language = String(fallbackLanguage || 'zh').trim().toLowerCase() || 'zh';
    const country = String(fallbackCountry || '').trim().toLowerCase();
    return { language, country };
  }
  const parts = normalized.split('-').filter(Boolean);
  const language = /^[a-z]{2,3}$/.test(parts[0] || '') ? parts[0] : (fallbackLanguage || 'zh');
  const country = parts.slice(1).find((part) => /^[a-z]{2}$/.test(part)) || '';
  return { language, country };
}

function tmdbCountryRank(logo, country) {
  if (!country) return 0;
  const isoCountry = String((logo && logo.iso_3166_1) || '').trim().toLowerCase();
  if (isoCountry === country) return 2;
  if (!isoCountry) return 1;
  if (country === 'tw' && isoCountry === 'hk') return 1;
  if (country === 'hk' && isoCountry === 'tw') return 1;
  return 0;
}

function pickTmdbLogo(payload, locale) {
  const target = parseLocaleTag(locale && locale.language ? `${locale.language}${locale.country ? `-${locale.country}` : ''}` : 'zh');
  const logos = payload && Array.isArray(payload.logos) ? payload.logos : [];
  const matched = logos
    .filter((logo) => {
      const language = String((logo && logo.iso_639_1) || '').toLowerCase();
      return logo && logo.file_path && (language === target.language || language.startsWith(`${target.language}-`));
    })
    .sort((a, b) => {
      const countryDiff = tmdbCountryRank(b, target.country) - tmdbCountryRank(a, target.country);
      if (countryDiff) return countryDiff;
      const score = Number(b.vote_average || 0) - Number(a.vote_average || 0);
      if (score) return score;
      return Number(b.vote_count || 0) - Number(a.vote_count || 0);
    });
  return matched.length > 0
    ? `https://image.tmdb.org/t/p/original${matched[0].file_path}`
    : null;
}

async function fetchTmdbLogo(message, sendResponse) {
  const { mediaType, slug, traktApiKey, language, country } = message;
  if (mediaType !== 'movie' && mediaType !== 'show') {
    sendResponse({ ok: false, error: 'bad media type' });
    return;
  }
  if (typeof slug !== 'string' || !slug) {
    sendResponse({ ok: false, error: 'missing slug' });
    return;
  }
  if (typeof traktApiKey !== 'string' || !traktApiKey) {
    sendResponse({ ok: false, error: 'missing trakt api key' });
    return;
  }
  try {
    const stored = await chrome.storage.local.get(TMDB_SETTINGS_KEYS);
    if (stored && stored.tmdb_logo_enabled === false) {
      sendResponse({ ok: false, code: 'tmdb-logo-disabled' });
      return;
    }
    const tmdbApiKey = stored && typeof stored.tmdb_api_key === 'string'
      ? stored.tmdb_api_key.trim()
      : '';
    if (!tmdbApiKey) {
      sendResponse({ ok: false, code: 'missing-tmdb-key' });
      return;
    }

    const locale = parseLocaleTag(
      stored && typeof stored.tmdb_logo_language === 'string' ? stored.tmdb_logo_language : 'auto',
      language || 'zh',
      country || ''
    );

    const mediaResponse = await traktFetchJson(
      `/${mediaType}s/${encodeURIComponent(slug)}?extended=full`,
      traktApiKey
    );
    if (!mediaResponse.ok) {
      sendResponse({
        ok: false,
        status: mediaResponse.status,
        retryable: mediaResponse.status >= 500,
      });
      return;
    }
    const media = await mediaResponse.json();
    const tmdbId = media && media.ids && media.ids.tmdb;
    if (!tmdbId) {
      sendResponse({ ok: true, logoUrl: null });
      return;
    }

    const kind = mediaType === 'movie' ? 'movie' : 'tv';
    const url = new URL(`https://api.themoviedb.org/3/${kind}/${encodeURIComponent(tmdbId)}/images`);
    url.searchParams.set('include_image_language', `${locale.language},null`);
    const headers = { accept: 'application/json' };
    if (isBearerToken(tmdbApiKey)) headers.authorization = `Bearer ${tmdbApiKey}`;
    else url.searchParams.set('api_key', tmdbApiKey);

    const imagesResponse = await fetch(url.toString(), { headers });
    if (!imagesResponse.ok) {
      sendResponse({
        ok: false,
        status: imagesResponse.status,
        retryable: imagesResponse.status >= 500,
      });
      return;
    }
    sendResponse({ ok: true, logoUrl: pickTmdbLogo(await imagesResponse.json(), locale) });
  } catch (error) {
    sendResponse({ ok: false, error: String(error), retryable: true });
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') return false;
  if (message.type === 'trakt-titles:fetch-tmdb-logo') {
    fetchTmdbLogo(message, sendResponse);
    return true;
  }
  if (message.type !== 'trakt-titles:fetch-translations') return false;

  const { path, apiKey, token } = message;
  // key 由 content script 在页面里捕获/解析后传进来，源码不再内置 Trakt 官方 Client ID。
  if (typeof apiKey !== 'string' || !apiKey) {
    sendResponse({ ok: false, error: 'missing api key' });
    return false;
  }
  if (typeof path !== 'string' || !/^\/(?:shows|movies)\/[^/]+\/(?:translations\/[a-z]{2,3}|seasons\/\d+\/(?:episodes\/\d+\/)?translations\/[a-z]{2,3})$/.test(path)) {
    sendResponse({ ok: false, error: 'bad path' });
    return false;
  }

  const headers = {
    'trakt-api-key': apiKey,
    'trakt-api-version': API_VERSION,
    'accept': 'application/json',
  };
  // 已登录用户的 token 让请求走「每个用户」的限流桶，并可返回用户可见的数据（这里都是公开 GET）。
  if (typeof token === 'string' && token) headers.authorization = `Bearer ${token}`;

  fetch(`https://api.trakt.tv${path}`, { headers })
    .then((res) => {
      if (res.status === 429) {
        sendResponse({
          ok: false,
          status: 429,
          retryAfter: res.headers.get('retry-after'),
        });
        return null;
      }
      if (!res.ok) {
        sendResponse({ ok: false, status: res.status });
        return null;
      }
      return res.json();
    })
    .then((list) => {
      if (list === null || list === undefined) return;
      // 语言和地区的匹配放在 content script，保证扩展与油猴版本共用同一套规则。
      sendResponse({ ok: true, translations: Array.isArray(list) ? list : [] });
    })
    .catch((error) => sendResponse({ ok: false, error: String(error) }));

  // 异步响应
  return true;
});

if (chrome.action && chrome.action.onClicked) {
  chrome.action.onClicked.addListener(() => {
    chrome.runtime.openOptionsPage();
  });
}
