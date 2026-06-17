# TuringAnchor

[English](./README.md) | [简体中文](./README.zh-CN.md)

TuringAnchor 是一个基于 Chrome 的解压加载式矩形框选翻译扩展。你可以在网页局部拖出一个矩形区域，扩展会优先提取这块区域里的可见 DOM 文本；如果没有可用文本，就会截取当前可见区域的截图，并把它交给支持视觉输入的模型处理图片或 PDF 翻译。

## 当前状态

- 当前成熟度：本地 Alpha / 偏技术用户可用
- 安装方式：通过 Chrome 的“加载已解压的扩展程序”使用
- 运行形态：源码直载，没有构建产物目录
- 适合人群：愿意自己配置 API Key、手动测试不同模型和服务商的用户

它已经能用于个人测试和小范围试用，但整体上仍然更像一个持续迭代中的开发版，而不是面向陌生用户的完整公开发行版。

## 目前已经可用的能力

- 普通网页上的区域框选翻译
- 配置了兼容视觉模型后，对图片和 PDF 区域做截图式翻译
- 同一页面保留多个浮动翻译面板
- 通过工具栏按钮或 Chrome 快捷命令切换选择模式
- 双击 `Space` 进入选择模式
- 双击 `Shift` 或按 `Esc` 退出选择模式
- 可拖动的结果面板
- 关闭选择模式后可选保留现有面板
- 在选择模式下尽量维持 PDF 滚动转发

## 当前限制

- 面板目前只显示译文
- “原文 / 译文双栏对照”还没有实现
- “锚点连线”和“源区域颜色联动高亮”还没有实现
- 当前运行时路径里没有真正接入本地 OCR 兜底
- Provider 支持并不完全平均，有的同时支持 DOM 文本和图片/PDF，有的只覆盖其中一条链路，或仍处于实验状态

## Provider 支持矩阵

| 设置页中的 Provider | DOM 文本翻译 | 图片 / PDF 翻译 | 说明 |
| --- | --- | --- | --- |
| `Custom OpenAI-compatible Proxy` | 是 | 是 | 使用 `aiEndpoint` 和 `aiModel`；如果文本模型和视觉模型不同，可以再单独开 Vision Override。 |
| `OpenAI Official (openai-v1)` | 是 | 是 | 默认模型字段是 `gpt-4o-mini`。 |
| `Google Gemini` | 是 | 是 | 走 Gemini 的 OpenAI-compatible 接口。 |
| `Anthropic Claude` | 是 | 是 | 文本路径走 Anthropic Messages API，图片/PDF 路径走 Claude Vision。 |
| `Alibaba Qwen` | 是 | 是 | 走 DashScope 兼容接口。 |
| `Zhipu AI` | 是 | 是 | 文本路径使用配置模型，自动图片/PDF 路径会使用 `glm-4v-flash`。 |
| `DeepSeek` | 是 | 否（无视觉模型） | 走 DeepSeek 官方 OpenAI 兼容接口。图片/PDF 需要配置 Vision Override。 |
| `MiniMax` | 是（实验性） | 默认模型不带视觉 | 走 MiniMax 官方 v2 接口（OpenAI 兼容格式）。图片/PDF 需要自行换用视觉模型或配置 Vision Override。 |

## AI Provider 快速配置

在设置页下拉选择一家，粘贴 API Key，点保存即可。带 ✅ 的同时支持图片 / PDF 翻译，模型名留空即用默认值。

