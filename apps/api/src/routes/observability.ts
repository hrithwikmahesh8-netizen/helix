import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z, validate } from "../middleware/validate.js";
import { asyncH, ok, HttpError } from "../utils/helpers.js";
import { recordError } from "../services/errorTracking.js";
import { logger } from "../utils/logger.js";
import { config } from "../config/index.js";

const router = Router();

const clientErrorLimit = rateLimit({
  windowMs: 60 * 1000,
  max: config.isTest ? 10000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: "Too many requests, please try again later" },
});

router.use(clientErrorLimit);

const clientErrorSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  stack: z.string().max(20000).optional(),
  url: z.string().max(500).optional(),
  userAgent: z.string().max(500).optional(),
  requestId: z.string().max(128).optional(),
});

router.post(
  ["/client-errors", "/errors", "/observability/errors", "/telemetry/errors"],
  validate(clientErrorSchema),
  asyncH(async (req, res) => {
    await recordError(req, {
      source: "client",
      level: "error",
      message: req.body.message,
      stack: req.body.stack ?? null,
      path: req.body.url ?? null,
      requestId: req.body.requestId ?? req.id ?? null,
      userAgent: req.body.userAgent ?? req.get("user-agent") ?? null,
    });
    logger.warn("client_error_reported", { requestId: req.id, message: req.body.message });
    ok(res, { message: "Error recorded" });
  }),
);

export default router;
