//! Gaussian blur. A short kernel for a small sigma. For a large one, three box passes (the
//! shared `box_mean`), whose sum is close to a Gaussian and costs the same at any radius.

use super::plane::Plane;
use crate::filters::box_mean;

/// Sigma under which the exact kernel is used.
const KERNEL_BELOW: f32 = 2.5;

/// Blurs `p` with a Gaussian of `sigma` px. A sigma under 0.3 gives a copy.
pub(super) fn gauss(p: &Plane, sigma: f32) -> Plane {
    if sigma < 0.3 {
        return p.clone();
    }
    if sigma < KERNEL_BELOW {
        return kernel(p, sigma);
    }
    // three boxes of radius r have the variance ((2r + 1)^2 - 1) / 4
    let r = (((4.0 * sigma * sigma + 1.0).sqrt() - 1.0) / 2.0)
        .round()
        .max(1.0) as usize;
    let r = r.min(p.w.max(p.h));
    let mut d = p.d.clone();
    for _ in 0..3 {
        d = box_mean(&d, p.w, p.h, r);
    }
    Plane { w: p.w, h: p.h, d }
}

/// The separable kernel, edges repeated.
fn kernel(p: &Plane, sigma: f32) -> Plane {
    let r = (sigma * 3.0).ceil() as i64;
    let mut k: Vec<f32> = (-r..=r)
        .map(|i| libm::expf(-((i * i) as f32) / (2.0 * sigma * sigma)))
        .collect();
    let total: f32 = k.iter().sum();
    for v in &mut k {
        *v /= total;
    }
    let (w, h) = (p.w, p.h);
    let mut tmp = vec![0.0f32; w * h];
    for y in 0..h {
        for x in 0..w {
            let mut s = 0.0;
            for (i, kv) in k.iter().enumerate() {
                let xi = (x as i64 + i as i64 - r).clamp(0, w as i64 - 1) as usize;
                s += kv * p.d[y * w + xi];
            }
            tmp[y * w + x] = s;
        }
    }
    let mut out = vec![0.0f32; w * h];
    for y in 0..h {
        for (i, kv) in k.iter().enumerate() {
            let yi = (y as i64 + i as i64 - r).clamp(0, h as i64 - 1) as usize;
            for x in 0..w {
                out[y * w + x] += kv * tmp[yi * w + x];
            }
        }
    }
    Plane { w, h, d: out }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_blur_keeps_a_flat_plane_and_the_mean() {
        let flat = Plane::filled(20, 12, 0.4);
        for s in [1.0, 6.0] {
            assert!(
                gauss(&flat, s).d.iter().all(|v| (v - 0.4).abs() < 1e-5),
                "{s}"
            );
        }
        let dot = Plane::from_fn(31, 31, |x, y| if (x, y) == (15, 15) { 1.0 } else { 0.0 });
        for s in [1.0, 6.0] {
            let b = gauss(&dot, s);
            // box windows are cut short at the border, so a wide blur may lose a little mass there
            assert!((b.d.iter().sum::<f32>() - 1.0).abs() < 0.25, "{s}");
            assert!(b.at(15, 15) > b.at(15, 20));
        }
    }

    #[test]
    fn test_blur_of_a_one_pixel_picture() {
        let p = Plane::filled(1, 1, 0.7);
        assert!((gauss(&p, 1.0).d[0] - 0.7).abs() < 1e-6);
        assert!((gauss(&p, 9.0).d[0] - 0.7).abs() < 1e-6);
    }
}
