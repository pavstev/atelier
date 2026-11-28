// The names of the Grid label columns. No React and no DOM, so a node test can load it.

/** Spreadsheet letters for a 0-based column: 0 is A, 25 is Z, 26 is AA. */
export function columnLetters(i: number): string {
	let n = Math.max(0, Math.floor(i));
	let out = "";
	do {
		out = String.fromCharCode(65 + (n % 26)) + out;
		n = Math.floor(n / 26) - 1;
	} while (n >= 0);
	return out;
}
