// The paint recipe of a color: how much of each paint the painter owns to mix to match it. The
// prediction is spectral. Each paint is a spectrum and a tinting strength (`paints.ts`); a mix adds
// the absorption K and the scattering S of the paints by share, finds the light the layer gives
// back with the Kubelka-Munk law, adds the surface (Saunderson), and turns that spectrum into a
// screen color under daylight D65 (`spectral.ts`). The search then looks for the shares whose color
// is closest to the wanted one by CIEDE2000, and prefers fewer paints: a recipe has at most
// `MAX_PAINTS` paints, and every paint in it must earn its place (`PER_PAINT`), so one tube that is
// close (a yellow ochre for a tan) beats a mix of three.
// The search uses only the paints of the choice it is given ("My paints", `paintbox.ts`); white and
// black are always in it. Skin is the one special case: it is mixed without black first (black
// turns skin gray), and a skin string gives a warm, a same and a cool mix of one lightness.
// A paint may carry a calibration (`fit.ts`, made from a photo of swatches by `calibrate.ts`): its
// spectrum is bent and its strength replaced. `setFits` applies a list of them; every search reads
// the paints through that, so a recipe always uses the fitted paints.
// One color goes in and one recipe comes out; no photo data lives here.
import { type Fits, fittedSpectrum } from "./fit.ts";
import { PAINTS, type PaintId } from "./paints.ts";
import {
	BANDS,
	D65_WHITE,
	deltaE2000,
	ksOf,
	kubelkaMunk,
	type Lab,
	labOfRgb,
	labOfXyz,
	type Rgb,
	rgbOfXyz,
	surface,
	xyzOf,
} from "./spectral.ts";

export type { PaintId };
export { PAINTS, type Rgb };

export type Mix = {
	/** The share of each paint of the catalogue (same order as PAINTS), 0 to 1, adding up to 1. A
	 * paint that is not in the choice has 0. */
	weights: number[];
	/** The same shares as small whole numbers, for a brush: 6, 2, 1, 0, 0, 0. A paint that is only a
	 * touch (a share too small for a whole part) has 0 here and a share above 0. */
	parts: number[];
	/** The color the recipe makes, sRGB. */
	result: Rgb;
	/** CIEDE2000 between the wanted color and the result. Under 1 cannot be seen; under 3 is a
	 * match for the eye in a side-by-side look. */
	error: number;
	/** The wanted color is skin-like, so it was mixed without black first when that matches closely. */
	skin: boolean;
};

/** The most paints one recipe may use: more is hard to mix by hand and to repeat. */
export const MAX_PAINTS = 3;
/** Skin is the exception: a painter mixes it from white, a red, a yellow and a touch of blue, and
 * black turns it gray, so a skin recipe may use a fourth paint when it earns it. */
export const SKIN_MAX_PAINTS = 4;
/** The cost of using one more paint, in CIEDE2000 units. A paint is worth adding only when the
 * match gets better by more than this (1 is a just visible difference), so simple recipes win. */
const PER_PAINT = 1;
/** The first search puts one paint alone, two in steps of 1/PAIR and three in steps of 1/TRIPLE; the
 * best few are then refined. */
const PAIR = 10;
const TRIPLE = 6;
/** How many starts the first search keeps by color error, and by cost. */
const KEEP = 4;
/** How many of the grid are looked at with the exact color difference, by a quick distance first. */
const CANDIDATES = 30;
/** A share above this counts as a paint in use. */
const USED = 1e-4;
/** The refine steps, coarse to fine. Strong colorants (black, phthalo) matter in shares of a tenth
 * of a percent. */
const STEPS = [1 / 20, 1 / 40, 1 / 80, 1 / 160, 1 / 320, 1 / 640, 1 / 1280];

const N = BANDS.length;
const P = PAINTS.length;
const WHITE = 0;
const BLACK = PAINTS.findIndex((p) => p.id === "black");
const INDEX = new Map(PAINTS.map((p, i) => [p.id, i]));

/** The starting set: the first six paints of the catalogue. */
export const STARTER: readonly PaintId[] = PAINTS.slice(0, 6).map((p) => p.id);

/** The absorption K of each paint at each band, from its inside reflectance and its strength. It is
 * laid out band by band (`K[b * P + i]`), so the sum over the paints of a band reads one run. */
let K = new Float64Array(N * P);
/** The scattering S of each paint: its strength, the same at every band. */
let S: number[] = [];

