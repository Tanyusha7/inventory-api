import { Router } from "express";
import type { Db } from "../db/client.js";
import { createProduct, listProducts } from "../inventory/products.js";

/** Products and their Balances. Mount after `express.json()`. */
export function productsRouter(db: Db): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    res.json(listProducts(db));
  });

  router.post("/", (req, res) => {
    res.status(201).json(createProduct(db, req.body));
  });

  return router;
}
