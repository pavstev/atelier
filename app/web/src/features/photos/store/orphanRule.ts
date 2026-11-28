// The rule for stored files that no photo of the list owns. Plain code with no storage, so a unit
// test can run it (`orphanRule.test.ts`). The sweep that uses it is in `orphans.ts`.

/** How long a stored file may go without an owner before the sweep deletes it, in ms. */
export const ORPHAN_MS = 10 * 60_000;

/**
 * Which stored files nobody owns. `seen` holds the first sighting of each orphan; the result keeps
 * the sightings that are still orphans.
 */
export function orphansToDelete(
	stored: string[],
	listed: ReadonlySet<string>,
	seen: Record<string, number>,
	now: number,
): { del: string[]; seen: Record<string, number> } {
	const del: string[] = [];
	const next: Record<string, number> = {};
	for (const id of stored) {
		if (listed.has(id)) continue;
		const at = seen[id];
		if (typeof at === "number" && now - at >= ORPHAN_MS) del.push(id);
		else next[id] = typeof at === "number" ? at : now;
	}
	return { del, seen: next };
}
