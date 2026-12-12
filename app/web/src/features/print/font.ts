// The one PDF font, Helvetica (a standard font every PDF reader has, so nothing is embedded): the
// width of a text and its bytes in the WinAnsi code page. No React and no DOM.

/** Helvetica widths of the characters 32 to 126, in 1/1000 of the font size. */
const ASCII = [
	278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278,
	278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584,
	584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556,
	833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278,
	278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222,
	500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500,
	500, 334, 260, 334, 584,
];

/** The WinAnsi bytes 128 to 159 that hold a character outside Latin-1. */
const SPECIAL: Record<string, number> = {
	"€": 0x80,
	"…": 0x85,
	"•": 0x95,
	"‘": 0x91,
	"’": 0x92,
	"“": 0x93,
	"”": 0x94,
	"–": 0x96,
	Š: 0x8a,
	š: 0x9a,
	Ž: 0x8e,
	ž: 0x9e,
	Œ: 0x8c,
	œ: 0x9c,
	Ÿ: 0x9f,
};

/** The WinAnsi byte of one character: Latin-1 as is, a few others by table, a letter with a mark
 * as the bare letter (č is c), anything else "?". */
function byteOf(ch: string): number {
	const c = ch.codePointAt(0) ?? 63;
	if ((c >= 32 && c <= 126) || (c >= 160 && c <= 255)) return c;
	const special = SPECIAL[ch];
	if (special !== undefined) return special;
	if (ch === "đ") return 100;
	if (ch === "Đ") return 68;
	const bare = ch.normalize("NFD").replace(/\p{M}/gu, "");
	const b = bare.codePointAt(0) ?? 63;
	return bare.length === 1 && b >= 32 && b <= 126 ? b : 63;
}

/** The bytes of a text in WinAnsi. */
export function winAnsi(text: string): number[] {
	return Array.from(text, byteOf);
}

/** The width of a text in points at `size` points. */
export function textWidth(text: string, size: number): number {
	let w = 0;
	for (const b of winAnsi(text)) {
		w += b >= 32 && b <= 126 ? (ASCII[b - 32] ?? 556) : b === 0xd7 ? 584 : 556;
	}
	return (w * size) / 1000;
}

/** A text cut short with "..." so it is at most `max` points wide at `size`. */
export function fitText(text: string, size: number, max: number): string {
	if (textWidth(text, size) <= max) return text;
	let t = text;
	while (t.length > 1 && textWidth(`${t}...`, size) > max) t = t.slice(0, -1);
	return `${t.trimEnd()}...`;
}
