// "My paints": which tubes of the catalogue (`paints.ts`) the painter owns. The mix advice
// (`mix.ts`) uses only these. The choice is saved on this device (`KEYS.paints`) and read by the
// menu and by the picker card. White and black are always in, whatever was saved. This file knows
// no paint data, only ids, so the stage bar can load it at once and the catalogue stays in the
// picker chunk. Unknown ids are dropped by `mix.ts` when it reads the choice.
import { useSyncExternalStore } from "react";
import { KEYS, loadJson, saveJson } from "@/lib/storage";

/** The ids that are always on: the mixer needs a white to lighten and a black to darken. */
export const ALWAYS = ["white", "black"] as const;

/** The starting set: the six paints of the first picker. */
export const DEFAULT_PAINTS: readonly string[] = [
	"white",
	"yellow",
	"red",
	"lake",
	"phthalo",
	"black",
];

/** A saved or given list, cleaned: only text ids, none twice, with the always-on paints in. */
export function cleanPaints(raw: unknown): readonly string[] {
	const ids = Array.isArray(raw)
		? raw.filter((x): x is string => typeof x === "string")
		: DEFAULT_PAINTS;
	return [...new Set([...ALWAYS, ...ids])];
}

let current: readonly string[] = loadJson(KEYS.paints, cleanPaints);
const listeners = new Set<() => void>();

/** The ids of the paints the painter owns now. The same array until the choice changes. */
export const getMyPaints = () => current;

/** Sets the choice, saves it and tells every listener. */
export function setMyPaints(ids: readonly string[]) {
	current = cleanPaints(ids);
	saveJson(KEYS.paints, current);
	for (const f of listeners) f();
}

const subscribe = (f: () => void) => {
	listeners.add(f);
	return () => listeners.delete(f);
};

/** The paints the painter owns, as a hook. */
export const useMyPaints = () => useSyncExternalStore(subscribe, getMyPaints);
