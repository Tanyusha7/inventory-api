import type { InputProblem } from "../auth/credentials.js";

/** Trims a text field. A value that is not a string counts as empty. */
export function readText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Counts code points, so that an emoji is one character. */
export function textLength(text: string): number {
  return [...text].length;
}

/** Returns one problem per field of `extra`. `prefix` goes before the names. */
export function unknownFields(extra: object, prefix = ""): InputProblem[] {
  return Object.keys(extra).map((field) => ({
    field: `${prefix}${field}`,
    message: "Unknown field",
  }));
}
