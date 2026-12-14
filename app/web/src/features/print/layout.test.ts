// Unit tests of the print layout and the PDF: the sheet pick, one page at true size, the Grid lines
// in points, the tiles, the fitted page, the cut marks, the dpi and the file itself.
// Run with `pnpm --dir app/web exec node --test "src/**/*.test.ts"`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fitText, textWidth, winAnsi } from "./font.ts";
import {
	autoSheet,
	cellsOf,
	cleanPrint,
	cutMarks,
	dpiOf,
	dpiText,
	fileName,
	footerFits,
	gridChips,
	gridLines,
	MARK_GAP,
	OVERLAP,
	PRINT_START,
	planPrint,
	scaleText,
	tileSplit,
	upscaleOf,
} from "./layout.ts";
import { footerLine, pageOps, printPdf, pt } from "./pdf.ts";

const near = (a: number, b: number, eps = 0.01) =>
	assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);

const fakeJpeg = {
	bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
	w: 10,
	h: 10,
};

test("test_20x20_on_a4_is_one_page_with_the_picture_in_the_middle", () => {
	const pic = { w: 20, h: 20 };
	assert.equal(autoSheet(pic), "a4");
	const plan = planPrint(pic, "a4", "tile");
	assert.equal(plan.mode, "single");
	assert.equal(plan.pages.length, 1);
	const page = plan.pages[0];
	assert.ok(page);
	// 210 x 297 mm in points
	near(pt(page.sheet.w), 595.28);
	near(pt(page.sheet.h), 841.89);
	// the picture: 200 x 200 mm, in the middle
	near(pt(page.at.w), 566.93);
	near(pt(page.at.h), 566.93);
	near(page.at.x, 0.5);
	near(page.at.y, 4.85);
	near(page.at.x * 2 + page.at.w, 21);
	near(page.at.y * 2 + page.at.h, 29.7);
	// the PDF draws the image in that box
	const { ops } = pageOps(
		page,
		{
			plan,
			pic,
			image: fakeJpeg,
			grid: null,
			footer: null,
		},
		0,
	);
	assert.match(ops, /566\.929 0 0 566\.929 14\.173 137\.48 cm \/Im0 Do/);
});

test("test_the_sheet_picks_itself_a4_then_a3_turned_for_a_wide_picture", () => {
	assert.equal(autoSheet({ w: 20, h: 28.7 }), "a4");
	assert.equal(autoSheet({ w: 20, h: 28.8 }), "a3");
	// a wide picture turns the sheet
	const wide = planPrint({ w: 28, h: 19 }, "a4", "tile");
	assert.equal(wide.mode, "single");
	assert.deepEqual(wide.size, { w: 29.7, h: 21 });
	// too big for A3 too: A4 tiles
	assert.equal(autoSheet({ w: 50, h: 70 }), "a4");
});

test("test_grid_by_parts_cuts_the_picture_in_equal_parts", () => {
	// 3 parts each way of a 30 x 40 cm picture at true size: lines at 10, 20 across, 13.3, 26.7 down
	const pic = { w: 30, h: 40 };
	const page = {
		kind: "single" as const,
		sheet: { w: 42, h: 59.4 },
		src: { x: 0, y: 0, w: 30, h: 40 },
		at: { x: 0, y: 0, w: 30, h: 40 },
		scale: 1,
	};
	const step = { x: 10, y: 40 / 3, parts: 3 };
	const { xs, ys } = gridLines(page, pic, step);
	assert.deepEqual(xs, [10, 20]);
	assert.equal(ys.length, 2);
	near(ys[0] ?? 0, 40 / 3);
	assert.equal(cellsOf(page.src, pic, step), "A1 to C3");
});

test("test_grid_lines_sit_every_5_cm_141_73_pt_on_30x40", () => {
	const pic = { w: 30, h: 40 };
	for (const mode of ["tile"] as const) {
		const plan = planPrint(pic, "a4", mode);
		for (const page of plan.pages.filter((p) => p.kind === "tile")) {
			const { xs, ys } = gridLines(page, pic, 5);
			for (const v of [xs, ys])
				for (let i = 1; i < v.length; i++)
					near(pt((v[i] ?? 0) - (v[i - 1] ?? 0)), 141.73);
		}
	}
	// a picture at true size on one sheet: lines at 5, 10, ... 25 cm from its left edge
	const page = {
		kind: "single" as const,
		sheet: { w: 42, h: 59.4 },
		src: { x: 0, y: 0, w: 30, h: 40 },
		at: { x: 6, y: 9.7, w: 30, h: 40 },
		scale: 1,
	};
	const { xs, ys } = gridLines(page, pic, 5);
	assert.equal(xs.length, 5);
	assert.equal(ys.length, 7);
	for (const [i, x] of xs.entries())
		near(pt(x - page.at.x), (72 / 2.54) * 5 * (i + 1));
	// the PDF holds the same lines in points
	const plan = { ...planPrint(pic, "a4", "tile"), pages: [page] };
	const { ops } = pageOps(
		page,
		{
			plan,
			pic,
			image: fakeJpeg,
			grid: { stepCm: 5, opacity: 1 },
			footer: null,
		},
		0,
	);
	for (const x of xs)
		assert.ok(ops.includes(`${String(Math.round(pt(x) * 1000) / 1000)} `));
	// the Grid labels: A to F across, 1 to 8 down
	const chips = gridChips(page, pic, 5);
	assert.deepEqual(
		chips.filter((c) => c.kind === "col").map((c) => c.text),
		["A", "B", "C", "D", "E", "F"],
	);
	assert.equal(chips.filter((c) => c.kind === "row").length, 8);
});

