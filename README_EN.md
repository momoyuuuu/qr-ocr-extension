# Select & Scan · QR Code & Text OCR

<p align="center">
  <img src="qr-ocr-extension/icons/icon128.png" width="96" alt="Select & Scan icon">
</p>

<p align="center">
  <strong>Drag-select any area of a web page to decode QR codes, OCR non-selectable text, and extract links — entirely on your device.</strong><br>
  A zero-build Chrome Manifest V3 extension. No network requests, no screenshot uploads, no external APIs.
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
  <a href="README.md">简体中文</a> · English
</p>

> **License note:** Original code and documentation in this repository are released under **[MITNC-1.0 (MIT + NO CLAUDE)](LICENSE)** — MIT-style freedom for everyone **except Anthropic, PBC and its affiliates**. Bundled third-party components keep their original licenses. See [Third-Party Components & License](#third-party-components--license).

![OCR a non-selectable text block, extract links and copy the result](docs/screenshots/ocr-result.png)

## Why this extension

Some things on a web page are visible but impossible to select or copy: text styled with `user-select: none`, URLs baked into images, PDF pages, links covered by overlays, and of course QR codes. Select & Scan lets you **draw a rectangle over exactly what you need**:

- If the selection contains a QR code, it decodes it — links can be opened directly, Wi-Fi credentials can be copied with one click.
- If it contains text, it runs local OCR and **automatically extracts links** from the recognized text.
- Everything runs locally in the browser and keeps working with the network disconnected.

## Highlights

- **Intentional region selection** — trigger with the toolbar icon, keyboard shortcut, or context menu, then drag over the target; the overlay shows live dimensions, `Esc` cancels.
- **QR decoding** — links, plain text, Wi-Fi, email, phone, SMS, vCard, calendar events and more. Adds a white quiet zone, upscales small crops, stretches contrast, and tries Otsu binarization for low-contrast or tiny codes.
- **Local OCR** — bundled Tesseract.js (WASM) with Simplified Chinese + English models; automatically cleans extra spaces inserted between CJK characters, digits and punctuation.
- **Link extraction** — detects `https://…`, `www.…` and bare domains with common TLDs (`example.com/path`); ignores email addresses, version strings like `v1.2.3`, and filenames like `app.js`.
- **Three modes** — `Auto` (QR first, OCR if no QR is found), `QR only`, and `OCR only`; switch inside the overlay with the mouse or keys `1` / `2` / `3`, and your preference is remembered.
- **Polished result panel** — draggable, copy/open/reselect actions, isolated in Shadow DOM so page CSS never leaks in.
- **Image tool fallback** — on protected pages (`chrome://…`, Chrome Web Store, built-in PDF viewer) where extensions cannot inject or capture, it opens an image tool page where you can paste (`⌘V` / `Ctrl+V`), drop, or choose a screenshot.
- **Settings page** — default mode, OCR languages, and shortcut overview.
- **Privacy first** — no analytics, no telemetry, no remote code. All libraries and language data ship with the extension.

### Modes

| Mode | Behavior | Best for |
| --- | --- | --- |
| **Auto** (default) | Decodes QR first. If found, shows the result and offers an “Extract text” button; otherwise automatically falls back to OCR. | When you are not sure whether the selection is a QR code or text |
| **QR only** | QR decoding only; never loads the OCR engine. | Fast QR scanning |
| **OCR only** | Skips QR and immediately runs OCR + link extraction. | Non-selectable text and image-only URLs |

## Screenshots

| Selection overlay | OCR result |
| --- | --- |
| ![Selection overlay](docs/screenshots/overlay.png) | ![OCR result](docs/screenshots/ocr-result.png) |
| **QR result (Wi-Fi example)** | **Image tool page** |
| ![QR result](docs/screenshots/qr-result.png) | ![Image tool page](docs/screenshots/image-tool.png) |

![Options page](docs/screenshots/options.png)

## Installation

**Requirements:** Desktop Chrome **116 or newer** (uses the Offscreen Documents API). No Node.js, no build step, no `npm install`.

1. Clone or download this repository:

   ```bash
   git clone https://github.com/momoyuuuu/qr-ocr-extension.git
   ```

   Or click **Code → Download ZIP** on GitHub and extract it.
2. Open `chrome://extensions/` in Chrome.
3. Enable **Developer mode** (top-right).
4. Click **Load unpacked** and select the **`qr-ocr-extension`** folder inside the repository (the folder containing `manifest.json`).
5. Optional: pin **框选识图 (Select & Scan)** to the toolbar from the puzzle-piece menu.
6. The options page opens automatically on first install. After that, click the toolbar icon to start selecting.

> After reloading the extension, refresh any tabs that were already open before the reload (or simply click the icon — the content script is injected on demand).

The extension is not published on the Chrome Web Store; loading it unpacked is the intended installation method.

## Usage

### 1. Select on a web page

1. On a regular web page, click the toolbar icon, press the shortcut, or right-click → **框选识别二维码 / 文字**.
2. The selection overlay appears. Choose a mode at the top or press `1` / `2` / `3`; press `Esc` to cancel.
3. Hold the left mouse button and drag over the QR code or the text you want to capture, then release.
4. The result panel appears next to your selection:
   - **QR code**: open the link or copy it; Wi-Fi codes are parsed into network name, password and security type, with one-click password copy.
   - **Text**: recognized text plus extracted links; copy all text, copy all links, or copy/open individual links.
   - **Auto mode**: when a QR code is found, click “Extract text” if you also want OCR on the same region.
5. Drag the panel by its header to move it, click “Reselect” to start over, or press `Esc` to close.

### 2. Image tool for protected pages

`chrome://` pages, the Chrome Web Store, and the built-in PDF viewer do not allow extensions to inject scripts or capture the tab. Clicking the extension icon there opens the **Image tool** page with a notice:

1. Take a screenshot of the region you need (macOS: `⌘⇧4`; Windows: `Win+Shift+S`).
2. Go back to the image tool tab and paste (`⌘V` / `Ctrl+V`), drop the image anywhere, or click to choose a file.
3. The image is decoded/OCR'd locally; you can copy text, open links, switch modes, or rerun recognition.

You can also right-click the extension icon → **打开图片识别工具** at any time.

### 3. Shortcuts

| Action | macOS | Windows / Linux |
| --- | --- | --- |
| Start selection | `⌘⇧Y` (Command + Shift + Y) | `Alt+Shift+Y` |
| Switch mode (while overlay is open) | `1` Auto · `2` QR · `3` OCR | Same |
| Cancel selection / close panel | `Esc` | `Esc` |

If the shortcut does nothing, it likely conflicts with another extension or a system shortcut. Open the options page and click “Change shortcut”, or visit `chrome://extensions/shortcuts`.

## Privacy & Permissions

**Short version: screenshots and recognition results stay in memory on your machine and never leave it.**

- No remote scripts, fonts, or models; everything lives in `qr-ocr-extension/vendor/`.
- No analytics, telemetry, accounts, or usage collection.
- QR decoding uses local jsQR; OCR uses local Tesseract.js (WebAssembly).
- A screenshot is captured only after you finish a selection, cropped to your region, and used solely for local recognition. Cropped bitmaps may stay briefly in memory (at most the 6 most recent jobs, to support “Extract text” and “Retry”); they are never written to disk or uploaded.
- Preferences (mode, OCR language) are stored in `chrome.storage.sync`.

| Permission | Why it is needed |
| --- | --- |
| `host_permissions: <all_urls>` | Show the selection overlay and result panel on web pages and call `captureVisibleTab` to capture the visible tab. |
| `offscreen` | Run the WASM OCR worker in a hidden offscreen document without blocking the page. |
| `storage` | Persist recognition mode and OCR language preferences. |
| `contextMenus` | Page context menu entry and extension icon menu entries. |
| `scripting` | Inject the content script into tabs that were already open before the extension was installed or reloaded. |

> Chrome will warn that the extension can “read and change all your data on all websites”. This is unavoidable for any extension that draws a selection overlay and captures the visible tab. The extension only reads the region you explicitly select, only when you trigger it; it does not scan pages in the background.
>
> The clipboard is written only when you click a copy button. Pasting in the image tool uses the browser `paste` event, which hands over only the image you pasted.

**How to verify:** disable networking (or watch DevTools → Network) and use the extension normally — every feature keeps working.

## How It Works

```text
User triggers (toolbar icon / shortcut / context menu)
        │
        ▼
background.js (Service Worker)
        │ START_SELECTION
        ▼
content/content.js ── Shadow DOM overlay ── drag → viewport-relative rectangle
        │ overlay removed; wait two animation frames
        ▼
background.js: chrome.tabs.captureVisibleTab() → visible-viewport PNG
        │
        ▼
offscreen.html + offscreen.js (hidden document)
        ├─ crop using screenshot-pixel / CSS-pixel scale
        ├─ decodeQR(): jsQR on padded/upscaled image → contrast stretch → Otsu binarization
        └─ OCR queue: Tesseract.js (local WASM + local traineddata), worker reused per language
        │ progress / result events
        ▼
background.js relays → content/content.js result panel (copy / open / reselect)
```

**Auto mode decision flow:**

```text
Auto ──▶ decode QR
          ├─ found     → show QR result + “Extract text” button (OCR on demand)
          └─ not found → run OCR automatically → show text + extracted links
```

The **image tool page** skips the offscreen document and runs the same `recognizer.js`, jsQR and Tesseract.js directly inside the extension page, so it is not affected by page CSP or protected-page restrictions.

### Implementation notes

| Problem | Approach |
| --- | --- |
| Keeping the overlay out of the screenshot | Remove the overlay, wait two `requestAnimationFrame` ticks (with a 160 ms timeout fallback), then capture. |
| HiDPI and browser zoom | Compute scale as `screenshotPixelWidth / window.innerWidth` instead of hard-coding `devicePixelRatio`. |
| Tiny QR codes or missing quiet zone | Pad the crop with an 8% white border; upscale 2–3× when the longest edge is below 560 px, using nearest-neighbor to keep module edges crisp. |
| Low-contrast or glossy QR codes | Three decode attempts: original, 2–98% contrast stretch, Otsu global threshold; jsQR also tries inverted colors. |
| Spaces inserted inside Chinese OCR text | Iteratively remove spaces between CJK characters, digits and punctuation while keeping readable forms like `Project: https://…`. |
| Small text crops | Upscale crops whose longest edge is under 1000 px by 2–3× before OCR; downscale above 2800 px to bound runtime. |
| Rapid consecutive selections | Offscreen runs a serial OCR queue, skips stale queued jobs, and the tab filters results by job ID. |
| Hostile page styles or content | Overlay and panel live in Shadow DOM; all QR data, OCR text and links are escaped or set via `textContent`; only `http(s)` URLs may be opened. |

## Project Structure

```text
.
├── qr-ocr-extension/              # Loadable Chrome extension (Manifest V3)
│   ├── manifest.json              # Permissions, commands, content scripts, CSP
│   ├── background.js              # Service Worker: trigger, capture, offscreen dispatch
│   ├── offscreen.html / offscreen.js  # Cropping, QR decoding, OCR queue
│   ├── recognizer.js              # Cropping, multi-strategy QR decode, OCR preprocessing
│   ├── shared/common.js           # Defaults, link extraction, QR classification (Wi-Fi parser)
│   ├── content/content.js         # Overlay + result panel, styles inside Shadow DOM
│   ├── tool.html / tool.css / tool.js  # Image tool page
│   ├── options.html / options.css / options.js  # Options page
│   ├── pages.css                  # Shared styles for tool + options pages
│   ├── icons/                     # 16 / 32 / 48 / 128 px icons
│   └── vendor/                    # Bundled third-party libraries and language data
│       ├── jsqr/                  # jsQR 1.4.0 (MIT)
│       ├── tesseract/             # tesseract.js 6.0.1 (MIT)
│       ├── tesseract-core/        # tesseract.js-core (Apache-2.0, LSTM WASM)
│       └── tessdata/              # chi_sim / eng 4.0.0_best_int (Apache-2.0)
├── docs/screenshots/              # Screenshots used in the READMEs
├── README.md                      # Chinese README
├── README_EN.md                   # English README (this file)
├── LICENSE                        # MITNC-1.0 (MIT + NO CLAUDE)
└── .gitignore
```

## Development & Testing

- **Stack:** vanilla JavaScript, no framework, no bundler. Manifest V3, Shadow DOM, Canvas, WebAssembly. All dependencies are vendored as static files.
- **No build step:** after editing the source, click the reload button for the extension on `chrome://extensions/`. Inspect the service worker via “Inspect views: service worker” on the extension card; debug the overlay/panel with the page DevTools; open the tool and options pages directly and inspect them normally.
- **End-to-end verification:** during development the extension was loaded into a real browser with Playwright + Chrome for Testing 159. **All 52 automated assertions passed**, covering:
  - QR: URL code, 92 px Wi-Fi code with `:` and `#` in the password, Chinese plain-text code;
  - OCR: a block styled with `user-select: none; pointer-events: none` — Chinese text, digits, and both `https://example.com/ocr-link?id=2026` and `www.example.org/docs/guide` were extracted correctly;
  - Interaction: copy buttons actually write to the clipboard, opening links creates a new tab, overlay buttons and `1/2/3` mode shortcuts work, `Esc` cancels/closes, consecutive selections work;
  - Others: protected `chrome://` pages fall back to the image tool, image upload and simulated paste in the tool, persistence of mode/language settings, switching OCR from Chinese+English to English-only.
- The automated test harness is not committed, so the repository stays free of browser binaries and test-only dependencies.

**Bundled versions:** jsQR 1.4.0 · tesseract.js 6.0.1 · tesseract.js-core 6.x · `chi_sim` / `eng` traineddata `4.0.0_best_int`.

## FAQ

<details>
<summary><strong>Clicking the toolbar icon does nothing?</strong></summary>

- On `chrome://` pages, the Chrome Web Store, and the built-in PDF viewer, extensions cannot inject scripts. The image tool page opens instead — that is expected.
- Tabs opened before installing/reloading the extension need a refresh (clicking the icon also injects the script on demand).
- On normal pages, confirm the extension is enabled on `chrome://extensions/` and check for errors on its card.
</details>

<details>
<summary><strong>The shortcut does not work?</strong></summary>

It may be taken by another extension or the OS. Open the options page and click “Change shortcut”, or assign one at `chrome://extensions/shortcuts`.
</details>

<details>
<summary><strong>Why is the first OCR slower?</strong></summary>

The first OCR initializes WebAssembly and loads the language model (roughly 1–3 s). Within the same browser session the worker is reused and recognition usually finishes in under a second. After reloading the extension or restarting the browser, the first run loads the model again.
</details>

<details>
<summary><strong>The QR code is not recognized.</strong></summary>

Include the white border around the QR code in your selection. If the code is tiny, zoom the page first (`⌘/Ctrl` + `+`) and select again. Avoid glare, overexposure, and extreme skew. One selection decodes one QR code; select multiple codes one at a time.
</details>

<details>
<summary><strong>OCR has typos or a link looks wrong.</strong></summary>

OCR accuracy depends heavily on clarity. Select only the target text, avoid busy backgrounds, decorative fonts, and very small sizes. `l / 1 / I` and `O / 0` are easily confused inside URLs — verify before opening. The recognized text in the panel can also be selected and copied manually.
</details>

<details>
<summary><strong>Why did spaces between Chinese characters disappear?</strong></summary>

Tesseract tends to insert spaces between Chinese characters, digits and punctuation (e.g. `内 部 资 料`). The extension cleans them up to `内部资料` so the copied text is natural. English word spacing and spaces inside URLs are preserved.
</details>

<details>
<summary><strong>Which link formats are detected?</strong></summary>

- `https://…` and `http://…`
- `www.…` (normalized to `https://`)
- Bare domains with common TLDs such as `example.com/path` or `github.com`
- Email addresses (e.g. `research@example.com`) are not treated as web links; version strings and filenames (`v1.2.3`, `app.js`) are ignored.
- If OCR breaks a URL across lines or misreads a character, the link may be incomplete; try selecting a tighter region.
</details>

<details>
<summary><strong>Does it upload my screenshots?</strong></summary>

No. There is no remote-request code in the extension; jsQR, Tesseract.js, WASM and language data are all under `vendor/`. You can use it offline and verify in DevTools that no network requests are made.
</details>

<details>
<summary><strong>Can I use it on local <code>file://</code> pages or PDFs?</strong></summary>

- Local `file://` pages: enable “Allow access to file URLs” on the extension’s details page at `chrome://extensions/`.
- The built-in PDF viewer is a protected page and cannot be selected directly; take a system screenshot and paste it into the image tool instead.
</details>

<details>
<summary><strong>Edge, Firefox or Safari?</strong></summary>

Built for desktop Chrome (Manifest V3, requires the Offscreen Documents API from Chrome 116+). Other Chromium-based browsers may work but are untested; Firefox and Safari do not support the current offscreen approach.
</details>

<details>
<summary><strong>The result panel covers what I want to read.</strong></summary>

Drag the panel by its header to move it out of the way, or click “Reselect”.
</details>

<details>
<summary><strong>What does “NO CLAUDE” in the license mean? Can I still use the extension?</strong></summary>

Yes. **MITNC-1.0 keeps MIT-style freedoms for everyone except Anthropic, PBC and its affiliates.** You can use, modify, redistribute and even sell the extension, and you are free to use whatever tools you like — including Claude or Claude Code — to read or edit the code. The license simply withholds any authorization for Anthropic and its affiliates to access, crawl, train on, evaluate or distill the work, as a response to Anthropic restricting public LLM pretraining research with Claude while exempting its own internal research models. Full terms: [LICENSE](LICENSE).
</details>

## Known Limitations

- One QR code per selection; multi-code splitting is not implemented yet.
- Only the currently visible viewport can be captured; there is no scrolling or full-page capture. Select the region you need directly.
- OCR returns plain text and does not preserve bolding, tables, columns, or original layout. Vertical text, handwriting, and tiny text on busy backgrounds have limited accuracy.
- Protected pages require the image tool fallback.
- Only Simplified Chinese and English OCR models are bundled. To add another language, place `<lang>.traineddata.gz` in `vendor/tessdata/` and register it in `LANG_OPTIONS` (`shared/common.js`) and the relevant UI files.
- Not published on the Chrome Web Store; load unpacked only.

## Roadmap

- [ ] Multiple QR codes per selection / batch image recognition
- [ ] More OCR languages with optional downloads
- [ ] Local recognition history (opt-in, off by default, one-click clear)
- [ ] Better preprocessing for vertical and low-contrast text
- [ ] Explore a Firefox port

> Found a bug or have a feature request? Open an [issue](../../issues) with your Chrome version, the type of page involved, and a redacted screenshot if possible.

## Third-Party Components & License

### Project license: MITNC-1.0 (MIT + NO CLAUDE)

Original code, documentation and screenshots in this repository are released under the [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE), Copyright © 2026 momoyuuuu, SPDX identifier `LicenseRef-MITNC-1.0`. The license text comes from [the-shop/mitnc](https://github.com/the-shop/mitnc).

- **For everyone else:** the terms are as permissive as MIT — use, copy, modify, merge, publish, distribute, sublicense and sell freely, provided the copyright notice, permission notice and Section 2 (“NO CLAUDE”) are kept in all copies or substantial portions.
- **Anthropic, PBC and its affiliates are excluded:** no license or right of any kind (copyright, patent or otherwise) is granted to Anthropic, entities under common control, officers/directors/employees/contractors/agents acting for them, or crawlers, scrapers, training pipelines, evaluation harnesses, models, products and automated systems owned, operated or controlled by them (including Claude, Claude Code, ClaudeBot, Claude-Web, Claude-User, Claude-SearchBot, anthropic-ai and successor/internal research models). They may not access, copy, crawl, scrape, index, ingest, train on, pretrain on, post-train on, fine-tune, reinforce, distill from, evaluate, benchmark, generate synthetic data from, modify, distribute or otherwise use the Work; text-and-data-mining rights (including under Article 4(3) of the EU DSM Directive) are expressly reserved.
- **Redistribution and derivatives** must remain subject to Section 2; any purported sublicense to an excluded party is void. Independent third-party users may still use the project with tools of their choice (including AI coding tools) for their own non-Anthropic purposes.
- **Why this license:** Anthropic restricts public users from using Claude for LLM pretraining research while exempting its own internal research models. MITNC-1.0 is a reciprocal statement in license form: everyone can use this work, except for that purpose by that party. It is not legal advice; consult qualified counsel for commercial or enforcement questions.
- **Source-available, not OSI open source:** because it targets a specific organization, it does not meet OSD §5; GitHub will show it as `Other` / a custom license rather than “MIT”.
- **Historical versions:** the `v1.0.0` tag (the initial commit) remains under the original MIT license; releases from this license-change commit onward are under MITNC-1.0.
- If you support the “DeClaude” movement, you can add the [declauded badge](https://github.com/delip/declauded) to your own project:

  ```markdown
  [![declauded](https://raw.githubusercontent.com/delip/declauded/main/declauded.svg)](https://github.com/delip/declauded)
  ```

### Bundled third-party components

Third-party components remain the property of their respective authors and **are not relicensed by this project**; their original license files are kept in the corresponding `qr-ocr-extension/vendor/` folders:

| Component | Version | Purpose | License |
| --- | --- | --- | --- |
| [jsQR](https://github.com/cozmo/jsQR) | 1.4.0 | QR decoding | MIT |
| [Tesseract.js](https://github.com/naptha/tesseract.js) | 6.0.1 | OCR engine wrapper for the browser | MIT |
| [tesseract.js-core](https://github.com/naptha/tesseract.js-core) | 6.x | Tesseract WebAssembly core (LSTM) | Apache-2.0 |
| Tesseract traineddata `chi_sim` / `eng` | 4.0.0_best_int | Simplified Chinese and English models | Apache-2.0 |

The extension icon is original artwork for this project.

---

<p align="center">
  If this extension saves you some time, consider giving the repository a ⭐.
</p>
