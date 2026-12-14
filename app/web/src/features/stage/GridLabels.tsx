// The Grid labels: letters A, B, C ... across the top edge and numbers 1, 2, 3 ... down the left edge
// of the shown picture, one per square. An overlay in screen space (it follows zoom and pan, takes no
// pointer events and is not in the exported picture). The labels stay in view when the picture edge is
// scrolled out, and they are hidden when a square is under `MIN_SQUARE` screen px. They stay below the
// title row of the Mac app and the installed app (`--stage-top-clear`, index.css), where the logo and
// the window buttons are.
import { useCallback, useState } from "react";
import { columnLetters } from "./gridLetters";
import type { View } from "./viewMath";

/** How the Grid is laid out, as its call: squares across the width in thousandths, or parts each way. */
export type GridLines = { milli: number } | { parts: number };

/** A square narrower than this on screen has no labels. */
const MIN_SQUARE = 24;

const CHIP =
	"pointer-events-none absolute rounded-sm bg-black/55 px-1 py-0.5 text-[10px] leading-none text-white tabular-nums select-none";

export default function GridLabels(p: {
	/** The size of the shown picture, in px. */
	width: number;
	height: number;
	view: View;
	/** The size of the stage box. */
	room: { w: number; h: number };
	/** The squares by cm or the parts each way (the Grid call). */
	lines: GridLines;
}) {
	const { view: v, room } = p;
	// the height of the title row over the stage, read from a probe sized by the CSS variable
	const [clear, setClear] = useState(0);
	const probe = useCallback((el: HTMLDivElement | null) => {
		if (!el) return;
		const measure = () => setClear(el.offsetHeight);
		const watch = new ResizeObserver(measure);
		watch.observe(el);
		measure();
		return () => watch.disconnect();
	}, []);
	const probeEl = (
		<div
			ref={probe}
			aria-hidden
			className="pointer-events-none invisible absolute top-0 left-0 h-[var(--stage-top-clear,0px)] w-px"
		/>
	);
	// the sides of a cell in photo px (across, down), then on screen
	const l = p.lines;
	const side = "parts" in l ? p.width / l.parts : (p.width * 1000) / l.milli;
	const sideY = "parts" in l ? p.height / l.parts : side;
	const screen = Math.min(side, sideY) * v.zoom;
	if (!(screen >= MIN_SQUARE) || room.w <= 0) return probeEl;
	const cols = Math.ceil(p.width / side - 1e-9);
	const rows = Math.ceil(p.height / sideY - 1e-9);
	const right = v.x + p.width * v.zoom;
	const bottom = v.y + p.height * v.zoom;
	// the strips stay in view while the picture edge is scrolled out, and never leave the picture
	const top = Math.max(v.y, clear) + 2;
	const left = Math.max(v.x, 0) + 2;
	const topShown = top < bottom - 14;
	const leftShown = left < right - 14;
	const items: React.ReactNode[] = [];
	if (topShown) {
		for (let i = 0; i < cols; i++) {
			// the middle of the square (the last one may be cut short by the picture edge)
			const mid = (i * side + Math.min(p.width, (i + 1) * side)) / 2;
			const x = v.x + mid * v.zoom;
			if (x < 0 || x > room.w) continue;
			items.push(
				<span
					key={`c${i}`}
					data-testid="grid-label-col"
					className={CHIP}
					style={{ left: x, top, transform: "translateX(-50%)" }}
				>
					{columnLetters(i)}
				</span>,
			);
		}
	}
	if (leftShown) {
		for (let j = 0; j < rows; j++) {
			const mid = (j * sideY + Math.min(p.height, (j + 1) * sideY)) / 2;
			// the first number in view sits a little lower, clear of the letters; a number above it
			// gives way to the next one when that one would sit on top of it
			const least = top + 18;
			let y = v.y + mid * v.zoom;
			if (y < least) {
				const next = v.y + ((j + 1) * sideY + sideY / 2) * v.zoom;
				if (j + 1 < rows && next < least + 14) continue;
				y = least;
			}
			if (y > room.h) continue;
			items.push(
				<span
					key={`r${j}`}
					data-testid="grid-label-row"
					className={CHIP}
					style={{ left, top: y, transform: "translateY(-50%)" }}
				>
					{j + 1}
				</span>,
			);
		}
	}
	return (
		<div
			data-testid="grid-labels"
			aria-hidden
			className="pointer-events-none absolute inset-0 overflow-hidden"
		>
			{probeEl}
			{items}
		</div>
	);
}
