// Every control you can see can also be pressed: nothing lies on top of it. The test walks the
// shells (a browser tab, an installed app with Window Controls Overlay, the Mac app in a window and
// in full screen), the side panel open and hidden, a few window sizes and the open cards. In each
// case it asks the page which element is on top at five points of every visible control. An open
// pop-up may lie over other controls; nothing else may. The logo, the Mac window buttons and the grid
// labels keep clear of each other and of the controls. The Mac app is played by a stand-in:
// `__TAURI_INTERNALS__` makes the page take the Mac shell, and `data-full` on <html> is full screen.
import type { Page } from "@playwright/test";
import { PANEL_MIN } from "../src/features/tools/settings";
import { box, expect, KEYS, overlay, STAND_IN, store, test } from "./studio";

type Shell = "web" | "wco" | "mac" | "mac-full";

/** Every visible control that is not on top at one of five points of its visible part. */
function covered(page: Page) {
	return page.evaluate(() => {
		const SELECT =
			'button, a[href], input:not([type="hidden"]):not([type="file"]), select, textarea, [role="button"], [role="slider"], [role="switch"], [role="checkbox"], [role="radio"], [role="menuitem"], [role="menuitemradio"], [role="option"], [role="tab"]';
		// an open pop-up lies over the page on purpose
		const POPUP =
			'[data-testid="tool-popup"], [role="menu"], [role="dialog"], [role="listbox"]';
		const name = (el: Element) => {
			const id = el.closest("[data-testid]")?.getAttribute("data-testid");
			const label =
				el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 24);
			return `${el.tagName.toLowerCase()}[${id ?? "?"}] ${label ?? ""}`.trim();
		};
		const bad: string[] = [];
		for (const el of document.querySelectorAll(SELECT)) {
			const s = getComputedStyle(el);
			if (s.visibility === "hidden" || s.pointerEvents === "none") continue;
			if (el.closest("[inert], [aria-hidden='true'], [data-exiting]")) continue;
			// the visible part: the window and every clipping parent (a list scrolls its rows away)
			const r = el.getBoundingClientRect();
			let left = Math.max(r.left, 0);
			let top = Math.max(r.top, 0);
			let right = Math.min(r.right, innerWidth);
			let bottom = Math.min(r.bottom, innerHeight);
			for (let c = el.parentElement; c && c !== document.body; ) {
				if (getComputedStyle(c).overflow !== "visible") {
					const b = c.getBoundingClientRect();
					left = Math.max(left, b.left);
					top = Math.max(top, b.top);
					right = Math.min(right, b.right);
					bottom = Math.min(bottom, b.bottom);
				}
				c = c.parentElement;
			}
			if (right - left < 4 || bottom - top < 4) continue;
			const inPopup = el.closest(POPUP) !== null;
			for (const [fx, fy] of [
				[0.5, 0.5],
				[0.2, 0.3],
				[0.8, 0.3],
				[0.2, 0.7],
				[0.8, 0.7],
			]) {
				const hit = document.elementFromPoint(
					left + (right - left) * fx,
					top + (bottom - top) * fy,
				);
				if (hit && (hit === el || el.contains(hit))) continue;
				// a label that wraps its input is the same control
				if (hit?.closest("label")?.contains(el)) continue;
				if (!inPopup && hit?.closest(POPUP)) continue;
				bad.push(`${name(el)} under ${hit ? name(hit) : "nothing"}`);
				break;
			}
		}
		return [...new Set(bad)];
	});
}

/**
 * Every visible control that lies under the logo, and, in the Mac app, every control and the logo
 * under the window buttons (red, yellow, green at the top left; `trafficLightPosition` in
 * tauri.conf.json). Full screen counts too: macOS shows the buttons when the pointer reaches the top.
 * The grid labels count as controls here, and in a title row shell (`strip` px tall) they stay under it.
 */
function clashes(page: Page, shell: Shell) {
	const mac = shell === "mac" || shell === "mac-full";
	const strip = shell === "web" ? 0 : 48;
	return page.evaluate(
		([mac, strip]) => {
			const keep: [string, DOMRect][] = [];
			const logo = document.querySelector('[data-testid="logo"] svg');
			const mark = logo?.getBoundingClientRect();
			if (mark) keep.push(["logo", mark]);
			const lights = new DOMRect(0, 0, 84, 44);
			if (mac) keep.push(["window buttons", lights]);
			const bad: string[] = [];
			if (mac && mark && mark.left < lights.right && mark.top < lights.bottom)
				bad.push("the logo under the window buttons");
			const SELECT =
				'button, a[href], input:not([type="hidden"]):not([type="file"]), select, textarea, [role="button"], [role="slider"], [role="switch"], [role="checkbox"], [role="radio"], [role="menuitem"], [role="option"], [role="tab"], [data-testid^="grid-label-"]';
			for (const el of document.querySelectorAll(SELECT)) {
				const r = el.getBoundingClientRect();
				if (r.width < 2 || r.height < 2) continue;
				if (getComputedStyle(el).visibility === "hidden") continue;
				if (el.matches('[data-testid^="grid-label-"]') && r.top < strip)
					bad.push(`${el.textContent} grid label in the title row`);
				for (const [what, k] of keep)
					if (
						r.left < k.right &&
						k.left < r.right &&
						r.top < k.bottom &&
						k.top < r.bottom
					)
						bad.push(
							`${el.closest("[data-testid]")?.getAttribute("data-testid") ?? el.tagName} under the ${what}`,
						);
			}
			return [...new Set(bad)];
		},
		[mac, strip] as const,
	);
}

