// The middle of the screen: the stage with the photo, the bottom bar, the handle on the panel edge,
// the error banner and the color picker. It owns the zoom and pan (`useViewport`), so a drag or a
// wheel turn draws this part only and not the whole page.
import { Button } from "@heroui/react";
import { type ReactNode, type RefObject, useEffect, useState } from "react";
import { useFacts } from "@/draw/facts";
import type { Fixed } from "@/features/picker/Picker";
import PickerLazy, { preloadPicker } from "@/features/picker/PickerLazy";
import { gridMilli as gridMilliOf, shownWidthCm } from "@/features/size/paper";
import type { SizeState } from "@/features/size/useSize";
import {
	LAYOUT,
	type Layers,
	type Layout,
	type Look,
	PANEL_MAX,
	PANEL_MIN,
	type SetLayout,
	type SetLook,
} from "@/features/tools/settings";
import { ICON_BUTTON, IconButton, Tip } from "@/ui/icons";
import EdgeHandle from "./EdgeHandle";
import LegendStrip from "./LegendStrip";
import type { NumbersIn } from "./numberPlace";
import ResizeHandle from "./ResizeHandle";
import Stage from "./Stage";
import StageBar from "./StageBar";
import { useSeePhoto } from "./seePhoto";
import { useShortcuts } from "./useShortcuts";
import { useViewport } from "./useViewport";

/** The hidden facts the tests and screen readers read. */
type Facts = {
	name: string;
	photos: number;
};

