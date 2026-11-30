// Draws the base and Grid that are on: one draw per layer, after the knobs settle for 250 ms. An answer
// for old knobs or an old photo is dropped; the last picture of this photo stays until the new one lands.
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { errText } from "@/lib/util";
import type { Call, Rgb } from "./calls";
import { draw, WORK_LONG_SIDE } from "./coreClient";
import type { Anchor, DrawExtras } from "./messages";

const SETTLE_MS = 250;

/** The three see-through slots of the stage, bottom first. */
type Slot = "base" | "grid";

type One = (DrawExtras & { image: ImageData }) | null;
type Drawn = NonNullable<One> & {
	photo: ImageData;
	layer: Call["layer"];
};

/** The picture of one layer, or null while it is off or not drawn yet. */
function useOne(
	photo: ImageData | null,
	call: Call | null,
	onDone: () => void,
	onError: (message: string) => void,
): One {
	const [done, setDone] = useState<Drawn | null>(null);
	// The knobs as text: a new `call` object with the same numbers must not draw again.
	const key = photo && call ? JSON.stringify(call) : "";
	/** The photo of the last run, so a new photo draws at once and a knob waits to settle. */
	const lastPhoto = useRef<ImageData | null>(null);
	// The newest call and callbacks, read when the effect runs and when a draw lands.
	const latestCall = useEffectEvent(() => call);
	const drawn = useEffectEvent(onDone);
	const failed = useEffectEvent(onError);

	useEffect(() => {
		const c = latestCall();
		if (!photo || !c || key === "") {
			setDone(null);
			return;
		}
		let live = true;
		const fresh = lastPhoto.current !== photo;
		lastPhoto.current = photo;
		const timer = setTimeout(
			() => {
				draw(photo, c, WORK_LONG_SIDE, () => live)
					.then(({ layer: image, tones, anchors }) => {
						if (!live) return;
						setDone({ photo, layer: c.layer, image, tones, anchors });
						drawn();
					})
					.catch((e: unknown) => {
						if (live) failed(errText(e));
					});
			},
			fresh ? 0 : SETTLE_MS,
		);
		return () => {
			live = false;
			clearTimeout(timer);
		};
	}, [photo, key]);

	// The last picture stays while the next one draws, so a layer never blinks out on a knob. The
	// legend tones and anchors of another kind of base (Values after Shapes) do not: they would be
	// read as the new kind's tones or mixes.
	if (key === "" || done?.photo !== photo) return null;
	const same = call !== null && done.layer === call.layer;
	return {
		image: done.image,
		tones: same ? done.tones : undefined,
		anchors: same ? done.anchors : undefined,
	};
}

type Pictures = Record<Slot, ImageData | null>;

/**
 * The pictures of the base and Grid; a null call is off. `tones` are the Values tones
 * or the Shapes mixes, darkest first, when the base is drawn. `anchors` are the Shapes numbers
 * (points in the base picture), null for the other bases.
 */
export function useLayers(
	photo: ImageData | null,
	calls: Record<Slot, Call | null>,
	onDone: () => void,
	onError: (message: string) => void,
): {
	pictures: Pictures;
	tones: Rgb[] | null;
	anchors: Anchor[] | null;
} {
	const base = useOne(photo, calls.base, onDone, onError);
	const grid = useOne(photo, calls.grid, onDone, onError);
	return {
		pictures: {
			base: base?.image ?? null,
			grid: grid?.image ?? null,
		},
		tones: base?.tones ?? null,
		anchors: base?.anchors ?? null,
	};
}
