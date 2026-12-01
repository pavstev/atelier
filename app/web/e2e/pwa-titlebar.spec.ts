// An installed app with Window Controls Overlay draws its own title bar: the logo and the
// photo list buttons sit in it, the side panel starts under it, and the buttons go back into the panel
// when the native title bar is shown again. Headless Chromium has no installed app and no way to set
// the display mode, so the test stands in for it: `window.__wco(true|false)` makes the page's
// `matchMedia` report the mode, fires the change event and switches the `display-mode` media rules of
// the style sheets on or off. The env() title bar values are then missing, so the CSS falls back to
// a 3 rem bar.
import { box, expect, overlay, STAND_IN, test } from "./studio";

const BUTTONS = ["photo-add", "photo-search-toggle"];

test("test_the_photo_buttons_move_into_the_title_bar_and_back", async ({
	studio,
}) => {
	const { page } = studio;
	await page.addInitScript(STAND_IN);
	await page.setViewportSize({ width: 1200, height: 800 });
	await page.reload();
	// a normal tab: the buttons are in the panel and the slot is hidden
	await expect(page.getByTestId("titlebar-tools")).toBeHidden();
	for (const id of BUTTONS)
		await expect(page.getByTestId("files").getByTestId(id)).toBeVisible();

	await overlay(page, true);
	const slot = page.getByTestId("titlebar-tools");
	for (const id of BUTTONS) await expect(slot.getByTestId(id)).toBeVisible();
	await expect(page.getByTestId("files").getByTestId("photo-add")).toHaveCount(
		0,
	);

	// one row in the bar: level with the logo, inside the bar height, the panel under it
	const logo = await box(page, "logo");
	const files = await box(page, "files");
	const add = await box(page, "photo-add");
	const search = await box(page, "photo-search-toggle");
	expect(add.y + add.height / 2).toBeCloseTo(logo.y + logo.height / 2, 0);
	expect(add.x).toBeGreaterThan(logo.x + logo.width);
	expect(search.y + search.height).toBeLessThanOrEqual(files.y);
	expect(files.y).toBeGreaterThan(logo.y + logo.height);
	// the last button ends at the panel's right edge
	expect(files.x + files.width - (search.x + search.width)).toBeLessThan(20);

	// the buttons still work from the bar
	await page.getByTestId("photo-search-toggle").click();
	await expect(page.getByTestId("photo-search")).toBeVisible();

	// the native title bar shown again: the buttons go back into the panel
	await overlay(page, false);
	for (const id of BUTTONS)
		await expect(page.getByTestId("files").getByTestId(id)).toBeVisible();
	await expect(page.getByTestId("titlebar-tools")).toBeHidden();
});