export default function StageArea(p: {
	root: RefObject<HTMLElement | null>;
	photo: ImageData | null;
	/** The photo id; each photo keeps its own zoom. */
	photoId: string | null;
	/** The paper or canvas of the photo; `photo` above is already cut to it when Fit to paper is on. */
	size: SizeState;
	layers: Layers;
	look: Look;
	onLook: SetLook;
	/** The legend of Values or Shapes, shown in the column at the right edge of the stage. */
	legend?: ReactNode;
	/** The Shapes numbers over the stage when they show, else null. */
	numbers: NumbersIn | null;
	/** The shapes and mixes of the drawn Shapes picture, for the fact line of its card, or null. */
	shapeFacts: { shapes: number; mixes: number } | null;
	layout: Layout;
	onLayout: SetLayout;
	facts: Facts;
	errors: string[];
	onDismissError: () => void;
	/** A color held from the legend, shown in the picker card, or null. */
	picked: Fixed | null;
	onPicked: (f: Fixed | null) => void;
	onOpen: () => void;
	onFiles: (files: File[]) => void;
}) {
	const { look, layout, photo } = p;
	const drawn = useFacts();
	const see = useSeePhoto();
	const hold = see.on;
	const onHold = (down: boolean, completed = true) =>
		down
			? see.press(performance.now())
			: see.release(performance.now(), completed);
	// a kept-on See photo does not carry over to another photo, which would show bare
	const { reset: resetSee } = see;
	// biome-ignore lint/correctness/useExhaustiveDependencies: runs when the photo changes
	useEffect(() => resetSee(), [p.photoId, resetSee]);
	// the picker chunk loads a moment after a photo opens, so its first use does not wait
	useEffect(() => {
		if (p.photoId == null) return;
		const t = setTimeout(preloadPicker, 1500);
		return () => clearTimeout(t);
	}, [p.photoId]);
	const [picking, setPicking] = useState(false);
	// a color held from the legend turns the picker on
	const [seen, setSeen] = useState<Fixed | null>(null);
	if (p.picked !== seen) {
		setSeen(p.picked);
		if (p.picked) setPicking(true);
	}
	const viewport = useViewport(photo, p.photoId);
	// the layout of the Grid, for its labels (the same count the Grid call gets)
	const gridLines =
		look.grid.on && p.size.whole
			? look.grid.by === 1
				? { parts: look.grid.parts }
				: {
						milli: gridMilliOf(
							shownWidthCm(
								p.size.choice,
								p.size.whole.width,
								p.size.whole.height,
							),
							look.grid.cm,
						),
					}
			: null;
	const toggle = () =>
		p.onLayout((l) => ({ ...l, panels: { left: !l.panels.left } }));
	useShortcuts({
		hasPhoto: photo !== null,
		onHold,
		onPanel: toggle,
	});
	const widthOf = (w: number) =>
		p.onLayout((l) => ({ ...l, widths: { left: w } }));
	return (
		<main className="flex min-w-0 flex-1 flex-col">
			<div
				data-stage-area
				// the free stage starts right of the open panel (a wide window)
				className={`@container relative min-h-0 flex-1 ${
					layout.panels.left
						? "[--free-left:0px]"
						: "[--free-left:calc(var(--panel-gap)+min(var(--left-w),50vw)+var(--panel-gap))]"
				}`}
			>
				{p.errors.length > 0 && (
					<div
						role="alert"
						data-testid="error"
						className="absolute top-4 left-1/2 z-(--z-banner) flex max-w-[min(32rem,calc(100%-2rem))] -translate-x-1/2 items-center gap-2 rounded-(--radius-chip) bg-danger py-1 ps-3 pe-1 text-sm text-danger-foreground"
					>
						<span className="flex min-w-0 flex-col gap-0.5 wrap-break-word">
							{p.errors.map((text) => (
								<span key={text}>{text}</span>
							))}
						</span>
						<Tip text="Dismiss">
							<Button
								isIconOnly
								size="sm"
								variant="ghost"
								className={`${ICON_BUTTON.row} text-danger-foreground`}
								aria-label="Dismiss the message"
								onPress={p.onDismissError}
							>
								×
							</Button>
						</Tip>
					</div>
				)}
				<Stage
					photo={photo}
					layers={p.layers}
					hold={hold}
					viewport={viewport}
					gridLines={gridLines}
					numbers={p.numbers}
					onOpen={p.onOpen}
					onFiles={p.onFiles}
				/>
				{photo && picking && (
					<PickerLazy
						box={viewport.box}
						photo={photo}
						layers={p.layers}
						hold={hold}
						view={viewport.view}
						fixed={p.picked}
						onFixed={p.onPicked}
					/>
				)}
				<EdgeHandle hidden={layout.panels.left} onToggle={toggle} />
				{!layout.panels.left && (
					<ResizeHandle
						root={p.root}
						variable="--left-w"
						width={layout.widths.left}
						min={PANEL_MIN.left}
						max={PANEL_MAX.left}
						onCommit={widthOf}
						onReset={() => widthOf(LAYOUT.widths.left)}
					/>
				)}
				{photo && p.legend && <LegendStrip>{p.legend}</LegendStrip>}
				{photo && layout.panels.left && (
					<div className="absolute top-14 left-3 z-(--z-bar)">
						<IconButton
							icon="plus"
							label="Add photo"
							testid="add-photo-bar"
							variant="secondary"
							placement="right"
							className="rounded-full"
							onPress={p.onOpen}
						/>
					</div>
				)}
				{photo && (
					<StageBar
						zoom={viewport.view.zoom}
						onHold={onHold}
						seeLatched={see.latched}
						onFit={viewport.fit}
						onZoomTo={viewport.zoomTo}
						look={look}
						onLook={p.onLook}
						size={p.size}
						shapeFacts={p.shapeFacts}
						picking={picking}
						picked={p.picked}
						onPicking={(on) => {
							setPicking(on);
							if (!on) p.onPicked(null);
						}}
						print={{ photo, name: p.facts.name }}
					/>
				)}
				{photo && (
					<div
						data-testid="facts"
						data-stamp={drawn.stamp}
						data-held={drawn.held}
						data-photos={p.facts.photos}
						className="sr-only"
					>
						<p>{p.facts.name}</p>
						<p>
							{photo.width} × {photo.height}
						</p>
					</div>
				)}
			</div>
		</main>
	);
}
