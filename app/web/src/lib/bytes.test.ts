// The hex text of bytes and the SHA-256 of a file, without a browser.
import assert from "node:assert/strict";
import { test } from "node:test";
import { hex, sha256Hex } from "./bytes.ts";

test("test_hex_writes_two_digits_per_byte", () => {
	assert.equal(hex(new Uint8Array([0, 15, 255])), "000fff");
});

test("test_the_hash_tells_two_files_with_the_same_name_and_size_apart", async () => {
	const one = new Blob([new Uint8Array([1, 2, 3, 4])]);
	const two = new Blob([new Uint8Array([1, 2, 3, 5])]);
	const h1 = await sha256Hex(one);
	assert.match(h1, /^[0-9a-f]{64}$/);
	assert.equal(await sha256Hex(new Blob([new Uint8Array([1, 2, 3, 4])])), h1);
	assert.notEqual(await sha256Hex(two), h1);
});
