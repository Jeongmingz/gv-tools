import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";

export type Point = { x: number; y: number };
export type Mask = { left: number; top: number; width: number; height: number };
export type Masks = Record<number, Mask[]>;

export function relativePoint(x: number, y: number, bounds: DOMRect): Point {
  return {
    x: Math.min(1, Math.max(0, (x - bounds.left) / bounds.width)),
    y: Math.min(1, Math.max(0, (y - bounds.top) / bounds.height)),
  };
}

export function rectangle(a: Point, b: Point): Mask {
  return {
    left: Math.min(a.x, b.x),
    top: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

export function pixelBounds(mask: Mask, width: number, height: number): Mask {
  const left = Math.floor(mask.left * width);
  const top = Math.floor(mask.top * height);
  return {
    left,
    top,
    width: Math.ceil((mask.left + mask.width) * width) - left,
    height: Math.ceil((mask.top + mask.height) * height) - top,
  };
}

export async function openPdf(file: File, signal: AbortSignal) {
  const [pdfjs, data] = await Promise.all([import("pdfjs-dist"), file.arrayBuffer()]);
  signal.throwIfAborted();
  pdfjs.GlobalWorkerOptions.workerSrc = `/pdfjs/pdf.worker.min.mjs?v=${pdfjs.version}`;
  const task = pdfjs.getDocument({
    data,
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    stopAtErrors: true,
    isEvalSupported: false,
  });
  signal.addEventListener("abort", () => void task.destroy(), { once: true });
  return task.promise;
}

export function renderPage(page: PDFPageProxy, canvas: HTMLCanvasElement, thumbnail = false) {
  const size = page.getViewport({ scale: 1 });
  const scale = Math.min(
    thumbnail ? 240 / Math.max(size.width, size.height) : 2.5,
    8192 / Math.max(size.width, size.height),
    Math.sqrt(10_000_000 / (size.width * size.height)),
  );
  const viewport = page.getViewport({ scale });
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  return page.render({ canvas, viewport });
}

function encodeImage(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Image encoding failed"));
      },
      "image/jpeg",
      0.95,
    );
  });
}

export async function exportMaskedPdf(
  source: PDFDocumentProxy,
  masks: Masks,
  signal: AbortSignal,
  onProgress: (page: number) => void,
) {
  const { PDFDocument } = await import("pdf-lib");
  // Never copy source objects, including hidden text, forms and attachments.
  const output = await PDFDocument.create();
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Canvas unavailable");
  try {
    for (let number = 1; number <= source.numPages; number++) {
      signal.throwIfAborted();
      onProgress(number);
      const page = await source.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      await renderPage(page, canvas).promise;
      context.fillStyle = "#000";
      for (const mask of masks[number] ?? []) {
        const rect = pixelBounds(mask, canvas.width, canvas.height);
        context.fillRect(rect.left, rect.top, rect.width, rect.height);
      }
      const blob = await encodeImage(canvas);
      const image = await output.embedJpg(await blob.arrayBuffer());
      output.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
      page.cleanup();
    }
    return await output.save();
  } finally {
    canvas.width = canvas.height = 0;
  }
}
