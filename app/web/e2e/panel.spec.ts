// What the base, the switches, the Grid opacity and the knobs do to the canvases.
import type { Page } from "@playwright/test";
import { box, expect, MAIN_PHOTO, readCanvas, setRange, test } from "./studio";

/** Presses the mouse down on the middle of the See photo button, and leaves it down. */
async function pressHold(page: Page) {
	const b = await box(page, "photo-hold");
	await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
	await page.mouse.down();
}

test("test_bare_photo_on_open", async ({ studio }) => {
	const { page } = studio;
	await studio.open(MAIN_PHOTO);
	await expect(page.getByTestId("photo-canvas")).toBeVisible();
	await expect(page.locator("[data-testid^=layer-canvas-]")).toHaveCount(0);
});

test("test_base_is_one_choice", async ({ studio }) => {
	const { page } = studio;
	await studio.open(MAIN_PHOTO);
	await studio.tool("base");
	await expect(page.getByTestId("base").getByRole("radio")).toHaveText([
		"Photo",
		"Values",
		"Shapes",
		"Charcoal",
	]);
	await expect(page.getByTestId("values-preset")).toHaveCount(0);
	await studio.base("values");
	await expect(page.getByTestId("values-preset")).toBeVisible();
	await expect(page.getByTestId("values-tint")).toHaveCount(0);
	await expect(page.getByTestId("shapes-detail")).toHaveCount(0);
	await studio.base("shapes");
	await expect(page.getByTestId("shapes-detail")).toBeVisible();
	await expect(page.getByTestId("shapes-mixes")).toBeVisible();
	await expect(page.getByTestId("shapes-numbers")).toBeVisible();
	// the cut Paint step is gone
	await expect(page.getByTestId("shapes-step")).toHaveCount(0);
	await expect(page.getByTestId("values-preset")).toHaveCount(0);
	await expect(page.locator("[data-testid^=layer-canvas-]")).toHaveCount(1);
});

test("test_charcoal_draws_and_its_knobs_redraw", async ({ studio }) => {
	const { page } = studio;
	await studio.open(MAIN_PHOTO);
	await studio.base("charcoal");
	await expect(page.getByTestId("charcoal-style")).toBeVisible();
	for (const id of ["grain", "edges", "smudge"]) {
		await expect(page.getByTestId(`charcoal-${id}`)).toBeVisible();
	}
	// no legend: charcoal has no tones, and the other bases' controls are gone
	await expect(page.getByTestId("legend")).toHaveCount(0);
	await expect(page.getByTestId("values-preset")).toHaveCount(0);
	await expect(page.getByTestId("shapes-detail")).toHaveCount(0);
	const vine = await studio.stats("layer-canvas-base");
	// each style is its own picture, and a knob changes the picture too
	await studio.knob("charcoal-style", 3);
	const toned = await studio.stats("layer-canvas-base");
	expect(toned.hash).not.toBe(vine.hash);
	await studio.knob("charcoal-style", 0);
	await studio.knob("charcoal-grain", 0);
	const smooth = await studio.stats("layer-canvas-base");
	expect(smooth.hash).not.toBe(vine.hash);
	await expect(page.getByTestId("error")).toHaveCount(0);
});

test("test_values_has_a_gray_preset_that_draws_a_plain_gray_picture", async ({
	studio,
}) => {
	const { page } = studio;
	await studio.open(MAIN_PHOTO);
	await studio.base("values");
	await expect(page.getByTestId("values-preset").getByRole("radio")).toHaveText(
		["Notan", "Three", "Five", "Families", "Gray"],
	);
	await studio.knob("values-preset", 4);
	// Detail has no effect on Gray, so it is off
	await expect(
		page.locator("[data-testid=values-detail] input[type=range]"),
	).toBeDisabled();
	// every opaque pixel is gray: red, green and blue agree
	const off = await readCanvas(page, "layer-canvas-base", ({ data: d }) => {
		let n = 0;
		for (let i = 0; i < d.length; i += 4)
			if (d[i] !== d[i + 1] || d[i] !== d[i + 2]) n++;
		return n;
	});
	expect(off).toBe(0);
});

