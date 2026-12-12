// The calibration session: which paint is being calibrated, the mixing ratio, the three samples taken
// from the photo and which one is waiting for the next click. It lives outside React, because the
// My paints card closes on a press on the photo (`stage/Popup.tsx`) while the picker (`Picker.tsx`)
// takes the sample, and a docked card carries on in the picker overlay. Nothing here is saved: a
// session lasts until the page closes. No photo is kept, only three colors.
import { useSyncExternalStore } from "react";
import type { Rgb } from "./spectral";

/** The three samples of a calibration: the bare paper, the paint alone, the paint with white. */
export type Kind = "paper" | "paint" | "tint";

export type Session = {
	/** A calibration is under way: the docked card shows (when the My paints card is shut). */
	open: boolean;
	paintId: string;
	/** Parts of white to one part of paint in the tint swatch. */
	whiteParts: number;
	/** The sample the next click on the photo takes, or none. */
	armed: Kind | null;
	samples: Readonly<Partial<Record<Kind, Rgb>>>;
	/** The My paints card is mounted and shows the controls itself. */
	hosted: boolean;
};

let state: Session = {
	open: false,
	paintId: "yellow",
	whiteParts: 4,
	armed: null,
	samples: {},
	hosted: false,
};
const listeners = new Set<() => void>();

export const getSession = () => state;

function update(patch: Partial<Session>) {
	state = { ...state, ...patch };
	for (const f of listeners) f();
}

/** The next click on the photo takes this sample. */
export const arm = (kind: Kind) => update({ open: true, armed: kind });

/** Stops waiting for a click. */
export const disarm = () => {
	if (state.armed) update({ armed: null });
};

/** Stores a sample and stops waiting. */
export const give = (kind: Kind, rgb: Rgb) =>
	update({ armed: null, samples: { ...state.samples, [kind]: rgb } });

/** Picks another paint: its own samples are gone, the paper stays (it is the same sheet). */
export function pickPaint(id: string) {
	if (id === state.paintId) return;
	const { paper } = state.samples;
	update({ paintId: id, armed: null, samples: paper ? { paper } : {} });
}

export const pickRatio = (whiteParts: number) => update({ whiteParts });

/** Forgets the samples. */
export const clearSamples = () => update({ armed: null, samples: {} });

/** Ends the session: the docked card goes and the samples with it. */
export const closeSession = () =>
	update({ open: false, armed: null, samples: {} });

/** The My paints card says it is on screen (or gone), so the docked card does not repeat it. */
export const host = (hosted: boolean) => {
	if (state.hosted !== hosted) update({ hosted });
};

const subscribe = (f: () => void) => {
	listeners.add(f);
	return () => listeners.delete(f);
};

/** The session, as a hook. */
export const useSession = () => useSyncExternalStore(subscribe, getSession);

/** Turns the color picker on (its bar button) when it is off, so a click on the photo can take a
 * sample. The picker toggle lives in the stage bar, outside this folder, so the button is pressed
 * as a person would. Does nothing when the picker is on or the bar is not there. */
export function ensurePicker() {
	const button = document.querySelector<HTMLElement>(
		'[data-testid="tool-picker"]',
	);
	if (button && button.getAttribute("aria-pressed") !== "true") button.click();
}
