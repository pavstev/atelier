<!-- ps:map -->
# Map

Atelier is a photo study tool for painters: a Rust core (wasm) behind a React web app. See [README.md](README.md), [docs/web-app.md](docs/web-app.md) (how the web app is built), [CONTRIBUTING.md](CONTRIBUTING.md) and, for how the UI looks and behaves, [DESIGN.md](DESIGN.md). AI tools also read [AGENTS.md](AGENTS.md).

## Folders
| Path | Holds | Open it to |
|---|---|---|
| `crates/atelier-core/` | all pixel work in Rust | changing what a part draws |
| `crates/atelier-core/src/` | the typed calls (in `crates/atelier-core/src/render.rs`), `values.rs`, `shapes.rs`, `charcoal/`, `filters.rs` and `grid.rs` | changing a part |
| `crates/atelier-core/tests/` | the reference tests, their helpers, the reference pictures and fixtures | changing or blessing a reference |
| `crates/atelier-core/examples/` | the bench (`bench.rs`: real photos, before and after sheets) | running the bench |
| `crates/atelier-wasm/` | the wasm edge: `Photo` (kept between draws, one call per layer) | changing what the page can call |
| `app/desktop/` | the Mac app: a Tauri window around `app/web/dist` (`tauri.conf.json`, `src/main.rs`, icons); [docs/development/mac-app.md](docs/development/mac-app.md) | changing the Mac app |
| `app/web/` | the web app: React 19, Hero UI v3, Tailwind v4, Vite; the layers worker holds the photo and draws | changing the page |
| `app/web/src/` | `main.tsx` and `App.tsx` (the window), and the folders below | changing the page |
| `app/web/src/features/photos/` | the photo list and its on-device store: `usePhotos.ts` (the photo on screen), `useDocsList.ts`, `Files.tsx` (the flat list), `decodeWorker.ts` (decode and tile off the main thread) and `store/` (the IndexedDB store) | changing the photo list |
| `app/web/src/features/stage/` | the middle: `StageArea.tsx`, `Stage.tsx`, `StageBar.tsx`, `useViewport.ts`, `useShortcuts.ts`, `Swatches.tsx`, `LegendStrip.tsx` (the legend, a column at the right edge of the stage) and the grid labels overlay | changing the stage or zoom |
| `app/web/src/features/picker/` | the color picker: `spectral.ts` (Kubelka-Munk, the eye, CIEDE2000), `paints.ts` (the paint catalogue, about 28 tubes; edit them for your tubes), `paintbox.ts` (My paints: the saved choice), `PaintsMenu.tsx` (the My paints card), `mix.ts` (the recipe search, at most 3 paints), `color.ts` (the shared color helpers: css, hex, ink, Munsell value), `sample.ts`, `Picker.tsx`; the paint calibration: `calibrate.ts` (the fit), `fit.ts` (the fit type and its cleaner), `fitbox.ts` (saved fits, given to the mixer), `session.ts` (the samples taken so far), `CalibratePanel.tsx` | changing the picker |
| `app/web/src/features/print/` | Print PDF: `layout.ts` (the pages in cm: sheet pick, tiles, cut marks, Grid lines and labels, dpi, file name), `pdf.ts` and `font.ts` (the PDF written by hand), `render.ts` (the picture as a JPEG and the save), `PrintCard.tsx` (the card) | changing the print |
| `app/web/src/features/size/` | the paper block of the Grid card (was the Paper tool): `paper.ts` (paper table, crop rectangle, fact line, clean save), `crop.ts`, `useSize.ts` (the choice per photo and the cut photo), `SizeCard.tsx` | changing the paper or canvas frame |
| `app/web/src/features/tools/` | `Panel.tsx` (the Base and Grid card bodies) and `settings.ts` (the start values and ranges of every part) | changing a tool |
| `app/web/src/draw/` | the draw pipeline: `worker.ts` (the layers worker), `coreClient.ts`, `calls.ts`, `useLayers.ts`, `facts.ts` | changing how a layer is drawn |
| `app/web/src/ui/` | parts that know nothing about photos: `fields.tsx`, `icons.tsx` (`Icon`, `IconButton`, `Tip`), `PanelShell.tsx`, `Logo.tsx`, `LoadBoundary.tsx` (a lazy part that fails shows a Reload button), `useFrameDrag.ts` (the drag of the panel edge) | changing a shared control |
| `app/web/src/lib/` | `keys.ts` (every saved key), `storage.ts` (load and save them) and small helpers | changing what is saved |
| `app/web/src/styles/` | `index.css` and `atelier-theme.css` (colors and the design sizes: radius, icon buttons, z-index, tooltip delay) | changing the look |
| `app/web/e2e/` | the Playwright suite (headless Chromium only); plain function tests are `*.test.ts` files next to the code (`node --test`) | changing browser tests |
| `app/web/src/sw/` | the service worker: `sw.ts`, `routes.ts`, `precache.ts`; built to `/sw.js` by `app/web/scripts/swPlugin.ts` | changing offline or caching |
| `app/web/src/pwa/` | the page side: `register.ts`, `state.ts`, `usePwa.ts`, `useTitleSlot.ts`, `labels.ts`, `InstallButton.tsx`, `intake.ts`, `persist.ts`, `reloadOnce.ts` (reload once when a lazy chunk is gone after a deploy) | changing install, update or Open with |
| `app/web/public/` | favicons, app icons, social images, `manifest.webmanifest`, `_headers` | changing icons or the manifest |
| `app/web/brand/` | the logo sources (the favicons and share images are made from them by hand) | changing the brand |
| `app/web/scripts/` | the wasm build and the service worker plugin; the glue it writes is `app/web/wasm/` (committed at release) | changing the web build |
| `scripts/` | check, deploy, release and docs-check shell scripts (`lib.sh` is their shared setup) | changing the check or deploy |
| `docs/` | which docs are current: [docs/README.md](docs/README.md) | looking for a decision or history |
| `docs/how-it-works/` | one page per part: Values, Shapes, Charcoal, Grid | learning how a part draws |
| `docs/web-app.md` | what the app does, control by control, and how the web app is built (the path of a photo, the parts, state) | changing the UI |
| `docs/development/` | testing, release and the bench | running tests or a release |
| `docs/design/` | brand and theme sources | changing the look |
| `docs/research/` | research notes (records) | looking for how a choice was made |
| `.github/` | issue forms and the pull request template | changing the contribution flow |
| `.claude/` | rules, skills and agents for AI coding tools; see [.claude/HARNESS.md](.claude/HARNESS.md) | changing how AI tools work here |
| `.cargo/` | cargo config | changing the cargo setup |

## Find it fast
- The one check: `scripts/test-all.sh` (via `mise run check`; `--fast` is `mise run check:fast`)
- The tests for some Rust files: `scripts/test-files.sh`
- The Cloudflare build: `scripts/ci-build.sh`
- The live probe after a push: `scripts/live-check.sh`
- Broken doc links: `scripts/docs-check.sh`
- Is the committed wasm glue fresh: `scripts/wasm-fresh.sh`
- The start values of every part: `app/web/src/features/tools/settings.ts`
- The Cloudflare config: `wrangler.jsonc`
- The git hooks: `lefthook.yml`
- Open work: [docs/LEFTOVERS.md](docs/LEFTOVERS.md)
- The look, the layout and the widget rule: [DESIGN.md](DESIGN.md)

## Commands
The real list is the tasks in `mise.toml`. The root `Makefile` wraps `check`, `check-fast` and `fix`.
