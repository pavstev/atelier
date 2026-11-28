// The photo list search: the words, the match and the highlight, without a browser. The page-level
// behavior (typing, Esc, the count) is in e2e/photos.spec.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { highlight, matches, words } from "./search.ts";
import type { Doc } from "./store/clean.ts";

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

test("test_words_fold_case_and_accents", () => {
	assert.deepEqual(words("  Café   MONA "), ["cafe", "mona"]);
	assert.deepEqual(words("   "), []);
});

test("test_matches_needs_every_word", () => {
	const d = doc("Mona Lisa.JPG");
	assert.equal(matches(d, []), true);
	assert.equal(matches(d, words("lisa mona")), true);
	assert.equal(matches(d, words("lisa david")), false);
	// the extension counts, and accents are ignored on both sides
	assert.equal(matches(doc("Café.png"), words("CAFE png")), true);
});

test("test_highlight_marks_the_matched_pieces", () => {
	assert.deepEqual(highlight("Mona Lisa", words("on lis")), [
		{ text: "M", hit: false },
		{ text: "on", hit: true },
		{ text: "a ", hit: false },
		{ text: "Lis", hit: true },
		{ text: "a", hit: false },
	]);
	assert.deepEqual(highlight("abc", []), [{ text: "abc", hit: false }]);
});
