import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Express } from "express";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createAdmin } from "../src/auth/create-admin.js";
import type { Db } from "../src/db/client.js";
import {
  ADMIN,
  EMPLOYEE,
  login,
  loginAsNewAdmin,
  loginAsNewEmployee,
  openTestDb,
} from "./helpers.js";

let db: Db;
let app: Express;
let adminCookie: string;

beforeEach(async () => {
  db = openTestDb();
  app = createApp({ db });
  adminCookie = await loginAsNewAdmin(app, db);
});

afterEach(() => {
  db.$client.close();
});

function createEmployee(body: object, cookie = adminCookie) {
  return request(app).post("/employees").set("Cookie", cookie).send(body);
}

describe("POST /employees", () => {
  it("creates an Employee and returns the id and the username in lower case", async () => {
    const res = await createEmployee({ ...EMPLOYEE, username: "Boris" });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: expect.any(Number), username: "boris" });
  });

  it("creates an Account that can log in as an Employee", async () => {
    const cookie = await loginAsNewEmployee(app, adminCookie);
    const res = await request(app).get("/auth/me").set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: expect.any(Number),
      username: "boris",
      role: "employee",
    });
  });

  it.each([
    ["a short username", { ...EMPLOYEE, username: "bo" }, ["username"]],
    ["a short password", { ...EMPLOYEE, password: "short" }, ["password"]],
    ["two bad values", { username: "b b", password: "" }, ["username", "password"]],
    ["wrong types", { username: 1, password: null }, ["username", "password"]],
    ["no fields", {}, ["username", "password"]],
    ["an array", [], ["username", "password"]],
    ["a role", { ...EMPLOYEE, role: "admin" }, ["role"]],
    ["the role employee", { ...EMPLOYEE, role: "employee" }, ["role"]],
    [
      "an extra field next to a bad value",
      { ...EMPLOYEE, password: "short", deactivated: true },
      ["password", "deactivated"],
    ],
    [
      "an extra field named __proto__",
      JSON.parse(`{"username":"boris","password":"${EMPLOYEE.password}","__proto__":1}`),
      ["__proto__"],
    ],
  ])("answers 400 and names the fields for %s", async (_name, body, fields) => {
    const res = await createEmployee(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: "Invalid input",
      details: fields.map((field) => ({ field, message: expect.any(String) })),
    });
  });

  it("answers 400 for a body that is not JSON", async () => {
    const res = await request(app)
      .post("/employees")
      .set("Cookie", adminCookie)
      .type("form")
      .send(EMPLOYEE);
    expect(res.status).toBe(400);
  });

  it("answers 400 for malformed JSON", async () => {
    const res = await request(app)
      .post("/employees")
      .set({ Cookie: adminCookie, "Content-Type": "application/json" })
      .send("{");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Invalid input" });
  });

  it.each([
    ["an Admin", "ANNA"],
    ["an Employee", "Boris"],
  ])("answers 409 for the username of %s in any letter case", async (_name, username) => {
    await loginAsNewEmployee(app, adminCookie);
    const res = await createEmployee({ ...EMPLOYEE, username });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Username taken" });
  });
});

