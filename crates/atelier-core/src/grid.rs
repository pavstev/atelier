//! The Grid layer: squares by count across the width, as lines on a clear picture.
//!
//! The lines cover the whole photo at its own size: nothing is cropped. The grid has `milli /
//! 1000` squares across the width (a count in thousandths, so a grid of whole cm on a paper is a
//! count like 7.5), the same square size down the height, and no labels. The squares start at the
//! top left corner, so a count that is not whole leaves a part square at the right and the
//! bottom. Every line is as wide as [`LINE_WIDTH`] says, all alike: no heavy lines, no thirds.
//!
//! Every line is one light line (white, about 0.9 alpha) with a thin dark edge (black, about 0.45
//! alpha) of 1 px on each side, so it reads on a light and on a dark photo alike. The picture under
//! it plays no part. A line thinner than 1 px is drawn 1 px wide and see-through in step, so the
//! thinnest lines stay thin on screen.
//!
//! A second mode, [`split_layer`], cuts the width and the height each into the same number of
//! equal parts (3 gives a 3 x 3 grid of cells with the shape of the photo), with the same lines.
//!
//! Same input, same bytes: integer line positions, no antialiasing.

use crate::error::{Error, Result};

/// Thousandths in one square: the count of a grid is `squares * MILLI`.
const MILLI: usize = 1000;
/// The fewest and the most squares across the width a count takes, in thousandths: 0.1 to
/// 500 squares (`GRID_MILLI_MIN` and `GRID_MILLI_MAX` in `app/web/src/features/size/paper.ts`).
/// A grid of cm on a paper needs a count that is not whole, e.g. 30 cm in steps of 4 cm is 7.5.
const MILLI_MIN: usize = 100;
const MILLI_MAX: usize = 500_000;
/// The line width, in px at a long side of 2048, so 2 is 1 px on the 1024 px screen picture.
const LINE_WIDTH: usize = 2;
/// The alpha of the white line and of its dark edge, out of 255 (about 0.9 and 0.45).
const CORE_ALPHA: u8 = 230;
const EDGE_ALPHA: u8 = 115;

/// `n * d / div` rounded to the nearest integer, in u64 so it cannot overflow.
fn scaled(n: u64, d: u64, div: u64) -> usize {
    ((n * d + div / 2) / div) as usize
}

/// How one kind of line is drawn: `px` wide, with this alpha (255 is opaque).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Line {
    px: usize,
    alpha: u8,
}

/// A line `n / 256` px wide: rounded to whole px from 1 px up, and under 1 px drawn 1 px
/// wide with the alpha of its share of a px.
fn line_of(n: u64) -> Line {
    if n >= 256 {
        Line {
            px: scaled(n, 1, 256),
            alpha: 255,
        }
    } else {
        Line {
            px: 1,
            alpha: scaled(n, 255, 256).max(1) as u8,
        }
    }
}

/// Raises the alpha of a pixel to `a` (never lowers it).
fn mark(mask: &mut [u8], i: usize, a: u8) {
    mask[i] = mask[i].max(a);
}

/// The line positions along a side of `len` px for squares of `w / cells` px, where `milli` is
/// `cells` in thousandths (a whole count is `1000 * cells`). The ends of the side are not lines.
/// Integers only: line `j` is at `(2000 j w + m) / (2 m)`, rounded down, where `m` is `milli`.
/// For a whole count this is the same position as `(2 j w + c) / (2 c)`.
fn line_spots(len: usize, w: usize, milli: usize) -> Vec<usize> {
    let (len, w, m) = (len as i64, w as i64, milli as i64);
    // no more than `len` lines fit, so the range ends
    (1..=len)
        .map(|j| (2 * MILLI as i64 * j * w + m) / (2 * m))
        .filter(|&at| at > 0 && at + 1 < len)
        .map(|at| at as usize)
        .collect()
}

/// The line positions that cut a side of `len` px into `parts` equal parts: `j * len / parts`,
/// rounded to the nearest px. The ends of the side are not lines.
fn part_spots(len: usize, parts: usize) -> Vec<usize> {
    (1..parts)
        .map(|j| scaled(j as u64, len as u64, parts as u64))
        .filter(|&at| at > 0 && at + 1 < len)
        .collect()
}

