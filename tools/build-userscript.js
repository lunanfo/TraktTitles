#!/usr/bin/env node
/** Build the Tampermonkey script from the extension title injector. */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const target = path.join(ROOT, 'userscript/TraktTitles.user.js');
const content = read('extension/content.js');
const styles = read('extension/styles.css');
const version = JSON.parse(read('extension/manifest.json')).version;

// Repository hosting the built script. Tampermonkey uses these to offer
// one-click install/update, so they must point at the public repo.
const REPO = 'https://github.com/lunanfo/TraktTitles';
const RAW = 'https://raw.githubusercontent.com/lunanfo/TraktTitles/main/userscript/TraktTitles.user.js';

// Tampermonkey shows the script icon in its dashboard; without @icon the entry
// stays blank. A base64 data URI works offline and needs no hosting. If your
// manager refuses data URIs, swap the line for a hosted PNG, e.g.
//   // @icon      https://raw.githubusercontent.com/lunanfo/TraktTitles/main/extension/icons/trakt-circlemark-128.png
const icon = fs
  .readFileSync(path.join(ROOT, 'extension/icons/trakt-circlemark-48.png'))
  .toString('base64');

const header = `// ==UserScript==
// @name         Trakt Titles
// @namespace    trakt-titles
// @version      ${version}
// @description  Restores missing titles on Trakt poster-only cards.
// @author       lunanfo
// @homepageURL  ${REPO}
// @supportURL   ${REPO}/issues
// @updateURL    ${RAW}
// @downloadURL  ${RAW}
// @icon         data:image/png;base64,${icon}
// @match        https://trakt.tv/*
// @match        https://app.trakt.tv/*
// @match        https://tvtime.trakt.tv/*
// @match        https://og.trakt.tv/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @connect      api.trakt.tv
// @connect      api.themoviedb.org
// @run-at       document-start
// ==/UserScript==`;

