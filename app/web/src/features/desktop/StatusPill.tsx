// The status pill of the Mac app: a small glass pill at the top right with a painting timer (click
// starts and pauses, double click resets), the date, the time and the battery. It shows only in the
// Mac app, in full screen, with the side panel open or hidden (`status.ts`). The legend column sits
// below it (`LegendStrip.tsx`). It stays mounted while
// hidden, so the timer keeps its value. It takes the mouse only on the timer.
import { useState } from "react";
import {
	type Battery,
	formatClock,
	formatDate,
	formatTimer,
	resetTimer,
	statusVisible,
	TIMER_START,
	timerMs,
	toggleTimer,
} from "./status.ts";
import { isMacApp, useBattery, useFullScreen, useNow } from "./useStatus.ts";

const DIVIDER = "h-3.5 w-px bg-(--glass-edge)";

function BatteryIcon(p: { battery: Battery }) {
	const { percent, charging } = p.battery;
	const low = percent <= 20 && !charging;
	const tone = low
		? "text-danger"
		: charging
			? "text-success"
			: "text-foreground";
	return (
		<span
			data-testid="status-battery"
			data-percent={percent}
			data-charging={charging}
			className={`flex items-center gap-1 ${tone}`}
			role="img"
			aria-label={`Battery ${percent}%${charging ? ", charging" : ""}`}
		>
			<svg width="22" height="11" viewBox="0 0 22 11" aria-hidden="true">
				<rect
					x="0.5"
					y="0.5"
					width="18"
					height="10"
					rx="2.5"
					fill="none"
					stroke="currentColor"
					strokeOpacity="0.55"
				/>
				<rect
					x="19.5"
					y="3.5"
					width="2"
					height="4"
					rx="1"
					fill="currentColor"
					fillOpacity="0.55"
				/>
				<rect
					x="2"
					y="2"
					width={(15 * percent) / 100}
					height="7"
					rx="1.2"
					fill="currentColor"
				/>
			</svg>
			<span className="tabular-nums">{percent}%</span>
			{charging ? (
				<svg width="7" height="11" viewBox="0 0 7 11" aria-hidden="true">
					<path
						d="M4.2 0 0.5 6.2h2.6L2.6 11 6.5 4.6H3.9z"
						fill="currentColor"
					/>
				</svg>
			) : null}
		</span>
	);
}

export default function StatusPill() {
	const mac = isMacApp();
	const full = useFullScreen();
	const show = statusVisible({ mac, full });
	const [timer, setTimer] = useState(TIMER_START);
	const running = timer.since !== null;
	const now = useNow(show, running);
	const battery = useBattery(show);
	if (!show) return null;
	const at = new Date(now);
	return (
		<div
			data-testid="status-pill"
			className="pointer-events-none fixed top-3 right-3 z-(--z-banner) flex h-(--icon-btn-bar) items-center gap-2.5 rounded-(--radius-card) glass px-3 text-xs text-foreground select-none"
		>
			<button
				type="button"
				data-testid="status-timer"
				data-running={running}
				title="Click to start or pause, double click to reset"
				aria-label={`Painting timer ${formatTimer(timerMs(timer, now))}, ${running ? "running" : "paused"}`}
				onClick={() => setTimer((t) => toggleTimer(t, Date.now()))}
				onDoubleClick={() => setTimer(resetTimer())}
				className={`pointer-events-auto flex cursor-default items-center gap-1.5 tabular-nums ${running ? "text-accent" : "text-muted"}`}
			>
				<span
					aria-hidden="true"
					className={`size-1.5 rounded-full ${running ? "bg-accent" : "border border-muted"}`}
				/>
				{formatTimer(timerMs(timer, now))}
			</button>
			<span className={DIVIDER} aria-hidden="true" />
			<span
				data-testid="status-date"
				className="font-light tracking-wide text-muted uppercase"
			>
				{formatDate(at)}
			</span>
			<span data-testid="status-time" className="font-medium tabular-nums">
				{formatClock(at)}
			</span>
			{battery ? (
				<>
					<span className={DIVIDER} aria-hidden="true" />
					<BatteryIcon battery={battery} />
				</>
			) : null}
		</div>
	);
}
