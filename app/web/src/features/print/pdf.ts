// The print PDF, written by hand: one JPEG of the picture (kept once, shown on every page), and on
// each page the Grid as vector lines, its labels, the cut marks, the glue marks of a tile and a
// footer, in Helvetica. The pages come from `layout.ts` in cm; here they become points (y up). No
// React and no DOM, so a node test can check the numbers. Nothing leaves the device.
import { textWidth, winAnsi } from "./font.ts";
import {
	type Box,
	CHIP_H,
	cellsOf,
	cutMarks,
	FOOTER_BASE,
	type FooterFacts,
	footerFits,
	footerText,
	type GridStep,
	gridChips,
	gridLines,
	HEADER_BASE,
	OVERLAP,
	type Page,
	type Plan,
	PT_PER_CM,
	type Size,
	scaleText,
	sheetOf,
	sizeText,
} from "./layout.ts";

/** The picture as a JPEG file and its size in pixels. */
export type Jpeg = { bytes: Uint8Array; w: number; h: number };

export type PrintDoc = {
	plan: Plan;
	/** The picture in cm. */
	pic: Size;
	image: Jpeg;
	/** The Grid: its step in cm and its opacity (0 to 1); null when it is off. */
	grid: { stepCm: GridStep; opacity: number } | null;
	/** The footer facts; null when the footer is off. */
	footer: FooterFacts | null;
};

/** The look of a Grid line, like the screen: a light line with a thin dark edge (points). */
export const GRID_LINE_PT = 0.6;
export const GRID_EDGE_PT = 0.4;
const GRID_LIGHT_ALPHA = 0.9;
const GRID_DARK_ALPHA = 0.45;
/** The text sizes, in points. */
const CHIP_PT = 7;
const FOOTER_PT = 6;
const HEADER_PT = 8;

/** A number for the PDF: at most 3 decimals, no "-0". */
const n = (v: number): string => String(Math.round(v * 1000) / 1000 || 0);

/** Points from cm. */
export const pt = (cm: number): number => cm * PT_PER_CM;

/** A PDF text string in hex, in WinAnsi. */
const hex = (text: string): string =>
	`<${winAnsi(text)
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("")}>`;

/** The name of the graphics state with this alpha. */
const alphaName = (a: number) => `A${Math.round(a * 100)}`;

/** The drawing of one page: takes cm with the origin at the top left, writes points with y up. */
class Pen {
	readonly parts: string[] = [];
	readonly alphas = new Set<number>();
	readonly sheet: Size;
	constructor(sheet: Size) {
		this.sheet = sheet;
	}
	x = (cm: number) => n(pt(cm));
	y = (cm: number) => n(pt(this.sheet.h - cm));
	add(s: string) {
		this.parts.push(s);
	}
	alpha(a: number): string {
		const r = Math.round(Math.min(1, Math.max(0, a)) * 100) / 100;
		this.alphas.add(r);
		return `/${alphaName(r)} gs`;
	}
	/** A rectangle path of a box. */
	rect(b: Box): string {
		return `${this.x(b.x)} ${this.y(b.y + b.h)} ${n(pt(b.w))} ${n(pt(b.h))} re`;
	}
	/** A path of straight lines. */
	lines(segs: { x1: number; y1: number; x2: number; y2: number }[]): string {
		return segs
			.map(
				(s) =>
					`${this.x(s.x1)} ${this.y(s.y1)} m ${this.x(s.x2)} ${this.y(s.y2)} l`,
			)
			.join("\n");
	}
	/** One line of text with its baseline at `y`; `align` says which end `x` is. `turn` writes it
	 * upward (turned a quarter to the left). */
	text(
		t: string,
		x: number,
		y: number,
		size: number,
		gray: number,
		align: "left" | "center" = "left",
		turn = false,
	) {
		const w = textWidth(t, size);
		const shift = align === "center" ? w / 2 : 0;
		const px = pt(x);
		const py = pt(this.sheet.h - y);
		const m = turn
			? `0 1 -1 0 ${n(px)} ${n(py - shift)} Tm`
			: `1 0 0 1 ${n(px - shift)} ${n(py)} Tm`;
		this.add(`BT /F1 ${n(size)} Tf ${n(gray)} g ${m} ${hex(t)} Tj ET`);
	}
	toString() {
		return this.parts.join("\n");
	}
}

/** The box of the whole picture on the page, so `src` lands on `at`. */
export function pictureBox(page: Page, pic: Size): Box {
	const { src, at, scale } = page;
	return {
		x: at.x - src.x * scale,
		y: at.y - src.y * scale,
		w: pic.w * scale,
		h: pic.h * scale,
	};
}

/** The picture, cut to the part the page shows. */
function drawPicture(pen: Pen, page: Page, pic: Size) {
	const b = pictureBox(page, pic);
	pen.add(
		`q ${pen.rect(page.at)} W n ${n(pt(b.w))} 0 0 ${n(pt(b.h))} ${pen.x(b.x)} ${pen.y(b.y + b.h)} cm /Im0 Do Q`,
	);
}

