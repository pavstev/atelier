// One typed call per see-through layer, as the page sends it to the core in the worker.

export type LayerId = "shapes" | "values" | "charcoal" | "grid";

/** A color as red, green and blue, 0 to 255. The one color type of the app (the picker reads it too). */
export type Rgb = readonly [number, number, number];

export type Call =
	| { layer: "shapes"; detail: number; mixes: number }
	| { layer: "values"; preset: number; detail: number }
	| {
			layer: "charcoal";
			/** 0 vine, 1 compressed, 2 eraser, 3 toned. */
			style: number;
			/** Percent: 50 is the style as it is, 0 turns the part off, 100 doubles it. */
			grain: number;
			edges: number;
			smudge: number;
	  }
	| {
			layer: "grid";
			/** The squares across the width in thousandths (a grid in cm). */
			milli: number;
	  }
	| {
			layer: "grid";
			/** The width and the height each cut into this many equal parts. */
			parts: number;
	  };
