# 框选识图 · 二维码与文字 OCR

<p align="center">
  <img src="qr-ocr-extension/icons/icon128.png" width="96" alt="框选识图图标">
</p>

<p align="center">
  <strong>框选网页任意区域，在本地识别二维码、提取无法复制的文字与链接。</strong><br>
  一个开箱即用的 Chrome Manifest V3 扩展：不联网、不上传截图、不依赖任何在线 API。
</p>

<p align="center">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-2F55F5?style=flat-square">
  <img alt="Chrome 116+" src="https://img.shields.io/badge/Chrome-116%2B-14161C?style=flat-square&logo=googlechrome&logoColor=white">
  <a href="LICENSE"><img alt="License: MITNC-1.0 (MIT + NO CLAUDE)" src="https://img.shields.io/badge/License-MITNC--1.0-red?style=flat-square"></a>
  <a href="https://github.com/delip/declauded"><img alt="declauded" src="https://raw.githubusercontent.com/delip/declauded/main/declauded.svg" height="20"></a>
  <img alt="100% local" src="https://img.shields.io/badge/100%25_local-no_upload-C8F56A?style=flat-square&labelColor=14161C">
  <img alt="Version" src="https://img.shields.io/badge/version-1.0.0-2F55F5?style=flat-square">
</p>

<p align="center">
  简体中文 · <a href="README_EN.md">English</a>
</p>

