importScripts("settings.js");

const REQUEST_TIMEOUT_MS = 45000;

const LANGUAGE_NAMES = {
  auto: "the source language (auto-detect)",
  en: "English",
  "zh-CN": "Simplified Chinese",
  "zh-Hans": "Simplified Chinese",
  "zh-TW": "Traditional Chinese",
  "zh-Hant": "Traditional Chinese",
  ja: "Japanese",
  ko: "Korean",
  fr: "French",
  es: "Spanish",
  de: "German",
  it: "Italian",
  pt: "Portuguese",
  ru: "Russian"
};

function languageDisplayName(code) {
  const normalized = String(code || "").trim();
  if (!normalized) return "the target language";
  return LANGUAGE_NAMES[normalized] || normalized;
}

function buildTranslationSystemPrompt(sourceLanguage, targetLanguage, override) {
  const trimmedOverride = (override || "").trim();
  if (trimmedOverride) return trimmedOverride;
  const targetName = languageDisplayName(targetLanguage);
  // "If already in the target language, return it unchanged" stops the model
  // from continuing/completing same-language text instead of translating.
  return `You are a professional translator. Translate the user's message into ${targetName}. If the message is already written in ${targetName}, return it unchanged. Never continue, complete, summarize, or answer the message — only translate it. Output only the translated text, with no preface, notes, or explanation.`;
}

// Providers that speak the OpenAI chat-completions protocol. `chatPath`
// overrides the default "/chat/completions" path for providers (MiniMax)
// that expose a compatible payload on a non-standard route.
const OPENAI_COMPATIBLE_PROVIDERS = {
  openai: {
    endpointSetting: "aiEndpoint",
    apiKeySetting: "aiApiKey",
    modelSetting: "aiModel",
    defaultModel: ""
  },
  "openai-v1": {
    endpoint: "https://api.openai.com/v1",
    apiKeySetting: "openaiApiKey",
    modelSetting: "openaiModel",
    defaultModel: "gpt-4o-mini"
  },
  gemini: {
    endpoint: "https://generativelanguage.googleapis.com/v1beta/openai",
    apiKeySetting: "geminiApiKey",
    modelSetting: "geminiModel",
    defaultModel: "gemini-1.5-flash"
  },
  deepseek: {
    endpoint: "https://api.deepseek.com/v1",
    apiKeySetting: "deepseekApiKey",
    modelSetting: "deepseekModel",
    defaultModel: "deepseek-chat"
  },
  qwen: {
    endpoint: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    apiKeySetting: "qwenApiKey",
    modelSetting: "qwenModel",
    defaultModel: "qwen-vl-plus"
  },
  zhipu: {
    endpoint: "https://open.bigmodel.cn/api/paas/v4",
    apiKeySetting: "zhipuApiKey",
    modelSetting: "zhipuModel",
    defaultModel: "glm-4"
  },
  minimax: {
    endpoint: "https://api.minimax.chat/v1",
    chatPath: "/text/chatcompletion_v2",
    apiKeySetting: "minimaxApiKey",
    modelSetting: "minimaxModel",
    defaultModel: "abab6.5s-chat"
  }
};

chrome.action.setBadgeBackgroundColor({ color: "#2563eb" });

chrome.action.onClicked.addListener(async (tab) => {
  await toggleSelectionModeForTab(tab);
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  await refreshBadge(tabId);
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
  if (changeInfo.status === "loading") {
    await updateBadge(tabId, false);
    return;
  }

  if (changeInfo.status === "complete") {
    await refreshBadge(tabId);
  }
});

ensureSecretStorageMigration();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "TA_TRANSLATE_TEXT") {
    translateText(message.text)
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "TA_CAPTURE_AND_OCR") {
    captureAndOcr(message, sender)
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "TA_SELECTION_MODE_CHANGED" && sender.tab && sender.tab.id) {
    updateBadge(sender.tab.id, Boolean(message.selectionMode)).catch((error) => {
      console.warn("TuringAnchor failed to sync badge state.", error);
    });
  }

  return false;
});

