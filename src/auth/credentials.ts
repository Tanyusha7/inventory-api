export const MAX_USERNAME_LENGTH = 32;
const USERNAME_PATTERN = new RegExp(`^[a-z0-9._-]{3,${MAX_USERNAME_LENGTH}}$`);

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
  if (!USERNAME_PATTERN.test(username)) {
    problems.push({
      field: "username",
      message:
        `Username must be 3 to ${MAX_USERNAME_LENGTH} characters from a-z, 0-9, '.', '_' and '-'`,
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

/**
 * Returns the normalized username. Throws if the username or the password is
 * invalid, with one line per problem.
 */
export function requireValidCredentials(
  username: string,
  password: string,
): string {
  const normalized = normalizeUsername(username);
  const problems = credentialProblems(normalized, password);
  if (problems.length > 0) {
    throw new Error(problems.map(({ message }) => message).join("\n"));
  }
  return normalized;
}
