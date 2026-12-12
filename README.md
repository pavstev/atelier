<div align="center">

<img src="app/web/public/logo.svg" width="112" height="112" alt="Atelier logo: a script Cyrillic А in indigo on a graphite tile">

# Atelier

**Study a photo like a painter.**<br>
Flat values, paint shapes and a grid over your own photo. It runs in your browser, and your photos never leave it.

[![Live](https://img.shields.io/badge/live-atelier.stevanpavlovic.com-7D8FF0?style=flat-square&labelColor=16181D)](https://atelier.stevanpavlovic.com)
[![Rust](https://img.shields.io/badge/Rust-core-16181D?style=flat-square&logo=rust&logoColor=E8EAF2)](crates/atelier-core)
[![WebAssembly](https://img.shields.io/badge/WebAssembly-in_the_browser-16181D?style=flat-square&logo=webassembly&logoColor=9AA9F5)](crates/atelier-wasm)
[![React](https://img.shields.io/badge/React_19-Hero_UI_v3-16181D?style=flat-square&logo=react&logoColor=9AA9F5)](app/web)
[![Private](https://img.shields.io/badge/photos-stay_on_your_device-4FE0C8?style=flat-square&labelColor=16181D)](#-privacy)
[![AGENTS.md](https://img.shields.io/badge/AGENTS.md-ready-FF6FB5?style=flat-square&labelColor=16181D)](AGENTS.md)
[![License](https://img.shields.io/badge/license-MIT_or_Apache--2.0-FFC46B?style=flat-square&labelColor=16181D)](#-license)

[Try it](#-try-it) · [What you get](#-what-you-get) · [Every day](#-every-day) · [How it works](#-how-it-works) · [Docs](docs/README.md)

<br>

<img src="docs/design/assets/hero.png" width="860" alt="Atelier showing the Mona Lisa as Values, with a Grid and the Base card open">

</div>

## ⚡ Try it

Open **https://atelier.stevanpavlovic.com** on a desktop, a laptop or an iPad, then drop a photo on the page.
Nothing to install, no account.

On a Mac you can also build a window app: [docs/development/mac-app.md](docs/development/mac-app.md).

Run it on your own machine with [mise](https://mise.jdx.dev). It installs Rust (from `rust-toolchain.toml`), the wasm tools and the git hooks. You also need Node and pnpm.

```bash
mise install
mise run web:dev
```

Then open http://localhost:5173/. More commands: [CONTRIBUTING.md](CONTRIBUTING.md).

## ✨ What you get

| | |
|---|---|
| 🌗 **Values** | The photo in 2 to 5 flat tones, each named as a Munsell value (V1 dark to V9 light). Five presets: Notan, Three, Five, Families and Gray (a plain gray picture). Press a tone to get the paint mix for it. |
| 🎨 **Shapes** | The photo cut into flat shapes you paint one by one, each in one of a few paint mixes. The mixes are numbered on the shapes, like paint by numbers. |
| 📐 **Grid** | Squares of a whole number of cm on your paper, to copy proportions, with letters and numbers on the edges. A light line with a thin dark edge stays visible on any part of the photo. |
| 🖨️ **Print PDF** | The picture at its real size in cm on A4, A3 or Letter, with a crisp Grid, cut marks and a dpi check. A big paper is split into tiles to glue, or fitted to one page. |
| 🗂️ **Your photo list** | Every photo you add stays in the list, with its own zoom. Newest first, with search. |
| 🔒 **Private by design** | The photo is decoded and drawn on your device. No upload, no analytics, no account. |
| 🦀 **One Rust core** | All pixel work is Rust compiled to wasm. The same photo gives the same bytes every time. |

## 🧭 Every day

The bottom bar holds everything.

| Control | What it does |
|---|---|
| **See photo** | Tap it, or tap `Space`, to keep the bare photo on; hold to peek. |
| **Base** | Photo, Values, Shapes or Charcoal. |
| **Grid** | Turn the see-through grid on and set it, and pick your paper or canvas, so the squares are whole cm on it. One card opens at a time; `Esc` closes it. |
| **Zoom** | Fit, 100% or 200%. A double click toggles Fit and 100%. |
| **Color picker** | Point at the photo to get a mix of your paints for that color (you tick the tubes you own). |
| **Print PDF** | Save a PDF of the picture at its true size in cm, ready to print at 100%. |
| `[` | Hide or show the photo list. |

Every control, one by one: [docs/web-app.md](docs/web-app.md).

## 🔒 Privacy

Nothing leaves your device. Photos are decoded and drawn in your browser and kept in its own
storage (IndexedDB). The page loads one wasm file and sends no photo and no analytics anywhere.
See [SECURITY.md](SECURITY.md).

## 🧱 How it works

| Part | Job |
|---|---|
| [`crates/atelier-core`](crates/atelier-core) | All pixel work in Rust: values, shapes and the grid. Deterministic. |
| [`crates/atelier-wasm`](crates/atelier-wasm) | The core compiled to wasm for the browser. |
| [`app/web`](app/web) | React 19, Hero UI v3, Tailwind v4 and Vite. A web worker holds the photo and draws each layer, so the page never freezes. |

The layers sit in a fixed order: one base, then Grid on top. How the web app is built:
[docs/web-app.md](docs/web-app.md#how-it-is-built). How each part draws: [docs/how-it-works/](docs/how-it-works/).

## 📚 Docs

Start with the [docs index](docs/README.md): the web app, how each part works, testing, release
and the bench. Want to help? [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md). Open work: [docs/LEFTOVERS.md](docs/LEFTOVERS.md).
How AI agents work on this repo: [AGENTS.md](AGENTS.md).

## 🙏 Credits

The order of the layers follows how oil painters start a painting:
[How to Start an Oil Painting](https://finearttutorials.com/guide/how-to-start-an-oil-painting/),
[Alla prima painting tips](https://drawpaintacademy.com/alla-prima-painting-tips/),
[What is underpainting](https://seasideart.com/blogs/blog/what-is-underpainting),
[Indirect painting](https://noteaccess.com/MATERIALS/IndirectP.htm),
[Lost and found edges](https://portraits-by-nc.com/blogs/news/lost-and-found-edges) and
[The accent rule](https://www.internationalartist.com/issues/166/The-Blast-Rule).
The science behind Values and Shapes:
[docs/research/2026-11-04-painting-value-science.md](docs/research/2026-11-04-painting-value-science.md).
The hero shows the Mona Lisa, a public domain painting.

## 📄 License

Dual-licensed under [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.

---

<div align="center"><sub>MIT or Apache-2.0 · made by <a href="https://github.com/pavstev">@pavstev</a></sub></div>
