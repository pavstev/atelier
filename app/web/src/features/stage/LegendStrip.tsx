// The legend: a glass column of swatches at the right edge of the stage, centered up and down. It
// holds the legend of Values or Shapes (`Swatches.tsx`) and scrolls when it is too tall. A swatch
// press holds its color in the picker card, so the column needs no card open.
import type { ReactNode } from "react";

export default function LegendStrip(p: { children: ReactNode }) {
	return (
		<div
			data-testid="legend-strip"
			style={{ maxHeight: "min(32rem, calc(100% - 8rem))" }}
			className="absolute top-1/2 right-3 z-(--z-bar) -translate-y-1/2 overflow-y-auto floating-card rounded-(--radius-card) p-1.5"
		>
			{p.children}
		</div>
	);
}
