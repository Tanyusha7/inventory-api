import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Express } from "express";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createAdmin } from "../src/auth/create-admin.js";
import type { Db } from "../src/db/client.js";
import { ADMIN, openTestDb } from "./helpers.js";

const MINUTE_MS = 60 * 1000;
const START = Date.parse("2026-01-01T00:00:00Z");

let db: Db;
let app: Express;
let time: number;

beforeEach(async () => {
  db = openTestDb();
  time = START;
  app = createApp({ db, now: () => new Date(time) });
  await createAdmin(db, ADMIN.username, ADMIN.password);
});

afterEach(() => {
  db.$client.close();
});

function attempt(username: string, password: string, to = app) {
  return request(to).post("/auth/login").send({ username, password });
}

/** Sends logins with a wrong password one by one and returns their statuses. */
async function fail(username: string, times: number): Promise<number[]> {
  const statuses: number[] = [];
  for (let i = 0; i < times; i++) {
    statuses.push((await attempt(username, "wrong horse battery")).status);
  }
  return statuses;
}

describe("brute-force protection", () => {
  it("answers 429 after 3 failed logins, with the right or a wrong password", async () => {
    expect(await fail("anna", 3)).toEqual([401, 401, 401]);
    for (const password of [ADMIN.password, "wrong horse battery"]) {
      const res = await attempt("anna", password);
      expect(res.status).toBe(429);
      expect(res.body).toEqual({ error: "Too many attempts" });
      expect(res.get("Set-Cookie")).toBeUndefined();
    }
  });

  it("ends the block 15 minutes after the 3rd failure and then counts from zero", async () => {
    await fail("anna", 2);
    time = START + 10 * MINUTE_MS;
    await fail("anna", 1);

    time = START + 25 * MINUTE_MS - 1;
    expect((await attempt("anna", ADMIN.password)).status).toBe(429);
    time = START + 25 * MINUTE_MS;
    expect(await fail("anna", 2)).toEqual([401, 401]);
    expect((await attempt("anna", ADMIN.password)).status).toBe(200);
  });

  it("does not count failures older than 15 minutes", async () => {
    await fail("anna", 1);
    time = START + 10 * MINUTE_MS;
    await fail("anna", 1);
    // The first failure no longer counts, the second one still does.
    time = START + 15 * MINUTE_MS;
    expect(await fail("anna", 1)).toEqual([401]);
    expect(await fail("anna", 2)).toEqual([401, 429]);
  });

  it("clears the count after a successful login", async () => {
    await fail("anna", 2);
    expect((await attempt("anna", ADMIN.password)).status).toBe(200);
    expect(await fail("anna", 2)).toEqual([401, 401]);
    expect((await attempt("anna", ADMIN.password)).status).toBe(200);
  });

  it("checks no more than 3 passwords when guesses arrive at the same time", async () => {
    const guesses = Array.from({ length: 6 }, () =>
      attempt("anna", "wrong horse battery"),
    );
    const statuses = (await Promise.all(guesses)).map(({ status }) => status);
    expect(statuses.sort()).toEqual([401, 401, 401, 429, 429, 429]);
  });

  it("accepts any number of right passwords at the same time", async () => {
    const logins = Array.from({ length: 5 }, () =>
      attempt("anna", ADMIN.password),
    );
    const statuses = (await Promise.all(logins)).map(({ status }) => status);
    expect(statuses).toEqual([200, 200, 200, 200, 200]);
  });

  it("counts an unknown username the same way, in any letter case", async () => {
    expect(await fail("nobody", 2)).toEqual([401, 401]);
    expect(await fail("NoBody", 2)).toEqual([401, 429]);
    const res = await attempt("nobody", ADMIN.password);
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ error: "Too many attempts" });
  });

  it("does not affect other usernames", async () => {
    await fail("nobody", 3);
    expect((await attempt("anna", ADMIN.password)).status).toBe(200);
  });

  it("keeps the block after a restart", async () => {
    await fail("anna", 3);
    const restarted = createApp({ db, now: () => new Date(time) });
    expect((await attempt("anna", ADMIN.password, restarted)).status).toBe(429);
  });

  it("does not count usernames that are too long for any Account", async () => {
    expect(await fail("a".repeat(32), 4)).toEqual([401, 401, 401, 429]);
    expect(await fail("a".repeat(33), 4)).toEqual([401, 401, 401, 401]);
  });
});