test("test_50x70_on_a4_tiles_at_100_percent_with_overlap_and_labels", () => {
	const pic = { w: 50, h: 70 };
	const plan = planPrint(pic, "a4", "tile");
	assert.equal(plan.mode, "tile");
	assert.equal(plan.pages[0]?.kind, "overview");
	const tiles = plan.pages.filter((p) => p.kind === "tile");
	assert.equal(tiles.length, plan.cols * plan.rows);
	assert.equal(plan.pages.length, tiles.length + 1);
	assert.deepEqual([plan.cols, plan.rows], [3, 3]);
	assert.deepEqual(
		tiles.map((t) => t.tile?.label),
		["A1", "B1", "C1", "A2", "B2", "C2", "A3", "B3", "C3"],
	);
	for (const t of tiles) {
		assert.equal(t.scale, 1);
		near(t.at.w, t.src.w);
		// every tile fits its sheet
		assert.ok(t.at.x + t.at.w <= t.sheet.w);
		assert.ok(t.at.y + t.at.h <= t.sheet.h);
	}
	// neighbors share 1 cm, and together they cover the whole picture
	const [a1, b1] = tiles;
	assert.ok(a1 && b1);
	near(a1.src.x + a1.src.w - b1.src.x, OVERLAP);
	const last = tiles.at(-1);
	assert.ok(last);
	near(last.src.x + last.src.w, 50);
	near(last.src.y + last.src.h, 70);
	assert.equal(a1.tile?.right, true);
	assert.equal(last.tile?.right, false);
	// the cells of the Grid a tile holds
	assert.equal(cellsOf(a1.src, pic, 5), "A1 to D6");
	// the split itself
	assert.deepEqual(tileSplit(10, 18), [{ at: 0, len: 10 }]);
	assert.deepEqual(
		tileSplit(35, 18).map((t) => t.at),
		[0, 17],
	);
});

test("test_50x70_on_a4_fit_is_one_page_with_its_scale", () => {
	const pic = { w: 50, h: 70 };
	const plan = planPrint(pic, "a4", "fit");
	assert.equal(plan.mode, "fit");
	assert.equal(plan.pages.length, 1);
	near(plan.scale, 18 / 50, 1e-9);
	assert.equal(scaleText(plan.scale), "1 : 2.8");
	const page = plan.pages[0];
	assert.ok(page);
	const { ops } = pageOps(
		page,
		{ plan, pic, image: fakeJpeg, grid: null, footer: null },
		0,
	);
	// "Scale 1 : 2.8" in WinAnsi hex
	const hex = Buffer.from("Scale 1 : 2.8").toString("hex");
	assert.ok(ops.includes(hex));
});

test("test_cut_marks_and_footer_never_touch_the_picture", () => {
	for (const [pic, sheet] of [
		[{ w: 20, h: 20 }, "a4"],
		[{ w: 20, h: 28.7 }, "a4"],
		[{ w: 50, h: 70 }, "a4"],
		[{ w: 30, h: 40 }, "a3"],
	] as const) {
		for (const page of planPrint(pic, sheet, "tile").pages) {
			const { at } = page;
			for (const m of cutMarks(page, footerFits(page))) {
				// a mark is outside the picture by at least the gap, and on the sheet
				const inX =
					Math.max(m.x1, m.x2) > at.x - MARK_GAP + 1e-9 &&
					Math.min(m.x1, m.x2) < at.x + at.w + MARK_GAP - 1e-9;
				const inY =
					Math.max(m.y1, m.y2) > at.y - MARK_GAP + 1e-9 &&
					Math.min(m.y1, m.y2) < at.y + at.h + MARK_GAP - 1e-9;
				assert.ok(!(inX && inY), "a mark is inside the picture");
				assert.ok(Math.min(m.x1, m.x2, m.y1, m.y2) >= 0);
				assert.ok(Math.max(m.x1, m.x2) <= page.sheet.w);
				assert.ok(Math.max(m.y1, m.y2) <= page.sheet.h);
				// and above the footer when it is there
				if (footerFits(page))
					assert.ok(Math.max(m.y1, m.y2) <= page.sheet.h - 0.75 + 1e-9);
			}
			if (footerFits(page))
				assert.ok(page.sheet.h - (at.y + at.h) >= 0.85 - 1e-9);
		}
	}
	// 20 x 20 on A4 has all 8 marks: 4 in the side margins (5 mm), 4 above and below
	const square = planPrint({ w: 20, h: 20 }, "a4", "tile").pages[0];
	assert.ok(square);
	const marks = cutMarks(square, true);
	assert.equal(marks.length, 8);
	assert.equal(marks.filter((m) => m.y1 === m.y2).length, 4);
	// a tile page keeps its top marks under the header line
	for (const page of planPrint({ w: 50, h: 70 }, "a4", "tile").pages)
		for (const m of cutMarks(page, true))
			assert.ok(Math.min(m.y1, m.y2) >= 0.75 - 1e-9 || m.y1 === m.y2);
	// a picture with a 5 mm margin has no room for the footer
	const tight = planPrint({ w: 20, h: 28.7 }, "a4", "tile").pages[0];
	assert.ok(tight);
	assert.equal(footerFits(tight), false);
	assert.equal(
		footerFits(planPrint({ w: 20, h: 20 }, "a4", "tile").pages[0] ?? tight),
		true,
	);
});

