// Unit tests of the Look schema: the start values, and that an old or bad save still loads with them.
// Run with `pnpm --dir app/web exec node --test "src/**/*.test.ts"`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanLook, LOOK, VALUES_GRAY } from "./look.ts";

const START = {
	base: { kind: "photo" },
	values: { preset: 1, detail: 50 },
	shapes: { detail: 50, mixes: 12, numbers: true },
	charcoal: { style: 0, grain: 50, edges: 50, smudge: 50 },
	grid: { on: false, opacity: 100, cm: 5, by: 0, parts: 3 },
};

test("the start values are the ones the app always had", () => {
	assert.deepEqual(LOOK, START);
});

test("a save that is not an object gives the start values", () => {
	for (const raw of [undefined, null, 7, "x", [1, 2], true, Number.NaN])
		assert.deepEqual(cleanLook(raw), START);
});

test("a partial save loads with the start values for the rest", () => {
	const old = { base: { kind: "values" }, values: { preset: 3 } };
	assert.deepEqual(cleanLook(old), {
		...START,
		base: { kind: "values" },
		values: { ...START.values, preset: 3 },
	});
});

test("a part that is not an object gives its start values, the others stay", () => {
	const out = cleanLook({
		values: 5,
		shapes: null,
		grid: [1, 2],
		base: { kind: "shapes" },
	});
	assert.deepEqual(out, { ...START, base: { kind: "shapes" } });
});

test("a bad value falls back to its start, the good ones stay", () => {
	const out = cleanLook({
		base: { kind: "oil" }, // unknown kind
		values: { preset: 5, detail: 50.5 }, // preset past Gray, detail not whole
		shapes: { detail: Number.NaN, mixes: 3, numbers: "yes" }, // all three bad
		grid: { on: true, opacity: 10, cm: 7 }, // 7 is not a step in cm
	});
	assert.deepEqual(out, {
		...START,
		grid: { ...START.grid, on: true, opacity: 10 },
	});
});

test("the Gray preset is kept", () => {
	assert.equal(VALUES_GRAY, 4);
	assert.equal(
		cleanLook({ values: { preset: VALUES_GRAY } }).values.preset,
		VALUES_GRAY,
	);
});

test("a cut base, a cut preset and the cut parts of an old save are dropped", () => {
	for (const kind of ["paper", "retired"])
		assert.equal(cleanLook({ base: { kind } }).base.kind, "photo");
	assert.equal(cleanLook({ values: { preset: 6 } }).values.preset, 1);
	const old = {
		retired: { on: true, look: 1 },
		values: { preset: 2, detail: 10, tint: 1 },
		grid: { on: true, opacity: 55, cm: 3, mode: 1, cells: 50, unit: 1 },
	};
	assert.deepEqual(cleanLook(old), {
		...START,
		values: { preset: 2, detail: 10 },
		grid: { ...START.grid, on: true, opacity: 55, cm: 3 },
	});
});

test("an old Base opacity is ignored, and the save still loads", () => {
	const out = cleanLook({ base: { kind: "values", opacity: 40 } });
	assert.deepEqual(out.base, { kind: "values" });
});

test("an old save with the Paint step still loads: step is dropped, the rest is kept", () => {
	const out = cleanLook({ shapes: { step: 2, detail: 70 } });
	assert.deepEqual(out.shapes, { detail: 70, mixes: 12, numbers: true });
	assert.equal(Object.hasOwn(out.shapes, "step"), false);
});

test("the Grid by parts is 0 or 1, the parts a whole number from 2 to 12", () => {
	for (const parts of [1, 13, 2.5, "3", null])
		assert.equal(cleanLook({ grid: { parts } }).grid.parts, 3);
	for (const parts of [2, 12])
		assert.equal(cleanLook({ grid: { parts } }).grid.parts, parts);
	assert.equal(cleanLook({ grid: { by: 2 } }).grid.by, 0);
	assert.equal(cleanLook({ grid: { by: 1 } }).grid.by, 1);
});

test("Mixes is a whole number from 4 to 24, and Numbers a boolean", () => {
	for (const mixes of [3, 25, 7.5, "12", null])
		assert.equal(cleanLook({ shapes: { mixes } }).shapes.mixes, 12);
	for (const mixes of [4, 24])
		assert.equal(cleanLook({ shapes: { mixes } }).shapes.mixes, mixes);
	assert.equal(cleanLook({ shapes: { numbers: false } }).shapes.numbers, false);
	assert.equal(cleanLook({ shapes: { numbers: 0 } }).shapes.numbers, true);
});

test("a Charcoal value out of range or not whole falls back, the good ones stay", () => {
	const out = cleanLook({
		charcoal: { style: 4, grain: 101, edges: 20.5, smudge: 30 },
	});
	assert.deepEqual(out.charcoal, { ...START.charcoal, smudge: 30 });
	assert.equal(cleanLook({ base: { kind: "charcoal" } }).base.kind, "charcoal");
});

test("a good save is kept whole, and unknown keys are dropped", () => {
	const save = {
		base: { kind: "shapes" },
		values: { preset: 3, detail: 0 },
		shapes: { detail: 100, mixes: 24, numbers: false },
		charcoal: { style: 2, grain: 80, edges: 0, smudge: 100 },
		grid: { on: true, opacity: 55, cm: 10, by: 1, parts: 4 },
	};
	assert.deepEqual(cleanLook({ ...save, extra: 1 }), save);
	const out = cleanLook({ base: { kind: "photo", extra: 1 } });
	assert.equal(Object.hasOwn(out.base, "extra"), false);
});
