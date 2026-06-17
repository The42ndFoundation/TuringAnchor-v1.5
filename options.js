// Depends on settings.js (loaded first by options.html) for DEFAULT_SETTINGS,
// SECRET_STORAGE_KEYS, storage helpers, and getStoredSettings().

const form = document.getElementById("options-form");
const providerSelect = document.getElementById("provider");
const geminiApiKeyInput = document.getElementById("gemini-api-key");
const geminiModelInput = document.getElementById("gemini-model");
const zhipuApiKeyInput = document.getElementById("zhipu-api-key");
const zhipuModelInput = document.getElementById("zhipu-model");
const openaiApiKeyInput = document.getElementById("openai-api-key");
const openaiModelInput = document.getElementById("openai-model");
const deepseekApiKeyInput = document.getElementById("deepseek-api-key");
const deepseekModelInput = document.getElementById("deepseek-model");
const claudeApiKeyInput = document.getElementById("claude-api-key");
const claudeModelInput = document.getElementById("claude-model");
const qwenApiKeyInput = document.getElementById("qwen-api-key");
const qwenModelInput = document.getElementById("qwen-model");
const minimaxApiKeyInput = document.getElementById("minimax-api-key");
const minimaxModelInput = document.getElementById("minimax-model");

const aiEndpointInput = document.getElementById("ai-endpoint");
const aiApiKeyInput = document.getElementById("ai-api-key");
const aiModelInput = document.getElementById("ai-model");
const aiSystemPromptInput = document.getElementById("ai-system-prompt");

const ocrEndpointInput = document.getElementById("ocr-endpoint");
const ocrApiKeyInput = document.getElementById("ocr-api-key");
const ocrModelInput = document.getElementById("ocr-model");
const ocrSystemPromptInput = document.getElementById("ocr-system-prompt");
const useCustomOcrCheckbox = document.getElementById("use-custom-ocr");

const sourceLanguageInput = document.getElementById("source-language");
const targetLanguageSelect = document.getElementById("target-language");
const keepPanelsCheckbox = document.getElementById("keep-panels");
const statusElement = document.getElementById("status");
const providerGroups = document.querySelectorAll("[data-provider-group]");

let statusTimer = 0;

document.addEventListener("DOMContentLoaded", () => {
  loadOptions().catch((error) => {
    console.error("TuringAnchor failed to load options.", error);
    showStatus("Failed to load settings.", true);
  });
});
form.addEventListener("submit", saveOptions);
providerSelect.addEventListener("change", updateProviderVisibility);

async function loadOptions() {
  const settings = await getStoredSettings();
  providerSelect.value = settings.provider || DEFAULT_SETTINGS.provider;
  if (!providerSelect.value) {
    // Stored provider was removed from the dropdown (e.g. legacy mymemory).
    providerSelect.value = DEFAULT_SETTINGS.provider;
  }
  sourceLanguageInput.value = settings.sourceLanguage || "auto";
  targetLanguageSelect.value = settings.targetLanguage || "zh-CN";

  geminiApiKeyInput.value = settings.geminiApiKey || "";
  geminiModelInput.value = settings.geminiModel || DEFAULT_SETTINGS.geminiModel;
  zhipuApiKeyInput.value = settings.zhipuApiKey || "";
  zhipuModelInput.value = settings.zhipuModel || DEFAULT_SETTINGS.zhipuModel;
  openaiApiKeyInput.value = settings.openaiApiKey || "";
  openaiModelInput.value = settings.openaiModel || DEFAULT_SETTINGS.openaiModel;
  deepseekApiKeyInput.value = settings.deepseekApiKey || "";
  deepseekModelInput.value = settings.deepseekModel || DEFAULT_SETTINGS.deepseekModel;
  claudeApiKeyInput.value = settings.claudeApiKey || "";
  claudeModelInput.value = settings.claudeModel || DEFAULT_SETTINGS.claudeModel;
  qwenApiKeyInput.value = settings.qwenApiKey || "";
  qwenModelInput.value = settings.qwenModel || DEFAULT_SETTINGS.qwenModel;
  minimaxApiKeyInput.value = settings.minimaxApiKey || "";
  minimaxModelInput.value = settings.minimaxModel || DEFAULT_SETTINGS.minimaxModel;

  aiEndpointInput.value = settings.aiEndpoint || DEFAULT_SETTINGS.aiEndpoint;
  aiApiKeyInput.value = settings.aiApiKey || "";
  aiModelInput.value = settings.aiModel || "";
  aiSystemPromptInput.value = settings.aiSystemPrompt || "";

  ocrEndpointInput.value = settings.ocrEndpoint || DEFAULT_SETTINGS.ocrEndpoint;
  ocrApiKeyInput.value = settings.ocrApiKey || "";
  ocrModelInput.value = settings.ocrModel || "";
  ocrSystemPromptInput.value = settings.ocrSystemPrompt || "";
  useCustomOcrCheckbox.checked = Boolean(settings.useCustomOcr);

  keepPanelsCheckbox.checked = Boolean(settings.keepPanelsOnDisable);

  updateProviderVisibility();
}

