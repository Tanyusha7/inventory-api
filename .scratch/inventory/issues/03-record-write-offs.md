# 03: Record Write-offs

**What to build:** An Employee records a Write-off of one or more Products. It is refused as a whole if any Balance is too low. See the spec, "Movements" and "Errors".

**Blocked by:** 02 (Record Receipts).

**Status:** ready-for-agent

- [ ] `POST /movements` with `type: "write-off"` answers `201` and lowers the Balances. The rules for Lines, quantities and `note` are the same as for a Receipt.
- [ ] A Write-off of the whole Balance leaves 0.
- [ ] A quantity above the Balance answers `409 {"error":"Insufficient balance","products":[{"productId":1,"balance":2.5}]}` with every Product whose Balance is too low.
- [ ] A refused Write-off changes no Balance and stores no Movement, also when only one of its Lines is too large.
- [ ] The Balance check and the write are in the same transaction.
- [ ] After several Receipts and Write-offs, the stored Balance equals the Receipts minus the Write-offs.
- [ ] The README documents Write-offs and the `409` answer.