/** The Grid lines and labels over the picture, cut to the part the page shows. */
function drawGrid(
	pen: Pen,
	page: Page,
	pic: Size,
	grid: NonNullable<PrintDoc["grid"]>,
) {
	const { xs, ys } = gridLines(page, pic, grid.stepCm);
	const { at } = page;
	const segs = [
		...xs.map((x) => ({ x1: x, y1: at.y, x2: x, y2: at.y + at.h })),
		...ys.map((y) => ({ x1: at.x, y1: y, x2: at.x + at.w, y2: y })),
	];
	if (segs.length > 0) {
		const path = pen.lines(segs);
		// one stroke per path, so a crossing is not darker than a line
		pen.add(
			`q ${pen.rect(at)} W n 0 J ${pen.alpha(GRID_DARK_ALPHA * grid.opacity)} 0 G ${n(GRID_LINE_PT + 2 * GRID_EDGE_PT)} w\n${path}\nS ${pen.alpha(GRID_LIGHT_ALPHA * grid.opacity)} 1 G ${n(GRID_LINE_PT)} w\n${path}\nS Q`,
		);
	}
	const pad = 0.12;
	for (const c of gridChips(page, pic, grid.stepCm)) {
		const w = textWidth(c.text, CHIP_PT) / PT_PER_CM + 2 * pad;
		const box =
			c.kind === "col"
				? { x: c.x - w / 2, y: c.y, w, h: CHIP_H }
				: { x: c.x, y: c.y - CHIP_H / 2, w, h: CHIP_H };
		pen.add(`q ${pen.alpha(0.55)} 0 g ${pen.rect(box)} f Q`);
		pen.text(
			c.text,
			box.x + w / 2,
			box.y + CHIP_H / 2 + 0.09,
			CHIP_PT,
			1,
			"center",
		);
	}
}

/** Thin black lines (cut marks). */
function drawMarks(pen: Pen, page: Page, footer: boolean) {
	const marks = cutMarks(page, footer);
	if (marks.length > 0) pen.add(`q 0 G 0.3 w\n${pen.lines(marks)}\nS Q`);
}

/** The glue marks of a tile: a dashed line outside the strip another tile goes over, with the word
 * "glue" by it (the right strip in the top margin, the bottom strip in the left margin). */
function drawGlue(pen: Pen, page: Page) {
	const t = page.tile;
	if (!t) return;
	const { at } = page;
	const out = 0.15;
	const segs = [];
	if (t.right) {
		const y = at.y - out;
		const x0 = at.x + at.w - OVERLAP;
		segs.push(
			{ x1: x0, y1: y, x2: at.x + at.w, y2: y },
			{ x1: x0, y1: y, x2: x0, y2: y - 0.15 },
		);
		pen.text("glue", x0 + OVERLAP / 2, y - 0.12, 5, 0.35, "center");
	}
	if (t.bottom) {
		const x = at.x - out;
		const y0 = at.y + at.h - OVERLAP;
		segs.push(
			{ x1: x, y1: y0, x2: x, y2: at.y + at.h },
			{ x1: x, y1: y0, x2: x - 0.15, y2: y0 },
		);
		pen.text("glue", x - 0.12, y0 + OVERLAP / 2, 5, 0.35, "center", true);
	}
	if (segs.length > 0)
		pen.add(`q 0.4 G 0.4 w [2 1.5] 0 d\n${pen.lines(segs)}\nS Q`);
}

/** The footer line of a page, the photo name cut short when the line is too wide for the sheet. */
export function footerLine(f: FooterFacts, sheetW: number): string {
	const max = pt(sheetW - 1);
	const full = footerText(f);
	const over = textWidth(full, FOOTER_PT) - max;
	if (over <= 0) return full;
	let name = f.name;
	while (
		name.length > 4 &&
		textWidth(footerText({ ...f, name: `${name}...` }), FOOTER_PT) > max
	)
		name = name.slice(0, -1);
	return footerText({ ...f, name: `${name.trimEnd()}...` });
}

/** The how-to lines and the tiles on the overview page. */
function drawOverview(pen: Pen, page: Page, doc: PrintDoc) {
	const { plan, pic } = doc;
	const sheet = sheetOf(plan.sheet).label;
	const count = plan.cols * plan.rows;
	const x = 1.5;
	pen.text(
		`${sizeText(pic)} on ${count} ${sheet} pages: ${plan.cols} across, ${plan.rows} down. This page shows how they go together.`,
		x,
		1.9,
		10,
		0.1,
	);
	pen.text(
		"Print every page at 100% (no fit to page). Trim each tile at its cut marks on the left and top.",
		x,
		2.35,
		8,
		0.25,
	);
	pen.text(
		"Lay it over the glue strip of the tile to its left and of the tile above. The tiles share 1 cm.",
		x,
		2.75,
		8,
		0.25,
	);
	const s = page.scale;
	const box = pictureBox(page, pic);
	const tiles = plan.tiles.map((t) => ({
		x: box.x + t.x * s,
		y: box.y + t.y * s,
		w: t.w * s,
		h: t.h * s,
	}));
	const path = tiles.map((t) => pen.rect(t)).join("\n");
	pen.add(
		`q ${pen.rect(page.at)} W n ${pen.alpha(0.9)} 1 G 1.4 w\n${path}\nS ${pen.alpha(1)} 0 G 0.5 w\n${path}\nS Q`,
	);
	plan.pages
		.filter((p) => p.tile)
		.forEach((p, i) => {
			const t = tiles[i];
			const label = p.tile?.label ?? "";
			if (!t) return;
			const w = textWidth(label, 9) / PT_PER_CM + 0.3;
			const h = 0.5;
			const cx = t.x + t.w / 2;
			const cy = t.y + t.h / 2;
			pen.add(
				`q ${pen.alpha(0.7)} 0 g ${pen.rect({ x: cx - w / 2, y: cy - h / 2, w, h })} f Q`,
			);
			pen.text(label, cx, cy + 0.12, 9, 1, "center");
		});
}

