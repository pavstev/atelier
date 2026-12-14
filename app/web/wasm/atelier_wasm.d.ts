/* tslint:disable */
/* eslint-disable */

/**
 * One photo kept between draws: the RGB copy and the last work picture (the resize to `long`).
 * A knob change then redraws from the kept work picture.
 */
export class Photo {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The Charcoal layer: the photo as charcoal on paper, opaque. `style` is 0 to 3 (vine,
     * compressed, eraser, toned). `grain`, `edges` and `smudge` are percents: 50 is the style as it
     * is, 0 turns the part off, 100 doubles it. Nothing follows the layer.
     *
     * # Errors
     * A number out of range.
     */
    charcoal(long: number, style: number, grain: number, edges: number, smudge: number): Uint8Array;
    /**
     * The Grid layer by parts: the width and the height each cut into `parts` equal parts (2 to
     * 24), the same lines as [`Photo::grid`].
     *
     * # Errors
     * A `long` or `parts` out of range.
     */
    gridParts(long: number, parts: number): Uint8Array;
    /**
     * The Grid layer: one white line with a thin dark edge on a clear layer, squares from the top
     * left corner. `milli`
     * counts the squares across the width in thousandths (7500 is 7.5, for a grid of whole cm on
     * a paper; 100 to 500000).
     *
     * # Errors
     * A `long` or `milli` out of range.
     */
    grid(long: number, milli: number): Uint8Array;
    /**
     * Keeps the photo of these RGBA bytes.
     *
     * # Errors
     * A length that does not fit the size.
     */
    constructor(rgba: Uint8Array | number[], width: number, height: number);
    /**
     * The Shapes layer: flat shapes, each in one of at most `mixes` (4 to 24) mixes of paint,
     * opaque. After the layer come one byte with the mix count and 3 bytes (RGB) per mix,
     * darkest first; then the anchor count (u32 little endian) and 7 bytes per shape: `x`, `y`
     * and `r` (u16 little endian, px of the work picture) and the mix (u8, its index in the
     * mixes), the place of its number.
     *
     * # Errors
     * A number out of range.
     */
    shapes(long: number, detail: number, mixes: number): Uint8Array;
    /**
     * The Values layer: the photo in a few gray tones, opaque. `preset` is 0 to 4 (Notan, Three,
     * Five, Families, Gray). After the layer come one byte with the tone count and 3 bytes (RGB)
     * per tone, darkest first. Gray has no steps: its tone count is 0.
     *
     * # Errors
     * A `long`, `preset` or `detail` out of range.
     */
    values(long: number, preset: number, detail: number): Uint8Array;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_photo_free: (a: number, b: number) => void;
    readonly photo_charcoal: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly photo_grid: (a: number, b: number, c: number, d: number) => void;
    readonly photo_gridParts: (a: number, b: number, c: number, d: number) => void;
    readonly photo_new: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly photo_shapes: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly photo_values: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
    readonly __wbindgen_export: (a: number) => void;
    readonly __wbindgen_export2: (a: number, b: number, c: number) => void;
    readonly __wbindgen_export3: (a: number, b: number) => number;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
