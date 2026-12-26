# inventory-api

Inventory API for a small shop. Built with TypeScript, Express 5, Drizzle ORM and a file-based SQLite database.

Admins manage the Accounts of Employees. Employees manage Products and record Receipts and Write-offs, which change the Balances. The terms are defined in `GLOSSARY.md`.

## Requirements

- Node.js 24 or later; developed on the version in `.nvmrc`
- npm

## Setup

```sh
npm ci --ignore-scripts
cp .env.example .env   # optional; defaults work without it
```

Without `--ignore-scripts`, npm 10 and 11 try to compile `better-sqlite3` and fail if there is no C++ compiler. The package already contains prebuilt binaries, so it needs no compilation.

## Configuration

| Variable        | Default               | Meaning                                  |
| --------------- | --------------------- | ---------------------------------------- |
| `PORT`          | `3000`                | Port the HTTP server listens on          |
| `DATABASE_FILE` | `./data/inventory.db` | SQLite file; its folder is created on start |

Node reads `.env` with its built-in `--env-file-if-exists` flag.

## Scripts

| Command               | What it does                                      |
| --------------------- | ------------------------------------------------- |
| `npm run dev`         | Start the server with reload on change (`tsx`)    |
| `npm run build`       | Compile `src/` to `dist/`                         |
| `npm start`           | Run the compiled server                           |
| `npm test`            | Run the tests (Vitest)                            |
| `npm run typecheck`   | Type-check without emitting files                 |
| `npm run db:generate` | Generate SQL migrations from `src/db/schema.ts`   |
| `npm run admin:create` | Create an Admin; run `npm run build` first       |
| `npm run admin:reset-password` | Reset an Admin's password; run `npm run build` first |

### Creating an Admin

Admins are created only from the command line:

```sh
npm run build
npm run admin:create
```

The script asks for a username and a password, and does not show the password. It opens the database from `DATABASE_FILE` and applies pending migrations, so it also works before the first server start. On error, for example a taken username, it exits with code 1.

- Username: 3 to 32 characters from `a-z`, `0-9`, `.`, `_`, `-`. Upper case is converted to lower case.
- Password: 12 to 128 characters.

### Resetting an Admin's password

An Admin cannot be deactivated. If an Admin leaves, reset that Admin's password:

```sh
npm run build
npm run admin:reset-password
```

The script asks for the username and a new password, with the same rules as above. It opens the database from `DATABASE_FILE` and applies pending migrations. The old password and all of that Admin's sessions stop working at once, also while the server runs. The reset also ends a failed-login block for that username. For an Employee's username or an unknown username, it changes nothing and exits with code 1.

## Database and migrations

- Table definitions live in `src/db/schema.ts`.
- `npm run db:generate` writes SQL migrations to `drizzle/`. Commit them.
- The server applies pending migrations on start.

## Endpoints

Only `GET /health` and `POST /auth/login` are public. Every other path, including unknown ones, answers `401` `{"error":"Unauthorized"}` without a valid session.

### Roles

Each Account has one role, `admin` or `employee`. The wrong role gets `403` `{"error":"Forbidden"}`.

- `/auth/me` and `/auth/logout` work for both roles.
- Admin routes (`/employees`) are for Admins only.
- Every other path is for Employees only. An Admin gets `403` there, also on an unknown path.

A new route is for Employees only by default: mount it in `src/app.ts` after `requireRole("employee")`. To add an Admin route, mount it before that line, behind `requireRole("admin")`.

### `GET /health`

Checks that the server runs and the database answers `SELECT 1`.

- `200` `{"status":"ok","db":"ok"}`
- `503` `{"status":"error","db":"unavailable"}`

### `POST /auth/login`

Body: `{"username":"anna","password":"..."}`. The username works in any letter case.

- `200` `{"id":1,"username":"anna","role":"admin"}` and the `session` cookie
- `400` `{"error":"Invalid input"}`
- `401` `{"error":"Invalid credentials"}` for an unknown username, a wrong password or a Deactivated Employee
- `429` `{"error":"Too many attempts"}` while the username is blocked, even with the right password

