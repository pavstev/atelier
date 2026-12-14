# The web app

What the app does and how it is built. Source: `app/web/`. A short overview is in the
[README](../README.md). How each layer draws is in [how-it-works](how-it-works/README.md).

The app is for a desktop, a laptop or an iPad. There is no phone layout.
Run it with `mise run web:dev` and open `http://localhost:5173/`.

## Using the app

Your photos are in one list on the left. Nothing leaves your device. Nothing is switched on when a
photo opens: you see the bare photo. The tools are in the bottom bar, which shows only while a
photo is open.

### The bottom bar

Left to right:

1. **See photo.** Tap it to keep the bare photo on until the next tap (the button lights up).
   Hold it longer than 300 ms to peek only while you press. Space does the same.
2. **Base, Grid.** Two icon buttons. Each opens its controls in a pop-up card over the
   bar. Only one pop-up is open at a time. Press the button again, press Esc, or press outside the
   card to close it. A drag on the photo pans it and keeps the card open.
   - **Grid is a split button.** The main part switches the layer on or off and looks
     pressed when the layer is on. The small chevron next to it opens the card. The Base button has
     no switch; it shows the current base (photo, values or shapes) and looks
     pressed when the base is not Photo.
   - A pop-up has the tool name and the controls, one line each: the main choice at full width,
     then its settings. The Grid pop-up has an on/off switch in the head and Opacity first. The
     Base has no opacity: Values and Shapes are drawn at full strength.
3. **Zoom.** One button that shows the zoom now (for example "62%", with a chevron). Its menu has:
   - **Fit**, **100%** and **200%**.
