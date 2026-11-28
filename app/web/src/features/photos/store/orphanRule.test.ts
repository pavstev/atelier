// The rule for stored files without an owner, without a browser.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ORPHAN_MS, orphansToDelete } from "./orphanRule.ts";

test("test_orphans_are_deleted_only_after_ten_minutes", () => {
	const now = 1_000_000_000;
	const listed = new Set(["own"]);
	const out = orphansToDelete(
		["own", "new", "old", "edge"],
		listed,
		{ old: now - ORPHAN_MS - 1, edge: now - ORPHAN_MS + 1, gone: now - 5 },
		now,
	);
	assert.deepEqual(out.del, ["old"]);
	// a new orphan is noted now, a young one keeps its date, one that is gone is forgotten
	assert.deepEqual(out.seen, { new: now, edge: now - ORPHAN_MS + 1 });
});
