// The print layout in cm: the sheets, which sheet holds the picture, the pages (one page at true
// size, one page fitted, or an overview plus tiles), the cut marks, the Grid lines and labels on a
// page, the dpi and the file name. No React and no DOM, so a node test can load it. A page is in cm
// with its origin at the top left corner and y going down; `pdf.ts` turns it into points.
import { isRecord } from "../../lib/clean.ts";
import { type Choice, fmtCm, paperCm, shownWidthCm } from "../size/paper.ts";
import { columnLetters } from "../stage/gridLetters.ts";

/** Points in one cm: a point is 1/72 inch, an inch is 2.54 cm. */
export const PT_PER_CM = 72 / 2.54;

export type SheetId = "a4" | "a3" | "letter";

/** A printer sheet in cm, portrait (short side first). */
export type Sheet = { id: SheetId; label: string; w: number; h: number };

export const SHEETS: readonly Sheet[] = [
	{ id: "a4", label: "A4", w: 21, h: 29.7 },
	{ id: "a3", label: "A3", w: 29.7, h: 42 },
	{ id: "letter", label: "Letter", w: 21.59, h: 27.94 },
];

/** The sheets the automatic pick tries, smallest first. */
const AUTO: readonly SheetId[] = ["a4", "a3"];

/** The least room around a picture printed at true size on one sheet. */
export const MARGIN_FIT = 0.5;
/** The room around the picture on a tile, a fitted page and the overview. */
export const MARGIN_PAGE = 1.5;
/** How much two tiles next to each other share, for the glue. */
export const OVERLAP = 1;
/** Cut marks start this far outside the picture and are at most this long. */
export const MARK_GAP = 0.3;
export const MARK_LEN = 0.5;
/** A mark shorter than this is left out. With 5 mm around the picture a mark is 1.5 mm long. */
const MARK_MIN = 0.1;
/** A mark stops this far from the edge of the sheet. */
const MARK_EDGE = 0.05;
/** The footer baseline sits this far above the bottom edge of the sheet; the footer needs this much
 * room under the picture (its text is about 2 mm tall). */
export const FOOTER_BASE = 0.5;
export const FOOTER_ROOM = 0.75;
/** The header line (tile name, scale) of a tile, fit or overview page: its baseline from the top,
 * and the room it needs at the top (the top cut marks stop under it). */
export const HEADER_BASE = 0.55;
export const HEADER_ROOM = 0.75;
/** Under this many dots per inch a print looks soft. */
export const SHARP_DPI = 150;
/** The picture is scaled up smoothly to this dpi, so a printer does not print blocky pixels. */
export const UPSCALE_DPI = 300;

/** A size in cm. */
export type Size = { w: number; h: number };
/** A box in cm: the left, top, width and height. */
export type Box = { x: number; y: number; w: number; h: number };

export const sheetOf = (id: SheetId): Sheet =>
	SHEETS.find((s) => s.id === id) ?? (SHEETS[0] as Sheet);

/** The sheet `id` turned landscape (long side across) or portrait. */
export function sheetSize(id: SheetId, landscape: boolean): Size {
	const s = sheetOf(id);
	return landscape ? { w: s.h, h: s.w } : { w: s.w, h: s.h };
}

const wide = (pic: Size) => pic.w > pic.h;
const EPS = 1e-9;

/** The sheet `id`, turned the way the picture holds it with `MARGIN_FIT` all around (the picture's
 * own orientation first), or null when the picture is too big for it. */
export function fitsSheet(id: SheetId, pic: Size): Size | null {
	for (const landscape of [wide(pic), !wide(pic)]) {
		const s = sheetSize(id, landscape);
		if (
			pic.w + 2 * MARGIN_FIT <= s.w + EPS &&
			pic.h + 2 * MARGIN_FIT <= s.h + EPS
		)
			return s;
	}
	return null;
}

/** The smallest of A4 and A3 that holds the picture at true size; A4 when none does (it tiles). */
export function autoSheet(pic: Size): SheetId {
	return AUTO.find((id) => fitsSheet(id, pic) !== null) ?? "a4";
}

/** What to do with a picture too big for the sheet: many pages at 100%, or one page scaled down. */
export type Mode = "tile" | "fit";

/** One page: the part `src` of the picture (in picture cm) lands on the page at `at`, scaled by
 * `scale` (1 is true size). */
