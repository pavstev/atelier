// Splits the bytes a core draw answers into the picture, the tones and the shape anchors. No wasm
// and no `@/` imports, so a node test can load it (`split.test.ts`).
import type { Rgb } from "./calls.ts";
import type { Anchor, DrawExtras } from "./messages.ts";

/** The bytes of one anchor: x u16, y u16, r u16, mix u8. */
export const ANCHOR_BYTES = 7;

/** A split answer: the picture size and pixels, and the extras the layer gave. */
export type Split = DrawExtras & {
	width: number;
	height: number;
	rgba: Uint8Array<ArrayBuffer>;
};

/**
 * Splits a core answer: `[w u32][h u32][w*h*4 rgba]`. Values and Shapes add one count byte and 3
 * bytes per tone (or mix) after the pixels. Shapes then adds `[n u32]` and `n` anchors of 7 bytes
 * (`x u16, y u16, r u16, mix u8`, all little endian). Values has no anchor block.
 */
export function splitDraw(out: Uint8Array): Split {
	const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
	const width = view.getUint32(0, true);
	const height = view.getUint32(4, true);
	const end = 8 + width * height * 4;
	const rgba = out.slice(8, end);
	if (out.length <= end) return { width, height, rgba };
	const count = out[end];
	const tones: Rgb[] = [];
	for (let i = 0; i < count; i++) {
		const at = end + 1 + i * 3;
		tones.push([out[at], out[at + 1], out[at + 2]]);
	}
	const head = end + 1 + count * 3;
	// no anchor block: Values
	if (out.length < head + 4) return { width, height, rgba, tones };
	const n = view.getUint32(head, true);
	const anchors: Anchor[] = [];
	for (let i = 0; i < n; i++) {
		const at = head + 4 + i * ANCHOR_BYTES;
		if (at + ANCHOR_BYTES > out.length) break;
		anchors.push({
			x: view.getUint16(at, true),
			y: view.getUint16(at + 2, true),
			r: view.getUint16(at + 4, true),
			mix: out[at + 6],
		});
	}
	return { width, height, rgba, tones, anchors };
}
