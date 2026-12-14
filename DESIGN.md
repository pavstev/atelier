# Design

How the Atelier web app looks and behaves, as rules. What each control does is in
[docs/web-app.md](docs/web-app.md). This page does not repeat it.

## The look

- **Dark only.** There is no light mode and no theme switch. `<html class="dark">` stays set.
- **Glass.** Everything that floats over the stage is glass: a see-through dark tint with a blur.
  That is the photo panel, the bottom bar, every pop-up card, menu and tip, and
  the legend. The rule is `.glass` in `app/web/src/styles/index.css`; it also covers the
  Hero UI classes of popovers, tips and menus. Its tokens are `--glass`, `--glass-edge`,
  `--glass-shadow` and `--glass-blur`.
- **Tokens.** Colors and design sizes live in `app/web/src/styles/atelier-theme.css`: the palette
  "Graphite indigo" (gray with a small blue tint, an indigo accent), the radius scale
  (`--radius-card`, `--radius-chip`, `--radius-pill`), the icon button sizes (`--icon-btn-bar`,
  `--icon-btn-row`), the z-index ladder (`--z-stage` up to `--z-toast`) and the tip delay. Use a
  token; never a raw color or a raw z-index. Why the palette is what it is:
  [docs/design/2026-11-01-heroui-color-system.md](docs/design/2026-11-01-heroui-color-system.md).
  The logo and icons: [docs/design/brand.md](docs/design/brand.md).
- **Less motion.** With `prefers-reduced-motion` nothing slides or fades.
- **Hero UI styles** are imported per component in `app/web/src/styles/index.css`, only the ones the
  app uses. A new Hero component needs its style import added there.

## The layout

- **One layout for a desktop, a laptop and an iPad.** There is no phone layout: no media query
  changes the panel or the cards.
- **The stage** fills the window. Nothing pushes the photo: the panel and the bar float over it.
- **The photo panel** is a glass card on the left. It holds the photo list only, no tools. A
  handle just right of its edge (or `[`) hides it, and a drag on the edge itself resizes it. The
  handle stays off the drag line.
- **The panel's pixels.** Everything in the panel sits on a 4 px grid and on whole pixels. The card
  is inset 12 px from the window (`--panel-gap`, the same gap as the bottom bar), has a 1 px edge and
  12 px padding, so content starts 13 px in; the logo uses the same 13 px. Rows are 32 px high
  (a 28 px thumb, 4 px around it, 8 px between thumb and name) and touch each other. Icon buttons
  are 28 px in a bar and 24 px in a row; icons are 16 px. Radii nest: row 8, thumb and row buttons
  4. The hover and active look is one variable (`--ovl-bg`) that the row and the buttons floating
  over its right end both read, so they never show two colors. Hover is `--default`; the active
  row is `--default-hover` with a 2 px accent bar. A mouse press leaves no overlay behind; only
  keyboard focus (`:focus-visible`) shows it (on a touch screen a tap does). In an installed app the panel starts
  12 px under the title strip.
- **The free stage** is the stage minus the open photo panel. The bottom bar centers on it and never
  sits on the panel. With the panel hidden it is the whole window. The panel's right edge plus its gap is
  `--free-left`, set in `StageArea.tsx`.
- **The bottom bar** sits at the bottom center of the free stage and shows only while a photo is
  open. Left to right: See photo | Base, Grid | Zoom | Color picker, My paints | Print PDF. Thin
  lines split the groups. The bar does not move.
- **Pop-up cards.** A bar button opens its card above the button. One card is open at a time. A
  second press, Esc or a press outside closes it. A drag on the photo pans and keeps the card open.
- **The legend** is a glass column of swatches at the top right of the stage, 52 px from the top
  (under the status pill row), 12 px from the right edge, the same in the browser and in the Mac
  app. It ends above the bar row, and above a held picker card (`--dock-h`). It has no button. It shows the legend of Values (the Munsell value of
  each tone) or Shapes (the number of each mix, 1 to M, darkest first). A swatch press holds its
  color in the picker card. A held card docks at the bottom right of the stage (right 12 px, bottom
  20 px like the bar, or a 12 px gap above the bar when the two would overlap), and never covers
  the bar or the legend.