export type Page = {
	kind: "single" | "fit" | "overview" | "tile";
	sheet: Size;
	src: Box;
	at: Box;
	scale: number;
	/** A tile: its name ("B2"), column and row (0-based) and whether a tile lies over its right or
	 * bottom strip (where the glue goes). */
	tile?: {
		label: string;
		col: number;
		row: number;
		right: boolean;
		bottom: boolean;
	};
};

export type Plan = {
	sheet: SheetId;
	/** The sheet as the pages hold it. */
	size: Size;
	/** single: one page at true size. fit: one page scaled down. tile: an overview and the tiles. */
	mode: "single" | Mode;
	/** The scale of a fitted page (1 otherwise): 0.4 prints as "1 : 2.5". */
	scale: number;
	cols: number;
	rows: number;
	/** The tiles in picture cm (the overview draws them). */
	tiles: Box[];
	pages: Page[];
};

/** The starts and lengths of tiles of at most `room` cm, `OVERLAP` shared, along a side `len` long. */
export function tileSplit(
	len: number,
	room: number,
): { at: number; len: number }[] {
	if (len <= room + EPS) return [{ at: 0, len }];
	const step = room - OVERLAP;
	const n = Math.ceil((len - OVERLAP) / step - EPS);
	return Array.from({ length: n }, (_, i) => {
		const at = i * step;
		return { at, len: Math.min(room, len - at) };
	});
}

const whole = (pic: Size): Box => ({ x: 0, y: 0, w: pic.w, h: pic.h });

/** The picture scaled to fit `area`, centered in it. */
function fitted(pic: Size, area: Box): { at: Box; scale: number } {
	const scale = Math.min(1, area.w / pic.w, area.h / pic.h);
	const w = pic.w * scale;
	const h = pic.h * scale;
	return {
		at: { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h },
		scale,
	};
}

/** The room inside a sheet with `MARGIN_PAGE` all around. */
const inner = (s: Size): Box => ({
	x: MARGIN_PAGE,
	y: MARGIN_PAGE,
	w: s.w - 2 * MARGIN_PAGE,
	h: s.h - 2 * MARGIN_PAGE,
});

/** The tiles of a picture on sheets of size `s`. */
function tilesOn(pic: Size, s: Size) {
	const room = inner(s);
	const xs = tileSplit(pic.w, room.w);
	const ys = tileSplit(pic.h, room.h);
	return { xs, ys, count: xs.length * ys.length };
}

/**
 * The pages for a picture of `pic` cm on the sheet `sheet`. A picture that fits is one page at true
 * size, in the middle of the sheet. One that does not is tiled (`mode` "tile": the sheet is turned
 * the way that needs fewer tiles) or scaled down to one page ("fit").
 */
export function planPrint(pic: Size, sheet: SheetId, mode: Mode): Plan {
	const one = fitsSheet(sheet, pic);
	if (one) {
		const at = {
			x: (one.w - pic.w) / 2,
			y: (one.h - pic.h) / 2,
			w: pic.w,
			h: pic.h,
		};
		return {
			sheet,
			size: one,
			mode: "single",
			scale: 1,
			cols: 1,
			rows: 1,
			tiles: [whole(pic)],
			pages: [{ kind: "single", sheet: one, src: whole(pic), at, scale: 1 }],
		};
	}
	if (mode === "fit") {
		const s = sheetSize(sheet, wide(pic));
		const f = fitted(pic, inner(s));
		return {
			sheet,
			size: s,
			mode: "fit",
			scale: f.scale,
			cols: 1,
			rows: 1,
			tiles: [whole(pic)],
			pages: [
				{ kind: "fit", sheet: s, src: whole(pic), at: f.at, scale: f.scale },
			],
		};
	}
	// tile: the orientation with fewer tiles; a tie keeps the picture's own
	const own = sheetSize(sheet, wide(pic));
	const turned = sheetSize(sheet, !wide(pic));
	const s = tilesOn(pic, turned).count < tilesOn(pic, own).count ? turned : own;
	const { xs, ys } = tilesOn(pic, s);
	const room = inner(s);
	const tiles: Box[] = [];
	const pages: Page[] = [];
	ys.forEach((ty, row) => {
		xs.forEach((tx, col) => {
			const src = { x: tx.at, y: ty.at, w: tx.len, h: ty.len };
			tiles.push(src);
			pages.push({
				kind: "tile",
				sheet: s,
				src,
				at: { x: room.x, y: room.y, w: src.w, h: src.h },
				scale: 1,
				tile: {
					label: `${columnLetters(col)}${row + 1}`,
					col,
					row,
					right: col < xs.length - 1,
					bottom: row < ys.length - 1,
				},
			});
		});
	});
	// the overview: the whole picture with the tiles on it, under a few lines of how-to
	const area = { ...room, y: room.y + 1.5, h: room.h - 1.5 };
	const f = fitted(pic, area);
	pages.unshift({
		kind: "overview",
		sheet: s,
		src: whole(pic),
		at: f.at,
		scale: f.scale,
	});
	return {
		sheet,
		size: s,
		mode: "tile",
		scale: 1,
		cols: xs.length,
		rows: ys.length,
		tiles,
		pages,
	};
}

