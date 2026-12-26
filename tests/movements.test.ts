import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Express } from "express";
import request from "supertest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import {
  clearInventory,
  EMPLOYEE,
  invalidInput,
  login,
  loginAsFirstEmployee,
  loginAsNewEmployee,
  openTestDb,
} from "./helpers.js";

const NOW = "2026-03-01T10:30:00.000Z";

let db: Db;
let app: Express;
let cookie: string;
/** Ids of a Product in `kg` and a Product in `pcs`, new for every test. */
let flour: number;
let eggs: number;

// Logging in is slow, so all tests of this file share the Accounts.
beforeAll(async () => {
  db = openTestDb();
  app = createApp({ db, now: () => new Date(NOW) });
  cookie = await loginAsFirstEmployee(app, db);
});

beforeEach(async () => {
  clearInventory(db);
  flour = await newProduct("Flour", "kg");
  eggs = await newProduct("Eggs", "pcs");
});

afterAll(() => {
  db.$client.close();
});

async function newProduct(name: string, unit: string): Promise<number> {
  const res = await request(app)
    .post("/products")
    .set("Cookie", cookie)
    .send({ name, sku: name, unit });
  expect(res.status).toBe(201);
  return res.body.id;
}

function line(productId: unknown, quantity: unknown) {
  return { productId, quantity };
}

function postMovement(body: object, asCookie = cookie) {
  return request(app).post("/movements").set("Cookie", asCookie).send(body);
}

/** Records a Movement that must succeed, and returns its id. */
async function record(type: string, ...lines: object[]): Promise<number> {
  const res = await postMovement({ type, lines });
  expect(res.status).toBe(201);
  return res.body.id;
}

function getMovement(id: number | string) {
  return request(app).get(`/movements/${id}`).set("Cookie", cookie);
}

async function balance(productId: number): Promise<number> {
  const res = await request(app).get("/products").set("Cookie", cookie);
  return res.body.find((product: { id: number }) => product.id === productId).balance;
}

/** Expects that no Movement after `lastId` was stored and no Balance changed. */
async function expectNothingRecorded(lastId = 0, flourBalance = 0, eggsBalance = 0) {
  expect((await getMovement(lastId + 1)).status).toBe(404);
  expect(await balance(flour)).toBe(flourBalance);
  expect(await balance(eggs)).toBe(eggsBalance);
}

