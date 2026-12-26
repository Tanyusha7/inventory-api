import { createAdmin } from "../auth/create-admin.js";
import { loadConfig } from "../config.js";
import { openDb, runMigrations } from "../db/client.js";
import { askCredentials } from "./ask-credentials.js";

try {
  const { username, password } = await askCredentials("Password");
  const db = openDb(loadConfig().databaseFile);
  try {
    runMigrations(db, "./drizzle");
    const admin = await createAdmin(db, username, password);
    console.log(`Admin "${admin.username}" created.`);
  } finally {
    db.$client.close();
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
