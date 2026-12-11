//! Soft edge lines: a difference of Gaussians (`XDoG`, Winnemoeller et al.).

use super::blur::gauss;
use super::plane::Plane;

/// Lines on the dark side of edges and in thin dark features. The difference of two Gaussians
/// (k = 1.6) is scaled by `gain`, cut at `eps` and bent with tanh. 0 is no line, 1 a full line.
pub(super) fn dog_lines(tone: &Plane, sigma: f32, gain: f32, eps: f32) -> Plane {
    let g1 = gauss(tone, sigma);
    let g2 = gauss(tone, sigma * 1.6);
    g1.zip(&g2, |a, b| {
        let e = (b - a) * gain;
        if e <= eps {
            0.0
        } else {
            libm::tanhf(2.0 * (e - eps))
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_a_thin_dark_line_gives_a_line_and_flat_gives_none() {
        let p = Plane::from_fn(30, 30, |x, _| if x == 15 { 0.1 } else { 0.9 });
        let l = dog_lines(&p, 1.0, 8.0, 0.08);
        assert!(l.at(15, 10) > 0.5);
        assert_eq!(l.at(3, 10), 0.0);
        assert!(l.d.iter().all(|v| (0.0..=1.0).contains(v)));
    }
}