describe("POST /movements", () => {
  it("records a Receipt of several Products and raises their Balances", async () => {
    const me = await request(app).get("/auth/me").set("Cookie", cookie);
    const res = await postMovement({
      type: "receipt",
      note: "  first delivery ",
      lines: [line(flour, 12.5), line(eggs, 30)],
    });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(Number),
      type: "receipt",
      createdAt: NOW,
      createdBy: { id: me.body.id, username: EMPLOYEE.username },
      note: "first delivery",
      lines: [
        { product: { id: flour, name: "Flour", sku: "FLOUR", unit: "kg" }, quantity: 12.5 },
        { product: { id: eggs, name: "Eggs", sku: "EGGS", unit: "pcs" }, quantity: 30 },
      ],
    });
    expect(await balance(flour)).toBe(12.5);
    expect(await balance(eggs)).toBe(30);
  });

  it("records a Write-off and lowers the Balances", async () => {
    await record("receipt", line(flour, 10), line(eggs, 30));
    const res = await postMovement({
      type: "write-off",
      lines: [line(eggs, 12), line(flour, 2.5)],
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      type: "write-off",
      lines: [
        { product: { id: eggs }, quantity: 12 },
        { product: { id: flour }, quantity: 2.5 },
      ],
    });
    expect(await balance(flour)).toBe(7.5);
    expect(await balance(eggs)).toBe(18);
  });

  it("adds 0.1 and 0.2 to exactly 0.3, and a Write-off of 0.3 leaves 0", async () => {
    await record("receipt", line(flour, 0.1));
    await record("receipt", line(flour, 0.2));
    expect(await balance(flour)).toBe(0.3);
    await record("write-off", line(flour, 0.3));
    expect(await balance(flour)).toBe(0);
  });

  it("keeps the Balance equal to the Receipts minus the Write-offs", async () => {
    await record("receipt", line(flour, 1.001), line(eggs, 5));
    await record("receipt", line(flour, 4.35));
    await record("write-off", line(flour, 0.351), line(eggs, 2));
    await record("receipt", line(eggs, 7));
    await record("write-off", line(flour, 2));
    expect(await balance(flour)).toBe(3);
    expect(await balance(eggs)).toBe(10);
  });

  it.each([
    ["missing", undefined],
    ["null", null],
    ["empty", ""],
    ["only spaces", "   "],
  ])("shows a note that is %s as null", async (_name, note) => {
    const res = await postMovement({ type: "receipt", note, lines: [line(flour, 1)] });
    expect(res.status).toBe(201);
    expect(res.body.note).toBeNull();
  });

  it("accepts a note of 500 characters and 100 Lines", async () => {
    const lines = [];
    for (let i = 0; i < 100; i++) lines.push(line(await newProduct(`P${i}`, "g"), 1));
    const res = await postMovement({ type: "receipt", note: "n".repeat(500), lines });
    expect(res.status).toBe(201);
    expect(res.body.lines).toHaveLength(100);
  });

  it.each([
    ["kg", [0.001, 1.001, 4.35, 999_999.999, 1_000_000], [0, -1, 0.0001, 1.0005, 1_000_000.001]],
    ["l", [0.125], [0.1255]],
    ["m", [2.999], [2.9999]],
    ["pcs", [1, 1_000_000], [0, -1, 0.5, 1_000_001]],
    ["g", [250], [0.1]],
    ["ml", [330], [330.5]],
  ])("checks the quantity of a Product in %s", async (unit, valid, invalid) => {
    const id = await newProduct("Measured", unit);
    for (const quantity of valid) {
      const res = await postMovement({ type: "receipt", lines: [line(id, quantity)] });
      expect(res.status, `${quantity}`).toBe(201);
      expect(res.body.lines[0].quantity).toBe(quantity);
    }
    const before = await balance(id);
    for (const quantity of invalid) {
      const res = await postMovement({ type: "receipt", lines: [line(id, quantity)] });
      expect(res.status, `${quantity}`).toBe(400);
      expect(res.body).toEqual(invalidInput(["lines[0].quantity"]));
    }
    expect(await balance(id)).toBe(before);
  });

  it.each<[string, () => object, string[]]>([
    ["no fields", () => ({}), ["type", "lines"]],
    ["an unknown type", () => ({ type: "sale", lines: [line(flour, 1)] }), ["type"]],
    ["no Lines", () => ({ type: "receipt", lines: [] }), ["lines"]],
    ["Lines that are not an array", () => ({ type: "receipt", lines: line(flour, 1) }), ["lines"]],
    [
      "101 Lines",
      () => ({ type: "receipt", lines: Array.from({ length: 101 }, () => line(flour, 1)) }),
      ["lines"],
    ],
    [
      "a Line that is not an object",
      () => ({ type: "receipt", lines: [line(flour, 1), null, 5, []] }),
      ["lines[1]", "lines[2]", "lines[3]"],
    ],
    [
      "an empty Line",
      () => ({ type: "receipt", lines: [{}] }),
      ["lines[0].productId", "lines[0].quantity"],
    ],
    [
      "a quantity as text",
      () => ({ type: "receipt", lines: [line(flour, "1")] }),
      ["lines[0].quantity"],
    ],
    [
      "a productId that is not a whole number",
      () => ({ type: "receipt", lines: [line(`${flour}`, 1), line(1.5, 1), line(1e300, 1)] }),
      ["lines[0].productId", "lines[1].productId", "lines[2].productId"],
    ],
    [
      "an unknown Product next to a valid Line",
      () => ({ type: "receipt", lines: [line(flour, 1), line(9999, 1)] }),
      ["lines[1].productId"],
    ],
    [
      "a repeated Product",
      () => ({ type: "receipt", lines: [line(flour, 1), line(eggs, 1), line(flour, 2)] }),
      ["lines[2].productId"],
    ],
    [
      "a long note",
      () => ({ type: "receipt", note: "n".repeat(501), lines: [line(flour, 1)] }),
      ["note"],
    ],
    [
      "a note that is not text",
      () => ({ type: "receipt", note: 5, lines: [line(flour, 1)] }),
      ["note"],
    ],
    [
      "a time and an author from the client",
      () => ({ type: "receipt", lines: [line(flour, 1)], createdAt: NOW, createdBy: 1 }),
      ["createdAt", "createdBy"],
    ],
    [
      "problems in several places",
      () => ({ type: "", note: 1, lines: [{ ...line(eggs, 1.5), unit: "kg" }], extra: 1 }),
      ["type", "note", "extra", "lines[0].quantity", "lines[0].unit"],
    ],
  ])("answers 400, names the fields and records nothing for %s", async (_name, body, fields) => {
    const res = await postMovement(body());
    expect(res.status).toBe(400);
    expect(res.body).toEqual(invalidInput(fields));
    await expectNothingRecorded();
  });

  it("refuses a Write-off as a whole and names every Product with too low a Balance", async () => {
    const salt = await newProduct("Salt", "kg");
    const last = await record("receipt", line(flour, 2.5), line(eggs, 3));
    const res = await postMovement({
      type: "write-off",
      lines: [line(flour, 2.501), line(eggs, 1), line(salt, 1)],
    });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: "Insufficient balance",
      products: [
        { productId: flour, balance: 2.5 },
        { productId: salt, balance: 0 },
      ],
    });
    await expectNothingRecorded(last, 2.5, 3);
  });

  it("refuses a Write-off when only its last Line is too large", async () => {
    const last = await record("receipt", line(flour, 2.5), line(eggs, 3));
    const res = await postMovement({
      type: "write-off",
      lines: [line(flour, 1), line(eggs, 4)],
    });
    expect(res.status).toBe(409);
    expect(res.body.products).toEqual([{ productId: eggs, balance: 3 }]);
    await expectNothingRecorded(last, 2.5, 3);
  });
});

