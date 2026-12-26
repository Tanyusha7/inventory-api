import type { Db } from "../db/client.js";
import { accounts } from "../db/schema.js";
import { hashPassword } from "./password.js";

type NewAccount = Omit<typeof accounts.$inferInsert, "id" | "passwordHash"> & {
  password: string;
};

/**
 * Stores a new Account with a hashed password.
 * Expects valid credentials and a normalized username.
 * Returns undefined if the username is taken.
 */
export async function insertAccount(
  db: Db,
  { password, ...account }: NewAccount,
): Promise<{ id: number; username: string } | undefined> {
  return db
    .insert(accounts)
    .values({ ...account, passwordHash: await hashPassword(password) })
    .onConflictDoNothing({ target: accounts.username })
    .returning({ id: accounts.id, username: accounts.username })
    .get();
}
