// What is drawn: the base and Grid with their knobs. The type, the start values, the ranges the
// core accepts and the cleaner of a save all come from one schema. No React, no `@/` imports, so a
// node test can load it.
import {
	custom,
	fallback,
	getFallbacks,
	type InferOutput,
	parse,
} from "valibot";
import { flag, group, int, oneOf } from "../../lib/schema.ts";
import { GRID_CM } from "../size/paper.ts";

/** The least opacity of Grid, in percent. */
export const OPACITY_MIN = 10;

/** The fewest and the most parts each way of a Grid by parts (the core takes 2 to 24). */
export const GRID_PARTS_MIN = 2;
export const GRID_PARTS_MAX = 12;

/** The fewest and the most paint mixes of Shapes (the range the core accepts). */
export const MIXES_MIN = 4;
export const MIXES_MAX = 24;

/** The base: the bare photo, Values, Shapes or Charcoal. */
export const BASES = [
	{ id: "photo", label: "Photo" },
	{ id: "values", label: "Values" },
	{ id: "shapes", label: "Shapes" },
	{ id: "charcoal", label: "Charcoal" },
] as const;
type BaseKind = (typeof BASES)[number]["id"];

/** The Values preset that is a plain gray picture (id 4 in the core). */
export const VALUES_GRAY = 4;

/**
 * The saved look. Each part that is missing, the wrong type or out of the range the core accepts
 * falls back to its start value, and unknown keys are dropped (an old save with a Base opacity still
 * loads: the field is ignored), so a stale or hand-edited save never stops the app. Every count and
 * percent is a whole number inside its range.
 */
const lookSchema = group({
	base: group({
		kind: fallback(
			custom<BaseKind>((x) => BASES.some((b) => b.id === x)),
			"photo",
		),
	}),
	values: group({
		preset: int(1, 0, VALUES_GRAY),
		detail: int(50, 0, 100),
	}),
	// An old save with `step` (the paint steps, cut 2026-11-30) still loads: the key is dropped.
	shapes: group({
		detail: int(50, 0, 100),
		mixes: int(12, MIXES_MIN, MIXES_MAX),
		/** Mix numbers on the shapes. Only hides the overlay: no redraw. */
		numbers: flag(true),
	}),
	// Charcoal: the style (0 vine, 1 compressed, 2 eraser, 3 toned) and three knobs. A knob at 50
	// is the style as it is, 0 turns the part off, 100 doubles it.
	charcoal: group({
		style: int(0, 0, 3),
		grain: int(50, 0, 100),
		edges: int(50, 0, 100),
		smudge: int(50, 0, 100),
	}),
	grid: group({
		on: flag(false),
		opacity: int(100, OPACITY_MIN, 100),
		/** The squares by cm on the paper: one of `GRID_CM`. */
		cm: oneOf(GRID_CM, 5),
		/** How the Grid is laid out: 0 squares by cm, 1 the width and height cut into `parts`. */
		by: int(0, 0, 1),
		/** The parts each way of a Grid by parts. */
		parts: int(3, GRID_PARTS_MIN, GRID_PARTS_MAX),
	}),
});

/** What is drawn: the base and Grid, with their knobs. */
export type Look = InferOutput<typeof lookSchema>;

/** The start values, read from the schema. */
export const LOOK = getFallbacks(lookSchema) as unknown as Look;

/** The look read back from a save (`lookSchema`). */
export const cleanLook = (raw: unknown): Look => parse(lookSchema, raw);