| Provider | Key 申请地址 | 默认模型 | 图片/PDF |
| --- | --- | --- | --- |
| Google Gemini | [aistudio.google.com](https://aistudio.google.com/)（有免费额度） | `gemini-1.5-flash` | ✅ |
| OpenAI Official | [platform.openai.com](https://platform.openai.com/) | `gpt-4o-mini` | ✅ |
| DeepSeek | [platform.deepseek.com](https://platform.deepseek.com/) | `deepseek-chat` | ❌ |
| Anthropic Claude | [console.anthropic.com](https://console.anthropic.com/) | `claude-sonnet-4-6` | ✅ |
| 智谱 BigModel | [bigmodel.cn](https://bigmodel.cn/) | 文本 `glm-4`，识图自动用 `glm-4v-flash` | ✅ |
| 阿里 Qwen（百炼/DashScope） | [bailian.console.aliyun.com](https://bailian.console.aliyun.com/) | `qwen-vl-plus` | ✅ |
| MiniMax | [platform.minimaxi.com](https://platform.minimaxi.com/) | `abab6.5s-chat` | ❌ |

> 模型名称会随服务商迭代变化，如默认模型失效，请到服务商文档查最新模型名填入即可。需要接入其他 OpenAI 兼容服务（OpenRouter、本地 Ollama 等）时，选 `Custom OpenAI-compatible Proxy` 自填 Base URL。

## 安装方式

1. 打开 `chrome://extensions/`
2. 打开开发者模式
3. 点击“加载已解压的扩展程序”
4. 选择当前项目目录
5. 如有需要，把扩展固定到工具栏，便于测试

这个项目不需要构建。Chrome 会直接从 `manifest.json` 加载扩展。

## 如何配置

1. 打开扩展的 Options 页面
2. 选择 Provider
3. 填入对应凭据
4. 设置 `Source language` 和 `Target language`
5. 保存设置

几个关键配置事实：

- 默认 Provider 是 `gemini`；所有翻译（文本与图片 / PDF）都需要配置一个 AI API Key
- `Source language` 是自由输入，支持 `auto`、`en`、`ja`、`zh-CN` 这类值
- `Target language` 当前提供 `en`、`zh-CN`、`ja`、`fr`、`es`、`de`、`ko`、`it`、`pt`、`ru`
- `Keep existing translation panels...` 用来控制关闭选择模式后是否保留现有面板
- OCR / Vision 字段虽然放在 `Custom OpenAI-compatible Proxy` 区域里，但保存后的值也会被非 AI 文本 Provider 在图片 / PDF 翻译时复用

### Manual Vision Override 是做什么的

高级区域里有一组单独的 OCR 配置：

- `Enable Manual Vision Override`
- `Vision Base URL`
- `Vision API Key`
- `Vision Model Name`
- `Vision Prompt`

适合这些场景：

- 你的文本模型和图片模型不是同一个
- 你想通过 OpenRouter、OneAPI、Ollama 兼容网关或其他 OpenAI 风格代理做 OCR

## 使用方式

1. 通过工具栏按钮或 Chrome 快捷命令开启选择模式
2. 在目标内容上拖出一个矩形区域
3. 如果有可读取的 DOM 文本，TuringAnchor 会翻译提取出来的文本
4. 如果没有可用 DOM 文本，TuringAnchor 会对该区域截图，并把图片裁剪结果送到配置好的视觉链路
5. 可以拖动结果面板标题栏来移动位置
6. 点击 `x` 关闭单个面板，或者直接退出选择模式

行为说明：

- DOM 提取按文本节点粒度进行：只有与选区相交的文字会被翻译，相邻段落不会被整块带入；但部分框选某一行时，该行所在的文本节点仍会整体包含（不做像素级裁字）。
- 如果 `keepPanelsOnDisable` 关闭，退出选择模式时会清掉当前面板。
- 图片 / PDF 翻译看到的只是当前可见区域的截图，不是整张页面或整份离屏文档。

## PDF 行为

`pdf-scroll-bridge.js` 会尝试把滚轮事件转发给暴露 `pdf-viewer` 的兼容页面，这样在覆盖层开启时，PDF 仍尽量可以继续滚动。

但要注意：

- 它依赖目标页面真的暴露出兼容的 viewer 或 scroller
- 浏览器受保护页面仍然可能阻止注入
- PDF 翻译本质上仍是对当前可见区域做截图 OCR

## 隐私说明

- TuringAnchor 只会把你选中的文本或截图裁剪区域发送给你自己配置的服务商
- API Key 只保存在当前浏览器本地的 `chrome.storage.local` 中，不会再同步到其他浏览器
- 如果设备或浏览器配置会被多人共用，建议在 Provider 侧做好密钥限制和轮换

## 权限说明

当前 `manifest.json` 申请了这些权限：

- `storage`
- `activeTab`
- `scripting`
- `http://*/*` 和 `https://*/*`

和大多数 Chrome 扩展一样，它不能在 `chrome://*` 页面、Chrome 应用商店等受限页面正常工作。

## 开发

项目结构：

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

文件职责：

- `background.js`：Provider 路由、API 请求、徽标状态、截图、OCR 分发
- `settings.js`：background 与设置页共享的默认配置、存储助手与密钥迁移逻辑
- `content.js`：框选覆盖层、DOM 文本提取、会话创建、面板生命周期
- `content.css`：覆盖层、滚动边栏、面板样式
- `pdf-scroll-bridge.js`：页面上下文里的 PDF 滚轮事件转发
- `options.html` 和 `options.js`：设置页 UI、本地 API Key 存储，以及可同步的普通偏好持久化

快速语法检查：

```bash
npm run check:syntax
```

密钥扫描：

```bash
npm run check:secrets
```

可选的本地 pre-commit hook 安装：

```bash
npm run hooks:install
```

如果扫描器误报了你有意保留的测试数据或占位内容，可以在对应行加上 `secret-scan: allow`，或者在文件任意位置加上 `secret-scan: allow-file`。

当前仓库作为 unpacked extension 运行时，不需要额外的 bundling 步骤。
