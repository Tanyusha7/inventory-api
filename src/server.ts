import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { openDb, runMigrations } from "./db/client.js";

const config = loadConfig();
const db = openDb(config.databaseFile);
runMigrations(db, "./drizzle");

const app = createApp({ db });
const server = app.listen(config.port, () => {
  console.log(`inventory-api listening on port ${config.port}`);
});

function shutdown(): void {
  server.close(() => {
    db.$client.close();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
