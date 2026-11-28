// Joining the photo list of this page with the one another tab saved, without a browser.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Doc } from "./clean.ts";
import { mergeDocs } from "./merge.ts";

const doc = (name: string): Doc => ({
	id: name,
	name,
	size: 1,
	width: 0,
	height: 0,
	at: 1,
	thumb: "",
	hash: "",
});

test("test_merge_keeps_what_each_tab_added_and_drops_what_one_removed", () => {
	const [a, b, c, d] = ["a", "b", "c", "d"].map(doc) as [Doc, Doc, Doc, Doc];
	const base = [a, b];
	const ids = (l: Doc[]) => l.map((x) => x.id);
	// this page added c on top; another tab added d
	assert.deepEqual(ids(mergeDocs(base, [c, a, b], [d, a, b])), [
		"c",
		"d",
		"a",
		"b",
	]);
	// another tab removed b: it goes, whatever this page thinks
	assert.deepEqual(ids(mergeDocs(base, [a, b], [a])), ["a"]);
	// this page removed a: it stays gone even though storage still holds it
	assert.deepEqual(ids(mergeDocs(base, [b], [a, b])), ["b"]);
	// both have a photo: this page's fields win
	const mine = { ...a, name: "mine" };
	assert.equal(
		mergeDocs(base, [mine, b], [{ ...a, name: "theirs" }, b])[0]?.name,
		"mine",
	);
});