After 3 failed logins for one username within 15 minutes, that username is blocked for 15 minutes. This also applies to usernames that do not exist, but usernames longer than any Account can have (32 characters) are not counted. A successful login clears the count. The count is stored in the database, so a restart does not end a block.

A session ends 7 days after login, even if it is in use. The cookie is `Secure`: browsers drop it on plain HTTP, except on `localhost`.

### `GET /auth/me`

- `200` `{"id":1,"username":"anna","role":"admin"}`: the current Account

### `POST /auth/logout`

- `204`: ends the current session and clears the cookie. Other sessions of the Account stay valid.

### `GET /employees`

Admins only. Lists all Employees, active and deactivated, sorted by username. Admins are not in the list. There is no pagination and no filter.

- `200` `[{"id":2,"username":"boris","deactivated":false,"createdAt":"2026-03-01T10:30:00.000Z","createdBy":{"id":1,"username":"anna"}}]`: `createdAt` is in UTC, `createdBy` is the Admin who created the Account. Without Employees, the array is empty.

### `POST /employees`

Admins only. Creates an Employee Account. Body: `{"username":"boris","password":"..."}`, no other fields. The rules for the username and the password are the same as for an Admin.

- `201` `{"id":2,"username":"boris"}`
- `400` `{"error":"Invalid input","details":[{"field":"password","message":"Password must be 12 to 128 characters"}]}`: one entry per invalid or unknown field
- `409` `{"error":"Username taken"}`: an Admin or an Employee has this username

### `POST /employees/:id/deactivate`

Admins only. Deactivates an Employee who left: ends all their sessions at once and refuses their logins. The Account is kept, and its username stays taken. There is no reactivation.

- `204`: deactivated, also if the Employee was already deactivated
- `404` `{"error":"Not Found"}`: no Employee has this id. An Admin's id also gets this answer.

### Products

Employees only. In every answer below, a Product looks like this:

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

- `name`: 1 to 200 characters. Two Products may have the same name.
- `sku`: 1 to 64 characters, stored in upper case. No two Products have the same SKU, also if one of them is archived.
- `unit`: `pcs`, `kg`, `g`, `l`, `ml` or `m`. It cannot change after the first Movement.
- `balance`: 0 for a new Product. Only Movements change it.
- `minimumBalance`: 0 to 1,000,000, or `null` for none. It has the same decimal places as a quantity, see `POST /movements`.
- `toReorder`: true when the Balance is at or below the Minimum Balance. Always false without a Minimum Balance and for an Archived Product.

Leading and trailing spaces are removed from `name` and `sku`. Products are never deleted.

### `GET /products`

Lists the Products that are not archived, in Ukrainian alphabetical order by name without regard to case, then by id. There is no pagination.

- `?archived=true`: only Archived Products
- `?toReorder=true`: only Products that are To Reorder

Answers:

- `200`: an array of Products, empty if there are none
- `400` `{"error":"Invalid input","details":[...]}`: a filter has a value other than `true`

### `POST /products`

Creates a Product. Body: `{"name":"Flour","sku":"FL-1","unit":"kg","minimumBalance":10}`, no other fields. `minimumBalance` is optional. Enter an opening Balance as a Receipt.

- `201`: the Product
- `400` `{"error":"Invalid input","details":[{"field":"sku","message":"..."}]}`: one entry per invalid or unknown field
- `409` `{"error":"SKU taken"}`: another Product has this SKU, in any letter case

### `PATCH /products/:id`

Changes at least one of `name`, `sku`, `unit` and `minimumBalance`. Fields that are not sent stay the same. Existing Movements show the new name and SKU.

