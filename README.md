# TuringAnchor

[English](./README.md) | [Simplified Chinese](./README.zh-CN.md)

TuringAnchor is an unpacked Chrome extension for rectangle-based translation. Draw a box over part of a page, and TuringAnchor will either extract visible DOM text from that area or capture a screenshot crop and send it to a vision-capable provider for image or PDF translation.

## Status

- Current maturity: local alpha / power-user build
- Installation method: load unpacked in Chrome
- Runtime shape: direct-source extension, no build output directory
- Good fit: users who are comfortable configuring their own API keys and testing providers manually

TuringAnchor is usable for personal testing today, but it is still closer to an actively evolving dev build than to a polished public release.

## What Works Today

- Rectangle-based translation on regular web pages
- Screenshot-based image and PDF translation when a compatible vision model is configured
- Multiple floating translation panels on the same page
- Toolbar-button and Chrome-command toggles for selection mode
- Double-tap `Space` to enter selection mode
- Double-tap `Shift` or press `Esc` to exit selection mode
- Draggable result panels
- Optional panel persistence after selection mode is turned off
- PDF scroll relay while selection mode is active

## Current Limits

- Panels currently show translated text only
- Source/translation dual-pane display is not implemented
- Visual anchor lines and source-linked color overlays are not implemented
- There is no local OCR fallback in the active runtime path
- Provider coverage is uneven: some providers support both DOM text and image/PDF translation, while others only cover one path or remain experimental

## Provider Support Matrix

| Provider in Options | DOM text translation | Image / PDF translation | Notes |
| --- | --- | --- | --- |
| `Custom OpenAI-compatible Proxy` | Yes | Yes | Uses `aiEndpoint` and `aiModel`; use manual Vision override when text and image models differ. |
| `OpenAI Official (openai-v1)` | Yes | Yes | Default model field is `gpt-4o-mini`. |
| `Google Gemini` | Yes | Yes | Uses the OpenAI-compatible Gemini endpoint. |
| `Anthropic Claude` | Yes | Yes | Text path uses Anthropic Messages API; image/PDF path uses Claude vision. |
| `Alibaba Qwen` | Yes | Yes | Uses DashScope's compatible endpoint. |
| `Zhipu AI` | Yes | Yes | Text path uses the configured model; automatic image/PDF path uses `glm-4v-flash`. |
| `DeepSeek` | Yes | No (no vision model) | Uses DeepSeek's official OpenAI-compatible endpoint. Configure the Vision Override for image/PDF. |
| `MiniMax` | Yes (experimental) | Default model has no vision | Uses MiniMax's official v2 endpoint (OpenAI-compatible format). For image/PDF, switch to a vision model or configure the Vision Override. |

## Quick Provider Setup

Pick a provider from the Options dropdown, paste your API key, and save. Providers marked ✅ also handle image / PDF translation; leave the model field empty to use the default.

