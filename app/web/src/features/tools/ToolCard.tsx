// The tool cards of the bottom bar as a lazy chunk: the head and body of Base and Grid (`Panel.tsx`,
// with the paper block of `features/size` in the Grid body) load the first time a card opens, not with
// the first paint. The fallback holds the card's width and a floor of its height, so the card does not
// jump much.
import { lazy, Suspense } from "react";
import { LoadBoundary } from "@/ui/LoadBoundary";
import type { ToolCardProps } from "./Panel";

const Panel = lazy(() => import("./PanelCard"));

/** An empty card of about the right height while the chunk loads. */
const Hold = (p: { rows: number }) => (
	<div
		aria-hidden
		style={{ minHeight: `calc(${p.rows} * var(--icon-btn-bar))` }}
	/>
);

/** The head and body of one of the tools Base and Grid. */
export function ToolCard(p: ToolCardProps) {
	return (
		<LoadBoundary>
			<Suspense fallback={<Hold rows={p.id === "grid" ? 8 : 3} />}>
				<Panel {...p} />
			</Suspense>
		</LoadBoundary>
	);
}
