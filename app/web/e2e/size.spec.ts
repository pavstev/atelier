// The paper block of the Grid card: a paper or canvas is picked, the photo is cut to its shape (the
// switch "Cut photo to paper", on at the start), the choice is kept per photo, and the fact line names
// the Grid step in cm.
import type { Page } from "@playwright/test";
import { expect, test } from "./studio";

const canvasSize = async (page: Page) => {
	const c = page.getByTestId("photo-canvas");
	return {
		w: Number(await c.getAttribute("width")),
		h: Number(await c.getAttribute("height")),
	};
};

const preset = (page: Page, id: string) =>
	page.locator(`[data-testid=size-preset][data-preset="${id}"]`);

const cut = (page: Page) => page.locator("[data-testid=size-cut] input");

test("test_paper_cuts_the_photo_to_a4_and_keeps_the_choice", async ({
	studio,
}) => {
	const { page } = studio;
	await studio.openSynthetic(480, 640, "frame.png");
	// the paper is in the Grid card: A4, A3 and five canvases
	await studio.tool("grid");
	await expect(page.getByTestId("size-preset")).toHaveCount(7);
	// the start: the owner's canvas, the cut on (a 3:4 photo already has the shape)
	await expect(preset(page, "30x40")).toHaveAttribute("aria-checked", "true");
	await expect(cut(page)).toBeChecked();
	expect(await canvasSize(page)).toEqual({ w: 480, h: 640 });

	await preset(page, "a4").click();
	await expect(preset(page, "a4")).toHaveAttribute("aria-checked", "true");
	await expect(page.getByTestId("size-fact")).toContainText("21 × 29.7 cm");
	await expect(page.getByTestId("size-width").locator("input")).toHaveValue(
		"21",
	);
	await expect(page.getByTestId("size-height").locator("input")).toHaveValue(
		"29.7",
	);
	// the photo is cut to the A4 shape
	await expect
		.poll(async () => (await canvasSize(page)).w, { timeout: 15_000 })
		.toBeLessThan(480);
	const shape = await canvasSize(page);
	expect(Math.abs(shape.w / shape.h - 21 / 29.7) * shape.h).toBeLessThanOrEqual(
		1,
	);

	// the choice is kept for the photo and comes back after a reload
	await expect
		.poll(async () =>
			page.evaluate(() => localStorage.getItem("atelier-web-sizes")),
		)
		.toContain('"a4"');
	await page.reload();
	await expect(page.getByTestId("photo-canvas")).toBeVisible({
		timeout: 30_000,
	});
	await expect.poll(() => canvasSize(page)).toEqual(shape);
	await studio.tool("grid");
	await expect(preset(page, "a4")).toHaveAttribute("aria-checked", "true");
	await expect(cut(page)).toBeChecked();

	// the cut off shows the whole photo
	await page.getByTestId("size-cut").click();
	await expect(cut(page)).not.toBeChecked();
	await expect.poll(() => canvasSize(page)).toEqual({ w: 480, h: 640 });
});

test("test_paper_custom_and_grid_cell_fact", async ({ studio }) => {
	const { page } = studio;
	await studio.openSynthetic(480, 640, "custom.png");
	await studio.layer("grid", true);
	// the Grid starts at 5 cm squares; the fact line names the step
	await expect(page.getByTestId("size-fact")).toHaveText(
		"30 × 40 cm. Grid cell: 5 cm.",
	);
	// typing a width makes the size custom (no chip is lit); a number out of range is clamped, never a crash
	const width = page.getByTestId("size-width").locator("input");
	await width.fill("500");
	await expect(
		page.locator("[data-testid=size-preset][aria-checked=true]"),
	).toHaveCount(0);
	await expect(page.getByTestId("size-fact")).toContainText("300 × 40 cm");
	await width.fill("12");
	await expect(page.getByTestId("size-fact")).toContainText("12 × 40 cm");
	// a 0 or negative side is kept to the 1 cm minimum, and the box and the fact line agree
	for (const bad of ["0", "-5"]) {
		await width.fill(bad);
		await width.blur();
		await expect(width).toHaveValue("1");
		await expect(page.getByTestId("size-fact")).toContainText("1 × 40 cm");
		await width.fill("12");
		await width.blur();
	}
});