describe("GET /movements/:id", () => {
  it("shows the Movement as it was answered when recorded", async () => {
    const recorded = await postMovement({
      type: "receipt",
      note: "n",
      lines: [line(eggs, 2), line(flour, 0.5)],
    });
    const res = await getMovement(recorded.body.id);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(recorded.body);
  });

  it("still shows the author after the Employee is deactivated", async () => {
    const adminCookie = await login(app);
    const clara = { ...EMPLOYEE, username: "clara" };
    const claraCookie = await loginAsNewEmployee(app, adminCookie, clara);
    const me = await request(app).get("/auth/me").set("Cookie", claraCookie);
    const recorded = await postMovement(
      { type: "receipt", lines: [line(flour, 1)] },
      claraCookie,
    );
    const deactivated = await request(app)
      .post(`/employees/${me.body.id}/deactivate`)
      .set("Cookie", adminCookie);
    expect(deactivated.status).toBe(204);

    const res = await getMovement(recorded.body.id);
    expect(res.status).toBe(200);
    expect(res.body.createdBy).toEqual({ id: me.body.id, username: "clara" });
  });

  it("answers 404 for an unknown or malformed id", async () => {
    const id = await record("receipt", line(flour, 1));
    for (const wrong of [id + 1, 0, "abc", "-1", `0${id}`, `${id}.0`, `${id}abc`, "9".repeat(400)]) {
      const res = await getMovement(wrong);
      expect(res.status, `${wrong}`).toBe(404);
      expect(res.body).toEqual({ error: "Not Found" });
    }
  });
});

describe("access", () => {
  const routes = [
    ["post", "/movements"],
    ["get", "/movements/1"],
  ] as const;

  it.each(routes)("answers 403 to an Admin: %s %s", async (method, path) => {
    const res = await request(app)[method](path).set("Cookie", await login(app));
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Forbidden" });
  });

  it.each(routes)("answers 401 without a session: %s %s", async (method, path) => {
    const res = await request(app)[method](path);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
  });
});