/** The drawing of one page and the alphas it uses. */
export function pageOps(
	page: Page,
	doc: PrintDoc,
	index: number,
): { ops: string; alphas: Set<number> } {
	const { plan, pic, grid } = doc;
	const pen = new Pen(page.sheet);
	const footer = doc.footer !== null && footerFits(page);
	drawPicture(pen, page, pic);
	// the overview shows the tiles, not the Grid, so the tile edges read clearly
	if (grid && page.kind !== "overview") drawGrid(pen, page, pic, grid);
	if (page.kind === "overview") drawOverview(pen, page, doc);
	else drawMarks(pen, page, footer);
	drawGlue(pen, page);
	const mid = page.sheet.w / 2;
	if (page.kind === "fit")
		pen.text(
			`Scale ${scaleText(page.scale)}. Smaller than true size: the Grid cells are not true cm.`,
			mid,
			HEADER_BASE,
			HEADER_PT + 1,
			0.1,
			"center",
		);
	if (page.kind === "overview")
		pen.text(
			`Overview, page 1 of ${plan.pages.length}`,
			mid,
			HEADER_BASE,
			HEADER_PT,
			0.35,
			"center",
		);
	if (page.tile) {
		const cells = cellsOf(page.src, pic, grid?.stepCm ?? null);
		pen.text(
			`Tile ${page.tile.label}, page ${index + 1} of ${plan.pages.length}${cells ? `. Grid cells ${cells}` : ""}`,
			mid,
			HEADER_BASE,
			HEADER_PT,
			0.2,
			"center",
		);
	}
	if (doc.footer && footer)
		pen.text(
			footerLine(doc.footer, page.sheet.w),
			mid,
			page.sheet.h - FOOTER_BASE,
			FOOTER_PT,
			0.55,
			"center",
		);
	return { ops: pen.toString(), alphas: pen.alphas };
}

const enc = new TextEncoder();

/** The whole PDF file. */
export function printPdf(doc: PrintDoc): Uint8Array {
	const drawn = doc.plan.pages.map((p, i) => pageOps(p, doc, i));
	const alphas = new Set<number>();
	for (const d of drawn) for (const a of d.alphas) alphas.add(a);
	const gs = [...alphas]
		.map((a) => `/${alphaName(a)} << /CA ${n(a)} /ca ${n(a)} >>`)
		.join(" ");
	// objects 1 to 5, then a page and its content for each page
	const objects: (string | Uint8Array)[][] = [];
	const pageIds = doc.plan.pages.map((_, i) => 6 + 2 * i);
	objects.push(["<< /Type /Catalog /Pages 2 0 R >>"]);
	objects.push([
		`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`,
	]);
	objects.push([
		"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
	]);
	const img = doc.image;
	objects.push([
		`<< /Type /XObject /Subtype /Image /Width ${img.w} /Height ${img.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>\nstream\n`,
		img.bytes,
		"\nendstream",
	]);
	objects.push([
		`<< /Font << /F1 3 0 R >> /XObject << /Im0 4 0 R >> /ExtGState << ${gs} >> >>`,
	]);
	doc.plan.pages.forEach((p, i) => {
		const ops = enc.encode(drawn[i]?.ops ?? "");
		objects.push([
			`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(pt(p.sheet.w))} ${n(pt(p.sheet.h))}] /Resources 5 0 R /Contents ${7 + 2 * i} 0 R >>`,
		]);
		objects.push([`<< /Length ${ops.length} >>\nstream\n`, ops, "\nendstream"]);
	});

	const chunks: Uint8Array[] = [];
	let size = 0;
	const put = (c: string | Uint8Array) => {
		const b = typeof c === "string" ? enc.encode(c) : c;
		chunks.push(b);
		size += b.length;
	};
	put("%PDF-1.4\n");
	put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
	const offsets: number[] = [];
	objects.forEach((parts, i) => {
		offsets.push(size);
		put(`${i + 1} 0 obj\n`);
		for (const part of parts) put(part);
		put("\nendobj\n");
	});
	const xref = size;
	put(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
	for (const off of offsets) put(`${String(off).padStart(10, "0")} 00000 n \n`);
	put(
		`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
	);
	const out = new Uint8Array(size);
	let at = 0;
	for (const c of chunks) {
		out.set(c, at);
		at += c.length;
	}
	return out;
}
