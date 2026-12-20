import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";
import { config } from "../config/index.js";
import { HttpError } from "../utils/helpers.js";

export const uploadRoot = path.resolve(
  process.cwd(),
  config.upload.dir,
  config.isTest ? "test" : "",
);
fs.mkdirSync(uploadRoot, { recursive: true });

const ALLOWED: Record<string, string> = {
  "application/pdf": ".pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
};

// Files are stored under random generated names (never the user-supplied name) outside any static web root.
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadRoot),
  filename: (_req, file, cb) =>
    cb(null, `${crypto.randomUUID()}${ALLOWED[file.mimetype] || ".bin"}`),
});

export const resumeUpload = multer({
  storage,
  limits: { fileSize: config.upload.maxBytes, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED[file.mimetype] || ext !== ALLOWED[file.mimetype])
      return cb(new HttpError(400, "Only PDF and DOCX files are allowed"));
    cb(null, true);
  },
}).single("resume");

// Magic-byte check: the content must really be a PDF (%PDF-) or a DOCX (ZIP: PK\x03\x04).
export function verifyMagicBytes(filePath, mime) {
  const fd = fs.openSync(filePath, "r");
  const buf = Buffer.alloc(5);
  fs.readSync(fd, buf, 0, 5, 0);
  fs.closeSync(fd);
  if (mime === "application/pdf") return buf.toString("latin1").startsWith("%PDF-");
  return buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
}
