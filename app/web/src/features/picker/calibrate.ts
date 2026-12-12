// The calibration of one paint from a photo of swatches. The painter samples three colors: the bare
// white paper, the paint alone (a thick swatch, the masstone) and the paint mixed with white at a
// known ratio. The fit has four steps, all on the same model the mixer uses (`mix.ts`):
//   1. White balance: a gain per channel in linear light maps the paper sample to the white paint
//      of the model, and the two paint samples get the same gains.
//   2. Spectrum: the catalogue spectrum is bent by exp(a*B + b*G + c*R) (`fit.ts`); a, b and c are
//      found (Levenberg-Marquardt on CIE Lab) so the predicted masstone is the balanced sample. The
//      masstone does not depend on the strength, so these three are free of it.
//   3. Strength: a search on a log scale (0.01 to 50) so the predicted mix of paint and white at the
//      ratio is closest, by CIEDE2000, to the balanced tint sample.
//   4. Polish: a, b, c and the strength together, on both colors at once. Different bends can give
//      one masstone (metamers) and only the tint tells them apart.
// The result holds the fit and the CIEDE2000 left for both colors, or a plain message for a sample
// that cannot be used. Nothing here throws on bad input. No DOM and no React: `node --test` loads it.
import {
	BEND_MAX,
	type Fit,
	fittedSpectrum,
	STRENGTH_MAX,
	STRENGTH_MIN,
} from "./fit.ts";
import { type Layer, seenXyz } from "./mix.ts";
import { PAINTS } from "./paints.ts";
import {
	deltaE2000,
	type Lab,
	labOfXyz,
	linearOf,
	linearOfXyz,
	type Rgb,
	rgbOfXyz,
	xyzOfLinear,
} from "./spectral.ts";

/** The mixing ratios of the tint swatch: parts of white to one part of paint, by volume (1:1,
 * 1:4 and 1:9 paint to white). */
export const RATIOS = [1, 4, 9] as const;
export type Ratio = (typeof RATIOS)[number];

/** The three sampled colors, sRGB 0 to 255, as read from the photo. */
export type Samples = { paper: Rgb; paint: Rgb; tint: Rgb };

/** One fitted color seen three ways: the balanced sample, the catalogue paint ("before") and the
 * fitted paint ("after"), with the CIEDE2000 of the last two to the sample. */
export type Compare = {
	sample: Rgb;
	before: Rgb;
	after: Rgb;
	errorBefore: number;
	error: number;
};

export type Calibration =
	| {
			ok: true;
			fit: Fit;
			/** The gain of each channel in linear light that made the paper white. */
			balance: [number, number, number];
			masstone: Compare;
			tint: Compare;
	  }
	| { ok: false; message: string };

const fail = (message: string): Calibration => ({ ok: false, message });

/** Smallest channel of the paper sample (0 to 255): a darker paper gives no white balance. */
const PAPER_MIN = 8;
/** The paper may be this much darker than a paint sample before it is refused (a little noise in a
 * near white tint is fine). */
const PAPER_SLACK = 1.05;
/** The most the channel gains may differ: a paper this colored is not white paper. */
const GAIN_SPREAD = 3;

const WHITE = PAINTS.find((p) => p.id === "white") as (typeof PAINTS)[number];
/** The white paint on its own: the layer every tint is mixed with. */
const WHITE_LAYER: Layer = {
	spectrum: WHITE.spectrum,
	strength: WHITE.strength,
	share: 1,
};
/** The model's own color of the white paint, in linear light (it is the screen white). */
const WHITE_LINEAR = linearOfXyz(seenXyz([WHITE_LAYER]));

const isRgb = (c: unknown): c is Rgb =>
	Array.isArray(c) &&
	c.length === 3 &&
	c.every((x) => typeof x === "number" && x >= 0 && x <= 255);

/** The balanced linear-light XYZ of a sample. */
const balancedXyz = (c: Rgb, gain: readonly number[]): Lab =>
	xyzOfLinear([
		linearOf(c[0]) * (gain[0] as number),
		linearOf(c[1]) * (gain[1] as number),
		linearOf(c[2]) * (gain[2] as number),
	]);

/** Solves the square system `m x = v` by elimination, or null when it has no clear answer. */
function solve(m: number[][], v: number[]): number[] | null {
	const n = v.length;
	const a = m.map((row, i) => [...row, v[i] as number]);
	for (let c = 0; c < n; c++) {
		let p = c;
		for (let r = c + 1; r < n; r++)
			if (
				Math.abs((a[r] as number[])[c] as number) >
				Math.abs((a[p] as number[])[c] as number)
			)
				p = r;
		const pivot = a[p] as number[];
		if (Math.abs(pivot[c] as number) < 1e-12) return null;
		a[p] = a[c] as number[];
		a[c] = pivot;
		for (let r = c + 1; r < n; r++) {
			const row = a[r] as number[];
			const f = (row[c] as number) / (pivot[c] as number);
			for (let k = c; k <= n; k++)
				row[k] = (row[k] as number) - f * (pivot[k] as number);
		}
	}
	const x = new Array<number>(n).fill(0);
	for (let r = n - 1; r >= 0; r--) {
		const row = a[r] as number[];
		let s = row[n] as number;
		for (let k = r + 1; k < n; k++) s -= (row[k] as number) * (x[k] as number);
		x[r] = s / (row[r] as number);
	}
	return x;
}