/// Where the lines go: across (x of the vertical lines) and down (y of the horizontal lines).
struct Spots {
    xs: Vec<usize>,
    ys: Vec<usize>,
}

/// The alpha mask of the grid on a `size` picture with lines at `spots`, every line `line` wide.
/// Every line spans the whole picture.
fn grid_mask(size: (usize, usize), spots: &Spots, line: Line) -> Vec<u8> {
    let (w, h) = size;
    let mut mask = vec![0u8; w * h];
    for &at in &spots.xs {
        let x0 = at.saturating_sub(line.px / 2);
        for y in 0..h {
            for x in x0..(x0 + line.px).min(w) {
                mark(&mut mask, y * w + x, line.alpha);
            }
        }
    }
    for &at in &spots.ys {
        let y0 = at.saturating_sub(line.px / 2);
        for y in y0..(y0 + line.px).min(h) {
            for x in 0..w {
                mark(&mut mask, y * w + x, line.alpha);
            }
        }
    }
    mask
}

/// `milli` as the count the grid takes: [`MILLI_MIN`] to [`MILLI_MAX`]. The one home of that
/// range.
///
/// # Errors
/// [`Error::BadInput`] for any other number.
pub fn milli_of(milli: u32) -> Result<usize> {
    let milli = milli as usize;
    if (MILLI_MIN..=MILLI_MAX).contains(&milli) {
        Ok(milli)
    } else {
        Err(Error::bad(
            "grid squares across must be 100 to 500000 thousandths",
        ))
    }
}

/// The line of a picture of this size: [`LINE_WIDTH`] px at a long side of 2048, in steps of 1/256
/// px, so a bigger picture keeps the look of the screen.
fn line_for(size: (usize, usize)) -> Line {
    line_of((size.0.max(size.1) * LINE_WIDTH) as u64 / 8)
}

/// `a` (the alpha of a line, 255 is opaque) scaled by `base / 255`, never under 1.
fn shade(a: u8, base: u8) -> u8 {
    scaled(u64::from(a), u64::from(base), 255).max(1) as u8
}

/// The grid on a clear RGBA picture of `size` (width, height): `milli / 1000` squares across the
/// width (see the module comment), white lines `LINE_WIDTH * long / 2048` px wide with a 1 px dark
/// edge on each side, where `long` is the long side. A pixel is clear (alpha 0) exactly where no
/// line or edge reaches. `milli` comes from [`milli_of`].
pub fn layer(size: (usize, usize), milli: usize) -> Vec<u8> {
    let spots = Spots {
        xs: line_spots(size.0, size.0, milli),
        ys: line_spots(size.1, size.0, milli),
    };
    draw(size, &spots)
}

/// The fewest and the most parts each way of [`split_layer`] (`GRID_PARTS_MIN` and
/// `GRID_PARTS_MAX` in `app/web/src/features/tools/look.ts`).
const PARTS_MIN: usize = 2;
const PARTS_MAX: usize = 24;

/// `parts` as the count [`split_layer`] takes: [`PARTS_MIN`] to [`PARTS_MAX`].
///
/// # Errors
/// [`Error::BadInput`] for any other number.
pub fn parts_of(parts: u32) -> Result<usize> {
    let parts = parts as usize;
    if (PARTS_MIN..=PARTS_MAX).contains(&parts) {
        Ok(parts)
    } else {
        Err(Error::bad("grid parts must be 2 to 24"))
    }
}

/// The grid that cuts the width and the height each into `parts` equal parts, on a clear RGBA
/// picture of `size`, with the same lines as [`layer`]. `parts` comes from [`parts_of`].
pub fn split_layer(size: (usize, usize), parts: usize) -> Vec<u8> {
    let spots = Spots {
        xs: part_spots(size.0, parts),
        ys: part_spots(size.1, parts),
    };
    draw(size, &spots)
}

