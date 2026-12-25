# 1. Project stack and skeleton

Date: 2026-12-25

Status: accepted

## Context

We build an inventory API for a small shop from scratch. The first step is a skeleton with no business logic: project structure, a database, automated tests and a `GET /health` endpoint.

## Decision

- **Language and runtime:** TypeScript on Node.js 24 or later, ES modules. `tsx` runs the code in development and tests; `tsc` builds `dist/`.
- **Package manager:** npm.
- **HTTP:** Express 5. It forwards errors from async handlers to the error handler.
- **Database:** SQLite in one file, through Drizzle ORM and the `better-sqlite3` driver. Fallback if the native driver fails to install: `@libsql/client`.
- **Migrations:** `drizzle-kit generate` writes SQL files to `drizzle/`, kept in git. The server applies them on start with `migrate()`. While no migrations exist, the server skips this step.
- **Configuration:** environment variables `PORT` and `DATABASE_FILE`, loaded from `.env` with Node's `--env-file-if-exists`. No dotenv.
- **Tests:** Vitest and supertest. Each test file uses an in-memory SQLite database. `createApp({ db })` receives the database, so tests inject their own.
- **Health check:** `GET /health` runs `SELECT 1`. It returns 200 when the database answers and 503 when it does not.
- **Errors:** unknown routes return 404 JSON; unhandled errors return 500 JSON without a stack trace.
- **Shutdown:** on SIGINT and SIGTERM the server stops accepting connections, closes the database and exits.

## Not in the skeleton

ESLint, Prettier, CI, an HTTP request logger, a glossary, and tables or endpoints for products and employees. Each comes later as its own ticket.

## Consequences

- `better-sqlite3` is synchronous and native. It is fast for one process but needs a prebuilt binary or a compiler for each Node version.
- An in-memory database in tests keeps them fast and isolated, but does not test file-system behavior such as WAL mode.
