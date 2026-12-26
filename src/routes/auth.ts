import express, { Router } from "express";
import { eq } from "drizzle-orm";
import { normalizeUsername } from "../auth/credentials.js";
import { createLoginLimiter } from "../auth/failed-logins.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { clearSessionCookie, setSessionCookie } from "../auth/session-cookie.js";
import { createSession, deleteSession } from "../auth/sessions.js";
import type { Db } from "../db/client.js";
import { accounts } from "../db/schema.js";

/**
 * Reads the flag anew. Call it after the slow password check, so that a
 * deactivation during the check leaves no live session behind. Between this
 * call and `createSession`, do not wait for I/O or timers: another request
 * could run then.
 */
function isDeactivated(db: Db, accountId: number): boolean {
  const account = db
    .select({ deactivated: accounts.deactivated })
    .from(accounts)
    .where(eq(accounts.id, accountId))
    .get();
  return account?.deactivated ?? true;
}

/** The public login route. */
export function loginRouter(db: Db, now: () => Date): Router {
  const router = Router();
  // Checked when the username is unknown, so that the response time does not
  // reveal which usernames exist.
  const dummyHash = hashPassword("");
  const limitLogin = createLoginLimiter(db, now);

  /** Returns the Account that may log in with these credentials. */
  async function checkCredentials(username: string, password: string) {
    const account = db
      .select()
      .from(accounts)
      .where(eq(accounts.username, username))
      .get();
    const passwordMatches = await verifyPassword(
      password,
      account?.passwordHash ?? (await dummyHash),
    );
    if (!account || !passwordMatches || isDeactivated(db, account.id)) {
      return undefined;
    }
    return account;
  }

  router.post("/auth/login", express.json(), async (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== "string" || typeof password !== "string") {
      res.status(400).json({ error: "Invalid input" });
      return;
    }
    const normalized = normalizeUsername(username);
    const account = await limitLogin(normalized, () =>
      checkCredentials(normalized, password),
    );
    if (account === "blocked") {
      res.status(429).json({ error: "Too many attempts" });
      return;
    }
    if (!account) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }
    setSessionCookie(res, createSession(db, account.id, now()));
    res.json({
      id: account.id,
      username: account.username,
      role: account.role,
    });
  });

  return router;
}

/** Routes for every logged-in Account. Mount after `requireSession`. */
export function authRouter(db: Db): Router {
  const router = Router();

  router.get("/auth/me", (_req, res) => {
    res.json(res.locals.account);
  });

  router.post("/auth/logout", (_req, res) => {
    deleteSession(db, res.locals.sessionToken);
    clearSessionCookie(res);
    res.status(204).end();
  });

  return router;
}
