// The paint calibration in the My paints card. A drawn picture of flat swatches (a warm paper, a
// red paint that is not the catalogue red, the same paint mixed with white, and a dark patch) stands
// for the photo of a painter's swatches. The test takes the three samples, saves the fit, checks the
// saved fit and that a recipe changes, then resets it. A second test checks the picker turning on by
// itself, Esc, and the plain message for a paper that is darker than the paint. No private photo.
import type { Page } from "@playwright/test";
import { fittedSpectrum } from "../src/features/picker/fit";
import { PAINTS, seenXyz } from "../src/features/picker/mix";
import { encodeOf, linearOf, rgbOfXyz } from "../src/features/picker/spectral";
import { box, expect, KEYS, type Studio, stored, test } from "./studio";

/** The red of this painter: the catalogue red, bent and a little weaker. */
const TRUE_FIT = { a: -0.18, b: 0.25, c: 0.06, strength: 0.2 };
/** A warm lamp: each linear channel is scaled, so the paper is not white in the picture. */
const LAMP = [0.92, 0.85, 0.7];

const WHITE = PAINTS[0] as (typeof PAINTS)[number];
const RED = PAINTS.find((p) => p.id === "red") as (typeof PAINTS)[number];

/** A screen color as the camera sees it under the lamp, as `rgb(r, g, b)`. */
const lit = (rgb: readonly number[]) =>
	`rgb(${rgb.map((c, k) => Math.round(encodeOf(linearOf(c) * (LAMP[k] as number)))).join(", ")})`;

const spectrum = fittedSpectrum(RED.spectrum, TRUE_FIT);
const PAPER = lit([255, 255, 255]);
const PAINT = lit(
	rgbOfXyz(
		seenXyz([{ spectrum, strength: TRUE_FIT.strength, share: 1 }]),
	) as unknown as number[],
);
const TINT = lit(
	rgbOfXyz(
		seenXyz([
			{ spectrum, strength: TRUE_FIT.strength, share: 0.2 },
			{ spectrum: WHITE.spectrum, strength: 1, share: 0.8 },
		]),
	) as unknown as number[],
);
const SHADOW = "rgb(40, 40, 40)";

/** Draws five flat bands, left to right: a gray one that the photo panel covers, then paper, paint,
 * paint with white (1:4) and shadow. */
async function swatches(studio: Studio, name: string) {
	const body = `
		const colors = ${JSON.stringify(["rgb(128, 128, 128)", PAPER, PAINT, TINT, SHADOW])};
		colors.forEach((c, i) => {
			g.fillStyle = c;
			g.fillRect(i * 160, 0, 160, 600);
		});`;
	await studio.openCanvas(
		800,
		600,
		name,
		new Function("g", body) as (g: CanvasRenderingContext2D) => void,
	);
}

/** Clicks the photo on a band (0 paper, 1 paint, 2 paint with white, 3 shadow), near its top: clear
 * of the photo panel on the left and of the docked card at the bottom right. */
async function clickBand(page: Page, i: number) {
	const b = await box(page, "photo-canvas");
	await page.mouse.click(
		b.x + (b.width * (i + 1.5)) / 5,
		b.y + b.height * 0.12,
	);
}

const hexOf = (css: string) =>
	`#${(css.match(/\d+/g) as string[])
		.map((n) => Number(n).toString(16).padStart(2, "0"))
		.join("")}`;