describe("GET /employees", () => {
  function listEmployees(cookie = adminCookie) {
    return request(app).get("/employees").set("Cookie", cookie);
  }

  it("shows each Employee with the creation time in UTC and the Admin who created it", async () => {
    app = createApp({ db, now: () => new Date("2026-03-01T12:30:00+02:00") });
    adminCookie = await login(app);
    const admin = await request(app).get("/auth/me").set("Cookie", adminCookie);
    const employee = await createEmployee(EMPLOYEE);

    const res = await listEmployees();
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      {
        id: employee.body.id,
        username: "boris",
        deactivated: false,
        createdAt: "2026-03-01T10:30:00.000Z",
        createdBy: { id: admin.body.id, username: "anna" },
      },
    ]);
  });

  it("sorts Employees by username", async () => {
    for (const username of ["clara", "boris", "dina"]) {
      await createEmployee({ ...EMPLOYEE, username });
    }
    const res = await listEmployees();
    expect(res.body.map((e: { username: string }) => e.username)).toEqual([
      "boris",
      "clara",
      "dina",
    ]);
  });

  it("answers an empty array when there are only Admins", async () => {
    const res = await listEmployees();
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("shows the right creator for Employees of different Admins", async () => {
    const olga = { ...ADMIN, username: "olga" };
    await createAdmin(db, olga.username, olga.password);
    const olgaCookie = await login(app, olga);
    await createEmployee({ ...EMPLOYEE, username: "boris" }, olgaCookie);
    await createEmployee({ ...EMPLOYEE, username: "clara" });

    const res = await listEmployees();
    expect(res.body).toMatchObject([
      { username: "boris", createdBy: { username: "olga" } },
      { username: "clara", createdBy: { username: "anna" } },
    ]);
  });
});

describe("POST /employees/:id/deactivate", () => {
  function deactivate(id: number | string, cookie = adminCookie) {
    return request(app).post(`/employees/${id}/deactivate`).set("Cookie", cookie);
  }

  async function employeeWithSession() {
    const cookie = await loginAsNewEmployee(app, adminCookie);
    const me = await request(app).get("/auth/me").set("Cookie", cookie);
    return { id: me.body.id as number, cookie };
  }

  it("ends all open sessions of the Employee and no others", async () => {
    const { id, cookie } = await employeeWithSession();
    const secondCookie = await login(app, EMPLOYEE);
    const colleagueCookie = await loginAsNewEmployee(app, adminCookie, {
      ...EMPLOYEE,
      username: "clara",
    });

    const res = await deactivate(id);
    expect(res.status).toBe(204);

    for (const [session, status] of [
      [cookie, 401],
      [secondCookie, 401],
      [colleagueCookie, 200],
      [adminCookie, 200],
    ] as const) {
      const me = await request(app).get("/auth/me").set("Cookie", session);
      expect(me.status).toBe(status);
    }
  });

  it("makes a login with the right password fail like a wrong password", async () => {
    const { id } = await employeeWithSession();
    await deactivate(id);
    const res = await request(app).post("/auth/login").send(EMPLOYEE);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Invalid credentials" });
    expect(res.get("Set-Cookie")).toBeUndefined();
  });

  it("counts logins with the right password as failed logins", async () => {
    const { id } = await employeeWithSession();
    await deactivate(id);
    const statuses: number[] = [];
    for (let attempt = 1; attempt <= 4; attempt++) {
      const res = await request(app).post("/auth/login").send(EMPLOYEE);
      statuses.push(res.status);
    }
    expect(statuses).toEqual([401, 401, 401, 429]);
  });

  it("refuses a login that is in flight during the deactivation", async () => {
    const { id } = await employeeWithSession();
    // The login checks the password for much longer than a deactivation takes.
    const [loginRes, deactivateRes] = await Promise.all([
      request(app).post("/auth/login").send(EMPLOYEE),
      deactivate(id),
    ]);
    expect(deactivateRes.status).toBe(204);
    expect(loginRes.status).toBe(401);
    expect(loginRes.get("Set-Cookie")).toBeUndefined();
  });

  it("answers 404 for an Admin's id and keeps the Admin's Account usable", async () => {
    const me = await request(app).get("/auth/me").set("Cookie", adminCookie);
    const res = await deactivate(me.body.id);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not Found" });

    const after = await request(app).get("/auth/me").set("Cookie", adminCookie);
    expect(after.status).toBe(200);
    await expect(login(app)).resolves.toBeTruthy();
  });

  it("answers 404 for an unknown id", async () => {
    const { id } = await employeeWithSession();
    const res = await deactivate(id + 1);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not Found" });
  });

  it("answers 404 for a malformed id and deactivates nobody", async () => {
    const { id, cookie } = await employeeWithSession();
    for (const malformed of [
      "abc",
      "-1",
      `${id}abc`,
      `${id}.0`,
      `0${id}`,
      `%20${id}`,
      `0x${id}`,
      "9".repeat(400),
    ]) {
      const res = await deactivate(malformed);
      expect(res.status, malformed).toBe(404);
      expect(res.body).toEqual({ error: "Not Found" });
    }
    const me = await request(app).get("/auth/me").set("Cookie", cookie);
    expect(me.status).toBe(200);
  });

  it("answers 204 again for a Deactivated Employee, who stays deactivated", async () => {
    const { id } = await employeeWithSession();
    await deactivate(id);
    const res = await deactivate(id);
    expect(res.status).toBe(204);
    const loginRes = await request(app).post("/auth/login").send(EMPLOYEE);
    expect(loginRes.status).toBe(401);
  });

  it("answers 403 to an Employee and deactivates nobody", async () => {
    const { id, cookie } = await employeeWithSession();
    const res = await deactivate(id, cookie);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Forbidden" });
    const me = await request(app).get("/auth/me").set("Cookie", cookie);
    expect(me.status).toBe(200);
  });

  it("answers 401 without a session and deactivates nobody", async () => {
    const { id, cookie } = await employeeWithSession();
    const res = await request(app).post(`/employees/${id}/deactivate`);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
    const me = await request(app).get("/auth/me").set("Cookie", cookie);
    expect(me.status).toBe(200);
  });

  it("keeps the Deactivated Employee in the list with the flag set", async () => {
    const { id } = await employeeWithSession();
    await createEmployee({ ...EMPLOYEE, username: "clara" });
    await deactivate(id);
    const res = await request(app).get("/employees").set("Cookie", adminCookie);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject([
      { id, username: "boris", deactivated: true },
      { username: "clara", deactivated: false },
    ]);
  });

  it("keeps the username of a Deactivated Employee taken", async () => {
    const { id } = await employeeWithSession();
    await deactivate(id);
    const res = await createEmployee(EMPLOYEE);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Username taken" });
  });
});