async function refreshBadge(tabId) {
  try {
    const response = await sendTabMessage(tabId, { type: "TA_GET_SELECTION_MODE_STATE" });
    await updateBadge(tabId, Boolean(response && response.selectionMode));
  } catch (error) {
    await updateBadge(tabId, false);
  }
}

async function updateBadge(tabId, isActive) {
  await chrome.action.setBadgeText({
    tabId,
    text: isActive ? "ON" : ""
  });
}

async function toggleSelectionModeForTab(tab) {
  if (!tab || !tab.id) {
    return;
  }

  try {
    const response = await sendTabMessage(tab.id, { type: "TA_TOGGLE_SELECTION_MODE" });
    await updateBadge(tab.id, Boolean(response && response.selectionMode));
  } catch (error) {
    try {
      await injectContentScripts(tab.id);
      const retryResponse = await sendTabMessage(tab.id, { type: "TA_TOGGLE_SELECTION_MODE" });
      await updateBadge(tab.id, Boolean(retryResponse && retryResponse.selectionMode));
    } catch (injectError) {
      console.warn("TuringAnchor could not inject into this tab.", injectError);
      await updateBadge(tab.id, false);
    }
  }
}

async function injectContentScripts(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    world: "MAIN",
    files: ["pdf-scroll-bridge.js"]
  });
  await chrome.scripting.insertCSS({
    target: { tabId, allFrames: true },
    files: ["content.css"]
  });
  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    files: ["content.js"]
  });
}

async function fetchWithTimeout(url, options) {
  try {
    return await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
  } catch (error) {
    if (error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new Error(`The request timed out after ${Math.round(REQUEST_TIMEOUT_MS / 1000)}s. Check the provider endpoint and your network.`);
    }
    throw error;
  }
}

async function translateText(text) {
  const cleanedText = typeof text === "string" ? text.trim() : "";
  if (!cleanedText) {
    throw new Error("No text was found inside the selected region.");
  }

  const settings = await getStoredSettings();
  const provider = settings.provider || DEFAULT_SETTINGS.provider;
  const sourceLanguage = normalizeSourceLanguage(settings.sourceLanguage);
  const targetLanguage = settings.targetLanguage || DEFAULT_SETTINGS.targetLanguage;
  let translatedText = "";

  // Custom system prompt only applies to the universal proxy provider;
  // built-in providers always use the auto-generated translation prompt.
  const systemPromptOverride = provider === "openai" ? settings.aiSystemPrompt : "";

  const compatProvider = OPENAI_COMPATIBLE_PROVIDERS[provider];
  if (compatProvider) {
    translatedText = await translateWithOpenAICompatible(
      cleanedText,
      sourceLanguage,
      targetLanguage,
      resolveCompatEndpoint(compatProvider, settings),
      resolveCompatModel(compatProvider, settings),
      resolveCompatApiKey(compatProvider, settings),
      systemPromptOverride,
      compatProvider.chatPath
    );
  } else if (provider === "claude") {
    translatedText = await translateWithClaudeText(
      cleanedText,
      sourceLanguage,
      targetLanguage,
      settings.claudeApiKey || settings.apiKey,
      settings.claudeModel || DEFAULT_CLAUDE_MODEL,
      ""
    );
  } else {
    throw new Error(`Unsupported translation provider: ${provider}. Open the TuringAnchor options page and choose an AI provider.`);
  }

  return {
    translatedText: decodeEntities(translatedText),
    targetLanguage
  };
}

function resolveCompatEndpoint(compatProvider, settings) {
  if (compatProvider.endpointSetting) {
    return settings[compatProvider.endpointSetting] || DEFAULT_SETTINGS[compatProvider.endpointSetting];
  }

  return compatProvider.endpoint;
}

function resolveCompatModel(compatProvider, settings) {
  const configured = compatProvider.modelSetting ? settings[compatProvider.modelSetting] : "";
  return configured || compatProvider.defaultModel;
}

function resolveCompatApiKey(compatProvider, settings) {
  const configured = compatProvider.apiKeySetting ? settings[compatProvider.apiKeySetting] : "";
  return configured || settings.apiKey;
}

