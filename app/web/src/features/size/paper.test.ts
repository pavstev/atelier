// Unit tests of the paper numbers: the table, the cm of a choice, the crop, the fact line
// and the cleaning of a save.
// Run with `pnpm --dir app/web exec node --test "src/**/*.test.ts"`.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	CM_MAX,
	CM_MIN,
	CUSTOM,
	clampCm,
	cleanChoice,
	cleanSizes,
	cropFor,
	cropRect,
	factText,
	GRID_CM,
	GRID_MILLI_MAX,
	GRID_MILLI_MIN,
	gridMilli,
	PAPERS,
	paperCm,
	SIZE_START,
	shownWidthCm,
	sideTyped,
} from "./paper.ts";

const at = (paper: string, fit = true) => ({ ...SIZE_START, paper, fit });

test("the table holds A4, A3 and the canvases", () => {
	const a4 = PAPERS.find((p) => p.id === "a4");
	assert.deepEqual([a4?.w, a4?.h], [21, 29.7]);
	assert.equal(PAPERS.find((p) => p.id === "30x40")?.kind, "canvas");
	assert.equal(new Set(PAPERS.map((p) => p.id)).size, PAPERS.length);
	for (const p of PAPERS) assert.ok(p.w < p.h);
});

test("a preset follows the shape of the photo", () => {
	assert.deepEqual(paperCm(at("a4"), 3000, 2000), { w: 29.7, h: 21 });
	assert.deepEqual(paperCm(at("a4"), 2000, 3000), { w: 21, h: 29.7 });
	assert.deepEqual(paperCm(at("a4"), 2000, 2000), { w: 21, h: 29.7 });
});

test("Custom is as typed and a bad number is clamped", () => {
	const c = { ...SIZE_START, paper: CUSTOM, w: 12.5, h: 9 };
	assert.deepEqual(paperCm(c, 100, 100), { w: 12.5, h: 9 });
	assert.deepEqual(paperCm({ ...c, w: 0.2, h: 9000 }, 100, 100), {
		w: CM_MIN,
		h: CM_MAX,
	});
	// an empty box (0), a negative or a NaN side gives the start side
	assert.deepEqual(paperCm({ ...c, w: 0, h: -4 }, 100, 100), {
		w: SIZE_START.w,
		h: SIZE_START.h,
	});
	assert.deepEqual(paperCm({ ...c, w: Number.NaN, h: 5 }, 100, 100), {
		w: SIZE_START.w,
		h: 5,
	});
	assert.equal(clampCm(Number.POSITIVE_INFINITY, 30), 30);
	assert.equal(clampCm("7"), CM_MIN);
	assert.equal(clampCm(0.2), CM_MIN);
	assert.equal(clampCm(301), CM_MAX);
});

test("a typed 0 or negative side is kept to the minimum, an empty box to the start side", () => {
	assert.equal(sideTyped(0), CM_MIN);
	assert.equal(sideTyped(-5), CM_MIN);
	assert.equal(sideTyped(0.5), CM_MIN);
	assert.equal(sideTyped(12.345), 12.345);
	assert.equal(sideTyped(301), CM_MAX);
	// an empty box (NaN) is kept as 0, and `paperCm` shows it as the start side
	assert.equal(sideTyped(Number.NaN), 0);
	const a4 = { ...SIZE_START, paper: CUSTOM, w: sideTyped(0), h: 29.7 };
	assert.equal(factText(a4, 100, 100), "1 × 29.7 cm.");
	const empty = { ...a4, w: sideTyped(Number.NaN) };
	assert.equal(factText(empty, 100, 100), "30 × 29.7 cm.");
});

test("a 3000 x 2000 photo cut to 30 x 40", () => {
	assert.deepEqual(cropRect(3000, 2000, 30 / 40), {
		x: 750,
		y: 0,
		w: 1500,
		h: 2000,
	});
	assert.deepEqual(cropRect(3000, 2000, 40 / 30), {
		x: 167,
		y: 0,
		w: 2667,
		h: 2000,
	});
	// a wide photo gets a wide paper (40 x 30), so the cut is the 4:3 one
	assert.deepEqual(cropFor(at("30x40"), 3000, 2000), {
		x: 167,
		y: 0,
		w: 2667,
		h: 2000,
	});
	assert.equal(cropFor(at("30x40"), 3000, 2250), null);
});

test("a tall photo is cut at the top and the bottom, and an offset moves the cut", () => {
	assert.deepEqual(cropRect(2000, 3000, 1.5), {
		x: 0,
		y: 834,
		w: 2000,
		h: 1333,
	});
	assert.deepEqual(cropRect(3000, 2000, 0.75, { x: 0, y: 0 }), {
		x: 0,
		y: 0,
		w: 1500,
		h: 2000,
	});
	assert.deepEqual(cropRect(3000, 2000, 0.75, { x: 1, y: 9 }), {
		x: 1500,
		y: 0,
		w: 1500,
		h: 2000,
	});
});