describe("role rules", () => {
  it("answers 403 to an Employee who calls POST /employees", async () => {
    const cookie = await loginAsNewEmployee(app, adminCookie);
    const res = await createEmployee({ username: "clara", password: EMPLOYEE.password }, cookie);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Forbidden" });
  });

  it("answers 401 to POST /employees without a session", async () => {
    const res = await request(app).post("/employees").send(EMPLOYEE);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
  });

  it("answers 403 to an Employee who calls GET /employees", async () => {
    const cookie = await loginAsNewEmployee(app, adminCookie);
    const res = await request(app).get("/employees").set("Cookie", cookie);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Forbidden" });
  });

  it("answers 401 to GET /employees without a session", async () => {
    const res = await request(app).get("/employees");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
  });

  it("opens a new route to Employees only by default", async () => {
    app = createApp({ db }, (a) => {
      a.get("/new-route", (_req, res) => {
        res.json([]);
      });
    });
    const employeeCookie = await loginAsNewEmployee(app, adminCookie);

    const asEmployee = await request(app).get("/new-route").set("Cookie", employeeCookie);
    expect(asEmployee.status).toBe(200);
    const asAdmin = await request(app).get("/new-route").set("Cookie", adminCookie);
    expect(asAdmin.status).toBe(403);
    expect(asAdmin.body).toEqual({ error: "Forbidden" });
  });

  it("answers 403 to an Admin on an unknown path", async () => {
    const res = await request(app).get("/no-such-route").set("Cookie", adminCookie);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Forbidden" });
  });

  it("lets an Employee log out", async () => {
    const cookie = await loginAsNewEmployee(app, adminCookie);
    const res = await request(app).post("/auth/logout").set("Cookie", cookie);
    expect(res.status).toBe(204);
    const after = await request(app).get("/auth/me").set("Cookie", cookie);
    expect(after.status).toBe(401);
  });
});
