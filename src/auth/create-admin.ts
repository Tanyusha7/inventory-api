import type { Db } from "../db/client.js";
import { accounts } from "../db/schema.js";
import { credentialProblems, normalizeUsername } from "./credentials.js";
import { hashPassword } from "./password.js";

/**
 * Creates an Account with the role `admin`.
 * Throws if the input is invalid or the username is taken.
 */
export async function createAdmin(
  db: Db,
  username: string,
  password: string,
): Promise<{ id: number; username: string }> {
  const normalized = normalizeUsername(username);
  const problems = credentialProblems(normalized, password);
  if (problems.length > 0) {
    throw new Error(problems.join("\n"));
  }
  const created = db
    .insert(accounts)
    .values({
      username: normalized,
      passwordHash: await hashPassword(password),
      role: "admin",
      createdAt: new Date(),
    })
    .onConflictDoNothing({ target: accounts.username })
    .returning({ id: accounts.id, username: accounts.username })
    .get();
  // Typed as always present, but it is undefined after a conflict.
  if (!created) {
    throw new Error("Username taken");
  }
  return created;
}
