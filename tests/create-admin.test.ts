import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createAdmin } from "../src/auth/create-admin.js";
import type { Db } from "../src/db/client.js";
import { openTestDb } from "./helpers.js";

const PASSWORD = "correct horse battery";

let db: Db;

beforeEach(() => {
  db = openTestDb();
});

afterEach(() => {
  db.$client.close();
});

describe("createAdmin", () => {
  it("creates an Account that can log in as an Admin", async () => {
    await createAdmin(db, "Anna", PASSWORD);
    const res = await request(createApp({ db }))
      .post("/auth/login")
      .send({ username: "anna", password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: expect.any(Number),
      username: "anna",
      role: "admin",
    });
  });

  it("rejects a taken username in any letter case and keeps the old password", async () => {
    await createAdmin(db, "anna", PASSWORD);
    await expect(createAdmin(db, "ANNA", "another password")).rejects.toThrow(
      "Username taken",
    );
    const res = await request(createApp({ db }))
      .post("/auth/login")
      .send({ username: "anna", password: PASSWORD });
    expect(res.status).toBe(200);
  });

  it.each(["abc", "a".repeat(32), "a.b_c-9"])(
    "accepts the username %j",
    async (username) => {
      await expect(createAdmin(db, username, PASSWORD)).resolves.toMatchObject({
        username,
      });
    },
  );

  it.each(["", "ab", "a".repeat(33), "anna b", " anna", "анна", "anna\n"])(
    "rejects the username %j",
    async (username) => {
      await expect(createAdmin(db, username, PASSWORD)).rejects.toThrow(
        /username/i,
      );
    },
  );

  it.each([12, 128])("accepts a password of %i characters", async (length) => {
    await expect(
      createAdmin(db, "anna", "ж".repeat(length)),
    ).resolves.toMatchObject({ username: "anna" });
  });

  it.each([0, 11, 129])(
    "rejects a password of %i characters",
    async (length) => {
      await expect(
        createAdmin(db, "anna", "x".repeat(length)),
      ).rejects.toThrow(/password/i);
    },
  );
});