/** Levenberg-Marquardt: the `x` in `[lo, hi]` that makes the sum of squares of `miss(x)` smallest,
 * from the start `x0`. The Jacobian is taken by finite steps. */
function levenberg(
	miss: (x: readonly number[]) => number[],
	x0: readonly number[],
	lo: readonly number[],
	hi: readonly number[],
): number[] {
	const cost = (r: readonly number[]) => r.reduce((s, v) => s + v * v, 0);
	const clamp = (x: readonly number[]) =>
		x.map((v, i) => Math.min(hi[i] as number, Math.max(lo[i] as number, v)));
	let x = clamp(x0);
	let r = miss(x);
	let c = cost(r);
	let lambda = 1e-2;
	const H = 1e-4;
	for (let it = 0; it < 80 && c > 1e-10; it++) {
		// column j of the Jacobian: how the miss moves with x[j]
		const cols = x.map((_, j) => {
			const y = [...x];
			y[j] = (y[j] as number) + H;
			return miss(y).map((v, i) => (v - (r[i] as number)) / H);
		});
		const dot = (p: number[], q: readonly number[]) =>
			p.reduce((s, v, k) => s + v * (q[k] as number), 0);
		const jtj = cols.map((ci) => cols.map((cj) => dot(ci, cj)));
		const jtr = cols.map((ci) => -dot(ci, r));
		let moved = false;
		for (let tries = 0; tries < 14 && !moved; tries++) {
			const damped = jtj.map((row, i) =>
				row.map((v, j) => (i === j ? v * (1 + lambda) + 1e-9 : v)),
			);
			const step = solve(damped, jtr);
			if (step) {
				const y = clamp(x.map((v, i) => v + (step[i] as number)));
				const ry = miss(y);
				const cy = cost(ry);
				if (Number.isFinite(cy) && cy < c) {
					const size = Math.hypot(...y.map((v, i) => v - (x[i] as number)));
					x = y;
					r = ry;
					c = cy;
					lambda = Math.max(1e-7, lambda / 3);
					moved = true;
					if (size < 1e-7) return x;
				}
			}
			if (!moved) lambda *= 4;
		}
		if (!moved) break;
	}
	return x;
}

/** The XYZ color of a paint (a spectrum and a strength) mixed with white, `share` of it paint. */
const tintOf = (
	spectrum: ArrayLike<number>,
	strength: number,
	share: number,
): Lab =>
	seenXyz([
		{ spectrum, strength, share },
		{ ...WHITE_LAYER, share: 1 - share },
	]);

/** The XYZ color of a paint alone. */
const massOf = (spectrum: ArrayLike<number>, strength: number): Lab =>
	seenXyz([{ spectrum, strength, share: 1 }]);

/** The strength whose tint at `share` is closest (CIEDE2000) to `want`: a coarse run on a log scale,
 * then a golden section inside the best cell. */
function fitStrength(
	spectrum: ArrayLike<number>,
	share: number,
	want: Lab,
): number {
	const error = (logS: number) =>
		deltaE2000(labOfXyz(tintOf(spectrum, Math.exp(logS), share)), want);
	const lo = Math.log(STRENGTH_MIN);
	const hi = Math.log(STRENGTH_MAX);
	const CELLS = 80;
	const h = (hi - lo) / CELLS;
	let best = 0;
	let bestError = Number.POSITIVE_INFINITY;
	for (let i = 0; i <= CELLS; i++) {
		const e = error(lo + i * h);
		if (e < bestError) {
			bestError = e;
			best = i;
		}
	}
	let a = Math.max(lo, lo + (best - 1) * h);
	let b = Math.min(hi, lo + (best + 1) * h);
	const phi = (Math.sqrt(5) - 1) / 2;
	let c = b - phi * (b - a);
	let d = a + phi * (b - a);
	let ec = error(c);
	let ed = error(d);
	for (let i = 0; i < 40; i++) {
		if (ec < ed) {
			b = d;
			d = c;
			ed = ec;
			c = b - phi * (b - a);
			ec = error(c);
		} else {
			a = c;
			c = d;
			ec = ed;
			d = a + phi * (b - a);
			ed = error(d);
		}
	}
	return Math.exp((a + b) / 2);
}

