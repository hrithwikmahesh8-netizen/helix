import type { AuthUser } from "../middleware/auth.js";

declare global {
  namespace Express {
    interface Request {
      user: AuthUser;
      sessionId?: number;
      company: any;
    }
  }
}

export {};
