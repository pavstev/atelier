//! Charcoal: the photo drawn as charcoal on paper. The paper is a height field. Light charcoal
//! only catches on the peaks of the grain, dark charcoal also fills the valleys (Kalnins et al.
//! 2002, section 4.4), so the pigment sits on the paper grain.
//!
//! The steps: tone (CIE L*) and its prep ([`tone`]), the flow field and line integral convolution
//! ([`flow`]), flat masses ([`kuwahara`]), soft edge lines ([`lines`]), smudge in the shadows,
//! the paper and its stroke noise ([`paper`]), the deposit, then the color of paper and pigment
//! in linear light. Four styles ([`style`]): vine, compressed, eraser (subtractive) and toned
//! (with white chalk). Everything is plain arithmetic, `libm` and one seeded generator, so a
//! photo draws the same on every machine.

mod blur;
mod flow;
mod kuwahara;
mod lines;
mod paper;
mod plane;
mod style;
mod tone;

use crate::error::{Error, Result};
use crate::img::Rgb;
use crate::oklab::encode;
use crate::srgb::luminance_of_tint;
use plane::{Plane, lerp, smoothstep};

pub(crate) use style::STYLES;

/// The wanted ink `a` (0 to 1) laid on paper of height `h` (1 = peak): Kalnins et al. 2002, section
/// 4.4. Light ink only catches on the peaks, dark ink fills the valleys too. When `h` is spread
/// evenly over 0 to 1, the mean of the result is `a`.
fn deposit(a: f32, h: f32) -> f32 {
    let peak = (2.0 * a).clamp(0.0, 1.0);
    let valley = (2.0 * a - 1.0).clamp(0.0, 1.0);
    peak * h + valley * (1.0 - h)
}

/// A pigment as linear reflectance per channel. The tint is scaled so its Rec. 709 luminance is 1,
/// so the luminance of the result is exactly `refl`.
fn tinted(refl: f32, tint: [f32; 3]) -> [f32; 3] {
    let l = luminance_of_tint(tint).max(1e-6);
    [refl * tint[0] / l, refl * tint[1] / l, refl * tint[2] / l]
}

/// The photo as a charcoal drawing, same size, opaque. `style` is 0 vine, 1 compressed, 2 eraser,
/// 3 toned. `grain`, `edges` and `smudge` are 0 to 1: 0.5 is the style as it is, 0 turns the part
/// off, 1 doubles it.
///
/// # Errors
/// A `style` out of range, a knob that is not 0 to 1, or a picture that is not RGB.
pub(crate) fn view(work: &Rgb, style: u8, grain: f32, edges: f32, smudge: f32) -> Result<Rgb> {
    if u32::from(style) >= STYLES {
        return Err(Error::bad("charcoal style must be 0 to 3"));
    }
    if ![grain, edges, smudge]
        .iter()
        .all(|k| (0.0..=1.0).contains(k))
    {
        return Err(Error::bad("charcoal knobs must be 0 to 1"));
    }
    let p = style::params(style, grain, edges, smudge);
    let (w, h) = (work.width, work.height);
    let unit = (w.max(h) as f32 / 1000.0).max(0.4);

    // tone, then structure: flow, flat masses, soft broken edges, smudge
    let tone1 = tone::prep(&tone::tone_of(work), &p, unit);
    let fl = flow::flow(&tone1, unit, 3.0 * unit);
    let masses = kuwahara::kuwahara(&tone1, &fl, p.kuwahara * unit, p.kuwahara_q);
    let raw = lines::dog_lines(&tone1, p.edge_sigma * unit, p.edge_gain, p.edge_eps);
    let soft = flow::lic(&raw, &fl, (5.0 * unit).round().max(1.0) as usize);
    let edges = raw.zip(&soft, |r, s| {
        (lerp(r, s, p.edge_flow) * p.edge).clamp(0.0, 1.0)
    });
    // the big planes go as soon as nothing needs them, so the peak memory stays low in wasm
    drop((raw, soft, tone1));
    let blur = blur::gauss(&masses, p.smudge_sigma * unit);
    let tone2 = masses.zip(&blur, |m, b| {
        lerp(m, b, p.smudge * smoothstep(0.6, 0.15, m))
    });
    drop((masses, blur));

    // paper and strokes
    let grain = paper::grain(w, h, unit).map(|g| 0.5 + (g - 0.5) * p.tooth);
    let strokes = paper::strokes(&fl, unit, p.stroke_len);
    let hand = paper::low_freq(w, h, 14.0 * unit);
    drop(fl);

    // the wanted ink: tone, eraser ground, edge lines, hand pressure
    let ends = tone::ends(&p);
    let want = Plane::from_fn(w, h, |x, y| {
        let t = tone2.at(x, y);
        let from_tone = tone::ink_from_tone(t, &p, ends);
        let mut a = from_tone;
        if p.ground > 0.0 {
            let lift = smoothstep(0.55, 0.9, t + (strokes.at(x, y) - 0.5) * 0.15);
            let ground = lerp(p.ground, p.ghost, lift);
            a = lerp(from_tone, from_tone.max(ground), p.ground_keep);
        }
        a = 1.0 - (1.0 - a) * (1.0 - edges.at(x, y));
        // the hand only moves the mid values; bare paper and dense black stay as they are
        (a + p.wobble * 4.0 * (hand.at(x, y) - 0.5) * a * (1.0 - a)).clamp(0.0, 1.0)
    });

    // the grain the pigment sees: the midtones are pulled along the strokes
    let seen = Plane::from_fn(w, h, |x, y| {
        let a = want.at(x, y);
        let (g, s) = (grain.at(x, y), strokes.at(x, y));
        let mixed = (0.5 + (f32::midpoint(g, s) - 0.5) * 1.4).clamp(0.0, 1.0);
        lerp(g, mixed, p.stroke * 4.0 * a * (1.0 - a))
    });
    let ink = Plane::from_fn(w, h, |x, y| deposit(want.at(x, y), seen.at(x, y)));
    let ink = ink.zip(&blur::gauss(&ink, 2.5 * unit), |t, b| lerp(t, b, p.dust));

    // white chalk on the lights
    let chalk = (p.chalk > 0.0 && p.tone_mid < 1.0).then(|| {
        Plane::from_fn(w, h, |x, y| {
            let c = 0.65 * p.chalk * smoothstep(p.tone_mid, 0.98, tone2.at(x, y));
            deposit(c, seen.at(x, y))
        })
    });

    // color: lerp(paper, charcoal, ink) per channel in linear light, then chalk
    let (pc, ic, cc) = (
        tinted(p.paper, p.paper_tint),
        tinted(p.charcoal, p.ink_tint),
        tinted(0.92, [1.0, 0.99, 0.96]),
    );
    let mut data = Vec::with_capacity(w * h * 3);
    for i in 0..w * h {
        let (t, c) = (ink.d[i], chalk.as_ref().map_or(0.0, |c| c.d[i]));
        for k in 0..3 {
            let v = lerp(lerp(pc[k], ic[k], t), cc[k], c);
            data.push((encode(v) * 255.0).round() as u8);
        }
    }
    Ok(Rgb::from_vec(w, h, 3, data))
}

#[cfg(test)]
mod tests;
