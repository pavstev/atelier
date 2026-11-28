# Grid

Grid draws a square grid over the photo, to copy proportions. Code:
`crates/atelier-core/src/grid.rs`.

## What you see

- **On.** Turns the grid on or off.
- **Opacity.** How strong the lines are.
- **Step in cm.** The squares are a whole number of cm (1, 2, 3, 4, 5, 6, 8 or 10) on the paper.
  The page turns the step into a count of squares across the width and hands it to the core in
  thousandths (7500 is 7.5 squares). Which width: with Cut photo to paper on, the photo is cut to
  the paper, so its width is the paper width. With it off, the long side of the photo is taken as
  the long side of the paper, so the width is the photo width scaled by that (`shownWidthCm` in
  `app/web/src/features/size/paper.ts`).

The squares start at the top left corner. A step that does not divide the width leaves a part
square at the right and the bottom. All lines are the same. The line is 1 px on screen, and the
lines cover the whole photo. Nothing is cropped.

## The line

Every line is one light line with a thin dark edge: white at about 0.9 alpha, with a 1 px black
edge on each side at about 0.45 alpha. The white reads on a dark photo and the edge reads on a
light one. The picture under the line plays no part, so the line looks the same everywhere. A line
thinner than 1 px (a small picture) is drawn 1 px wide and see-through in step.

The grid labels (letters across the top, numbers down the left side) are not in the core. The
stage draws them over the picture, so they are not in an exported picture.

## How it is made

Line positions are integers and there is no antialiasing. The count is kept in thousandths of a
square, from 0.1 to 500 (`grid_layer`). A count out of range is `BadInput`. The same input gives
the same bytes.

The core works from the size of the picture only. The white line is a mask of the line width. The
dark edge is the same mask 1 px wider on each side, minus the white.

## Known limits

The line does not follow the photo. The old Contrast line took the hue of the photo under it and
held one tone along a segment. It was dropped on 2026-11-28 for one simple line. How the new line
reads on a real 30 x 40 cm canvas is a leftover to check (`docs/LEFTOVERS.md`).
