import { and, eq, ne } from "drizzle-orm";
import type { InputProblem } from "../auth/credentials.js";
import type { Db } from "../db/client.js";
import { movementLines, products } from "../db/schema.js";
import { readText, textLength, unknownFields } from "./input.js";
import { fromThousandths, isUnit, UNITS } from "./quantity.js";
import { Refusal, refuseProblems } from "./refusal.js";

const MAX_NAME_LENGTH = 200;
const MAX_SKU_LENGTH = 64;

type ProductRow = typeof products.$inferSelect;

/** Ukrainian alphabetical order without regard to case. */
const byName = new Intl.Collator("uk", { sensitivity: "accent" });

/** The Product as the API shows it. */
function presentProduct(row: ProductRow) {
  return {
    id: row.id,
    name: row.name,
    sku: row.sku,
    unit: row.unit,
    balance: fromThousandths(row.balance),
  };
}

/** Checks all fields of a Product. Refuses the request if any is invalid. */
function readProduct(body: Record<string, unknown>) {
  const { name: rawName, sku: rawSku, unit, ...extra } = body;
  const problems: InputProblem[] = [];

  const name = readText(rawName);
  if (name === "" || textLength(name) > MAX_NAME_LENGTH) {
    problems.push({
      field: "name",
      message: `Name must be 1 to ${MAX_NAME_LENGTH} characters`,
    });
  }
  const sku = readText(rawSku).toUpperCase();
  if (sku === "" || textLength(sku) > MAX_SKU_LENGTH) {
    problems.push({
      field: "sku",
      message: `SKU must be 1 to ${MAX_SKU_LENGTH} characters`,
    });
  }
  if (!isUnit(unit)) {
    problems.push({ field: "unit", message: `Unit must be one of ${UNITS.join(", ")}` });
  }
  problems.push(...unknownFields(extra));

  refuseProblems(problems);
  return { name, sku, unit: unit as ProductRow["unit"] };
}

export function createProduct(db: Db, body: Record<string, unknown> = {}) {
  const created = db
    .insert(products)
    .values(readProduct(body))
    .onConflictDoNothing({ target: products.sku })
    .returning()
    .get() as ProductRow | undefined;
  if (!created) throw new Refusal(409, { error: "SKU taken" });
  return presentProduct(created);
}

/** Returns the Product. Refuses an unknown id with 404. */
export function requireProduct(db: Db, id: number): ProductRow {
  const row = db.select().from(products).where(eq(products.id, id)).get();
  if (!row) throw new Refusal(404, { error: "Not Found" });
  return row;
}

function hasMovements(db: Db, productId: number): boolean {
  return !!db
    .select({ id: movementLines.id })
    .from(movementLines)
    .where(eq(movementLines.productId, productId))
    .limit(1)
    .get();
}

function isSkuTaken(db: Db, sku: string, exceptId: number): boolean {
  return !!db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.sku, sku), ne(products.id, exceptId)))
    .get();
}

/** Changes the fields that `body` has. Returns the changed Product. */
export function updateProduct(
  db: Db,
  id: number,
  body: Record<string, unknown> = {},
) {
  // `db` has one connection, so its statements here join the transaction.
  // `immediate` takes the write lock before the checks.
  return db.transaction(
    () => {
      const current = requireProduct(db, id);
      if (Object.keys(body).length === 0) {
        refuseProblems([{ field: "body", message: "Send at least one field to change" }]);
      }
      const { name, sku, unit } = current;
      const changed = readProduct({ name, sku, unit, ...body });

      if (changed.unit !== unit && hasMovements(db, id)) {
        throw new Refusal(409, { error: "Unit is locked" });
      }
      if (isSkuTaken(db, changed.sku, id)) {
        throw new Refusal(409, { error: "SKU taken" });
      }
      db.update(products).set(changed).where(eq(products.id, id)).run();
      return presentProduct({ ...current, ...changed });
    },
    { behavior: "immediate" },
  );
}

/** Returns all Products, sorted by name, then by id. */
export function listProducts(db: Db) {
  return db
    .select()
    .from(products)
    .all()
    .sort((a, b) => byName.compare(a.name, b.name) || a.id - b.id)
    .map(presentProduct);
}
