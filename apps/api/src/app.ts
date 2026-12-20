import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import cookieParser from "cookie-parser";
import { config } from "./config/index.js";
import { pool, one } from "./db/pool.js";
import { openapiSpec } from "./openapi.js";
import { notFound, errorHandler } from "./middleware/errors.js";
import { requestId } from "./middleware/requestId.js";
import { requestLogger } from "./middleware/requestLogger.js";
import authRoutes from "./routes/auth.js";
import studentRoutes from "./routes/students.js";
import resumeRoutes from "./routes/resumes.js";
import jobRoutes from "./routes/jobs.js";
import applicationRoutes from "./routes/applications.js";
import recruiterRoutes from "./routes/recruiter.js";
import placementRoutes from "./routes/placement.js";
import adminRoutes from "./routes/admin.js";
import aptitudeRoutes from "./routes/aptitude.js";
import miscRoutes from "./routes/misc.js";
import observabilityRoutes from "./routes/observability.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy ? 1 : false);
  app.use(requestId);
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
      hsts: config.env === "production" ? { maxAge: 15552000, includeSubDomains: true } : false,
      referrerPolicy: { policy: "no-referrer" },
    }),
  );
  app.use(
    cors({
      origin: config.clientOrigins,
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: "200kb" }));
  app.use(requestLogger);

  const mk = (windowMs, max) =>
    rateLimit({
      windowMs,
      max: config.isTest ? 10000 : max,
      standardHeaders: true,
      legacyHeaders: false,
      message: { success: false, error: "Too many requests, please try again later" },
    });
  app.use("/api/auth/login", mk(15 * 60 * 1000, 20));
  app.use("/api/auth/register", mk(60 * 60 * 1000, 20));
  app.use("/api/auth/forgot-password", mk(60 * 60 * 1000, 10));
  app.use("/api/auth/reset-password", mk(60 * 60 * 1000, 10));
  app.post("/api/resumes", mk(60 * 60 * 1000, 30));
  app.use("/api", mk(60 * 1000, 300));

  app.get("/api/openapi.json", (_req, res) => res.json(openapiSpec));
  app.get("/api/health", async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      const m = await one("SELECT COUNT(*) AS n FROM schema_migrations");
      res.json({ success: true, data: { status: "ok", time: new Date().toISOString(), db: "ok", migrations: m?.n ?? 0 } });
    } catch (e: any) {
      res.status(503).json({ success: false, error: "unhealthy", data: { status: "down", message: e?.message } });
    }
  });
  app.use("/api/auth", authRoutes);
  app.use("/api/students", studentRoutes);
  app.use("/api/resumes", resumeRoutes);
  app.use("/api/jobs", jobRoutes);
  app.use("/api/applications", applicationRoutes);
  app.use("/api/recruiter", recruiterRoutes);
  app.use("/api/placement", placementRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/aptitude-tests", aptitudeRoutes);
  app.use("/api", miscRoutes);
  app.use("/api", observabilityRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
