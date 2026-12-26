import { Router } from "express";
import type { Db } from "../db/client.js";
import { getMovement, recordMovement } from "../inventory/movements.js";
import { readPathId } from "./path-id.js";

/** Receipts and Write-offs. Mount after `express.json()`. */
export function movementsRouter(db: Db, now: () => Date): Router {
  const router = Router();

  router.post("/", (req, res) => {
    const movement = recordMovement(db, req.body, {
      createdBy: res.locals.account.id,
      createdAt: now(),
    });
    res.status(201).json(movement);
  });

  router.get("/:id", (req, res) => {
    res.json(getMovement(db, readPathId(req.params.id)));
  });

  return router;
}
