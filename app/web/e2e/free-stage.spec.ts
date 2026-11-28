// The free stage: the stage minus the open side panel. The bottom bar centers on it, and the bar and
// the legend column never sit on the panel.
import { box, expect, ONE_PX, test } from "./studio";

type Rect = { x: number; y: number; width: number; height: number };

const right = (b: Rect) => b.x + b.width;

test.describe("desktop", () => {
	test("test_the_bar_centers_on_the_free_stage_and_the_legend_stays_off_the_wide_panel", async ({
		studio,
	}) => {
		const { page } = studio;
		await studio.openSynthetic(480, 640, "one.png");
		await studio.base("values");
		await page.keyboard.press("Escape");
		await expect(page.getByTestId("tool-popup")).toHaveCount(0);
		// the widest panel: 720 px at 1440
		await page.getByTestId("files-resize").focus();
		await page.keyboard.press("End");
		await expect(page.getByTestId("files-resize")).toHaveAttribute(
			"aria-valuenow",
			"720",
		);
		const panel = await box(page, "files");
		const stage = await box(page, "stage");
		for (const id of ["stage-bar", "legend-strip"]) {
			// poll: the width goes to the page and the layout follows
			await expect
				.poll(async () => (await box(page, id)).x, { message: id })
				.toBeGreaterThanOrEqual(right(panel));
		}
		// the bar is centered on the free stage, between the panel and the window edge
		const bar = await box(page, "stage-bar");
		const free = (right(panel) + 12 + stage.x + stage.width) / 2;
		expect(bar.x + bar.width / 2).toBeGreaterThan(free - 16);
		expect(bar.x + bar.width / 2).toBeLessThan(free + 16);
		// the legend column stays at the right edge of the stage
		const legend = await box(page, "legend-strip");
		expect(right(legend)).toBeLessThanOrEqual(stage.x + stage.width + 0.5);
		// the panel hidden: back on the middle of the window
		await page.getByTestId("files-fold").click();
		await expect(page.getByTestId("files")).toHaveAttribute(
			"data-collapsed",
			"true",
		);
		await expect
			.poll(async () => {
				const b = await box(page, "stage-bar");
				return b.x + b.width / 2;
			})
			.toBeCloseTo(stage.x + stage.width / 2, ONE_PX);
	});

	test("test_a_drag_from_the_middle_of_the_panel_edge_resizes_and_the_hide_handle_still_works", async ({
		studio,
	}) => {
		const { page } = studio;
		await studio.openSynthetic(480, 640, "one.png");
		const edge = page.getByTestId("files-resize");
		await expect(edge).toHaveAttribute("aria-valuenow", "300");
		// the middle of the edge, level with the middle of the window: where the hide handle was
		const e = await box(page, "files-resize");
		const x = e.x + e.width / 2;
		const y = e.y + e.height / 2;
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x + 100, y, { steps: 6 });
		await page.mouse.up();
		await expect(edge).toHaveAttribute("aria-valuenow", "400");
		// the hide handle is off that line and still hides the panel
		const h = await box(page, "files-fold");
		expect(h.x).toBeGreaterThanOrEqual(x + 4 - 0.5);
		await page.getByTestId("files-fold").click();
		await expect(page.getByTestId("files")).toHaveAttribute(
			"data-collapsed",
			"true",
		);
	});
});
