let pdfjsPromise = null;

/** pdf.js is heavy — only load it when someone actually imports a PDF. */
export async function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const pdfjs = await import('pdfjs-dist');
      const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      return pdfjs;
    })().catch((error) => {
      pdfjsPromise = null;
      throw error;
    });
  }
  return pdfjsPromise;
}

const MAX_PAGES = 40;

/** Cheap page count — used right after an upload. */
export async function countPdfPages(blob) {
  const pdfjs = await loadPdfjs();
  const buffer = await blob.arrayBuffer();
  const task = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const document = await task.promise;
  const pages = document.numPages;
  // pdf.js v6 exposes teardown on the loading task, not the document.
  await task.destroy().catch(() => {});
  return pages;
}

/** Group pdf.js text items into lines, keeping reading order. */
function itemsToText(items) {
  const lines = new Map();
  items.forEach((item) => {
    if (!item.str) return;
    const y = Math.round(item.transform[5] * 2) / 2;
    if (!lines.has(y)) lines.set(y, []);
    lines.get(y).push({ x: item.transform[4], text: item.str });
  });

  return [...lines.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([, parts]) =>
      parts
        .sort((a, b) => a.x - b.x)
        .map((part) => part.text)
        .join(' ')
        .replace(/\s{2,}/g, ' ')
        .trim()
    )
    .filter(Boolean)
    .join('\n');
}

async function renderPageToDataUrl(page) {
  const viewport = page.getViewport({ scale: 2 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const context = canvas.getContext('2d');
  await page.render({ canvasContext: context, viewport, canvas }).promise;
  return canvas.toDataURL('image/png');
}

let workerPromise = null;

async function getOcrWorker(logger) {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import('tesseract.js');
      return createWorker('eng', 1, { logger });
    })().catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

/**
 * Read a PDF and return its text, page by page.
 *
 * Text-based PDFs use the embedded text layer. Pages with no usable text
 * (a scan) are rendered to an image and read with OCR, if OCR can be loaded.
 */
export async function extractPdf(file, { onProgress = () => {}, signal } = {}) {
  if (!file) throw new Error('Choose a PDF file first.');
  if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) {
    throw new Error('That file is not a PDF.');
  }
  if (file.size > 30 * 1024 * 1024) {
    throw new Error('PDFs must be 30 MB or smaller.');
  }

  onProgress({ stage: 'reading', message: 'Opening the PDF…', percent: 2 });

  const pdfjs = await loadPdfjs();
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const document = await loadingTask.promise;
  const pageCount = Math.min(document.numPages, MAX_PAGES);
  const pages = [];
  let ocrWorker = null;
  let ocrUsed = 0;
  let ocrFailed = false;

  try {
    for (let index = 1; index <= pageCount; index += 1) {
      if (signal?.aborted) throw new Error('Import cancelled.');
      onProgress({
        stage: 'text',
        message: `Reading page ${index} of ${pageCount}…`,
        percent: Math.round(5 + (index / pageCount) * 45),
      });

      const page = await document.getPage(index);
      const content = await page.getTextContent();
      let text = itemsToText(content.items);

      let usedOcr = false;
      if (text.replace(/\s/g, '').length < 40) {
        onProgress({
          stage: 'ocr',
          message: `Page ${index} looks scanned — reading it with OCR…`,
          percent: Math.round(5 + (index / pageCount) * 45),
        });
        try {
          ocrWorker = ocrWorker || (await getOcrWorker());
          const image = await renderPageToDataUrl(page);
          const result = await ocrWorker.recognize(image);
          if (result?.data?.text) {
            text = result.data.text;
            ocrUsed += 1;
            usedOcr = true;
          }
        } catch {
          ocrFailed = true;
        }
      }

      pages.push({ page: index, text, ocr: usedOcr });
      page.cleanup();
    }
  } finally {
    if (ocrWorker) {
      try {
        ocrWorker.terminate();
      } catch {
        /* already gone */
      }
    }
    await loadingTask.destroy().catch(() => {});
  }

  const text = pages.map((page) => page.text).join('\n');
  const characters = text.replace(/\s/g, '').length;

  if (characters < 30) {
    throw new Error(
      ocrFailed || !ocrUsed
        ? 'No text could be read from this PDF. It looks like a scan and OCR could not process it — try a cleaner scan or a text-based PDF.'
        : 'No text could be read from this PDF. If it is a scan, export it as text or upload page images instead.'
    );
  }

  return {
    pages,
    text,
    pageCount: document.numPages,
    truncated: document.numPages > MAX_PAGES,
    ocrPages: ocrUsed,
  };
}