async function translateWithOpenAICompatible(
  text,
  sourceLanguage,
  targetLanguage,
  endpointValue,
  modelValue,
  apiKeyValue,
  systemPromptValue,
  chatPathValue
) {
  const apiKey = (apiKeyValue || "").trim();
  if (!apiKey) {
    throw new Error("Add your AI provider API key in the TuringAnchor options page first.");
  }

  const model = (modelValue || "").trim();
  if (!model) {
    throw new Error("Add a model name for the OpenAI-compatible provider.");
  }

  const endpoint = normalizeBaseUrl(endpointValue || DEFAULT_SETTINGS.aiEndpoint);
  if (!endpoint) {
    throw new Error("Use an https OpenAI-compatible base URL, or a local loopback http endpoint.");
  }

  const chatPath = chatPathValue || "/chat/completions";
  const systemPrompt = buildTranslationSystemPrompt(sourceLanguage, targetLanguage, systemPromptValue);

  const response = await fetchWithTimeout(`${endpoint}${chatPath}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: text }
      ]
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(extractErrorMessage(payload, response.status));
  }

  const translatedText = extractChatCompletionText(payload);
  if (!translatedText) {
    throw new Error("The AI provider returned an empty response.");
  }

  return translatedText;
}

async function translateWithClaudeText(
  text,
  sourceLanguage,
  targetLanguage,
  apiKeyValue,
  modelValue,
  systemPromptValue
) {
  const apiKey = (apiKeyValue || "").trim();
  if (!apiKey) {
    throw new Error("Add your Anthropic API key in the TuringAnchor options page first.");
  }

  const model = (modelValue || "").trim() || DEFAULT_CLAUDE_MODEL;
  const systemPrompt = buildTranslationSystemPrompt(sourceLanguage, targetLanguage, systemPromptValue);

  const response = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true"
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      system: systemPrompt,
      messages: [{ role: "user", content: text }]
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(extractErrorMessage(payload, response.status));
  }

  const translatedText = extractClaudeText(payload);
  if (!translatedText) {
    throw new Error("Claude returned an empty response.");
  }

  return translatedText;
}

async function translateImageWithOpenAICompatible(
  imageDataUrl,
  sourceLanguage,
  targetLanguage,
  endpointValue,
  modelValue,
  apiKeyValue,
  systemPromptValue,
  chatPathValue
) {
  const apiKey = (apiKeyValue || "").trim();
  if (!apiKey) {
    throw new Error("Add your Image/PDF OCR API key in the TuringAnchor options page first.");
  }

  const model = (modelValue || "").trim();
  if (!model) {
    throw new Error("Add a vision-capable OCR model in the TuringAnchor options page first.");
  }

  const endpoint = normalizeBaseUrl(endpointValue || DEFAULT_SETTINGS.ocrEndpoint);
  if (!endpoint) {
    throw new Error("Use an https Image/PDF OCR base URL, or a local loopback http endpoint.");
  }

  const chatPath = chatPathValue || "/chat/completions";
  const targetLabel = languageDisplayName(targetLanguage);
  const trimmedOverride = (systemPromptValue || "").trim();
  const systemPrompt = trimmedOverride
    || `You are a professional OCR translator. Read the text in the image and translate it into ${targetLabel}. Output only the translation, nothing else.`;

  const response = await fetchWithTimeout(`${endpoint}${chatPath}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      messages: [
        {
          role: "system",
          content: systemPrompt
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Translate the text in this image into ${targetLabel}.`
            },
            {
              type: "image_url",
              image_url: {
                url: imageDataUrl
              }
            }
          ]
        }
      ]
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(extractErrorMessage(payload, response.status));
  }

  const translatedText = extractChatCompletionText(payload);
  if (!translatedText) {
    throw new Error("The OCR model returned an empty response.");
  }

  return translatedText;
}

async function translateImageWithClaude(
  imageDataUrl,
  sourceLanguage,
  targetLanguage,
  apiKey,
  model,
  systemPrompt
) {
  const [header, base64Data] = String(imageDataUrl || "").split(",");
  const mediaTypeMatch = header ? header.match(/:(.*?);/) : null;
  if (!mediaTypeMatch || !base64Data) {
    throw new Error("TuringAnchor could not parse the captured image data.");
  }
  const mediaType = mediaTypeMatch[1];

  const payload = {
    model: model || DEFAULT_CLAUDE_MODEL,
    max_tokens: 4096,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: mediaType,
              data: base64Data
            }
          },
          {
            type: "text",
            text: `Translate the text in this image into ${languageDisplayName(targetLanguage)}. Output only the translation, nothing else.`
          }
        ]
      }
    ]
  };

  const response = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true"
    },
    body: JSON.stringify(payload)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(extractErrorMessage(data, response.status));
  }

  return extractClaudeText(data);
}

// OCR-only: the vision model reads and returns the raw text from the image
// without translating. The extracted text is then handed to the configured
// text provider for translation (two-stage pipeline).
async function extractImageTextWithOpenAICompatible(
  imageDataUrl,
  endpointValue,
  modelValue,
  apiKeyValue,
  systemPromptValue,
  chatPathValue
) {
  const apiKey = (apiKeyValue || "").trim();
  if (!apiKey) {
    throw new Error("Add your Vision API key in the TuringAnchor options page first.");
  }

  const model = (modelValue || "").trim();
  if (!model) {
    throw new Error("Add a vision-capable model in the Vision Override section first.");
  }

  const endpoint = normalizeBaseUrl(endpointValue || DEFAULT_SETTINGS.ocrEndpoint);
  if (!endpoint) {
    throw new Error("Use an https Vision base URL, or a local loopback http endpoint.");
  }

  const chatPath = chatPathValue || "/chat/completions";
  const systemPrompt = (systemPromptValue || "").trim()
    || "You are an OCR engine. Extract and return all the text visible in the image exactly as written. Do not translate, summarize, explain, or add anything. Ignore text that is only partially visible at the edges. Output only the extracted text.";

  const response = await fetchWithTimeout(`${endpoint}${chatPath}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        {
          role: "system",
          content: systemPrompt
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Extract all readable text from this image exactly as it appears. Do not translate it."
            },
            {
              type: "image_url",
              image_url: {
                url: imageDataUrl
              }
            }
          ]
        }
      ]
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(extractErrorMessage(payload, response.status));
  }

  const extractedText = extractChatCompletionText(payload);
  if (!extractedText) {
    throw new Error("The vision model did not return any text from the image.");
  }

  return extractedText;
}

