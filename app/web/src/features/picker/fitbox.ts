// The saved calibrations of the paints (`fit.ts`): one fit per paint id, kept on this device
// (`KEYS.paintFits`) and applied to the mixer (`mix.ts`) at once, when this file loads and at every
// change. The menu, the picker card and the dots read them through `useFits`. This file belongs to
// the picker chunk, because the cleaner needs the catalogue; the picker and the My paints card both
// import it, so a recipe never runs on paints that are not yet fitted.
import { useSyncExternalStore } from "react";
import { KEYS, loadJson, saveJson } from "@/lib/storage";
import { cleanFits, type Fit, type Fits } from "./fit";
import { setFits } from "./mix";

let current: Fits = loadJson(KEYS.paintFits, cleanFits);
setFits(current);
const listeners = new Set<() => void>();

/** The fits now. The same object until a fit changes. */
export const getFits = () => current;

function set(next: Fits) {
	current = next;
	setFits(next);
	saveJson(KEYS.paintFits, next);
	for (const f of listeners) f();
}

/** Saves the calibration of one paint. */
export const saveFit = (id: string, fit: Fit) =>
	set(cleanFits({ ...current, [id]: fit }));

/** Takes the calibration of one paint away: it goes back to the catalogue. */
export function resetFit(id: string) {
	const { [id]: _gone, ...rest } = current;
	set(rest);
}

const subscribe = (f: () => void) => {
	listeners.add(f);
	return () => listeners.delete(f);
};

/** The calibrations, as a hook. */
export const useFits = () => useSyncExternalStore(subscribe, getFits);
