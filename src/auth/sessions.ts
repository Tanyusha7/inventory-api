import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { accounts, sessions } from "../db/schema.js";

export const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

export type CurrentAccount = Pick<
  typeof accounts.$inferSelect,
  "id" | "username" | "role"
>;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Starts a session and returns its token. Only the token's hash is stored. */
export function createSession(db: Db, accountId: number, now: Date): string {
  const token = randomBytes(32).toString("base64url");
  db.insert(sessions)
    .values({
      tokenHash: hashToken(token),
      accountId,
      createdAt: now,
      expiresAt: new Date(now.getTime() + SESSION_LIFETIME_MS),
    })
    .run();
  return token;
}

/**
 * Returns the Account that a valid session belongs to.
 * Deletes the session if it has expired.
 */
export function findSessionAccount(
  db: Db,
  token: string,
  now: Date,
): CurrentAccount | undefined {
  const found = db
    .select({
      expiresAt: sessions.expiresAt,
      account: {
        id: accounts.id,
        username: accounts.username,
        role: accounts.role,
      },
    })
    .from(sessions)
    .innerJoin(accounts, eq(sessions.accountId, accounts.id))
    .where(eq(sessions.tokenHash, hashToken(token)))
    .get();
  if (!found) return undefined;
  if (found.expiresAt <= now) {
    deleteSession(db, token);
    return undefined;
  }
  return found.account;
}

/** Ends every session of an Account. */
export function deleteAccountSessions(db: Db, accountId: number): void {
  db.delete(sessions).where(eq(sessions.accountId, accountId)).run();
}

export function deleteSession(db: Db, token: string): void {
  db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token))).run();
}

/** Deletes all sessions of an Account, so that it is logged out everywhere. */
export function deleteAccountSessions(db: Db, accountId: number): void {
  db.delete(sessions).where(eq(sessions.accountId, accountId)).run();
}