- **The grid labels** are an overlay in the stage, in screen space: letters across the top edge and
  numbers down the left edge of the shown picture. They follow zoom and pan, take no pointer events
  and hide when a square is under 24 screen px. In the Mac app and the installed app they stay below
  the title row, clear of the logo and the window buttons.
- **The Shapes numbers** are a second overlay of the stage (`ShapeNumbers.tsx`), placed like the
  grid labels: the number of the mix on each shape, in light text with a thin dark outline. They
  follow zoom and pan, take no pointer events (the picker and the pan still work), show only for
  the Shapes base with the Numbers switch on, and hide while See photo is held. A number hides when
  its shape is smaller on screen than 60 % of the text height. The legend uses the same numbers.
  They are the only overlay besides the grid labels; there is no outline view.
- **The status pill** (Mac app only) is a small glass pill at the top right of the window, shown only
  in full screen (the side panel open or hidden), where the macOS menu bar is hidden. Left to right: a
  painting timer (click starts and pauses, double click resets), the date, the time (24 h) and the
  battery (left out on a Mac without one). It sits above the legend column (which starts below it) and takes the mouse
  only on the timer. Its id is `status-pill`. See [docs/development/mac-app.md](docs/development/mac-app.md).
- **Fixed layer order**, bottom first: one base, then Grid.

## The bar buttons

- **Split button for Grid.** The main part switches the layer on or off and looks
  pressed while it is on. The chevron next to it opens the card. The Grid card also
  has the switch in its head.
- **Base** has no switch. It looks pressed when the base is not Photo, and says so with
  `aria-pressed`.
- **The zoom menu** holds Fit, 100% and 200%, and shows the zoom now on its button.
- **A blocked button** stays visible, dimmed, with a tip that says why.
- **Print PDF** (`tool-print`) is a plain button with a card: Sheet (a `Segment`: Auto, A4, A3,
  Letter), Too big (a `Segment`: Tile, Fit; only when the picture does not fit the sheet), the
  Footer switch, a thin line, a small preview of the first page, the fact line, the dpi line (in
  the warning color under 150 dpi) and the Save PDF button at full width.
- **Toggles without a card**: See photo and the color picker. **My paints** (`tool-paints`) is a
  plain button with a card: a checkbox list of paint tubes (`paint-<id>`), `paints-reset`,
  `paints-count`. White and black are ticked and disabled. A calibrated tube shows `paint-fit-<id>`.
  Below the list is the **Calibrate** part (`calibrate-panel`, see [docs/web-app.md](docs/web-app.md)):
  the paint (`calibrate-paint`, a native select, since a list of 27 names fits no `Segment`), the
  mixing ratio (`calibrate-ratio`, a `Segment`), three Take buttons (`calibrate-take-paper`,
  `calibrate-take-paint`, `calibrate-take-tint`, with `data-armed` and `data-taken`), a swatch of each
  sample (`calibrate-taken-<kind>`, with `data-color`), `calibrate-hint`, `calibrate-message` (a plain
  refusal), the result (`calibrate-result`, and for `masstone` and `tint` a `calibrate-compare-<part>`
  with `calibrate-sample-<part>`, `calibrate-before-<part>`, `calibrate-after-<part>` and
  `calibrate-error-<part>`), `calibrate-status` (`data-saved`), `calibrate-save`, `calibrate-reset` and
  `calibrate-clear`. A Take waits for the next click on the photo. A click on the photo shuts the
  card, so the same panel docks at the bottom right of the stage like a held picker card
  (`calibrate-dock`, with `calibrate-close`); it is never shown twice at once. While it is open, a
  click on the photo only takes a waiting sample.

## Inside a card

- A card is the tool name, then groups split by thin lines (`features/tools/Panel.tsx`):
  1. **Opacity first**, in the Grid card. The Base card has none: the base is always at full
     strength.
  2. **The main choice** at full width.
  3. **Its settings**, one line each: the label in a fixed left column (`.atelier-row`), the
     control on the right.
