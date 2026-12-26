import express, {
  type ErrorRequestHandler,
  type Express,
  type RequestHandler,
} from "express";
import { requireRole } from "./auth/require-role.js";
import { requireSession } from "./auth/require-session.js";
import type { Db } from "./db/client.js";
import { Refusal } from "./inventory/refusal.js";
import { authRouter, loginRouter } from "./routes/auth.js";
import { employeesRouter } from "./routes/employees.js";
import { healthRouter } from "./routes/health.js";
import { movementsRouter } from "./routes/movements.js";
import { productsRouter } from "./routes/products.js";

export interface AppDeps {
  db: Db;
  /** The clock for session expiry, login blocks and creation times. Defaults to the current time. */
  now?: () => Date;
}

const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "Not Found" });
};

/**
 * Answers 400 when `express.json()` rejects a body: malformed, too large,
 * or in an unsupported charset or encoding.
 */
const invalidBody: ErrorRequestHandler = (err, _req, res, next) => {
  if (err?.status >= 400 && err.status < 500) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }
  next(err);
};

/** Answers a request that the inventory code refused by throwing a `Refusal`. */
const refused: ErrorRequestHandler = (err, _req, res, next) => {
  if (err instanceof Refusal) {
    res.status(err.status).json(err.body);
    return;
  }
  next(err);
};

const internalError: ErrorRequestHandler = (err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Internal Server Error" });
};

/**
 * Builds the Express app without starting it.
 * `configure` lets callers (for example, tests) add routes before the
 * 404 and error handlers. These routes are for Employees only.
 */
export function createApp(
  { db, now = () => new Date() }: AppDeps,
  configure?: (app: Express) => void,
): Express {
  const app = express();

  // Public routes. Everything after `requireSession` needs a session.
  app.use(healthRouter(db));
  app.use(loginRouter(db, now));

  app.use(requireSession(db, now));
  app.use(authRouter(db));

  // Admin routes. Each one is mounted behind `requireRole("admin")`.
  app.use("/employees", requireRole("admin"), employeesRouter(db, now));

  // Everything after this line is for Employees only.
  app.use(requireRole("employee"));
  app.use(express.json());
  app.use("/products", productsRouter(db));
  app.use("/movements", movementsRouter(db, now));
  configure?.(app);
  app.use(notFound);
  // Before `invalidBody`, which answers every error with a 4xx status.
  app.use(refused);
  app.use(invalidBody);
  app.use(internalError);
  return app;
}
