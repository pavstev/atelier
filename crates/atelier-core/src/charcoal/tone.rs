//! Tone prep like an artist, and the step from a tone to the ink it needs.

use super::plane::{Plane, lerp, smoothstep};
use super::style::Params;
use crate::filters::{guided, percentile};
use crate::img::Rgb;
use crate::srgb::{l_star, l_star_inv, linear_luma_of};

/// The tone of the photo: CIE L* of the Rec. 709 luminance, 0 (black) to 1 (white).
pub(super) fn tone_of(work: &Rgb) -> Plane {
    Plane {
        w: work.width,
        h: work.height,
        d: linear_luma_of(work)
            .into_iter()
            .map(|y| l_star(y) / 100.0)
            .collect(),
    }
}

/// A base and detail split with the guided filter (no halos), levels on the base, a mild boost
/// of the detail (tiny detail is noise and is cored away), then a soft (not hard) value
/// simplification to `steps` levels.
pub(super) fn prep(t0: &Plane, p: &Params, unit: f32) -> Plane {
    let r = (7.2 * unit).round().max(1.0) as usize;
    let base = guided(&t0.d, &t0.d, t0.w, t0.h, r, 0.02);
    let (lo, hi) = (percentile(&base, 0.01), percentile(&base, 0.99));
    let span = (hi - lo).max(0.05);
    let n = p.steps.round().max(2.0) - 1.0;
    let mut out = Plane::filled(t0.w, t0.h, 0.0);
    for (i, o) in out.d.iter_mut().enumerate() {
        let d = t0.d[i] - base[i];
        let detail = d.signum() * (d.abs() - 0.012).max(0.0);
        let v = ((base[i] - lo) / span + detail * (1.0 + p.local_contrast)).clamp(0.0, 1.0);
        let s = v * n;
        let q = (s.floor() + smoothstep(0.2, 0.8, s - s.floor())) / n;
        *o = lerp(v, q, p.posterize);
    }
    out
}

/// The lightness of the charcoal and of the paper (L*, 0 to 100): the ends of the tone range.
pub(super) fn ends(p: &Params) -> (f32, f32) {
    (l_star(p.charcoal), l_star(p.paper))
}

/// The ink (0 to 1) that gives `tone` on this paper. The tone is placed between the lightness of
/// the charcoal and of the paper, so the drawing keeps its perceived values.
pub(super) fn ink_from_tone(tone: f32, p: &Params, ends: (f32, f32)) -> f32 {
    let t = (tone / p.tone_mid).clamp(0.0, 1.0);
    let y = l_star_inv(lerp(ends.0, ends.1, t));
    ((p.paper - y) / (p.paper - p.charcoal)).clamp(0.0, 1.0)
}

#[cfg(test)]
mod tests {
    use super::super::style::params;
    use super::*;

    #[test]
    fn test_ink_runs_from_none_on_light_to_full_on_dark() {
        let p = params(0, 0.5, 0.5, 0.5);
        let e = ends(&p);
        assert!(ink_from_tone(1.0, &p, e) < 1e-3);
        assert!((ink_from_tone(0.0, &p, e) - 1.0).abs() < 1e-3);
        assert!(ink_from_tone(0.5, &p, e) > ink_from_tone(0.8, &p, e));
    }

    #[test]
    fn test_prep_stays_in_range_on_tiny_pictures() {
        let p = params(0, 0.5, 0.5, 0.5);
        for (w, h) in [(1, 1), (1, 9), (9, 1), (5, 5)] {
            let t = Plane::from_fn(w, h, |x, y| ((x * 3 + y) % 7) as f32 / 7.0);
            let out = prep(&t, &p, 0.4);
            assert!(out.d.iter().all(|v| (0.0..=1.0).contains(v)));
        }
    }
}
