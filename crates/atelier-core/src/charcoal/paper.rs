//! The paper: a height field (1 = peak of the grain), noise along the strokes, and a slow
//! pressure map. All noise comes from one seeded generator (`SplitMix64`), so a photo draws the
//! same on every machine.

use super::blur::gauss;
use super::flow::{Flow, lic};
use super::plane::Plane;

/// The one seed of the app. The same photo always draws the same.
pub(super) const SEED: u64 = 1;

/// A small seeded generator.
struct Rng(u64);

impl Rng {
    fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    fn next_f32(&mut self) -> f32 {
        (self.next_u64() >> 40) as f32 / (1u64 << 24) as f32
    }
}

fn white(w: usize, h: usize, seed: u64) -> Plane {
    let mut rng = Rng(seed);
    Plane {
        w,
        h,
        d: (0..w * h).map(|_| rng.next_f32()).collect(),
    }
}

/// Zero mean and unit spread.
fn normalize(p: &Plane) -> Plane {
    let mean = p.mean();
    let var =
        p.d.iter()
            .map(|&v| f64::from(v - mean).powi(2))
            .sum::<f64>()
            / p.d.len() as f64;
    let sd = (var.sqrt() as f32).max(1e-6);
    p.map(|v| (v - mean) / sd)
}

/// Ranks the values so they spread evenly over 0 to 1 (histogram equalization). With an even
/// spread the mean paper height is 0.5, so the deposit keeps the mean tone.
fn equalize(p: &Plane) -> Plane {
    const B: usize = 4096;
    let (lo, hi) = p.min_max();
    if hi - lo < 1e-12 {
        return Plane::filled(p.w, p.h, 0.5);
    }
    let scale = (B as f32 - 1e-3) / (hi - lo);
    let mut hist = vec![0u32; B];
    for &v in &p.d {
        hist[((v - lo) * scale) as usize] += 1;
    }
    let n = p.d.len() as f32;
    let mut cdf = vec![0.0f32; B];
    let mut run = 0u32;
    for (c, &hc) in cdf.iter_mut().zip(&hist) {
        run += hc;
        *c = run as f32 / n;
    }
    p.map(|v| {
        let t = (v - lo) * scale;
        let i = t as usize;
        let below = if i == 0 { 0.0 } else { cdf[i - 1] };
        below + (cdf[i] - below) * (t - i as f32)
    })
}

/// Paper tooth: noise at three scales, evened out to 0 to 1. `size` is the grain scale in px.
pub(super) fn grain(w: usize, h: usize, size: f32) -> Plane {
    let mut acc = Plane::filled(w, h, 0.0);
    for (i, (s, wt)) in [(0.9f32, 1.0f32), (1.6, 0.8), (3.0, 0.4)]
        .into_iter()
        .enumerate()
    {
        let n = normalize(&gauss(&white(w, h, SEED + 7919 * (i as u64 + 1)), s * size));
        acc = acc.zip(&n, |a, b| a + wt * b);
    }
    equalize(&acc)
}

/// Noise stretched along the flow: the grain of a stroke. Evenly spread over 0 to 1.
pub(super) fn strokes(flow: &Flow, unit: f32, len: f32) -> Plane {
    let n = gauss(&white(flow.w, flow.h, SEED ^ 0xA5A5_1234), 0.6 * unit);
    equalize(&lic(&n, flow, (len * unit).round().max(1.0) as usize))
}

/// Slow, wide variation (the pressure of the hand). Evenly spread over 0 to 1.
pub(super) fn low_freq(w: usize, h: usize, sigma: f32) -> Plane {
    equalize(&normalize(&gauss(&white(w, h, SEED ^ 0x5555_9999), sigma)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_grain_is_even_and_repeatable() {
        let g = grain(64, 48, 1.0);
        assert!((g.mean() - 0.5).abs() < 0.01, "{}", g.mean());
        let (lo, hi) = g.min_max();
        assert!(lo >= 0.0 && hi <= 1.0 && hi - lo > 0.9);
        assert_eq!(g.d, grain(64, 48, 1.0).d);
    }

    #[test]
    fn test_noise_of_tiny_pictures_is_safe() {
        for (w, h) in [(1, 1), (1, 5), (5, 1)] {
            assert_eq!(grain(w, h, 1.0).d.len(), w * h);
            assert_eq!(low_freq(w, h, 14.0).d.len(), w * h);
        }
    }
}