async function captureAndOcr(message, sender) {
  const captureRequest = validateCaptureRequest(message, sender);
  const settings = await getStoredSettings();
  const provider = settings.provider || DEFAULT_SETTINGS.provider;
  const sourceLanguage = normalizeSourceLanguage(settings.sourceLanguage);
  const targetLanguage = settings.targetLanguage || DEFAULT_SETTINGS.targetLanguage;

  const imageDataUrl = await captureSelectionImage(
    captureRequest.windowId,
    captureRequest.selectionRect,
    captureRequest.viewportSize,
    message.frameOffset
  );

  const useManual = Boolean(settings.useCustomOcr);

  // Two-stage pipeline: the vision model only extracts the raw text from the
  // image, then the configured text provider (e.g. DeepSeek) translates it.
  // This lets a non-vision translator handle image/PDF content.
  if (useManual) {
    if (!(settings.ocrApiKey && settings.ocrModel && settings.ocrEndpoint)) {
      throw new Error(
        "Enable Manual Vision Override and fill in the Vision Base URL, API key, and model name for image and PDF translation."
      );
    }

    const extractedText = await extractImageTextWithOpenAICompatible(
      imageDataUrl,
      settings.ocrEndpoint,
      settings.ocrModel,
      settings.ocrApiKey,
      settings.ocrSystemPrompt
    );

    // Hand the extracted text to the normal text-translation pipeline.
    return await translateText(extractedText);
  }

  // Automatic path: a vision-capable provider reads AND translates in one call.
  const ocrSettings = resolveAutomaticOcrSettings(provider, settings);
  if (ocrSettings.apiKey && ocrSettings.model && ocrSettings.endpoint) {
    let translatedText;
    if (provider === "claude") {
      translatedText = await translateImageWithClaude(
        imageDataUrl,
        sourceLanguage,
        targetLanguage,
        ocrSettings.apiKey,
        ocrSettings.model,
        ocrSettings.systemPrompt
      );
    } else {
      translatedText = await translateImageWithOpenAICompatible(
        imageDataUrl,
        sourceLanguage,
        targetLanguage,
        ocrSettings.endpoint,
        ocrSettings.model,
        ocrSettings.apiKey,
        ocrSettings.systemPrompt,
        ocrSettings.chatPath
      );
    }

    return {
      translatedText: decodeEntities(translatedText),
      targetLanguage
    };
  }

  throw new Error(
    "This provider has no vision model for image/PDF translation. " +
    "Open TuringAnchor Options, enable Manual Vision Override, and add a vision-capable reader (e.g. glm-4v-flash)."
  );
}