async function saveOptions(event) {
  event.preventDefault();

  try {
    const nextSettings = {
      provider: providerSelect.value,
      sourceLanguage: sourceLanguageInput.value.trim(),
      targetLanguage: targetLanguageSelect.value,

      geminiApiKey: geminiApiKeyInput.value.trim(),
      geminiModel: geminiModelInput.value.trim(),
      zhipuApiKey: zhipuApiKeyInput.value.trim(),
      zhipuModel: zhipuModelInput.value.trim(),
      openaiApiKey: openaiApiKeyInput.value.trim(),
      openaiModel: openaiModelInput.value.trim(),
      deepseekApiKey: deepseekApiKeyInput.value.trim(),
      deepseekModel: deepseekModelInput.value.trim(),
      claudeApiKey: claudeApiKeyInput.value.trim(),
      claudeModel: claudeModelInput.value.trim(),
      qwenApiKey: qwenApiKeyInput.value.trim(),
      qwenModel: qwenModelInput.value.trim(),
      minimaxApiKey: minimaxApiKeyInput.value.trim(),
      minimaxModel: minimaxModelInput.value.trim(),

      aiEndpoint: aiEndpointInput.value.trim(),
      aiApiKey: aiApiKeyInput.value.trim(),
      aiModel: aiModelInput.value.trim(),
      aiSystemPrompt: aiSystemPromptInput.value.trim(),

      ocrEndpoint: ocrEndpointInput.value.trim(),
      ocrApiKey: ocrApiKeyInput.value.trim(),
      ocrModel: ocrModelInput.value.trim(),
      ocrSystemPrompt: ocrSystemPromptInput.value.trim(),
      useCustomOcr: useCustomOcrCheckbox.checked,

      keepPanelsOnDisable: keepPanelsCheckbox.checked
    };

    const endpointValidationError = validateConfiguredEndpoints(nextSettings);
    if (endpointValidationError) {
      showStatus(endpointValidationError, true);
      return;
    }

    const syncedSettings = { ...nextSettings };
    const localSecrets = {};

    for (const key of SECRET_STORAGE_KEYS) {
      localSecrets[key] = nextSettings[key] || "";
      delete syncedSettings[key];
    }

    await Promise.all([
      storageAreaSet(chrome.storage.sync, syncedSettings),
      storageAreaSet(chrome.storage.local, localSecrets),
      storageAreaRemove(chrome.storage.sync, SECRET_STORAGE_KEYS)
    ]);

    showStatus("Settings saved successfully.", false, 1800);
  } catch (error) {
    console.error("TuringAnchor failed to save options.", error);
    showStatus("Failed to save settings.", true);
  }
}

function showStatus(message, isError, clearAfterMs) {
  window.clearTimeout(statusTimer);
  statusElement.textContent = message;
  statusElement.classList.toggle("status-error", Boolean(isError));

  if (clearAfterMs) {
    statusTimer = window.setTimeout(() => {
      statusElement.textContent = "";
      statusElement.classList.remove("status-error");
    }, clearAfterMs);
  }
}

function updateProviderVisibility() {
  const activeProvider = providerSelect.value;
  providerGroups.forEach((group) => {
    const shouldShow = group.dataset.providerGroup === activeProvider;
    group.hidden = !shouldShow;
  });
}

function validateConfiguredEndpoints(settings) {
  const endpointFields = [
    {
      label: "API Base URL",
      value: settings.aiEndpoint
    },
    {
      label: "Vision Base URL",
      value: settings.ocrEndpoint
    }
  ];

  for (const field of endpointFields) {
    if (!field.value) {
      continue;
    }

    if (!isAllowedEndpoint(field.value)) {
      return `${field.label} must use https, unless it points to localhost or 127.0.0.1.`;
    }
  }

  return "";
}

function isAllowedEndpoint(value) {
  try {
    const url = new URL(value);
    const protocol = url.protocol.toLowerCase();
    if (protocol === "https:") {
      return true;
    }

    if (protocol !== "http:") {
      return false;
    }

    const hostname = String(url.hostname || "").toLowerCase();
    return hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "[::1]";
  } catch (error) {
    return false;
  }
}
