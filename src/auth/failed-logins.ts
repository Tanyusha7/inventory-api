import { eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { failedLogins } from "../db/schema.js";
import { MAX_USERNAME_LENGTH } from "./credentials.js";

const MAX_FAILURES = 3;
const WINDOW_MS = 15 * 60 * 1000;
const BLOCK_MS = 15 * 60 * 1000;

function findRecord(db: Db, username: string) {
  return db
    .select()
    .from(failedLogins)
    .where(eq(failedLogins.username, username))
    .get();
}

function isBlocked(db: Db, username: string, now: Date): boolean {
  const blockedUntil = findRecord(db, username)?.blockedUntil;
  return !!blockedUntil && blockedUntil > now;
}

function recordFailedLogin(db: Db, username: string, now: Date): void {
  // No Account has a longer username, so there is no password to guess.
  // Not recording longer ones keeps callers from filling the database with
  // huge usernames.
  if (username.length > MAX_USERNAME_LENGTH) return;
  const time = now.getTime();
  // `immediate` takes the write lock before the read. Otherwise a password
  // reset in another process could clear the record between the read and the
  // write, and the write would bring the old failures back.
  db.transaction(
    () => {
      const recent = (findRecord(db, username)?.failedAt ?? []).filter(
        (failure) => failure > time - WINDOW_MS,
      );
      const failedAt = [...recent, time];
      const blockedUntil =
        failedAt.length >= MAX_FAILURES ? new Date(time + BLOCK_MS) : null;
      db.insert(failedLogins)
        .values({ username, failedAt, blockedUntil })
        .onConflictDoUpdate({
          target: failedLogins.username,
          set: { failedAt, blockedUntil },
        })
        .run();
    },
    { behavior: "immediate" },
  );
}

/**
 * Forgets the failed logins of a username and ends its block.
 * `username` must already be normalized.
 */
export function clearFailedLogins(db: Db, username: string): void {
  db.delete(failedLogins).where(eq(failedLogins.username, username)).run();
}

/**
 * Returns a function that runs `checkCredentials` unless the username is
 * blocked, and counts the result: undefined is a failed login, anything else
 * a successful one. `username` must already be normalized.
 *
 * Checks for one username run one after another. Otherwise guesses sent at the
 * same time would all pass the block check before the first failure is counted.
 * The queue is in memory, which is enough for one server process (ADR 0001).
 */
export function createLoginLimiter(db: Db, now: () => Date) {
  /** The last queued check per username. These promises never reject. */
  const queues = new Map<string, Promise<unknown>>();

  return async function limitLogin<T>(
    username: string,
    checkCredentials: () => Promise<T | undefined>,
  ): Promise<T | "blocked" | undefined> {
    const check = async () => {
      if (isBlocked(db, username, now())) return "blocked";
      const account = await checkCredentials();
      if (account === undefined) recordFailedLogin(db, username, now());
      else clearFailedLogins(db, username);
      return account;
    };
    const result = (queues.get(username) ?? Promise.resolve()).then(check);
    const settled = result.catch(() => {});
    queues.set(username, settled);
    try {
      return await result;
    } finally {
      if (queues.get(username) === settled) queues.delete(username);
    }
  };
}
