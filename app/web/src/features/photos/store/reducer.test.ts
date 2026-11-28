// Each change of the photo list, without a browser.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Doc } from "./clean.ts";
import { docsReducer } from "./reducer.ts";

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

test("test_the_docs_reducer_applies_each_change_and_keeps_the_array_when_nothing_changes", () => {
	const [a, b, c] = ["a", "b", "c"].map(doc) as [Doc, Doc, Doc];
	const list = [a, b];
	const ids = (l: Doc[]) => l.map((d) => d.id);
	// patch: one row changes; a missing id changes nothing and gives back the same array
	assert.equal(
		docsReducer(list, {
			type: "patch",
			id: "b",
			change: { name: "renamed" },
		})[1]?.name,
		"renamed",
	);
	assert.equal(docsReducer(list, { type: "patch", id: "x", change: {} }), list);
	// show: a new row goes on top; a known row is made again (preview cleared, hash kept)
	assert.deepEqual(
		ids(docsReducer(list, { type: "show", doc: { ...c, hash: "h" } })),
		["c", "a", "b"],
	);
	const known = docsReducer([{ ...a, thumb: "t", hash: "old" }, b], {
		type: "show",
		doc: { ...a, width: 9, height: 8, at: 5 },
	})[0];
	assert.deepEqual(known, {
		...a,
		thumb: "",
		width: 9,
		height: 8,
		at: 5,
		hash: "old",
	});
	// join: new rows go right under `after`, in order; a row already there is not added twice
	assert.deepEqual(
		ids(
			docsReducer(list, {
				type: "join",
				rest: [doc("x"), doc("y"), a],
				replaced: new Map(),
				at: 1,
				after: "a",
			}),
		),
		["a", "x", "y", "b"],
	);
	assert.equal(
		docsReducer(list, {
			type: "join",
			rest: [],
			replaced: new Map(),
			at: 1,
			after: null,
		}),
		list,
	);
	// remove, drop and keep
	assert.deepEqual(ids(docsReducer(list, { type: "remove", id: "a" })), ["b"]);
	assert.equal(docsReducer(list, { type: "remove", id: "z" }), list);
	assert.deepEqual(
		ids(docsReducer(list, { type: "drop", ids: new Set(["b"]) })),
		["a"],
	);
	assert.equal(docsReducer(list, { type: "drop", ids: new Set(["zz"]) }), list);
	assert.equal(
		docsReducer(list, { type: "keep", ids: new Set(["a", "b"]) }),
		list,
	);
	assert.deepEqual(
		ids(docsReducer(list, { type: "keep", ids: new Set(["b"]) })),
		["b"],
	);
});
