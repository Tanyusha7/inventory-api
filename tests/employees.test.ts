import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Express } from "express";
import request from "supertest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import {
  EMPLOYEE,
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

  it("opens a new route to Employees only by default", async () => {
    app = createApp({ db }, (a) => {
      a.get("/products", (_req, res) => {
        res.json([]);
      });
    });
    const employeeCookie = await loginAsNewEmployee(app, adminCookie);

    const asEmployee = await request(app).get("/products").set("Cookie", employeeCookie);
    expect(asEmployee.status).toBe(200);
    const asAdmin = await request(app).get("/products").set("Cookie", adminCookie);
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