test("test_dpi_is_the_real_number_and_warns_under_150", () => {
	near(dpiOf(730, 20), 92.71);
	assert.equal(
		dpiText(dpiOf(730, 20)),
		"93 dpi. The print will look soft (under 150 dpi).",
	);
	assert.equal(dpiText(200), "200 dpi. Sharp enough to print.");
	// scaled up to near 300 dpi, within the pixel limits
	near(upscaleOf(730, 730, 92.71), 300 / 92.71, 1e-6);
	assert.equal(upscaleOf(3000, 3000, 400), 1);
	assert.ok(upscaleOf(4000, 6000, 100) * 6000 <= 8192);
});

test("test_file_name_and_footer_text", () => {
	assert.equal(
		fileName("My photo (1).JPG", { w: 30, h: 40 }, "a3"),
		"My-photo-1-30x40cm-A3.pdf",
	);
	assert.equal(
		fileName("...", { w: 20, h: 20 }, "a4"),
		"atelier-20x20cm-A4.pdf",
	);
	assert.equal(
		fileName("big.png", { w: 50, h: 70 }, "a4", "tile"),
		"big-50x70cm-A4-tiles.pdf",
	);
	assert.equal(
		fileName("x.png", { w: 29.7, h: 42 }, "letter"),
		"x-29.7x42cm-Letter.pdf",
	);
	const f = {
		name: "a".repeat(300),
		pic: { w: 20, h: 20 },
		stepCm: 5,
		base: "Values",
		date: "2026-12-12",
	};
	const line = footerLine(f, 21);
	assert.ok(textWidth(line, 6) <= pt(20));
	assert.ok(line.endsWith("Print at 100% (no fit to page)"));
	assert.ok(line.includes("Grid 5 cm"));
	assert.deepEqual(winAnsi("č×"), [99, 0xd7]);
	assert.ok(fitText("abcdef", 10, textWidth("abc...", 10)).endsWith("..."));
});

test("test_a_saved_print_choice_is_cleaned", () => {
	assert.deepEqual(cleanPrint(null), PRINT_START);
	assert.deepEqual(
		cleanPrint({ sheet: "a5", mode: "x", footer: 1 }),
		PRINT_START,
	);
	assert.deepEqual(cleanPrint({ sheet: "a3", mode: "fit", footer: false }), {
		sheet: "a3",
		mode: "fit",
		footer: false,
	});
});

test("test_the_pdf_file_has_a_good_cross_reference_and_one_image", () => {
	const pic = { w: 50, h: 70 };
	const plan = planPrint(pic, "a4", "tile");
	const bytes = printPdf({
		plan,
		pic,
		image: fakeJpeg,
		grid: { stepCm: 5, opacity: 0.8 },
		footer: {
			name: "test.png",
			pic,
			stepCm: 5,
			base: "Photo",
			date: "2026-12-12",
		},
	});
	const text = Buffer.from(bytes).toString("latin1");
	assert.ok(text.startsWith("%PDF-1.4"));
	assert.ok(text.endsWith("%%EOF\n"));
	assert.equal(text.match(/\/Type \/Page /g)?.length, plan.pages.length);
	assert.equal(text.match(/\/Subtype \/Image/g)?.length, 1);
	// every xref offset points at its object
	const start = Number(/startxref\n(\d+)/.exec(text)?.[1]);
	const rows = text.slice(start).split("\n").slice(3);
	const count = Number(/\/Size (\d+)/.exec(text)?.[1]) - 1;
	for (let i = 0; i < count; i++) {
		const off = Number(rows[i]?.slice(0, 10));
		assert.ok(text.startsWith(`${i + 1} 0 obj`, off), `object ${i + 1}`);
	}
});
