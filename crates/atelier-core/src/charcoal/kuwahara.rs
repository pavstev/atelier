//! Anisotropic Kuwahara (Kyprianidis et al. 2009) on one channel: eight overlapping sectors of
//! an ellipse that follows the flow. The calmest sector wins, so masses stay flat and the edges
//! between them stay sharp. The angle and the weight use plain arithmetic, no `atan2` or `exp`,
//! so it is fast and the same on every machine.

use super::flow::Flow;
use super::plane::Plane;
use std::f32::consts::{FRAC_PI_2, PI, TAU};

/// The sector count and the angle of one sector.
const N: usize = 8;
const STEP: f32 = TAU / N as f32;

/// `atan2(y, x)` to about 1e-4 rad.
fn atan2(y: f32, x: f32) -> f32 {
    let (ax, ay) = (x.abs(), y.abs());
    let m = ax.max(ay);
    if m == 0.0 {
        return 0.0;
    }
    let a = ax.min(ay) / m;
    let s = a * a;
    let mut r = (((-0.046_496_474 * s + 0.159_314_22) * s - 0.327_622_77) * s * a) + a;
    if ay > ax {
        r = FRAC_PI_2 - r;
    }
    if x < 0.0 {
        r = PI - r;
    }
    if y < 0.0 { -r } else { r }
}

/// The Kuwahara masses of `src`. `radius` is the mean size in px, `q` how strongly the calmest
/// sector wins.
pub(super) fn kuwahara(src: &Plane, flow: &Flow, radius: f32, q: f32) -> Plane {
    let (w, h) = (src.w, src.h);
    Plane::from_fn(w, h, |x, y| {
        let [tx, ty] = flow.t[y * w + x];
        let an = flow.aniso.at(x, y);
        let (a, b) = ((1.0 + an) * radius, radius / (1.0 + an));
        let (ia, ib) = (1.0 / a, 1.0 / b);
        let r = a.ceil() as i32;
        let (mut m, mut m2, mut ws) = ([0.0f32; N], [0.0f32; N], [0.0f32; N]);
        for dy in -r..=r {
            let yy = (y as i32 + dy).clamp(0, h as i32 - 1) as usize;
            for dx in -r..=r {
                let (fx, fy) = (dx as f32, dy as f32);
                let (u, v) = ((fx * tx + fy * ty) * ia, (-fx * ty + fy * tx) * ib);
                let rho2 = u * u + v * v;
                if rho2 > 1.0 {
                    continue;
                }
                let xx = (x as i32 + dx).clamp(0, w as i32 - 1) as usize;
                let val = src.at(xx, yy);
                let g = (1.0 - rho2) * (1.0 - rho2);
                let ang = atan2(v, u);
                let ang = if ang < 0.0 { ang + TAU } else { ang };
                let k0 = (ang / STEP) as i32;
                for j in 0..4 {
                    let kc = k0 + j - 1;
                    let wt = (1.0 - (ang - kc as f32 * STEP).abs() / (1.2 * STEP)).max(0.0) * g;
                    if wt > 0.0 {
                        let k = kc.rem_euclid(N as i32) as usize;
                        m[k] += wt * val;
                        m2[k] += wt * val * val;
                        ws[k] += wt;
                    }
                }
            }
        }
        let (mut num, mut den) = (0.0f32, 0.0f32);
        for k in 0..N {
            if ws[k] > 1e-6 {
                let mean = m[k] / ws[k];
                let sd = (m2[k] / ws[k] - mean * mean).max(0.0).sqrt();
                let wk = 1.0 / (1.0 + libm::powf(sd * 40.0, q));
                num += wk * mean;
                den += wk;
            }
        }
        if den > 0.0 { num / den } else { src.at(x, y) }
    })
}

#[cfg(test)]
mod tests {
    use super::super::flow::flow;
    use super::*;

    #[test]
    fn test_atan2_is_close() {
        for i in 0..64 {
            let t = -PI + i as f32 * TAU / 64.0 + 0.01;
            let want = libm::atan2f(t.sin(), t.cos());
            assert!((atan2(t.sin(), t.cos()) - want).abs() < 2e-3, "{t}");
        }
    }

    #[test]
    fn test_masses_flatten_noise_and_keep_an_edge() {
        let noisy = Plane::from_fn(48, 48, |x, y| {
            let base = if x < 24 { 0.2 } else { 0.8 };
            base + ((x * 7 + y * 13) % 5) as f32 * 0.01
        });
        let f = flow(&noisy, 1.0, 3.0);
        let k = kuwahara(&noisy, &f, 3.0, 8.0);
        assert!(k.at(10, 24) < 0.3 && k.at(38, 24) > 0.7);
        assert!((k.at(10, 24) - k.at(12, 24)).abs() < 0.03);
    }

    #[test]
    fn test_kuwahara_on_tiny_pictures() {
        for (w, h) in [(1, 1), (1, 9), (9, 1), (3, 3)] {
            let p = Plane::from_fn(w, h, |x, y| ((x + y) % 2) as f32);
            let k = kuwahara(&p, &flow(&p, 1.0, 3.0), 4.0, 8.0);
            assert!(k.d.iter().all(|v| v.is_finite() && (0.0..=1.0).contains(v)));
        }
    }
}