function sendTabMessage(tabId, message) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }

      resolve(response);
    });
  });
}

function validateCaptureRequest(message, sender) {
  if (!sender.tab || typeof sender.tab.windowId !== "number") {
    throw new Error("TuringAnchor could not access the current tab for OCR.");
  }

  return {
    windowId: sender.tab.windowId,
    selectionRect: normalizeSelectionRect(message.selectionRect),
    viewportSize: normalizeViewportSize(message.viewportSize)
  };
}

function normalizeSelectionRect(rect) {
  if (!rect) {
    throw new Error("TuringAnchor did not receive a selection rectangle for OCR.");
  }

  return {
    left: Number(rect.left) || 0,
    top: Number(rect.top) || 0,
    width: Math.max(1, Number(rect.width) || 0),
    height: Math.max(1, Number(rect.height) || 0)
  };
}

function normalizeViewportSize(size) {
  if (!size) {
    throw new Error("TuringAnchor did not receive viewport information for OCR.");
  }

  return {
    width: Math.max(1, Number(size.width) || 0),
    height: Math.max(1, Number(size.height) || 0)
  };
}

async function captureSelectionImage(windowId, selectionRect, viewportSize, frameOffset) {
  const screenshotDataUrl = await chrome.tabs.captureVisibleTab(windowId, {
    format: "png"
  });
  const screenshotBlob = await fetch(screenshotDataUrl).then((response) => response.blob());
  let bitmap;
  try {
    bitmap = await createImageBitmap(screenshotBlob);
  } catch (error) {
    throw new Error("TuringAnchor failed to decode the captured screenshot.");
  }
  const scaleX = bitmap.width / viewportSize.width;
  const scaleY = bitmap.height / viewportSize.height;
  // Keep the crop margin tight: a generous padding drags neighboring lines
  // into the crop and the vision model happily translates them too.
  const padding = 4;

  const offsetX = (frameOffset && frameOffset.x) || 0;
  const offsetY = (frameOffset && frameOffset.y) || 0;

  const sourceLeft = clamp(Math.floor((selectionRect.left + offsetX - padding) * scaleX), 0, bitmap.width - 1);
  const sourceTop = clamp(Math.floor((selectionRect.top + offsetY - padding) * scaleY), 0, bitmap.height - 1);
  const sourceRight = clamp(Math.ceil((selectionRect.left + offsetX + selectionRect.width + padding) * scaleX), sourceLeft + 1, bitmap.width);
  const sourceBottom = clamp(Math.ceil((selectionRect.top + offsetY + selectionRect.height + padding) * scaleY), sourceTop + 1, bitmap.height);
  const cropWidth = Math.max(1, sourceRight - sourceLeft);
  const cropHeight = Math.max(1, sourceBottom - sourceTop);
  const canvas = new OffscreenCanvas(cropWidth, cropHeight);
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("TuringAnchor could not create an OCR canvas.");
  }

  context.drawImage(
    bitmap,
    sourceLeft,
    sourceTop,
    cropWidth,
    cropHeight,
    0,
    0,
    cropWidth,
    cropHeight
  );

  const croppedBlob = await canvas.convertToBlob({ type: "image/png" });
  return blobToDataUrl(croppedBlob);
}

async function blobToDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;

  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, index + chunkSize);
    binary += String.fromCharCode(...chunk);
  }

  return `data:${blob.type || "image/png"};base64,${btoa(binary)}`;
}

