import dotenv from "dotenv";
dotenv.config();

const env = process.env;
const isTest = env.NODE_ENV === "test";
const clientOrigins = (env.CLIENT_ORIGIN || "http://localhost:3000,http://127.0.0.1:3000,http://localhost:8080,http://127.0.0.1:8080,http://localhost:5173,http://127.0.0.1:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const sessionTtlHours = Number(env.SESSION_TTL_HOURS || 8);

export const config = {
  env: env.NODE_ENV || "development",
  isTest,
  port: Number(env.PORT || 4000),
  clientOrigins,
  clientOrigin: clientOrigins.join(","),
  trustProxy: env.TRUST_PROXY === "true" || env.TRUST_PROXY === "1",
  db: {
    host: env.DB_HOST || "localhost",
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER || "root",
    password: env.DB_PASSWORD ?? "",
    database: isTest
      ? env.DB_NAME_TEST || `${env.DB_NAME || "helix_api"}_test`
      : env.DB_NAME || "helix_api",
  },
  session: {
    cookieName: env.SESSION_COOKIE_NAME || "helix_session",
    csrfCookieName: env.CSRF_COOKIE_NAME || "helix_csrf",
    ttlHours: sessionTtlHours,
    ttlMs: sessionTtlHours * 60 * 60 * 1000,
    secure:
      env.COOKIE_SECURE === "true" ||
      (env.NODE_ENV === "production" && env.COOKIE_SECURE !== "false"),
  },
  upload: {
    dir: env.UPLOAD_DIR || "uploads",
    maxBytes: Number(env.MAX_UPLOAD_MB || 5) * 1024 * 1024,
  },
  seedPassword: env.SEED_DEMO_PASSWORD || "Demo@12345",
  // Scales every API rate limit. The E2E web server sets this so the whole suite can run in one pass.
  rateLimitMultiplier: Math.max(1, Number(env.RATE_LIMIT_MULTIPLIER) || 1),
};
