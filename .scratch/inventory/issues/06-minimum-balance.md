# 06: Minimum Balance and To Reorder

**What to build:** An Employee sets a Minimum Balance for a Product and lists the Products that are To Reorder. See the spec, "Products" and "API", and the glossary terms Minimum Balance and To Reorder.

**Blocked by:** 03 (Record Write-offs), 05 (Edit a Product).

**Status:** ready-for-agent

- [ ] A generated migration adds the Minimum Balance to `products`, in whole thousandths. Existing Products get none.
- [ ] `POST /products` and `PATCH /products/:id` accept `minimumBalance`: 0 to 1,000,000 with the precision of the unit, or `null` for none.
- [ ] A `PATCH` with a new `unit` answers `400` if the resulting `minimumBalance` does not fit the precision of that unit.
- [ ] Products in all answers of `/products` have `minimumBalance` and `toReorder`. `toReorder` is computed, not stored.
- [ ] `toReorder` is true below and at the Minimum Balance and false above it. With the Minimum Balance 0 it is true at the Balance 0. Without one it is always false.
- [ ] Recording a Movement or changing the Minimum Balance changes `toReorder` at once.
- [ ] `GET /products?toReorder=true` returns only Products that are To Reorder, in the usual order. Any other value answers `400`.
- [ ] The README documents the fields and the filter.
