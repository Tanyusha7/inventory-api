import express, { Router } from "express";
import { and, eq } from "drizzle-orm";
import { normalizeUsername } from "../auth/credentials.js";
import { createLoginLimiter } from "../auth/failed-logins.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { clearSessionCookie, setSessionCookie } from "../auth/session-cookie.js";
import { createSession, deleteSession } from "../auth/sessions.js";
import type { Db } from "../db/client.js";
import { accounts } from "../db/schema.js";

/**
 * Starts a session if the Account is still active and still has
 * `passwordHash`, the hash that the slow password check used. Returns the
 * session token, or undefined if a deactivation or a password reset came first.
 *
 * The reset runs in another process. `immediate` takes the write lock before
 * the read, so a reset commits either before it, or after the insert and then
 * deletes the new session too.
 */
function startSession(
  db: Db,
  { id, passwordHash }: Pick<typeof accounts.$inferSelect, "id" | "passwordHash">,
  now: Date,
): string | undefined {
  // `db` has one connection, so its statements here join the transaction.
  return db.transaction(
    () => {
      const unchanged = db
        .select({ id: accounts.id })
        .from(accounts)
        .where(
          and(
            eq(accounts.id, id),
            eq(accounts.passwordHash, passwordHash),
            eq(accounts.deactivated, false),
          ),
        )
        .get();
      return unchanged && createSession(db, id, now);
    },
    { behavior: "immediate" },
  );
}

/** The public login route. */
export function loginRouter(db: Db, now: () => Date): Router {
  const router = Router();
  // Checked when the username is unknown, so that the response time does not
  // reveal which usernames exist.
  const dummyHash = hashPassword("");
  const limitLogin = createLoginLimiter(db, now);

  /** Logs the Account in. Returns undefined if the credentials are refused. */
  async function logIn(username: string, password: string) {
    const account = db
      .select()
      .from(accounts)
      .where(eq(accounts.username, username))
      .get();
    const passwordMatches = await verifyPassword(
      password,
      account?.passwordHash ?? (await dummyHash),
    );
    if (!account || !passwordMatches) return undefined;
    const token = startSession(db, account, now());
    return token && { account, token };
  }

  router.post("/auth/login", express.json(), async (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== "string" || typeof password !== "string") {
      res.status(400).json({ error: "Invalid input" });
      return;
    }
    const normalized = normalizeUsername(username);
    const loggedIn = await limitLogin(normalized, () =>
      logIn(normalized, password),
    );
    if (loggedIn === "blocked") {
      res.status(429).json({ error: "Too many attempts" });
      return;
    }
    if (!loggedIn) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }
    const { account, token } = loggedIn;
    setSessionCookie(res, token);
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