| Provider | Get a key | Default model | Image/PDF |
| --- | --- | --- | --- |
| Google Gemini | [aistudio.google.com](https://aistudio.google.com/) (free tier) | `gemini-1.5-flash` | ✅ |
| OpenAI Official | [platform.openai.com](https://platform.openai.com/) | `gpt-4o-mini` | ✅ |
| DeepSeek | [platform.deepseek.com](https://platform.deepseek.com/) | `deepseek-chat` | ❌ |
| Anthropic Claude | [console.anthropic.com](https://console.anthropic.com/) | `claude-sonnet-4-6` | ✅ |
| Zhipu BigModel | [bigmodel.cn](https://bigmodel.cn/) | `glm-4` for text; OCR auto-uses `glm-4v-flash` | ✅ |
| Alibaba Qwen (DashScope) | [bailian.console.aliyun.com](https://bailian.console.aliyun.com/) | `qwen-vl-plus` | ✅ |
| MiniMax | [platform.minimaxi.com](https://platform.minimaxi.com/) | `abab6.5s-chat` | ❌ |

> Model names change as providers iterate — if a default stops working, look up the current model name in the provider's docs and fill it in. To use any other OpenAI-compatible service (OpenRouter, local Ollama, etc.), select `Custom OpenAI-compatible Proxy` and set the Base URL yourself.

## Installation

1. Open `chrome://extensions/`.
2. Enable Developer mode.
3. Click Load unpacked.
4. Select this project directory.
5. Pin the extension if you want faster access while testing.

No build step is required. Chrome loads the extension directly from `manifest.json`.

## Configuration

1. Open the extension options page.
2. Choose a provider.
3. Enter the provider credentials.
4. Set `Source language` and `Target language`.
5. Save settings.

Key configuration facts:

- The default provider is `gemini`; every translation path (text and image/PDF) requires an AI API key.
- `Source language` is free-form and accepts values like `auto`, `en`, `ja`, or `zh-CN`.
- `Target language` currently offers `en`, `zh-CN`, `ja`, `fr`, `es`, `de`, `ko`, `it`, `pt`, and `ru`.
- `Keep existing translation panels...` preserves current panels after selection mode is disabled.
- The OCR / Vision fields live inside the `Custom OpenAI-compatible Proxy` section, but the saved values are reused by non-AI text providers when image/PDF translation needs them.

### Manual Vision Override

The advanced section includes a separate OCR block:

- `Enable Manual Vision Override`
- `Vision Base URL`
- `Vision API Key`
- `Vision Model Name`
- `Vision Prompt`

Use it when:

- your text model and image model are different,
- you want OCR through OpenRouter, OneAPI, Ollama-compatible gateways, or another OpenAI-style proxy.

## Usage

1. Turn selection mode on from the toolbar button or the Chrome command.
2. Draw a rectangle over the content you want to translate.
3. If readable DOM text intersects the selection, TuringAnchor translates the extracted text.
4. If no usable DOM text is found, TuringAnchor captures the selected region and sends the image crop to the configured vision path.
5. Move result panels by dragging the header.
6. Close a panel with `x`, or disable selection mode when you are done.

Behavior notes:

- DOM extraction works at text-node granularity: only text that intersects the selection is translated, so neighboring paragraphs are no longer dragged in. Partially selecting a line still includes that line's whole text node (no pixel-precise clipping).
- If `keepPanelsOnDisable` is off, exiting selection mode clears existing panels.
- Image/PDF translation only sees the current visible screenshot crop, not the full off-screen document.

## PDF Behavior

`pdf-scroll-bridge.js` forwards wheel events into compatible pages exposing a `pdf-viewer` element so that PDF scrolling remains usable while the overlay is active.

Practical caveats:

- it depends on the target page exposing a compatible viewer or scroller,
- browser-protected pages can still block injection,
- PDF image translation is still just screenshot-based OCR on the visible region.

## Privacy

- TuringAnchor sends only the selected text or screenshot crop to the provider you configure.
- API keys are stored only in `chrome.storage.local` on your own machine and are not synced to other browsers.
- If a device or browser profile is shared, provider-side key restrictions and rotation are strongly recommended.

## Permissions

`manifest.json` currently requests:

- `storage`
- `activeTab`
- `scripting`
- host access to `http://*/*` and `https://*/*`

Like most Chrome extensions, it will not operate on restricted pages such as `chrome://*` pages or the Chrome Web Store.

## Development

Project files:

```text
TuringAnchor/
├── manifest.json
├── background.js
├── settings.js
├── content.js
├── content.css
├── options.html
├── options.js
├── pdf-scroll-bridge.js
├── README.md
├── README.zh-CN.md
└── icons/
```

File roles:

- `background.js`: provider routing, API requests, badge state, screenshot capture, OCR dispatch
- `settings.js`: shared defaults, storage helpers, and secret-migration logic used by both the background worker and the options page
- `content.js`: selection overlay, DOM text extraction, session creation, panel lifecycle
- `content.css`: overlay, scroll gutter, and panel styling
- `pdf-scroll-bridge.js`: PDF wheel-event relay in page context
- `options.html` and `options.js`: settings UI, local API-key storage, and sync-safe preference persistence

Quick syntax check:

```bash
npm run check:syntax
```

Secret scan:

```bash
npm run check:secrets
```

Optional local pre-commit hook:

```bash
npm run hooks:install
```

If the scanner flags an intentional test fixture or placeholder, add `secret-scan: allow` to that line or `secret-scan: allow-file` anywhere in the file.

The current repository does not need a bundling step to run as an unpacked extension.
