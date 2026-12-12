// Tests for the paint calibration: a catalogue paint is changed by a known bend and strength, its
// masstone and its tint are drawn through the model, a tinted paper is put over them, and the fit
// must find colors that match. Then the refusals of bad input and the cleaner of the saved list.
import assert from "node:assert/strict";
import { test } from "node:test";
import { calibrate, RATIOS, type Samples } from "./calibrate.ts";
import { cleanFits, type Fit, fittedSpectrum } from "./fit.ts";
import { labOfMix, masstone, seenXyz, setFits } from "./mix.ts";
import { PAINTS } from "./paints.ts";
import {
	deltaE2000,
	encodeOf,
	labOfXyz,
	linearOfXyz,
	type Rgb,
	rgbOfXyz,
} from "./spectral.ts";

const paintOf = (id: string) =>
	PAINTS.find((p) => p.id === id) as (typeof PAINTS)[number];
const WHITE = paintOf("white");

/** The model color of a paint with a fit, alone or with `whiteParts` parts of white (XYZ). */
function model(id: string, fit: Fit, whiteParts?: number) {
	const p = paintOf(id);
	const spectrum = fittedSpectrum(p.spectrum, fit);
	if (whiteParts === undefined)
		return seenXyz([{ spectrum, strength: fit.strength, share: 1 }]);
	const share = 1 / (1 + whiteParts);
	return seenXyz([
		{ spectrum, strength: fit.strength, share },
		{ spectrum: WHITE.spectrum, strength: 1, share: 1 - share },
	]);
}

/** What a camera makes of a screen color under a tinted light: each linear channel is scaled. */
function photograph(rgb: Rgb, light: readonly number[]): Rgb {
	const lin = (c: number) =>
		c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4;
	return rgb.map((c, k) =>
		Math.round(encodeOf(lin(c) * (light[k] as number))),
	) as unknown as Rgb;
}

/** The samples of a paint with a true fit under a light and a paper tint. */
function swatches(id: string, truth: Fit, whiteParts: number): Samples {
	const light = [0.88, 0.8, 0.62];
	return {
		paper: photograph([255, 255, 255], light),
		paint: photograph(rgbOfXyz(model(id, truth)), light),
		tint: photograph(rgbOfXyz(model(id, truth, whiteParts)), light),
	};
}

const ok = (r: ReturnType<typeof calibrate>) => {
	assert.ok(r.ok, r.ok ? "" : r.message);
	return r;
};

test("the fit recovers the masstone and the tint of a changed paint, under a tinted light", () => {
	// paints inside the sRGB screen: a color past it is clipped in a photo and no fit can match it
	const cases: [string, Fit][] = [
		["red", { a: -0.12, b: 0.2, c: 0.1, strength: 0.3 * 2.2 }],
		["ochre", { a: 0.25, b: -0.1, c: -0.15, strength: 0.2 }],
		["lake", { a: -0.2, b: 0.1, c: 0.2, strength: 0.6 }],
		["burntsienna", { a: 0.1, b: 0.2, c: -0.1, strength: 0.4 }],
		["sap", { a: -0.15, b: -0.2, c: 0.1, strength: 0.5 }],
	];
	for (const [id, truth] of cases)
		for (const parts of RATIOS) {
			for (const xyz of [model(id, truth), model(id, truth, parts)])
				for (const v of linearOfXyz(xyz))
					assert.ok(v > -0.002 && v < 1.002, `${id} is inside the screen`);
			const r = ok(calibrate(id, parts, swatches(id, truth, parts)));
			// the fit is as close as the 8-bit samples allow
			assert.ok(r.masstone.error < 1, `${id} masstone ${r.masstone.error}`);
			assert.ok(r.tint.error < 1, `${id} 1:${parts} tint ${r.tint.error}`);
			// and the fitted paint matches the true paint, not only the samples
			const bad = (want: readonly number[], got: readonly number[]) =>
				deltaE2000(labOfXyz(want as never), labOfXyz(got as never));
			assert.ok(
				bad(model(id, truth), model(id, r.fit)) < 1,
				`${id} true masstone`,
			);
			assert.ok(
				bad(model(id, truth, parts), model(id, r.fit, parts)) < 1,
				`${id} 1:${parts} true tint`,
			);
		}
});

test("a bend that is not of the fitted family is still matched in color", () => {
	// a slope across the spectrum, not three bumps
	const p = paintOf("ochre");
	const spectrum = p.spectrum.map((r, i) =>
		Math.min(0.99, Math.max(0.005, r * (0.85 + 0.008 * i))),
	);
	const solid = rgbOfXyz(seenXyz([{ spectrum, strength: 0.4, share: 1 }]));
	const tint = rgbOfXyz(
		seenXyz([
			{ spectrum, strength: 0.4, share: 0.2 },
			{ spectrum: WHITE.spectrum, strength: 1, share: 0.8 },
		]),
	);
	const r = ok(
		calibrate("ochre", 4, {
			paper: [250, 250, 250],
			paint: solid,
			tint,
		}),
	);
	assert.ok(r.masstone.error < 1, `masstone ${r.masstone.error}`);
	assert.ok(r.tint.error < 1.5, `tint ${r.tint.error}`);
	// the catalogue ochre was worse before
	assert.ok(r.masstone.errorBefore > r.masstone.error);
});

