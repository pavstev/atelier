// How a saved photo list is cleaned, without a browser.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanDocs } from "./clean.ts";

test("test_a_saved_list_loads_and_drops_what_it_does_not_know", () => {
	const saved = [
		// unknown fields (an old folder field, the old bigger-preview flag) are dropped, the rest stays
		{
			id: "a",
			name: "a.jpg",
			size: 5,
			at: 3,
			folder: "f1",
			faces: 2,
			preview: true,
		},
		{ id: "a", name: "twin.jpg" },
		{ name: "no id" },
		null,
		{
			id: "b",
			name: "b.jpg",
			thumb: "data:image/jpeg;base64,xx",
			hash: "nope",
		},
	];
	const list = cleanDocs(saved);
	assert.deepEqual(
		list.map((d) => d.id),
		["a", "b"],
	);
	assert.deepEqual(list[0], {
		id: "a",
		name: "a.jpg",
		size: 5,
		width: 0,
		height: 0,
		at: 3,
		thumb: "",
		hash: "",
	});
	assert.equal(list[1]?.thumb, "data:image/jpeg;base64,xx");
	assert.equal(list[1]?.hash, "");
	assert.deepEqual(cleanDocs("broken"), []);
});
