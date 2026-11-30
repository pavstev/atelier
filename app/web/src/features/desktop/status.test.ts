// Unit tests of the status pill functions: when it shows, the timer, the clock and date text, and the
// battery text parse.
// Run with `pnpm --dir app/web exec node --test "src/**/*.test.ts"`.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	formatClock,
	formatDate,
	formatTimer,
	msToNextMinute,
	parseBattery,
	resetTimer,
	statusVisible,
	TIMER_START,
	timerMs,
	toggleTimer,
} from "./status.ts";

test("the pill shows only in the Mac app, in full screen, with the panel collapsed", () => {
	assert.equal(statusVisible({ mac: true, full: true, collapsed: true }), true);
	assert.equal(
		statusVisible({ mac: false, full: true, collapsed: true }),
		false,
	);
	assert.equal(
		statusVisible({ mac: true, full: false, collapsed: true }),
		false,
	);
	assert.equal(
		statusVisible({ mac: true, full: true, collapsed: false }),
		false,
	);
});

test("the timer text is mm:ss, and h:mm:ss from one hour", () => {
	assert.equal(formatTimer(0), "00:00");
	assert.equal(formatTimer(999), "00:00");
	assert.equal(formatTimer(65_000), "01:05");
	assert.equal(formatTimer(59 * 60_000 + 59_000), "59:59");
	assert.equal(formatTimer(3_600_000), "1:00:00");
	assert.equal(formatTimer(3_600_000 + 5 * 60_000 + 9_000), "1:05:09");
	assert.equal(formatTimer(-5), "00:00");
});

test("a click starts and pauses the timer; a double click resets it", () => {
	let t = TIMER_START;
	assert.equal(timerMs(t, 5_000), 0);
	t = toggleTimer(t, 1_000);
	assert.equal(timerMs(t, 4_000), 3_000);
	t = toggleTimer(t, 4_000);
	assert.equal(timerMs(t, 9_000), 3_000);
	t = toggleTimer(t, 10_000);
	assert.equal(timerMs(t, 12_000), 5_000);
	t = resetTimer();
	assert.equal(timerMs(t, 20_000), 0);
	assert.equal(t.since, null);
});

test("the clock is HH:MM, 24 h", () => {
	assert.equal(formatClock(new Date(2026, 10, 30, 9, 5)), "09:05");
	assert.equal(formatClock(new Date(2026, 10, 30, 23, 59)), "23:59");
	assert.equal(formatClock(new Date(2026, 10, 30, 0, 0)), "00:00");
});

test("the date is short and has no comma", () => {
	assert.equal(formatDate(new Date(2026, 10, 30, 9, 5), "en-GB"), "Mon 30 Nov");
	assert.ok(!formatDate(new Date(2026, 10, 30), "en-US").includes(","));
});

test("the clock waits for the next full minute", () => {
	assert.equal(msToNextMinute(0), 60_000);
	assert.equal(msToNextMinute(59_000), 1_000);
	assert.equal(msToNextMinute(125_500), 54_500);
});

test("the battery text gives the percent and the charger state", () => {
	const on =
		"Now drawing from 'Battery Power'\n -InternalBattery-0 (id=4653155)\t87%; discharging; 4:12 remaining present: true\n";
	assert.deepEqual(parseBattery(on), { percent: 87, charging: false });
	const charging =
		"Now drawing from 'AC Power'\n -InternalBattery-0 (id=1)\t45%; charging; 1:02 remaining present: true\n";
	assert.deepEqual(parseBattery(charging), { percent: 45, charging: true });
	const full =
		"Now drawing from 'AC Power'\n -InternalBattery-0 (id=1)\t100%; charged; 0:00 remaining present: true\n";
	assert.deepEqual(parseBattery(full), { percent: 100, charging: true });
	const finishing =
		" -InternalBattery-0 (id=1)\t99%; finishing charge; 0:05 remaining present: true";
	assert.deepEqual(parseBattery(finishing), { percent: 99, charging: true });
});

test("no battery line means no battery", () => {
	assert.equal(parseBattery("Now drawing from 'AC Power'\n"), null);
	assert.equal(parseBattery(""), null);
	assert.equal(
		parseBattery(" -InternalBattery-0 (id=1)\t(no estimate) present: false"),
		null,
	);
});
