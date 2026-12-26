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

function listProducts(query = "") {
  return request(app).get(`/products${query}`).set("Cookie", cookie);
}

function patchProduct(id: number | string, body: object) {
  return request(app).patch(`/products/${id}`).set("Cookie", cookie).send(body);
}

/** Records a Movement of one Product that must succeed, and returns its id. */
async function record(type: string, productId: number, quantity: number): Promise<number> {
  const res = await request(app)
    .post("/movements")
    .set("Cookie", cookie)
    .send({ type, lines: [{ productId, quantity }] });
  expect(res.status).toBe(201);
  return res.body.id;
}

function getHistory(id: number | string) {
  return request(app).get(`/products/${id}/movements`).set("Cookie", cookie);
}

/** Ids that no Product has, if `id` is the newest one. */
function wrongIds(id: number) {
  return [id + 1, 0, "abc", "-1", `0${id}`, `${id}.0`, `${id}abc`, "9".repeat(400)];
}

function archiveProduct(id: number | string) {
  return request(app).post(`/products/${id}/archive`).set("Cookie", cookie);
}

function restoreProduct(id: number | string) {
  return request(app).post(`/products/${id}/restore`).set("Cookie", cookie);
}

async function listNames(query = ""): Promise<string[]> {
  const res = await listProducts(query);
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
      minimumBalance: null,
      toReorder: false,
      archived: false,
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

describe("the filters of GET /products", () => {
  it.each([
    ["?toReorder=false", ["toReorder"]],
    ["?toReorder=", ["toReorder"]],
    ["?toReorder=TRUE", ["toReorder"]],
    ["?toReorder=true&toReorder=true", ["toReorder"]],
    ["?archived=false", ["archived"]],
    ["?archived=1&toReorder=1", ["toReorder", "archived"]],
  ])("answers 400 for %s", async (query, fields) => {
    const res = await listProducts(query);
    expect(res.status).toBe(400);
    expect(res.body).toEqual(invalidInput(fields));
  });
});

describe("PATCH /products/:id", () => {
  it.each([
    [{ name: " Rye flour " }, { name: "Rye flour" }],
    [{ sku: " rye-1 " }, { sku: "RYE-1" }],
    [{ unit: "pcs" }, { unit: "pcs" }],
    [
      { name: "Eggs", sku: "eg", unit: "pcs" },
      { name: "Eggs", sku: "EG", unit: "pcs" },
    ],
  ])("changes only the fields that are sent: %j", async (body, changed) => {
    const { body: before } = await createProduct(FLOUR);
    const res = await patchProduct(before.id, body);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...before, ...changed });
    expect((await listProducts()).body).toEqual([res.body]);
  });

  it.each([
    ["an empty body", {}, ["body"]],
    ["an empty array", [], ["body"]],
    ["invalid values", { name: " ", sku: null, unit: "lb" }, ["name", "sku", "unit"]],
    ["a Balance next to a valid field", { name: "Rye", balance: 5 }, ["balance"]],
    ["an id", { id: 5 }, ["id"]],
  ])("answers 400 and changes nothing for %s", async (_name, body, fields) => {
    const { body: before } = await createProduct(FLOUR);
    const res = await patchProduct(before.id, body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual(invalidInput(fields));
    expect((await listProducts()).body).toEqual([before]);
  });

  it("answers 409 for the SKU of another Product in any letter case", async () => {
    await newProduct({ sku: "Їжа" });
    const id = await newProduct({ sku: "B" });
    const res = await patchProduct(id, { name: "New", sku: "їжа" });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "SKU taken" });
    expect(await listNames()).toEqual(["Flour", "Flour"]);
  });

  it("accepts the Product's own SKU", async () => {
    const id = await newProduct();
    const res = await patchProduct(id, { sku: "fl-1", name: "Rye" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ sku: "FL-1", name: "Rye" });
  });

  it("locks the unit after the first Movement, also when the Balance is 0 again", async () => {
    const id = await newProduct();
    await record("receipt", id, 1);
    await record("write-off", id, 1);
    const res = await patchProduct(id, { name: "New", unit: "g" });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Unit is locked" });
    expect((await listProducts()).body).toMatchObject([{ name: "Flour", unit: "kg" }]);

    const sameUnit = await patchProduct(id, { name: "New", unit: "kg" });
    expect(sameUnit.status).toBe(200);
    expect(sameUnit.body).toMatchObject({ name: "New", unit: "kg" });
  });

  it("shows the new name and SKU in existing Movements", async () => {
    const id = await newProduct();
    const movementId = await record("receipt", id, 1);
    await patchProduct(id, { name: "Rye", sku: "R" });
    const res = await request(app).get(`/movements/${movementId}`).set("Cookie", cookie);
    expect(res.body.lines[0].product).toEqual({ id, name: "Rye", sku: "R", unit: "kg" });
  });

  it("answers 404 for an unknown or malformed id", async () => {
    const id = await newProduct();
    for (const wrong of wrongIds(id)) {
      const res = await patchProduct(wrong, { name: "New" });
      expect(res.status, `${wrong}`).toBe(404);
      expect(res.body).toEqual({ error: "Not Found" });
    }
    expect(await listNames()).toEqual(["Flour"]);
  });
});

