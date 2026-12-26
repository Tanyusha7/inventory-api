import { createInterface } from "node:readline";
import { Writable } from "node:stream";

/** Asks for a username and a password in the terminal. Hides the password. */
export async function askCredentials(passwordLabel: string): Promise<{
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
    const password = await ask(`${passwordLabel} (hidden): `, true);
    return { username, password };
  } finally {
    rl.close();
  }
}
