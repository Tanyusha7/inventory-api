# 05: Edit a Product

**What to build:** An Employee corrects a Product's name or SKU, and its unit while the Product has no Movements. See the spec, "Products" and "Errors".

**Blocked by:** 02 (Record Receipts).

**Status:** ready-for-agent

- [ ] `PATCH /products/:id` with at least one of `name`, `sku` and `unit` answers `200` with the Product. Fields that are not sent stay the same.
- [ ] The field rules are the same as in `POST /products`. An empty body or an unknown field answers `400`.
- [ ] Another Product's SKU, in any letter case, answers `409 {"error":"SKU taken"}`. Sending the Product's own SKU is not an error.
- [ ] A new unit for a Product with Movements answers `409 {"error":"Unit is locked"}` and changes nothing. Sending the current unit is not an error.
- [ ] Existing Movements show the new name and SKU.
- [ ] An unknown or malformed id answers `404`.
- [ ] An Admin gets 403; without a session, 401.
- [ ] The README documents the endpoint.
