import { Router } from "express";
import type { Db } from "../db/client.js";
import { listProductMovements } from "../inventory/movements.js";
import { createProduct, listProducts } from "../inventory/products.js";
import { readPathId } from "./path-id.js";

/** Products and their Balances. Mount after `express.json()`. */
export function productsRouter(db: Db): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    res.json(listProducts(db));
  });

  router.post("/", (req, res) => {
    res.status(201).json(createProduct(db, req.body));
  });

  router.get("/:id/movements", (req, res) => {
    res.json(listProductMovements(db, readPathId(req.params.id)));
  });

  return router;
}
