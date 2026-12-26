import type { Express } from "express";
import request from "supertest";
import { expect } from "vitest";
import { createAdmin } from "../src/auth/create-admin.js";
import { openDb, runMigrations, type Db } from "../src/db/client.js";
import { movementLines, movements, products } from "../src/db/schema.js";

export const ADMIN = { username: "anna", password: "correct horse battery" };
export const EMPLOYEE = { username: "boris", password: "staple gun and tape" };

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

/**
 * Creates an Employee through `POST /employees` and returns that Employee's
 * logged-in cookie. `adminCookie` is the cookie of the Admin who creates it.
 */
export async function loginAsNewEmployee(
  app: Express,
  adminCookie: string,
  credentials: { username: string; password: string } = EMPLOYEE,
): Promise<string> {
  const res = await request(app)
    .post("/employees")
    .set("Cookie", adminCookie)
    .send(credentials);
  if (res.status !== 201) {
    throw new Error(`Employee creation failed with status ${res.status}`);
  }
  return login(app, credentials);
}

/** Adds an Admin and an Employee to `db` and returns the Employee's cookie. */
export async function loginAsFirstEmployee(app: Express, db: Db): Promise<string> {
  return loginAsNewEmployee(app, await loginAsNewAdmin(app, db));
}

/** Empties the inventory tables and keeps the Accounts and sessions. */
export function clearInventory(db: Db): void {
  db.delete(movementLines).run();
  db.delete(movements).run();
  db.delete(products).run();
}

/** The body of a 400 answer with one problem for each of `fields`. */
export function invalidInput(fields: string[]) {
  return {
    error: "Invalid input",
    details: fields.map((field) => ({ field, message: expect.any(String) })),
  };
}
