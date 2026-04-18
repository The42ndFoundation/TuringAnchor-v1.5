const DEFAULT_SETTINGS = {
  provider: "mymemory",
  apiKey: "",
  googleApiKey: "",
  libreApiKey: "",
  aiApiKey: "",
  libreEndpoint: "http://127.0.0.1:5050",
  aiEndpoint: "https://api.openai.com/v1",
  aiModel: "",
  aiSystemPrompt: "",
  useCustomOcr: false,
  ocrEndpoint: "https://api.openai.com/v1",
  ocrApiKey: "",
  ocrModel: "",
  ocrSystemPrompt: "",
  myMemoryEmail: "",
  geminiApiKey: "",
  geminiModel: "gemini-1.5-flash",
  zhipuApiKey: "",
  zhipuModel: "glm-4v",
  openaiApiKey: "",
  openaiModel: "gpt-4o-mini",
  claudeApiKey: "",
  claudeModel: "claude-3-5-sonnet-20240620",
  qwenApiKey: "",
  qwenModel: "qwen-vl-plus",
  minimaxApiKey: "",
  minimaxModel: "abab6.5s-chat",
  sourceLanguage: "auto",
  targetLanguage: "zh-CN"
};

const SECRET_SETTINGS_DEFAULTS = {
  apiKey: "",
  googleApiKey: "",
  libreApiKey: "",
  aiApiKey: "",
  ocrApiKey: "",
  geminiApiKey: "",
  zhipuApiKey: "",
  openaiApiKey: "",
  claudeApiKey: "",
  qwenApiKey: "",
  minimaxApiKey: ""
};

const SECRET_STORAGE_KEYS = Object.keys(SECRET_SETTINGS_DEFAULTS);
let secretMigrationPromise = null;

const OCR_LANGUAGE_MAP = {
  en: "eng",
  "zh-CN": "chi_sim",
  "zh-Hans": "chi_sim",
  ja: "jpn",
  ko: "kor",
  fr: "fra",
  es: "spa",
  de: "deu",
  it: "ita",
  pt: "por",
  ru: "rus"
};

// No offscreen document needed for Vision API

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

async function translateText(text) {
  const cleanedText = typeof text === "string" ? text.trim() : "";
  if (!cleanedText) {
    throw new Error("No text was found inside the selected region.");
  }

  const settings = await storageGet(DEFAULT_SETTINGS);
  const provider = settings.provider || DEFAULT_SETTINGS.provider;
  const sourceLanguage = normalizeProviderLanguageCode(
    provider,
    normalizeSourceLanguage(settings.sourceLanguage),
    true
  );
  const targetLanguage = normalizeProviderLanguageCode(
    provider,
    settings.targetLanguage || DEFAULT_SETTINGS.targetLanguage,
    false
  );
  const effectiveSourceLanguage =
    provider === "mymemory"
      ? resolveMyMemorySourceLanguage(sourceLanguage, cleanedText)
      : sourceLanguage;
  let translatedText = "";

  switch (provider) {
    case "google":
      translatedText = await translateWithGoogle(
        cleanedText,
        targetLanguage,
        settings.googleApiKey || settings.apiKey
      );
      break;
    case "libretranslate":
      translatedText = await translateWithLibreTranslate(
        cleanedText,
        sourceLanguage,
        targetLanguage,
        settings.libreEndpoint,
        settings.libreApiKey
      );
      break;
    case "mymemory":
      translatedText = await translateWithMyMemory(
        cleanedText,
        effectiveSourceLanguage,
        targetLanguage,
        settings.myMemoryEmail
      );
      break;
    case "openai":
      translatedText = await translateWithOpenAICompatible(
        cleanedText,
        sourceLanguage,
        targetLanguage,
        settings.aiEndpoint,
        settings.aiModel,
        settings.aiApiKey || settings.apiKey,
        settings.aiSystemPrompt
      );
      break;
    case "openai-v1":
      translatedText = await translateWithOpenAICompatible(
        cleanedText,
        sourceLanguage,
        targetLanguage,
        "https://api.openai.com/v1",
        settings.openaiModel || "gpt-4o-mini",
        settings.openaiApiKey || settings.apiKey,
        settings.aiSystemPrompt
      );
      break;
    case "gemini":
      translatedText = await translateWithOpenAICompatible(
        cleanedText,
        sourceLanguage,
        targetLanguage,
        "https://generativelanguage.googleapis.com/v1beta/openai",
        settings.geminiModel || "gemini-1.5-flash",
        settings.geminiApiKey || settings.apiKey,
        settings.aiSystemPrompt
      );
      break;
    case "claude":
      translatedText = await translateWithClaudeText(
        cleanedText,
        sourceLanguage,
        targetLanguage,
        settings.claudeApiKey || settings.apiKey,
        settings.claudeModel || "claude-3-5-sonnet-20240620",
        settings.aiSystemPrompt
      );
      break;
    case "qwen":
      translatedText = await translateWithOpenAICompatible(
        cleanedText,
        sourceLanguage,
        targetLanguage,
        "https://dashscope.aliyuncs.com/compatible-mode/v1",
        settings.qwenModel || "qwen-vl-plus",
        settings.qwenApiKey || settings.apiKey,
        settings.aiSystemPrompt
      );
      break;
    case "zhipu":
      translatedText = await translateWithOpenAICompatible(
        cleanedText,
        sourceLanguage,
        targetLanguage,
        "https://open.bigmodel.cn/api/paas/v4",
        settings.zhipuModel || "glm-4",
        settings.zhipuApiKey || settings.apiKey,
        settings.aiSystemPrompt
      );
      break;
    default:
      throw new Error(`Unsupported translation provider: ${provider}`);
  }

  return {
    translatedText: decodeEntities(translatedText),
    targetLanguage
  };
}

