// The small caches that drop the oldest entry, without a browser.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keepNewest, Lru } from "./lru.ts";

test("test_keep_newest_and_lru_drop_the_oldest", () => {
	const m = new Map([
		["a", 1],
		["b", 2],
		["c", 3],
	]);
	const dropped: string[] = [];
	keepNewest(m, 2, (k) => dropped.push(k));
	assert.deepEqual([...m.keys()], ["b", "c"]);
	assert.deepEqual(dropped, ["a"]);
	const lru = new Lru<number>(2);
	lru.set("a", 1);
	lru.set("b", 2);
	lru.get("a"); // a is the newest now
	lru.set("c", 3);
	assert.equal(lru.get("b"), undefined);
	assert.equal(lru.get("a"), 1);
});
