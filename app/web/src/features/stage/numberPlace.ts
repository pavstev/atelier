// The sums of the Shapes numbers, with no React in them: where each number sits on screen and
// which numbers are too small to show. The core gives anchors in work picture px; the stage shows the
// photo at its own size, scaled by the zoom. A node test loads this file (`numberPlace.test.ts`).
import type { Anchor } from "@/draw/messages";
import type { Room, Size, View } from "./viewMath";

/** The text height of a number, in screen px. */
export const TEXT_PX = 12;

/** A number hides when the free radius of its shape on screen is under this share of `TEXT_PX`. */
export const HIDE_BELOW = 0.6;

/** What the stage needs to show the numbers: the anchors and the size of the picture they point into. */
export type NumbersIn = { anchors: readonly Anchor[]; work: Size };

/** One number to draw: the screen point of its middle and its text (the mix number, from 1). */
export type Placed = { x: number; y: number; n: number };

/** Whether a free radius of `r` screen px is big enough for a number. */
export const fitsNumber = (r: number) => r >= HIDE_BELOW * TEXT_PX;

/**
 * The numbers to draw. `work` is the size of the base picture the anchors point into, `photo` the
 * size of the photo the stage shows (the picture is stretched over it), `view` the zoom and pan.
 * A number whose shape is too small on screen, or whose point is outside the stage box, is left out.
 */
export function placeNumbers(
	anchors: readonly Anchor[],
	work: Size,
	photo: Size,
	view: View,
	room: Room,
): Placed[] {
	if (work.width <= 0 || work.height <= 0) return [];
	// work picture px to photo px, then to screen px
	const kx = (photo.width / work.width) * view.zoom;
	const ky = (photo.height / work.height) * view.zoom;
	// the picture is stretched, so a radius is the smaller of the two scales
	const kr = Math.min(kx, ky);
	const out: Placed[] = [];
	for (const a of anchors) {
		if (!fitsNumber(a.r * kr)) continue;
		// the anchor is a pixel: its number goes at the pixel's center
		const x = view.x + (a.x + 0.5) * kx;
		const y = view.y + (a.y + 0.5) * ky;
		if (x < 0 || y < 0 || x > room.w || y > room.h) continue;
		out.push({ x, y, n: a.mix + 1 });
	}
	return out;
}
