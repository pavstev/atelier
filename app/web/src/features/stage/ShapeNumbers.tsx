// The Shapes numbers: the number of its paint mix on each shape, like paint by numbers. An overlay in
// screen space, placed like the Grid labels (`GridLabels.tsx`): it follows zoom and pan, takes no
// pointer events (the picker and the pan still work) and is not in the exported picture. The text is
// light with a dark outline, so it reads on any color. A number hides when its shape is too small
// on screen (`numberPlace.ts`). The numbers match the legend swatches.
import type { Anchor } from "@/draw/messages";
import { placeNumbers, TEXT_PX } from "./numberPlace";
import type { Room, Size, View } from "./viewMath";

/** A thin dark outline made of shadows, so the light text reads on any color. */
const OUTLINE =
	"-1px 0 0 rgb(0 0 0 / 0.85), 1px 0 0 rgb(0 0 0 / 0.85), 0 -1px 0 rgb(0 0 0 / 0.85), 0 1px 0 rgb(0 0 0 / 0.85)";

export default function ShapeNumbers(p: {
	anchors: readonly Anchor[];
	/** The size of the base picture the anchors point into. */
	work: Size;
	/** The size of the photo the stage shows. */
	photo: Size;
	view: View;
	/** The size of the stage box. */
	room: Room;
}) {
	if (p.room.w <= 0) return null;
	const items = placeNumbers(p.anchors, p.work, p.photo, p.view, p.room);
	return (
		<div
			data-testid="shape-numbers"
			aria-hidden
			className="pointer-events-none absolute inset-0 overflow-hidden"
		>
			{items.map((it, i) => (
				<span
					// biome-ignore lint/suspicious/noArrayIndexKey: the list is rebuilt on every view change; a number has no id
					key={i}
					data-testid="shape-number"
					className="pointer-events-none absolute leading-none font-medium text-white tabular-nums select-none"
					style={{
						left: it.x,
						top: it.y,
						fontSize: TEXT_PX,
						transform: "translate(-50%, -50%)",
						textShadow: OUTLINE,
					}}
				>
					{it.n}
				</span>
			))}
		</div>
	);
}
