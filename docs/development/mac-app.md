# Mac app

A Tauri 2 window around the built web app (`app/desktop/`). It has no Rust code of its own beyond
starting the window. The Rust core runs as wasm inside the page, as in the browser. Nothing leaves
the device.

## Build and install

```bash
mise run desktop:build        # builds the web app, then the app
cp -R app/desktop/target/release/bundle/macos/Atelier.app /Applications/
```

Needs the tools `mise install` gives, plus `cargo install tauri-cli --version "^2"`. The app is signed
ad hoc only: no developer certificate, no notarization.

## How the page knows

`main.tsx` sets `data-shell="mac"` on `<html>` when Tauri is there (`__TAURI_INTERNALS__`) and
`data-full` in full screen. Full screen is read from Tauri (`app.withGlobalTauri` is on, the capability
has `core:window:allow-is-fullscreen`), on load, on every resize and again 0.8 s after it (the macOS full screen move is animated); without that API the page
guesses from the window size. The block "The Mac app (Tauri)" at the end of
`app/web/src/styles/index.css` does the rest:

- no title bar (`titleBarStyle: Overlay`); the window buttons float over the page;
- a see-through window with the macOS sidebar material; the side panel is flush and full height
  and the stage starts right of it;
- the photo list buttons sit in the top row of the panel, the logo is in the middle of the stage,
  in full screen too (macOS shows the window buttons there when the pointer reaches the top edge);
- the top row drags the window, over the panel too. The order, low to high: the panel, the drag
  strip, the photo list buttons. So the buttons get the click and the empty parts drag. The panel
  resize handle sits at the left edge of the stage;
- the legend is the same column at the right edge of the stage as in the browser (no button, no
  Mac-only branch);
- the window remembers its size and place; the Tauri drop handler is off so the page takes drops.
- the window is made in `main.rs` (`create: false` in the config) so it can take downloads: a saved
  file, such as a Print PDF, goes to the Downloads folder under its own name (a number is added
  when that name is taken). Without the download handler the web view drops the file.

## The status pill

In full screen the macOS menu bar is hidden, so the app shows its own small pill at the top right,
whether the side panel is open or hidden. It holds a painting timer (click starts and pauses, double
click resets), the date, the time and the battery. The page code is `app/web/src/features/desktop/`.

- Full screen comes from the `data-full` attribute above. The pill never shows in the browser or the PWA.
- The battery comes from one native command, `battery` in `app/desktop/src/main.rs`. It returns the
  text of `pmset -g batt`. The page parses it (`status.ts`) and asks again every 60 s. A Mac with no
  battery line shows no battery. An app command needs no line in `capabilities/default.json`.
- The timer lives in memory only. It keeps its value while the pill is hidden and resets when the app quits.

The browser app and the PWA are not changed by any of this.
