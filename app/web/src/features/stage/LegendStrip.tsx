// The legend: a glass column of swatches at the top right of the stage, under the row of the status
// pill and the install button. It holds the legend of Values or Shapes (`Swatches.tsx`) and scrolls
// when it is too tall: it ends above the bar row, and above a held picker card when there is one
// (`--dock-h`, set by `features/picker/Picker.tsx`). A swatch press holds its color in the picker
// card, so the column needs no card open.
import type { ReactNode } from "react";

export default function LegendStrip(p: { children: ReactNode }) {
	return (
		<div
			data-testid="legend-strip"
			style={{
				// the pill row: 12 px, the pill, 12 px; the bar row: 20 px, the bar, 12 px (80 px, rounded up)
				top: "calc(var(--icon-btn-bar) + 1.5rem)",
				maxHeight:
					"max(4rem, min(32rem, calc(100% - var(--icon-btn-bar) - 1.5rem - max(var(--dock-h, 0px), 5rem))))",
			}}
			className="absolute right-3 z-(--z-bar) overflow-y-auto floating-card rounded-(--radius-card) p-1.5"
		>
			{p.children}
		</div>
	);
}
