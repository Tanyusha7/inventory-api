import express, {
  type ErrorRequestHandler,
  type Express,
  type RequestHandler,
} from "express";
import type { Db } from "./db/client.js";
import { healthRouter } from "./routes/health.js";

export interface AppDeps {
  db: Db;
}

const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "Not Found" });
};

const internalError: ErrorRequestHandler = (err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Internal Server Error" });
};

/**
 * Builds the Express app without starting it.
 * `configure` lets callers (for example, tests) add routes before the
 * 404 and error handlers.
 */
export function createApp(
  { db }: AppDeps,
  configure?: (app: Express) => void,
): Express {
  const app = express();
  app.use(express.json());
  app.use(healthRouter(db));
  configure?.(app);
  app.use(notFound);
  app.use(internalError);
  return app;
}
