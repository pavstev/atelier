# Mac app

A Tauri 2 window around the built web app (`app/desktop/`). It has no Rust code of its own beyond
starting the window. The Rust core runs as wasm inside the page, as in the browser. Nothing leaves
the device.

## Build and install

```bash
mise run desktop:build        # builds the web app, then the app
cp -R app/desktop/target/release/bundle/macos/Atelier.app /Applications/
```

The build also makes a disk image, `app/desktop/target/release/bundle/dmg/Atelier_<version>_aarch64.dmg`.
Open it and drag Atelier to Applications.

Needs the tools `mise install` gives, plus `cargo install tauri-cli --version "^2"`. The app is signed
ad hoc only: no developer certificate, no notarization. The first start of a downloaded copy needs
a right click, Open.

## Updates

On start the app asks GitHub for `latest.json` of the newest release. When the version there is
newer, a native dialog asks "Atelier <version> is ready. Install it and restart?". Yes downloads the
update, installs it and restarts. No, no network or any error: nothing happens, and the page is
never told. The code is `check_for_update` in `app/desktop/src/main.rs`; the endpoint and the public
key are under `plugins.updater` in `app/desktop/tauri.conf.json`.

The update is signed with a Tauri key (not an Apple certificate). The private key is
`~/.tauri/atelier-updater.key`, the public key is in the config. Keep the private key and its
password safe: an app that holds this public key takes only updates signed with that key.

To release an update:

1. Raise the version in `app/desktop/tauri.conf.json` and `app/desktop/Cargo.toml` (the same number).
2. Put `export TAURI_SIGNING_PRIVATE_KEY_PASSWORD=...` in `~/.config/zsh/local.zsh` and open a new shell.
3. `mise run desktop:release`. It builds the web app and the signed app, then writes `latest.json`.
   It publishes nothing.
4. Run the `gh release create` command it prints. It uploads the dmg, `Atelier.app.tar.gz` and
   `latest.json` as release `v<version>`.

`bundle.createUpdaterArtifacts` stays off in the config, so `mise run desktop:build` works with no
key. Only `scripts/desktop-release.sh` turns it on, for one build.

Privacy: the update check is one request to GitHub on start. No photo and no setting is sent.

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
