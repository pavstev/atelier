// The paint catalogue: the tubes a painter may own (the "My paints" menu, `paintbox.ts`). Each paint
// is two things: the color it has on its own (a spectrum, how much light it gives back at each
// wavelength) and its tinting strength (how fast it takes over a mix, as scattering S next to
// white, which is 1). With those two, Kubelka-Munk (`spectral.ts`) predicts any mix.
//
// These spectra are typical shapes of the pigment class, not measurements of your tubes: no open
// measured acrylic data may be bundled (see docs/research). The shapes follow what is known of each
// pigment: cadmium and azo yellows and reds have a sharp edge (the paint passes the light above
// it), earths rise slowly, ultramarine reflects blue and some deep red, phthalo blue is a narrow
// blue peak, carbon black is flat and dark. To fit your own tubes, change a spectrum or a
// `strength` below.
import { BANDS } from "./spectral.ts";

export type PaintId = string;

/** The menu groups of the catalogue, in the order the menu shows them. */
export const FAMILIES = [
	"White and black",
	"Yellows",
	"Oranges and reds",
	"Earths",
	"Purples",
	"Blues",
	"Greens",
	"Grays",
] as const;
export type Family = (typeof FAMILIES)[number];

export type Paint = {
	id: PaintId;
	name: string;
	family: Family;
	/** The pigment this model stands for. */
	pigment: string;
	/** Reflectance inside the paint layer, 0 to 1, at each band of `BANDS`. */
	spectrum: readonly number[];
	/** Scattering next to titanium white (1). The stronger a colorant, the less of it a mix needs. */
	strength: number;
};

/** A step from 0 to 1 at `edge` nm, `width` nm wide. */
const step = (l: number, edge: number, width: number) =>
	1 / (1 + Math.exp(-(l - edge) / width));
/** A bump of height 1 at `center` nm, `width` nm wide. */
const bump = (l: number, center: number, width: number) =>
	Math.exp(-0.5 * ((l - center) / width) ** 2);

const spectrum = (f: (l: number) => number) =>
	BANDS.map((l) => Math.min(0.99, Math.max(0.005, f(l))));

/** The catalogue. The first six are the starting set (`DEFAULT_PAINTS` in `paintbox.ts`), in this
 * order: the place of a paint here is its place in every `weights` and `parts` list of a mix. White
 * is first and black is the sixth; the mixer needs both. */
