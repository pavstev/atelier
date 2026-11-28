// The photo worker: decodes a photo file to RGBA pixels off the main thread. Pixels go back as a
// transfer. Nothing leaves the device.
import { decodePixels } from "./photo.ts";

type Req = { id: number; file: Blob };

self.onmessage = async (e: MessageEvent<Req>) => {
	const { id, file } = e.data;
	try {
		const img = await decodePixels(file);
		self.postMessage({ id, ok: img }, [img.data.buffer]);
	} catch (err) {
		self.postMessage({ id, error: String(err) });
	}
};
