// The layers worker owns one wasm instance and the photo on screen, kept prepared between
// draws, so a knob redraws at once. It talks in the types of `messages.ts`.

import { keepNewest } from "@/lib/lru";
import init, { Photo } from "../../wasm/atelier_wasm.js";
import type { Call } from "./calls";
import {
	PHOTO_GONE,
	type WorkerRequest,
	type WorkerResponse,
} from "./messages";
import { splitDraw } from "./split";

/**
 * How many photos the worker keeps: the one on screen. A photo that was dropped is sent again
 * when a draw asks for it (`withPhoto` in `coreClient.ts`), so a draw of a photo that lost its
 * tab still works.
 */
const KEEP_PHOTOS = 1;

const ready = init();
/** The kept photos by id, oldest first. */
const photos = new Map<number, Photo>();

function current(id: number): Photo {
	const p = photos.get(id);
	if (!p) throw new Error(PHOTO_GONE);
	return p;
}

function keep(id: number, p: Photo): void {
	photos.get(id)?.free();
	photos.delete(id);
	photos.set(id, p);
	keepNewest(photos, KEEP_PHOTOS, (_, old) => old.free());
}

function draw(p: Photo, long: number, c: Call): Uint8Array {
	switch (c.layer) {
		case "shapes":
			return p.shapes(long, c.detail, c.mixes);
		case "values":
			return p.values(long, c.preset, c.detail);
		case "charcoal":
			return p.charcoal(long, c.style, c.grain, c.edges, c.smudge);
		case "grid":
			return "parts" in c ? p.gridParts(long, c.parts) : p.grid(long, c.milli);
	}
}

const reply = (msg: WorkerResponse, transfer: Transferable[] = []) =>
	postMessage(msg, { transfer });

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
	const r = e.data;
	try {
		await ready;
		if (r.kind === "load") {
			keep(r.photo, new Photo(new Uint8Array(r.rgba), r.width, r.height));
			reply({ id: r.id, ok: true, kind: "load", held: photos.size });
			return;
		}
		const p = current(r.photo);
		const t = performance.now();
		const out = draw(p, r.long, r.call);
		const ms = performance.now() - t;
		const { width, height, rgba: pixels, tones, anchors } = splitDraw(out);
		reply(
			{
				id: r.id,
				ok: true,
				kind: "draw",
				width,
				height,
				rgba: pixels.buffer,
				tones,
				anchors,
				ms,
			},
			[pixels.buffer],
		);
	} catch (err) {
		reply({
			id: r.id,
			ok: false,
			error: String(err instanceof Error ? err.message : err),
		});
	}
};