- `200`: the Product
- `400` `{"error":"Invalid input","details":[...]}`: as in `POST /products`. For a body without fields, the `field` is `body`. A new unit that the Minimum Balance does not fit is an error in `minimumBalance`.
- `404` `{"error":"Not Found"}`: no Product has this id
- `409` `{"error":"SKU taken"}`: another Product has this SKU
- `409` `{"error":"Unit is locked"}`: the unit is new, but the Product already has Movements
- `409` `{"error":"Product is archived"}`: restore the Product first

### `POST /products/:id/archive`

Archives a Product that the shop no longer keeps. An Archived Product accepts no Movements and no changes until it is restored. Its history stays, and its SKU stays taken.

- `204`: archived, also if it was already archived
- `404` `{"error":"Not Found"}`: no Product has this id
- `409` `{"error":"Balance is not zero"}`

### `POST /products/:id/restore`

- `204`: restored, also if it was not archived
- `404` `{"error":"Not Found"}`: no Product has this id

### `GET /products/:id/movements`

Lists all Movements of one Product, also of an Archived Product, newest first. There is no pagination.

- `200` `[{"id":7,"type":"receipt","quantity":12.5,"createdAt":"2026-03-01T10:30:00.000Z","createdBy":{"id":2,"username":"boris"},"note":null}]`: `quantity` is that of this Product only. Without Movements, the array is empty.
- `404` `{"error":"Not Found"}`: no Product has this id

### `POST /movements`

Employees only. Records a Receipt, which raises Balances, or a Write-off, which lowers them. The Movement is recorded as a whole or not at all. It is never changed or deleted: correct a mistake with the opposite Movement.

Body: `{"type":"receipt","note":"...","lines":[{"productId":1,"quantity":12.5}]}`, no other fields. The server sets the time and the author.

- `type`: `receipt` or `write-off`
- `note`: optional, up to 500 characters. Leading and trailing spaces are removed. An empty note is stored as `null`.
- `lines`: 1 to 100 Lines, each with another Product
- `quantity`: above 0, at most 1,000,000. Up to 3 decimal places for `kg`, `l` and `m`; whole numbers for `pcs`, `g` and `ml`. Extra decimal places are refused, not rounded.

Answers:

- `201`: the Movement, as in `GET /movements/:id`
- `400` `{"error":"Invalid input","details":[{"field":"lines[0].quantity","message":"..."}]}`: one entry per problem, also for an unknown or repeated Product
- `409` `{"error":"Product is archived","products":[{"productId":1}]}`: all Archived Products of the Movement
- `409` `{"error":"Insufficient balance","products":[{"productId":1,"balance":2.5}]}`: all Products whose Balance is too low for the Write-off

### `GET /movements/:id`

Employees only.

- `200` `{"id":7,"type":"receipt","createdAt":"2026-03-01T10:30:00.000Z","createdBy":{"id":2,"username":"boris"},"note":null,"lines":[{"product":{"id":1,"name":"Flour","sku":"FL-1","unit":"kg"},"quantity":12.5}]}`: `createdAt` is in UTC. The Product data is current, not from the time of the Movement. The author stays visible after deactivation.
- `404` `{"error":"Not Found"}`: no Movement has this id

### Errors

For an Employee, unknown routes outside `/employees` return `404` `{"error":"Not Found"}`. A body that cannot be read as JSON returns `400` `{"error":"Invalid input"}`. Unhandled errors return `500` `{"error":"Internal Server Error"}`.

## Project layout

```
src/
  app.ts          createApp({ db, now? }): the Express app, without listen
  server.ts       reads config, opens the database, migrates, listens
  config.ts       reads environment variables
  db/client.ts    opens SQLite through Drizzle, runs migrations
  db/schema.ts    Drizzle table definitions
  auth/           passwords, sessions, failed logins, session and role checks, Account creation
  inventory/      Products, Movements, quantities and their rules
  routes/         route handlers
  scripts/        command-line scripts
tests/            Vitest + supertest tests, in-memory SQLite
drizzle/          generated SQL migrations
docs/adr/         architecture decision records
```
