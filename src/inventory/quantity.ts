import { products } from "../db/schema.js";

export const UNITS = products.unit.enumValues;
export type Unit = (typeof UNITS)[number];

export function isUnit(value: unknown): value is Unit {
  return (UNITS as readonly unknown[]).includes(value);
}

/**
 * Converts a stored quantity, in whole thousandths of its unit, to the number
 * that the API shows.
 */
export function fromThousandths(thousandths: number): number {
  return thousandths / 1000;
}
