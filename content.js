(function () {
  if (window.TuringAnchorInitialized) {
    return;
  }
  window.TuringAnchorInitialized = true;
  const STORAGE_DEFAULTS = {
    keepPanelsOnDisable: false
  };
  const PANEL_GAP = 18;
  const PANEL_MARGIN = 16;
  const PANEL_WIDTH = 340;
  const MIN_SELECTION_SIZE = 6;
  const DOUBLE_TAP_INTERVAL_MS = 360;
  const EXTENSION_UI_SELECTOR = "#ta-root, .ta-panel";
  const PDF_SCROLL_EVENT = "ta-pdf-scroll";
  const PDF_SCROLL_HANDLED_ATTR = "data-ta-pdf-scroll-handled";
  const WHEEL_LISTENER_OPTIONS = { passive: false, capture: true };
  const SHADOW_UI_CSS = String.raw`
    :host {
      --ta-scroll-gutter-width: 88px;
      position: fixed;
      inset: 0;
      z-index: 2147483646;
      pointer-events: none;
      font-family: "SF Pro Text", "SF Pro Display", "Helvetica Neue", Arial, sans-serif;
    }

    .ta-capture-surface {
      position: fixed;
      top: 0;
      right: var(--ta-scroll-gutter-width, 88px);
      bottom: 0;
      left: 0;
      z-index: 1;
      pointer-events: auto;
      cursor: crosshair !important;
      background: rgba(0, 0, 0, 0.01);
    }

    .ta-scroll-gutter {
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      width: var(--ta-scroll-gutter-width, 88px);
      z-index: 1;
      pointer-events: none;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(
        180deg,
        rgba(37, 99, 235, 0.12) 0%,
        rgba(37, 99, 235, 0.06) 100%
      );
      border-left: 1px dashed rgba(37, 99, 235, 0.45);
    }

    .ta-scroll-gutter-label {
      padding: 10px 8px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.72);
      color: #1d4ed8;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      writing-mode: vertical-rl;
      text-orientation: mixed;
    }

    .ta-panel-layer {
      position: fixed;
      inset: 0;
      z-index: 3;
      pointer-events: none;
    }

    .ta-selection-box {
      position: fixed;
      border: 2px dashed #2563eb;
      border-radius: 4px;
      background: rgba(37, 99, 235, 0.14);
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.45);
      z-index: 2;
    }

    .ta-hidden {
      display: none !important;
    }

    .ta-panel {
      position: absolute;
      width: 340px;
      max-width: min(340px, calc(100vw - 32px));
      pointer-events: auto;
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 16px 16px 18px;
      border: 1px solid rgba(63, 46, 30, 0.08);
      border-radius: 18px;
      background: rgba(248, 244, 236, 0.97);
      color: #2f241c;
      box-shadow:
        0 2px 6px rgba(45, 31, 18, 0.08),
        0 20px 48px rgba(45, 31, 18, 0.16);
      backdrop-filter: blur(14px);
      isolation: isolate;
      z-index: 2147483647;
      animation: ta-panel-in 0.18s ease-out;
    }

    @keyframes ta-panel-in {
      from {
        opacity: 0;
        transform: translateY(6px) scale(0.98);
      }

      to {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .ta-panel {
        animation: none;
      }
    }

    .ta-panel,
    .ta-panel * {
      user-select: text !important;
    }

    .ta-panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      cursor: move !important;
    }

    .ta-panel-title {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #6f6155;
    }

    .ta-panel-close {
      border: 0;
      background: transparent;
      color: #74665a;
      font-size: 22px;
      line-height: 1;
      padding: 0;
      width: 28px;
      height: 28px;
      border-radius: 999px;
      cursor: pointer !important;
      transition: background-color 0.12s ease, color 0.12s ease;
    }

    .ta-panel-close:hover {
      background: rgba(72, 53, 35, 0.08);
      color: #2f241c;
    }

    .ta-panel-close:active {
      background: rgba(72, 53, 35, 0.16);
    }

    .ta-panel-close:focus-visible {
      outline: 2px solid #2563eb;
      outline-offset: 1px;
    }

    .ta-panel-section {
      margin: 0;
      white-space: pre-wrap;
      word-break: break-word;
    }

    .ta-panel-translation {
      font-size: 15px;
      line-height: 1.72;
      color: #34261d;
    }

    .ta-panel-error {
      color: #b42318;
      padding: 10px 12px;
      border-radius: 10px;
      background: rgba(180, 35, 24, 0.06);
      border: 1px solid rgba(180, 35, 24, 0.18);
      font-size: 13px;
      line-height: 1.6;
    }

    .ta-spinner {
      width: 20px;
      height: 20px;
      border: 3px solid rgba(111, 97, 85, 0.18);
      border-top-color: #8a6f56;
      border-radius: 999px;
      animation: ta-spin 0.8s linear infinite;
    }

    @keyframes ta-spin {
      from {
        transform: rotate(0deg);
      }

      to {
        transform: rotate(360deg);
      }
    }

    @media (max-width: 640px) {
      :host {
        --ta-scroll-gutter-width: 64px;
      }

      .ta-panel {
        width: min(340px, calc(100vw - 32px));
      }
    }
  `;
  const IGNORED_TAGS = new Set([
    "SCRIPT",
    "STYLE",
    "NOSCRIPT",
    "TEXTAREA",
    "INPUT",
    "SELECT",
    "OPTION"
  ]);

  const state = {
    selectionMode: false,
    rootsMounted: false,
    root: null,
    shadowRoot: null,
    captureSurface: null,
    scrollGutter: null,
    panelLayer: null,
    selectionBox: null,
    sessions: new Map(),
    sessionCounter: 0,
    dragSelection: null,
    lastSpaceKeyTime: 0,
    lastShiftKeyTime: 0
  };
  let pdfScrollRequestCounter = 0;

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "TA_TOGGLE_SELECTION_MODE") {
      toggleSelectionMode()
        .then((selectionMode) => sendResponse({ selectionMode }))
        .catch((error) => {
          console.error("TuringAnchor failed to toggle selection mode.", error);
          sendResponse({ selectionMode: state.selectionMode, error: error.message });
        });
      return true;
    }

    if (message.type === "TA_GET_SELECTION_MODE_STATE") {
      sendResponse({ selectionMode: state.selectionMode });
      return false;
    }

    return false;
  });

  document.addEventListener("keydown", onGlobalShortcutKeyDown, true);

  async function toggleSelectionMode() {
    if (state.selectionMode) {
      await disableSelectionMode();
    } else {
      enableSelectionMode();
    }

    notifySelectionModeChanged();
    return state.selectionMode;
  }

  function onGlobalShortcutKeyDown(event) {
    if (!isTrustedUserEvent(event)) {
      return;
    }

    if (event.defaultPrevented || event.isComposing || event.repeat) {
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    if (isEditableTarget(event.target)) {
      return;
    }

    const now = Date.now();

    if (!state.selectionMode && event.code === "Space") {
      if (now - state.lastSpaceKeyTime <= DOUBLE_TAP_INTERVAL_MS) {
        state.lastSpaceKeyTime = 0;
        event.preventDefault();
        event.stopPropagation();
        enableSelectionMode();
        notifySelectionModeChanged();
        return;
      }

      state.lastSpaceKeyTime = now;
      return;
    }

    if (state.selectionMode && event.key === "Shift") {
      if (now - state.lastShiftKeyTime <= DOUBLE_TAP_INTERVAL_MS) {
        state.lastShiftKeyTime = 0;
        event.preventDefault();
        event.stopPropagation();
        disableSelectionMode()
          .then(() => {
            notifySelectionModeChanged();
          })
          .catch((error) => {
            console.error("TuringAnchor failed to exit selection mode.", error);
          });
        return;
      }

      state.lastShiftKeyTime = now;
      return;
    }

    if (event.code !== "Space") {
      state.lastSpaceKeyTime = 0;
    }

    if (event.key !== "Shift") {
      state.lastShiftKeyTime = 0;
    }
  }

  function enableSelectionMode() {
    if (state.selectionMode) {
      return;
    }

    ensureRoots();
    state.selectionMode = true;
    document.documentElement.classList.add("ta-selection-mode");
    state.captureSurface.classList.remove("ta-hidden");
    state.scrollGutter.classList.remove("ta-hidden");
    state.captureSurface.addEventListener("mousedown", onCaptureSurfaceMouseDown, true);
    state.captureSurface.addEventListener("wheel", onCaptureSurfaceWheel, WHEEL_LISTENER_OPTIONS);
    document.addEventListener("mousemove", onDocumentMouseMove, true);
    document.addEventListener("mouseup", onDocumentMouseUp, true);
    document.addEventListener("keydown", onDocumentKeyDown, true);
  }

  async function disableSelectionMode() {
    if (!state.selectionMode) {
      return;
    }

    state.selectionMode = false;
    document.documentElement.classList.remove("ta-selection-mode");
    state.captureSurface.classList.add("ta-hidden");
    state.scrollGutter.classList.add("ta-hidden");
    state.captureSurface.removeEventListener("mousedown", onCaptureSurfaceMouseDown, true);
    state.captureSurface.removeEventListener("wheel", onCaptureSurfaceWheel, WHEEL_LISTENER_OPTIONS);
    document.removeEventListener("mousemove", onDocumentMouseMove, true);
    document.removeEventListener("mouseup", onDocumentMouseUp, true);
    document.removeEventListener("keydown", onDocumentKeyDown, true);
    resetSelectionBox();

    const settings = await storageGet(STORAGE_DEFAULTS);
    if (!settings.keepPanelsOnDisable) {
      clearAllSessions();
    }

    maybeUnmountRoots();
  }

  function notifySelectionModeChanged() {
    chrome.runtime.sendMessage({
      type: "TA_SELECTION_MODE_CHANGED",
      selectionMode: state.selectionMode
    }, () => {
      if (chrome.runtime.lastError) {
        return;
      }
    });
  }

  function isTrustedUserEvent(event) {
    return Boolean(event && event.isTrusted);
  }

  function isEditableTarget(target) {
    if (!(target instanceof Element)) {
      return false;
    }

    if (target.closest('input, textarea, select, [contenteditable="true"]')) {
      return true;
    }

    return target instanceof HTMLElement && target.isContentEditable;
  }

  function ensureRoots() {
    if (state.rootsMounted) {
      return;
    }

    const root = document.createElement("div");
    root.id = "ta-root";
    const shadowRoot = root.attachShadow({ mode: "closed" });

    const style = document.createElement("style");
    style.textContent = SHADOW_UI_CSS;

    const captureSurface = document.createElement("div");
    captureSurface.className = "ta-capture-surface ta-hidden";

    const scrollGutter = document.createElement("div");
    scrollGutter.className = "ta-scroll-gutter ta-hidden";
    scrollGutter.setAttribute("aria-hidden", "true");
    const scrollLabel = document.createElement("div");
    scrollLabel.className = "ta-scroll-gutter-label";
    scrollLabel.textContent = "SCROLL";
    scrollGutter.appendChild(scrollLabel);

    const panelLayer = document.createElement("div");
    panelLayer.className = "ta-panel-layer";

    const selectionBox = document.createElement("div");
    selectionBox.className = "ta-selection-box ta-hidden";

    shadowRoot.appendChild(style);
    shadowRoot.appendChild(captureSurface);
    shadowRoot.appendChild(scrollGutter);
    shadowRoot.appendChild(panelLayer);
    shadowRoot.appendChild(selectionBox);
    document.documentElement.appendChild(root);

    state.root = root;
    state.shadowRoot = shadowRoot;
    state.captureSurface = captureSurface;
    state.scrollGutter = scrollGutter;
    state.panelLayer = panelLayer;
    state.selectionBox = selectionBox;
    state.rootsMounted = true;
    window.addEventListener("scroll", syncPanelsToViewport, true);
    window.addEventListener("resize", syncPanelsToViewport, true);
  }

  function maybeUnmountRoots() {
    if (!state.rootsMounted) {
      return;
    }

    if (state.selectionMode) {
      return;
    }

    if (state.sessions.size > 0) {
      return;
    }

    state.root.remove();
    state.root = null;
    state.shadowRoot = null;
    state.captureSurface = null;
    state.scrollGutter = null;
    state.panelLayer = null;
    state.selectionBox = null;
    state.rootsMounted = false;
    window.removeEventListener("scroll", syncPanelsToViewport, true);
    window.removeEventListener("resize", syncPanelsToViewport, true);
  }

  function onDocumentKeyDown(event) {
    if (!isTrustedUserEvent(event)) {
      return;
    }

    if (event.key !== "Escape") {
      return;
    }

    event.preventDefault();
    disableSelectionMode()
      .then(() => {
        notifySelectionModeChanged();
      })
      .catch((error) => {
        console.error("TuringAnchor failed to exit selection mode.", error);
      });
  }

  function onCaptureSurfaceMouseDown(event) {
    if (!isTrustedUserEvent(event)) {
      return;
    }

    if (!state.selectionMode || event.button !== 0) {
      return;
    }

    ensureRoots();
    state.dragSelection = {
      startX: event.clientX,
      startY: event.clientY,
      currentX: event.clientX,
      currentY: event.clientY
    };

    updateSelectionBox(normalizeRect(event.clientX, event.clientY, event.clientX, event.clientY));
    event.preventDefault();
    event.stopPropagation();
  }

  function onCaptureSurfaceWheel(event) {
    if (!isTrustedUserEvent(event)) {
      return;
    }

    if (!state.selectionMode) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const { deltaX, deltaY } = normalizeWheelDelta(event);
    if (!deltaX && !deltaY) {
      return;
    }

    if (dispatchPdfScrollToPage(deltaX, deltaY)) {
      return;
    }

    performLocalScroll(deltaX, deltaY);
  }

  function dispatchPdfScrollToPage(deltaX, deltaY) {
    const root = document.documentElement;
    if (!root) {
      return false;
    }

    const requestId = `ta-scroll-${Date.now()}-${pdfScrollRequestCounter + 1}`;
    pdfScrollRequestCounter += 1;
    root.removeAttribute(PDF_SCROLL_HANDLED_ATTR);

    document.dispatchEvent(new CustomEvent(PDF_SCROLL_EVENT, {
      detail: {
        requestId,
        deltaX,
        deltaY
      }
    }));

    const handled = root.getAttribute(PDF_SCROLL_HANDLED_ATTR) === requestId;
    root.removeAttribute(PDF_SCROLL_HANDLED_ATTR);
    return handled;
  }

  function normalizeWheelDelta(event) {
    const lineHeight = 40;
    const pageHeight = window.innerHeight || 800;

    if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) {
      return {
        deltaX: event.deltaX * lineHeight,
        deltaY: event.deltaY * lineHeight
      };
    }

    if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) {
      return {
        deltaX: event.deltaX * pageHeight,
        deltaY: event.deltaY * pageHeight
      };
    }

    return {
      deltaX: event.deltaX,
      deltaY: event.deltaY
    };
  }

  function performLocalScroll(deltaX, deltaY) {
    const pdfScrollTarget = findPdfScrollTarget();
    if (pdfScrollTarget) {
      pdfScrollTarget.scrollBy({
        left: deltaX,
        top: deltaY,
        behavior: "auto"
      });
      return;
    }

    const documentScrollTarget = document.scrollingElement;
    if (documentScrollTarget) {
      documentScrollTarget.scrollBy({
        left: deltaX,
        top: deltaY,
        behavior: "auto"
      });
      return;
    }

    window.scrollBy({
      left: deltaX,
      top: deltaY,
      behavior: "auto"
    });
  }

  function findPdfScrollTarget() {
    try {
      const pdfViewer = document.querySelector("pdf-viewer");
      if (!pdfViewer || !pdfViewer.shadowRoot) {
        return null;
      }

      return pdfViewer.shadowRoot.querySelector("#scroller") ||
        pdfViewer.shadowRoot.querySelector("#viewerContainer") ||
        pdfViewer.shadowRoot.querySelector("#container");
    } catch (error) {
      console.debug("TuringAnchor could not access the PDF scroller.", error);
      return null;
    }
  }

  function onDocumentMouseMove(event) {
    if (!isTrustedUserEvent(event)) {
      return;
    }

    if (!state.selectionMode || !state.dragSelection) {
      return;
    }

    state.dragSelection.currentX = event.clientX;
    state.dragSelection.currentY = event.clientY;
    updateSelectionBox(normalizeRect(
      state.dragSelection.startX,
      state.dragSelection.startY,
      state.dragSelection.currentX,
      state.dragSelection.currentY
    ));

    event.preventDefault();
    event.stopPropagation();
  }

  function onDocumentMouseUp(event) {
    if (!isTrustedUserEvent(event)) {
      return;
    }

    if (!state.selectionMode || !state.dragSelection || event.button !== 0) {
      return;
    }

    const selectionRect = normalizeRect(
      state.dragSelection.startX,
      state.dragSelection.startY,
      event.clientX,
      event.clientY
    );

    state.dragSelection = null;
    resetSelectionBox();

    if (selectionRect.width < MIN_SELECTION_SIZE || selectionRect.height < MIN_SELECTION_SIZE) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    createTranslationSession(selectionRect).catch((error) => {
      console.error("TuringAnchor failed to create a translation session.", error);
    });

    event.preventDefault();
    event.stopPropagation();
  }

  async function createTranslationSession(selectionRectViewport) {
    ensureRoots();

    const extraction = extractTextFromRectangle(selectionRectViewport);
    // Treat punctuation-only extractions (stray footnote markers, bullets)
    // as "no text" so the screenshot/vision path handles them instead.
    const sourceText = /[\p{L}\p{N}]/u.test(extraction.text) ? extraction.text : "";
    const sessionId = `ta-session-${Date.now()}-${state.sessionCounter + 1}`;
    state.sessionCounter += 1;

    const session = createSession({
      id: sessionId,
      sourceRectDoc: viewportRectToDocumentRect(selectionRectViewport)
    });

    state.sessions.set(session.id, session);

    try {
      const response = sourceText
        ? await sendRuntimeMessage({
          type: "TA_TRANSLATE_TEXT",
          text: sourceText
        })
        : await translateImageSelection(selectionRectViewport);

      if (!response || !response.ok) {
        throw new Error(response && response.error ? response.error : "Translation failed.");
      }

      updatePanelTranslation(session, response.translatedText, false);
    } catch (error) {
      updatePanelTranslation(session, error.message, true);
    }
  }

  function createSession({ id, sourceRectDoc }) {
    const panel = document.createElement("section");
    panel.className = "ta-panel";
    panel.dataset.sessionId = id;

    const header = document.createElement("div");
    header.className = "ta-panel-header";

    const title = document.createElement("div");
    title.className = "ta-panel-title";
    title.textContent = "Translation";

    const closeButton = document.createElement("button");
    closeButton.className = "ta-panel-close";
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "Close translation panel");
    closeButton.textContent = "\u00d7";

    header.appendChild(title);
    header.appendChild(closeButton);

    const translationBlock = document.createElement("div");
    translationBlock.className = "ta-panel-section ta-panel-translation";
    translationBlock.innerHTML = '<div class="ta-spinner" aria-label="Loading translation"></div>';

    panel.appendChild(header);
    panel.appendChild(translationBlock);
    state.panelLayer.appendChild(panel);

    const panelPositionViewport = placePanel(panel, sourceRectDoc);
    const session = {
      id,
      panelElement: panel,
      translationBlock,
      panelPositionViewport
    };

    closeButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      removeSession(session.id);
    });

    enablePanelDragging(session, header);

    return session;
  }

  function enablePanelDragging(session, handle) {
    handle.addEventListener("mousedown", (event) => {
      if (!isTrustedUserEvent(event)) {
        return;
      }

      if (event.button !== 0) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      const startMouseClientX = event.clientX;
      const startMouseClientY = event.clientY;
      const startLeft = session.panelPositionViewport.left;
      const startTop = session.panelPositionViewport.top;

      const onMove = (moveEvent) => {
        if (!isTrustedUserEvent(moveEvent)) {
          return;
        }

        const nextLeft = startLeft + (moveEvent.clientX - startMouseClientX);
        const nextTop = startTop + (moveEvent.clientY - startMouseClientY);
        const bounded = clampPanelPositionViewport(session.panelElement, nextLeft, nextTop);
        session.panelPositionViewport = bounded;
        applyPanelPosition(session.panelElement, bounded);
      };

      const onUp = () => {
        document.removeEventListener("mousemove", onMove, true);
        document.removeEventListener("mouseup", onUp, true);
      };

      document.addEventListener("mousemove", onMove, true);
      document.addEventListener("mouseup", onUp, true);
    });
  }

  function placePanel(panel, selectionRectDoc) {
    panel.style.width = `${PANEL_WIDTH}px`;
    panel.style.left = "0px";
    panel.style.top = "0px";

    const panelRect = panel.getBoundingClientRect();
    const selectionRectViewport = documentRectToViewportRect(selectionRectDoc);
    const scrollGutterWidth = getScrollGutterWidth();
    const availableViewportRight = window.innerWidth - scrollGutterWidth - PANEL_MARGIN;
    let left = selectionRectViewport.right + PANEL_GAP;
    let top = Math.max(PANEL_MARGIN, selectionRectViewport.top);

    const canFitToRight =
      selectionRectViewport.right + PANEL_GAP + panelRect.width <= availableViewportRight;
    if (!canFitToRight) {
      left = selectionRectViewport.left;
      top = selectionRectViewport.bottom + PANEL_GAP;
    }

    const bounded = clampPanelPositionViewport(panel, left, top);
    applyPanelPosition(panel, bounded);
    return bounded;
  }

  function clampPanelPositionViewport(panel, left, top) {
    const rect = panel.getBoundingClientRect();
    const scrollGutterWidth = getScrollGutterWidth();
    const availableViewportWidth = window.innerWidth - scrollGutterWidth;
    const maxLeft = Math.max(PANEL_MARGIN, availableViewportWidth - rect.width - PANEL_MARGIN);
    const maxTop = Math.max(PANEL_MARGIN, window.innerHeight - rect.height - PANEL_MARGIN);

    return {
      left: clamp(left, PANEL_MARGIN, maxLeft),
      top: clamp(top, PANEL_MARGIN, maxTop)
    };
  }

  function getScrollGutterWidth() {
    if (!state.scrollGutter) {
      return 0;
    }

    return state.scrollGutter.getBoundingClientRect().width || 0;
  }

  function applyPanelPosition(panel, position) {
    panel.style.left = `${position.left}px`;
    panel.style.top = `${position.top}px`;
  }

  let panelSyncScheduled = false;

  function syncPanelsToViewport() {
    if (panelSyncScheduled || state.sessions.size === 0) {
      return;
    }

    panelSyncScheduled = true;
    window.requestAnimationFrame(() => {
      panelSyncScheduled = false;
      for (const session of state.sessions.values()) {
        const bounded = clampPanelPositionViewport(
          session.panelElement,
          session.panelPositionViewport.left,
          session.panelPositionViewport.top
        );
        session.panelPositionViewport = bounded;
        applyPanelPosition(session.panelElement, bounded);
      }
    });
  }

  function updatePanelTranslation(session, text, isError) {
    session.translationBlock.textContent = text;
    session.translationBlock.classList.toggle("ta-panel-error", isError);
  }

  async function translateImageSelection(selectionRectViewport) {
    // Hide extension overlay so it does not appear in the screenshot.
    if (state.captureSurface) state.captureSurface.style.visibility = "hidden";
    if (state.scrollGutter) state.scrollGutter.style.visibility = "hidden";
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

    try {
      return await sendRuntimeMessage({
        type: "TA_CAPTURE_AND_OCR",
        selectionRect: {
          left: selectionRectViewport.left,
          top: selectionRectViewport.top,
          width: selectionRectViewport.width,
          height: selectionRectViewport.height
        },
        viewportSize: {
          width: window.innerWidth,
          height: window.innerHeight
        },
        frameOffset: calculateFrameOffset()
      });
    } finally {
      if (state.captureSurface) state.captureSurface.style.visibility = "";
      if (state.scrollGutter) state.scrollGutter.style.visibility = "";
    }
  }

  function removeSession(sessionId) {
    const session = state.sessions.get(sessionId);
    if (!session) {
      return;
    }

    session.panelElement.remove();
    state.sessions.delete(sessionId);
    maybeUnmountRoots();
  }

  function clearAllSessions() {
    const sessionIds = Array.from(state.sessions.keys());
    for (const sessionId of sessionIds) {
      removeSession(sessionId);
    }
  }

  function extractTextFromRectangle(selectionRect) {
    // Per-extraction caches: pages can have thousands of text nodes sharing a
    // handful of parents, so avoid repeated getComputedStyle / layout reads.
    const styleCache = new Map();
    const parentRectCache = new Map();
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          if (!node || !node.textContent || !node.textContent.trim()) {
            return NodeFilter.FILTER_REJECT;
          }

          const parent = node.parentElement;
          if (!parent || IGNORED_TAGS.has(parent.tagName)) {
            return NodeFilter.FILTER_REJECT;
          }

          if (isExtensionUiElement(parent)) {
            return NodeFilter.FILTER_REJECT;
          }

          // Coarse reject: text rects always sit inside the parent's bounding
          // box, so a non-intersecting parent cannot contribute. Skip the
          // shortcut for boxless parents (e.g. display: contents) whose rect
          // is 0x0 even though their text renders — let the precise per-node
          // rect test below decide for those.
          let parentRect = parentRectCache.get(parent);
          if (!parentRect) {
            parentRect = parent.getBoundingClientRect();
            parentRectCache.set(parent, parentRect);
          }
          const parentHasBox = parentRect.width > 0 || parentRect.height > 0;
          if (parentHasBox && !rectanglesIntersect(selectionRect, parentRect)) {
            return NodeFilter.FILTER_REJECT;
          }

          let computedStyle = styleCache.get(parent);
          if (!computedStyle) {
            computedStyle = window.getComputedStyle(parent);
            styleCache.set(parent, computedStyle);
          }
          if (computedStyle.display === "none" || computedStyle.visibility === "hidden") {
            return NodeFilter.FILTER_REJECT;
          }

          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    const selectedNodes = [];
    let currentNode = walker.nextNode();

    while (currentNode) {
      const range = document.createRange();
      range.selectNodeContents(currentNode);

      const rects = Array.from(range.getClientRects());
      const intersects = rects.some((rect) => rectanglesIntersect(selectionRect, rect));
      if (intersects) {
        selectedNodes.push(currentNode);
      }

      currentNode = walker.nextNode();
    }

    // Work at text-node granularity, grouped by nearest block ancestor.
    // Taking the parent element's innerText instead would drag in entire
    // sibling paragraphs that merely share a container (e.g. <br>-separated
    // paragraphs inside one div).
    const blocks = [];
    const groupParts = [];
    let lastBlock = null;

    for (const node of selectedNodes) {
      const block = nearestBlockAncestor(node.parentElement, styleCache);
      if (block !== lastBlock) {
        groupParts.push([]);
        blocks.push(block);
        lastBlock = block;
      }
      groupParts[groupParts.length - 1].push(node.textContent);
    }

    const text = groupParts
      .map((parts) => normalizeText(parts.join("")))
      .filter(Boolean)
      .join("\n\n");

    return {
      text,
      elements: blocks
    };
  }

  const BLOCK_DISPLAY_VALUES = new Set([
    "block",
    "flow-root",
    "list-item",
    "table",
    "table-row",
    "table-cell",
    "table-caption",
    "flex",
    "grid"
  ]);

  function nearestBlockAncestor(element, styleCache) {
    let current = element;
    while (current && current !== document.body) {
      let style = styleCache.get(current);
      if (!style) {
        style = window.getComputedStyle(current);
        styleCache.set(current, style);
      }

      if (BLOCK_DISPLAY_VALUES.has(style.display)) {
        return current;
      }

      current = current.parentElement;
    }

    return document.body;
  }

  function normalizeText(value) {
    return value.replace(/\s+/g, " ").trim();
  }

  function updateSelectionBox(rect) {
    state.selectionBox.classList.remove("ta-hidden");
    state.selectionBox.style.left = `${rect.left}px`;
    state.selectionBox.style.top = `${rect.top}px`;
    state.selectionBox.style.width = `${rect.width}px`;
    state.selectionBox.style.height = `${rect.height}px`;
  }

  function resetSelectionBox() {
    if (!state.selectionBox) {
      return;
    }

    state.selectionBox.classList.add("ta-hidden");
    state.selectionBox.style.width = "0px";
    state.selectionBox.style.height = "0px";
  }

  function viewportRectToDocumentRect(rect) {
    return {
      left: rect.left + window.scrollX,
      top: rect.top + window.scrollY,
      right: rect.right + window.scrollX,
      bottom: rect.bottom + window.scrollY,
      width: rect.width,
      height: rect.height
    };
  }

  function documentRectToViewportRect(rect) {
    return {
      left: rect.left - window.scrollX,
      top: rect.top - window.scrollY,
      right: rect.right - window.scrollX,
      bottom: rect.bottom - window.scrollY,
      width: rect.width,
      height: rect.height
    };
  }

  function normalizeRect(startX, startY, endX, endY) {
    const left = Math.min(startX, endX);
    const top = Math.min(startY, endY);
    const right = Math.max(startX, endX);
    const bottom = Math.max(startY, endY);

    return {
      left,
      top,
      right,
      bottom,
      width: right - left,
      height: bottom - top
    };
  }

  function rectanglesIntersect(rectA, rectB) {
    // Strict overlap: rects that merely touch at an edge do not count,
    // preventing tightly-packed adjacent lines from being selected.
    return (
      rectA.left < rectB.right &&
      rectA.right > rectB.left &&
      rectA.top < rectB.bottom &&
      rectA.bottom > rectB.top
    );
  }

  function isExtensionUiElement(element) {
    if (!(element instanceof Element)) {
      return false;
    }

    if (state.root && element === state.root) {
      return true;
    }

    const rootNode = typeof element.getRootNode === "function"
      ? element.getRootNode()
      : null;
    if (state.shadowRoot && rootNode === state.shadowRoot) {
      return true;
    }

    return Boolean(element.closest && element.closest(EXTENSION_UI_SELECTOR));
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function storageGet(defaults) {
    return new Promise((resolve, reject) => {
      chrome.storage.sync.get(defaults, (result) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(result);
        }
      });
    });
  }

  function sendRuntimeMessage(message) {
    return new Promise((resolve, reject) => {
      try {
        chrome.runtime.sendMessage(message, (response) => {
          if (chrome.runtime.lastError) {
            reject(toFriendlyRuntimeError(chrome.runtime.lastError.message));
            return;
          }

          resolve(response);
        });
      } catch (error) {
        reject(toFriendlyRuntimeError(error && error.message));
      }
    });
  }

  function toFriendlyRuntimeError(message) {
    if (message && message.includes("Extension context invalidated")) {
      return new Error("TuringAnchor was updated or reloaded. Refresh this page and select again.");
    }

    return new Error(message || "TuringAnchor could not reach its background service.");
  }
  function calculateFrameOffset() {
    let offsetX = 0;
    let offsetY = 0;
    try {
      let win = window;
      while (win !== window.top) {
        const frameElement = win.frameElement;
        if (frameElement) {
          const rect = frameElement.getBoundingClientRect();
          offsetX += rect.left;
          offsetY += rect.top;
        } else {
          break;
        }
        win = win.parent;
      }
    } catch (e) {
      // Cross-origin access might fail; use calculated values
    }
    return { x: offsetX, y: offsetY };
  }
})();