test("test_calibrate_takes_three_samples_saves_a_fit_and_changes_the_recipe", async ({
	studio,
}) => {
	const { page } = studio;
	await swatches(studio, "swatches.png");

	// the recipe of the red swatch before: the picker holds it
	await page.getByTestId("tool-picker").click();
	await clickBand(page, 1);
	const card = page.getByTestId("picker-card");
	await expect(card).toHaveAttribute("data-pinned", "true");
	await expect(card).toHaveAttribute("data-color", hexOf(PAINT));
	const errorBefore = Number(await card.getAttribute("data-error"));
	const mixBefore = await card.getAttribute("data-mix");
	await page.keyboard.press("Escape");
	await expect(page.getByTestId("picker-mark")).toHaveCount(0);

	// the card of My paints: pick the red and the 1:4 mix
	await page.getByTestId("tool-paints").click();
	await expect(page.getByTestId("calibrate-panel")).toHaveAttribute(
		"data-where",
		"card",
	);
	await page.getByTestId("calibrate-paint").selectOption("red");
	await expect(page.getByTestId("calibrate-save")).toBeDisabled();
	await expect(page.getByTestId("calibrate-status")).toHaveAttribute(
		"data-saved",
		"false",
	);
	await page.getByTestId("calibrate-take-paper").click();
	await expect(page.getByTestId("calibrate-take-paper")).toHaveAttribute(
		"data-armed",
		"true",
	);
	// the click on the photo takes the sample and shuts the card; the calibration docks
	await clickBand(page, 0);
	const dock = page.getByTestId("calibrate-dock");
	await expect(dock).toBeVisible();
	await expect(page.getByTestId("calibrate-panel")).toHaveAttribute(
		"data-where",
		"dock",
	);
	await expect(page.getByTestId("calibrate-taken-paper")).toHaveAttribute(
		"data-color",
		hexOf(PAPER),
	);
	// the picker did not hold a card for that click
	await expect(page.getByTestId("picker-card")).toHaveCount(0);

	// a click with no Take waiting does nothing; Esc stops a waiting Take
	await clickBand(page, 1);
	await expect(page.getByTestId("calibrate-taken-paint")).toHaveAttribute(
		"data-color",
		"",
	);
	await page.getByTestId("calibrate-take-paint").click();
	await expect(page.getByTestId("calibrate-take-paint")).toHaveAttribute(
		"data-armed",
		"true",
	);
	await page.keyboard.press("Escape");
	await expect(page.getByTestId("calibrate-take-paint")).toHaveAttribute(
		"data-armed",
		"false",
	);

	await page.getByTestId("calibrate-take-paint").click();
	await clickBand(page, 1);
	await expect(page.getByTestId("calibrate-taken-paint")).toHaveAttribute(
		"data-color",
		hexOf(PAINT),
	);
	await page.getByTestId("calibrate-take-tint").click();
	await clickBand(page, 2);
	await expect(page.getByTestId("calibrate-taken-tint")).toHaveAttribute(
		"data-color",
		hexOf(TINT),
	);

	// all three are in: before and after, and the color difference left
	const result = page.getByTestId("calibrate-result");
	await expect(result).toBeVisible();
	for (const part of ["masstone", "tint"]) {
		for (const kind of ["sample", "before", "after"])
			await expect(page.getByTestId(`calibrate-${kind}-${part}`)).toBeVisible();
		const left = Number(
			await page
				.getByTestId(`calibrate-compare-${part}`)
				.getAttribute("data-error"),
		);
		expect(left, `${part} difference left`).toBeLessThan(1.5);
	}
	await expect(page.getByTestId("calibrate-save")).toBeEnabled();

	// save: the fit is stored for the red and for no other paint
	await page.getByTestId("calibrate-save").click();
	await expect(page.getByTestId("calibrate-status")).toHaveAttribute(
		"data-saved",
		"true",
	);
	await expect
		.poll(async () => Object.keys(await stored(page, KEYS.paintFits, {})))
		.toEqual(["red"]);
	const fit = (await stored(page, KEYS.paintFits)).red;
	for (const k of ["a", "b", "c", "strength"])
		expect(Number.isFinite(fit[k]), k).toBe(true);
	// it is close to the bend that made the picture
	expect(fit.strength).toBeGreaterThan(TRUE_FIT.strength / 1.6);
	expect(fit.strength).toBeLessThan(TRUE_FIT.strength * 1.6);

	// the recipe of the red swatch now: the fitted red makes it, and the error is smaller
	await page.getByTestId("calibrate-close").click();
	await expect(page.getByTestId("calibrate-dock")).toHaveCount(0);
	await clickBand(page, 1);
	await expect(card).toHaveAttribute("data-pinned", "true");
	const errorAfter = Number(await card.getAttribute("data-error"));
	expect(errorAfter).toBeLessThan(errorBefore);
	expect(errorAfter).toBeLessThan(1.5);
	expect(await card.getAttribute("data-mix")).not.toBe(mixBefore);
	await expect(page.getByTestId("picker-red")).toHaveAttribute(
		"data-parts",
		/^[1-9]\d*$/,
	);

	// the fit stays after a reload and the menu says so
	await page.reload();
	await page.getByTestId("tool-paints").click();
	await expect(page.getByTestId("paint-fit-red")).toBeVisible();
	await page.getByTestId("calibrate-paint").selectOption("red");
	await expect(page.getByTestId("calibrate-status")).toHaveAttribute(
		"data-saved",
		"true",
	);

	// reset takes the fit away, for this paint only
	await page.getByTestId("calibrate-reset").click();
	await expect(page.getByTestId("paint-fit-red")).toHaveCount(0);
	await expect(page.getByTestId("calibrate-reset")).toBeDisabled();
	await expect.poll(() => stored(page, KEYS.paintFits, {})).toEqual({});
});

