import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { accounts } from "../db/schema.js";
import { requireValidCredentials } from "./credentials.js";
import { clearFailedLogins } from "./failed-logins.js";
import { hashPassword } from "./password.js";
import { deleteAccountSessions } from "./sessions.js";

/**
 * Sets a new password for an Admin, ends all of that Admin's sessions and
 * clears the username's failed logins.
 * Throws if the input is invalid or no Admin has this username.
 */
export async function resetAdminPassword(
  db: Db,
  username: string,
  newPassword: string,
): Promise<void> {
  const normalized = requireValidCredentials(username, newPassword);
  const passwordHash = await hashPassword(newPassword);
  // One transaction, so that the password never changes without the rest.
  // Queries on `db` inside it belong to it: `db` has a single connection.
  db.transaction(() => {
    const admin = db
      .update(accounts)
      .set({ passwordHash })
      .where(
        and(eq(accounts.username, normalized), eq(accounts.role, "admin")),
      )
      .returning({ id: accounts.id })
      .get();
    if (!admin) throw new Error("No Admin has this username");
    deleteAccountSessions(db, admin.id);
    clearFailedLogins(db, normalized);
  });
}
