// What a calibration of one paint is: three numbers that bend its spectrum and one tinting strength.
// The spectrum of the catalogue (`paints.ts`) is multiplied by exp(a*B + b*G + c*R) at each band,
// where B, G and R are three smooth bumps (blue, green, red). So a fit keeps the shape of the pigment
// and moves its color a little. The strength replaces the guessed one of the catalogue. This file
// is pure (no DOM, no React): the mixer applies a fit (`mix.ts`), the fitter makes one (`calibrate.ts`)
// and the saved list is cleaned here (`cleanFits`). White is never fitted: it is the reference that
// the white balance of a calibration maps the paper to.
import { PAINTS, type PaintId } from "./paints.ts";
import { BANDS } from "./spectral.ts";

export type Fit = {
	/** The blue, green and red bend of the spectrum, in ln units (0 leaves it as it is). */
	a: number;
	b: number;
	c: number;
	/** The tinting strength: scattering next to titanium white (1). */
	strength: number;
};

/** The fits by paint id. A paint that is not here has the catalogue spectrum and strength. */
export type Fits = Readonly<Record<PaintId, Fit>>;

/** The most a bend may be (ln units: 3 is a factor of 20) and the range of the strength. */
export const BEND_MAX = 3;
export const STRENGTH_MIN = 0.01;
export const STRENGTH_MAX = 50;

/** The three bumps: where each is centered and how wide it is (nm). */
const CENTERS = [450, 540, 630] as const;
const WIDTH = 35;

/** The value of each bump at each band, blue then green then red. */
const BUMPS: readonly (readonly number[])[] = CENTERS.map((c) =>
	BANDS.map((l) => Math.exp(-0.5 * ((l - c) / WIDTH) ** 2)),
);

/** The factor of a bend at each band: exp(a*B + b*G + c*R). */
export function bend(a: number, b: number, c: number): number[] {
	const [bl, gr, re] = BUMPS as [
		readonly number[],
		readonly number[],
		readonly number[],
	];
	return BANDS.map((_, i) =>
		Math.exp(
			a * (bl[i] as number) + b * (gr[i] as number) + c * (re[i] as number),
		),
	);
}

/** The spectrum of a paint with a fit: bent, and kept inside the range the catalogue allows. */
export function fittedSpectrum(
	base: ArrayLike<number>,
	f: Pick<Fit, "a" | "b" | "c">,
): number[] {
	const k = bend(f.a, f.b, f.c);
	return BANDS.map((_, i) =>
		Math.min(0.99, Math.max(0.005, (base[i] as number) * (k[i] as number))),
	);
}

const inRange = (x: unknown, lo: number, hi: number): x is number =>
	typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;

/** A saved or given list of fits, cleaned: only objects, only known paints (not white), only whole
 * entries with every number in range. A bad entry is dropped, so that paint keeps the catalogue. */
export function cleanFits(raw: unknown): Fits {
	const out: Record<PaintId, Fit> = {};
	if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return out;
	const src = raw as Record<string, unknown>;
	for (const paint of PAINTS) {
		if (paint.id === "white" || !Object.hasOwn(src, paint.id)) continue;
		const e = src[paint.id];
		if (typeof e !== "object" || e === null) continue;
		const { a, b, c, strength } = e as Record<string, unknown>;
		if (
			inRange(a, -BEND_MAX, BEND_MAX) &&
			inRange(b, -BEND_MAX, BEND_MAX) &&
			inRange(c, -BEND_MAX, BEND_MAX) &&
			inRange(strength, STRENGTH_MIN, STRENGTH_MAX)
		)
			out[paint.id] = { a, b, c, strength };
	}
	return out;
}
