import { and, eq, ne } from "drizzle-orm";
import type { InputProblem } from "../auth/credentials.js";
import type { Db } from "../db/client.js";
import { movementLines, products } from "../db/schema.js";
import { readText, textLength, unknownFields } from "./input.js";
import {
  fromThousandths,
  isUnit,
  quantityProblem,
  toThousandths,
  UNITS,
} from "./quantity.js";
import { Refusal, refuseProblems } from "./refusal.js";

const MAX_NAME_LENGTH = 200;
const MAX_SKU_LENGTH = 64;

type ProductRow = typeof products.$inferSelect;

/** Ukrainian alphabetical order without regard to case. */
const byName = new Intl.Collator("uk", { sensitivity: "accent" });

function isToReorder({ balance, minimumBalance }: ProductRow): boolean {
  return minimumBalance !== null && balance <= minimumBalance;
}

/** The Minimum Balance as the API shows it. */
function presentMinimumBalance({ minimumBalance }: ProductRow): number | null {
  return minimumBalance === null ? null : fromThousandths(minimumBalance);
}

/** The Product as the API shows it. */
function presentProduct(row: ProductRow) {
  return {
    id: row.id,
    name: row.name,
    sku: row.sku,
    unit: row.unit,
    balance: fromThousandths(row.balance),
    minimumBalance: presentMinimumBalance(row),
    toReorder: isToReorder(row),
  };
}

/** Checks all fields of a Product. Refuses the request if any is invalid. */
function readProduct(body: Record<string, unknown>) {
  const { name: rawName, sku: rawSku, unit, minimumBalance = null, ...extra } = body;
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
  if (minimumBalance !== null) {
    const problem = quantityProblem(minimumBalance, isUnit(unit) ? unit : undefined, {
      allowZero: true,
    });
    if (problem) problems.push({ field: "minimumBalance", message: problem });
  }
  problems.push(...unknownFields(extra));

  refuseProblems(problems);
  return {
    name,
    sku,
    unit: unit as ProductRow["unit"],
    minimumBalance:
      minimumBalance === null ? null : toThousandths(minimumBalance as number),
  };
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
      // Only the fields that were sent. The stored Minimum Balance comes after
      // the conflicts, so that it does not hide them.
      const sent = readProduct({ name, sku, unit, ...body });

      if (sent.unit !== unit && hasMovements(db, id)) {
        throw new Refusal(409, { error: "Unit is locked" });
      }
      // A new unit must also fit the Minimum Balance that the Product has.
      const minimumBalance = presentMinimumBalance(current);
      const changed = readProduct({ name, sku, unit, minimumBalance, ...body });
      if (isSkuTaken(db, changed.sku, id)) {
        throw new Refusal(409, { error: "SKU taken" });
      }
      db.update(products).set(changed).where(eq(products.id, id)).run();
      return presentProduct({ ...current, ...changed });
    },
    { behavior: "immediate" },
  );
}

/** Checks the filter of the list. It is either `true` or not sent. */
function readFilters({ toReorder }: Record<string, unknown>) {
  const problems = Object.entries({ toReorder })
    .filter(([, value]) => value !== undefined && value !== "true")
    .map(([field]) => ({ field, message: "Must be true if it is sent" }));
  refuseProblems(problems);
  return { toReorder: toReorder === "true" };
}

/** Returns the Products that match `query`, sorted by name, then by id. */
export function listProducts(db: Db, query: Record<string, unknown>) {
  const filters = readFilters(query);
  return db
    .select()
    .from(products)
    .all()
    .filter((row) => !filters.toReorder || isToReorder(row))
    .sort((a, b) => byName.compare(a.name, b.name) || a.id - b.id)
    .map(presentProduct);
}
