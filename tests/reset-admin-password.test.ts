import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createAdmin } from "../src/auth/create-admin.js";
import { resetAdminPassword } from "../src/auth/reset-admin-password.js";
import type { Db } from "../src/db/client.js";
import {
  ADMIN,
  EMPLOYEE,
  login,
  loginAsNewAdmin,
  loginAsNewEmployee,
  openTestDb,
} from "./helpers.js";

const NEW_PASSWORD = "a brand new password";

let db: Db;

beforeEach(() => {
  db = openTestDb();
});

afterEach(() => {
  db.$client.close();
});

describe("resetAdminPassword", () => {
  it("makes the new password log in and the old one fail", async () => {
    const app = createApp({ db });
    await createAdmin(db, ADMIN.username, ADMIN.password);
    await resetAdminPassword(db, "ANNA", NEW_PASSWORD);

    const withNew = await request(app)
      .post("/auth/login")
      .send({ ...ADMIN, password: NEW_PASSWORD });
    expect(withNew.status).toBe(200);
    expect(withNew.body.role).toBe("admin");

    const withOld = await request(app).post("/auth/login").send(ADMIN);
    expect(withOld.status).toBe(401);
    expect(withOld.body).toEqual({ error: "Invalid credentials" });
  });

  it("ends every session of that Admin and of nobody else", async () => {
    const app = createApp({ db });
    const first = await loginAsNewAdmin(app, db);
    const second = await login(app);
    const other = { username: "olga", password: "another long password" };
    await createAdmin(db, other.username, other.password);
    const otherCookie = await login(app, other);

    await resetAdminPassword(db, ADMIN.username, NEW_PASSWORD);

    for (const cookie of [first, second]) {
      const res = await request(app).get("/auth/me").set("Cookie", cookie);
      expect(res.status).toBe(401);
    }
    const res = await request(app).get("/auth/me").set("Cookie", otherCookie);
    expect(res.status).toBe(200);
  });

  it("ends the failed-login block, so that the new password works at once", async () => {
    const app = createApp({ db });
    await createAdmin(db, ADMIN.username, ADMIN.password);
    const attempt = (password: string) =>
      request(app)
        .post("/auth/login")
        .send({ ...ADMIN, password });
    for (let i = 0; i < 3; i++) await attempt("wrong horse battery");
    expect((await attempt(ADMIN.password)).status).toBe(429);

    await resetAdminPassword(db, "ANNA", NEW_PASSWORD);
    expect((await attempt(NEW_PASSWORD)).status).toBe(200);
  });

  it("refuses an Employee and changes nothing", async () => {
    const app = createApp({ db });
    const cookie = await loginAsNewEmployee(app, await loginAsNewAdmin(app, db));

    await expect(
      resetAdminPassword(db, EMPLOYEE.username, NEW_PASSWORD),
    ).rejects.toThrow("No Admin has this username");

    const me = await request(app).get("/auth/me").set("Cookie", cookie);
    expect(me.status).toBe(200);
    const relogin = await request(app).post("/auth/login").send(EMPLOYEE);
    expect(relogin.status).toBe(200);
  });

  it("refuses an unknown username and creates no Account", async () => {
    const app = createApp({ db });
    await expect(
      resetAdminPassword(db, "nobody", NEW_PASSWORD),
    ).rejects.toThrow("No Admin has this username");

    const res = await request(app)
      .post("/auth/login")
      .send({ username: "nobody", password: NEW_PASSWORD });
    expect(res.status).toBe(401);
  });

  it("keeps the old password if the sessions cannot be deleted", async () => {
    const app = createApp({ db });
    await loginAsNewAdmin(app, db);
    db.$client.exec(
      `CREATE TRIGGER keep_sessions BEFORE DELETE ON sessions
       BEGIN SELECT RAISE(ABORT, 'sessions are locked'); END`,
    );

    await expect(
      resetAdminPassword(db, ADMIN.username, NEW_PASSWORD),
    ).rejects.toThrow("sessions are locked");

    const res = await request(app).post("/auth/login").send(ADMIN);
    expect(res.status).toBe(200);
  });

  it.each([11, 129])(
    "rejects a new password of %i characters and changes nothing",
    async (length) => {
      const app = createApp({ db });
      const cookie = await loginAsNewAdmin(app, db);
      await expect(
        resetAdminPassword(db, ADMIN.username, "x".repeat(length)),
      ).rejects.toThrow("Password must be 12 to 128 characters");

      const me = await request(app).get("/auth/me").set("Cookie", cookie);
      expect(me.status).toBe(200);
      const relogin = await request(app).post("/auth/login").send(ADMIN);
      expect(relogin.status).toBe(200);
    },
  );
});
