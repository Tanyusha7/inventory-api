# 01: Create and list Products

**What to build:** An Employee creates a Product with a name, a SKU and a unit, and sees all Products with their Balances. Every Balance is still 0. See the spec, "Products", "API" and "Implementation decisions".

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] A generated migration adds `products`. The Balance is a column in whole thousandths, and a `CHECK` constraint refuses a negative value; a test proves that the database itself refuses it.
- [ ] `POST /products` with `name`, `sku` and `unit` answers `201` with `{id, name, sku, unit, balance}` and the Balance 0. Later tickets add the other Product fields.
- [ ] `name` and `sku` are trimmed and their lengths are checked after that. `sku` is stored in upper case, Cyrillic included.
- [ ] A SKU that differs only in letter case from an existing one answers `409 {"error":"SKU taken"}`. Two Products may have the same name.
- [ ] Invalid fields, an unknown unit and unknown fields answer `400` with one `details` entry per problem.
- [ ] `GET /products` answers `200` with all Products in Ukrainian alphabetical order without regard to case, then by id. Tests include names with "І" and "Є". Without Products, the array is empty.
- [ ] An Admin gets 403; without a session, 401.
- [ ] The README documents both endpoints and no longer says that there are no inventory tables or endpoints.