test("a bad ratio or a tiny photo never gives an empty or outside crop", () => {
	for (const r of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 1e9, 1e-9]) {
		const c = cropRect(10, 7, r);
		assert.ok(c.w >= 1 && c.h >= 1 && c.x >= 0 && c.y >= 0);
		assert.ok(c.x + c.w <= 10 && c.y + c.h <= 7);
	}
	assert.deepEqual(cropRect(0, 0, 1), { x: 0, y: 0, w: 1, h: 1 });
});

test("the cut off and a photo of the paper shape are not cut", () => {
	assert.equal(cropFor(at("a4", false), 3000, 2000), null);
	assert.equal(cropFor(at("a4"), 2100, 2970), null);
});

test("the shown width is the paper width, or the photo scaled to the paper long side", () => {
	assert.equal(shownWidthCm(at("a4"), 2000, 3000), 21);
	assert.equal(shownWidthCm(at("a4", false), 3000, 2000), 29.7);
	assert.ok(Math.abs(shownWidthCm(at("a4", false), 2000, 3000) - 19.8) < 1e-9);
});

test("a grid in cm counts the squares across the shown width, in thousandths", () => {
	// 30 x 40 cut to the paper: 30 cm wide
	const fit = at("30x40");
	assert.equal(gridMilli(shownWidthCm(fit, 2000, 3000), 5), 6000);
	// 4 cm does not divide 30: 7.5 squares
	assert.equal(gridMilli(shownWidthCm(fit, 2000, 3000), 4), 7500);
	// Whole photo on the 40 cm long side: a 3:2 landscape photo is 40 cm wide, a portrait one 26.7 cm
	const whole = at("30x40", false);
	assert.equal(gridMilli(shownWidthCm(whole, 3000, 2000), 5), 8000);
	assert.equal(gridMilli(shownWidthCm(whole, 2000, 3000), 5), 5333);
	// always inside the range the core takes, for every step and any paper
	for (const step of GRID_CM) {
		for (const w of [CM_MIN, 14.8, 30, CM_MAX, 0, Number.NaN]) {
			const m = gridMilli(w, step);
			assert.ok(m >= GRID_MILLI_MIN && m <= GRID_MILLI_MAX, `${w} / ${step}`);
		}
	}
	assert.ok(GRID_CM.every((s) => Number.isInteger(s) && s >= 1 && s <= 10));
});

test("the fact line names a grid step in cm", () => {
	assert.equal(
		factText(at("30x40"), 2000, 3000, 5),
		"30 × 40 cm. Grid cell: 5 cm.",
	);
});

test("the fact line names the paper alone when no grid is on", () => {
	assert.equal(factText(at("a4"), 2000, 3000), "21 × 29.7 cm.");
	assert.equal(factText(at("a4"), 3000, 2000), "29.7 × 21 cm.");
});

test("the start is 30 x 40 with the cut on, and an old save without the cut flag starts cut", () => {
	assert.deepEqual(
		[SIZE_START.paper, SIZE_START.w, SIZE_START.h, SIZE_START.fit],
		["30x40", 30, 40, true],
	);
	assert.equal(cleanChoice({ paper: "a4" }).fit, true);
	assert.equal(cleanChoice({ paper: "a4", fit: false }).fit, false);
});

test("a good save is kept and a bad one gives the start", () => {
	const good = { paper: "a4", w: 10, h: 20, fit: true };
	assert.deepEqual(cleanChoice(good), good);
	// a field that is no longer kept is dropped
	assert.deepEqual(cleanChoice({ ...good, orient: "landscape" }), good);
	for (const bad of [null, 3, "a", [], {}, { paper: "zz", fit: "yes" }]) {
		assert.deepEqual(cleanChoice(bad), SIZE_START);
	}
	const c = cleanChoice({ paper: CUSTOM, w: 5000, h: Number.NaN });
	assert.deepEqual([c.paper, c.w, c.h], [CUSTOM, CM_MAX, SIZE_START.h]);
});

test("a saved Custom side of 0 or less takes the start side, not 1 cm", () => {
	const c = cleanChoice({ paper: CUSTOM, w: 0, h: -4 });
	assert.deepEqual([c.w, c.h], [SIZE_START.w, SIZE_START.h]);
	const d = cleanChoice({ paper: CUSTOM, w: 12, h: 0 });
	assert.deepEqual([d.w, d.h], [12, SIZE_START.h]);
});

test("the map of saves drops bad entries and start choices", () => {
	assert.deepEqual(cleanSizes(null), {});
	assert.deepEqual(cleanSizes("x"), {});
	assert.deepEqual(cleanSizes([1, 2]), {});
	const map = cleanSizes({
		a: { paper: "a4", w: 30, h: 40, fit: true },
		b: 5,
		c: SIZE_START,
		d: { paper: "nope" },
	});
	assert.deepEqual(Object.keys(map), ["a"]);
	assert.equal(map.a?.paper, "a4");
});