/// The lines at `spots` on a clear RGBA picture of `size`: white with a 1 px dark edge.
fn draw(size: (usize, usize), spots: &Spots) -> Vec<u8> {
    let line = line_for(size);
    let core = grid_mask(size, spots, line);
    // the same lines 1 px wider on each side: what the core does not cover is the edge
    let wide = grid_mask(
        size,
        spots,
        Line {
            px: line.px + 2,
            alpha: line.alpha,
        },
    );
    let mut out = vec![0u8; size.0 * size.1 * 4];
    for ((px, &c), &e) in out.chunks_exact_mut(4).zip(&core).zip(&wide) {
        if c > 0 {
            px.copy_from_slice(&[255, 255, 255, shade(c, CORE_ALPHA)]);
        } else if e > 0 {
            px.copy_from_slice(&[0, 0, 0, shade(e, EDGE_ALPHA)]);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The layer of a picture `w` x `h` px with `cells` squares across the width.
    fn cells_layer(w: usize, h: usize, cells: usize) -> Vec<u8> {
        layer((w, h), cells * MILLI)
    }

    /// Is the pixel `(x, y)` of a layer `w` px wide on a line or its edge?
    fn lit(layer: &[u8], w: usize, x: usize, y: usize) -> bool {
        layer[(y * w + x) * 4 + 3] > 0
    }

    /// Is the pixel `(x, y)` on the white line itself (not its edge)?
    fn core(layer: &[u8], w: usize, x: usize, y: usize) -> bool {
        layer[(y * w + x) * 4..][..3] == [255, 255, 255] && lit(layer, w, x, y)
    }

    /// The number of runs of line pixels along a row (`along_x`) or a column.
    fn runs(layer: &[u8], (w, h): (usize, usize), at: usize, along_x: bool) -> usize {
        let len = if along_x { w } else { h };
        let mut n = 0;
        let mut inside = false;
        for i in 0..len {
            let on = if along_x {
                lit(layer, w, i, at)
            } else {
                lit(layer, w, at, i)
            };
            if on && !inside {
                n += 1;
            }
            inside = on;
        }
        n
    }

    #[test]
    fn test_line_width_follows_the_size() {
        // 2 px at a long side of 2048, so 1 px on the 1024 px screen picture and half see-through
        // at 512
        assert_eq!(line_for((2048, 1024)), Line { px: 2, alpha: 255 });
        assert_eq!(line_for((1024, 768)), Line { px: 1, alpha: 255 });
        assert_eq!(line_for((512, 384)), Line { px: 1, alpha: 128 });
        assert!(line_for((100, 80)).px >= 1);
        // a bigger picture has wider lines: count the white pixels on the top of a column
        let col = |w: usize, h: usize| {
            let out = cells_layer(w, h, 6);
            (0..w).filter(|&x| core(&out, w, x, 3)).count()
        };
        assert_eq!((col(1024, 512), col(2048, 1024)), (5, 10));
    }

    #[test]
    fn test_line_is_white_with_a_dark_edge() {
        // 8 squares across 480 px: the first line is at x 60, 1 px wide at this size
        let out = cells_layer(480, 360, 8);
        let a = line_for((480, 360)).alpha;
        let at = |x: usize| &out[(7 * 480 + x) * 4..][..4];
        assert_eq!(at(60), [255, 255, 255, shade(a, CORE_ALPHA)]);
        assert_eq!(at(59), [0, 0, 0, shade(a, EDGE_ALPHA)]);
        assert_eq!(at(61), [0, 0, 0, shade(a, EDGE_ALPHA)]);
        assert_eq!(at(58)[3], 0, "clear beyond the edge");
        assert_eq!(at(62)[3], 0, "clear beyond the edge");
    }

    #[test]
    fn test_grid_cells_count() {
        for cells in [4, 8, 12] {
            let out = cells_layer(480, 360, cells);
            assert_eq!(out.len(), 480 * 360 * 4);
            // a row and a column away from the lines: cells - 1 lines across, 3 * cells / 4 - 1 down
            let size = (480, 360);
            assert_eq!(
                runs(&out, size, 7, true),
                cells - 1,
                "across, {cells} cells"
            );
            assert_eq!(
                runs(&out, size, 7, false),
                cells * 3 / 4 - 1,
                "down, {cells} cells"
            );
        }
    }

    #[test]
    fn test_all_lines_are_alike() {
        // no heavy line: every line has the width of the first one, and nothing but the grid is
        // drawn (no thirds): the white pixels of a row away from the lines are the vertical lines
        // only
        let out = cells_layer(480, 360, 12);
        let width_at = |x: usize| (x - 4..x + 4).filter(|&i| core(&out, 480, i, 7)).count();
        let line = line_for((480, 360));
        for x in [40, 80, 120, 160, 240] {
            assert_eq!(width_at(x), line.px, "line at {x}");
        }
        let (core_a, edge_a) = (shade(line.alpha, CORE_ALPHA), shade(line.alpha, EDGE_ALPHA));
        assert!(
            out.chunks_exact(4)
                .all(|p| p[3] == 0 || p[3] == core_a || p[3] == edge_a)
        );
        // 11 lines each way across the 480 wide, 8 down the 360 high: the thirds would add more
        let count = (0..480 * 360)
            .filter(|&i| core(&out, 480, i % 480, i / 480))
            .count();
        assert_eq!(count, 11 * 360 + 8 * 480 - 11 * 8);
    }

    #[test]
    fn test_covers_the_whole_photo() {
        // The layer keeps the size and every line runs edge to edge.
        for (w, h) in [(401, 299), (299, 401), (360, 360)] {
            let out = cells_layer(w, h, 6);
            assert_eq!(out.len(), w * h * 4, "{w} x {h}");
            // a vertical line touches the top and the bottom row
            let x = (0..w).find(|&x| lit(&out, w, x, 0)).expect("a line");
            assert!(lit(&out, w, x, h - 1), "{w} x {h} bottom");
            // a horizontal line touches the left and the right column
            let y = (0..h).find(|&y| lit(&out, w, 0, y)).expect("a line");
            assert!(lit(&out, w, w - 1, y), "{w} x {h} right");
        }
    }

    #[test]
    fn test_bad_milli() {
        for milli in [0, 1, 99, 500_001, u32::MAX] {
            assert!(milli_of(milli).is_err(), "{milli}");
        }
        for milli in [100, 7500, 500_000] {
            assert_eq!(milli_of(milli).unwrap(), milli as usize);
        }
    }

    #[test]
    fn test_cells_fit_the_width_exactly() {
        // a tall photo: 18 cells across the width are 18 whole squares, 17 lines, none cut
        let out = cells_layer(360, 480, 18);
        assert_eq!(runs(&out, (360, 480), 7, true), 17, "across");
        let spots = line_spots(360, 360, 18 * MILLI);
        assert_eq!(spots.len(), 17);
        assert!(
            spots.iter().enumerate().all(|(i, &x)| x == 20 * (i + 1)),
            "{spots:?}"
        );
    }

    #[test]
    fn test_split_cuts_each_side_in_equal_parts() {
        // 3 parts of a 300 x 210 picture: lines at x 100, 200 and y 70, 140
        assert_eq!(part_spots(300, 3), [100, 200]);
        assert_eq!(part_spots(210, 3), [70, 140]);
        let out = split_layer((300, 210), 4);
        assert_eq!(runs(&out, (300, 210), 7, true), 3, "across");
        assert_eq!(runs(&out, (300, 210), 7, false), 3, "down");
    }

    #[test]
    fn test_bad_parts() {
        for parts in [0, 1, 25, u32::MAX] {
            assert!(parts_of(parts).is_err(), "{parts}");
        }
        assert_eq!(parts_of(3).unwrap(), 3);
    }

    #[test]
    fn test_squares_start_at_the_top_left() {
        // 9 squares across 300 px: the first line is one square in, and the rows use the same size
        assert_eq!(line_spots(210, 300, 9 * MILLI)[0], 33);
        // 7.5 squares of 40 px: the last square at the right is a half one, no line at the edge
        assert_eq!(
            line_spots(300, 300, 7500),
            [40, 80, 120, 160, 200, 240, 280]
        );
    }
}
