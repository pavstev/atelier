// Unit test of the Grid label letters.
// Run with `pnpm --dir app/web exec node --test "src/**/*.test.ts"`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { columnLetters } from "./gridLetters.ts";

test("the columns are named A to Z, then AA, AB and on", () => {
	assert.equal(columnLetters(0), "A");
	assert.equal(columnLetters(25), "Z");
	assert.equal(columnLetters(26), "AA");
	assert.equal(columnLetters(27), "AB");
	assert.equal(columnLetters(51), "AZ");
	assert.equal(columnLetters(53), "BB");
	assert.equal(columnLetters(701), "ZZ");
	assert.equal(columnLetters(702), "AAA");
});
