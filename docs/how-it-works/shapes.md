# Shapes

Shapes cuts the photo into flat shapes you can paint one by one. Each shape is one mix of paint.
The shapes fill the whole picture, with no gaps. Code: `crates/atelier-core/src/shapes.rs` and
`crates/atelier-core/src/shapes/`.

## What you see

- Every shape is one flat color, one of a few **mixes**. The picture has no more colors than
  mixes. The color picker on a shape gives its mix as a recipe of your tubes.
- The legend lists the mixes, numbered 1 to N, darkest first. With **Numbers** on, each shape big
  enough for it shows the number of its mix, like paint by numbers.
- **Detail** sets how many shapes: about 20 at 0, about 55 at 50, about 150 at 100. It also sets
  the smallest shape: on a 30 by 40 cm canvas about 2 cm across at 0, 1 cm at 50 and 5 mm at 100.
- **Mixes** sets how many paint mixes, 4 to 24. The start is 12.
- The subject keeps smaller shapes than the ground. A small shape darker or lighter than all its
  neighbors (a nostril, an eyelid line, a highlight) stays when it is in the subject.

Why: painters simplify a photo by value first, then by color. They join neighbors of near the
same value into one shape (shape welding), keep an eye socket as one shadow shape, and keep small
shapes only where the eye goes. See `docs/research/` for the value science.

## How it is made

1. Convert to OKLab at the work picture size.
2. A rolling guidance filter removes texture and keeps big edges.
3. An importance map, from 0.3 (the ground) to 1 (the subject): spectral residual saliency on a
   64 px thumbnail, a soft weight on the middle, and a skin hint (the hue and lightness of skin).
   No model file.
4. SNIC superpixels, then a greedy merge of neighbors. The cost is a Ward distance in OKLab
   (lightness weighs more), plus the contrast along the border, plus a small size term, times the
   importance squared. So the ground merges first. It stops at twice the shape count.
5. The borders snap to the picture: straight on a gradient, on the edge where there is one.
6. The mixes: k-means in OKLab on the superpixel colors, weighted by area and importance. Hue and
   chroma count twice, so a red mouth gets its own mix next to the skin.
7. The cleanup, round by round: neighbors of one mix join. A shape under its floor joins the
   neighbor of the nearest mix. So does a thin shape (about 9 px wide or less at 1024 px) that is a
   step between its neighbors, such as the soft rim of a head on a dark ground. Over the count,
   the shapes of the least area times importance cubed join too.
8. The borders become shared lines: each border is traced once, simplified (Douglas-Peucker,
   1 px), its sharp turns kept as corners, the rest rounded (Chaikin). Both shapes use the same
   line, so there is no gap and no overlap.
9. Each mix is the mean color of its pixels. Each shape gets one anchor for its number: its point
   farthest from its border.

Same input, same bytes: ties break by index, and there is no randomness.

## Known limits

- The importance map has no face finder (all face models were dropped on 2026-11-07). On a busy
  ground it can miss a small face; then more Detail helps.
- A busy picture with many small accents can end above the shape count.
- On a Mac the cut takes about 1 s for a 1024 px picture, natively.

Tried on 2026-11-24, no gain: the border weight of the merge and the color weights. Do not repeat
these. A new idea needs a new measure, not a new weight.
