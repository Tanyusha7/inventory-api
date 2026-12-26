export interface InputProblem {
  field: string;
  message: string;
}

export function normalizeUsername(username: string): string {
  return username.toLowerCase();
}

/**
 * Checks a new Account's credentials. `username` must already be normalized.
 * Returns one problem per invalid field; an empty array means valid.
 */
export function credentialProblems(
  username: string,
  password: string,
): InputProblem[] {
  const problems: InputProblem[] = [];
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    problems.push({
      field: "username",
      message:
        "Username must be 3 to 32 characters from a-z, 0-9, '.', '_' and '-'",
    });
  }
  // Counts code points, so that an emoji is one character.
  const passwordLength = [...password].length;
  if (passwordLength < 12 || passwordLength > 128) {
    problems.push({
      field: "password",
      message: "Password must be 12 to 128 characters",
    });
  }
  return problems;
}
