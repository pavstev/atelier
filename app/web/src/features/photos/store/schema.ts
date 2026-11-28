// The two small saved facts of the photo list: the list itself and the id of the photo on screen.
// How a row is cleaned is in `clean.ts`.
import { KEYS, loadJson, loadText, saveText } from "@/lib/storage";
import { cleanDocs, type Doc } from "./clean";

export type { Doc };

export const readDocs = (): Doc[] => loadJson(KEYS.docs, cleanDocs, () => []);

/** The id of the photo that was on screen last, or null. */
export const readActive = (): string | null => loadText(KEYS.active);

export const writeActive = (id: string | null) => saveText(KEYS.active, id);
