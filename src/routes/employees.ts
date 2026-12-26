import express, { Router } from "express";
import { and, eq } from "drizzle-orm";
import {
  credentialProblems,
  normalizeUsername,
  type InputProblem,
} from "../auth/credentials.js";
import { insertAccount } from "../auth/insert-account.js";
import { deleteAccountSessions } from "../auth/sessions.js";
import type { Db } from "../db/client.js";
import { accounts } from "../db/schema.js";

/** Checks the body of `POST /employees`. No problems means valid. */
function readNewEmployee(body: Record<string, unknown> = {}): {
  username: string;
  password: string;
  problems: InputProblem[];
} {
  const { username: rawUsername, password: rawPassword, ...extra } = body;
  // A value that is not a string counts as empty, which is never valid.
  const username =
    typeof rawUsername === "string" ? normalizeUsername(rawUsername) : "";
  const password = typeof rawPassword === "string" ? rawPassword : "";
  const problems = [
    ...credentialProblems(username, password),
    ...Object.keys(extra).map((field) => ({ field, message: "Unknown field" })),
  ];
  return { username, password, problems };
}

/**
 * Deactivates an Employee and ends all their sessions, both or neither.
 * Returns false if no Employee has this id.
 */
function deactivateEmployee(db: Db, id: number): boolean {
  // `db` has one connection, so its statements here join the transaction.
  return db.transaction(() => {
    const { changes } = db
      .update(accounts)
      .set({ deactivated: true })
      .where(and(eq(accounts.id, id), eq(accounts.role, "employee")))
      .run();
    if (changes === 0) return false;
    deleteAccountSessions(db, id);
    return true;
  });
}

/** Management of Employee Accounts. */
export function employeesRouter(db: Db, now: () => Date): Router {
  const router = Router();

  router.post("/", express.json(), async (req, res) => {
    const { username, password, problems } = readNewEmployee(req.body);
    if (problems.length > 0) {
      res.status(400).json({ error: "Invalid input", details: problems });
      return;
    }
    const created = await insertAccount(db, {
      username,
      password,
      role: "employee",
      createdBy: res.locals.account.id,
      createdAt: now(),
    });
    if (!created) {
      res.status(409).json({ error: "Username taken" });
      return;
    }
    res.status(201).json(created);
  });

  router.post("/:id/deactivate", (req, res) => {
    // Only the plain form of a number, so not "02", "2.0" or "0x2".
    const id = /^[1-9]\d{0,14}$/.test(req.params.id) ? Number(req.params.id) : 0;
    if (!deactivateEmployee(db, id)) {
      res.status(404).json({ error: "Not Found" });
      return;
    }
    res.status(204).end();
  });

  return router;
}
