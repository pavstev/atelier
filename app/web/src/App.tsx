// The whole screen: the photo list on the left; the photo takes the rest, with the tools in the
// bar at the bottom of it.
// A base (Photo, Values or Shapes) with a Grid over it. The photos live in
// `usePhotos`, the layers in `useLayers`, the middle in `StageArea`. The Size tool cuts the photo to a paper
// shape here (`useSize`), before the layers see its pixels.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Call } from "@/draw/calls";
import { useLayers } from "@/draw/useLayers";
import StatusPill from "@/features/desktop/StatusPill";
import Files from "@/features/photos/Files";
import { usePhotos } from "@/features/photos/usePhotos";
import type { Fixed } from "@/features/picker/Picker";
import { shownWidthCm } from "@/features/size/paper";
import { useSize } from "@/features/size/useSize";
import StageArea from "@/features/stage/StageArea";
import { Legend } from "@/features/stage/Swatches";
import {
	callFor,
	type Layers,
	type Look,
	STAGE_IDS,
	type StageId,
	useLayout,
	useLook,
} from "@/features/tools/settings";
import { InstallButton } from "@/pwa/InstallButton";
import { startIntake } from "@/pwa/intake";
import { askPersist } from "@/pwa/persist";
import Logo from "@/ui/Logo";

/** The call of each stacked layer; null when it is off (a Photo base draws nothing).
 * `widthCm` is the width of the picture on the paper, for the Grid (null with no photo). */
const callsOf = (
	s: Look,
	widthCm: number | null,
): Record<StageId, Call | null> => ({
	base: s.base.kind === "photo" ? null : callFor(s.base.kind, s),
	grid: s.grid.on ? callFor("grid", s, widthCm) : null,
});

export default function App() {
	const [look, setLook] = useLook();
	const [layout, setLayout] = useLayout();
	const ph = usePhotos();
	// every way in (picker, drop, launch queue, share) goes through here; after an add the browser is
	// asked to keep the photo store
	const { open } = ph;
	const add = useCallback(
		(files: File[]) => {
			void open(files);
			if (files.length > 0) void askPersist(navigator);
		},
		[open],
	);
	const addRef = useRef(add);
	addRef.current = add;
	useEffect(() => {
		startIntake(window, (files) => addRef.current(files));
	}, []);
	const input = useRef<HTMLInputElement>(null);
	const root = useRef<HTMLDivElement>(null);
	// the legend color held in the paint mix card, or none
	const [picked, setPicked] = useState<Fixed | null>(null);

	// the paper or canvas of the photo; the layers and the stage get the cut photo (Cut photo to paper)
	const { framed, ...size } = useSize(ph.activeId, ph.photo);
	// the picture on the paper is this wide in cm: a Grid in cm counts its squares from it
	const widthCm = size.whole
		? shownWidthCm(size.choice, size.whole.width, size.whole.height)
		: null;
	const calls = useMemo(() => callsOf(look, widthCm), [look, widthCm]);
	const { pictures, tones, anchors } = useLayers(
		framed,
		calls,
		ph.bump,
		ph.layerFailed,
	);

	const shown = {} as Layers;
	for (const id of STAGE_IDS) {
		const image = calls[id] ? pictures[id] : null;
		shown[id] = image
			? { image, opacity: id === "grid" ? look.grid.opacity : 100 }
			: null;
	}

	const toned =
		framed !== null &&
		(look.base.kind === "values" || look.base.kind === "shapes") &&
		tones !== null &&
		tones.length > 0;
	// the Shapes numbers: shown with the switch on, once the picture and its anchors are drawn
	const baseImage = pictures.base;
	const drawnShapes =
		framed !== null &&
		look.base.kind === "shapes" &&
		anchors !== null &&
		baseImage !== null;
	const numbers =
		drawnShapes && look.shapes.numbers
			? { anchors, work: { width: baseImage.width, height: baseImage.height } }
			: null;
	const shapeFacts =
		drawnShapes && tones !== null
			? { shapes: anchors.length, mixes: tones.length }
			: null;
	const openPicker = () => input.current?.click();

	return (
		<div
			ref={root}
			className="flex h-dvh overflow-hidden bg-background text-foreground"
			style={
				{
					"--left-w": `${layout.widths.left}px`,
				} as React.CSSProperties
			}
		>
			<div
				data-testid="logo"
				className={`pointer-events-none fixed top-3 left-3 z-(--z-banner) flex h-(--logo-h) items-center text-foreground ${layout.panels.left ? "" : "md:top-[calc(var(--panel-gap)+var(--panel-pad)+1px)] md:left-[calc(var(--panel-gap)+var(--panel-pad)+1px)]"}`}
			>
				<Logo
					className="h-5 w-auto"
					outline={
						layout.panels.left ||
						document.documentElement.dataset.shell === "mac"
					}
				/>
				<span className="sr-only">Atelier</span>
			</div>
			{/* the title bar slot of an installed app: the photo buttons move in here (see index.css); in
			the Mac app its empty part drags the window, like the strip under it */}
			<div
				data-testid="titlebar-tools"
				data-tauri-drag-region
				className="titlebar-tools"
			/>
			{/* the Mac app: a strip along the top edge that drags the window (index.css, Tauri) */}
			<div data-tauri-drag-region className="mac-drag" />
			<div className="fixed top-3 right-3 z-(--z-banner)">
				<InstallButton />
			</div>
			{/* the Mac app, full screen: timer, date, time, battery */}
			<StatusPill />
			<input
				ref={input}
				type="file"
				accept="image/*"
				multiple
				hidden
				data-testid="file"
				onChange={(e) => {
					add(Array.from(e.target.files ?? []));
					e.target.value = "";
				}}
			/>
			<Files
				photos={ph.docs}
				activeId={ph.activeId}
				collapsed={layout.panels.left}
				onSelect={(id) => {
					if (id !== ph.activeId) void ph.activate(id);
				}}
				onAdd={openPicker}
				onFiles={add}
				onRename={ph.rename}
				onRemove={ph.remove}
			/>
			<StageArea
				root={root}
				photo={framed}
				photoId={ph.activeId}
				size={size}
				layers={shown}
				look={look}
				onLook={setLook}
				legend={
					toned && tones ? (
						<Legend
							tones={tones}
							label={look.base.kind === "values" ? "Value legend" : "Mixes"}
							numbered={look.base.kind === "shapes"}
							onPick={setPicked}
						/>
					) : undefined
				}
				numbers={numbers}
				shapeFacts={shapeFacts}
				layout={layout}
				onLayout={setLayout}
				facts={{
					name: ph.name,
					photos: ph.docs.length,
				}}
				errors={ph.errors}
				onDismissError={() => ph.dismissErrors()}
				picked={picked}
				onPicked={setPicked}
				onOpen={openPicker}
				onFiles={add}
			/>
		</div>
	);
}
