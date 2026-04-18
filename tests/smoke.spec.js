const { test, expect } = require("./fixtures");

async function toggleSelectionMode(serviceWorker) {
  return serviceWorker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true
    });

    if (!tab || typeof tab.id !== "number") {
      throw new Error("No active tab is available for smoke testing.");
    }

    return await new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tab.id, { type: "TA_TOGGLE_SELECTION_MODE" }, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }

        resolve(Boolean(response && response.selectionMode));
      });
    });
  });
}

test("opens the options page", async ({ extensionPage, extensionId }) => {
  await extensionPage.goto(`chrome-extension://${extensionId}/options.html`);

  await expect(extensionPage.getByRole("heading", { name: "TuringAnchor Options" })).toBeVisible();
  await expect(extensionPage.locator("#options-form")).toBeVisible();
});

test("injects the content script and toggles selection mode", async ({ extensionPage, serverUrl, serviceWorker }) => {
  const pageErrors = [];
  const consoleErrors = [];

  extensionPage.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  extensionPage.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });

  await extensionPage.goto(`${serverUrl}/smoke.html`);
  await extensionPage.waitForFunction(() => window.TuringAnchorInitialized === true);
  await expect(extensionPage.getByRole("heading", { name: "TuringAnchor Smoke Page" })).toBeVisible();

  await expect(extensionPage.locator("#ta-root")).toHaveCount(0);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors.filter((message) => message.includes("TuringAnchor"))).toEqual([]);

  await expect.poll(async () => toggleSelectionMode(serviceWorker)).toBe(true);
  await expect(extensionPage.locator("html")).toHaveClass(/ta-selection-mode/);
  await expect(extensionPage.locator("#ta-root")).toHaveCount(1);
  await expect(extensionPage.locator(".ta-capture-surface")).toBeVisible();

  await expect.poll(async () => toggleSelectionMode(serviceWorker)).toBe(false);
  await expect(extensionPage.locator("html")).not.toHaveClass(/ta-selection-mode/);
  await expect(extensionPage.locator("#ta-root")).toHaveCount(0);

  expect(pageErrors).toEqual([]);
  expect(consoleErrors.filter((message) => message.includes("TuringAnchor"))).toEqual([]);
});