/** Fills K and S from the catalogue and the fits. */
function build(fits: Fits) {
	const spectra = PAINTS.map((p) => {
		const f = fits[p.id];
		return f ? fittedSpectrum(p.spectrum, f) : p.spectrum;
	});
	S = PAINTS.map((p) => fits[p.id]?.strength ?? p.strength);
	K = Float64Array.from(
		{ length: N * P },
		(_, n) =>
			ksOf((spectra[n % P] as readonly number[])[Math.floor(n / P)] as number) *
			(S[n % P] as number),
	);
}
build({});

/** Uses these calibrations of paints (`fit.ts`) from now on; `{}` is the catalogue as it is. The
 * answers kept for the last colors and the first-search grids are dropped. White is never fitted:
 * it is the reference of the screen white. */
export function setFits(fits: Fits) {
	build(fits);
	grids.clear();
	mixes.map.clear();
	strings.map.clear();
}

/** One layer of a mix for `seenXyz`: a spectrum (the inside reflectance), a strength and a share. */
export type Layer = {
	spectrum: ArrayLike<number>;
	strength: number;
	share: number;
};

/** The color, as CIE XYZ judged against the white paint, of any mix of layers: the same law as the
 * search uses (K and S add by share, Kubelka-Munk, then the surface), but with spectra and
 * strengths given, not read from the catalogue. The fitter uses it to try a bent spectrum. */
export function seenXyz(layers: readonly Layer[]): Lab {
	let s = 0;
	for (const l of layers) s += l.share * l.strength;
	const r = new Float64Array(N);
	for (let b = 0; b < N; b++) {
		let k = 0;
		for (const l of layers)
			k += l.share * ksOf(l.spectrum[b] as number) * l.strength;
		r[b] = surface(kubelkaMunk(k, s));
	}
	const xyz = xyzOf(r);
	return [
		xyz[0] * (FACTOR[0] as number),
		xyz[1] * (FACTOR[1] as number),
		xyz[2] * (FACTOR[2] as number),
	];
}

const spectrumBuf = new Float64Array(N);
const inMix = new Int8Array(P);

/** The spectrum, seen from outside, of a mix with these shares. The search calls this thousands
 * of times, so it sums only the paints in the mix, and S once for all bands. */
function spectrumOf(w: readonly number[]): Float64Array {
	let n = 0;
	let s = 0;
	for (let i = 0; i < P; i++) {
		const wi = w[i] as number;
		if (wi === 0) continue;
		inMix[n++] = i;
		s += wi * (S[i] as number);
	}
	for (let b = 0; b < N; b++) {
		let k = 0;
		for (let a = 0; a < n; a++) {
			const i = inMix[a] as number;
			k += (w[i] as number) * (K[b * P + i] as number);
		}
		spectrumBuf[b] = surface(kubelkaMunk(k, s));
	}
	return spectrumBuf;
}

/** What the eye sees is judged against the white of the table: the white paint on its own is the
 * brightest white, so it becomes the white of the screen (255, 255, 255). A photo has no fixed
 * exposure, so only this relative reading makes sense. */
const FACTOR = (() => {
	const white = xyzOf(spectrumOf(PAINTS.map((_, i) => (i === WHITE ? 1 : 0))));
	return [0, 1, 2].map((k) => (D65_WHITE[k] as number) / (white[k] as number));
})();

const seen = (w: readonly number[]): Lab => {
	const xyz = xyzOf(spectrumOf(w));
	return [
		xyz[0] * (FACTOR[0] as number),
		xyz[1] * (FACTOR[1] as number),
		xyz[2] * (FACTOR[2] as number),
	];
};

/** The CIE L*a*b* color of a recipe. */
export const labOfMix = (w: readonly number[]): Lab => labOfXyz(seen(w));

/** The screen color of a recipe. */
export const rgbOfMix = (w: readonly number[]): Rgb => rgbOfXyz(seen(w));

/** The color a paint has on its own, for its dot on the card. */
export function masstone(i: number): Rgb {
	const only = Array.from({ length: P }, (_, j) => (j === i ? 1 : 0));
	return rgbOfMix(only);
}

/** The recipe in words: whole parts first, then a touch of any strong paint too small for a part.
 * It is never empty; a recipe with no words (it cannot happen, the parts always hold one) says
 * "white". */
export function recipeWords(mix: Mix): string {
	const name = (i: number) =>
		(PAINTS[i] as (typeof PAINTS)[number]).name.toLowerCase();
	const parts = mix.parts.flatMap((n, i) => (n > 0 ? [`${n} ${name(i)}`] : []));
	const touches = mix.parts.flatMap((n, i) =>
		n === 0 && (mix.weights[i] as number) >= 0.0003
			? [`a touch of ${name(i)}`]
			: [],
	);
	const words = [...parts, ...touches].join(", ");
	return words || "white";
}