function normalizeSourceLanguage(value) {
  const normalized = (value || DEFAULT_SETTINGS.sourceLanguage).trim();
  return normalized || DEFAULT_SETTINGS.sourceLanguage;
}

function normalizeBaseUrl(value) {
  const normalized = String(value || "")
    .trim()
    .replace(/\/+$/, "");
  if (!normalized) {
    return "";
  }

  try {
    const url = new URL(normalized);
    const protocol = url.protocol.toLowerCase();
    if (protocol === "https:") {
      return url.toString().replace(/\/+$/, "");
    }

    if (protocol === "http:" && isLoopbackHostname(url.hostname)) {
      return url.toString().replace(/\/+$/, "");
    }
  } catch (error) {
    return "";
  }

  return "";
}

function isLoopbackHostname(hostname) {
  const normalized = String(hostname || "").toLowerCase();
  return normalized === "localhost" ||
    normalized === "127.0.0.1" ||
    normalized === "::1" ||
    normalized === "[::1]";
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function extractErrorMessage(payload, status) {
  if (payload && payload.error) {
    if (typeof payload.error === "string") {
      return payload.error;
    }

    if (payload.error.message) {
      return payload.error.message;
    }
  }

  if (payload && payload.responseDetails) {
    return payload.responseDetails;
  }

  if (payload && payload.message) {
    return payload.message;
  }

  return `Translation request failed with status ${status}.`;
}

function extractChatCompletionText(payload) {
  const choice =
    payload &&
    payload.choices &&
    payload.choices[0];

  if (!choice || !choice.message) {
    return "";
  }

  const content = choice.message.content;
  if (typeof content === "string") {
    return content.trim();
  }

  if (!Array.isArray(content)) {
    return "";
  }

  return content
    .map((item) => {
      if (!item) {
        return "";
      }

      if (typeof item === "string") {
        return item;
      }

      if (item.type === "text" && typeof item.text === "string") {
        return item.text;
      }

      return "";
    })
    .join("")
    .trim();
}

function extractClaudeText(payload) {
  const segments = Array.isArray(payload && payload.content) ? payload.content : [];
  return segments
    .map((segment) => {
      if (!segment) {
        return "";
      }

      if (typeof segment === "string") {
        return segment;
      }

      if (segment.type === "text" && typeof segment.text === "string") {
        return segment.text;
      }

      return "";
    })
    .join("")
    .trim();
}

function resolveAutomaticOcrSettings(provider, settings) {
  const genericKey = settings.ocrApiKey || settings.aiApiKey || settings.apiKey;

  // These providers have no vision-capable default model, so image/PDF
  // translation requires the manual Vision override instead.
  if (provider === "deepseek" || provider === "minimax") {
    return {
      endpoint: "",
      apiKey: "",
      model: "",
      systemPrompt: ""
    };
  }

  if (provider === "claude") {
    return {
      endpoint: "https://api.anthropic.com",
      apiKey: settings.claudeApiKey || genericKey,
      model: settings.claudeModel || DEFAULT_CLAUDE_MODEL,
      systemPrompt: ""
    };
  }

  const compatProvider = OPENAI_COMPATIBLE_PROVIDERS[provider];
  if (compatProvider) {
    // Zhipu's configurable text model (e.g. glm-4) is not vision-capable, so
    // OCR always uses its flash vision model regardless of the text setting.
    const model = provider === "zhipu"
      ? "glm-4v-flash"
      : resolveCompatModel(compatProvider, settings);

    return {
      endpoint: resolveCompatEndpoint(compatProvider, settings),
      apiKey: resolveCompatApiKey(compatProvider, settings) || genericKey,
      model,
      systemPrompt: "",
      chatPath: compatProvider.chatPath
    };
  }

  return {
    endpoint: settings.aiEndpoint || DEFAULT_SETTINGS.aiEndpoint,
    apiKey: genericKey || "",
    model: settings.aiModel || "",
    systemPrompt: ""
  };
}

function decodeEntities(value) {
  // Decode &amp; last so double-escaped sequences like &amp;lt; resolve correctly.
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&#x2F;/g, "/")
    .replace(/&amp;/g, "&");
}
