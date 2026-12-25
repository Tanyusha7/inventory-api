import { Router } from "express";
import { sql } from "drizzle-orm";
import type { Db } from "../db/client.js";

export function healthRouter(db: Db): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    try {
      db.get(sql`SELECT 1`);
      res.status(200).json({ status: "ok", db: "ok" });
    } catch {
      res.status(503).json({ status: "error", db: "unavailable" });
    }
  });

  return router;
}
