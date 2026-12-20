declare module "pdf-parse/lib/pdf-parse.js" {
  interface PdfParseResult {
    text: string;
    numpages: number;
    [key: string]: unknown;
  }

  export default function pdfParse(buffer: Buffer | Uint8Array): Promise<PdfParseResult>;
}
