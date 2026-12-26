import type { Db } from "../db/client.js";
import { credentialProblems, normalizeUsername } from "./credentials.js";
import { insertAccount } from "./insert-account.js";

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
    throw new Error(problems.map(({ message }) => message).join("\n"));
  }
  const created = await insertAccount(db, {
    username: normalized,
    password,
    role: "admin",
    createdAt: new Date(),
  });
  if (!created) {
    throw new Error("Username taken");
  }
  return created;
}
