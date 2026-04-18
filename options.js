const DEFAULT_SETTINGS = {
  provider: "mymemory",
  apiKey: "", // Shared fallback key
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
  sourceLanguage: "auto",
  targetLanguage: "zh-CN",
  myMemoryEmail: "",
  keepPanelsOnDisable: false,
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
  minimaxModel: "abab6.5s-chat"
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

const form = document.getElementById("options-form");
const providerSelect = document.getElementById("provider");
const googleApiKeyInput = document.getElementById("google-api-key");
const libreEndpointInput = document.getElementById("libre-endpoint");
const libreApiKeyInput = document.getElementById("libre-api-key");
const geminiApiKeyInput = document.getElementById("gemini-api-key");
const geminiModelInput = document.getElementById("gemini-model");
const zhipuApiKeyInput = document.getElementById("zhipu-api-key");
const zhipuModelInput = document.getElementById("zhipu-model");
const openaiApiKeyInput = document.getElementById("openai-api-key");
const openaiModelInput = document.getElementById("openai-model");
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
const myMemoryEmailInput = document.getElementById("mymemory-email");
const keepPanelsCheckbox = document.getElementById("keep-panels");
const statusElement = document.getElementById("status");
const providerGroups = document.querySelectorAll("[data-provider-group]");

document.addEventListener("DOMContentLoaded", () => {
  loadOptions().catch((error) => {
    console.error("TuringAnchor failed to load options.", error);
    statusElement.textContent = "Failed to load settings.";
  });
});
form.addEventListener("submit", saveOptions);
providerSelect.addEventListener("change", updateProviderVisibility);

async function loadOptions() {
  const settings = await getStoredSettings();
  providerSelect.value = settings.provider || DEFAULT_SETTINGS.provider;
  sourceLanguageInput.value = settings.sourceLanguage || "auto";
  targetLanguageSelect.value = settings.targetLanguage || "zh-CN";

  googleApiKeyInput.value = settings.googleApiKey || "";
  libreEndpointInput.value = settings.libreEndpoint || DEFAULT_SETTINGS.libreEndpoint;
  libreApiKeyInput.value = settings.libreApiKey || "";

  geminiApiKeyInput.value = settings.geminiApiKey || "";
  geminiModelInput.value = settings.geminiModel || DEFAULT_SETTINGS.geminiModel;
  zhipuApiKeyInput.value = settings.zhipuApiKey || "";
  zhipuModelInput.value = settings.zhipuModel || DEFAULT_SETTINGS.zhipuModel;
  openaiApiKeyInput.value = settings.openaiApiKey || "";
  openaiModelInput.value = settings.openaiModel || DEFAULT_SETTINGS.openaiModel;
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

  myMemoryEmailInput.value = settings.myMemoryEmail || "";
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
      
      googleApiKey: googleApiKeyInput.value.trim(),
      libreEndpoint: libreEndpointInput.value.trim(),
      libreApiKey: libreApiKeyInput.value.trim(),

      geminiApiKey: geminiApiKeyInput.value.trim(),
      geminiModel: geminiModelInput.value.trim(),
      zhipuApiKey: zhipuApiKeyInput.value.trim(),
      zhipuModel: zhipuModelInput.value.trim(),
      openaiApiKey: openaiApiKeyInput.value.trim(),
      openaiModel: openaiModelInput.value.trim(),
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

      myMemoryEmail: myMemoryEmailInput.value.trim(),
      keepPanelsOnDisable: keepPanelsCheckbox.checked
    };

    const endpointValidationError = validateConfiguredEndpoints(nextSettings);
    if (endpointValidationError) {
      statusElement.textContent = endpointValidationError;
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

    statusElement.textContent = "Settings saved successfully.";
    window.setTimeout(() => {
      statusElement.textContent = "";
    }, 1800);
  } catch (error) {
    console.error("TuringAnchor failed to save options.", error);
    statusElement.textContent = "Failed to save settings.";
  }
}

function updateProviderVisibility() {
  const activeProvider = providerSelect.value;
  providerGroups.forEach((group) => {
    const shouldShow = group.dataset.providerGroup === activeProvider;
    group.hidden = !shouldShow;
  });
}

async function getStoredSettings() {
  await ensureSecretStorageMigration();
  const [syncSettings, localSecrets] = await Promise.all([
    storageAreaGet(chrome.storage.sync, DEFAULT_SETTINGS),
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

function validateConfiguredEndpoints(settings) {
  const endpointFields = [
    {
      label: "LibreTranslate endpoint",
      value: settings.libreEndpoint
    },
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
