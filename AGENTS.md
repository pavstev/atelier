# Atelier

Study a photo like a painter. A Rust core does the pixel work. It runs in the browser as wasm,
behind a React web app, on localhost and at https://atelier.stevanpavlovic.com (a Cloudflare
Worker; a push to main deploys it). The native Swift Mac app left main on 2026-10-31; the tag
`swift-app-last` keeps it. A new Mac app, a Tauri window around the web app, is in `app/desktop/`. The first web app (Astro, Tauri, Python sidecar) is in the tag
`web-site-last`.

What the app does: [README.md](README.md) and [docs/web-app.md](docs/web-app.md). How it looks and
behaves: [DESIGN.md](DESIGN.md). How the web app is built: [docs/web-app.md](docs/web-app.md). How to
contribute: [CONTRIBUTING.md](CONTRIBUTING.md). Open work: [docs/LEFTOVERS.md](docs/LEFTOVERS.md).
Which docs are current: [docs/README.md](docs/README.md).

Where things live: [MAP.md](MAP.md). Every source file starts with a comment that says its job.
Never read `target/`, `bench-out/`, `in/` or `out/` (the last three hold private photos).

Nothing leaves the device.

## Commands

The tasks are in `mise.toml` (its header has the setup). While you work: `mise run check:fast`.
Once before a push: `mise run check`. For a Rust file: `bash scripts/test-files.sh FILES`. For a
core or web change also run `mise run web:e2e` once (`PHOTOS_DIR` must hold `mona-lisa-2400.jpg`;
set up once with `pnpm --dir app/web exec playwright install chromium`). The test rules, the test
photo and the bless command (`ATELIER_BLESS=1 cargo refs`) are in
[docs/development/testing.md](docs/development/testing.md). Bless only for a meant change, and say
in the commit why the pictures moved.

`cargo refs` renders the synthetic photo through each layer at a long side of 128 px and
compares it with `crates/atelier-core/tests/reference` (size, range, a mean difference of at most 3.0).

## Rules

- The Rust core stays the home of pixel work. The photo worker decodes a photo and the page hands
  its RGBA pixels to the layers worker.
- One simple test per part in `crates/atelier-core/tests/tools_*.rs`.
- Browser tests run headless Chromium with Playwright. No Firefox, no WebKit, no visible window.
- One base, then Grid, in a fixed order, bottom first. Grid is see-through.
- A number out of range is `Error::BadInput`, never a panic.
- No photo, and no picture made from one, goes into git. Bench output goes to `.agents/bench/`.
  One exception (owner, 2026-11-07): `docs/design/assets/hero.png`, the README picture, shows the
  Mona Lisa, a public domain painting.
- A push to main deploys through Cloudflare Workers Builds. Never another account.
  The pin, the manual deploy and the build: [docs/development/release.md](docs/development/release.md)
  and `.claude/rules/web.md`.
- Small Conventional Commits (`fix(core): ...`).
- A leftover you find or fix gets its row added or deleted in `docs/LEFTOVERS.md` in the same
  commit.

## Dropped for good

Do not bring these back. Some names came back in a new form: the first table says what is new
and what stays out.

### Came back, in a new form

