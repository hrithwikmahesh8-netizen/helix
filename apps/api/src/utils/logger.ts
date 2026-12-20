// Minimal structured logger. Writes one JSON object per line so logs can be
// parsed by log aggregators. No external dependency.
const LEVELS: Record<string, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const configured = (process.env.LOG_LEVEL || "").toLowerCase();
const defaultLevel = process.env.NODE_ENV === "test" ? "warn" : "info";
const minLevel = LEVELS[configured] ?? LEVELS[defaultLevel] ?? LEVELS.info;

function write(level: string, message: string, meta?: Record<string, unknown>) {
  if ((LEVELS[level] ?? 0) < minLevel) return;
  const entry: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    msg: message,
  };
  if (meta) {
    for (const [key, value] of Object.entries(meta)) {
      if (value !== undefined) entry[key] = value;
    }
  }
  const line = JSON.stringify(entry) + "\n";
  if (level === "error" || level === "warn") process.stderr.write(line);
  else process.stdout.write(line);
}

export const logger = {
  debug: (message: string, meta?: Record<string, unknown>) => write("debug", message, meta),
  info: (message: string, meta?: Record<string, unknown>) => write("info", message, meta),
  warn: (message: string, meta?: Record<string, unknown>) => write("warn", message, meta),
  error: (message: string, meta?: Record<string, unknown>) => write("error", message, meta),
};