/** The paints a search may use: the choice of the painter turned into catalogue places. */
type Pick = {
	/** The places of the paints, sorted; a name for the caches. */
	key: string;
	idx: number[];
	/** One flag per catalogue place. */
	allowed: boolean[];
};

const picks = new WeakMap<readonly PaintId[], Pick>();

/** The choice as a `Pick`: unknown ids are dropped, white and black are always in. */
function pickOf(ids: readonly PaintId[]): Pick {
	const known = picks.get(ids);
	if (known) return known;
	const set = new Set<number>([WHITE, BLACK]);
	for (const id of ids) {
		const i = INDEX.get(id);
		if (i !== undefined) set.add(i);
	}
	const idx = [...set].sort((a, b) => a - b);
	const allowed = PAINTS.map((_, i) => set.has(i));
	const made = { key: idx.join(","), idx, allowed };
	picks.set(ids, made);
	return made;
}

const paintsIn = (w: readonly number[]) => w.filter((x) => x > USED).length;

/** One recipe of the first search with the color it makes. */
type Cell = { w: number[]; lab: Lab; paints: number };

/** The recipes of the first search for a choice: each paint alone, each pair in steps of 1/PAIR and
 * each triple in steps of 1/TRIPLE. They do not depend on the wanted color, so each choice makes
 * them once and every search shares them (the last few choices are kept). */
const grids = new Map<string, Cell[]>();
const GRIDS_KEPT = 4;
function gridOf(pick: Pick): Cell[] {
	const hit = grids.get(pick.key);
	if (hit) return hit;
	const made: Cell[] = [];
	const add = (places: number[], shares: number[]) => {
		const w = new Array<number>(P).fill(0);
		places.forEach((i, k) => {
			w[i] = shares[k] as number;
		});
		made.push({ w, lab: labOfMix(w), paints: places.length });
	};
	const { idx } = pick;
	for (let a = 0; a < idx.length; a++) {
		const ia = idx[a] as number;
		add([ia], [1]);
		for (let b = a + 1; b < idx.length; b++) {
			const ib = idx[b] as number;
			for (let k = 1; k < PAIR; k++) add([ia, ib], [k / PAIR, 1 - k / PAIR]);
			for (let c = b + 1; c < idx.length; c++) {
				const ic = idx[c] as number;
				for (let x = 1; x < TRIPLE - 1; x++)
					for (let y = 1; x + y < TRIPLE; y++)
						add(
							[ia, ib, ic],
							[x / TRIPLE, y / TRIPLE, (TRIPLE - x - y) / TRIPLE],
						);
			}
		}
	}
	if (grids.size >= GRIDS_KEPT)
		grids.delete(grids.keys().next().value as string);
	grids.set(pick.key, made);
	return made;
}

/** How far a recipe is from the wanted color. */
type Distance = (w: readonly number[]) => number;
const errorTo =
	(want: Lab): Distance =>
	(w) =>
		deltaE2000(labOfMix(w), want);
/** The error plus the cost of the paints in use. */
const costOf = (error: Distance, w: readonly number[]) =>
	error(w) + PER_PAINT * paintsIn(w);

/** Moves a small share from one paint to an allowed paint while the cost falls (the error plus
 * `PER_PAINT` for each paint in use), in finer steps. So a paint joins a recipe only when it earns
 * its place: the paints of the start are kept or dropped, and a new one is not added for a speck.
 * A move never makes a recipe of more than `max` paints. */
function refine(
	start: readonly number[],
	allowed: readonly boolean[],
	error: Distance,
	max: number,
): number[] {
	const w = [...start];
	let used = paintsIn(w);
	let cost = error(w) + PER_PAINT * used;
	for (const step of STEPS) {
		for (let round = 0; round < 100; round++) {
			let moved = false;
			for (let i = 0; i < P; i++) {
				if ((w[i] as number) < step - 1e-9) continue;
				for (let j = 0; j < P; j++) {
					if (i === j || !allowed[j]) continue;
					const from = w[i] as number;
					const to = w[j] as number;
					const amount = Math.min(step, from);
					const empties = from - amount <= USED;
					const adds = to <= USED;
					if (adds && !empties && used >= max) continue;
					const after = used + (adds ? 1 : 0) - (empties ? 1 : 0);
					const give = empties ? from : amount;
					w[i] = from - give;
					w[j] = to + give;
					const k = error(w) + PER_PAINT * after;
					if (k < cost - 1e-6) {
						cost = k;
						used = after;
						moved = true;
					} else {
						w[i] = from;
						w[j] = to;
					}
					if ((w[i] as number) < step - 1e-9) break;
				}
			}
			if (!moved) break;
		}
	}
	return w;
}

