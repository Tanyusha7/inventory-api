import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openDb, runMigrations, type Db } from "../src/db/client.js";

let db: Db;
let dir: string | undefined;

afterEach(() => {
  db.$client.close();
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

describe("runMigrations", () => {
  it("applies the project's migrations folder", () => {
    db = openDb(":memory:");
    expect(runMigrations(db, "./drizzle")).toBe(true);
  });

  it("skips without error when no migrations exist yet", () => {
    db = openDb(":memory:");
    dir = mkdtempSync(join(tmpdir(), "inventory-migrations-"));
    expect(runMigrations(db, join(dir, "missing"))).toBe(false);
  });
});
