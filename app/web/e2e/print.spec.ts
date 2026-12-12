// Print PDF: the card in the bottom bar picks the sheet, says the dpi (and warns under 150 dpi),
// offers Tile or Fit for a picture too big for the sheet, and saves a PDF made on the device with
// no network call. The saved files go to `.agents/print-e2e/` for a look with poppler.
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./studio";

const OUT = join(process.cwd(), "../../.agents/print-e2e");

/** Sets a custom paper size in the Grid card. */
async function paper(page: Page, w: number, h: number) {
	const width = page.getByTestId("size-width").locator("input");
	const height = page.getByTestId("size-height").locator("input");
	await width.fill(String(w));
	await width.blur();
	await height.fill(String(h));
	await height.blur();
	await expect(page.getByTestId("size-fact")).toContainText(`${w} × ${h} cm`);
}

/** Presses Save PDF, keeps the file and gives its name and bytes; fails on any network call. */
async function save(page: Page) {
	// the app may load its own code files (the picker chunk loads a moment after a photo opens);
	// anything sent out (not a GET) or to another host is a network call the print must not make
	const calls: string[] = [];
	const origin = new URL(page.url()).origin;
	const watch = (r: { url: () => string; method: () => string }) => {
		const url = r.url();
		if (url.startsWith("blob:") || url.startsWith("data:")) return;
		if (r.method() !== "GET" || new URL(url).origin !== origin)
			calls.push(`${r.method()} ${url}`);
	};
	page.on("request", watch);
	const [download] = await Promise.all([
		page.waitForEvent("download", { timeout: 60_000 }),
		page.getByTestId("print-save").click(),
	]);
	await expect(page.getByTestId("print-done")).toBeVisible();
	page.off("request", watch);
	mkdirSync(OUT, { recursive: true });
	const name = download.suggestedFilename();
	const path = join(OUT, name);
	await download.saveAs(path);
	expect(calls).toEqual([]);
	return { name, bytes: readFileSync(path) };
}

test("test_print_pdf_saves_20x20_on_one_a4_page_with_the_dpi_line", async ({
	studio,
}) => {
	const { page } = studio;
	await studio.openSynthetic(480, 480, "print-test.png");
	await studio.layer("grid", true);
	await paper(page, 20, 20);
	await page.getByTestId("tool-print").click();
	await expect(page.getByTestId("print-fact")).toContainText(
		"20 × 20 cm at true size on one A4 page",
	);
	// 480 px over 20 cm is 61 dpi: a warning, and Save stays on
	await expect(page.getByTestId("print-dpi")).toHaveAttribute("data-dpi", "61");
	await expect(page.getByTestId("print-dpi")).toHaveAttribute(
		"data-soft",
		"true",
	);
	await expect(page.getByTestId("print-dpi")).toContainText("look soft");
	await expect(page.getByTestId("print-save")).toBeEnabled();
	await expect(page.getByTestId("print-preview")).toBeVisible();
	const { name, bytes } = await save(page);
	expect(name).toBe("print-test-20x20cm-A4.pdf");
	expect(bytes.subarray(0, 8).toString("latin1")).toBe("%PDF-1.4");
	expect(bytes.toString("latin1").match(/\/Type \/Page /g)?.length).toBe(1);
});

test("test_print_pdf_tiles_or_fits_50x70_on_a4", async ({ studio }) => {
	const { page } = studio;
	await studio.openSynthetic(500, 700, "big.png");
	await studio.layer("grid", true);
	await paper(page, 50, 70);
	await page.getByTestId("tool-print").click();
	await page
		.getByTestId("print-sheet")
		.getByRole("radio", { name: "A4" })
		.click();
	await expect(page.getByTestId("print-mode")).toBeVisible();
	await expect(page.getByTestId("print-fact")).toContainText(
		"9 pages at 100% (3 across, 3 down), and an overview page",
	);
	const tiles = await save(page);
	expect(tiles.name).toBe("big-50x70cm-A4-tiles.pdf");
	expect(tiles.bytes.toString("latin1").match(/\/Type \/Page /g)?.length).toBe(
		10,
	);
	await page
		.getByTestId("print-mode")
		.getByRole("radio", { name: "Fit" })
		.click();
	await expect(page.getByTestId("print-fact")).toContainText(
		"one page at 1 : 2.8",
	);
	// 500 px printed 18 cm wide: 71 dpi
	await expect(page.getByTestId("print-dpi")).toHaveAttribute("data-dpi", "71");
	const fit = await save(page);
	expect(fit.name).toBe("big-50x70cm-A4-fit.pdf");
	expect(fit.bytes.toString("latin1").match(/\/Type \/Page /g)?.length).toBe(1);
	// the choice is kept on this device
	await expect
		.poll(() => page.evaluate(() => localStorage.getItem("atelier-web-print")))
		.toContain('"mode":"fit"');
});