type Start = { w: number[]; e: number; c: number };

/** Puts `item` in a list that holds the `n` smallest by `key`, sorted. */
function keepSmallest<T>(list: T[], item: T, key: (x: T) => number, n: number) {
	const k = key(item);
	if (list.length >= n && k >= key(list[list.length - 1] as T)) return;
	let at = list.length;
	while (at > 0 && key(list[at - 1] as T) > k) at--;
	list.splice(at, 0, item);
	if (list.length > n) list.pop();
}

/** The few best recipes of the grid by color error, and the few by cost, so a simple recipe is a
 * start too (a gray starts as white and black). A quick distance picks the candidates and the exact
 * difference ranks them, so a long list of paints stays fast. With `noBlack` the black is left out. */
function starts(want: Lab, pick: Pick, noBlack: boolean): Start[] {
	type Near = { cell: Cell; d: number };
	const byDistance: Near[] = [];
	const byCost: Near[] = [];
	for (const cell of gridOf(pick)) {
		if (noBlack && (cell.w[BLACK] as number) > 0) continue;
		const d = Math.hypot(
			cell.lab[0] - want[0],
			cell.lab[1] - want[1],
			cell.lab[2] - want[2],
		);
		const near = { cell, d };
		keepSmallest(byDistance, near, (x) => x.d, CANDIDATES);
		keepSmallest(
			byCost,
			near,
			(x) => x.d + PER_PAINT * x.cell.paints,
			CANDIDATES,
		);
	}
	const seenCells = new Set<Cell>();
	const all: Start[] = [];
	for (const { cell } of [...byDistance, ...byCost]) {
		if (seenCells.has(cell)) continue;
		seenCells.add(cell);
		const e = deltaE2000(cell.lab, want);
		all.push({ w: cell.w, e, c: e + PER_PAINT * cell.paints });
	}
	const best = (by: "e" | "c") =>
		[...all].sort((x, y) => x[by] - y[by]).slice(0, KEEP);
	const byError = best("e");
	return [...byError, ...best("c").filter((x) => !byError.includes(x))];
}

/** Polishes a start with the allowed paints, then takes paints away while a simpler recipe costs
 * less than the color it loses. Gives the recipe and its cost. */
function polish(
	start: readonly number[],
	allowedAtStart: readonly boolean[],
	error: Distance,
	max: number,
): { w: number[]; cost: number } {
	const allowed = [...allowedAtStart];
	let w = refine(start, allowed, error, max);
	let cost = costOf(error, w);
	for (;;) {
		// try each paint in use, smallest share first, as the one to leave out
		const order = w
			.map((x, i) => [x, i] as const)
			.filter(([x]) => x > USED)
			.sort((a, b) => a[0] - b[0]);
		if (order.length <= 1) break;
		let next: { w: number[]; cost: number } | null = null;
		for (const [, i] of order) {
			const rest = allowed.map((a, j) => a && j !== i);
			const moved = [...w];
			const give = moved[i] as number;
			moved[i] = 0;
			// the share goes to the largest remaining paint, then the search settles it
			let big = -1;
			for (let j = 0; j < P; j++)
				if (
					rest[j] &&
					(big < 0 || (moved[j] as number) > (moved[big] as number))
				)
					big = j;
			moved[big] = (moved[big] as number) + give;
			const cut = refine(moved, rest, error, max);
			const c = costOf(error, cut);
			if (c < cost - 1e-6) {
				next = { w: cut, cost: c };
				for (let j = 0; j < P; j++) allowed[j] = rest[j] as boolean;
				break;
			}
		}
		if (!next) break;
		({ w, cost } = next);
	}
	return { w, cost };
}

/** The search itself: the best recipe for a color with the paints of `pick` (and no black when
 * `noBlack`). The wanted color is a Lab color, so one outside the screen (a shifted skin tone) is
 * not clipped first. */
function search(want: Lab, pick: Pick, noBlack: boolean, skin: boolean): Mix {
	const error = errorTo(want);
	const allowed = pick.allowed.map((a, i) => a && !(noBlack && i === BLACK));
	let best: number[] = PAINTS.map((_, i) => (i === WHITE ? 1 : 0));
	let bestCost = Number.POSITIVE_INFINITY;
	for (const start of starts(want, pick, noBlack)) {
		const { w, cost } = polish(
			start.w,
			allowed,
			error,
			skin ? SKIN_MAX_PAINTS : MAX_PAINTS,
		);
		if (cost < bestCost) {
			bestCost = cost;
			best = w;
		}
	}
	return {
		weights: best,
		parts: toParts(best),
		result: rgbOfMix(best),
		error: error(best),
		skin,
	};
}

