// The names of the bases, for the Base card.
import { BASES } from "./settings";

/** The name of each base, in the order of `BASES`. */
export const BASE_NAMES = BASES.map((b) => b.label);

/** The index of a base kind in `BASES`, or -1. */
export const baseIndex = (kind: string) =>
	BASES.findIndex((b) => b.id === kind);