/** Fits one paint of the catalogue to the three samples. `whiteParts` is how many parts of white
 * were mixed with one part of the paint in the tint swatch (`RATIOS`). The catalogue paint is the
 * start, whatever fit it has now. */
export function calibrate(
	id: string,
	whiteParts: number,
	samples: Samples,
): Calibration {
	const paint = PAINTS.find((p) => p.id === id);
	if (!paint || paint.id === "white")
		return fail("Pick a paint to calibrate. White is the reference.");
	if (!Number.isFinite(whiteParts) || whiteParts <= 0)
		return fail("The mixing ratio is not a number. Pick 1:1, 1:4 or 1:9.");
	if (
		!samples ||
		!isRgb(samples.paper) ||
		!isRgb(samples.paint) ||
		!isRgb(samples.tint)
	)
		return fail("A sample has no color. Take the three samples again.");
	const { paper, paint: solid, tint } = samples;
	if (Math.min(...paper) < PAPER_MIN)
		return fail("The paper sample is too dark. Sample the bare white paper.");
	const gain = [0, 1, 2].map(
		(k) => (WHITE_LINEAR[k] as number) / linearOf(paper[k] as number),
	);
	if (Math.max(...gain) / Math.min(...gain) > GAIN_SPREAD)
		return fail(
			"The paper sample is too colored for white paper. Sample the bare paper in an even light.",
		);
	const luma = (c: Rgb) =>
		0.2126729 * linearOf(c[0]) +
		0.7151522 * linearOf(c[1]) +
		0.072175 * linearOf(c[2]);
	if (luma(paper) * PAPER_SLACK < Math.max(luma(solid), luma(tint)))
		return fail(
			"The paper sample is darker than the paint. Sample the bare paper in the same light as the paint.",
		);
	// White makes a paint lighter, so a tint darker than the paint alone is two swapped samples.
	if (luma(tint) < luma(solid))
		return fail(
			"The paint + white sample is darker than the paint alone. Take each sample from its own swatch.",
		);

	const massXyz = balancedXyz(solid, gain);
	const tintXyz = balancedXyz(tint, gain);
	const wantMass = labOfXyz(massXyz);
	const wantTint = labOfXyz(tintXyz);
	const share = 1 / (1 + whiteParts);
	const bend = (x: readonly number[]) =>
		fittedSpectrum(paint.spectrum, {
			a: x[0] as number,
			b: x[1] as number,
			c: x[2] as number,
		});
	const diff = (xyz: Lab, want: Lab) => {
		const l = labOfXyz(xyz);
		return [l[0] - want[0], l[1] - want[1], l[2] - want[2]];
	};

	// 2. the bend from the masstone (its strength does not matter, 1 stands in)
	const bends = levenberg(
		(x) => diff(massOf(bend(x), 1), wantMass),
		[0, 0, 0],
		[-BEND_MAX, -BEND_MAX, -BEND_MAX],
		[BEND_MAX, BEND_MAX, BEND_MAX],
	);
	// 3. the strength from the tint
	const strength0 = fitStrength(bend(bends), share, wantTint);
	// 4. all four together, on both colors
	const [a, b, c, logS] = levenberg(
		(x) => [
			...diff(massOf(bend(x), 1), wantMass),
			...diff(tintOf(bend(x), Math.exp(x[3] as number), share), wantTint),
		],
		[...bends, Math.log(strength0)],
		[-BEND_MAX, -BEND_MAX, -BEND_MAX, Math.log(STRENGTH_MIN)],
		[BEND_MAX, BEND_MAX, BEND_MAX, Math.log(STRENGTH_MAX)],
	) as [number, number, number, number];
	const strength = Math.exp(logS);
	if (![a, b, c, strength].every(Number.isFinite))
		return fail("The fit did not settle. Take the three samples again.");
	const fit: Fit = { a, b, c, strength };
	const spectrum = fittedSpectrum(paint.spectrum, fit);

	const compare = (
		sample: Lab,
		rgb: Rgb,
		before: Lab,
		after: Lab,
	): Compare => ({
		sample: rgb,
		before: rgbOfXyz(before),
		after: rgbOfXyz(after),
		errorBefore: deltaE2000(labOfXyz(before), sample),
		error: deltaE2000(labOfXyz(after), sample),
	});
	return {
		ok: true,
		fit,
		balance: [gain[0] as number, gain[1] as number, gain[2] as number],
		masstone: compare(
			wantMass,
			rgbOfXyz(massXyz),
			massOf(paint.spectrum, paint.strength),
			massOf(spectrum, strength),
		),
		tint: compare(
			wantTint,
			rgbOfXyz(tintXyz),
			tintOf(paint.spectrum, paint.strength, share),
			tintOf(spectrum, strength, share),
		),
	};
}