describe("the Minimum Balance", () => {
  it.each([
    ["kg", [0, 0.001, 12.5, 1_000_000, null], [-1, 0.0001, 1_000_000.001, "5", true]],
    ["pcs", [0, 5, 1_000_000, null], [-1, 0.5, 1_000_001]],
  ])("is checked in POST and PATCH for %s", async (unit, valid, invalid) => {
    const id = await newProduct({ sku: "PATCHED", unit });
    for (const [index, minimumBalance] of valid.entries()) {
      const created = await createProduct({ ...FLOUR, sku: `S${index}`, unit, minimumBalance });
      expect(created.status, `${minimumBalance}`).toBe(201);
      expect(created.body.minimumBalance).toBe(minimumBalance);
      const patched = await patchProduct(id, { minimumBalance });
      expect(patched.status, `${minimumBalance}`).toBe(200);
      expect(patched.body.minimumBalance).toBe(minimumBalance);
    }
    for (const minimumBalance of invalid) {
      for (const res of [
        await createProduct({ ...FLOUR, sku: "NEW", unit, minimumBalance }),
        await patchProduct(id, { minimumBalance }),
      ]) {
        expect(res.status, `${minimumBalance}`).toBe(400);
        expect(res.body).toEqual(invalidInput(["minimumBalance"]));
      }
    }
  });

  it("must fit a new unit", async () => {
    const id = await newProduct({ minimumBalance: 1.5 });
    const res = await patchProduct(id, { unit: "pcs" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual(invalidInput(["minimumBalance"]));
    expect((await listProducts()).body).toMatchObject([{ unit: "kg", minimumBalance: 1.5 }]);

    const both = await patchProduct(id, { unit: "pcs", minimumBalance: 2 });
    expect(both.status).toBe(200);
    expect(both.body).toMatchObject({ unit: "pcs", minimumBalance: 2 });
    const wholeNumber = await patchProduct(id, { unit: "g" });
    expect(wholeNumber.body).toMatchObject({ unit: "g", minimumBalance: 2 });
  });

  it("does not hide that the unit is locked or the Product is archived", async () => {
    const id = await newProduct({ minimumBalance: 1.5 });
    await record("receipt", id, 1);
    const locked = await patchProduct(id, { unit: "pcs" });
    expect(locked.status).toBe(409);
    expect(locked.body).toEqual({ error: "Unit is locked" });

    await record("write-off", id, 1);
    await archiveProduct(id);
    const archived = await patchProduct(id, { unit: "pcs" });
    expect(archived.status).toBe(409);
    expect(archived.body).toEqual({ error: "Product is archived" });
  });

  it("stays when other fields change", async () => {
    const id = await newProduct({ minimumBalance: 1.5 });
    const res = await patchProduct(id, { name: "Rye" });
    expect(res.body).toMatchObject({ name: "Rye", minimumBalance: 1.5 });
  });
});

describe("To Reorder", () => {
  async function toReorder(): Promise<boolean> {
    return (await listProducts()).body[0].toReorder;
  }

  it("follows the Balance: true below and at the Minimum Balance, false above it", async () => {
    const id = await newProduct({ minimumBalance: 1.5 });
    expect(await toReorder()).toBe(true);
    await record("receipt", id, 1.501);
    expect(await toReorder()).toBe(false);
    await record("write-off", id, 0.001);
    expect(await toReorder()).toBe(true);
  });

  it("follows the Minimum Balance", async () => {
    const id = await newProduct();
    await record("receipt", id, 5);
    for (const [minimumBalance, expected] of [[4.999, false], [5, true], [6, true], [null, false]]) {
      const res = await patchProduct(id, { minimumBalance });
      expect(res.body.toReorder, `${minimumBalance}`).toBe(expected);
    }
  });

  it("is true at the Balance 0 with the Minimum Balance 0", async () => {
    const id = await newProduct({ minimumBalance: 0 });
    expect(await toReorder()).toBe(true);
    await record("receipt", id, 0.001);
    expect(await toReorder()).toBe(false);
  });

  it("filters the list and keeps its order", async () => {
    await newProduct({ name: "яблуко", sku: "1", minimumBalance: 1 });
    await newProduct({ name: "Банан", sku: "2" });
    await newProduct({ name: "Їжа", sku: "3", minimumBalance: 0 });
    const full = await newProduct({ name: "Гречка", sku: "4", minimumBalance: 1 });
    await record("receipt", full, 2);
    expect(await listNames("?toReorder=true")).toEqual(["Їжа", "яблуко"]);
  });
});

describe("archiving and restoring", () => {
  it("moves the Product between the two lists, also when repeated", async () => {
    await newProduct({ name: "Eggs", sku: "EG" });
    const id = await newProduct();
    for (let attempt = 1; attempt <= 2; attempt++) {
      const res = await archiveProduct(id);
      expect(res.status).toBe(204);
      expect(await listNames()).toEqual(["Eggs"]);
      expect((await listProducts("?archived=true")).body).toMatchObject([{ id, archived: true }]);
    }
    for (let attempt = 1; attempt <= 2; attempt++) {
      const res = await restoreProduct(id);
      expect(res.status).toBe(204);
      expect(await listNames()).toEqual(["Eggs", "Flour"]);
      expect(await listNames("?archived=true")).toEqual([]);
    }
  });

  it("archives only a Product with the Balance 0", async () => {
    const id = await newProduct();
    await record("receipt", id, 0.001);
    const res = await archiveProduct(id);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Balance is not zero" });
    expect(await listNames()).toEqual(["Flour"]);

    await record("write-off", id, 0.001);
    expect((await archiveProduct(id)).status).toBe(204);
  });

  it("answers 404 for an unknown or malformed id", async () => {
    for (const wrong of wrongIds(await newProduct())) {
      for (const res of [await archiveProduct(wrong), await restoreProduct(wrong)]) {
        expect(res.status, `${wrong}`).toBe(404);
        expect(res.body).toEqual({ error: "Not Found" });
      }
    }
    expect(await listNames()).toEqual(["Flour"]);
  });

  it("makes the Product not To Reorder until it is restored", async () => {
    const id = await newProduct({ minimumBalance: 5 });
    await archiveProduct(id);
    expect((await listProducts("?archived=true")).body).toMatchObject([
      { id, minimumBalance: 5, toReorder: false },
    ]);
    expect(await listNames("?archived=true&toReorder=true")).toEqual([]);
    expect(await listNames("?toReorder=true")).toEqual([]);
    await restoreProduct(id);
    expect(await listNames("?toReorder=true")).toEqual(["Flour"]);
  });

  it("refuses changes until the Product is restored", async () => {
    const id = await newProduct();
    await archiveProduct(id);
    const res = await patchProduct(id, { name: "New" });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Product is archived" });
    expect(await listNames("?archived=true")).toEqual(["Flour"]);

    await restoreProduct(id);
    expect((await patchProduct(id, { name: "New" })).status).toBe(200);
  });

  it("refuses a Movement with Archived Products as a whole and names all of them", async () => {
    const flour = await newProduct();
    const eggs = await newProduct({ name: "Eggs", sku: "EG" });
    const salt = await newProduct({ name: "Salt", sku: "SA" });
    await archiveProduct(flour);
    await archiveProduct(salt);
    const lines = [flour, eggs, salt].map((productId) => ({ productId, quantity: 1 }));
    for (const type of ["receipt", "write-off"]) {
      const res = await request(app)
        .post("/movements")
        .set("Cookie", cookie)
        .send({ type, lines });
      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        error: "Product is archived",
        products: [{ productId: flour }, { productId: salt }],
      });
    }
    expect((await listProducts()).body).toMatchObject([{ id: eggs, balance: 0 }]);
    expect((await getHistory(eggs)).body).toEqual([]);

    await restoreProduct(flour);
    await record("receipt", flour, 1);
  });

  it("keeps the history and the SKU of an Archived Product", async () => {
    const id = await newProduct();
    await record("receipt", id, 1);
    await record("write-off", id, 1);
    await archiveProduct(id);
    const history = await getHistory(id);
    expect(history.status).toBe(200);
    expect(history.body).toHaveLength(2);

    const other = await newProduct({ sku: "OTHER" });
    for (const res of [await createProduct(FLOUR), await patchProduct(other, { sku: "fl-1" })]) {
      expect(res.status).toBe(409);
      expect(res.body).toEqual({ error: "SKU taken" });
    }
  });
});

