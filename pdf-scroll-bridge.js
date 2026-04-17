(function () {
  if (window.TuringAnchorPdfScrollBridgeLoaded) {
    return;
  }
  window.TuringAnchorPdfScrollBridgeLoaded = true;

  const PDF_SCROLL_EVENT = "ta-pdf-scroll";
  const PDF_SCROLL_HANDLED_ATTR = "data-ta-pdf-scroll-handled";

  document.addEventListener(PDF_SCROLL_EVENT, (event) => {
    const detail = event.detail || {};
    if (typeof detail.deltaX !== "number" || typeof detail.deltaY !== "number") {
      return;
    }

    const handled = scrollPdfViewer(detail.deltaX, detail.deltaY);
    if (handled && detail.requestId && document.documentElement) {
      document.documentElement.setAttribute(
        PDF_SCROLL_HANDLED_ATTR,
        String(detail.requestId)
      );
    }
  }, true);

  function scrollPdfViewer(deltaX, deltaY) {
    const pdfViewer = document.querySelector("pdf-viewer");
    if (!pdfViewer) {
      return false;
    }

    if (scrollWithViewport(pdfViewer, deltaX, deltaY)) {
      return true;
    }

    if (scrollWithScroller(pdfViewer, deltaX, deltaY)) {
      return true;
    }

    return false;
  }

  function scrollWithViewport(pdfViewer, deltaX, deltaY) {
    try {
      const viewport = pdfViewer.viewport;
      const position = viewport && viewport.position;
      if (!position || typeof viewport.setPosition !== "function") {
        return false;
      }

      viewport.setPosition({
        x: (Number(position.x) || 0) + deltaX,
        y: (Number(position.y) || 0) + deltaY
      });
      return true;
    } catch (error) {
      console.debug("TuringAnchor viewport scroll failed.", error);
      return false;
    }
  }

  function scrollWithScroller(pdfViewer, deltaX, deltaY) {
    try {
      const scroller = (pdfViewer.$ && pdfViewer.$.scroller) ||
        (pdfViewer.shadowRoot && (
          pdfViewer.shadowRoot.querySelector("#scroller") ||
          pdfViewer.shadowRoot.querySelector("#viewerContainer") ||
          pdfViewer.shadowRoot.querySelector("#container")
        ));

      if (!(scroller instanceof HTMLElement)) {
        return false;
      }

      scroller.scrollBy({
        left: deltaX,
        top: deltaY,
        behavior: "auto"
      });
      return true;
    } catch (error) {
      console.debug("TuringAnchor scroller scroll failed.", error);
      return false;
    }
  }
})();
