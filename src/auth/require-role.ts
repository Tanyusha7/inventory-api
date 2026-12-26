import type { RequestHandler } from "express";
import type { CurrentAccount } from "./sessions.js";

/** Answers 403 unless the Account has `role`. Mount after `requireSession`. */
export function requireRole(role: CurrentAccount["role"]): RequestHandler {
  return (_req, res, next) => {
    if (res.locals.account.role !== role) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    next();
  };
}
