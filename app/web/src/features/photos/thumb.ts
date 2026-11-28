// A tiny preview of a photo for the file list: the whole photo, long side 128 px, as a JPEG data
// URL. The list shows it in a square tile, so a wide and a tall photo are both seen whole.
// It is a display copy for the page only. The pixel work of the layers stays in the core.
import { fitLongSide } from "./fit.ts";
import { TILE_QUALITY, TILE_SIDE } from "./photo.ts";

/** A canvas element of `w` by `h` px with the bitmap drawn on it, stretched to fill it. */
function paint(bitmap: ImageBitmap, w: number, h: number) {
	const canvas = document.createElement("canvas");
	canvas.width = w;
	canvas.height = h;
	canvas.getContext("2d")?.drawImage(bitmap, 0, 0, w, h);
	return canvas;
}

/** The tiny preview of a decoded photo or a bitmap, or "" when the browser cannot make one. The
 * bitmap is not closed. */
export async function thumbnail(
	source: ImageBitmap | ImageData,
): Promise<string> {
	try {
		const { w, h } = fitLongSide(source.width, source.height, TILE_SIDE);
		const bitmap = await createImageBitmap(source, {
			resizeWidth: w,
			resizeHeight: h,
			resizeQuality: "medium",
		});
		try {
			return paint(bitmap, w, h).toDataURL("image/jpeg", TILE_QUALITY);
		} finally {
			bitmap.close();
		}
	} catch {
		return "";
	}
}