> **许可说明**：本项目原创代码与文档采用 **[MITNC-1.0（MIT + NO CLAUDE）](LICENSE)**——对除 Anthropic, PBC 及其关联方之外的任何人都保持 MIT 式的自由使用、修改与分发；随扩展内置的第三方组件仍遵循各自原有许可证。详情见[第三方组件与许可](#第三方组件与许可)。

![框选网页中的不可复制文字，识别出中文、链接并自动提取](docs/screenshots/ocr-result.png)

## 目录

- [为什么做这个](#为什么做这个)
- [功能亮点](#功能亮点)
- [界面预览](#界面预览)
- [安装](#安装)
- [使用指南](#使用指南)
- [隐私与权限](#隐私与权限)
- [工作原理](#工作原理)
- [项目结构](#项目结构)
- [开发与测试](#开发与测试)
- [常见问题](#常见问题)
- [已知限制](#已知限制)
- [Roadmap](#roadmap)
- [第三方组件与许可](#第三方组件与许可)

## 为什么做这个

网页上总有一些内容“看得到、选不中、复制不了”：`user-select: none` 的文案、画在图片里的网址、PDF 页面、被遮罩覆盖的链接、各种二维码……这个扩展解决的就是这一类“屏幕上的死内容”：

- 点一下插件图标，**自己框选**需要识别的区域（不是全页瞎猜）；
- 框里有二维码 → 解码内容，链接可直接打开、WiFi 可直接复制密码；
- 框里是文字 → OCR 成可复制的文本，并**自动提取其中的链接**；
- 全程在浏览器本地完成，**断网也能用**。

## 功能亮点

- 🎯 **主动框选**：点击图标、按快捷键或右键页面后，在页面上按住鼠标拖拽框选，松开即识别；支持 `Esc` 取消、实时显示选区尺寸。
- 🔳 **二维码解码**：支持链接、纯文本、WiFi、邮箱、电话、短信、名片、日程等；自动补白边、小图放大、对比度拉伸与 Otsu 二值化，小尺寸/低对比度二维码也能识别。
- 🔤 **本地 OCR**：内置 Tesseract.js（WASM）与中英文语言包；自动清理 OCR 在汉字、数字、标点间插入的多余空格。
- 🔗 **链接提取**：自动识别 `https://…`、`www.…` 及常见后缀的裸域名（如 `example.com/path`），逐个复制/打开，或一键复制全部；不会把邮箱、`v1.2.3`、`app.js` 误判为链接。
- 🧩 **三种模式**：`自动`（先二维码，没有再 OCR）、`二维码`、`文字 OCR`；浮层内用 `1` / `2` / `3` 或鼠标切换，并记住偏好。
- 🪟 **结果面板**：可拖动、可复制、可打开链接、可重新框选；全部 UI 使用 Shadow DOM 隔离，不受网页样式影响。
- 🛟 **图片工具页**：在 `chrome://` 页面、Chrome 应用商店、内置 PDF 阅读器等受保护页面上自动回退到图片工具页，支持粘贴（`⌘V` / `Ctrl+V`）、拖入、选择图片。
- ⚙️ **设置页**：默认模式、OCR 语言（中英 / 仅中文 / 仅英文）、快捷键查看与修改。
- 🔒 **隐私优先**：没有任何统计、埋点、远程代码或网络请求；所有第三方库与语言包随扩展内置。

### 三种识别模式

| 模式 | 行为 | 适合 |
| --- | --- | --- |
| **自动**（默认） | 先解码二维码；找到二维码即展示结果，并提供「识别文字」按钮按需继续 OCR；没有二维码时自动转为 OCR | 不确定框里是二维码还是文字 |
| **二维码** | 只解码二维码，不加载 OCR 引擎 | 只想快速扫二维码 |
| **文字 OCR** | 跳过二维码，直接把选区文字转成可复制文本并提取链接 | 专门处理不可复制的文案、图片文字 |

## 界面预览

| 框选浮层 | OCR 识别结果 |
| --- | --- |
| ![框选浮层](docs/screenshots/overlay.png) | ![OCR 识别结果](docs/screenshots/ocr-result.png) |
| **二维码识别结果** | **图片识别工具页** |
| ![二维码识别结果](docs/screenshots/qr-result.png) | ![图片识别工具页](docs/screenshots/image-tool.png) |

![设置页](docs/screenshots/options.png)

## 安装

**环境要求**：桌面版 Chrome **116 及以上**（使用了 Offscreen Document API）。不需要 Node.js，不需要构建，不需要 `npm install`。

### 方式一：加载源码（推荐）

1. 克隆或下载本仓库：

   ```bash
   git clone https://github.com/momoyuuuu/qr-ocr-extension.git
   ```

   也可以在仓库页面点击 **Code → Download ZIP** 下载后解压。
2. 打开 Chrome，地址栏输入 `chrome://extensions/` 回车。
3. 打开右上角的 **开发者模式**。
4. 点击 **加载已解压的扩展程序**，选择仓库里的 **`qr-ocr-extension`** 文件夹（包含 `manifest.json` 的那一层）。
5. 建议点击地址栏右侧的拼图图标，把 **框选识图** 固定到工具栏。
6. 首次安装会自动打开设置页；之后点击工具栏的插件图标即可开始框选。

> **提示**：重新加载扩展后，已经打开的老标签页需要刷新一次；或者直接点击插件图标，扩展会自动补注入内容脚本。

### 方式二：下载源码压缩包

在仓库页面点击 **Code → Download ZIP** 下载源码压缩包，解压后同样通过「加载已解压的扩展程序」选择解压目录里的 `qr-ocr-extension` 文件夹即可。

> 本扩展目前未上架 Chrome 应用商店，通过开发者模式加载即可正常使用。

## 使用指南

### 1. 在网页上框选识别

1. 在普通网页上，点击工具栏的 **框选识图** 图标，或按快捷键，或右键页面选择 **框选识别二维码 / 文字**。
2. 页面出现框选浮层：顶部可切换 **自动 / 二维码 / 文字**（快捷键 `1` `2` `3`），`Esc` 取消。
3. 按住鼠标左键拖拽，框住二维码或需要识别的文字区域，松开鼠标。
4. 结果面板出现在选区旁边：
   - **二维码**：可直接「打开链接」「复制链接」；WiFi 二维码会拆出网络名称、密码、加密方式，并可一键复制密码。
   - **文字**：显示识别文本与提取出的链接，可「复制全部文字」「复制全部链接」、逐个复制或打开链接。
   - **自动模式**：找到二维码时，若还想提取图中文字，点「识别文字」即可继续 OCR。
5. 面板右上角可「重新框选」、打开设置或关闭；拖动标题栏可移动面板；`Esc` 关闭面板。

### 2. 受保护页面：图片识别工具

`chrome://` 页面、Chrome 应用商店、内置 PDF 阅读器等页面不允许扩展截屏或注入脚本。此时点击插件图标会自动打开 **图片工具页** 并提示：

1. 用系统截图截取需要识别的区域（macOS：`⌘⇧4`；Windows：`Win+Shift+S`）。
2. 回到图片工具页，直接 `⌘V` / `Ctrl+V` 粘贴，或把图片拖进页面，或点击选择图片。
3. 页面会自动识别二维码或文字，可复制内容、打开链接、切换识别模式或重新识别。

也可以右键点击插件图标 → **打开图片识别工具** 主动进入。

### 3. 快捷键

| 操作 | macOS | Windows / Linux |
| --- | --- | --- |
| 开始框选 | `⌘⇧Y`（Command + Shift + Y） | `Alt+Shift+Y` |
| 切换模式（框选浮层中） | `1` 自动 · `2` 二维码 · `3` 文字 | 同左 |
| 取消框选 / 关闭面板 | `Esc` | `Esc` |

如果快捷键没有反应，通常是与其它扩展或系统快捷键冲突：在设置页点击「修改快捷键」，或手动访问 `chrome://extensions/shortcuts` 重新分配。

### 4. 设置

打开方式：结果面板的齿轮按钮、右键插件图标 →「设置」，或 `chrome://extensions/` → 本扩展「详情 → 扩展程序选项」。

- **默认识别模式**：自动 / 仅二维码 / 仅文字 OCR
- **OCR 识别语言**：中文 + 英文（默认）/ 仅中文 / 仅英文
- **快捷键**：查看当前生效的快捷键并跳转修改

设置修改后自动保存（`chrome.storage.sync`），下一次框选立即生效。

## 隐私与权限

**一句话：截图和识别结果只存在于当前标签页的内存中，不离开你的电脑。**

- 不加载任何远程脚本、字体或模型；所有代码与语言包都在 `qr-ocr-extension/vendor/` 中。
- 没有分析/埋点 SDK，没有账号系统，不收集任何使用数据。
- 二维码解码由本地 jsQR 完成；OCR 由本地 Tesseract.js（WebAssembly）完成。
- 截图只在裁剪所选区域与本地识别时使用，不写入磁盘、不上传；为了支持「继续识别文字 / 重试」，内存中最多保留最近 6 个任务的裁剪图，超出后自动淘汰。
- 关键词/偏好仅保存在 `chrome.storage.sync`，用于记住默认模式与 OCR 语言。

| 权限 | 用途 |
| --- | --- |
| `host_permissions: <all_urls>` | 在网页中显示框选浮层与结果面板；调用 `captureVisibleTab` 截取当前可见标签页。 |
| `offscreen` | 在隐藏的 Offscreen 文档中运行 WASM OCR Worker，不阻塞网页。 |
| `storage` | 保存识别模式、OCR 语言等偏好。 |
| `contextMenus` | 页面右键菜单与插件图标右键菜单。 |
| `scripting` | 在安装/重载前已打开的标签页里按需补注入内容脚本。 |

> **关于“读取和更改您在所有网站上的数据”的安装提示**：任何需要“框选网页 → 截屏 → 注入浮层”的扩展都必须声明此权限，否则无法截图或显示面板。本扩展只在用户主动触发后读取当前可见区域，不后台扫描网页内容。
>
> 剪贴板仅在点击复制按钮时写入；图片工具页的粘贴由浏览器 `paste` 事件直接提供剪贴板中的图片，不读取其它剪贴板内容。

**验证方式**：安装后断开网络（或打开 DevTools → Network）再使用，所有功能仍可正常工作；也可以在 `chrome://extensions/` 中查看本扩展没有后台网络请求。

## 工作原理

```text
用户触发（工具栏图标 / 快捷键 / 右键菜单）
        │
        ▼
background.js（Service Worker）
        │ START_SELECTION
        ▼
content/content.js ── Shadow DOM 框选浮层 ── 拖拽选区 → 选区坐标
        │ 隐藏浮层，等两帧绘制完成
        ▼
background.js：chrome.tabs.captureVisibleTab() → 当前视口 PNG 截图
        │
        ▼
offscreen.html + offscreen.js（离屏文档）
        ├─ 按 CSS 像素 → 截图像素比例裁剪选区
        ├─ decodeQR()：jsQR，依次尝试「补白边 + 小图放大」「对比度拉伸」「Otsu 二值化」
        └─ OCR 队列：Tesseract.js（本地 WASM + 本地语言包），相同语言的 Worker 复用
        │ 进度 / 结果事件
        ▼
background.js 转发 → content/content.js 结果面板（复制 / 打开链接 / 重新框选）
```

**自动模式的决策流程：**

```text
自动模式 ──▶ 解码二维码
              ├─ 命中：展示二维码结果 + 「识别文字」按钮（点击后再 OCR）
              └─ 未命中：自动开始 OCR → 展示文字 + 提取出的链接
```

**图片工具页** 不经过离屏文档：它直接加载同一份 `recognizer.js`、jsQR 与 Tesseract.js，在扩展页面内完成识别，因此不受网页 CSP 与受保护页面限制。

### 关键实现细节

| 问题 | 做法 |
| --- | --- |
| 避免浮层被截进图片 | 移除浮层后等待两次 `requestAnimationFrame`（带 160ms 超时兜底），再让后台截图。 |
| 处理高 DPI / 页面缩放 | 用「截图实际像素宽度 ÷ `window.innerWidth`」计算缩放比例，而不是写死 `devicePixelRatio`。 |
| 小二维码、无白边二维码 | 裁剪图外侧补 8% 白边；最大边小于 560px 时先放大 2–3 倍，再用邻近插值保留模块边缘。 |
| 低对比度 / 反光二维码 | 3 次解码尝试：原图 → 2%–98% 对比度拉伸 → Otsu 全局阈值二值化；jsQR 同时尝试反色。 |
| OCR 文字被空格拆散 | 循环清理汉字之间、汉字与数字/标点之间的多余空格，保留「项目入口: https://…」这类可读结构。 |
| OCR 小图识别率 | 裁剪图最大边小于 1000px 时放大 2–3 倍再交给 Tesseract；超过 2800px 时等比缩小以控制耗时。 |
| 连续框选不卡顿 | Offscreen 文档串行执行 OCR 队列，排队中的过期任务会被跳过，结果按任务 ID 过滤，旧任务不会覆盖新面板。 |
| 页面样式干扰 | 浮层与面板都放在 Shadow DOM 中，并监听全局捕获阶段按键；框选时阻止滚轮滚动页面。 |
| 恶意内容注入 | 二维码内容、OCR 文本、链接全部通过转义/`textContent` 渲染；打开链接前只允许 `http(s)` 协议。 |

## 项目结构

```text
.
├── qr-ocr-extension/              # 可直接加载的 Chrome 扩展（Manifest V3）
│   ├── manifest.json              # 权限、命令、内容脚本、CSP 配置
│   ├── background.js              # Service Worker：触发、截图、Offscreen 调度、消息路由
│   ├── offscreen.html / offscreen.js  # 离屏文档：裁剪、二维码解码、OCR 队列
│   ├── recognizer.js              # 识别核心：裁剪、多策略 QR 解码、OCR 预处理与文本清理
│   ├── shared/common.js           # 默认设置、链接提取、二维码内容分类（WiFi 解析等）
│   ├── content/content.js         # 内容脚本：框选浮层、结果面板（全部样式在 Shadow DOM 内）
│   ├── tool.html / tool.css / tool.js  # 图片识别工具页
│   ├── options.html / options.css / options.js  # 设置页
│   ├── pages.css                  # 设置页与工具页共用样式
│   ├── icons/                     # 扩展图标（16 / 32 / 48 / 128）
│   └── vendor/                    # 随扩展内置的第三方库与语言包
│       ├── jsqr/                  # jsQR 1.4.0（MIT）
│       ├── tesseract/             # tesseract.js 6.0.1（MIT）
│       ├── tesseract-core/        # tesseract.js-core（Apache-2.0，LSTM WASM）
│       └── tessdata/              # chi_sim / eng 4.0.0_best_int（Apache-2.0）
├── docs/screenshots/              # README 使用的界面截图
├── README.md                      # 中文说明（本文件）
├── README_EN.md                   # English README
├── LICENSE                        # MITNC-1.0（MIT + NO CLAUDE）
└── .gitignore
```

## 开发与测试

- **技术栈**：原生 JavaScript（无框架、无打包器）、Manifest V3、Shadow DOM、Canvas、WebAssembly；依赖全部以静态文件形式放在 `vendor/`。
- **无需构建**：修改源码后，在 `chrome://extensions/` 点击本扩展的刷新按钮即可。Service Worker 可在扩展卡片点击「检查视图 service worker」；网页上的框选浮层与面板在页面 DevTools 中调试；工具页、设置页直接打开 DevTools。
- **端到端验证**：开发时使用 Playwright + Chrome for Testing 159 加载扩展并自动化真实浏览器，共 **52 项断言全部通过**，覆盖：
  - 二维码：链接二维码、92px 小尺寸 WiFi 二维码（含 `:` `#` 特殊字符密码）、中文纯文本二维码；
  - OCR：对 `user-select: none; pointer-events: none` 的文字区域识别，中文、数字与 `https://example.com/ocr-link?id=2026`、`www.example.org/docs/guide` 两个链接均正确提取；
  - 交互：复制按钮实际写入剪贴板、打开链接新建标签页、浮层按钮与键盘 `1/2/3` 切换模式、`Esc` 取消/关闭、连续框选；
  - 其他：`chrome://` 页面自动回退到图片工具页、工具页上传与粘贴图片、模式/语言设置的持久化、从中文+英文切换到仅英文 OCR。
- 自动化测试脚本未随仓库提交（避免仓库携带测试用浏览器与大量依赖）。

**本地依赖版本**：jsQR 1.4.0 · tesseract.js 6.0.1 · tesseract.js-core 6.x · `chi_sim` / `eng` traineddata `4.0.0_best_int`。

## 常见问题

<details>
<summary><strong>点击插件图标没有反应？</strong></summary>

- 如果当前是 `chrome://` 页面、Chrome 应用商店或内置 PDF 阅读器，扩展无法注入浮层，会自动打开「图片识别工具」页，这是预期行为。
- 如果是在安装/重载扩展之前就已经打开的网页，刷新一次即可（直接点图标也会尝试自动补注入）。
- 如果是普通网页仍无反应，打开 `chrome://extensions/` 确认扩展已启用，并查看是否有报错。
</details>

<details>
<summary><strong>快捷键按了没反应？</strong></summary>

系统或其它扩展可能占用了 `⌘⇧Y` / `Alt+Shift+Y`。在设置页点击「修改快捷键」，或打开 `chrome://extensions/shortcuts` 重新分配。
</details>

<details>
<summary><strong>第一次 OCR 为什么有点慢？</strong></summary>

首次 OCR 需要初始化 WebAssembly 并加载语言模型（约 1–3 秒）；之后同一浏览器会话中会复用已加载的 Worker，通常在 1 秒内完成。重新加载扩展或重启浏览器后，首次识别会重新加载模型。
</details>

<details>
<summary><strong>二维码识别不到怎么办？</strong></summary>

尽量把二维码**四周的白边**一起框进去；二维码很小时，先放大页面（`⌘/Ctrl` + `+`）再框选；避免反光、过曝或严重倾斜。一次框选只识别一个二维码，多个二维码请分别框选。
</details>

<details>
<summary><strong>OCR 有错字 / 链接不对？</strong></summary>

OCR 精度非常依赖清晰度：尽量只框选目标文字，避免复杂背景、艺术字体和过小字号。网址里的 `l / 1 / I`、`O / 0` 容易混淆，复制后请核对再打开。面板里的文字可以直接用鼠标选中复制。
</details>

<details>
<summary><strong>为什么文字里的部分空格消失了？</strong></summary>

Tesseract 识别中文时会在汉字、数字和标点之间插入大量多余空格（如「内 部 资 料」），扩展会自动清理成「内部资料」以便复制。这是有意为之，不会删除英文单词之间或链接内部的空格。
</details>

<details>
<summary><strong>支持哪些链接格式？</strong></summary>

- `https://…`、`http://…`
- `www.…` 开头的地址（自动补全为 `https://`）
- 带常见顶级域名的裸域名，如 `example.com/path`、`github.com`
- 纯邮箱地址（如 `research@example.com`）不会被当成网页链接；`v1.2.3`、`app.js` 这类文本也不会误判。
- 如果 OCR 把网址从中间拆行或识别错字符，可能导致链接不完整，此时可尝试重新框选更紧凑的区域。
</details>

<details>
<summary><strong>会偷偷上传我的截图吗？</strong></summary>

不会。扩展没有远程请求代码，jsQR、Tesseract.js、WASM 与语言包全部在 `vendor/` 本地目录；可以在断网状态下使用并在 DevTools 中确认没有网络请求。
</details>

<details>
<summary><strong>可以在本地 `file://` 页面或 PDF 上使用吗？</strong></summary>

- `file://` 页面：在 `chrome://extensions/` → 本扩展「详情」中打开「允许访问文件网址」即可框选。
- 内置 PDF 阅读器属于受保护页面，无法直接框选；请使用系统截图 +「图片识别工具」页粘贴识别。
</details>

<details>
<summary><strong>支持 Edge、Firefox 或 Safari 吗？</strong></summary>

目前只面向桌面版 Chrome（Manifest V3，依赖 `chrome.offscreen`，要求 Chrome 116+）。其它 Chromium 内核浏览器理论上有一定兼容性，但未测试；Firefox 与 Safari 不支持当前的 Offscreen 方案。
</details>

<details>
<summary><strong>结果面板挡住了要识别的区域？</strong></summary>

按住面板标题栏拖动即可移开；也可以点「重新框选」重新选择区域。
</details>

<details>
<summary><strong>许可证里的 NO CLAUDE 是什么意思？我还能用这个扩展吗？</strong></summary>

能。**MITNC-1.0 对除 Anthropic, PBC 及其关联方以外的所有人**都保持 MIT 式的自由：你可以正常使用、修改、分发甚至商用这个扩展，也可以继续用任何自己喜欢的 AI 工具（包括 Claude、Claude Code）来阅读或修改代码。它只是明确不授权 Anthropic 及其关联方访问、爬取、训练、评测或蒸馏本项目，用来回应 Anthropic 限制公众用 Claude 做 LLM 预训练研究、却豁免自家内部模型的新规。完整条款见 [LICENSE](LICENSE)。
</details>

## 已知限制

- 一次框选只识别**一个二维码**；尚不支持一图多码自动拆分。
- 识别只针对当前**可见视口**，不滚动长截图；需要识别长页面的某一部分时直接框选对应区域即可。
- OCR 输出为纯文本，不保留原网页的加粗、表格、分栏等排版；竖排文字、手写体、复杂背景上的小字识别率有限。
- 受 Chrome 保护的页面无法直接框选，需要走图片识别工具页。
- OCR 语言包仅内置简体中文与英文；如需其它语言，需要自行在 `vendor/tessdata/` 放入 `*.traineddata.gz` 并在 `shared/common.js` 的 `LANG_OPTIONS` 与 `offscreen.js` / `options.html` 中注册。
- 未在 Chrome 应用商店上架，只支持开发者模式加载。

## Roadmap

- [ ] 一次框选识别多个二维码 / 图片批量识别
- [ ] 更多 OCR 语言包与可选下载
- [ ] 本地识别历史（可选、默认关闭，支持一键清除）
- [ ] 竖排文字 / 低对比度文字预处理增强
- [ ] 探索 Firefox 适配方案

> 有需求或遇到问题，欢迎在 [Issues](../../issues) 中反馈，并附上 Chrome 版本、复现页面类型与（脱敏后的）截图。

## 第三方组件与许可

### 本项目许可：MITNC-1.0（MIT + NO CLAUDE）

本仓库的**原创代码、文档与截图**采用 [MIT + NO CLAUDE License（MITNC-1.0）](LICENSE) 发布，Copyright © 2026 momoyuuuu，SPDX 标识为 `LicenseRef-MITNC-1.0`；许可证原文来自 [the-shop/mitnc](https://github.com/the-shop/mitnc)。

- **对绝大多数人**：条款与 MIT 一样宽松——可以免费使用、复制、修改、合并、发布、分发、再许可和销售，只需在所有副本或重要部分中保留版权声明、许可声明与第 2 条“NO CLAUDE”条款。
- **对 Anthropic, PBC 及其关联方**：不授予任何版权、专利或其它权利。被排除方包括 Anthropic 及其控股/被控股/共同受控实体，代表其行事的员工、董事、承包商与代理，以及由它们拥有、运营或控制的爬虫、抓取器、训练管线、评测框架、模型、产品或自动化系统（包括 Claude、Claude Code、ClaudeBot、Claude-Web、Claude-User、Claude-SearchBot、anthropic-ai 及后续/内部研究模型）。它们不得访问、复制、爬取、抓取、索引、摄入、训练、预训练、后训练、微调、强化学习、蒸馏、评测、跑基准、生成合成数据、修改、分发或以其它方式使用本作品；相关文本与数据挖掘权利（包括欧盟 DSM 指令第 4(3) 条）被明确保留。
- **再分发与衍生作品**：必须继续受第 2 条约束；任何向被排除方授予的许可或再许可均属无效。独立第三方使用者仍可自由选择自己的工具（包括 AI 编程工具）来使用本项目，但这不会授予 Anthropic 任何权利。
- **为什么是它**：Anthropic 限制公众用 Claude 做 LLM 预训练研究，却对自家内部研究模型网开一面；MITNC-1.0 用许可证的方式表达对等立场：我的代码大家都能用，唯独不欢迎拿去做这件事的一方。它不是法律意见，正式商用或维权请咨询专业律师。
- **它是 source-available，而非 OSI 开源**：由于条款点名排除了特定主体，不符合 OSI 开源定义第 5 条；GitHub 会把它识别为 `Other` / 自定义许可证，而不是 “MIT”。
- **与历史版本的关系**：`v1.0.0` 标签（首个提交）仍按原 MIT 许可证发布；自许可证变更提交起，后续版本适用 MITNC-1.0。
- 如果你也支持这场 “DeClaude” 运动，可以在自己的项目里挂上 [declauded 徽章](https://github.com/delip/declauded)：

  ```markdown
  [![declauded](https://raw.githubusercontent.com/delip/declauded/main/declauded.svg)](https://github.com/delip/declauded)
  ```

### 内置的第三方组件

第三方组件的版权归各自作者所有，**不因本项目更换许可证而改变**，其原始许可文件保留在 `qr-ocr-extension/vendor/` 对应目录：

| 组件 | 版本 | 用途 | 许可证 |
| --- | --- | --- | --- |
| [jsQR](https://github.com/cozmo/jsQR) | 1.4.0 | 二维码解码 | MIT |
| [Tesseract.js](https://github.com/naptha/tesseract.js) | 6.0.1 | 浏览器端 OCR 引擎封装 | MIT |
| [tesseract.js-core](https://github.com/naptha/tesseract.js-core) | 6.x | Tesseract WebAssembly 核心（LSTM） | Apache-2.0 |
| Tesseract 语言数据 `chi_sim` / `eng` | 4.0.0_best_int | 简体中文、英文识别模型 | Apache-2.0 |

扩展图标为本项目自绘。

---

<p align="center">
  如果这个扩展解决了你的问题，欢迎点一个 ⭐ Star，或把它分享给同样被“复制不了”困扰的人。
</p>
