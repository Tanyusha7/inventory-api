# inventory-api

Inventory API for a small shop. Built with TypeScript, Express 5, Drizzle ORM and a file-based SQLite database.

The project is a skeleton: it has no business tables or endpoints yet.

## Requirements

- Node.js 24 or later (see `.nvmrc`)
- npm

## Setup

```sh
npm install
cp .env.example .env   # optional; defaults work without it
```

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

## Database and migrations

- Table definitions live in `src/db/schema.ts`.
- `npm run db:generate` writes SQL migrations to `drizzle/`. Commit them.
- The server applies pending migrations on start.

## Endpoints

### `GET /health`

Checks that the server runs and the database answers `SELECT 1`.

- `200` `{"status":"ok","db":"ok"}`
- `503` `{"status":"error","db":"unavailable"}`

Unknown routes return `404` `{"error":"Not Found"}`. Unhandled errors return `500` `{"error":"Internal Server Error"}`.

## Project layout

```
src/
  app.ts          createApp({ db }): the Express app, without listen
  server.ts       reads config, opens the database, migrates, listens
  config.ts       reads environment variables
  db/client.ts    opens SQLite through Drizzle, runs migrations
  db/schema.ts    Drizzle table definitions
  routes/         route handlers
tests/            Vitest + supertest tests, in-memory SQLite
drizzle/          generated SQL migrations
docs/adr/         architecture decision records
```