async function translateWithGoogle(text, targetLanguage, apiKeyValue) {
  const apiKey = (apiKeyValue || "").trim();
  if (!apiKey) {
    throw new Error("Add your Google Cloud Translation API key in the TuringAnchor options page first.");
  }

  const response = await fetch(`https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      q: text,
      target: targetLanguage,
      format: "text"
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(extractErrorMessage(payload, response.status));
  }

  const translatedText =
    payload &&
    payload.data &&
    payload.data.translations &&
    payload.data.translations[0] &&
    payload.data.translations[0].translatedText;

  if (!translatedText) {
    throw new Error("The translation service returned an empty response.");
  }

  return translatedText;
}

async function translateWithLibreTranslate(text, sourceLanguage, targetLanguage, endpointValue, apiKeyValue) {
  const endpoint = normalizeBaseUrl(endpointValue || DEFAULT_SETTINGS.libreEndpoint);
  if (!endpoint) {
    throw new Error("Use an https LibreTranslate endpoint, or a local loopback http endpoint such as http://127.0.0.1:5050.");
  }

  const body = new URLSearchParams({
    q: text,
    source: sourceLanguage,
    target: targetLanguage,
    format: "text"
  });
  const apiKey = (apiKeyValue || "").trim();
  if (apiKey) {
    body.set("api_key", apiKey);
  }

  const response = await fetch(`${endpoint}/translate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(extractErrorMessage(payload, response.status));
  }

  const translatedText = payload && payload.translatedText;
  if (!translatedText) {
    throw new Error("LibreTranslate returned an empty response.");
  }

  return translatedText;
}

