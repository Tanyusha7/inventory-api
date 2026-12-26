import express, { Router } from "express";
import {
  credentialProblems,
  normalizeUsername,
  type InputProblem,
} from "../auth/credentials.js";
import { insertAccount } from "../auth/insert-account.js";
import type { Db } from "../db/client.js";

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

  return router;
}
