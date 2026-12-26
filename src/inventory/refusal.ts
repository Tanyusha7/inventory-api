import type { InputProblem } from "../auth/credentials.js";

/**
 * Thrown when a valid route refuses a request. `createApp` answers with
 * `status` and `body`. Thrown inside a transaction, it also rolls it back.
 */
export class Refusal extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    readonly body: { error: string; [key: string]: unknown },
  ) {
    super(body.error);
  }
}

/** Refuses the request with 400 if there are any problems. */
export function refuseProblems(problems: InputProblem[]): void {
  if (problems.length > 0) {
    throw new Refusal(400, { error: "Invalid input", details: problems });
  }
}
