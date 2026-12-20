import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";

declare global {
  namespace Express {
    interface Request {
      id?: string;
    }
  }
}

export function requestId(req: Request, res: Response, next: NextFunction) {
  const incoming = req.get("x-request-id");
  const id = (incoming && incoming.trim()) || crypto.randomUUID();
  req.id = id.slice(0, 128);
  res.setHeader("X-Request-Id", req.id);
  next();
}