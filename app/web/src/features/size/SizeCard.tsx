// The paper block of the Grid card: a row of paper and canvas chips, the width and height in cm, a
// switch "Cut photo to paper", one line of fact and the Grid step when a Grid is on. The choice is kept per
// photo (`useSize.ts`); the cut itself is made in `useSize` before the layers see the photo. The width and
// height boxes always show the paper in cm; typing in one makes the size custom (no chip is lit).
import { ToggleButton, ToggleButtonGroup } from "@heroui/react";
import { NumberBox, Toggle } from "@/ui/fields";
import {
	type Choice,
	CUSTOM,
	factText,
	PAPERS,
	paperCm,
	sideTyped,
} from "./paper";
import { useSettled } from "./useSettled";

export default function SizeCard(p: {
	choice: Choice;
	onChange: (f: (c: Choice) => Choice) => void;
	/** The photo before any cut, in px. */
	photoW: number;
	photoH: number;
	/** The step of the Grid in whole cm, or null when no Grid is on. */
	stepCm: number | null;
}) {
	const { choice: c, photoW, photoH } = p;
	const cm = paperCm(c, photoW, photoH);
	const custom = c.paper === CUSTOM;
	// a side typed in a box: the other side stays as shown, and the size becomes custom
	// (it settles first: see `useSettled`, so the layers are not recropped on every key)
	const side = (key: "w" | "h", v: number) =>
		p.onChange((cur) => {
			const now = paperCm(cur, photoW, photoH);
			const typed = sideTyped(v);
			return {
				...cur,
				paper: CUSTOM,
				w: key === "w" ? typed : now.w,
				h: key === "h" ? typed : now.h,
			};
		});
	const width = useSettled(custom ? c.w : cm.w, (v) => side("w", v));
	const height = useSettled(custom ? c.h : cm.h, (v) => side("h", v));
	// an empty box is sent on as NaN; a typed 0 or negative stays a number (kept to the minimum)
	const typeSide =
		(s: { type: (v: number) => void }) => (v: number, empty: boolean) =>
			s.type(empty ? Number.NaN : v);
	return (
		<div className="flex flex-col gap-2">
			<ToggleButtonGroup
				aria-label="Paper or canvas"
				selectionMode="single"
				size="sm"
				selectedKeys={custom ? [] : [c.paper]}
				onSelectionChange={(keys) => {
					const id = [...keys][0];
					if (id !== undefined)
						p.onChange((cur) => ({ ...cur, paper: String(id) }));
				}}
				className="flex flex-wrap justify-start gap-1"
			>
				{PAPERS.map((x) => (
					<ToggleButton
						key={x.id}
						id={x.id}
						data-testid="size-preset"
						data-preset={x.id}
						className="rounded-full border border-separator data-[selected=true]:bg-accent-soft data-[selected=true]:text-accent-soft-foreground"
					>
						{x.label}
					</ToggleButton>
				))}
			</ToggleButtonGroup>
			<div className="grid grid-cols-2 gap-3">
				<NumberBox
					testid="size-width"
					label="Width"
					value={width.shown}
					onChange={typeSide(width)}
					onBlur={width.flush}
				/>
				<NumberBox
					testid="size-height"
					label="Height"
					value={height.shown}
					onChange={typeSide(height)}
					onBlur={height.flush}
				/>
			</div>
			<div className="flex min-h-(--icon-btn-bar) items-center justify-between gap-2">
				<span className="text-xs text-muted">Cut photo to paper</span>
				<Toggle
					testid="size-cut"
					label="Cut photo to paper"
					on={c.fit}
					onChange={(fit) => p.onChange((cur) => ({ ...cur, fit }))}
				/>
			</div>
			<p
				data-testid="size-fact"
				aria-live="polite"
				className="min-h-8 text-xs text-muted"
			>
				{factText(c, photoW, photoH, p.stepCm)}
			</p>
		</div>
	);
}
