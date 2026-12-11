//! A single-channel float picture and the two small curves the charcoal steps share.

/// One channel of `f32` values, row by row. A tone plane has 0 = black and 1 = white.
#[derive(Clone)]
pub(super) struct Plane {
    pub w: usize,
    pub h: usize,
    pub d: Vec<f32>,
}

impl Plane {
    pub fn filled(w: usize, h: usize, v: f32) -> Self {
        Self {
            w,
            h,
            d: vec![v; w * h],
        }
    }

    /// A plane from a function of (x, y), row by row.
    pub fn from_fn(w: usize, h: usize, mut f: impl FnMut(usize, usize) -> f32) -> Self {
        let mut d = Vec::with_capacity(w * h);
        for y in 0..h {
            for x in 0..w {
                d.push(f(x, y));
            }
        }
        Self { w, h, d }
    }

    pub fn at(&self, x: usize, y: usize) -> f32 {
        self.d[y * self.w + x]
    }

    pub fn map(&self, f: impl Fn(f32) -> f32) -> Self {
        Self {
            w: self.w,
            h: self.h,
            d: self.d.iter().map(|&v| f(v)).collect(),
        }
    }

    pub fn zip(&self, o: &Self, f: impl Fn(f32, f32) -> f32) -> Self {
        Self {
            w: self.w,
            h: self.h,
            d: self.d.iter().zip(&o.d).map(|(&a, &b)| f(a, b)).collect(),
        }
    }

    /// Bilinear sample. A point outside the plane clamps to the edge.
    pub fn bilinear(&self, x: f32, y: f32) -> f32 {
        let x = x.clamp(0.0, (self.w - 1) as f32);
        let y = y.clamp(0.0, (self.h - 1) as f32);
        let (x0, y0) = (x as usize, y as usize);
        let (x1, y1) = ((x0 + 1).min(self.w - 1), (y0 + 1).min(self.h - 1));
        let (fx, fy) = (x - x0 as f32, y - y0 as f32);
        lerp(
            lerp(self.at(x0, y0), self.at(x1, y0), fx),
            lerp(self.at(x0, y1), self.at(x1, y1), fx),
            fy,
        )
    }

    pub fn mean(&self) -> f32 {
        (self.d.iter().map(|&v| f64::from(v)).sum::<f64>() / self.d.len() as f64) as f32
    }

    pub fn min_max(&self) -> (f32, f32) {
        self.d
            .iter()
            .fold((f32::MAX, f32::MIN), |(lo, hi), &v| (lo.min(v), hi.max(v)))
    }
}

pub(super) fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

/// A smooth 0 to 1 ramp from `a` to `b`. It also works when `b < a` (a falling ramp).
pub(super) fn smoothstep(a: f32, b: f32, x: f32) -> f32 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}
