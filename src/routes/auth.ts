import express, { Router } from "express";
import { eq } from "drizzle-orm";
import { normalizeUsername } from "../auth/credentials.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { clearSessionCookie, setSessionCookie } from "../auth/session-cookie.js";
import { createSession, deleteSession } from "../auth/sessions.js";
import type { Db } from "../db/client.js";
import { accounts } from "../db/schema.js";

/** The public login route. */
export function loginRouter(db: Db, now: () => Date): Router {
  const router = Router();
  // Checked when the username is unknown, so that the response time does not
  // reveal which usernames exist.
  const dummyHash = hashPassword("");

  router.post("/auth/login", express.json(), async (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== "string" || typeof password !== "string") {
      res.status(400).json({ error: "Invalid input" });
      return;
    }
    const account = db
      .select()
      .from(accounts)
      .where(eq(accounts.username, normalizeUsername(username)))
      .get();
    const passwordMatches = await verifyPassword(
      password,
      account?.passwordHash ?? (await dummyHash),
    );
    if (!account || !passwordMatches) {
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
