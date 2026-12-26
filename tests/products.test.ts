import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Express } from "express";
import request from "supertest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import {
  clearInventory,
  invalidInput,
  login,
  loginAsFirstEmployee,
  openTestDb,
} from "./helpers.js";

const FLOUR = { name: "Flour", sku: "FL-1", unit: "kg" };

let db: Db;
let app: Express;
let cookie: string;

// Logging in is slow, so all tests of this file share the Accounts.
beforeAll(async () => {
  db = openTestDb();
  app = createApp({ db });
  cookie = await loginAsFirstEmployee(app, db);
});

beforeEach(() => {
  clearInventory(db);
});

afterAll(() => {
  db.$client.close();
});

function createProduct(body: object) {
  return request(app).post("/products").set("Cookie", cookie).send(body);
}

async function newProduct(body: object = {}): Promise<number> {
  const res = await createProduct({ ...FLOUR, ...body });
  expect(res.status).toBe(201);
  return res.body.id;
}

function listProducts() {
  return request(app).get("/products").set("Cookie", cookie);
}

async function listNames(): Promise<string[]> {
  const res = await listProducts();
  expect(res.status).toBe(200);
  return res.body.map((product: { name: string }) => product.name);
}

describe("POST /products", () => {
  it("creates a Product with the Balance 0", async () => {
    const res = await createProduct(FLOUR);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(Number),
      name: "Flour",
      sku: "FL-1",
      unit: "kg",
      balance: 0,
    });
    expect((await listProducts()).body).toEqual([res.body]);
  });

  it("trims the name and the SKU and stores the SKU in upper case", async () => {
    const res = await createProduct({ ...FLOUR, name: "  Борошно ", sku: " бор-1ї " });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: "Борошно", sku: "БОР-1Ї" });
  });

  it("accepts the longest name and SKU, not counting outer spaces", async () => {
    const res = await createProduct({
      ...FLOUR,
      name: ` ${"n".repeat(200)} `,
      sku: ` ${"S".repeat(64)} `,
    });
    expect(res.status).toBe(201);
  });

  it.each(["pcs", "kg", "g", "l", "ml", "m"])("accepts the unit %s", async (unit) => {
    const res = await createProduct({ ...FLOUR, unit });
    expect(res.status).toBe(201);
    expect(res.body.unit).toBe(unit);
  });

  it.each([
    ["no fields", {}, ["name", "sku", "unit"]],
    ["an array", [], ["name", "sku", "unit"]],
    ["wrong types", { name: 1, sku: null, unit: ["kg"] }, ["name", "sku", "unit"]],
    ["only spaces", { ...FLOUR, name: "  ", sku: "  " }, ["name", "sku"]],
    ["a long name", { ...FLOUR, name: "n".repeat(201) }, ["name"]],
    ["a long SKU", { ...FLOUR, sku: "S".repeat(65) }, ["sku"]],
    ["an unknown unit", { ...FLOUR, unit: "lb" }, ["unit"]],
    ["a unit in upper case", { ...FLOUR, unit: "KG" }, ["unit"]],
    ["a Balance next to a bad value", { ...FLOUR, name: "", balance: 5 }, ["name", "balance"]],
  ])("answers 400 and names the fields for %s", async (_name, body, fields) => {
    const res = await createProduct(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual(invalidInput(fields));
    expect(await listNames()).toEqual([]);
  });

  it("answers 400 for a request without a body", async () => {
    const res = await request(app).post("/products").set("Cookie", cookie);
    expect(res.status).toBe(400);
    expect(res.body).toEqual(invalidInput(["name", "sku", "unit"]));
  });

  it.each([
    ["Latin", "fl-1", "FL-1"],
    ["Cyrillic", "Їжа-є", "їЖА-Є"],
  ])("answers 409 for a taken %s SKU in another letter case", async (_name, first, second) => {
    await newProduct({ sku: first });
    const res = await createProduct({ ...FLOUR, sku: second });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "SKU taken" });
  });

  it("accepts two Products with the same name", async () => {
    await newProduct({ sku: "A" });
    const res = await createProduct({ ...FLOUR, sku: "B" });
    expect(res.status).toBe(201);
  });
});

describe("GET /products", () => {
  it("answers an empty array without Products", async () => {
    const res = await listProducts();
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("sorts by name in Ukrainian order without regard to case", async () => {
    const sorted = ["Банан", "ваніль", "Гречка", "ґудзик", "Еклер", "Єнот", "жито", "Изюм", "ікра", "Їжа", "Йогурт", "яблуко"];
    for (const name of sorted.toReversed()) await newProduct({ name, sku: name });
    expect(await listNames()).toEqual(sorted);
  });

  it("sorts names that differ only in case by id", async () => {
    const sameNames = ["Сіль", "сіль", "СІЛЬ", "сіль"];
    for (const [index, name] of sameNames.entries()) {
      await newProduct({ name, sku: `S${index}` });
    }
    expect(await listNames()).toEqual(sameNames);
  });
});

describe("the database", () => {
  it("refuses a negative Balance", async () => {
    await newProduct();
    // Goes around the API on purpose: the API never tries this.
    expect(() => db.$client.exec("UPDATE products SET balance = -1")).toThrow(/CHECK/);
  });
});

describe("access", () => {
  const routes = [
    ["post", "/products"],
    ["get", "/products"],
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
