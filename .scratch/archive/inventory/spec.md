# Inventory

Status: done

Terms are defined in `GLOSSARY.md`.

## Problem

The shop has Accounts for its Employees, but the API cannot record what the shop has. Employees need to see the Balance of every Product, what changed it and who recorded the change, and which Products to order again.

## Solution

Employees manage Products and record Movements. A Receipt raises Balances and a Write-off lowers them. A Balance can never be negative. A Product at or below its Minimum Balance is shown as To Reorder.

## User stories

1. As an Employee, I create a Product with a name, a SKU and a unit, so that I can record Movements for it.
2. As an Employee, I correct a Product's name or SKU.
3. As an Employee, I archive a Product that the shop no longer keeps, and restore it if it comes back.
4. As an Employee, I record a Receipt of several Products at once.
5. As an Employee, I record a Write-off of several Products at once, and it is refused if the Balance of any of them is too low.
6. As an Employee, I see the current Balance of all Products.
7. As an Employee, I see all Movements of one Product, with who recorded each one.
8. As an Employee, I open one Movement and see all its Lines.
9. As an Employee, I set a Minimum Balance and list the Products that are To Reorder.

## Rules

### Access

- All routes here are for Employees only. An Admin gets `403`, as on every other inventory path.
- Every Employee can do everything described here.

### Products

- `name`: 1 to 200 characters. Two Products may have the same name.
- `sku`: 1 to 64 characters, stored in upper case, unique across all Products, archived ones included.
- `unit`: one of `pcs`, `kg`, `g`, `l`, `ml`, `m`. It cannot change after the Product's first Movement.
- `minimumBalance`: optional, 0 to 1,000,000, with the precision of the unit. `null` means none.
- A new Product has the Balance 0. An opening Balance is entered as a normal Receipt.
- Products are never deleted.
- Only a Product with the Balance 0 can be archived.
- An Archived Product accepts no Movements and no changes until it is restored.
- `toReorder` is true when the Balance is at or below the Minimum Balance. It is computed, not stored. It is false without a Minimum Balance and for an Archived Product.

### Movements

- A Movement is a Receipt or a Write-off, never both.
- It has 1 to 100 Lines. A Product appears in at most one of them.
- `quantity`: above 0, at most 1,000,000. Up to 3 decimal places for `kg`, `l` and `m`; whole numbers for `pcs`, `g` and `ml`. Extra decimal places are refused, not rounded.
- `note`: optional, up to 500 characters, one for the whole Movement.
- The server sets the time and takes the author from the session. A client cannot send either.
- A Movement is recorded as a whole or not at all.
- Movements are never changed or deleted. A mistake is corrected with the opposite Movement.

Leading and trailing spaces are removed from `name`, `sku` and `note` before the checks. An empty `note` counts as none.

## API

Bodies accept only the fields listed here. An unknown field is an error, as in `POST /employees`.

A Product in responses:

```json
{
  "id": 1,
  "name": "Flour",
  "sku": "FL-1",
  "unit": "kg",
  "balance": 12.5,
  "minimumBalance": 10,
  "toReorder": false,
  "archived": false
}
```

A Movement in responses:

```json
{
  "id": 7,
  "type": "receipt",
  "createdAt": "2026-03-01T10:30:00.000Z",
  "createdBy": { "id": 2, "username": "boris" },
  "note": null,
  "lines": [
    {
      "product": { "id": 1, "name": "Flour", "sku": "FL-1", "unit": "kg" },
      "quantity": 12.5
    }
  ]
}
```

`type` is `receipt` or `write-off`. The Product data in a Line is current, not a copy from the time of the Movement.

| Route | Body or query | Success |
| --- | --- | --- |
| `POST /products` | `name`, `sku`, `unit`, optional `minimumBalance` | `201`, the Product |
| `GET /products` | `?toReorder=true`, `?archived=true` | `200`, an array of Products |
| `PATCH /products/:id` | at least one of `name`, `sku`, `unit`, `minimumBalance` | `200`, the Product |
| `POST /products/:id/archive` | none | `204`, also if already archived |
| `POST /products/:id/restore` | none | `204`, also if not archived |
| `GET /products/:id/movements` | none | `200`, an array, see below |
| `POST /movements` | `type`, optional `note`, `lines` of `{ "productId", "quantity" }` | `201`, the Movement |
| `GET /movements/:id` | none | `200`, the Movement |

