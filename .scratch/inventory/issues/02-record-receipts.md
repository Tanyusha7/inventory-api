# 02: Record Receipts

**What to build:** An Employee records a Receipt of one or more Products. The Balances rise, and the Employee can open the Movement with all its Lines and its author. See the spec, "Movements" and "API".

**Blocked by:** 01 (Create and list Products).

**Status:** ready-for-agent

- [ ] A generated migration adds `movements` and `movement_lines`. Quantities are stored in whole thousandths.
- [ ] `POST /movements` with `type: "receipt"` answers `201` with the Movement in the shape from the spec. `GET /products` shows the new Balances.
- [ ] The Movement, its Lines and the new Balances are one transaction.
- [ ] The server sets `createdAt` and `createdBy`. A client that sends either gets `400`.
- [ ] A Movement has 1 to 100 Lines. No Lines, too many Lines, a repeated Product or an unknown `productId` answers `400` and changes nothing.
- [ ] `quantity` is above 0 and at most 1,000,000, with up to 3 decimal places for `kg`, `l` and `m` and none for `pcs`, `g` and `ml`. Extra decimal places answer `400`.
- [ ] Problems in Lines are named like `lines[0].quantity`.
- [ ] Receipts of 0.1 and 0.2 give the Balance 0.3.
- [ ] `note` is optional, trimmed, up to 500 characters. An empty one is returned as `null`.
- [ ] `GET /movements/:id` answers `200` with the Movement, or `404` for an unknown or malformed id.
- [ ] The author is still visible after the Employee is deactivated.
- [ ] An Admin gets 403; without a session, 401.
- [ ] The README documents both endpoints.
