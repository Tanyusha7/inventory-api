import { products } from "../db/schema.js";

export const UNITS = products.unit.enumValues;
export type Unit = (typeof UNITS)[number];

/** The largest quantity of one Line. */
const MAX_QUANTITY = 1_000_000;
const WHOLE_UNITS: readonly Unit[] = ["pcs", "g", "ml"];

export function isUnit(value: unknown): value is Unit {
  return (UNITS as readonly unknown[]).includes(value);
}

/**
 * Converts a quantity from the API to whole thousandths of its unit, the form
 * in which the database stores it.
 */
export function toThousandths(quantity: number): number {
  return Math.round(quantity * 1000);
}

/** Converts a stored quantity to the number that the API shows. */
export function fromThousandths(thousandths: number): number {
  return thousandths / 1000;
}

/**
 * Says what is wrong with a quantity from a request, or returns undefined if
 * it is valid. Without a `unit`, the unit is not known to be valid, and only
 * the rules that hold for every unit are checked.
 */
export function quantityProblem(
  value: unknown,
  unit: Unit | undefined,
): string | undefined {
  if (typeof value !== "number" || value <= 0 || value > MAX_QUANTITY) {
    return `Must be a number above 0 and at most ${MAX_QUANTITY}`;
  }
  if (unit && WHOLE_UNITS.includes(unit)) {
    return Number.isInteger(value) ? undefined : `Must be a whole number for ${unit}`;
  }
  // Exact: both sides are the double closest to the same decimal number.
  return fromThousandths(toThousandths(value)) === value
    ? undefined
    : "Must have at most 3 decimal places";
}
