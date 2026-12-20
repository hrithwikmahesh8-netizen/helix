// OCR helper for scanned/image-only PDFs.
// Renders PDF pages to PNG with pdf-to-png-converter, then runs Tesseract.js.
// Returns the recognised text (possibly empty) for the whole document.
import { pdfToPng } from "pdf-to-png-converter";
import { createWorker } from "tesseract.js";

const MAX_PAGES = 10;
const SCALE = 2;

export async function ocrPdfBuffer(buffer: Buffer): Promise<string> {
  let pages;
  try {
    pages = await pdfToPng(buffer, {
      viewportScale: SCALE,
      returnPageContent: true,
      pagesToProcess: Array.from({ length: MAX_PAGES }, (_, i) => i + 1),
    });
  } catch {
    return "";
  }
  if (!pages || pages.length === 0) return "";

  let worker;
  try {
    worker = await createWorker("eng");
    const chunks: string[] = [];
    for (const page of pages) {
      if (!page.content) continue;
      try {
        const { data } = await worker.recognize(page.content);
        if (data?.text) chunks.push(data.text);
      } catch {
        // skip unreadable page
      }
    }
    return chunks.join("\n\n").trim();
  } catch {
    return "";
  } finally {
    await worker?.terminate().catch(() => undefined);
  }
}