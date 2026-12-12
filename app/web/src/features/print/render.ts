// Makes the print PDF on the device and saves it: the base is drawn again at the photo's own size
// (the layers worker, without the Grid), laid over the photo, scaled up smoothly when it would print
// under 300 dpi, turned into one JPEG and written into the PDF with the Grid as vectors (`pdf.ts`).
// The save is a plain download; the Mac app saves it to Downloads (`app/desktop/src/main.rs`).
// Nothing is uploaded.
import type { Call } from "@/draw/calls";
import { draw } from "@/draw/coreClient";
import { BASE_LONG_MAX, dpiOf, upscaleOf } from "./layout";
import { type PrintDoc, printPdf } from "./pdf";

/** The JPEG quality of the print picture. */
const JPEG_QUALITY = 0.92;

/** The picture of the print as a JPEG: the photo with the base over it (no Grid), scaled up when it
 * would print under 300 dpi. */
async function pictureJpeg(
	photo: ImageData,
	base: Call | null,
	/** How wide the picture prints, in cm. */
	widthCm: number,
): Promise<PrintDoc["image"]> {
	const layers: ImageData[] = [photo];
	if (base) {
		const long = Math.min(
			BASE_LONG_MAX,
			Math.max(8, photo.width, photo.height),
		);
		layers.push((await draw(photo, base, long)).layer);
	}
	const top = layers.at(-1) ?? photo;
	const up = upscaleOf(top.width, top.height, dpiOf(top.width, widthCm));
	const w = Math.max(1, Math.round(top.width * up));
	const h = Math.max(1, Math.round(top.height * up));
	const canvas = new OffscreenCanvas(w, h);
	const g = canvas.getContext("2d");
	if (!g) throw new Error("This browser cannot draw the print picture.");
	g.fillStyle = "#fff";
	g.fillRect(0, 0, w, h);
	g.imageSmoothingEnabled = true;
	g.imageSmoothingQuality = "high";
	for (const layer of layers) {
		const bitmap = await createImageBitmap(layer);
		g.drawImage(bitmap, 0, 0, w, h);
		bitmap.close();
	}
	const blob = await canvas.convertToBlob({
		type: "image/jpeg",
		quality: JPEG_QUALITY,
	});
	return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h };
}

/** The PDF file of the print. */
export async function makePrint(
	photo: ImageData,
	base: Call | null,
	doc: Omit<PrintDoc, "image">,
): Promise<Blob> {
	const image = await pictureJpeg(photo, base, doc.pic.w * doc.plan.scale);
	const bytes = printPdf({ ...doc, image });
	return new Blob([bytes as Uint8Array<ArrayBuffer>], {
		type: "application/pdf",
	});
}

/** Saves a file through a download link; the link is let go a minute later. */
export function saveFile(blob: Blob, name: string) {
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = name;
	a.hidden = true;
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
