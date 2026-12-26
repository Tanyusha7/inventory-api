import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { loginAsNewAdmin, loginAsNewEmployee, openTestDb } from "./helpers.js";

let db: Db;

beforeEach(() => {
  db = openTestDb();
});

afterEach(() => {
  db.$client.close();
  vi.restoreAllMocks();
});

describe("fallback handlers", () => {
  it("returns 404 JSON for an unknown route to an Employee", async () => {
    const app = createApp({ db });
    const cookie = await loginAsNewEmployee(app, await loginAsNewAdmin(app, db));
    const res = await request(app).get("/no-such-route").set("Cookie", cookie);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not Found" });
  });

  it("returns 500 JSON without a stack trace for an unhandled error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const app = createApp({ db }, (a) => {
      a.get("/boom", async () => {
        throw new Error("secret detail");
      });
    });
    const cookie = await loginAsNewEmployee(app, await loginAsNewAdmin(app, db));
    const res = await request(app).get("/boom").set("Cookie", cookie);
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: "Internal Server Error" });
    expect(res.text).not.toContain("secret detail");
  });
});