const markFull = (page: Page) =>
	page.evaluate(() => document.documentElement.setAttribute("data-full", ""));

async function setShell(page: Page, shell: Shell, narrow = false) {
	if (shell === "mac" || shell === "mac-full")
		await page.addInitScript(() => {
			(window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
		});
	if (shell === "wco") await page.addInitScript(STAND_IN);
	if (narrow)
		await store(page, KEYS.layout, {
			panels: { left: false },
			widths: { left: PANEL_MIN.left },
		});
	await page.reload();
	await page.getByTestId("files").waitFor({ state: "attached" });
	if (shell === "wco") await overlay(page, true);
	if (shell === "mac-full") await markFull(page);
}

/** Presses a control with the keyboard: the test looks for covered controls, it does not trip on them. */
async function press(page: Page, testid: string) {
	await page.getByTestId(testid).focus();
	await page.keyboard.press("Enter");
}

/** Shows or hides the side panel with its key. */
async function panel(page: Page, open: boolean) {
	const files = page.getByTestId("files");
	if ((await files.getAttribute("data-collapsed")) === String(!open)) return;
	// the key works only when no field or list holds the focus
	await page.evaluate(() =>
		(document.activeElement as HTMLElement | null)?.blur(),
	);
	await page.keyboard.press("[");
	await expect(files).toHaveAttribute("data-collapsed", String(!open));
}

const SIZES = [
	[900, 600],
	[1024, 768],
	[1440, 900],
	[1920, 1080],
] as const;
const SHELLS: Shell[] = ["web", "wco", "mac", "mac-full"];

for (const shell of SHELLS)
	test(`test_every_control_can_be_pressed_in_the_${shell}_shell`, async ({
		studio,
	}) => {
		const { page } = studio;
		const found: string[] = [];
		await setShell(page, shell);
		await studio.openSynthetic(480, 640, "hit.png");
		// Values: the legend column shows too
		await studio.base("values");
		await page.keyboard.press("Escape");
		// the Grid on: its labels share the top edge with the logo
		await studio.layer("grid", true);
		await page.keyboard.press("Escape");
		for (const [w, h] of SIZES) {
			await page.setViewportSize({ width: w, height: h });
			// a resize asks the Mac shell again whether it is in full screen
			if (shell === "mac-full") await markFull(page);
			for (const open of [true, false]) {
				await panel(page, open);
				const where = `${shell} ${w}x${h} panel ${open ? "open" : "hidden"}`;
				const look = async (what: string) => {
					await page.waitForTimeout(300);
					for (const b of await covered(page))
						found.push(`${where} ${what}: ${b}`);
					for (const b of await clashes(page, shell))
						found.push(`${where} ${what}: ${b}`);
				};
				await look("plain");
				if (open) {
					await press(page, "photo-search-toggle");
					await look("search");
					await press(page, "photo-search-toggle");
				}
				for (const tool of ["base", "grid", "paints"] as const) {
					const card = page.locator(
						`[data-testid=tool-popup][data-tool=${tool}]`,
					);
					await press(page, `tool-${tool}`);
					await card.waitFor();
					await look(`${tool} card`);
					await page.keyboard.press("Escape");
					await card.waitFor({ state: "detached" });
				}
				await press(page, "zoom-menu");
				await look("zoom menu");
				await page.keyboard.press("Escape");
				// the color picker with a held color: its card docks at the bottom right
				await press(page, "tool-picker");
				const stage = await box(page, "stage");
				await page.mouse.click(
					stage.x + stage.width / 2,
					stage.y + stage.height / 3,
				);
				await page.getByTestId("picker-card").waitFor();
				await look("held color");
				// let the color go, then turn the picker off
				await press(page, "picker-close");
				const picker = page.getByTestId("tool-picker");
				if ((await picker.getAttribute("aria-pressed")) === "true")
					await press(page, "tool-picker");
				await page.getByTestId("picker-card").waitFor({ state: "detached" });
			}
		}
		// the narrowest panel in the smallest window: the logo and the photo buttons share the top row
		await page.setViewportSize({ width: 900, height: 600 });
		await setShell(page, shell, true);
		await expect(page.getByTestId("files")).toHaveAttribute(
			"data-collapsed",
			"false",
		);
		await page.waitForTimeout(300);
		for (const b of await covered(page)) found.push(`${shell} narrow: ${b}`);
		for (const b of await clashes(page, shell))
			found.push(`${shell} narrow: ${b}`);
		expect(found).toEqual([]);
	});
