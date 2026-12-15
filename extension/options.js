'use strict';

const STORAGE_KEY = 'tmdb_api_key';
const LOGO_ENABLED_KEY = 'tmdb_logo_enabled';
const LOGO_LANGUAGE_KEY = 'tmdb_logo_language';
const DEFAULT_LOGO_LANGUAGE = 'auto';

const input = document.getElementById('tmdb-key');
const enabledCheckbox = document.getElementById('tmdb-logo-enabled');
const languageSelect = document.getElementById('tmdb-logo-language');
const form = document.getElementById('settings-form');
const status = document.getElementById('status');
const toggle = document.getElementById('toggle-key');
const clear = document.getElementById('clear-key');

function showStatus(message, ok = false) {
  status.textContent = message;
  status.classList.toggle('ok', ok);
}

function syncLanguageDisabled() {
  languageSelect.disabled = !enabledCheckbox.checked;
}

async function saveSettings({ key, enabled, language }) {
  const trimmedKey = typeof key === 'string' ? key.trim() : '';
  const normalizedLanguage = typeof language === 'string' && language.trim()
    ? language.trim()
    : DEFAULT_LOGO_LANGUAGE;
  const payload = {
    [LOGO_ENABLED_KEY]: enabled !== false,
    [LOGO_LANGUAGE_KEY]: normalizedLanguage,
  };
  if (trimmedKey) {
    payload[STORAGE_KEY] = trimmedKey;
    await chrome.storage.local.set(payload);
  } else {
    await chrome.storage.local.set(payload);
    await chrome.storage.local.remove(STORAGE_KEY);
  }
}

async function load() {
  const stored = await chrome.storage.local.get([
    STORAGE_KEY,
    LOGO_ENABLED_KEY,
    LOGO_LANGUAGE_KEY,
  ]);
  const key = stored[STORAGE_KEY];
  const enabled = stored[LOGO_ENABLED_KEY] !== false;
  const language = typeof stored[LOGO_LANGUAGE_KEY] === 'string' && stored[LOGO_LANGUAGE_KEY].trim()
    ? stored[LOGO_LANGUAGE_KEY].trim()
    : DEFAULT_LOGO_LANGUAGE;

  input.value = typeof key === 'string' ? key : '';
  enabledCheckbox.checked = enabled;
  languageSelect.value = [...languageSelect.options].some((opt) => opt.value === language)
    ? language
    : DEFAULT_LOGO_LANGUAGE;
  syncLanguageDisabled();

  if (!enabled) {
    showStatus('已关闭 TMDB Logo 替换（不会使用 Logo 替换标题）。');
  } else if (input.value) {
    showStatus('已配置 TMDB API Key，Logo 替换已启用。', true);
  } else {
    showStatus('尚未配置 TMDB API Key。');
  }
}

enabledCheckbox.addEventListener('change', syncLanguageDisabled);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const key = input.value.trim();
  const enabled = enabledCheckbox.checked;
  const language = languageSelect.value || DEFAULT_LOGO_LANGUAGE;
  await saveSettings({ key, enabled, language });
  input.value = key;
  if (!enabled) {
    showStatus('已保存：已关闭 TMDB Logo 替换。刷新 og.trakt.tv 页面后生效。', true);
  } else if (key) {
    showStatus('已保存。刷新 og.trakt.tv 页面后生效。', true);
  } else {
    showStatus('已保存偏好设置；填写 TMDB API Key 后即可启用 Logo 替换。', true);
  }
});

clear.addEventListener('click', async () => {
  await chrome.storage.local.remove(STORAGE_KEY);
  input.value = '';
  showStatus('已清除 TMDB API Key。');
});

toggle.addEventListener('click', () => {
  const reveal = input.type === 'password';
  input.type = reveal ? 'text' : 'password';
  toggle.dataset.revealed = String(reveal);
  const label = reveal ? '隐藏 API Key' : '显示 API Key';
  toggle.setAttribute('aria-label', label);
  toggle.title = label;
});

load().catch((error) => showStatus(`读取设置失败：${error.message || error}`));
