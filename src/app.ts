import express, {
  type ErrorRequestHandler,
  type Express,
  type RequestHandler,
} from "express";
import { requireSession } from "./auth/require-session.js";
import type { Db } from "./db/client.js";
import { authRouter, loginRouter } from "./routes/auth.js";
import { healthRouter } from "./routes/health.js";

export interface AppDeps {
  db: Db;
  /** The clock for session expiry. Defaults to the current time. */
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

const internalError: ErrorRequestHandler = (err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Internal Server Error" });
};

/**
 * Builds the Express app without starting it.
 * `configure` lets callers (for example, tests) add routes before the
 * 404 and error handlers. These routes require a session.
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
  app.use(express.json());
  configure?.(app);
  app.use(notFound);
  app.use(invalidBody);
  app.use(internalError);
  return app;
}