async function translateWithMyMemory(text, sourceLanguage, targetLanguage, emailValue) {
  const url = new URL("https://api.mymemory.translated.net/get");
  url.searchParams.set("q", text);
  url.searchParams.set("langpair", `${sourceLanguage}|${targetLanguage}`);
  url.searchParams.set("mt", "1");

  const email = (emailValue || "").trim();
  if (email) {
    url.searchParams.set("de", email);
  }

  const response = await fetch(url.toString(), {
    method: "GET"
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(extractErrorMessage(payload, response.status));
  }

  const translatedText =
    payload &&
    payload.responseData &&
    payload.responseData.translatedText;

  if (!translatedText) {
    throw new Error("MyMemory returned an empty response.");
  }

  return translatedText;
}

async function translateWithOpenAICompatible(
  text,
  sourceLanguage,
  targetLanguage,
  endpointValue,
  modelValue,
  apiKeyValue,
  systemPromptValue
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

  const sourceLabel = sourceLanguage === "auto" ? "the source language automatically detected from the text" : sourceLanguage;
  const systemPrompt = (systemPromptValue || "").trim() || "You are a translation engine. Return only the translated text with no explanations, quotes, or labels.";
  const userPrompt = [
    `Translate the following text from ${sourceLabel} to ${targetLanguage}.`,
    "Preserve meaning, tone, names, and formatting as much as possible.",
    "Return only the translation.",
    "",
    text
  ].join("\n");

  const response = await fetch(`${endpoint}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content: systemPrompt
        },
        {
          role: "user",
          content: userPrompt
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

  const model = (modelValue || "").trim() || "claude-3-5-sonnet-20240620";
  const sourceLabel =
    sourceLanguage === "auto"
      ? "the source language automatically detected from the text"
      : sourceLanguage;
  const systemPrompt =
    (systemPromptValue || "").trim() ||
    "You are a translation engine. Return only the translated text with no explanations, quotes, or labels.";

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      system: systemPrompt,
      messages: [
        {
          role: "user",
          content: [
            `Translate the following text from ${sourceLabel} to ${targetLanguage}.`,
            "Preserve meaning, tone, names, and formatting as much as possible.",
            "Return only the translation.",
            "",
            text
          ].join("\n")
        }
      ]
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
  systemPromptValue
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

  const sourceLabel = sourceLanguage === "auto" ? "the source language detected from the image" : sourceLanguage;
  const systemPrompt = (systemPromptValue || "").trim() || "You are an expert OCR and translation engine. Identify and translate all text visible in this selection, including large titles, headers, and stylized fonts. Return only the translated text, preserving paragraph breaks.";

  const response = await fetch(`${endpoint}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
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
              text: [
                `Read any visible text inside this selected image region and translate it from ${sourceLabel} to ${targetLanguage}.`,
                "Return only the translated text.",
                "Preserve paragraph breaks and sentence order.",
                "Do not add explanations, notes, or labels."
              ].join("\n")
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
  const [header, base64Data] = imageDataUrl.split(",");
  const mediaType = header.match(/:(.*?);/)[1];

  const payload = {
    model: model || "claude-3-5-sonnet-20240620",
    max_tokens: 1024,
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
            text: `${systemPrompt || "Translate the text in the image into " + targetLanguage + ". Only return the translated text. Maintain original layout as much as possible."}\nSource language: ${sourceLanguage || "auto"}\nTarget language: ${targetLanguage}`
          }
        ]
      }
    ]
  };

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Claude Vision API error: ${response.status} - ${errorBody}`);
  }

  const data = await response.json();
  const translatedTextResult = data.content?.[0]?.text || "";
  return translatedTextResult;
}

async function captureAndOcr(message, sender) {
  const captureRequest = validateCaptureRequest(message, sender);
  const settings = await storageGet(DEFAULT_SETTINGS);
  const provider = settings.provider || DEFAULT_SETTINGS.provider;
  const sourceLanguage = normalizeProviderLanguageCode(
    provider,
    normalizeSourceLanguage(settings.sourceLanguage),
    true
  );
  const targetLanguage = normalizeProviderLanguageCode(
    provider,
    settings.targetLanguage || DEFAULT_SETTINGS.targetLanguage,
    false
  );

  const imageDataUrl = await captureSelectionImage(
    captureRequest.windowId,
    captureRequest.selectionRect,
    captureRequest.viewportSize,
    message.frameOffset
  );

  // Intelligent OCR settings resolution
  const useManual = Boolean(settings.useCustomOcr);
  const ocrSettings = useManual
    ? {
        endpoint: settings.ocrEndpoint,
        apiKey: settings.ocrApiKey,
        model: settings.ocrModel,
        systemPrompt: settings.ocrSystemPrompt
      }
    : resolveAutomaticOcrSettings(provider, settings);

  if (ocrSettings.apiKey && ocrSettings.model && ocrSettings.endpoint) {
    let translatedText;
    if (provider === "claude" && !useManual) {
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
        ocrSettings.systemPrompt
      );
    }
    
    return {
      translatedText: decodeEntities(translatedText),
      targetLanguage
    };
  }

  throw new Error(
    "Please configure Vision AI settings in TuringAnchor Options. " +
    "An API key and compatible model (like google/gemma-3-27b-it:free on OpenRouter) are required for image and PDF translation."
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

async function storageGet(defaults) {
  await ensureSecretStorageMigration();
  const [syncSettings, localSecrets] = await Promise.all([
    storageAreaGet(chrome.storage.sync, defaults),
    storageAreaGet(chrome.storage.local, SECRET_SETTINGS_DEFAULTS)
  ]);

  return {
    ...syncSettings,
    ...localSecrets
  };
}

function storageAreaGet(area, defaults) {
  return new Promise((resolve) => {
    area.get(defaults, resolve);
  });
}

function storageAreaSet(area, values) {
  return new Promise((resolve) => {
    area.set(values, resolve);
  });
}

function storageAreaRemove(area, keys) {
  return new Promise((resolve) => {
    area.remove(keys, resolve);
  });
}

function ensureSecretStorageMigration() {
  if (!secretMigrationPromise) {
    secretMigrationPromise = migrateLegacySecrets().catch((error) => {
      console.warn("TuringAnchor failed to migrate local secrets.", error);
    });
  }

  return secretMigrationPromise;
}

async function migrateLegacySecrets() {
  const [syncSecrets, localSecrets] = await Promise.all([
    storageAreaGet(chrome.storage.sync, SECRET_SETTINGS_DEFAULTS),
    storageAreaGet(chrome.storage.local, SECRET_SETTINGS_DEFAULTS)
  ]);

  const nextLocalSecrets = {};
  let hasLegacySecrets = false;

  for (const key of SECRET_STORAGE_KEYS) {
    const syncValue = typeof syncSecrets[key] === "string"
      ? syncSecrets[key].trim()
      : "";
    const localValue = typeof localSecrets[key] === "string"
      ? localSecrets[key].trim()
      : "";

    if (!syncValue) {
      continue;
    }

    hasLegacySecrets = true;
    if (!localValue) {
      nextLocalSecrets[key] = syncValue;
    }
  }

  const tasks = [];
  if (Object.keys(nextLocalSecrets).length > 0) {
    tasks.push(storageAreaSet(chrome.storage.local, nextLocalSecrets));
  }

  if (hasLegacySecrets) {
    tasks.push(storageAreaRemove(chrome.storage.sync, SECRET_STORAGE_KEYS));
  }

  await Promise.all(tasks);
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
  const bitmap = await createImageBitmap(screenshotBlob);
  const scaleX = bitmap.width / viewportSize.width;
  const scaleY = bitmap.height / viewportSize.height;
  const padding = 12;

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

function resolveMyMemorySourceLanguage(sourceLanguage, text) {
  if (sourceLanguage && sourceLanguage !== "auto") {
    return sourceLanguage;
  }

  const inferredLanguage = inferMyMemorySourceLanguage(text);
  if (inferredLanguage) {
    return inferredLanguage;
  }

  throw new Error("MyMemory could not infer the source language. Set Source language to a concrete code such as en, ja, or zh-CN.");
}

function inferMyMemorySourceLanguage(text) {
  const sample = String(text || "").trim();
  if (!sample) {
    return "";
  }

  if (/[\uac00-\ud7af]/.test(sample)) {
    return "ko";
  }

  if (/[\u3040-\u30ff]/.test(sample)) {
    return "ja";
  }

  if (/[\u4e00-\u9fff]/.test(sample)) {
    return "zh-CN";
  }

  if (/[\u0400-\u04ff]/.test(sample)) {
    return "ru";
  }

  if (/[A-Za-z\u00c0-\u024f]/.test(sample)) {
    return "en";
  }

  return "";
}

function normalizeProviderLanguageCode(provider, languageCode, isSource) {
  const normalized = (languageCode || "").trim();
  if (!normalized) {
    return normalized;
  }

  if (provider === "libretranslate") {
    if (isSource && normalized === "auto") {
      return "auto";
    }

    if (normalized === "zh-CN") {
      return "zh-Hans";
    }
  }

  return normalized;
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

  switch (provider) {
    case "zhipu":
      return {
        endpoint: "https://open.bigmodel.cn/api/paas/v4",
        apiKey: settings.zhipuApiKey || genericKey,
        model: "glm-4v-flash",
        systemPrompt: settings.aiSystemPrompt || ""
      };
    case "gemini":
      return {
        endpoint: "https://generativelanguage.googleapis.com/v1beta/openai",
        apiKey: settings.geminiApiKey || genericKey,
        model: settings.geminiModel || "gemini-1.5-flash",
        systemPrompt: settings.aiSystemPrompt || ""
      };
    case "openai-v1":
      return {
        endpoint: "https://api.openai.com/v1",
        apiKey: settings.openaiApiKey || genericKey,
        model: settings.openaiModel || "gpt-4o-mini",
        systemPrompt: settings.aiSystemPrompt || ""
      };
    case "openai":
      return {
        endpoint: settings.aiEndpoint || DEFAULT_SETTINGS.aiEndpoint,
        apiKey: settings.aiApiKey || genericKey,
        model: settings.aiModel || "",
        systemPrompt: settings.aiSystemPrompt || ""
      };
    case "claude":
      return {
        endpoint: "https://api.anthropic.com",
        apiKey: settings.claudeApiKey || genericKey,
        model: settings.claudeModel || "claude-3-5-sonnet-20240620",
        systemPrompt: settings.aiSystemPrompt || ""
      };
    case "qwen":
      return {
        endpoint: "https://dashscope.aliyuncs.com/compatible-mode/v1",
        apiKey: settings.qwenApiKey || genericKey,
        model: settings.qwenModel || "qwen-vl-plus",
        systemPrompt: settings.aiSystemPrompt || ""
      };
    case "minimax":
      return {
        endpoint: "https://api.minimax.chat/v1/text_generation_v2",
        apiKey: settings.minimaxApiKey || genericKey,
        model: settings.minimaxModel || "abab6.5s-chat",
        systemPrompt: settings.aiSystemPrompt || ""
      };
    default:
      return {
        endpoint: settings.aiEndpoint || DEFAULT_SETTINGS.aiEndpoint,
        apiKey: genericKey || "",
        model: settings.aiModel || "",
        systemPrompt: settings.aiSystemPrompt || ""
      };
  }
}

function decodeEntities(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&#x2F;/g, "/");
}
