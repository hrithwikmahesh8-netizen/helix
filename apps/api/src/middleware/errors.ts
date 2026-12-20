import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import multer from "multer";
import { config } from "../config/index.js";
import { drainRequest } from "./auth.js";
import { logger } from "../utils/logger.js";
import { recordError } from "../services/errorTracking.js";

export const notFound: RequestHandler = async (req, res) => {
  try {
    await drainRequest(req);
  } catch {
    // ignore
  }
  res.status(404).json({ success: false, error: "Route not found" });
};

// Safe error responses: never leak stack traces, SQL or secrets.
export const errorHandler: ErrorRequestHandler = async (err: any, req, res, _next) => {
  // Fully consume any unread request body (e.g. rejected multipart uploads)
  // before responding, so clients receive the error status instead of ECONNRESET.
  try {
    await drainRequest(req);
  } catch {
    // ignore
  }
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: "Validation failed",
      details: err.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
    });
    return;
  }
  if (err instanceof multer.MulterError) {
    const msg =
      err.code === "LIMIT_FILE_SIZE"
        ? `File too large (max ${Math.round(config.upload.maxBytes / 1048576)} MB)`
        : "Upload error";
    res.status(400).json({ success: false, error: msg });
    return;
  }
  if (err?.type === "entity.parse.failed") {
    res.status(400).json({ success: false, error: "Malformed JSON body" });
    return;
  }
  if (err?.code === "ER_DUP_ENTRY") {
    res.status(409).json({ success: false, error: "A record with these details already exists" });
    return;
  }
  if (err?.status && err.status < 500) {
    res.status(err.status).json({
      success: false,
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }
  logger.error("unhandled_error", {
    requestId: (req as any).id,
    method: req.method,
    path: req.originalUrl,
    userId: (req as any).user?.id ?? null,
    code: err?.code,
    message: err?.message,
    stack: config.isTest ? undefined : err?.stack,
  });
  try {
    await recordError(req as any, {
      source: "server",
      level: "error",
      message: err?.message,
      stack: err?.stack ?? null,
      path: req.originalUrl,
      method: req.method,
      status: 500,
      requestId: (req as any).id ?? null,
    });
  } catch {
    // ignore
  }
  res.status(500).json({ success: false, error: "Something went wrong on the server" });
};