| Date | What came back | What stays out |
|---|---|---|
| 2026-11-06 | Three shortcuts: hold Space to see the photo, the arrow keys move the photo, `[` hides the side panel. (The arrow keys were cut again 2026-11-28; Space and `[` stay.) | Every other shortcut. |
| 2026-11-13 | A color picker in the bottom bar. It reads the shown picture and gives a mix of white, yellow, red, lake blue, phthalo blue and black (`app/web/src/features/picker/`). | Mixbox, a color picker panel. |
| 2026-11-14 | (Cut again 2026-11-28.) Pencil, as a Base choice: the photo as a gray picture in the tones of the graphite grades 4H to 9B (`crates/atelier-core/src/pencil/`). Its looks: Tone, Drawing, Hatch, By pencil. Hatch is a texture of the tone; By pencil is a view of the tone by pencil. | The old Line drawing and Pencil model tools, the Stroke order, a Sketch look inside Pencil. |
| 2026-11-23 | (Cut again 2026-11-28 with Edges.) Sketch, as a fourth Edges mode: the Lines chains drawn as graphite strokes (`crates/atelier-core/src/edges/trace/sketch.rs`). | The old Sketch look of Pencil, a Looseness knob, a hatch angle for Edges. |
| 2026-11-17 | The PWA (dropped 2026-11-06): an offline service worker, install, Open with (`app/web/src/sw/`, `app/web/src/pwa/`). The worker never touches a photo or a model. | Push and sync, the Share target (cut 2026-11-28). |
| 2026-11-17 | The paper frame: the Paper tool (once called Size) (`app/web/src/features/size/`). It picks a paper or canvas and can cut the photo to its shape. Since 2026-11-28 it is a block of the Grid card, not a bar button. | The old canvas sizes, the materials, the 18 x 24 cm idea as a workspace. |
| 2026-11-30 | A paint list: the My paints menu (a bottom bar button) of about 28 common acrylic tubes, ticked by the owner; the color picker mixes only from those (`app/web/src/features/picker/paintbox.ts`, `PaintsMenu.tsx`). The owner asked for it. | A paint list by brand, mixing from unticked paints, white or black switched off. |
| 2026-12-11 | Charcoal, as a fourth Base choice (Vine, Compressed, Eraser, Toned; Grain, Edges, Smudge): the photo as charcoal on paper grain, in the Rust core (`crates/atelier-core/src/charcoal/`, [docs/how-it-works/charcoal.md](docs/how-it-works/charcoal.md)). The owner asked for it. | The Python tool, a CLI, neural line art, a scanned paper upload, watercolor, the old charcoal filter. |
| 2026-12-12 | A PDF, as Print PDF: a bar button whose card saves the stage picture at true cm size on A4, A3 or Letter, tiled or fitted when too big, with the Grid as vectors, cut marks and a dpi line (`app/web/src/features/print/`, [docs/web-app.md](docs/web-app.md#print-pdf)). Written by hand, no PDF library. The owner asked for it. | The browser print dialog, a PDF library, a `P` shortcut (the shortcut rule above), any upload. |
| 2026-12-14 | A Grid by parts: the width and the height each cut into 2 to 12 equal parts (a Grid by switch in the Grid card, `grid_split_layer` in the core). The owner asked for it. | Thirds as a fixed overlay, Both, the cell list, heavy lines. |
| 2026-11-24 | A Mac app: a Tauri window around the web app (`app/desktop/`, [docs/development/mac-app.md](docs/development/mac-app.md)), with a see-through sidebar and no title bar. | The native Swift app, a second UI, Mac-only features beyond the window. |

### Dropped

- **2026-10-30:** the PDF, the CLI, the old color picker, ZIP export, the recent shelf, the worker
  count setting, watercolor, charcoal.
- **2026-10-31:** the native Swift Mac app and its Rust edge crate; the old stage tables; Squint;
  Coach tips; the Stroke order; the Line drawing and Pencil model tools; Mixbox; HED and TEED; the
  Python helper (`helper/`); the MLX and swift-transformers packages; SAM masks; the Real-ESRGAN
  upscaler; the Knife tool; the Plan group and the Stage plan view; Style preview; the Stipple map;
  the Light tools (Light and form, Color and light); Objects; the Neural badge; the dock; More and
  Shift-click on tabs; Apple Vision and BiSeNet for faces.
- **2026-11-02:** the Oil, Acrylic and Drawing workspaces; Colors; Stages; the construction guides
  (envelope, plumb, gesture, perspective, ellipses, head); the 15 technique views; the cards; the
  materials; the canvas sizes and the 18 x 24 cm idea; the menu bar, status bar and shortcuts
  dialog; turn and mirror; upscale; the compare divider; keyboard shortcuts; any cloud store (R2)
  for models.
- **2026-11-03:** the depth model (Near, mid, far); the Shapes Value fill.
- **2026-11-06:** the PWA (back on 2026-11-17, see above).
- **2026-11-07:** People, face finding and all five face models (YuNet, SegFormer, MODNet, SCHP,
  MediaPipe landmarks); the maps worker; the face contours in Edges; the face filter.
- **2026-11-07:** the folding tool cards, the tools dock in the left panel and the Lock button. The
  bottom bar pop-ups and the zoom menu replace them. The left panel is the photo list only.
- **2026-11-13:** the Color zoom (a legend swatch shown big on a gray mat, then full screen). A
  legend swatch now holds its color in the color picker card.
- **2026-11-16:** light mode and the theme hook. The app is dark only.
- **2026-11-17:** the Pencil Zones look (flat tones, one per pencil). Look id 2 is `BadInput`.
- **2026-11-28:** folders in the photo list (it is flat now); the phone layout under 768 px (the
  app is for a desktop, a laptop and an iPad); the picker sample area (Point, Small, Medium, Large;
  one fixed patch now); the A5 and A2 paper chips and the Orientation row of the Paper card (the
  paper follows the photo); the browser golden suite (`e2e/golden.spec.ts`, `web:golden:bless`; the
  Rust references guard the pictures); the value bench (`bench/value-eval/`); the `tool-rater` and
  `model-bench` agents; the brand generator (`app/web/scripts/brand.mjs`, `web:brand`; the icons are
  plain files); `ARCHITECTURE.md` (folded into `docs/web-app.md` and `MAP.md`).
- **2026-11-17:** the zoom lock card. Real size is a switch in the Paper card and an item of the
  zoom menu.
- **2026-11-28:** Edges (Lines, Transfer, Masses, Sketch), its width/even knobs, the edge map, the
  F-score tool and the Shapes outline view; the owner removed the layer and the code that only it
  used. Tag `edges-last` is NOT made; git history of main before this commit keeps it.
- **2026-11-28:** a cut for a small, standard app (a painter review found these unused). Not coming
  back:
  - the Pencil base, all of it (the Rust `pencil/`, its calls, card, legend levels, saved settings,
    tests, pictures, `docs/how-it-works/pencil.md` and `bench/pencil-eval/`);
  - from Values: the Shadow family and Light family presets and the Umber tint (the presets are
    Notan, Three, Five, Families, and Gray since round 3; the tones are gray);
  - the Paper base (the bases are Photo, Values, Shapes; the Paper block of the Grid card stays);
  - from Grid: Thirds, Both, the cell list, the heavy line groups, Center, the width slider and the
    one color mode (the Grid is squares by cm, with On, Opacity, the cm step and the paper block;
    one light line with a thin dark edge, width 2, squares from the top left corner);
  - Real size (the switch, the zoom menu item, Unlock, the lock state, the saved screen width);
  - the Android Share target (the manifest `share_target`, the service worker share route, the
    `?shared=1` intake and the Cloudflare `POST /share` Worker; `wrangler.jsonc` is static assets
    only). Open with and the launch queue stay;
  - the bottom bar grip (the bar is fixed at the bottom center);
  - the tile view of the photo list (the rows stay; the hover card and the sorts went in round 3);
  - Edges, as in the line above.
- **2026-11-28 (round 3):** a third slim-down. Not coming back:
  - the Paper button and the Paper card as a bar item (the paper block lives in the Grid card, with
    the switch "Cut photo to paper", on at the start; the Custom chip and the Paper preview are
    gone, and the "Whole photo / Fit to paper" choice is that switch);
  - the Legend button and the top strip layout, and the saved legend key (the legend is always the
    column at the right edge, in the browser and the Mac app);
  - the percent bars, the hex line and the "Same" skin row of the color picker (whole parts only);
  - the Base opacity (the Base is at full strength; an old save with the field still loads);
  - the photo list hover card (`PhotoCard.tsx`) and its second preview store, the sort menu and
    the saved sort key (the list is newest first);
  - the Grid Contrast lines (the line is one light line with a thin dark edge now);
  - the arrow-key pan (Space and `[` stay).
  - New in round 3: the Values preset Gray (id 4, the photo as a plain gray picture) and the grid
    labels (letters across the top, numbers down the left edge, an overlay in the stage).
- **2026-11-30:** the Shapes paint steps (Shadows, Halftones, Lights, Accents, the Paint step
  segment, the saved `shapes.step` and the white canvas of the early steps), the three nested
  levels of the cut, the piles per step and `values::families`. Shapes is now one flat cut in a
  few mixes, with numbers on the shapes (`docs/how-it-works/shapes.md`).
