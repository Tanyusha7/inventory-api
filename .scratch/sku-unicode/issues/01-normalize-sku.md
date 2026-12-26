# 01: Store SKUs in one Unicode form

**What to build:** Two SKUs that differ only in how Unicode writes a letter, such as "Й", count as the same SKU. See the spec.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] After a Product with the SKU `"\u0419-1"` exists, `POST /products` with `"\u0418\u0306-1"` answers `409 {"error":"SKU taken"}`, and the other way round. The same holds for "Ї" (`"\u0407"` and `"\u0406\u0308"`).
- [ ] The letter case still does not matter: `"\u0438\u0306-1"` is also taken.
- [ ] `PATCH /products/:id` with another Product's SKU in the other form answers `409 {"error":"SKU taken"}`. The Product's own SKU in the other form is not an error.
- [ ] The answers show the SKU in NFC, whichever form was sent.
- [ ] The length is checked after the conversion: 64 letters "Й" sent as 128 characters are accepted, and 65 are refused with `400`.
- [ ] The README says that both ways to write a letter give the same SKU.