- A big card may split into tabs. A tab holds one job. No card has tabs now.
- **The Grid card** has the On switch in its head, then Opacity, then the step in cm (a `Knob`),
  then the paper block: the paper chips, the Width and Height boxes (`NumberBox`), the fact line
  and the switch "Cut photo to paper" (on at the start). The line is one light line with a thin
  dark edge, and the squares start at the top left corner.
- **The Shapes card** (the Base card with Shapes picked) has the Base choice, then Detail and Mixes
  (`Knob`), the Numbers switch (`Toggle`, label on the left like a knob) and a fact line such as
  "48 shapes, 12 mixes". There is no Paint step.

## The widget rule

Pick the control by the number and the length of the options. The controls are in
`app/web/src/ui/fields.tsx`.

| Options | Control |
|---|---|
| 2 to 5 short ones | `Segment`, a row of buttons |
| 4 or 5 long ones | `Segment` with `stacked` (the label above, the row at full width) |
| many on/off items | chips: toggle buttons with `aria-pressed` |
| a number in a range | `Knob`, a slider that shows its value |
| a size in cm | `NumberBox` |
| one of many names (more than about 10) | a native `select` with groups (the paint of Calibrate) |
| a color | `ColorField` |

## Words

- Plain words a painter uses: "See photo", "Detail", "Mixes". No code
  names, no jargon in a label.
- Labels are short, in sentence case. A tip says what a button does in a few words ("Grid: squares
  by cm").
- A note or an error says what happened and what to do. No apologies.

## Test ids

Browser tests find every control by `data-testid`. To find a real id:
`rg data-testid app/web/src`. A new control follows these patterns.

| Thing | Id |
|---|---|
| A bar button | `tool-<tool>`: `tool-base`, `tool-grid`, `tool-picker`, `tool-paints`, `tool-print` |
| A split button | `group-<tool>` holds `toggle-<tool>` (the switch) and `tool-<tool>` (the chevron) |
| The open card | `tool-popup` with `data-tool`, and its body `tools` |
| An opacity slider | `opacity-<layer>`: `opacity-grid` (the Base has none) |
| A setting | `<part>-<setting>`: `values-detail`, `grid-step`, `grid-by`, `grid-parts`, `shapes-detail`, `shapes-mixes`, `shapes-numbers` (a switch), `charcoal-style`, `charcoal-grain`, `charcoal-edges`, `charcoal-smudge` |
| The Shapes fact line, and its numbers on the stage | `shapes-facts`; `shape-numbers` holds one `shape-number` for each number shown |
| The Calibrate part of the My paints card | `calibrate-<thing>`: `calibrate-paint`, `calibrate-ratio`, `calibrate-take-<kind>` (`paper`, `paint`, `tint`), `calibrate-taken-<kind>`, `calibrate-result`, `calibrate-save`, `calibrate-reset`, `calibrate-dock` |
| The Print PDF card | `print-<thing>`: `print-sheet`, `print-mode`, `print-footer`, `print-preview`, `print-fact`, `print-dpi`, `print-save`, `print-done`, `print-error` |
| The paper block of the Grid card | `size-<thing>`: `size-preset`, `size-width`, `size-height`, `size-cut` (the cut switch), `size-fact` |
| A tab | `<card>-tab-<id>` (no card has tabs now) |
| One of many in a row | one id for each item, and a `data-*` for which: `size-preset` with `data-preset` |
| The photo list | `photo-<thing>` (`photo-row`, `photo-open`, `photo-rename`, `photo-delete`, `photo-add`, `photo-search-toggle`). The list is `photos`. |

- State is an `aria-*` or `data-*` attribute (`aria-pressed`, `aria-checked`, `data-active`), never a class alone.
- The controls of a card exist only while it is open.
- In a spec, set any setting with `studio.knob(id, value)` (`app/web/e2e/studio.ts`). A slider
  takes the value; a `Segment` takes the index of the option.
