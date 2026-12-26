import { loadConfig } from "../config.js";
import { openDb, runMigrations, type Db } from "../db/client.js";
import { askCredentials } from "./ask-credentials.js";

/**
 * Asks for a username and a password, then runs `action` on the database from
 * `DATABASE_FILE` with all migrations applied. On error, prints the message
 * and sets exit code 1.
 */
export async function runCredentialsScript(
  passwordLabel: string,
  action: (db: Db, username: string, password: string) => Promise<void>,
): Promise<void> {
  try {
    const { username, password } = await askCredentials(passwordLabel);
    const db = openDb(loadConfig().databaseFile);
    try {
      runMigrations(db, "./drizzle");
      await action(db, username, password);
    } finally {
      db.$client.close();
    }
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  }
}