export const PAINTS: readonly Paint[] = [
	{
		id: "white",
		family: "White and black",
		name: "White",
		pigment: "titanium white (PW6)",
		// rutile takes up the violet end a little
		spectrum: spectrum((l) => 0.965 * (1 - 0.3 * (1 - step(l, 412, 8)))),
		strength: 1,
	},
	{
		id: "yellow",
		family: "Yellows",
		name: "Yellow",
		pigment: "yellow medium (cadmium or azo, PY35 or PY74)",
		spectrum: spectrum((l) => 0.035 + 0.855 * step(l, 510, 11)),
		strength: 0.45,
	},
	{
		id: "red",
		family: "Oranges and reds",
		name: "Red",
		pigment: "permanent red (naphthol or pyrrole, PR112 to PR254)",
		spectrum: spectrum((l) => 0.03 + 0.77 * step(l, 598, 9)),
		strength: 0.3,
	},
	{
		id: "lake",
		family: "Blues",
		name: "Lake blue",
		pigment: "ultramarine-like blue (PB29)",
		spectrum: spectrum(
			(l) => 0.03 + 0.22 * bump(l, 450, 42) + 0.17 * step(l, 655, 18),
		),
		strength: 0.18,
	},
	{
		id: "phthalo",
		family: "Blues",
		name: "Phthalo blue",
		pigment: "phthalocyanine blue (PB15)",
		spectrum: spectrum((l) => 0.025 + 0.21 * bump(l, 478, 38)),
		strength: 0.4,
	},
	{
		id: "black",
		family: "White and black",
		name: "Black",
		pigment: "carbon black (PBk7)",
		spectrum: spectrum(() => 0.03),
		strength: 0.25,
	},
	{
		id: "lemon",
		family: "Yellows",
		name: "Lemon yellow",
		pigment: "lemon yellow (PY3 or PY175), a green-leaning yellow",
		spectrum: spectrum((l) => 0.035 + 0.855 * step(l, 497, 10)),
		strength: 0.42,
	},
	{
		id: "naples",
		family: "Yellows",
		name: "Naples yellow",
		pigment:
			"Naples yellow hue (white with PY53 or PY42): a pale, opaque cream",
		spectrum: spectrum((l) => 0.1 + 0.7 * step(l, 525, 18)),
		strength: 0.7,
	},
	{
		id: "ochre",
		family: "Yellows",
		name: "Yellow ochre",
		pigment: "yellow ochre (iron oxide, PY43): a soft, weak, earthy yellow",
		spectrum: spectrum((l) => 0.045 + 0.5 * step(l, 555, 28)),
		strength: 0.14,
	},
	{
		id: "orange",
		family: "Oranges and reds",
		name: "Orange",
		pigment: "cadmium or pyrrole orange (PO20, PO73)",
		spectrum: spectrum((l) => 0.03 + 0.82 * step(l, 565, 9)),
		strength: 0.36,
	},
	{
		id: "crimson",
		family: "Oranges and reds",
		name: "Crimson",
		pigment: "alizarin or quinacridone crimson (PR83, PV19): a deep cool red",
		spectrum: spectrum(
			(l) => 0.025 + 0.5 * step(l, 612, 12) + 0.07 * bump(l, 415, 30),
		),
		strength: 0.16,
	},
	{
		id: "magenta",
		family: "Oranges and reds",
		name: "Magenta",
		pigment: "quinacridone magenta (PR122): a clean pink-red",
		spectrum: spectrum(
			(l) => 0.03 + 0.62 * step(l, 585, 14) + 0.2 * (1 - step(l, 470, 25)),
		),
		strength: 0.26,
	},
	{
		id: "rawsienna",
		family: "Earths",
		name: "Raw sienna",
		pigment: "raw sienna (PBr7): a golden brown earth",
		spectrum: spectrum((l) => 0.04 + 0.4 * step(l, 578, 30)),
		strength: 0.16,
	},
	{
		id: "burntsienna",
		family: "Earths",
		name: "Burnt sienna",
		pigment: "burnt sienna (PR101): a red-brown earth",
		spectrum: spectrum((l) => 0.03 + 0.46 * step(l, 608, 22)),
		strength: 0.22,
	},
	{
		id: "indian",
		family: "Earths",
		name: "Indian red",
		pigment: "Indian or Venetian red (PR101): an opaque brick red",
		spectrum: spectrum((l) => 0.03 + 0.5 * step(l, 618, 14)),
		strength: 0.3,
	},
	{
		id: "rawumber",
		family: "Earths",
		name: "Raw umber",
		pigment: "raw umber (PBr7): a cool, dark olive brown",
		spectrum: spectrum((l) => 0.032 + 0.14 * step(l, 590, 60)),
		strength: 0.25,
	},
	{
		id: "burntumber",
		family: "Earths",
		name: "Burnt umber",
		pigment: "burnt umber (PBr7): a deep warm brown",
		spectrum: spectrum((l) => 0.03 + 0.13 * step(l, 612, 40)),
		strength: 0.3,
	},
	{
		id: "buff",
		family: "Earths",
		name: "Unbleached titanium",
		pigment: "unbleached titanium (PW6 with PBr7): a warm off-white",
		spectrum: spectrum((l) => 0.06 + 0.7 * step(l, 545, 22)),
		strength: 0.75,
	},
	{
		id: "violet",
		family: "Purples",
		name: "Dioxazine purple",
		pigment: "dioxazine violet (PV23): a very strong, dark purple",
		spectrum: spectrum(
			(l) => 0.018 + 0.1 * bump(l, 440, 28) + 0.1 * step(l, 645, 25),
		),
		strength: 0.5,
	},
	{
		id: "cobalt",
		family: "Blues",
		name: "Cobalt blue",
		pigment: "cobalt blue (PB28): a clean mid blue",
		spectrum: spectrum(
			(l) => 0.03 + 0.5 * bump(l, 470, 35) + 0.08 * step(l, 680, 15),
		),
		strength: 0.12,
	},
	{
		id: "cerulean",
		family: "Blues",
		name: "Cerulean blue",
		pigment: "cerulean blue (PB35 or PB36): a pale, greenish sky blue",
		spectrum: spectrum((l) => 0.04 + 0.45 * bump(l, 490, 35)),
		strength: 0.1,
	},
	{
		id: "turquoise",
		family: "Blues",
		name: "Turquoise",
		pigment: "phthalo turquoise (PB16, or PB15:3 with PG7)",
		spectrum: spectrum((l) => 0.03 + 0.35 * bump(l, 505, 30)),
		strength: 0.35,
	},
	{
		id: "phthalogreen",
		family: "Greens",
		name: "Phthalo green",
		pigment: "phthalocyanine green (PG7): a strong, cool green",
		spectrum: spectrum(
			(l) => 0.02 + 0.2 * bump(l, 520, 25) + 0.03 * step(l, 690, 10),
		),
		strength: 0.45,
	},
	{
		id: "viridian",
		family: "Greens",
		name: "Viridian",
		pigment: "viridian hue (PG18 or PG7 mixes): a deep blue-green",
		spectrum: spectrum((l) => 0.03 + 0.3 * bump(l, 510, 30)),
		strength: 0.15,
	},
	{
		id: "sap",
		family: "Greens",
		name: "Sap green",
		pigment: "sap green (PG7 with yellow and an earth): a warm leaf green",
		spectrum: spectrum(
			(l) => 0.03 + 0.2 * bump(l, 550, 38) + 0.08 * step(l, 620, 20),
		),
		strength: 0.2,
	},
	{
		id: "lightgreen",
		family: "Greens",
		name: "Light green",
		pigment: "light or permanent green (PG7 with PY3): a bright yellow-green",
		spectrum: spectrum((l) => 0.04 + 0.5 * bump(l, 555, 42)),
		strength: 0.25,
	},
	{
		id: "chromium",
		family: "Greens",
		name: "Chromium oxide green",
		pigment: "chromium oxide green (PG17): an opaque, muted olive green",
		spectrum: spectrum(
			(l) => 0.04 + 0.28 * bump(l, 540, 35) + 0.1 * step(l, 640, 25),
		),
		strength: 0.16,
	},
	{
		id: "paynes",
		family: "Grays",
		name: "Payne's gray",
		pigment: "Payne's gray (a blue-black mix of PB29 and PBk7)",
		spectrum: spectrum((l) => 0.035 + 0.05 * bump(l, 460, 60)),
		strength: 0.25,
	},
];
