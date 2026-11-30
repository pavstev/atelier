// Unit tests of the core answer split: the picture, the tones and the shape anchors.
// Run with `pnpm --dir app/web exec node --test "src/**/*.test.ts"`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { splitDraw } from "./split.ts";

/** An answer: a w x h picture whose bytes are all `fill`, then the extra bytes. */
function answer(w: number, h: number, fill: number, extra: number[]) {
	const out = new Uint8Array(8 + w * h * 4 + extra.length);
	const view = new DataView(out.buffer);
	view.setUint32(0, w, true);
	view.setUint32(4, h, true);
	out.fill(fill, 8, 8 + w * h * 4);
	out.set(extra, 8 + w * h * 4);
	return out;
}

const u16 = (n: number) => [n & 255, n >> 8];
const u32 = (n: number) => [...u16(n & 0xffff), ...u16(n >>> 16)];

test("a plain picture has no tones and no anchors", () => {
	const r = splitDraw(answer(2, 3, 9, []));
	assert.equal(r.width, 2);
	assert.equal(r.height, 3);
	assert.equal(r.rgba.length, 24);
	assert.equal(r.tones, undefined);
	assert.equal(r.anchors, undefined);
});

test("Values: the tones are read and there is no anchor block", () => {
	const r = splitDraw(answer(2, 2, 7, [2, 10, 20, 30, 200, 210, 220]));
	assert.deepEqual(r.tones, [
		[10, 20, 30],
		[200, 210, 220],
	]);
	assert.equal(r.anchors, undefined);
});

test("Shapes: the mixes and the anchors are read, little endian", () => {
	const extra = [
		...[3, 1, 2, 3, 4, 5, 6, 7, 8, 9], // 3 mixes
		...u32(2), // 2 anchors
		...[...u16(300), ...u16(513), ...u16(40), 2],
		...[...u16(1), ...u16(65535), ...u16(7), 0],
	];
	const r = splitDraw(answer(2, 2, 7, extra));
	assert.deepEqual(r.tones, [
		[1, 2, 3],
		[4, 5, 6],
		[7, 8, 9],
	]);
	assert.deepEqual(r.anchors, [
		{ x: 300, y: 513, r: 40, mix: 2 },
		{ x: 1, y: 65535, r: 7, mix: 0 },
	]);
});

test("Shapes: zero anchors give an empty list", () => {
	const r = splitDraw(answer(1, 1, 0, [1, 5, 5, 5, ...u32(0)]));
	assert.deepEqual(r.anchors, []);
});

test("the split reads a view that does not start at byte 0", () => {
	const inner = answer(1, 1, 3, [
		1,
		1,
		2,
		3,
		...u32(1),
		...u16(5),
		...u16(6),
		...u16(7),
		0,
	]);
	const wide = new Uint8Array(inner.length + 5);
	wide.set(inner, 5);
	const r = splitDraw(wide.subarray(5));
	assert.deepEqual(r.anchors, [{ x: 5, y: 6, r: 7, mix: 0 }]);
	assert.deepEqual(r.tones, [[1, 2, 3]]);
});
