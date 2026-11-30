// Unit tests of the Shapes number placement and the hide rule.
// Run with `pnpm --dir app/web exec node --test "src/**/*.test.ts"`.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	fitsNumber,
	HIDE_BELOW,
	placeNumbers,
	TEXT_PX,
} from "./numberPlace.ts";

const ROOM = { w: 800, h: 600 };
const work = { width: 100, height: 50 };

test("a number hides when the radius on screen is under 60 percent of the text height", () => {
	const limit = HIDE_BELOW * TEXT_PX;
	assert.equal(fitsNumber(limit - 0.01), false);
	assert.equal(fitsNumber(limit), true);
	assert.equal(fitsNumber(40), true);
});

test("a number sits at its anchor, scaled to the photo and the zoom", () => {
	// the photo is 4 times the work picture, the zoom 0.5: 2 screen px per work px; the number
	// goes at the center of the anchor pixel, (10.5, 20.5) in the work picture
	const photo = { width: 400, height: 200 };
	const out = placeNumbers(
		[{ x: 10, y: 20, r: 20, mix: 4 }],
		work,
		photo,
		{ zoom: 0.5, x: 30, y: 40 },
		ROOM,
	);
	assert.deepEqual(out, [{ x: 51, y: 81, n: 5 }]);
});

test("the number shown is the mix index plus one", () => {
	const out = placeNumbers(
		[{ x: 1, y: 1, r: 50, mix: 0 }],
		work,
		work,
		{ zoom: 1, x: 0, y: 0 },
		ROOM,
	);
	assert.equal(out[0].n, 1);
});

test("a small shape loses its number when zoomed out, and gets it back zoomed in", () => {
	const a = [{ x: 50, y: 25, r: 6, mix: 1 }];
	const out = (zoom: number) =>
		placeNumbers(a, work, work, { zoom, x: 0, y: 0 }, ROOM).length;
	assert.equal(out(1), 0); // radius 6 px on screen, limit 7.2
	assert.equal(out(1.5), 1); // 9 px
});

test("a number outside the stage box is left out", () => {
	const a = [
		{ x: 90, y: 10, r: 30, mix: 0 },
		{ x: 10, y: 10, r: 30, mix: 1 },
	];
	const out = placeNumbers(a, work, work, { zoom: 10, x: -50, y: 0 }, ROOM);
	// x on screen: -50 + 900 = 850 (past the box), -50 + 100 = 50 (inside)
	assert.deepEqual(
		out.map((p) => p.n),
		[2],
	);
});

test("an empty work picture gives no numbers", () => {
	assert.deepEqual(
		placeNumbers(
			[{ x: 0, y: 0, r: 99, mix: 0 }],
			{ width: 0, height: 0 },
			work,
			{ zoom: 1, x: 0, y: 0 },
			ROOM,
		),
		[],
	);
});
