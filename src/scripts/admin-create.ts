import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { createAdmin } from "../auth/create-admin.js";
import { loadConfig } from "../config.js";
import { openDb, runMigrations } from "../db/client.js";

async function askCredentials(): Promise<{
  username: string;
  password: string;
}> {
  let muted = false;
  const output = new Writable({
    write(chunk, _encoding, callback) {
      if (!muted) process.stdout.write(chunk);
      callback();
    },
  });
  const rl = createInterface({
    input: process.stdin,
    output,
    terminal: process.stdin.isTTY === true,
    historySize: 0,
  });
  const lines = rl[Symbol.asyncIterator]();

  async function ask(prompt: string, hidden = false): Promise<string> {
    rl.setPrompt(prompt);
    rl.prompt();
    muted = hidden;
    const line = await lines.next();
    muted = false;
    if (hidden) process.stdout.write("\n");
    if (line.done) throw new Error("Cancelled");
    return line.value;
  }

  try {
    const username = await ask("Username: ");
    const password = await ask("Password (hidden): ", true);
    return { username, password };
  } finally {
    rl.close();
  }
}

try {
  const { username, password } = await askCredentials();
  const db = openDb(loadConfig().databaseFile);
  try {
    runMigrations(db, "./drizzle");
    const admin = await createAdmin(db, username, password);
    console.log(`Admin "${admin.username}" created.`);
  } finally {
    db.$client.close();
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
