# Charcoal

Charcoal draws the photo as charcoal on paper. It is a base, like Values and Shapes. The paper is
a height field, and the charcoal sits on its grain. Code: `crates/atelier-core/src/charcoal/`.

## What you see

- **Style** is one of four: **Vine** (soft, light, dusty), **Compressed** (deep blacks, firmer
  lines), **Eraser** (a gray ground with the highlights lifted out, a faint ghost left) and
  **Toned** (toned paper, charcoal for the darks, white chalk for the lights).
- **Grain, Edges** and **Smudge** are percents. 50 is the style as it is. 0 turns the part off and
  100 doubles it. Grain is how rough the paper is, Edges how strong the soft broken lines are,
  Smudge how much the shadows are rubbed with a stump.
- The paper is never pure white and the charcoal never pure black. Vine charcoal is about 12 % and
  compressed about 4 % reflectance on paper of 88 %. These are starting guesses (see the leftovers).
- There is no legend: the picture has no tones to list.

## How it is made

1. **Tone.** CIE L* of the Rec. 709 luminance in linear light.
2. **Tone prep.** A guided filter splits base and detail (no halos). Levels on the base, a mild
   boost of the detail (tiny detail is cored away as noise), a soft value simplification.
3. **Structure.** A structure tensor gives the flow of the strokes. An anisotropic Kuwahara
   filter (Kyprianidis et al. 2009) makes flat masses. A difference of Gaussians (XDoG) makes
   soft lines, smoothed along the flow (line integral convolution). Shadows are smudged with a
   wide blur.
4. **Ink.** The tone is placed between the lightness of the charcoal and of the paper, so the
   values stay. The Eraser style adds a ground and lifts the highlights. Hand pressure moves
   only the mid values.
5. **Pigment on grain.** The paper is noise at three scales, evened out to 0 to 1. For a wanted
   ink `a` and a paper height `h` the deposit is `peak = clamp(2a)`, `valley = clamp(2a - 1)`,
   `t = peak * h + valley * (1 - h)` (Kalnins et al. 2002, section 4.4). Light ink catches only
   on the peaks and dark ink fills the valleys, so the mean tone is kept. In the midtones the
   grain follows the flow.
6. **Color.** `lerp(paper, charcoal, t)` in linear light, per channel, with a warm near-black on
   an off-white paper. Toned adds white chalk the same way.

All lengths scale with the picture (they are set for 1000 px on the long side). The only noise is
one seeded generator, and the math is plain arithmetic and `libm`, so a photo draws the same on
every machine. The picture is a few seconds of wasm work at 1024 px at most.

Sources: Kalnins et al. 2002 (paper effect), Kyprianidis et al. 2009 (anisotropic Kuwahara),
Winnemoeller et al. (XDoG), He et al. (guided filter).