// 油猴脚本没有扩展后台，用 GM_xmlhttpRequest 走油猴自己的跨域通道，
// 垫一层和 chrome.runtime.sendMessage 等价的接口，content.js 不必区分两种宿主。
const bridge = `  // 油猴跨域桥接：模拟 chrome.runtime.sendMessage 的语义
  var __gmBridge = (function () {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) return null;
    if (typeof GM_xmlhttpRequest !== 'function') return null;
    function getTmdbKey() {
      try {
        return String(GM_getValue('tmdb_api_key', '') || '').trim();
      } catch (e) {
        return '';
      }
    }
    function isTmdbLogoEnabled() {
      try {
        return GM_getValue('tmdb_logo_enabled', true) !== false;
      } catch (e) {
        return true;
      }
    }
    function getTmdbLogoLanguage() {
      try {
        return String(GM_getValue('tmdb_logo_language', 'auto') || 'auto').trim() || 'auto';
      } catch (e) {
        return 'auto';
      }
    }
    function parseLocaleTag(raw, fallbackLanguage, fallbackCountry) {
      var normalized = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
      if (!normalized || normalized === 'auto') {
        return {
          language: String(fallbackLanguage || 'zh').trim().toLowerCase() || 'zh',
          country: String(fallbackCountry || '').trim().toLowerCase()
        };
      }
      var parts = normalized.split('-').filter(Boolean);
      var language = /^[a-z]{2,3}$/.test(parts[0] || '') ? parts[0] : (fallbackLanguage || 'zh');
      var country = '';
      for (var i = 1; i < parts.length; i++) {
        if (/^[a-z]{2}$/.test(parts[i])) {
          country = parts[i];
          break;
        }
      }
      return { language: language, country: country };
    }
    function tmdbCountryRank(logo, country) {
      if (!country) return 0;
      var isoCountry = String((logo && logo.iso_3166_1) || '').trim().toLowerCase();
      if (isoCountry === country) return 2;
      if (!isoCountry) return 1;
      if ((country === 'tw' && isoCountry === 'hk') || (country === 'hk' && isoCountry === 'tw')) return 1;
      return 0;
    }
    var settingsHost = null;
    function closeTmdbSettingsDialog() {
      if (settingsHost && settingsHost.parentNode) settingsHost.parentNode.removeChild(settingsHost);
      settingsHost = null;
    }
    function openTmdbSettingsDialog() {
      if (settingsHost && settingsHost.isConnected) {
        var openedDialog = settingsHost.shadowRoot.querySelector('.dialog');
        if (openedDialog) openedDialog.focus();
        return;
      }
      if (!document.body) {
        window.addEventListener('DOMContentLoaded', openTmdbSettingsDialog, { once: true });
        return;
      }

      settingsHost = document.createElement('div');
      settingsHost.setAttribute('data-trakt-titles-settings', '');
      settingsHost.style.cssText = 'position:fixed;inset:0;z-index:2147483647;';
      var shadow = settingsHost.attachShadow({ mode: 'open' });
      var settingsCss = [
        ':host{--tt-bg:#eef1ed;--tt-panel:rgba(255,255,255,.96);--tt-text:#17201c;--tt-muted:#5d6962;--tt-line:rgba(23,32,28,.16);--tt-accent:#d63b2f;--tt-accent-strong:#aa281f;--tt-ok:#1b7650;all:initial;color-scheme:light dark;font-family:\"Avenir Next\",\"PingFang SC\",\"Hiragino Sans GB\",sans-serif;}',
        '@media(prefers-color-scheme:dark){:host{--tt-bg:#101713;--tt-panel:rgba(25,34,29,.97);--tt-text:#edf3ee;--tt-muted:#a4b0a8;--tt-line:rgba(237,243,238,.16);--tt-accent:#ef4c3f;--tt-accent-strong:#ff6759;--tt-ok:#71d5a3;}}',
        '*,*::before,*::after{box-sizing:border-box}',
        '.backdrop{position:fixed;inset:0;display:grid;place-items:center;padding:24px;background:radial-gradient(circle at 12% 10%,rgba(214,59,47,.18),transparent 34%),radial-gradient(circle at 88% 84%,rgba(65,135,101,.2),transparent 36%),rgba(5,10,7,.7);backdrop-filter:blur(10px);}',
        '.dialog{width:min(680px,100%);max-height:min(90vh,840px);overflow:auto;padding:clamp(26px,5vw,46px);border:1px solid var(--tt-line);border-radius:26px;color:var(--tt-text);background:var(--tt-panel);box-shadow:0 28px 90px rgba(0,0,0,.42);outline:none;}',
        '.head{display:flex;align-items:flex-start;justify-content:space-between;gap:20px}',
        '.eyebrow{margin:0 0 10px;color:var(--tt-accent);font-size:11px;font-weight:800;letter-spacing:.18em;text-transform:uppercase}',
        'h2{margin:0;font-family:\"Iowan Old Style\",\"Songti SC\",serif;font-size:clamp(32px,6vw,46px);line-height:1;letter-spacing:-.035em}',
        '.close{width:38px;height:38px;border:1px solid var(--tt-line);border-radius:50%;color:var(--tt-muted);background:transparent;font-size:24px;line-height:1;cursor:pointer}',
        '.intro{margin:18px 0 26px;color:var(--tt-muted);font-size:14px;line-height:1.7}',
        'label{display:block;margin:0 0 8px;font-size:13px;font-weight:750;letter-spacing:.03em}',
        '.field{display:flex;gap:10px}',
        'input[type=password],input[type=text],select{width:100%;min-width:0;height:46px;padding:0 14px;border:1px solid var(--tt-line);border-radius:11px;outline:none;color:var(--tt-text);background:color-mix(in srgb,var(--tt-panel),transparent 12%);font:500 14px/1 \"SFMono-Regular\",Consolas,monospace}',
        'input[type=password]:focus,input[type=text]:focus,select:focus{border-color:var(--tt-accent);box-shadow:0 0 0 4px color-mix(in srgb,var(--tt-accent),transparent 82%)}',
        'button{min-height:42px;padding:0 16px;border:1px solid var(--tt-line);border-radius:11px;color:var(--tt-text);background:transparent;font:750 13px/1 \"Avenir Next\",\"PingFang SC\",sans-serif;cursor:pointer}',
        'button:hover{border-color:var(--tt-accent)}',
        '.icon-button{display:grid;flex:0 0 46px;place-items:center;width:46px;padding:0}',
        '.eye-icon{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}',
        '.eye-icon .eye-slash{display:none}',
        '.icon-button[data-revealed=\"true\"] .eye-slash{display:block}',
        '.primary{border-color:var(--tt-accent);color:#fff;background:var(--tt-accent)}',
        '.primary:hover{background:var(--tt-accent-strong)}',
        '.toggle-row{display:flex;align-items:flex-start;gap:11px;margin:22px 0;padding:15px 16px;border:1px solid var(--tt-line);border-radius:14px;cursor:pointer}',
        '.toggle-row input{width:18px;height:18px;margin:1px 0 0;accent-color:var(--tt-accent)}',
        '.toggle-title{display:block;margin:0;font-size:14px}',
        '.toggle-desc{display:block;margin-top:4px;color:var(--tt-muted);font-size:12px;font-weight:500;line-height:1.55}',
        '.language{margin-top:20px}',
        '.actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:22px}',
        '.status{min-height:20px;margin:16px 0 0;color:var(--tt-muted);font-size:13px;line-height:1.5}',
        '.status.ok{color:var(--tt-ok)}',
        'select:disabled{opacity:.5;cursor:not-allowed}',
        '@media(max-width:540px){.actions button{width:100%}}'
      ].join('');
      var settingsHtml = [
        '<div class="backdrop">',
        '<section class="dialog" role="dialog" aria-modal="true" aria-labelledby="trakt-titles-settings-title" tabindex="-1">',
        '<div class="head"><div><p class="eyebrow">Trakt Titles / Tampermonkey</p><h2 id="trakt-titles-settings-title">TMDB Logo 设置</h2></div>',
        '<button class="close" type="button" data-close aria-label="关闭">×</button></div>',
        '<p class="intro">API Key 与偏好只保存在 Tampermonkey 的本地存储中，不会写入脚本，也不会发送到 Trakt 页面。</p>',
        '<form>',
        '<label for="trakt-titles-tmdb-key">TMDB v3 API Key 或 v4 Read Access Token</label>',
        '<div class="field"><input id="trakt-titles-tmdb-key" type="password" autocomplete="off" spellcheck="false" placeholder="粘贴 API Key 或 Read Access Token">',
        '<button id="trakt-titles-key-toggle" class="icon-button" type="button" data-revealed="false" aria-label="显示 API Key" title="显示 API Key">',
        '<svg class="eye-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.75 12s3.35-6 9.25-6 9.25 6 9.25 6-3.35 6-9.25 6-9.25-6-9.25-6Z"></path><circle cx="12" cy="12" r="2.75"></circle><path class="eye-slash" d="M4 4l16 16"></path></svg>',
        '</button></div>',
        '<label class="toggle-row" for="trakt-titles-enabled"><input id="trakt-titles-enabled" type="checkbox">',
        '<span><span class="toggle-title">启用 TMDB Logo 替换</span><span class="toggle-desc">关闭后即使配置了 Key，也会继续显示文字标题和原站 Logo。</span></span></label>',
        '<div class="language"><label for="trakt-titles-language">Logo 语言</label><select id="trakt-titles-language">',
        '<option value="auto">跟随当前语言（默认）</option>',
        '<option value="zh-CN">简体中文（zh-CN）</option>',
        '<option value="zh-TW">繁體中文（zh-TW）</option>',
        '<option value="zh">中文不限地区（zh）</option>',
        '<option value="en">English（en）</option>',
        '<option value="ja">日本語（ja）</option>',
        '<option value="ko">한국어（ko）</option>',
        '<option value="fr">Français（fr）</option>',
        '<option value="de">Deutsch（de）</option>',
        '<option value="es">Español（es）</option>',
        '<option value="pt">Português（pt）</option>',
        '<option value="it">Italiano（it）</option>',
        '<option value="ru">Русский（ru）</option>',
        '</select></div>',
        '<div class="actions"><button class="primary" type="submit">保存并应用</button><button id="trakt-titles-clear-key" type="button">清除 Key</button></div>',
        '<p class="status" role="status"></p>',
        '</form></section></div>'
      ].join('');
      shadow.innerHTML = '<style>' + settingsCss + '</style>' + settingsHtml;

      var keyInput = shadow.getElementById('trakt-titles-tmdb-key');
      var enabledInput = shadow.getElementById('trakt-titles-enabled');
      var languageSelect = shadow.getElementById('trakt-titles-language');
      var statusNode = shadow.querySelector('.status');
      var form = shadow.querySelector('form');
      var keyToggle = shadow.getElementById('trakt-titles-key-toggle');
      var clearButton = shadow.getElementById('trakt-titles-clear-key');
      var dialog = shadow.querySelector('.dialog');

      function setStatus(message, ok) {
        statusNode.textContent = message;
        statusNode.classList.toggle('ok', !!ok);
      }
      function syncLanguageDisabled() {
        languageSelect.disabled = !enabledInput.checked;
      }

      keyInput.value = getTmdbKey();
      enabledInput.checked = isTmdbLogoEnabled();
      var savedLanguage = getTmdbLogoLanguage();
      languageSelect.value = Array.prototype.some.call(
        languageSelect.options,
        function (option) { return option.value === savedLanguage; }
      ) ? savedLanguage : 'auto';
      syncLanguageDisabled();
      if (!enabledInput.checked) setStatus('TMDB Logo 替换当前已关闭。', false);
      else if (keyInput.value) setStatus('已配置 TMDB API Key，Logo 替换已启用。', true);
      else setStatus('尚未配置 TMDB API Key。', false);

      enabledInput.addEventListener('change', syncLanguageDisabled);
      keyToggle.addEventListener('click', function () {
        var reveal = keyInput.type === 'password';
        keyInput.type = reveal ? 'text' : 'password';
        keyToggle.setAttribute('data-revealed', reveal ? 'true' : 'false');
        var label = reveal ? '隐藏 API Key' : '显示 API Key';
        keyToggle.setAttribute('aria-label', label);
        keyToggle.title = label;
      });
      clearButton.addEventListener('click', function () {
        keyInput.value = '';
        setStatus('API Key 已清空，点击“保存并应用”生效。', false);
      });
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        GM_setValue('tmdb_api_key', String(keyInput.value || '').trim());
        GM_setValue('tmdb_logo_enabled', !!enabledInput.checked);
        GM_setValue('tmdb_logo_language', String(languageSelect.value || 'auto').trim() || 'auto');
        setStatus('已保存，正在刷新页面…', true);
        window.setTimeout(function () { window.location.reload(); }, 350);
      });
      shadow.querySelectorAll('[data-close]').forEach(function (button) {
        button.addEventListener('click', closeTmdbSettingsDialog);
      });
      shadow.querySelector('.backdrop').addEventListener('click', function (event) {
        if (event.target === event.currentTarget) closeTmdbSettingsDialog();
      });
      shadow.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') closeTmdbSettingsDialog();
      });

      document.body.appendChild(settingsHost);
      dialog.focus();
    }
    if (typeof GM_registerMenuCommand === 'function') {
      GM_registerMenuCommand('TMDB Logo 设置…', openTmdbSettingsDialog);
      GM_registerMenuCommand(
        'TMDB Logo 替换：' + (isTmdbLogoEnabled() ? '已开启（点击关闭）' : '已关闭（点击开启）'),
        function () {
          GM_setValue('tmdb_logo_enabled', !isTmdbLogoEnabled());
          window.location.reload();
        }
      );
      GM_registerMenuCommand('清除 TMDB API Key', function () {
        GM_setValue('tmdb_api_key', '');
        window.location.reload();
      });
    }
    return function (message, callback) {
      if (!message) return false;
      function requestJson(url, headers, done) {
        GM_xmlhttpRequest({
          method: 'GET',
          url: url,
          headers: headers,
          onload: function (res) {
            if (res.status < 200 || res.status >= 300) {
              done(res.status, null);
              return;
            }
            try {
              done(res.status, JSON.parse(res.responseText));
            } catch (e) {
              done(res.status, null);
            }
          },
          onerror: function () { done(0, null); },
          ontimeout: function () { done(0, null); }
        });
      }
      if (message.type === 'trakt-titles:fetch-tmdb-logo') {
        if (message.mediaType !== 'movie' && message.mediaType !== 'show') {
          callback({ ok: false, error: 'bad media type' });
          return false;
        }
        if (typeof message.slug !== 'string' || !message.slug) {
          callback({ ok: false, error: 'missing slug' });
          return false;
        }
        if (!isTmdbLogoEnabled()) {
          callback({ ok: false, code: 'tmdb-logo-disabled' });
          return false;
        }
        var apiKey = getTmdbKey();
        if (!apiKey) {
          callback({ ok: false, code: 'missing-tmdb-key' });
          return false;
        }
        var targetLocale = parseLocaleTag(
          getTmdbLogoLanguage(),
          message.language || 'zh',
          message.country || ''
        );
        requestJson(
          'https://api.trakt.tv/' + message.mediaType + 's/'
            + encodeURIComponent(message.slug) + '?extended=full',
          {
            'trakt-api-key': message.traktApiKey,
            'trakt-api-version': '2',
            accept: 'application/json'
          },
          function (status, media) {
            if (!media) {
              callback({ ok: false, status: status, retryable: status >= 500 || !status });
              return;
            }
            var tmdbId = media.ids && media.ids.tmdb;
            if (!tmdbId) {
              callback({ ok: true, logoUrl: null });
              return;
            }
            var kind = message.mediaType === 'movie' ? 'movie' : 'tv';
            var url = 'https://api.themoviedb.org/3/' + kind + '/' + encodeURIComponent(tmdbId)
              + '/images?include_image_language=' + encodeURIComponent(targetLocale.language + ',null');
            var headers = { accept: 'application/json' };
            if (/^eyJ[A-Za-z0-9_-]*\\.[A-Za-z0-9_-]+\\./.test(apiKey)) {
              headers.authorization = 'Bearer ' + apiKey;
            } else {
              url += '&api_key=' + encodeURIComponent(apiKey);
            }
            requestJson(url, headers, function (tmdbStatus, images) {
              if (!images) {
                callback({
                  ok: false,
                  status: tmdbStatus,
                  retryable: tmdbStatus >= 500 || !tmdbStatus
                });
                return;
              }
              var logos = Array.isArray(images.logos) ? images.logos : [];
              var matched = logos.filter(function (logo) {
                var language = String((logo && logo.iso_639_1) || '').toLowerCase();
                return logo && logo.file_path
                  && (language === targetLocale.language || language.indexOf(targetLocale.language + '-') === 0);
              }).sort(function (a, b) {
                var countryDiff = tmdbCountryRank(b, targetLocale.country) - tmdbCountryRank(a, targetLocale.country);
                if (countryDiff) return countryDiff;
                return Number(b.vote_average || 0) - Number(a.vote_average || 0)
                  || Number(b.vote_count || 0) - Number(a.vote_count || 0);
              });
              callback({
                ok: true,
                logoUrl: matched.length > 0
                  ? 'https://image.tmdb.org/t/p/original' + matched[0].file_path
                  : null
              });
            });
          }
        );
        return true;
      }
      if (message.type !== 'trakt-titles:fetch-translations') return false;
      if (!/^\\/(?:shows|movies)\\/[^/]+\\/(?:translations\\/[a-z]{2,3}|seasons\\/\\d+\\/(?:episodes\\/\\d+\\/)?translations\\/[a-z]{2,3})$/.test(message.path)) {
        callback({ ok: false, error: 'bad path' });
        return false;
      }
      var headers = {
        'trakt-api-key': message.apiKey,
        'trakt-api-version': '2',
        'accept': 'application/json'
      };
      if (message.token) headers.authorization = 'Bearer ' + message.token;
      GM_xmlhttpRequest({
        method: 'GET',
        url: 'https://api.trakt.tv' + message.path,
        headers: headers,
        onload: function (res) {
          if (res.status === 429) {
            var retryMatch = String(res.responseHeaders || '').match(/^retry-after:\\s*([^\\r\\n]+)/im);
            callback({
              ok: false,
              status: 429,
              retryAfter: retryMatch ? retryMatch[1].trim() : ''
            });
            return;
          }
          if (res.status < 200 || res.status >= 300) {
            callback({ ok: false, status: res.status });
            return;
          }
          try {
            var list = JSON.parse(res.responseText);
            callback({ ok: true, translations: Array.isArray(list) ? list : [] });
          } catch (e) {
            callback({ ok: false });
          }
        },
        onerror: function () { callback({ ok: false }); },
        ontimeout: function () { callback({ ok: false }); }
      });
      return true;
    };
  })();`;

const escapedCss = styles.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
const output = `${header}
(function () {
  'use strict';

  const style = document.createElement('style');
  style.textContent = \`${escapedCss}\`;
  (document.head || document.documentElement).appendChild(style);

${bridge}
${content}
})();
`;

fs.writeFileSync(target, output);
console.log(`wrote ${path.relative(ROOT, target)} (${output.length} bytes, v${version})`);
