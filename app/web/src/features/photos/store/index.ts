// The photos on this device ("docs"), one list for all of them. Three homes, all on this device,
// nothing leaves it: the original files in IndexedDB (`idb.ts`), the list and
// which photo is on screen in localStorage (`schema.ts`, joined with another tab by `merge.ts`),
// and the decoded pixels in a small cache in memory (`cache.ts`). One file per job; this index is
// the one import for the rest of the app.
export { decoded } from "./cache";
export { deleteFile, loadFile, saveFile, storedIds } from "./idb";
export { mergeDocs } from "./merge";
export { sweepOrphans } from "./orphans";
export { type DocsAction, docsReducer } from "./reducer";
export { type Doc, readActive, readDocs, writeActive } from "./schema";
