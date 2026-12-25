import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema.js";

export type Db = BetterSQLite3Database<typeof schema> & {
  $client: Database.Database;
};

/** Opens a SQLite database. Pass ":memory:" for an in-memory database. */
export function openDb(file: string): Db {
  if (file !== ":memory:") {
    mkdirSync(dirname(file), { recursive: true });
  }
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  return drizzle(sqlite, { schema });
}

/**
 * Applies the SQL migrations in `migrationsFolder`.
 * Skips the step while `drizzle-kit generate` has produced no migrations yet.
 * Returns true if migrations ran.
 */
export function runMigrations(db: Db, migrationsFolder: string): boolean {
  if (!existsSync(join(migrationsFolder, "meta", "_journal.json"))) {
    return false;
  }
  migrate(db, { migrationsFolder });
  return true;
}
