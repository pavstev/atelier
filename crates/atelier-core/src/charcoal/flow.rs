//! The flow field of the strokes (a structure tensor) and line integral convolution along it.

use super::blur::gauss;
use super::plane::Plane;

/// A unit tangent per pixel (the way a stroke runs) and how sure it is, 0 to 1.
pub(super) struct Flow {
    pub w: usize,
    pub h: usize,
    pub t: Vec<[f32; 2]>,
    pub aniso: Plane,
}

impl Flow {
    fn near(&self, x: f32, y: f32) -> [f32; 2] {
        let xi = (x.round().max(0.0) as usize).min(self.w - 1);
        let yi = (y.round().max(0.0) as usize).min(self.h - 1);
        self.t[yi * self.w + xi]
    }
}

/// The structure tensor flow of `tone`. `pre` blurs the tone first, `rho` smooths the tensor. A
/// wider copy of the tensor is added, so a flat area follows the big shapes around it. The
/// direction comes from square roots only, so it is the same on every machine.
pub(super) fn flow(tone: &Plane, pre: f32, rho: f32) -> Flow {
    let g = gauss(tone, pre);
    let (w, h) = (g.w, g.h);
    let gx = Plane::from_fn(w, h, |x, y| {
        g.at((x + 1).min(w - 1), y) - g.at(x.saturating_sub(1), y)
    });
    let gy = Plane::from_fn(w, h, |x, y| {
        g.at(x, (y + 1).min(h - 1)) - g.at(x, y.saturating_sub(1))
    });
    let mix = |p: &Plane| gauss(p, rho).zip(&gauss(p, rho * 5.0), |a, b| a + 0.4 * b);
    let jxx = mix(&gx.zip(&gx, |a, b| a * b));
    let jxy = mix(&gx.zip(&gy, |a, b| a * b));
    let jyy = mix(&gy.zip(&gy, |a, b| a * b));
    let mut t = Vec::with_capacity(w * h);
    let mut an = Vec::with_capacity(w * h);
    for i in 0..w * h {
        let (xx, xy, yy) = (jxx.d[i], jxy.d[i], jyy.d[i]);
        let d = xx - yy;
        let s = (d * d + 4.0 * xy * xy).sqrt();
        // the angle of the strongest gradient is half of atan2(2 xy, d); take cos and sin of
        // it with square roots (cos 2a = d / s), then turn a quarter for the tangent
        let (c, sn) = if s > 1e-12 {
            let c2 = d / s;
            let c = f32::midpoint(1.0, c2).max(0.0).sqrt();
            let sn = f32::midpoint(1.0, -c2).max(0.0).sqrt();
            (c, if xy < 0.0 { -sn } else { sn })
        } else {
            (1.0, 0.0)
        };
        t.push([-sn, c]);
        an.push(if xx + yy > 1e-9 { s / (xx + yy) } else { 0.0 });
    }
    Flow {
        w,
        h,
        t,
        aniso: Plane { w, h, d: an },
    }
}

/// Line integral convolution: the mean of `src` along the flow, `n` one-pixel steps each way.
/// The steps near the pixel count more.
pub(super) fn lic(src: &Plane, flow: &Flow, n: usize) -> Plane {
    let (w, h) = (src.w, src.h);
    let (maxx, maxy) = ((w - 1) as f32, (h - 1) as f32);
    Plane::from_fn(w, h, |x, y| {
        let mut sum = src.at(x, y);
        let mut ws = 1.0f32;
        for sign in [1.0f32, -1.0] {
            let (mut px, mut py) = (x as f32, y as f32);
            let t0 = flow.t[y * w + x];
            let mut prev = [t0[0] * sign, t0[1] * sign];
            for i in 1..=n {
                let mut v = flow.near(px, py);
                if v[0] * prev[0] + v[1] * prev[1] < 0.0 {
                    v = [-v[0], -v[1]];
                }
                px += v[0];
                py += v[1];
                if px < 0.0 || py < 0.0 || px > maxx || py > maxy {
                    break;
                }
                let wt = 1.0 - i as f32 / (n as f32 + 1.0);
                sum += wt * src.bilinear(px, py);
                ws += wt;
                prev = v;
            }
        }
        sum / ws
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_flow_runs_along_a_stripe() {
        // vertical stripes: the tangent runs up and down, and lic keeps a stripe
        let tone = Plane::from_fn(40, 40, |x, _| if (x / 4) % 2 == 0 { 0.2 } else { 0.8 });
        let f = flow(&tone, 1.0, 3.0);
        let [tx, ty] = f.t[20 * 40 + 22];
        assert!(ty.abs() > 0.95 && tx.abs() < 0.3, "{tx} {ty}");
        let l = lic(&tone, &f, 6);
        assert!((l.at(18, 20) - tone.at(18, 20)).abs() < 0.2);
    }

    #[test]
    fn test_flow_of_flat_and_tiny_pictures_is_safe() {
        for (w, h) in [(1, 1), (1, 7), (7, 1), (5, 5)] {
            let f = flow(&Plane::filled(w, h, 0.5), 1.0, 3.0);
            assert!(f.t.iter().all(|t| t[0].is_finite() && t[1].is_finite()));
            assert_eq!(lic(&Plane::filled(w, h, 0.5), &f, 4).d.len(), w * h);
        }
    }
}