test("test_calibrate_turns_the_picker_on_and_refuses_a_paper_darker_than_the_paint", async ({
	studio,
}) => {
	const { page } = studio;
	await swatches(studio, "shadow.png");
	const toggle = page.getByTestId("tool-picker");
	await expect(toggle).toHaveAttribute("aria-pressed", "false");

	await page.getByTestId("tool-paints").click();
	await page.getByTestId("calibrate-paint").selectOption("red");
	await page.getByTestId("calibrate-ratio").getByRole("radio").nth(1).click();
	await page.getByTestId("calibrate-take-paper").click();
	// a Take turns the picker on, and the card gives way to the docked one
	await expect(toggle).toHaveAttribute("aria-pressed", "true");
	const dock = page.getByTestId("calibrate-dock");
	await expect(dock).toBeVisible();
	await expect(page.getByTestId("calibrate-take-paper")).toHaveAttribute(
		"data-armed",
		"true",
	);
	await expect(page.getByTestId("calibrate-hint")).toContainText(
		"bare white paper",
	);

	// the paper is taken from the dark patch, the paint and the tint as they are
	await clickBand(page, 3);
	await page.getByTestId("calibrate-take-paint").click();
	await clickBand(page, 1);
	await page.getByTestId("calibrate-take-tint").click();
	await clickBand(page, 2);
	const message = page.getByTestId("calibrate-message");
	await expect(message).toContainText("darker than the paint");
	await expect(page.getByTestId("calibrate-result")).toHaveCount(0);
	await expect(page.getByTestId("calibrate-save")).toBeDisabled();
	expect(await stored(page, KEYS.paintFits, {})).toEqual({});

	// a better paper clears the message; clear samples empties the three
	await page.getByTestId("calibrate-take-paper").click();
	await clickBand(page, 0);
	await expect(message).toHaveCount(0);
	await expect(page.getByTestId("calibrate-result")).toBeVisible();
	await page.getByTestId("calibrate-clear").click();
	for (const kind of ["paper", "paint", "tint"])
		await expect(page.getByTestId(`calibrate-taken-${kind}`)).toHaveAttribute(
			"data-color",
			"",
		);

	// close ends the calibration; the picker holds colors again
	await page.getByTestId("calibrate-close").click();
	await expect(dock).toHaveCount(0);
	await clickBand(page, 1);
	await expect(page.getByTestId("picker-card")).toHaveAttribute(
		"data-pinned",
		"true",
	);
});
