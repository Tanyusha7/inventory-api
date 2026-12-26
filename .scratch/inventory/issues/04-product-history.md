# 04: Movement history of a Product

**What to build:** An Employee sees all Movements of one Product, with who recorded each one. See the spec, "API".

**Blocked by:** 03 (Record Write-offs).

**Status:** ready-for-agent

- [ ] `GET /products/:id/movements` answers `200` with an array of `{id, type, quantity, createdAt, createdBy: {id, username}, note}`, newest first. Movements with the same time are ordered by id, highest first.
- [ ] `quantity` is that of this Product only, also when the Movement has other Lines. Movements without this Product are not in the list.
- [ ] A Product without Movements gives an empty array. There is no pagination.
- [ ] An unknown or malformed id answers `404`.
- [ ] An Admin gets 403; without a session, 401.
- [ ] The README documents the endpoint.
