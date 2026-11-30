// The hooks of the Mac app status pill: is this the Mac app, is it in full screen (the `data-full`
// attribute that `main.tsx` keeps on <html>), the time now, and the battery from the native
// `battery` command (`app/desktop/src/main.rs`).
import { useEffect, useState, useSyncExternalStore } from "react";
import { type Battery, msToNextMinute, parseBattery } from "./status.ts";

type Invoke = (cmd: string) => Promise<unknown>;

/** True in the Mac app (Tauri), never in the browser or the PWA. */
export const isMacApp = (): boolean =>
	typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** Full screen, from the `data-full` attribute of <html>. */
export function useFullScreen(): boolean {
	return useSyncExternalStore(
		(notify) => {
			const watch = new MutationObserver(notify);
			watch.observe(document.documentElement, {
				attributes: true,
				attributeFilter: ["data-full"],
			});
			return () => watch.disconnect();
		},
		() => document.documentElement.hasAttribute("data-full"),
		() => false,
	);
}

/** The time now in ms. While `active` it ticks 4 times a second when `fast` (a running timer), else on the minute. */
export function useNow(active: boolean, fast: boolean): number {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		if (!active) return;
		let id: ReturnType<typeof setTimeout>;
		const tick = () => {
			const t = Date.now();
			setNow(t);
			id = setTimeout(tick, fast ? 250 : msToNextMinute(t) + 20);
		};
		tick();
		return () => clearTimeout(id);
	}, [active, fast]);
	return now;
}

/** The battery, read now and then every 60 s while `active`; null with no battery or no answer. */
export function useBattery(active: boolean): Battery | null {
	const [battery, setBattery] = useState<Battery | null>(null);
	useEffect(() => {
		if (!active) return;
		const invoke = (
			window as unknown as {
				__TAURI_INTERNALS__?: { invoke?: Invoke };
			}
		).__TAURI_INTERNALS__?.invoke;
		if (!invoke) return;
		let live = true;
		const read = () => {
			invoke("battery").then(
				(text) => {
					if (live)
						setBattery(typeof text === "string" ? parseBattery(text) : null);
				},
				() => {
					if (live) setBattery(null);
				},
			);
		};
		read();
		const id = setInterval(read, 60_000);
		return () => {
			live = false;
			clearInterval(id);
		};
	}, [active]);
	return battery;
}