test("test_legend_shows_munsell_values", async ({ studio }) => {
	const { page } = studio;
	await studio.open(MAIN_PHOTO);
	await expect(page.getByTestId("legend")).toHaveCount(0);
	await studio.base("values");
	const swatches = page.getByTestId("legend-swatch");
	await expect(swatches.first()).toBeVisible();
	const n = await swatches.count();
	expect(n).toBeGreaterThanOrEqual(2);
	await expect(swatches).toHaveText(Array.from({ length: n }, () => /^V\d+$/));
	await expect(page.getByLabel("Value legend")).toBeVisible();
	const lum = async (i: number) => {
		const rgb = await swatches
			.nth(i)
			.evaluate((el) => getComputedStyle(el).backgroundColor);
		const [r, g, b] = (rgb.match(/\d+/g) ?? []).map(Number);
		return r + g + b;
	};
	// darkest first, as the Munsell scale runs
	expect(await lum(0)).toBeLessThan(await lum(n - 1));
	// Shapes lists its mixes, numbered 1 to M, darkest first
	await studio.base("shapes");
	await expect(page.getByTestId("layer-canvas-base")).toBeVisible();
	await expect(page.getByLabel("Value legend")).toHaveCount(0);
	const mixes = page.getByLabel("Mixes");
	await expect(mixes.getByTestId("legend-swatch").first()).toBeVisible();
	const m = await mixes.getByTestId("legend-swatch").count();
	expect(m).toBeGreaterThanOrEqual(2);
	await expect(mixes.getByTestId("legend-swatch")).toHaveText(
		Array.from({ length: m }, (_, i) => String(i + 1)),
	);
});

test("test_shapes_numbers_show_on_the_stage_and_the_switch_hides_them", async ({
	studio,
}) => {
	const { page } = studio;
	await studio.openSynthetic();
	await studio.base("shapes");
	const numbers = page.getByTestId("shape-number");
	// no number before Shapes is drawn would be a pass for the wrong reason: wait for the first
	await expect(numbers.first()).toBeVisible({ timeout: 30_000 });
	// the fact line counts the shapes and the mixes
	await expect(page.getByTestId("shapes-facts")).toHaveText(
		/^\d+ shapes?, \d+ mixes?$/,
	);
	// each number is a mix number of the legend; the overlay takes no mouse
	const m = await page.getByLabel("Mixes").getByTestId("legend-swatch").count();
	const texts = await numbers.allTextContents();
	for (const t of texts) {
		expect(Number(t)).toBeGreaterThanOrEqual(1);
		expect(Number(t)).toBeLessThanOrEqual(m);
	}
	await expect(page.getByTestId("shape-numbers")).toHaveCSS(
		"pointer-events",
		"none",
	);
	// the switch off hides them, and does not draw again
	const prev = await studio.stamp();
	await studio.tool("base");
	await page.getByTestId("shapes-numbers").click();
	await expect(numbers).toHaveCount(0);
	await expect(page.getByTestId("shape-numbers")).toHaveCount(0);
	expect(await studio.stamp()).toBe(prev);
	// the switch on brings them back
	await page.getByTestId("shapes-numbers").click();
	await expect(numbers.first()).toBeVisible();
	// the Values base has no numbers
	await studio.base("values");
	await expect(numbers).toHaveCount(0);
});

test("test_legend_color_is_held_in_the_paint_mix_card", async ({ studio }) => {
	const { page } = studio;
	await studio.open(MAIN_PHOTO);
	await studio.base("values");
	const swatches = page.getByTestId("legend-swatch");
	await expect(swatches.first()).toBeVisible();
	const bg = (el: Element) => getComputedStyle(el).backgroundColor;
	const first = await swatches.first().evaluate(bg);
	await swatches.first().getByRole("button").click();
	// there is no full screen zoom any more: the paint mix card shows, and no bar card is open
	await expect(page.getByTestId("swatch-zoom")).toHaveCount(0);
	await expect(page.getByTestId("tool-popup")).toHaveCount(0);
	const card = page.getByTestId("picker-card");
	await expect(card).toBeVisible();
	await expect(card).toHaveAttribute("data-pinned", "true");
	await expect(page.getByTestId("tool-picker")).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	expect(await page.getByTestId("picker-swatch").evaluate(bg)).toBe(first);
	await expect(card.getByRole("heading")).toHaveText(/^Paint mix · V\d+$/);
	// a legend color has no photo spot, so no sample area
	await expect(page.getByTestId("picker-area")).toHaveCount(0);
	// another swatch replaces it; Esc and the close button let go
	await swatches.nth(1).getByRole("button").click();
	expect(await page.getByTestId("picker-swatch").evaluate(bg)).toBe(
		await swatches.nth(1).evaluate(bg),
	);
	await page.keyboard.press("Escape");
	await expect(page.getByTestId("picker-copy")).toHaveCount(0);
});

