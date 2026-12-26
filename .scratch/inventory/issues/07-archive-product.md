# 07: Archive and restore a Product

**What to build:** An Employee archives a Product that the shop no longer keeps, and restores it if it comes back. See the spec, "Products" and "Errors", and the glossary term Archived Product.

**Blocked by:** 04 (Movement history of a Product), 06 (Minimum Balance and To Reorder).

**Status:** ready-for-agent

- [ ] A generated migration adds the archived flag to `products`. Existing Products are not archived.
- [ ] `POST /products/:id/archive` answers `204`, also if the Product is already archived. A Balance above 0 answers `409 {"error":"Balance is not zero"}`.
- [ ] `POST /products/:id/restore` answers `204`, also if the Product is not archived.
- [ ] For both, an unknown or malformed id answers `404`.
- [ ] Products in all answers of `/products` have `archived`.
- [ ] `GET /products` leaves out Archived Products. `GET /products?archived=true` returns only them. Any other value answers `400`.
- [ ] `toReorder` is false for an Archived Product, also with a Minimum Balance.
- [ ] `PATCH` on an Archived Product answers `409 {"error":"Product is archived"}`.
- [ ] A Movement with Archived Products answers `409 {"error":"Product is archived","products":[{"productId":1}]}` with all of them, and changes nothing.
- [ ] The history of an Archived Product still works, and its SKU stays taken.
- [ ] A restored Product accepts Movements and changes again.
- [ ] An Admin gets 403; without a session, 401.
- [ ] The README documents both endpoints and the filter.
