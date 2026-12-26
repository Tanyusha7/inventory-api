import { desc, eq, inArray, sql } from "drizzle-orm";
import type { InputProblem } from "../auth/credentials.js";
import type { Db } from "../db/client.js";
import { accounts, movementLines, movements, products } from "../db/schema.js";
import { readText, textLength, unknownFields } from "./input.js";
import { requireProduct } from "./products.js";
import { fromThousandths, quantityProblem, toThousandths } from "./quantity.js";
import { Refusal, refuseProblems } from "./refusal.js";

const MAX_NOTE_LENGTH = 500;
const MAX_LINES = 100;

type MovementType = typeof movements.$inferSelect.type;
type ProductRow = typeof products.$inferSelect;

/** A valid Line. `quantity` is in whole thousandths. */
interface NewLine {
  product: ProductRow;
  quantity: number;
}

function isMovementType(value: unknown): value is MovementType {
  return (movements.type.enumValues as readonly unknown[]).includes(value);
}

/** Returns the Products of `rawLines` that exist, by id. */
function findProducts(db: Db, rawLines: unknown[]): Map<unknown, ProductRow> {
  const ids = rawLines
    .map((line) => (line as { productId?: unknown } | null)?.productId)
    .filter((id): id is number => Number.isSafeInteger(id));
  const rows = db.select().from(products).where(inArray(products.id, ids)).all();
  return new Map(rows.map((row) => [row.id, row]));
}

/** Checks the Lines and adds what is wrong with them to `problems`. */
function readLines(db: Db, rawLines: unknown, problems: InputProblem[]): NewLine[] {
  if (
    !Array.isArray(rawLines) ||
    rawLines.length === 0 ||
    rawLines.length > MAX_LINES
  ) {
    problems.push({
      field: "lines",
      message: `A Movement must have 1 to ${MAX_LINES} Lines`,
    });
    return [];
  }

  const found = findProducts(db, rawLines);
  const seen = new Set<unknown>();
  const lines: NewLine[] = [];
  for (const [index, rawLine] of rawLines.entries()) {
    const path = `lines[${index}]`;
    if (typeof rawLine !== "object" || rawLine === null || Array.isArray(rawLine)) {
      problems.push({ field: path, message: "A Line must be an object" });
      continue;
    }
    const { productId, quantity, ...extra } = rawLine as Record<string, unknown>;
    const product = found.get(productId);
    if (!product) {
      problems.push({ field: `${path}.productId`, message: "Unknown Product" });
    } else if (seen.has(productId)) {
      problems.push({
        field: `${path}.productId`,
        message: "The Product is already in another Line",
      });
    }
    seen.add(productId);
    const problem = quantityProblem(quantity, product?.unit);
    if (problem) problems.push({ field: `${path}.quantity`, message: problem });
    problems.push(...unknownFields(extra, `${path}.`));
    if (product && !problem) {
      lines.push({ product, quantity: toThousandths(quantity as number) });
    }
  }
  return lines;
}

/** Checks the body of `POST /movements`. Refuses the request if it is invalid. */
function readMovement(db: Db, body: Record<string, unknown>) {
  const { type, note: rawNote, lines: rawLines, ...extra } = body;
  const problems: InputProblem[] = [];
  if (!isMovementType(type)) {
    problems.push({
      field: "type",
      message: `Type must be one of ${movements.type.enumValues.join(", ")}`,
    });
  }
  const note = readText(rawNote);
  const noteIsText = rawNote === undefined || rawNote === null || typeof rawNote === "string";
  if (!noteIsText || textLength(note) > MAX_NOTE_LENGTH) {
    problems.push({
      field: "note",
      message: `Note must be text of at most ${MAX_NOTE_LENGTH} characters`,
    });
  }
  problems.push(...unknownFields(extra));
  const lines = readLines(db, rawLines, problems);

  refuseProblems(problems);
  return { type: type as MovementType, note: note || null, lines };
}

/**
 * Records a Movement and updates the Balances, all or nothing.
 * Returns the Movement as the API shows it.
 */
export function recordMovement(
  db: Db,
  body: Record<string, unknown> = {},
  { createdBy, createdAt }: { createdBy: number; createdAt: Date },
) {
  // `db` has one connection, so its statements here join the transaction.
  // `immediate` takes the write lock before the Balances are read.
  return db.transaction(
    () => {
      const { type, note, lines } = readMovement(db, body);

      const archived = lines.filter(({ product }) => product.archived);
      if (archived.length > 0) {
        throw new Refusal(409, {
          error: "Product is archived",
          products: archived.map(({ product }) => ({ productId: product.id })),
        });
      }
      if (type === "write-off") {
        const tooLow = lines.filter(({ product, quantity }) => quantity > product.balance);
        if (tooLow.length > 0) {
          throw new Refusal(409, {
            error: "Insufficient balance",
            products: tooLow.map(({ product }) => ({
              productId: product.id,
              balance: fromThousandths(product.balance),
            })),
          });
        }
      }

      const { id } = db
        .insert(movements)
        .values({ type, note, createdBy, createdAt })
        .returning({ id: movements.id })
        .get();
      for (const { product, quantity } of lines) {
        db.insert(movementLines)
          .values({ movementId: id, productId: product.id, quantity })
          .run();
        const change = type === "receipt" ? quantity : -quantity;
        db.update(products)
          .set({ balance: sql`${products.balance} + ${change}` })
          .where(eq(products.id, product.id))
          .run();
      }
      return getMovement(db, id);
    },
    { behavior: "immediate" },
  );
}

/** Returns the Movement as the API shows it. Refuses an unknown id with 404. */
export function getMovement(db: Db, id: number) {
  const movement = db
    .select({
      id: movements.id,
      type: movements.type,
      createdAt: movements.createdAt,
      createdBy: { id: accounts.id, username: accounts.username },
      note: movements.note,
    })
    .from(movements)
    .innerJoin(accounts, eq(movements.createdBy, accounts.id))
    .where(eq(movements.id, id))
    .get();
  if (!movement) throw new Refusal(404, { error: "Not Found" });

  const lines = db
    .select({
      product: {
        id: products.id,
        name: products.name,
        sku: products.sku,
        unit: products.unit,
      },
      quantity: movementLines.quantity,
    })
    .from(movementLines)
    .innerJoin(products, eq(movementLines.productId, products.id))
    .where(eq(movementLines.movementId, id))
    .orderBy(movementLines.id)
    .all()
    .map((line) => ({ ...line, quantity: fromThousandths(line.quantity) }));
  return { ...movement, lines };
}

/**
 * Returns the Movements of one Product, newest first, each with the quantity
 * of this Product only. Refuses an unknown id with 404.
 */
export function listProductMovements(db: Db, productId: number) {
  requireProduct(db, productId);
  return db
    .select({
      id: movements.id,
      type: movements.type,
      quantity: movementLines.quantity,
      createdAt: movements.createdAt,
      createdBy: { id: accounts.id, username: accounts.username },
      note: movements.note,
    })
    .from(movementLines)
    .innerJoin(movements, eq(movementLines.movementId, movements.id))
    .innerJoin(accounts, eq(movements.createdBy, accounts.id))
    .where(eq(movementLines.productId, productId))
    .orderBy(desc(movements.createdAt), desc(movements.id))
    .all()
    .map((entry) => ({ ...entry, quantity: fromThousandths(entry.quantity) }));
}
