import type { Express } from "express";
import request from "supertest";
import { createAdmin } from "../src/auth/create-admin.js";
import { openDb, runMigrations, type Db } from "../src/db/client.js";

export const ADMIN = { username: "anna", password: "correct horse battery" };

/** Opens an in-memory database with all migrations applied. */
export function openTestDb(): Db {
  const db = openDb(":memory:");
  runMigrations(db, "./drizzle");
  return db;
}

/** Logs in over HTTP and returns the value for a `Cookie` request header. */
export async function login(
  app: Express,
  credentials: { username: string; password: string } = ADMIN,
): Promise<string> {
  const res = await request(app).post("/auth/login").send(credentials);
  const cookie = res.get("Set-Cookie")?.[0]?.split(";")[0];
  if (res.status !== 200 || !cookie) {
    throw new Error(`Login failed with status ${res.status}`);
  }
  return cookie;
}

/** Creates an Admin and returns a logged-in cookie. */
export async function loginAsNewAdmin(app: Express, db: Db): Promise<string> {
  await createAdmin(db, ADMIN.username, ADMIN.password);
  return login(app);
}
