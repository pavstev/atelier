// The one reload after a lazy chunk is gone, without a browser.
import assert from "node:assert/strict";
import { test } from "node:test";
import { RELOAD_FLAG, RELOAD_GAP_MS, reloadOnce } from "./reloadOnce.ts";

test("test_reload_once_reloads_then_waits_a_minute", () => {
	const map = new Map<string, string>();
	const store = {
		getItem: (k: string) => map.get(k) ?? null,
		setItem: (k: string, v: string) => void map.set(k, v),
	};
	let reloads = 0;
	const reload = () => void reloads++;
	assert.equal(reloadOnce(store, reload, 1_000), true);
	assert.equal(map.has(RELOAD_FLAG), true);
	// the chunk is still broken on the reloaded page: no loop
	assert.equal(reloadOnce(store, reload, 2_000), false);
	assert.equal(reloadOnce(store, reload, 1_000 + RELOAD_GAP_MS - 1), false);
	assert.equal(reloads, 1);
	// a minute later one more reload is allowed
	assert.equal(reloadOnce(store, reload, 1_000 + RELOAD_GAP_MS), true);
	assert.equal(reloads, 2);
	// a storage that throws never reloads, and never throws
	const broken = {
		getItem: () => {
			throw new Error("denied");
		},
		setItem: () => {
			throw new Error("denied");
		},
	};
	assert.equal(reloadOnce(broken, reload), false);
	assert.equal(reloads, 2);
});