/** The shares as the smallest whole numbers that are close enough: 55%, 18%, 9% is 6, 2, 1. A
 * recipe that all numbers share a factor of is cut down (6 and 3 is 2 and 1; one paint alone is 1). */
function toParts(w: readonly number[]): number[] {
	const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
	const cut = (parts: number[]) => {
		const g = parts.reduce(gcd, 0);
		return g > 1 ? parts.map((n) => n / g) : parts;
	};
	for (let total = 3; total <= 12; total++) {
		const parts = w.map((x) => Math.round(x * total));
		if (parts.every((n, i) => Math.abs(n / total - (w[i] as number)) < 0.045))
			return cut(parts);
	}
	return cut(w.map((x) => Math.round(x * 12)));
}

/** A skin recipe is good enough without black when it is a close match to the eye. */
const SKIN_CLOSE = 3;

/** The skin window in CIE L*, chroma and hue (degrees): a warm hue (red to yellow-orange), a soft
 * chroma, not near white or black. It holds pale to very dark skin and the flush of a cheek. Teachers
 * mix such colors from the chromatic paints, because black turns skin gray and muddy. The ends are
 * wide on purpose: a color that falls in the window is tried without black first, and black still
 * comes in when that match is not close, so a window that is a little too wide costs nothing. */
export const SKIN = {
	lightness: [12, 97],
	chroma: [8, 50],
	hue: [15, 85],
} as const;

const within = (x: number, [lo, hi]: readonly [number, number]) =>
	x >= lo && x <= hi;

/** Is this a skin-like color? */
export function isSkin([l, a, b]: Lab): boolean {
	const hue = (Math.atan2(b, a) * 180) / Math.PI;
	return (
		within(l, SKIN.lightness) &&
		within(Math.hypot(a, b), SKIN.chroma) &&
		within(hue, SKIN.hue)
	);
}

/** The best recipe of a skin color: without black, and black only when that does not match
 * closely and black matches clearly better. */
function searchSkin(want: Lab, pick: Pick): Mix {
	const clean = search(want, pick, true, true);
	if (clean.error < SKIN_CLOSE) return clean;
	const full = search(want, pick, false, true);
	return clean.error <= full.error + 1 ? clean : full;
}

/** A small memory for answers: the same color gives the same answer, and a mouse that moves over
 * a flat area asks for it again and again. The key is the color as one number. A new choice of
 * paints empties it. */
const CACHE_MAX = 400;
const keyOf = (rgb: Rgb) => rgb[0] * 65536 + rgb[1] * 256 + rgb[2];
type Memory<T> = { pick: string; map: Map<number, T> };
function remember<T>(
	memory: Memory<T>,
	pick: Pick,
	rgb: Rgb,
	make: () => T,
): T {
	if (memory.pick !== pick.key) {
		memory.pick = pick.key;
		memory.map.clear();
	}
	const key = keyOf(rgb);
	const hit = memory.map.get(key);
	if (hit) return hit;
	const made = make();
	if (memory.map.size >= CACHE_MAX) memory.map.clear();
	memory.map.set(key, made);
	return made;
}

const mixes: Memory<Mix> = { pick: "", map: new Map() };
const strings: Memory<SkinString> = { pick: "", map: new Map() };

/** The best recipe for a color from the paints in `paints` (the starting six when none are given;
 * white and black are always in). The same color gives the same answer. A skin-like color is mixed
 * without black first, and black comes in only when the match is not close without it. */
export function mixFor(rgb: Rgb, paints: readonly PaintId[] = STARTER): Mix {
	const pick = pickOf(paints);
	return remember(mixes, pick, rgb, () => {
		const want = labOfRgb(rgb);
		return isSkin(want)
			? searchSkin(want, pick)
			: search(want, pick, false, false);
	});
}

export type SkinString = { warm: Mix; cool: Mix };

/** Two mixes of one skin tone with the same lightness: a warmer and a cooler one. A painter keeps
 * them on the palette and places them where the light turns. Neither holds black. The shifted
 * colors are searched as they are, so a tone near the edge of the screen keeps its full shift and
 * its lightness. */
export function skinString(
	rgb: Rgb,
	paints: readonly PaintId[] = STARTER,
): SkinString {
	const pick = pickOf(paints);
	return remember(strings, pick, rgb, () => {
		const [l, a, b] = labOfRgb(rgb);
		const row = (da: number, db: number) =>
			search([l, a + da, b + db], pick, true, true);
		return { warm: row(3, 4), cool: row(-3, -5) };
	});
}
