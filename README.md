# Trakt Titles

[![Version](https://img.shields.io/badge/version-1.4.8-blue?style=flat-square)](https://github.com/lunanfo/TraktTitles)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)
[![Install Tampermonkey](https://img.shields.io/badge/Install-Tampermonkey-red?style=flat-square&logo=tampermonkey)](https://github.com/lunanfo/TraktTitles/raw/main/userscript/TraktTitles.user.js)

为 Trakt 全系列网页端补全缺失剧名并提供官方多语言本地化的浏览器扩展 / Tampermonkey 用户脚本。

---

## ✨ 功能特性

Trakt 网页端在部分视图下仅展示海报而隐藏剧名，且部分页面及子站点仅显示英文名称。**Trakt Titles** 在保持原有界面风格的前提下，提供以下增强体验：

| 支持站点 | 覆盖场景 | 主要增强 |
| --- | --- | --- |
| **[app.trakt.tv](https://app.trakt.tv)** | 首页、推荐、日历、列表、搜索、智能列表、发现页、正在播放浮层 | 补全纯海报卡片缺失的剧名；对齐海报底部浮层徽标（如「新」）；为智能列表、搜索页、发现页与正在播放浮层补全中文剧名及单集标题 |
| **[tvtime.trakt.tv](https://tvtime.trakt.tv)** | 剧集/电影待看清单与观看历史、即将播出侧栏与日历、发现页焦点位与搜索、个人资料（最近观看/动态/进度）、剧集详情分集列表 | 自动跟随 Trakt 账号语言设置，本地化剧名、单集名与卡片简介，并保留英文原名副行或悬停提示；支持视口优先队列、限流退避与会话缓存 |
| **[og.trakt.tv](https://og.trakt.tv)** | 榜单、发现页、详情页、季集列表、Dashboard（日程 / Up Next / Watching Now）、个人主页 Stats、观看历史、观看进度 | 全站剧名、电影名、单集名、简介与宣传语简体中文化；详情页与焦点位双语展示，普通卡片悬停显示英文原名 |

### 核心特点

- **官方译名，简繁分离**：所有本地化名称均来自 Trakt 官方译名库。简体中文环境下无对应简体译名时保留英文原名，不以繁体译名混排补位。
- **原生视觉融合**：沿用 Trakt 原生排版与明暗主题样式；宽版卡片与详情页呈现双语排版，竖版海报卡片采用紧凑单行展示，避免挤压年份与集数信息。
- **轻量流畅**：优先复用页面已有本地化文本，结合会话级缓存避免重复加载，不干扰原有交互。

---

## 🚀 安装指南

> [!NOTE]
> 浏览器扩展与油猴脚本功能完全一致，任选其一安装即可，无需重复启用。

### 方式一：Tampermonkey / Violentmonkey 油猴脚本（推荐）

支持自动检测并推送版本更新，适合大多数用户：

1. 安装 **[Tampermonkey](https://www.tampermonkey.net/)** 或 **[Violentmonkey](https://violentmonkey.github.io/)** 浏览器扩展。
2. 点击下方按钮一键安装或更新：

   [![Install](https://img.shields.io/badge/Install-Tampermonkey-red?style=flat-square&logo=tampermonkey)](https://github.com/lunanfo/TraktTitles/raw/main/userscript/TraktTitles.user.js)

> [!TIP]
> 如遇 GitHub 直链访问较慢，可使用 CDN 镜像链接安装：[jsDelivr 直链](https://fastly.jsdelivr.net/gh/lunanfo/TraktTitles@main/userscript/TraktTitles.user.js)。

<details>
<summary>手动导入脚本（备选）</summary>

1. 点击浏览器工具栏的 Tampermonkey 图标，选择 **「添加新脚本」**。
2. 复制本仓库 [`userscript/TraktTitles.user.js`](userscript/TraktTitles.user.js) 的全部内容，覆盖编辑器并保存。

</details>

### 方式二：浏览器扩展程序（Chrome / Edge / Brave / Arc）

适合偏好独立扩展管理、不安装脚本管理器的用户：

1. **获取代码**：下载最新 [Release](https://github.com/lunanfo/TraktTitles/releases) 压缩包并解压，或克隆本仓库：
   ```bash
   git clone https://github.com/lunanfo/TraktTitles.git
   ```
2. **打开扩展管理页**：
   - Chrome / Brave / Arc：访问 `chrome://extensions/`
   - Edge：访问 `edge://extensions/`
3. 开启页面右上角的 **「开发者模式」**。
4. 点击 **「加载已解压的扩展程序」**，选择项目根目录下的 `extension/` 文件夹。
5. 打开或刷新 [app.trakt.tv](https://app.trakt.tv)、[tvtime.trakt.tv](https://tvtime.trakt.tv) 或 [og.trakt.tv](https://og.trakt.tv) 即可生效。

---

## 📁 项目结构

```text
TraktTitles/
├── extension/              # 浏览器扩展源码（Manifest V3）
│   ├── manifest.json       # 扩展清单与权限配置
│   ├── content.js          # 核心 DOM 扫描与标题本地化逻辑
│   ├── styles.css          # 标题与双语副行样式
│   ├── bridge.js           # 页面与扩展后台通信桥接
│   ├── background.js       # 扩展后台服务（Service Worker）
│   ├── options.html        # TMDB API Key 设置页
│   ├── options.js          # 设置页交互逻辑
│   └── icons/              # 扩展图标资源
├── userscript/             # 自动构建生成的油猴脚本产物
│   └── TraktTitles.user.js
├── tools/                  # 构建脚本
│   └── build-userscript.js
└── tests/                  # 自动化测试（基于 JSDOM）
    ├── injection.test.js
    ├── bridge.test.js
    ├── background.test.js
    └── userscript-settings.test.js
```

---

## 🛠️ 开发与测试

本地修改、构建与测试需要安装 **Node.js**（建议使用 LTS 版本）：

```bash
# 安装测试依赖
npm install

# 构建油猴脚本（userscript/TraktTitles.user.js）
npm run build

# 运行完整测试套件（覆盖扩展、油猴脚本与后台桥接）
npm test
```

> [!IMPORTANT]
> `userscript/TraktTitles.user.js` 为构建产物，请勿直接手动编辑。所有功能与样式改动请在 `extension/` 目录下完成，并执行 `npm run build` 同步生成。

### 实验功能：TMDB 中文 Logo

脚本会先通过 Trakt ID 找到对应的 TMDB ID，再按所选语言请求 TMDB 图片接口中的 Logo。榜单、Discover 轮播和详情页无论是英文 Logo 还是普通文字标题，找到匹配 Logo 时都会替换显示；没有匹配 Logo、命中失败或未配置 API Key 时，继续显示中文文字标题。

浏览器扩展：打开 `chrome://extensions/`，在 Trakt Titles 下点击「扩展程序选项」，填入 TMDB v3 API Key 或 v4 Read Access Token。也可以直接点击扩展工具栏图标。

油猴脚本：在 Trakt 页面的 Tampermonkey 菜单中选择「TMDB Logo 设置…」，可在弹窗内填写 API Key、启用或关闭 Logo 替换，并选择 Logo 语言；保存后脚本会自动刷新。

扩展使用 `chrome.storage.local`，油猴脚本使用 `GM_setValue`。两种方式都不会把 Key 硬编码进脚本，也不会把 Key 发送到 Trakt 页面。请勿提交或公开分享 API Key。

---

## 📄 开源协议

本项目基于 [MIT License](LICENSE) 开源。