test("test_opacity_changes_the_canvas_style", async ({ studio }) => {
	const { page } = studio;
	await studio.open(MAIN_PHOTO);
	await studio.layer("grid", true);
	await studio.opacity("grid", 40);
	await expect(page.getByTestId("layer-canvas-grid")).toHaveCSS(
		"opacity",
		"0.4",
	);
});

test("test_knob_redraws_its_layer_only", async ({ studio }) => {
	await studio.open(MAIN_PHOTO);
	await studio.base("values");
	await studio.layer("grid", true);
	const base = await studio.stats("layer-canvas-base");
	const grid = await studio.stats("layer-canvas-grid");
	await studio.knob("values-preset", 3);
	const base2 = await studio.stats("layer-canvas-base");
	const grid2 = await studio.stats("layer-canvas-grid");
	expect(base2.hash).not.toBe(base.hash);
	expect(grid2.hash).toBe(grid.hash);
});

test("test_photo_hold_hides_layers", async ({ studio }) => {
	const { page } = studio;
	await studio.open(MAIN_PHOTO);
	await studio.base("values");
	const canvas = page.getByTestId("layer-canvas-base");
	await expect(canvas).toBeVisible();
	await pressHold(page);
	await expect(canvas).toBeHidden();
	await page.waitForTimeout(350);
	await page.mouse.up();
	await expect(canvas).toBeVisible();
	await expect(page.getByTestId("photo-hold")).not.toHaveAttribute(
		"data-latched",
		"true",
	);
});

test("test_photo_tap_keeps_the_bare_photo_until_the_next_tap", async ({
	studio,
}) => {
	const { page } = studio;
	await studio.open(MAIN_PHOTO);
	await studio.base("values");
	const canvas = page.getByTestId("layer-canvas-base");
	const hold = page.getByTestId("photo-hold");
	await expect(canvas).toBeVisible();
	await hold.click();
	await expect(canvas).toBeHidden();
	await expect(hold).toHaveAttribute("data-latched", "true");
	await page.mouse.move(5, 5);
	await expect(canvas).toBeHidden();
	await hold.click();
	await expect(canvas).toBeVisible();
	await expect(hold).not.toHaveAttribute("data-latched", "true");
});

test("a press that leaves the See photo button does not keep the photo on", async ({
	studio,
}) => {
	const { page } = studio;
	await studio.open(MAIN_PHOTO);
	await studio.base("values");
	const canvas = page.getByTestId("layer-canvas-base");
	const hold = page.getByTestId("photo-hold");
	await pressHold(page);
	await expect(canvas).toBeHidden();
	await page.mouse.move(5, 5);
	await page.mouse.up();
	await expect(canvas).toBeVisible();
	await expect(hold).not.toHaveAttribute("data-latched", "true");
});

test("a kept-on See photo is off again on another photo", async ({
	studio,
}) => {
	const { page } = studio;
	await studio.openSynthetic(480, 640, "one.png");
	await studio.base("values");
	const hold = page.getByTestId("photo-hold");
	await hold.click();
	await expect(hold).toHaveAttribute("data-latched", "true");
	await studio.openSynthetic(320, 480, "two.png");
	await expect(hold).not.toHaveAttribute("data-latched", "true");
	await expect(page.getByTestId("layer-canvas-base")).toBeVisible();
});

test("the Photo base takes the base canvas away", async ({ studio }) => {
	const { page } = studio;
	await studio.open(MAIN_PHOTO);
	await studio.base("shapes");
	await studio.base("photo");
	await expect(page.getByTestId("layer-canvas-base")).toHaveCount(0);
});

test("a layer stays on screen while a knob redraws it", async ({ studio }) => {
	const { page } = studio;
	await studio.openSynthetic();
	await studio.layer("grid", true);
	const prev = await studio.stamp();
	await setRange(page.locator("[data-testid=grid-step] input[type=range]"), 7);
	await expect(page.getByTestId("layer-canvas-grid")).toHaveCount(1);
	await studio.waitDraw(prev);
	await expect(page.getByTestId("layer-canvas-grid")).toHaveCount(1);
});