/** A line from (x1, y1) to (x2, y2), in page cm. */
export type Seg = { x1: number; y1: number; x2: number; y2: number };

/** The bottom of a box. */
const bottomOf = (b: Box) => b.y + b.h;
const rightOf = (b: Box) => b.x + b.w;

/**
 * The cut marks of a page: at each corner of the picture, a short line outward along each edge,
 * starting `MARK_GAP` outside the picture, so a trim along them gives the exact size. A mark never
 * runs into the footer room (`footer`), the header room of a tile or fit page, or off the sheet,
 * and one with no room is left out.
 */
export function cutMarks(page: Page, footer: boolean): Seg[] {
	const { at, sheet } = page;
	const room = {
		left: at.x - MARK_GAP - MARK_EDGE,
		right: sheet.w - rightOf(at) - MARK_GAP - MARK_EDGE,
		top: at.y - MARK_GAP - (page.kind === "single" ? MARK_EDGE : HEADER_ROOM),
		bottom:
			sheet.h - bottomOf(at) - MARK_GAP - (footer ? FOOTER_ROOM : MARK_EDGE),
	};
	const len = (r: number) => Math.min(MARK_LEN, r);
	const out: Seg[] = [];
	for (const y of [at.y, bottomOf(at)]) {
		const l = len(room.left);
		if (l >= MARK_MIN)
			out.push({ x1: at.x - MARK_GAP - l, y1: y, x2: at.x - MARK_GAP, y2: y });
		const r = len(room.right);
		if (r >= MARK_MIN)
			out.push({
				x1: rightOf(at) + MARK_GAP,
				y1: y,
				x2: rightOf(at) + MARK_GAP + r,
				y2: y,
			});
	}
	for (const x of [at.x, rightOf(at)]) {
		const t = len(room.top);
		if (t >= MARK_MIN)
			out.push({ x1: x, y1: at.y - MARK_GAP - t, x2: x, y2: at.y - MARK_GAP });
		const b = len(room.bottom);
		if (b >= MARK_MIN)
			out.push({
				x1: x,
				y1: bottomOf(at) + MARK_GAP,
				x2: x,
				y2: bottomOf(at) + MARK_GAP + b,
			});
	}
	return out;
}

/** True when the page has room for the footer under the picture. */
export const footerFits = (page: Page): boolean =>
	page.sheet.h - bottomOf(page.at) >= FOOTER_ROOM + 0.1 - EPS;

/** Where a value `v` of the picture (cm) lands on the page, along one axis. */
const onPage = (v: number, src0: number, at0: number, scale: number) =>
	at0 + (v - src0) * scale;

/** A Grid step in cm: the same both ways (squares by cm), or one per axis (a Grid by `parts`). */
export type GridStep = number | { x: number; y: number; parts: number };

/** The step across and down of a Grid step. */
const stepsOf = (s: GridStep) =>
	typeof s === "number" ? { x: s, y: s } : { x: s.x, y: s.y };

/**
 * The Grid lines a page shows, in page cm: `xs` for the up and down lines, `ys` for the across
 * lines. The cells are `step` of the picture and start at its top left corner; the picture
 * edges are not lines (like the Grid layer).
 */
