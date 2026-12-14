// The Grid card: the On switch, Opacity, By cm (the step in whole cm on the paper) or By parts (the
// width and height each cut into equal parts) and the paper block. There is no cell count, width, heavy line or color to set; the line is one light line with a thin
// dark edge. The labels (letters across the top, numbers down the left) follow the Grid switch.
import type { Page } from "@playwright/test";
import { expect, MAIN_PHOTO, readCanvas, test } from "./studio";

test("test_grid_card_has_switch_opacity_step_and_paper", async ({ studio }) => {
	const { page } = studio;
	await studio.open(MAIN_PHOTO);
	await studio.layer("grid", true);
	await expect(page.getByTestId("layer-grid")).toBeVisible();
	await expect(page.getByTestId("opacity-grid")).toBeVisible();
	await expect(page.getByTestId("grid-step")).toBeVisible();
	await expect(page.getByTestId("size-width")).toBeVisible();
	await expect(page.getByTestId("size-cut")).toBeVisible();
	for (const id of [
		"grid-mode",
		"grid-unit",
		"grid-cells",
		"grid-group",
		"grid-center",
		"grid-width",
		"grid-paint",
		"grid-color",
	])
		await expect(page.getByTestId(id)).toHaveCount(0);
});

/** The lines across a row and down a column of the Grid canvas, with the canvas size. */
const gridLines = (page: Page) =>
	readCanvas(page, "layer-canvas-grid", (d, c) => {
		const lit = (x: number, y: number) => d.data[(y * c.width + x) * 4 + 3] > 0;
		const count = (n: number, at: (i: number) => boolean) => {
			let runs = 0;
			for (let i = 0; i < n; i++) if (at(i) && !(i > 0 && at(i - 1))) runs++;
			return runs;
		};
		return {
			across: count(c.width, (x) => lit(x, 3)),
			down: count(c.height, (y) => lit(3, y)),
		};
	});

test("test_grid_by_parts_cuts_each_side_in_equal_parts", async ({ studio }) => {
	const { page } = studio;
	await studio.open(MAIN_PHOTO);
	await studio.layer("grid", true);
	// By parts: 3 parts each way at the start, so 2 lines across and 2 down; the cm step goes away
	await studio.knob("grid-by", 1);
	await expect(page.getByTestId("grid-parts")).toBeVisible();
	await expect(page.getByTestId("grid-step")).toHaveCount(0);
	expect(await gridLines(page)).toEqual({ across: 2, down: 2 });
	await studio.knob("grid-parts", 4);
	expect(await gridLines(page)).toEqual({ across: 3, down: 3 });
	// back to By cm: the step is there again
	await studio.knob("grid-by", 0);
	await expect(page.getByTestId("grid-step")).toBeVisible();
	await expect(page.getByTestId("error")).toHaveCount(0);
});

test("test_grid_in_whole_cm_on_the_paper", async ({ studio }) => {
	const { page } = studio;
	await studio.open(MAIN_PHOTO);
	await studio.layer("grid", true);
	// The lines across a row and down a column of the Grid canvas, with the canvas size.
	const lines = () =>
		readCanvas(page, "layer-canvas-grid", (d, c) => {
			const lit = (x: number, y: number) =>
				d.data[(y * c.width + x) * 4 + 3] > 0;
			const count = (n: number, at: (i: number) => boolean) => {
				let runs = 0;
				for (let i = 0; i < n; i++) if (at(i) && !(i > 0 && at(i - 1))) runs++;
				return runs;
			};
			return {
				w: c.width,
				h: c.height,
				across: count(c.width, (x) => lit(x, 3)),
				down: count(c.height, (y) => lit(3, y)),
			};
		});
	// The paper is set from the start (30 x 40, cut on): the photo is cut to 30 cm wide, the step is 5 cm.
	const step = page.getByTestId("grid-step");
	await expect(step).toContainText("5");
	// A line every cm step, none at the edge. The cut is rounded to a pixel, so a tiny excess does not count.
	const lineCount = (px: number, widthPx: number, cm: number) =>
		Math.ceil(((px / widthPx) * 30) / cm - 0.05) - 1;
	let r = await lines();
	expect(r.across).toBe(lineCount(r.w, r.w, 5));
	expect(r.down).toBe(lineCount(r.h, r.w, 5));
	// 10 cm is the last step: fewer lines
	await studio.knob("grid-step", 7);
	await expect(step).toContainText("10");
	r = await lines();
	expect(r.across).toBe(lineCount(r.w, r.w, 10));
	expect(r.down).toBe(lineCount(r.h, r.w, 10));
	await expect(page.getByTestId("error")).toHaveCount(0);
});

test("test_grid_line_is_light_with_a_thin_dark_edge", async ({ studio }) => {
	const { page } = studio;
	await studio.open(MAIN_PHOTO);
	await studio.layer("grid", true);
	// The line pixels of the Grid canvas hold two colors only: a light line and its dark edge, whatever the photo is.
	const seen = await readCanvas(page, "layer-canvas-grid", ({ data: d }) => {
		let light = 0;
		let dark = 0;
		const colors = new Set<string>();
		for (let i = 0; i < d.length; i += 4) {
			if (d[i + 3] === 0) continue;
			colors.add(`${d[i]},${d[i + 1]},${d[i + 2]}`);
			if (d[i + 3] >= 200 && d[i] >= 240) light++;
			if (d[i + 3] < 200 && d[i] <= 40) dark++;
		}
		return { light, dark, colors: colors.size };
	});
	expect(seen.light).toBeGreaterThan(0);
	expect(seen.dark).toBeGreaterThan(0);
	expect(seen.colors).toBeLessThanOrEqual(4);
	await expect(page.getByTestId("error")).toHaveCount(0);
});

test("test_grid_labels_follow_the_grid_switch", async ({ studio }) => {
	const { page } = studio;
	await studio.openSynthetic(480, 640, "labels.png");
	await expect(page.getByTestId("grid-labels")).toHaveCount(0);
	await studio.layer("grid", true);
	// 30 x 40 cm in 5 cm squares: 6 letters across, 8 numbers down (A to F, 1 to 8)
	const cols = page.getByTestId("grid-label-col");
	const rows = page.getByTestId("grid-label-row");
	await expect(cols).toHaveText(["A", "B", "C", "D", "E", "F"]);
	await expect(rows).toHaveText(["1", "2", "3", "4", "5", "6", "7", "8"]);
	await studio.layer("grid", false);
	await expect(page.getByTestId("grid-labels")).toHaveCount(0);
});
