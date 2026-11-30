// The plain functions behind the Mac app status pill: when it shows, the timer, the clock and date
// text, and the battery text parse. No React, no DOM, so a plain test covers them.

/** The pill shows only in the Mac app, in full screen, with the side panel collapsed. */
export const statusVisible = (s: {
	mac: boolean;
	full: boolean;
	collapsed: boolean;
}): boolean => s.mac && s.full && s.collapsed;

/** A timer: the time kept so far, and when it was last started (null while paused). */
export type Timer = { base: number; since: number | null };

export const TIMER_START: Timer = { base: 0, since: null };

/** The timer reading in ms at `now`. */
export const timerMs = (t: Timer, now: number): number =>
	t.base + (t.since === null ? 0 : Math.max(0, now - t.since));

/** A click: pause a running timer, start a paused one. */
export const toggleTimer = (t: Timer, now: number): Timer =>
	t.since === null
		? { base: t.base, since: now }
		: { base: timerMs(t, now), since: null };

/** A double click: back to 0, paused. */
export const resetTimer = (): Timer => TIMER_START;

const pad = (n: number): string => String(n).padStart(2, "0");

/** `mm:ss`, and `h:mm:ss` from one hour. */
export function formatTimer(ms: number): string {
	const total = Math.max(0, Math.floor(ms / 1000));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** `HH:MM`, 24 h, in the system time zone. */
export const formatClock = (d: Date): string =>
	`${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** A short date such as "Mon 30 Nov", in the system locale (or `locale`, for a test). */
export const formatDate = (d: Date, locale?: string): string =>
	new Intl.DateTimeFormat(locale, {
		weekday: "short",
		day: "numeric",
		month: "short",
	})
		.format(d)
		.replace(/,/g, "");

/** Ms from `now` to the next full minute, so the clock updates on the minute. */
export const msToNextMinute = (now: number): number => 60_000 - (now % 60_000);

/** The battery as the page shows it. `charging` is true on the charger (charging or charged). */
export type Battery = { percent: number; charging: boolean };

/**
 * Reads the text of `pmset -g batt`. A line such as
 * ` -InternalBattery-0 (id=1)	87%; charging; 1:02 remaining present: true`
 * gives the percent and the state. No such line (a desktop Mac) gives null.
 */
export function parseBattery(text: string): Battery | null {
	for (const line of text.split("\n")) {
		if (!line.includes("InternalBattery")) continue;
		const m = /(\d{1,3})%;\s*([^;]*)/.exec(line);
		if (!m) continue;
		const state = (m[2] ?? "").trim().toLowerCase();
		return {
			percent: Math.min(100, Number(m[1])),
			charging:
				state.startsWith("charging") ||
				state.startsWith("finishing charge") ||
				state.startsWith("charged") ||
				state.startsWith("ac attached"),
		};
	}
	return null;
}