export function gridLines(
	page: Page,
	pic: Size,
	step: GridStep,
): { xs: number[]; ys: number[] } {
	const st = stepsOf(step);
	const along = (
		len: number,
		s0: number,
		sLen: number,
		a0: number,
		stepCm: number,
	) => {
		const out: number[] = [];
		if (!(stepCm > 0)) return out;
		for (let k = 1; k * stepCm < len - 1e-6; k++) {
			const v = k * stepCm;
			if (v < s0 - 1e-6 || v > s0 + sLen + 1e-6) continue;
			out.push(onPage(v, s0, a0, page.scale));
		}
		return out;
	};
	const { src, at } = page;
	return {
		xs: along(pic.w, src.x, src.w, at.x, st.x),
		ys: along(pic.h, src.y, src.h, at.y, st.y),
	};
}

/** The height of a Grid label chip, in cm (7 pt text with a little room around it). */
export const CHIP_H = 0.36;
/** A cell shorter than this on the page has no label. */
const CHIP_CELL = 0.6;
/** The gap between a chip and the picture edge. */
const CHIP_GAP = 0.1;

/** One Grid label: `col` sits with its top middle at (x, y), `row` with its left middle there. */
export type Chip = { text: string; kind: "col" | "row"; x: number; y: number };

/**
 * The Grid labels of a page, like the screen: letters along the top edge and numbers down the left
 * edge of the part shown, each in the middle of the part of its cell on the page. The first number
 * sits below the letters.
 */
export function gridChips(page: Page, pic: Size, step: GridStep): Chip[] {
	const { x: sx, y: sy } = stepsOf(step);
	if (!(sx > 0 && sy > 0)) return [];
	const { src, at, scale } = page;
	const out: Chip[] = [];
	const cells = (len: number, s: number) => Math.ceil(len / s - 1e-9);
	for (let i = 0; i < cells(pic.w, sx); i++) {
		const a = Math.max(i * sx, src.x);
		const b = Math.min((i + 1) * sx, pic.w, rightOf(src));
		if ((b - a) * scale < CHIP_CELL) continue;
		out.push({
			text: columnLetters(i),
			kind: "col",
			x: onPage((a + b) / 2, src.x, at.x, scale),
			y: at.y + CHIP_GAP,
		});
	}
	const least = at.y + CHIP_GAP + CHIP_H + CHIP_GAP + CHIP_H / 2;
	for (let j = 0; j < cells(pic.h, sy); j++) {
		const a = Math.max(j * sy, src.y);
		const b = Math.min((j + 1) * sy, pic.h, bottomOf(src));
		if ((b - a) * scale < CHIP_CELL) continue;
		const y = Math.max(least, onPage((a + b) / 2, src.y, at.y, scale));
		if (y + CHIP_H / 2 > onPage(b, src.y, at.y, scale)) continue;
		out.push({ text: String(j + 1), kind: "row", x: at.x + CHIP_GAP, y });
	}
	return out;
}

/** The cells of the Grid a tile covers, as "C1 to F5"; null with no Grid. */
export function cellsOf(
	src: Box,
	pic: Size,
	step: GridStep | null,
): string | null {
	if (step === null) return null;
	const { x: sx, y: sy } = stepsOf(step);
	if (!(sx > 0 && sy > 0)) return null;
	const last = (v: number, len: number, s: number) =>
		Math.max(0, Math.ceil(Math.min(v, len) / s - 1e-9) - 1);
	const c0 = Math.floor(src.x / sx + 1e-9);
	const r0 = Math.floor(src.y / sy + 1e-9);
	const c1 = last(rightOf(src), pic.w, sx);
	const r1 = last(bottomOf(src), pic.h, sy);
	return `${columnLetters(c0)}${r0 + 1} to ${columnLetters(c1)}${r1 + 1}`;
}

/** The picture in cm for a paper choice and a photo of `photoW` x `photoH` px before any cut: the
 * paper when the photo is cut to it, else the whole photo as wide as the Grid counts it. */
export function pictureCm(c: Choice, photoW: number, photoH: number): Size {
	if (c.fit) return paperCm(c, photoW, photoH);
	const w = shownWidthCm(c, photoW, photoH);
	return { w, h: (w * photoH) / Math.max(1, photoW) };
}

/** The longest side the core draws a base at (`LONG_RANGE` in `render.rs`). */
export const BASE_LONG_MAX = 4096;

/** The pixels of the print picture: the photo itself, or a base drawn at the photo's own size (at
 * most `BASE_LONG_MAX` on the long side). */
export function picturePx(
	w: number,
	h: number,
	base: boolean,
): { w: number; h: number } {
	const long = Math.max(w, h, 1);
	if (!base || long <= BASE_LONG_MAX) return { w, h };
	const k = BASE_LONG_MAX / long;
	return {
		w: Math.max(1, Math.round(w * k)),
		h: Math.max(1, Math.round(h * k)),
	};
}

