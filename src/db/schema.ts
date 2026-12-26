import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

export const accounts = sqliteTable("accounts", {
  id: integer("id").primaryKey(),
  /** Always stored in lower case. */
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["admin", "employee"] }).notNull(),
  /** Only an Employee can be deactivated. */
  deactivated: integer("deactivated", { mode: "boolean" })
    .notNull()
    .default(false),
  /** The Admin who created the Account. Null for Admins. */
  createdBy: integer("created_by").references(
    (): AnySQLiteColumn => accounts.id,
  ),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const sessions = sqliteTable("sessions", {
  /** SHA-256 of the session token. The token itself is never stored. */
  tokenHash: text("token_hash").primaryKey(),
  accountId: integer("account_id")
    .notNull()
    .references(() => accounts.id),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

/** Recent failed logins of one username, which may belong to no Account. */
export const failedLogins = sqliteTable("failed_logins", {
  /** Always stored in lower case. */
  username: text("username").primaryKey(),
  /** Times of the failures that may still count, in epoch milliseconds. */
  failedAt: text("failed_at", { mode: "json" }).$type<number[]>().notNull(),
  /** Null until the username reaches the limit. */
  blockedUntil: integer("blocked_until", { mode: "timestamp_ms" }),
});

export const products = sqliteTable(
  "products",
  {
    id: integer("id").primaryKey(),
    name: text("name").notNull(),
    /** Always stored in upper case. */
    sku: text("sku").notNull().unique(),
    unit: text("unit", { enum: ["pcs", "kg", "g", "l", "ml", "m"] }).notNull(),
    /**
     * In whole thousandths of the unit. Always equals the Receipts minus the
     * Write-offs of the Product.
     */
    balance: integer("balance").notNull().default(0),
    /** In whole thousandths of the unit. Null means none. */
    minimumBalance: integer("minimum_balance"),
    /** Only a Product with the Balance 0 can be archived. */
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  },
  (table) => [check("products_balance_not_negative", sql`${table.balance} >= 0`)],
);

export const movements = sqliteTable("movements", {
  id: integer("id").primaryKey(),
  type: text("type", { enum: ["receipt", "write-off"] }).notNull(),
  /** Null if the Employee gave none. Never empty. */
  note: text("note"),
  /** The Employee who recorded the Movement. */
  createdBy: integer("created_by")
    .notNull()
    .references(() => accounts.id),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const movementLines = sqliteTable(
  "movement_lines",
  {
    /** Keeps the order in which the Lines were sent. */
    id: integer("id").primaryKey(),
    movementId: integer("movement_id")
      .notNull()
      .references(() => movements.id),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    /** In whole thousandths of the Product's unit. Always above 0. */
    quantity: integer("quantity").notNull(),
  },
  (table) => [
    uniqueIndex("movement_lines_movement_product_unique").on(
      table.movementId,
      table.productId,
    ),
    index("movement_lines_product_index").on(table.productId),
  ],
);
