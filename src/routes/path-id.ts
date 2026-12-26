/**
 * Reads an id from a path. Accepts only the plain form of a number, so not
 * "02", "2.0" or "0x2". Returns 0, which no row has, for anything else.
 */
export function readPathId(value: string): number {
  return /^[1-9]\d{0,14}$/.test(value) ? Number(value) : 0;
}