test("a fit under 200 ms for one paint", () => {
	const truth: Fit = { a: 0.2, b: -0.2, c: 0.15, strength: 0.7 };
	const samples = swatches("red", truth, 4);
	const t = performance.now();
	ok(calibrate("red", 4, samples));
	assert.ok(performance.now() - t < 200);
});

test("bad input is refused with a plain message and never throws", () => {
	const good = swatches("red", { a: 0, b: 0, c: 0, strength: 0.3 }, 4);
	const message = (r: ReturnType<typeof calibrate>) => (r.ok ? "" : r.message);
	// a paper darker than the paint
	assert.match(
		message(calibrate("red", 4, { ...good, paper: [60, 60, 60] })),
		/darker than the paint/,
	);
	// the paint and the tint swapped: the tint is darker than the paint alone
	assert.match(
		message(
			calibrate("red", 4, { ...good, paint: good.tint, tint: good.paint }),
		),
		/darker than the paint alone/,
	);
	// a paper that is too dark to read
	assert.match(
		message(calibrate("red", 4, { ...good, paper: [3, 3, 3] })),
		/too dark/,
	);
	// a paper that is very colored
	assert.match(
		message(calibrate("red", 4, { ...good, paper: [255, 128, 20] })),
		/too colored/,
	);
	// not a number
	assert.match(
		message(calibrate("red", 4, { ...good, paint: [Number.NaN, 0, 0] })),
		/no color/,
	);
	assert.match(
		message(calibrate("red", 4, { ...good, tint: [1, 2, 300] })),
		/no color/,
	);
	assert.match(
		message(calibrate("red", 4, { ...good, paper: undefined as never })),
		/no color/,
	);
	assert.match(message(calibrate("red", 0, good)), /ratio/);
	assert.match(message(calibrate("red", Number.NaN, good)), /ratio/);
	// white and an unknown paint
	assert.match(message(calibrate("white", 4, good)), /Pick a paint/);
	assert.match(message(calibrate("nope", 4, good)), /Pick a paint/);
	assert.equal(calibrate("red", 4, good).ok, true);
});

test("a flat gray set of samples does not break the fit", () => {
	const gray: Rgb = [128, 128, 128];
	const r = calibrate("red", 4, { paper: gray, paint: gray, tint: gray });
	// it either fits or says why; it never throws and never gives NaN
	if (r.ok)
		for (const n of [r.fit.a, r.fit.b, r.fit.c, r.fit.strength])
			assert.ok(Number.isFinite(n));
	else assert.ok(r.message.length > 0);
});

test("the cleaner keeps whole, known, in-range fits and drops the rest", () => {
	const fit = { a: 0.1, b: -0.2, c: 0.3, strength: 0.5 };
	assert.deepEqual(cleanFits({ red: fit }), { red: fit });
	assert.deepEqual(cleanFits(null), {});
	assert.deepEqual(cleanFits([fit]), {});
	assert.deepEqual(cleanFits("red"), {});
	// unknown ids and white are dropped
	assert.deepEqual(cleanFits({ nope: fit, white: fit, red: fit }), {
		red: fit,
	});
	// a missing, wrong-typed or out-of-range number drops that paint only
	assert.deepEqual(
		cleanFits({
			red: { a: 0, b: 0, c: 0 },
			yellow: { ...fit, a: "0.1" },
			lake: { ...fit, strength: 0 },
			phthalo: { ...fit, strength: 51 },
			ochre: { ...fit, b: 3.5 },
			black: { ...fit, c: Number.NaN },
			umber: null,
			paynes: fit,
		}),
		{ paynes: fit },
	);
	// the edges of the ranges are allowed
	const edge = { a: -3, b: 3, c: 0, strength: 0.01 };
	assert.deepEqual(cleanFits({ red: edge }), { red: edge });
});

test("a fit changes the color the mixer sees, and an empty list restores the catalogue", () => {
	const before = masstone(PAINTS.findIndex((p) => p.id === "red"));
	const labBefore = labOfMix(PAINTS.map((p) => (p.id === "red" ? 1 : 0)));
	setFits({ red: { a: 0.4, b: 0.3, c: -0.4, strength: 1 } });
	try {
		const after = masstone(PAINTS.findIndex((p) => p.id === "red"));
		assert.notDeepEqual(after, before);
		const labAfter = labOfMix(PAINTS.map((p) => (p.id === "red" ? 1 : 0)));
		assert.ok(deltaE2000(labBefore, labAfter) > 3);
	} finally {
		setFits({});
	}
	assert.deepEqual(masstone(PAINTS.findIndex((p) => p.id === "red")), before);
});

test("the fitter and the mixer use one model", () => {
	// a mix of a paint and white by `seenXyz` is the mix of the mixer for the same shares
	const shares = PAINTS.map((p) =>
		p.id === "yellow" ? 0.3 : p.id === "white" ? 0.7 : 0,
	);
	const y = paintOf("yellow");
	const viaLayers = labOfXyz(
		seenXyz([
			{ spectrum: y.spectrum, strength: y.strength, share: 0.3 },
			{ spectrum: WHITE.spectrum, strength: WHITE.strength, share: 0.7 },
		]),
	);
	assert.ok(deltaE2000(viaLayers, labOfMix(shares)) < 0.01);
});
