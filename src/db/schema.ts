import { sql } from "drizzle-orm";
import {
  check,
  integer,
  sqliteTable,
  text,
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
    /** In whole thousandths of the unit. */
    balance: integer("balance").notNull().default(0),
  },
  (table) => [check("products_balance_not_negative", sql`${table.balance} >= 0`)],
);
