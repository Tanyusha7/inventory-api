import type { RequestHandler } from "express";
import type { Db } from "../db/client.js";
import { readSessionCookie } from "./session-cookie.js";
import { findSessionAccount, type CurrentAccount } from "./sessions.js";

declare global {
  namespace Express {
    /** Set by `requireSession`, so only present on routes mounted after it. */
    interface Locals {
      account: CurrentAccount;
      sessionToken: string;
    }
  }
}

/** Answers 401 unless the request carries a valid session. */
export function requireSession(db: Db, now: () => Date): RequestHandler {
  return (req, res, next) => {
    const token = readSessionCookie(req);
    const account = token && findSessionAccount(db, token, now());
    if (!token || !account) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    res.locals.account = account;
    res.locals.sessionToken = token;
    next();
  };
}