4. **Color picker.** A pipette toggle. While it is on, the cursor is a crosshair and a card
   follows the mouse over the photo. It reads the picture you see now, so it works in Photo, Values
   and Shapes, with the Grid over them. On the left of the card is the color (the top
   half is the photo, the bottom half is what the recipe makes), with its Munsell
   value (for example V5). On the right is how much of each of [your paints](#my-paints) to mix
   for it (the starting six are white, yellow, red, lake blue, phthalo blue and black), as small
   whole parts (the Parts line), with "a touch of" for a strong paint in a tiny share. The label says "same to the eye"
   (a CIEDE2000 difference under 1), "close match" (under 3) or "nearest mix" (your paints cannot
   reach the color). A ring on the photo shows the patch that is read. The patch is one fixed small
   area, so the color is the average light of a patch, as a painter judges it, and not one grain of
   the photo.
   - **Hold a color.** A click or a tap holds that color: a ring stays at the spot (it stays there
     while you zoom or move the photo) and the card docks at the bottom right of the stage, 12 px
     from the right edge and on the baseline of the bar. When the stage is too narrow for the card
     and the bar side by side, it sits just above the bar. The [legend](#the-legend) ends above it.
     A card that only follows the mouse stays by the mouse. A held card has a **Copy** button (the recipe as text) and a **close**
     button. Esc also lets go. A drag still moves the photo.
   - **Legend swatches.** Pressing a swatch of the [legend](#the-legend) holds that color in the same card.
     An open pop-up closes.
   - **Keyboard and screen reader.** With the picker on, the stage takes the focus: the arrow keys
     move a probe (Shift for big steps), Enter holds the color and Esc lets go. A held recipe is read
     out as a status message, and the stage says how to use it.
   - **Skin without black.** A skin-like color (a warm hue from red to yellow-orange, a soft color,
     from very dark to very pale; the limits are `SKIN` in `mix.ts`) is mixed from white, yellow,
     red and the two blues first. Black turns skin gray and muddy. Black comes in only when the
     match is not "close" without it (a CIEDE2000 difference of 3 or more) and black is clearly
     better. Grays, blues and colors darker than dark skin keep the normal search.
   - **Skin string.** A held skin color also shows two mixes of about the same lightness: Warm
     and Cool, for the places where the light turns the skin warmer or cooler. None holds
     black, ever. A very saturated tone may match less closely without black; the string does not
     add it.
   - **Dry hint.** A held card says that acrylic dries a little darker, so mix it a little
     lighter than the photo. The size of the shift is not measured, so the card gives no number.
   - A screen reader hears the held recipe, the skin string and the dry hint in the status
     message, and the Copy button puts the same text on the clipboard. A held card that is taller
     than the stage scrolls inside the stage.
   - The white paint is taken as the white of the screen, so the card reads relative to your white.
   - The prediction is physical: each paint is a spectrum and a tinting strength, a mix adds their
     absorption and scattering (Kubelka-Munk), and the result is read under daylight. How it works,
     the sources and the limits: [research/2026-11-13-acrylic-paint-spectra.md](research/2026-11-13-acrylic-paint-spectra.md).
   - The spectra are typical shapes of each pigment, not measurements of your tubes, so the recipe
     is a good start and not a promise. Test it on your palette, or fit a tube to your own swatches
     (Calibrate, below). The paints are in `PAINTS` in `app/web/src/features/picker/paints.ts`.
   - **My paints.** The palette button next to the pipette opens a card with about 28 common
     acrylic tubes in families (yellows, earths, blues, greens and more), each with its color and a
     checkbox. Tick the tubes you own. The recipe then uses only those, with at most three paints
     (a skin color may use four). A tube that is close to the color comes first (yellow ochre for a
     tan), because a recipe with fewer paints costs less. White and black are always on. "Start set"
     goes back to the six. The choice is saved on this device and nothing leaves it.
   - **Calibrate a paint.** The spectra above are typical, so a tube of yours may be a little
     off. The bottom of the My paints card fits one tube to a photo of swatches. Photograph, in
     one even light, a patch of bare white paper, a thick swatch of the paint alone and the same
     paint mixed with white at a known ratio, and open that photo here. Then:
     1. Pick the paint and the ratio of paint to white by volume (1:1, 1:4 or 1:9).
     2. Press **Take paper**, then click the bare paper on the photo. Do the same with **Take
        paint** (the swatch of paint alone) and **Take paint + white** (the mix). A Take turns the
        color picker on, if it was off, and waits for your click; Esc stops the wait. The color is
        read from the bare photo, whatever the base is, as the average of the same small patch
        the picker uses.
     3. A click on the photo shuts the card (as for every card). The calibration then docks at the
        bottom right of the stage, in place of a held color card, and goes on from there: the
        Take buttons, the result, **Save**, and a close button. While it is open, a click on the
        photo only takes a waiting sample.
     4. With all three samples in, the card shows each color three ways, **Photo** (the sample,
        white balanced), **Before** (the catalogue paint) and **After** (the fitted paint), and
        the color difference left (CIEDE2000; under 1 cannot be seen).
     5. **Save** keeps the fit for that paint on this device; the picker and the mix advice use it
        at once, and the paint shows "calibrated" in the list. **Reset this paint** takes it away
        and the paint is the catalogue paint again. **Clear samples** empties the three samples.

     How the fit works: the paper sample sets a white balance (a gain per color channel in linear
     light, so the paper becomes the white of the model). The paint keeps the shape of its
     spectrum, which is multiplied by a smooth bend of three numbers (blue, green and red) so the
     masstone matches the sample, and its tinting strength is searched so the mix with white matches
     the tint sample; a last step settles the four numbers on both colors together. The code is
     `calibrate.ts` and `fit.ts` in `app/web/src/features/picker/`. White is the reference and
     cannot be calibrated. A color that a photo cannot hold (a very saturated yellow or blue is
     clipped by the screen) is matched as near as the photo allows. A sample that cannot be used (a
     paper darker than the paint, a paper that is not white, a dark paper) gets a plain message and
     no fit. The fits are saved under one key (`KEYS.paintFits`); nothing leaves the device.
5. **Print PDF.** A printer button, last in the bar. Its card makes a PDF of what the stage shows
   (the base, plus the Grid and its labels when the Grid is on) at its real size in cm, so a print
   at 100% gives the paper of the Grid card. See [Print PDF](#print-pdf).

The bar is fixed at the bottom center of the stage.

### Print PDF

The card has the sheet, Tile or Fit, a footer switch, a small preview of the first page, the dpi
line and **Save PDF**. The PDF is made on this device and saved as a download (the Mac app puts
it in Downloads). Nothing is uploaded.

- **The picture size** is the paper of the Grid card: the paper itself when the photo is cut to
  it, else the whole photo as wide as the paper. 30 x 40 cm prints as 30 x 40 cm.
- **Sheet.** Auto picks the smallest of A4 and A3 that holds the picture with 5 mm all around,
  turned the way the picture is (a wide picture gets a landscape sheet). You can pick A4, A3 or
  Letter. The picture sits in the middle of the sheet.
- **Too big for the sheet.** Two ways, saved on this device:
  - **Tile** (the start): many pages at 100%. Neighbor tiles share 1 cm. Each tile is named like
    "B2" (letters across, numbers down) and says which Grid cells it holds. A dashed line marks
    the glue strip that the next tile covers. Page 1 is an overview of how the tiles go together.
    The sheet turns the way that needs fewer pages.
  - **Fit**: one page, scaled down. The page says the scale ("Scale 1 : 2.8") and that the Grid
    cells are no longer true cm.
- **The dpi line** is the photo pixels over the printed width, in dots per inch. Under 150 dpi it
  says the print will look soft. It never blocks the print. A picture under 300 dpi is scaled up
  smoothly before it goes in the PDF, so a printer does not print blocky pixels. That adds no
  detail; the dpi line still says the real number.
- **The Grid** is drawn as lines and text in the PDF, not as pixels: it stays sharp, and a cell is
  exactly its cm. It looks like the screen: a light line with a thin dark edge, at the Grid
  opacity, with letters and numbers on the top and left edges of each page.
- **Cut marks.** Thin corner marks 3 mm outside the picture, to trim it to the exact size. With
  only 5 mm around the picture the side marks are short (1.5 mm), and a printer that cannot print
  near the edge of the sheet may leave them out.
- **Footer.** One light gray line under the picture: the photo name, the paper size, the Grid
  step, the base, the date and "Print at 100% (no fit to page)". The footer switch turns it off.
  On a sheet with no room under the picture the card says so and leaves it out. The footer and
  the cut marks never touch the picture.
- **File name.** `<photo>-30x40cm-A3.pdf`, with `-tiles` or `-fit` when the picture is too big
  for one sheet.

The Shapes numbers are not in the PDF.

### The legend

With Values or Shapes as the base, a glass column of swatches sits at the top right of the
stage, under the row of the install button and the Mac status pill. It scrolls when the stage is
short: it ends above the bar row and above a held card. It is the same in the browser and in the Mac app, and it has no button. With Values it
shows one swatch per tone with its Munsell value. With Shapes it shows one swatch per paint mix
with its number, 1 to M, darkest first. The same numbers sit on the shapes. Pressing a swatch
holds that color in the color picker card, and the column needs no pop-up open.

### Add photo on the stage

When the photo list is hidden, a round plus button at the top left of the stage adds photos.

A double click or a double tap on the photo toggles Fit and 100%.

### The paper (in the Grid card)

The Grid card holds the paper block, where you pick the paper or canvas you paint on, so the
Grid matches it. The choice is kept for each photo (a reload keeps it). The photo
itself is never cut in storage. An old or unknown saved value falls back to the start: 30 x 40 cm,
cut on.

- **Paper or canvas.** A row of chips: A4, A3 and the canvases 30 x 40 (first), 18 x 24,
  24 x 30, 40 x 50, 50 x 70 cm. The paper follows the photo: a wide photo gets a landscape paper
  and a tall photo a portrait one.
- **Width and Height.** Always show the paper in cm. Typing in one makes a custom size (there is
  no Custom chip). A side is kept between 1 and 300 cm.
- **Cut photo to paper** is a switch, on at the start. On, the photo is cut to the paper shape, in
  the middle. The Stage and Grid then work on the cut photo, so the Grid lines up
  with the paper. The cut is made in the page before the pixels reach the layers worker; the Rust
  core knows nothing about paper. Off, you see the whole photo.
- **The fact line.** For example "30 x 40 cm. Grid cell: 5 cm". It is the step you picked in the
  Grid card. It names a cell only while the Grid is on.

The Grid counts in whole cm on the paper. The page works out how many squares fit the picture from
the paper (the Rust core knows only squares). A photo with no paper set gets a default paper.

### The layers

The order is fixed, bottom first: one base, then Grid. The base is always there and always at full
strength; Grid has an on/off switch and an opacity.

- **Base:** Photo, Values, Shapes or Charcoal. The card has no opacity.
  - **Values:** five presets in a row of buttons (Notan, Three, Five, Families, Gray) and Detail.
    The tones are gray. Gray is the photo as a plain gray picture, with no steps, so Detail does
    nothing for it. The [legend](#the-legend) shows the Munsell value of each tone, V1
    (dark) to V9 (light). Press a swatch to hold that color in the paint mix card (see the color
    picker in the bottom bar).
  - **Charcoal:** the photo as charcoal on paper ([how it is made](how-it-works/charcoal.md)). A
    row of four styles (Vine, Compressed, Eraser, Toned) and three sliders: Grain, Edges and Smudge.
    50 is the style as it is, 0 turns a part off, 100 doubles it. There is no legend.
  - **Shapes:** flat shapes that fill the whole picture, each in one of a few shared paint
    mixes, like paint by numbers. There are no paint steps. The card has, in order:
    - **Detail**, a knob from 0 to 100 (starts at 50). More detail gives more and smaller shapes.
    - **Mixes**, a knob from 4 to 24 whole mixes (starts at 12). It is how many paint mixes the
      picture uses. The [legend](#the-legend) lists them, numbered 1 to M, darkest first.
    - **Numbers**, a switch, on at the start. It shows the number of its mix on each shape. It
      only hides or shows the numbers, so the picture is not drawn again.
    - **A fact line**, for example "48 shapes, 12 mixes", once the picture is drawn.
  - **The numbers.** An overlay in the stage, placed like the Grid labels: one number per shape,
    in the middle of its free space. It follows zoom and pan, takes no clicks (the color picker and
    the pan still work) and is not in an exported picture. The text is light with a thin dark edge,
    so it reads on any color. A number hides when its shape is too small on screen for it (the free
    radius is under 60 % of the text height), and comes back when you zoom in. It shows only for
    the Shapes base. It hides while See photo is held.
- **Grid:** squares by cm, or the photo cut into equal parts. The card has the On switch (in the
  head), Opacity, **Grid by** (By cm or By parts), the **step in cm** or the **parts each way**, and the [paper block](#the-paper-in-the-grid-card). The step is a knob over 1, 2, 3, 4, 5,
  6, 8 and 10 cm (starts at 5). Each square is that many cm on
  the paper. The step needs not divide the paper: on 30 cm a 4 cm step gives 7
  whole squares and a part square at the right and the bottom. The squares start at the top left
  corner. The line is one light line with a thin dark edge, so it shows on any part of the photo.
  The Grid shows only while a photo is open.
  - **By parts.** The width and the height are each cut into the same number of equal parts, 2
    to 12 (starts at 3). 3 gives a 3 x 3 grid with cells of the shape of the photo. The paper
    plays no part in the lines.
  - **Labels.** While the Grid is on, letters A, B, C ... run across the top edge of the shown
    picture and numbers 1, 2, 3 ... down the left edge, one per square or part. They follow zoom and pan,
    take no clicks and are not in an exported picture. They hide when a square is under 24 screen
    px. There is no control for them: they follow the Grid switch.

### Keys

They do nothing while the focus is in a panel, a text box or a menu.

- Hold **Space** to see the bare photo.
- **`[`** hides or shows the side panel.

### The photo list

The left panel is the photo list and nothing else, full height.

- Photos are listed newest first, always. A row is a small preview and the name.
- The **plus** button adds photos (several at once). You can also drop photos from your computer
  on the panel or the stage. There is no limit on how many. New photos go to the top of the list.
- The **search** button opens a search box. It takes several words in any order, ignores case and
  accents, and matches the file name and the date. It marks the match and shows a count.
  Closing it clears it.
- A photo with the same name and size as one in the list replaces it, so there are no duplicates.
- Click a photo to show it. The pen renames it and the bin deletes it. The photo that comes back
  after a reload scrolls into view.

### What is saved

Everything stays in your browser, on this device.

- **Settings.** The base, the switches, the Grid opacity and the knobs, and the panel width and state.
  They are shared by every photo. An old save that still holds a removed field (the Base opacity,
  for one) loads, and the field is ignored.
- **Photos.** The file of each photo is kept in IndexedDB, so a reload brings the list and the
  photo on screen back. A photo stays until you delete it. Nothing is uploaded.
- **Print PDF.** The sheet (Auto, A4, A3 or Letter), Tile or Fit, and the footer switch.
- **View.** Each photo keeps its own zoom and pan. The picture can be moved until at most 500 px of
  empty stage shows beyond any edge. On a touch screen, two fingers pinch to zoom and move.

### The screen

The stage fills the whole window. The photo list floats over it on the left as an inset glass card
(a see-through dark tint with a blur), so the photo never moves when the panel opens or closes. The
bottom bar and every pop-up, menu and tip are glass too. A small round handle on the panel edge hides
or shows the panel. While the panel is open, drag the thin handle on its right
edge to resize it, from 280 px to 720 px and never over half the window. The arrow keys move it
16 px, Home and End jump to the limits, and a double click sets it back to 300 px.

The app is dark only. The colors and sizes are in
[design/2026-11-01-heroui-color-system.md](design/2026-11-01-heroui-color-system.md).

## How it is built

React 19, Hero UI v3 and Tailwind CSS v4 over the Rust core in wasm. The folders of
`app/web/src/` are in [MAP.md](../MAP.md). Everything runs on the user's device. There is no server
code.

### The path of a photo

```
file -> browser decoder -> RGBA pixels -> layers worker (wasm Photo) -> layer pictures -> canvases
```

1. The photo worker (`features/photos/decodeWorker.ts`) decodes the photo upright (the EXIF turn is
   applied; `orient.ts` turns it itself when a browser does not, as Safari in an installed app), so
   the page never freezes. The page hands the RGBA pixels to the layers worker.
2. The worker holds the wasm module. It keeps the last photos as a wasm `Photo`: the RGB copy and
   the work picture (long side 1024 px) stay between draws, so a knob redraws from them.
3. For each layer the worker makes one typed call on the `Photo`. The answer is an 8 byte header
   (width and height of the work picture) and the layer as RGBA with its own alpha.
4. The page draws each layer on its own canvas and stacks them.

### The parts

| Part | Where | Job |
|---|---|---|
| Core | `crates/atelier-core` | All pixel work: Values, Shapes, Charcoal, Grid. Deterministic, no clock, no randomness. A number out of range is `Error::BadInput`, never a panic. |
| Wasm edge | `crates/atelier-wasm` | `Photo`, kept between draws, and one call per layer, over wasm-bindgen. The JS glue is built into `app/web/wasm/`. |
| Worker and client | `app/web/src/draw/` | `worker.ts` holds the wasm and the photo and draws on request. `coreClient.ts`, `calls.ts` and `useLayers.ts` send typed calls and hand the pictures to the stage. |
| Stage | `app/web/src/features/stage/` | The canvases, zoom and pan, the bottom bar, shortcuts. |
| Photo list | `app/web/src/features/photos/` | The photos on this device (IndexedDB), search, thumbs. |
| Picker | `app/web/src/features/picker/` | The color picker: reads the shown picture and gives a paint recipe (TypeScript, one color at a time; the pixel work stays in the core). |
| Tools | `app/web/src/features/tools/` | The settings (start values and ranges) and the pop-up cards of the bottom bar. |
| Print | `app/web/src/features/print/` | Print PDF: `layout.ts` (the pages in cm: sheet, tiles, marks, Grid lines), `pdf.ts` and `font.ts` (the PDF written by hand, Helvetica), `render.ts` (the picture as a JPEG, the save), `PrintCard.tsx`. |
| Shared UI | `app/web/src/ui/`, `lib/`, `styles/` | Fields, icons, the logo, storage helpers, the theme. |

The import rule: `ui/` and `lib/` import no feature. A feature imports `ui/`, `lib/` and `draw/`.
`App.tsx` joins the features. `@/` is an alias for `app/web/src/` (`tsconfig.json` and
`vite.config.ts`).

### The worker and the core

- `crates/atelier-wasm` is the Rust edge (wasm-bindgen): a `Photo` kept between draws, and one call per
  layer. `app/web/scripts/build-wasm.sh` builds it and writes the JS glue into `app/web/wasm/`.
  When the glue is committed: [development/release.md](development/release.md).
- One worker holds the wasm, so the page never freezes. `draw/worker.ts` keeps the last photos as a
  wasm `Photo`. The RGB copy and the work picture stay between draws, so a knob redraws from them.
  The worker holds only the photo on screen, and a photo it dropped is sent again when a draw asks
  for it. `draw/coreClient.ts` talks to it. `draw/calls.ts` has one typed call per part.

### Install and offline

- The app is a progressive web app, in production only (`vite` in dev never registers a worker).
  `/sw.js` precaches the whole build (about 1.6 MB). After the first visit the app starts with no
  network. A new build takes over by itself and the page reloads once: the page looks for one on
  open, on return to the tab and every 30 minutes. There is no update toast. The Install button
  shows when the browser can install the app. The worker answers only same-origin GET, and a photo
  is never in its cache. How it is built: [development/release.md](development/release.md#the-service-worker).
- `public/manifest.webmanifest` names the app (name, id, scope `/`, standalone, stage color), has
  four icons, and registers the app as an image handler (Open with on desktop). The Cloudflare
  side is static assets only: there is no Worker script.
- Installed in Chrome or Edge, the app uses Window Controls Overlay: there is no native title bar.
  The page draws its own, a strip in the page color along the top edge (drag it to move
  the window). The logo and the Install button sit in it. The photo list buttons
  (add, search) sit in it too, right of the logo, and the side panel starts under it.
  Show the native title bar again (the button at the top right of the window) and the buttons go
  back into the panel. Safari always keeps its native title bar, and Ctrl+Cmd+F hides it.
- `src/sw/` is the worker (`sw.ts`, `routes.ts`, `precache.ts`). `src/pwa/` is the page side:
  `register.ts`, `state.ts`, `usePwa.ts`, `useTitleSlot.ts`, `InstallButton.tsx`, `intake.ts`
  (launched photos) and `persist.ts` (asks the browser to keep the photo store).
- A lazy part (a tool card, the color picker) that fails to load reloads the page once
  (`pwa/reloadOnce.ts`); if it still fails, `ui/LoadBoundary.tsx` shows a short message and a
  Reload button.
- A photo is decoded and tiled off the main thread by `features/photos/decodeWorker.ts`.
  Measured on 2026-11-23: the memory of decoded photos is bounded (the renderers stay near 1.2 GB after
  the second of four 22 MP photos, and keeping 1 decoded photo instead of 2 saved nothing), so there is
  nothing to change.

### Photos on this device

- `features/photos/store/` and `features/photos/useDocsList.ts` keep the photo list: the file bytes in IndexedDB, one
  list with a tiny preview of each photo. A photo is the
  same photo when its bytes are (a SHA-256 hash).
- The list changes only through one reducer, applied in one place, which also saves the list and
  joins other tabs.
- Trouble is handled on purpose. An unreadable file store never empties the list. Stored files
  without a list entry are deleted after 10 minutes as orphans. A list that cannot be saved shows
  an error. Two tabs join their lists.

### State

- **The look** (base, Grid and their knobs) is saved in `localStorage` as one record.
- **The layout** (the panel width, the panel hidden) is a second record, so a panel drag never
  rewrites the knobs.
- **My paints** (the tubes you own) and **the paint fits** (the calibration of each tube, see
  Calibrate a paint) are two more small records. A bad fit entry is dropped, so that tube goes back
  to the catalogue.
- **Photos.** The file of each photo is in IndexedDB. The list and previews are small records next
  to it. Zoom and pan are saved for each photo.
- Every saved value is read back through a cleaner. A missing or wrong value falls back to the
  start value, and unknown keys are dropped. Data from an older version is not upgraded; a save
  the app does not know is ignored.

Every key is in `app/web/src/lib/keys.ts`.

### Stage and zoom

`features/stage/useViewport.ts` keeps a zoom and a pan for each photo and saves them as shares of
the fit zoom and the stage, so a reload shows a photo as you left it. `features/stage/Stage.tsx`
has one canvas per layer and the drop zone. `features/stage/StageBar.tsx` is the bottom bar.

### Look

The look is the Graphite theme in `styles/atelier-theme.css`. Design sizes live in that file: the
radius scale, icon button sizes, the z-index scale and the one tooltip delay. A short choice is a
row of buttons (a Hero `ToggleButtonGroup` whose buttons have the role `radio`). Hero UI v3 needs
no Provider. Buttons take `onPress`, not `onClick`.

### Tests

`e2e/` holds the Playwright specs, in headless Chromium. The Rust reference pictures guard what
each part draws. See [development/testing.md](development/testing.md).

### Build and release

`app/web/scripts/build-wasm.sh` (via `mise run web:wasm`) builds `crates/atelier-wasm` and writes
the JS glue into `app/web/wasm/`. The site is static files served by a Cloudflare Worker with
static assets only (no Worker script). The page's security headers are in
`app/web/public/_headers`. When the glue is committed and how a deploy skips Rust:
[development/release.md](development/release.md).
