import { resetAdminPassword } from "../auth/reset-admin-password.js";
import { loadConfig } from "../config.js";
import { openDb, runMigrations } from "../db/client.js";
import { askCredentials } from "./ask-credentials.js";

try {
  const { username, password } = await askCredentials("New password");
  const db = openDb(loadConfig().databaseFile);
  try {
    runMigrations(db, "./drizzle");
    await resetAdminPassword(db, username, password);
    console.log("Password changed. All sessions of this Admin have ended.");
  } finally {
    db.$client.close();
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
