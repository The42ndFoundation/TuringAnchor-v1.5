// Shared settings definitions and storage helpers.
// Loaded by background.js via importScripts() and by options.html via a <script> tag.

const DEFAULT_CLAUDE_MODEL = "claude-sonnet-4-6";

const DEFAULT_SETTINGS = {
  provider: "gemini",
  apiKey: "", // Shared fallback key
  aiApiKey: "",
  aiEndpoint: "https://api.openai.com/v1",
  aiModel: "",
  aiSystemPrompt: "",
  useCustomOcr: false,
  ocrEndpoint: "https://api.openai.com/v1",
  ocrApiKey: "",
  ocrModel: "",
  ocrSystemPrompt: "",
  geminiApiKey: "",
  geminiModel: "gemini-1.5-flash",
  zhipuApiKey: "",
  zhipuModel: "glm-4",
  openaiApiKey: "",
  openaiModel: "gpt-4o-mini",
  deepseekApiKey: "",
  deepseekModel: "deepseek-chat",
  claudeApiKey: "",
  claudeModel: DEFAULT_CLAUDE_MODEL,
  qwenApiKey: "",
  qwenModel: "qwen-vl-plus",
  minimaxApiKey: "",
  minimaxModel: "abab6.5s-chat",
  sourceLanguage: "auto",
  targetLanguage: "zh-CN",
  keepPanelsOnDisable: false
};

// googleApiKey / libreApiKey belong to removed providers but stay listed so
// secrets saved by older versions are still migrated out of sync storage.
const SECRET_SETTINGS_DEFAULTS = {
  apiKey: "",
  googleApiKey: "",
  libreApiKey: "",
  aiApiKey: "",
  ocrApiKey: "",
  geminiApiKey: "",
  zhipuApiKey: "",
  openaiApiKey: "",
  deepseekApiKey: "",
  claudeApiKey: "",
  qwenApiKey: "",
  minimaxApiKey: ""
};

const SECRET_STORAGE_KEYS = Object.keys(SECRET_SETTINGS_DEFAULTS);
let secretMigrationPromise = null;

function storageAreaGet(area, defaults) {
  return new Promise((resolve, reject) => {
    area.get(defaults, (result) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(result);
      }
    });
  });
}

function storageAreaSet(area, values) {
  return new Promise((resolve, reject) => {
    area.set(values, () => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve();
      }
    });
  });
}

function storageAreaRemove(area, keys) {
  return new Promise((resolve, reject) => {
    area.remove(keys, () => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve();
      }
    });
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

// API keys used to live in chrome.storage.sync; move them to chrome.storage.local
// so they stay on this device only.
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
