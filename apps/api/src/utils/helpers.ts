import type { NextFunction, Request, RequestHandler, Response } from "express";

export const parseJson = (s: any, fallback: any = null): any => {
  if (s === null || s === undefined || s === "") return fallback;
  if (typeof s === "object") return s;
  try {
    return JSON.parse(s);
  } catch {
    return fallback;
  }
};
export const toJson = (v: any): string | null =>
  v === undefined || v === null ? null : JSON.stringify(v);

export class HttpError extends Error {
  status: number;
  details?: any;
  constructor(status: number, message: string, details?: any) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export type AsyncHandler = (req: Request, res: Response, next: NextFunction) => Promise<any>;
export const asyncH =
  (fn: AsyncHandler): RequestHandler =>
  (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

export const ok = (res: Response, data: any = {}, status = 200) =>
  res.status(status).json({ success: true, data });

export const pageParams = (q: any, defLimit = 20) => {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || defLimit));
  return { page, limit, offset: (page - 1) * limit };
};

export const todayStr = () => new Date().toISOString().slice(0, 10);
// Escape LIKE wildcards so user input is matched literally.
export const escapeLike = (value: string) => value.replace(/[\\%_]/g, (c) => `\\${c}`);
export const clientIp = (req: Request) => (req.ip || "").slice(0, 64);
