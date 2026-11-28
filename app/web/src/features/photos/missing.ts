// What the photo on screen still lacks: a photo that is shown right after an add has no tiny
// preview yet. It is made from the decoded pixels (`missingFromPixels`).
import type { Doc } from "./store";
import { thumbnail } from "./thumb";

/** A row that lacks nothing. */
export const isComplete = (d: Doc) => Boolean(d.thumb);

/** What the photo on screen lacks, made from its decoded pixels. */
export async function missingFromPixels(
	d: Doc,
	photo: ImageData,
): Promise<Partial<Doc>> {
	const change: Partial<Doc> = {};
	if (!d.thumb) {
		const thumb = await thumbnail(photo);
		if (thumb) change.thumb = thumb;
	}
	return change;
}
