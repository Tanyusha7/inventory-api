import { afterEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { openDb, type Db } from "../src/db/client.js";

let db: Db;

afterEach(() => {
  if (db.$client.open) db.$client.close();
});

describe("GET /health", () => {
  it("returns 200 when the database answers", async () => {
    db = openDb(":memory:");
    const res = await request(createApp({ db })).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", db: "ok" });
  });

  it("returns 503 when the database is unavailable", async () => {
    db = openDb(":memory:");
    const app = createApp({ db });
    db.$client.close();
    const res = await request(app).get("/health");
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: "error", db: "unavailable" });
  });
});