/** The dots per inch of `px` pixels printed `cm` wide. */
export const dpiOf = (px: number, cm: number): number =>
	cm > 0 ? (px / cm) * 2.54 : 0;

/** The dpi line of the card: the real number, and a warning under `SHARP_DPI`. */
export function dpiText(dpi: number): string {
	const n = Math.round(dpi);
	return dpi < SHARP_DPI
		? `${n} dpi. The print will look soft (under ${SHARP_DPI} dpi).`
		: `${n} dpi. Sharp enough to print.`;
}

/** The most pixels the print picture may have after it is scaled up. */
export const MAX_PRINT_PX = 30_000_000;
/** The longest side the print picture may have. */
export const MAX_PRINT_SIDE = 8192;

/** How much to scale a `w` x `h` px picture up so it prints near `UPSCALE_DPI`, kept under the pixel
 * limits; 1 when it is sharp enough already. */
export function upscaleOf(w: number, h: number, dpi: number): number {
	if (!(dpi > 0) || dpi >= UPSCALE_DPI) return 1;
	const up = Math.min(
		UPSCALE_DPI / dpi,
		Math.sqrt(MAX_PRINT_PX / Math.max(1, w * h)),
		MAX_PRINT_SIDE / Math.max(1, w, h),
	);
	return Math.max(1, up);
}

/** "1 : 2.5" for a scale of 0.4. */
export const scaleText = (scale: number): string =>
	`1 : ${Math.round((1 / scale) * 10) / 10}`;

/** "30 × 40 cm". */
export const sizeText = (pic: Size): string =>
	`${fmtCm(pic.w)} × ${fmtCm(pic.h)} cm`;

/** A clean file name: `<photo>-30x40cm-A3.pdf`, with "-tiles" or "-fit" when the picture is too
 * big for one sheet. */
export function fileName(
	photo: string,
	pic: Size,
	sheet: SheetId,
	mode: Plan["mode"] = "single",
): string {
	const stem =
		photo
			.replace(/\.[A-Za-z0-9]{1,5}$/, "")
			.replace(/[^A-Za-z0-9._-]+/g, "-")
			.replace(/-+/g, "-")
			.replace(/^[-.]+|[-.]+$/g, "")
			.slice(0, 80) || "atelier";
	const end = mode === "tile" ? "-tiles" : mode === "fit" ? "-fit" : "";
	return `${stem}-${fmtCm(pic.w)}x${fmtCm(pic.h)}cm-${sheetOf(sheet).label}${end}.pdf`;
}

/** The facts of the footer. */
export type FooterFacts = {
	name: string;
	pic: Size;
	stepCm: GridStep | null;
	base: string;
	date: string;
};

/** The footer line: photo, paper size, Grid step, base, date and how to print. */
export function footerText(f: FooterFacts): string {
	const s = f.stepCm;
	const grid =
		s === null || s === 0
			? "No grid"
			: typeof s === "number"
				? `Grid ${fmtCm(s)} cm`
				: `Grid ${s.parts} x ${s.parts}`;
	return [
		f.name,
		sizeText(f.pic),
		grid,
		f.base,
		f.date,
		"Print at 100% (no fit to page)",
	].join("  |  ");
}

/** The day as YYYY-MM-DD in local time. */
export function dayText(d: Date): string {
	const two = (n: number) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** The print choice kept on this device. `sheet` "auto" lets the picture pick the sheet. */
export type PrintChoice = {
	sheet: "auto" | SheetId;
	mode: Mode;
	footer: boolean;
};

export const PRINT_START: PrintChoice = {
	sheet: "auto",
	mode: "tile",
	footer: true,
};

/** A print choice read back from a save; any wrong part gives its start value. */
export function cleanPrint(raw: unknown): PrintChoice {
	const r = isRecord(raw) ? raw : {};
	const sheet =
		r.sheet === "auto" || SHEETS.some((s) => s.id === r.sheet)
			? (r.sheet as PrintChoice["sheet"])
			: PRINT_START.sheet;
	return {
		sheet,
		mode: r.mode === "fit" || r.mode === "tile" ? r.mode : PRINT_START.mode,
		footer: typeof r.footer === "boolean" ? r.footer : PRINT_START.footer,
	};
}
