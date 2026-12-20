// Local PDF/DOCX/TXT extraction. No paid APIs.
// Scanned/image-only PDFs are OCR'd when possible.

const MIN_CHARS = 120;
const MAX_BYTES = 5 * 1024 * 1024;

export async function extractResumeText(file: File): Promise<string> {
  if (file.size > MAX_BYTES) throw new Error("Resume must be 5 MB or smaller.");
  const name = file.name.toLowerCase();

  if (name.endsWith(".txt") || file.type === "text/plain") {
    const text = (await file.text()).trim();
    if (text.length < MIN_CHARS) throw new Error("That text file is too short to score.");
    return text;
  }

  if (name.endsWith(".docx") || file.type.includes("wordprocessingml")) {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    const text = value
      .replace(/\u00a0/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (text.length < MIN_CHARS)
      throw new Error("This DOCX looks empty. Paste the resume text instead.");
    return text;
  }

  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    const pdfjs = await import("pdfjs-dist");
    const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const data = new Uint8Array(await file.arrayBuffer());
    const doc = await pdfjs.getDocument({ data }).promise;
    const pages: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      // Rebuild line breaks from item positions so the parsing agent can see headings and bullets.
      let out = "";
      let lastY: number | null = null;
      for (const it of content.items) {
        if (!("str" in it)) continue;
        const y = Math.round((it.transform as number[])[5] ?? 0);
        if (lastY !== null && Math.abs(y - lastY) > 3) out += "\n";
        else if (out && !out.endsWith(" ") && !out.endsWith("\n")) out += " ";
        out += it.str;
        lastY = y;
        if ("hasEOL" in it && it.hasEOL) {
          out += "\n";
          lastY = null;
        }
      }
      pages.push(out);
    }
    let text = pages
      .join("\n")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    // Scanned/image-only PDFs: fall back to OCR of the rendered pages.
    if (text.length < MIN_CHARS) {
      try {
        const { createWorker } = await import("tesseract.js");
        const worker = await createWorker("eng");
        const ocrPages: string[] = [];
        for (let i = 1; i <= Math.min(doc.numPages, 10); i++) {
          const page = await doc.getPage(i);
          const viewport = page.getViewport({ scale: 2 });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext("2d");
          if (!ctx) continue;
          await page.render({ canvas, canvasContext: ctx, viewport }).promise;
          const { data } = await worker.recognize(canvas);
          if (data?.text) ocrPages.push(data.text);
        }
        await worker.terminate();
        const ocrText = ocrPages
          .join("\n")
          .replace(/[ \t]+\n/g, "\n")
          .replace(/\n{3,}/g, "\n\n")
          .trim();
        if (ocrText.length >= MIN_CHARS) text = ocrText;
      } catch {
        // OCR unavailable or failed; fall through to the error below.
      }
    }

    if (text.length < MIN_CHARS) {
      throw new Error(
        "This PDF looks scanned or image-only. OCR was attempted but did not recover usable text. Export a text-based PDF or paste the text instead.",
      );
    }
    return text;
  }

  throw new Error("Only PDF, DOCX and TXT files are supported.");
}
