import type { RequestHandler } from "express";
import { z } from "zod";

export const validate =
  (schema: any, where: "body" | "query" | "params" = "body"): RequestHandler =>
  (req, _res, next) => {
    try {
      (req as any)[where] = schema.parse((req as any)[where]);
      next();
    } catch (e) {
      next(e);
    }
  };

export const idParam =
  (name = "id"): RequestHandler =>
  (req, _res, next) => {
    const v = Number(req.params[name]);
    if (!Number.isInteger(v) || v <= 0)
      return next(Object.assign(new Error(`Invalid ${name}`), { status: 400 }));
    (req.params as any)[name] = v;
    next();
  };

const emptyToUndef = (v: any) => (v === "" || v === null ? undefined : v);
export const optStr = (max = 255) =>
  z.preprocess(emptyToUndef, z.string().trim().max(max).optional());
export const optNum = (min: number, max: number) =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : Number(v)),
    z.number().min(min).max(max).optional(),
  );
export const optInt = (min: number, max: number) =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(min).max(max).optional(),
  );
export const strList = (maxItems = 50, maxLen = 60) =>
  z.array(z.string().trim().min(1).max(maxLen)).max(maxItems);
export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
export const dateTimeStr = z
  .string()
  .refine((s) => !Number.isNaN(Date.parse(s)), "Invalid date/time");
export { z };