describe("GET /products/:id/movements", () => {
  it("shows the Movements of this Product only, newest first", async () => {
    const flour = await newProduct();
    const eggs = await newProduct({ name: "Eggs", sku: "EG", unit: "pcs" });
    const me = await request(app).get("/auth/me").set("Cookie", cookie);
    const createdBy = { id: me.body.id, username: me.body.username };
    // Goes back in time once, so that the order by time differs from the ids.
    const times = ["2026-03-01T10:00:00.000Z", "2026-03-03T10:00:00.000Z", "2026-03-02T10:00:00.000Z", "2026-03-02T10:00:00.000Z"];
    const bodies = [
      { type: "receipt", note: "both", lines: [{ productId: eggs, quantity: 9 }, { productId: flour, quantity: 2.5 }] },
      { type: "write-off", lines: [{ productId: flour, quantity: 0.5 }] },
      { type: "receipt", lines: [{ productId: flour, quantity: 1 }] },
      { type: "receipt", lines: [{ productId: flour, quantity: 3 }] },
    ];
    const ids: number[] = [];
    for (const [index, body] of bodies.entries()) {
      const timedApp = createApp({ db, now: () => new Date(times[index]!) });
      const res = await request(timedApp).post("/movements").set("Cookie", cookie).send(body);
      expect(res.status).toBe(201);
      ids.push(res.body.id);
    }
    await record("receipt", eggs, 1);

    const res = await getHistory(flour);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { id: ids[1], type: "write-off", quantity: 0.5, createdAt: times[1], createdBy, note: null },
      { id: ids[3], type: "receipt", quantity: 3, createdAt: times[3], createdBy, note: null },
      { id: ids[2], type: "receipt", quantity: 1, createdAt: times[2], createdBy, note: null },
      { id: ids[0], type: "receipt", quantity: 2.5, createdAt: times[0], createdBy, note: "both" },
    ]);
  });

  it("adds up to the stored Balance", async () => {
    const id = await newProduct();
    for (const [type, quantity] of [["receipt", 10.1], ["write-off", 0.7], ["receipt", 0.2], ["write-off", 3.6]] as const) {
      await record(type, id, quantity);
    }
    const history = (await getHistory(id)).body as { type: string; quantity: number }[];
    const thousandths = history.reduce(
      (sum, { type, quantity }) =>
        sum + Math.round(quantity * 1000) * (type === "receipt" ? 1 : -1),
      0,
    );
    expect(thousandths).toBe(6000);
    expect((await listProducts()).body[0].balance).toBe(6);
  });

  it("answers an empty array for a Product without Movements", async () => {
    const res = await getHistory(await newProduct());
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("answers 404 for an unknown or malformed id", async () => {
    for (const wrong of wrongIds(await newProduct())) {
      const res = await getHistory(wrong);
      expect(res.status, `${wrong}`).toBe(404);
      expect(res.body).toEqual({ error: "Not Found" });
    }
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
    ["patch", "/products/1"],
    ["get", "/products/1/movements"],
    ["post", "/products/1/archive"],
    ["post", "/products/1/restore"],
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
