const assert = require('assert');
const fs = require('fs');
const path = require('path');

const source = fs.readFileSync(
  path.join(__dirname, '..', 'userscript', 'TraktTitles.user.js'),
  'utf8'
);
const optionsHtml = fs.readFileSync(
  path.join(__dirname, '..', 'extension', 'options.html'),
  'utf8'
);
const optionsJs = fs.readFileSync(
  path.join(__dirname, '..', 'extension', 'options.js'),
  'utf8'
);

assert.match(source, /GM_registerMenuCommand\('TMDB Logo 设置…'/);
assert.match(source, /id="trakt-titles-enabled"[^>]*type="checkbox"/);
assert.match(source, /id="trakt-titles-language"/);
assert.match(source, /id="trakt-titles-key-toggle"[^>]*class="icon-button"/);
assert.match(source, /class="eye-icon"/);
assert.match(source, /aria-label="显示 API Key"/);
assert.match(source, /<option value="zh-CN">/);
assert.match(source, /<option value="zh-TW">/);
assert.match(source, /GM_setValue\('tmdb_api_key'/);
assert.match(source, /GM_setValue\('tmdb_logo_enabled'/);
assert.match(source, /GM_setValue\('tmdb_logo_language'/);
assert.match(source, /keyToggle\.setAttribute\('data-revealed'/);
assert.doesNotMatch(source, /window\.prompt\('请输入 TMDB API Key/);

assert.match(optionsHtml, /id="toggle-key"[^>]*class="icon-button"/);
assert.match(optionsHtml, /class="eye-icon"/);
assert.match(optionsHtml, /aria-label="显示 API Key"/);
assert.match(optionsJs, /toggle\.dataset\.revealed = String\(reveal\)/);

console.log('[userscript-settings] RESULT: ALL PASS');