- `GET /products` returns Products that are not archived, those with the Balance 0 included. With `?archived=true` it returns only Archived Products. The order is by name, alphabetical for Ukrainian and without regard to case, then by id. There is no pagination.
- `GET /products/:id/movements` returns the newest Movement first. Each entry has `id`, `type`, `quantity` of this Product, `createdAt`, `createdBy` and `note`. It also works for an Archived Product. There is no pagination.
- `PATCH` with a new `unit` also checks that the resulting `minimumBalance` fits the precision of that unit.

### Errors

- `400` `{"error":"Invalid input","details":[{"field":"sku","message":"..."}]}`: one entry per problem. Fields of a Line are named like `lines[0].quantity`. An unknown `productId`, a repeated Product, an empty `PATCH` and a filter value other than `true` are also `400`.
- `404` `{"error":"Not Found"}`: no Product or Movement has the id in the path.
- `409`, when the request conflicts with the current state:
  - `{"error":"SKU taken"}`
  - `{"error":"Unit is locked"}`: the Product already has Movements. Sending the current unit is not an error.
  - `{"error":"Balance is not zero"}`: on archiving.
  - `{"error":"Product is archived"}`: on `PATCH`.
  - `{"error":"Product is archived","products":[{"productId":1}]}`: on `POST /movements`, all Archived Products of the Movement.
  - `{"error":"Insufficient balance","products":[{"productId":1,"balance":2.5}]}`: all Products whose Balance is too low.

## Implementation decisions

- New tables: `products`, `movements` and `movement_lines`, with a generated migration.
- The Balance is stored in a column of `products`. Every Movement updates it. The Balance must always equal the Receipts minus the Write-offs of the Product.
- A `CHECK` constraint in the database refuses a negative Balance, in addition to the check in the code.
- The Balance check, the Movement, its Lines and the new Balances are one transaction.
- Quantities, Balances and Minimum Balances are stored as whole thousandths of the unit, so that 0.1 + 0.2 is exactly 0.3. The API uses normal JSON numbers.
- The routes are mounted in `src/app.ts` after `requireRole("employee")`.
- No new dependencies.
- `README.md` describes the new endpoints and no longer says that there are none.

## Testing decisions

Tests go through HTTP with supertest and an in-memory database, like the existing ones. They cover at least:

- a refused Write-off changes no Balance and stores no Movement, also when only one of its Lines is too large
- a Write-off of the whole Balance leaves 0
- 0.1 + 0.2 gives 0.3, and the precision of each unit
- the stored Balance equals the sum of the history after several Movements
- the database itself refuses a negative Balance
- the author stays visible after the Employee is deactivated
- To Reorder below, at and above the Minimum Balance, with 0 and with none
- archiving, restoring, the locked unit and SKU conflicts in another letter case, Cyrillic included
- an Admin gets `403`, and a request without a session gets `401`

## Out of scope

- Prices, the value of the inventory, suppliers
- Several locations and transfers between them
- Notifications and automatic orders
- A list of all Movements
- Protection against a request sent twice: the duplicate is visible in the history and corrected with the opposite Movement
- A log of changes to Products themselves
- Movements dated in the past

## Further Notes

- Known risk: a request sent twice records two Movements. An Employee must notice the duplicate in the history and correct it with the opposite Movement.
- Known risk: two SKUs can look the same but be different text. "Й" and "Ї" can each be written in two ways in Unicode, and the API does not convert them to one form. The Latin "A" and the Cyrillic "А" are also different letters.
- Known risk: a wrong unit cannot be corrected after the first Movement. The Employee must write off the Balance, archive the Product and create a new one with another SKU.
- Known risk: changes to a Product are not logged. Old Movements show the new name and SKU, and nobody can see who changed them.
- Known risk: the lists have no pagination, so the answers grow with the number of Products and Movements.
- Vocabulary follows `GLOSSARY.md`: Product, SKU, Movement, Line, Receipt, Write-off, Balance, Minimum Balance, To Reorder, Archived Product.
- Related decisions: ADR 0001 (stack: SQLite through Drizzle ORM, generated migrations), ADR 0002 (session-based authentication with a cookie; the author of a Movement comes from the session).
