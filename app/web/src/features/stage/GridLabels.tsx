// The Grid labels: letters A, B, C ... across the top edge and numbers 1, 2, 3 ... down the left edge
// of the shown picture, one per square. An overlay in screen space (it follows zoom and pan, takes no
// pointer events and is not in the exported picture). The labels stay in view when the picture edge is
// scrolled out, and they are hidden when a square is under `MIN_SQUARE` screen px.
import { columnLetters } from "./gridLetters";
import type { View } from "./viewMath";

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
	/** The squares across the width, in thousandths (the Grid call). */
	milli: number;
}) {
	const { view: v, room } = p;
	// the side of a square in photo px, then on screen
	const side = (p.width * 1000) / p.milli;
	const screen = side * v.zoom;
	if (!(screen >= MIN_SQUARE) || room.w <= 0) return null;
	const cols = Math.ceil(p.width / side - 1e-9);
	const rows = Math.ceil(p.height / side - 1e-9);
	const right = v.x + p.width * v.zoom;
	const bottom = v.y + p.height * v.zoom;
	// the strips stay in view while the picture edge is scrolled out, and never leave the picture
	const top = Math.max(v.y, 0) + 2;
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
			const mid = (j * side + Math.min(p.height, (j + 1) * side)) / 2;
			// the first number sits a little lower, clear of the first letter
			const y = Math.max(v.y + mid * v.zoom, v.y + 20);
			if (y < 0 || y > room.h) continue;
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
			{items}
		</div>
	);
}
