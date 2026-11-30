//! The mixes of the Shapes view: a few paint colors for the whole picture, by k-means in `OKLab`.

use super::mix_distance;
use crate::oklab::Ok3;

/// Rounds of the k-means.
const ROUNDS: usize = 20;

/// The index of the mix in `pal` nearest to `c` (the paint distance; ties by index).
pub(super) fn nearest(pal: &[Ok3], c: Ok3) -> usize {
    let mut best = (f32::INFINITY, 0);
    for (m, &p) in pal.iter().enumerate() {
        let d = mix_distance(p, c);
        if d < best.0 {
            best = (d, m);
        }
    }
    best.1
}

/// At most `k` mixes for `colors` with the weights `weight` (area times importance). The start:
/// the heaviest color, then over and over the color whose weight times its squared distance to
/// the nearest mix is the largest (ties by index), so a small but strong color (red lips) gets
/// its own mix. Then `ROUNDS` rounds of k-means: each color to its nearest mix, each mix to the
/// weighted mean of its colors. Fewer than `k` when the colors run out.
pub(super) fn mixes(colors: &[Ok3], weight: &[f32], k: usize) -> Vec<Ok3> {
    let Some(first) =
        (0..colors.len()).max_by(|&a, &b| weight[a].total_cmp(&weight[b]).then(b.cmp(&a)))
    else {
        return Vec::new();
    };
    let mut pal = vec![colors[first]];
    let mut near: Vec<f32> = colors.iter().map(|&c| mix_distance(c, pal[0])).collect();
    while pal.len() < k {
        let mut best = (0f32, usize::MAX);
        for (i, (&d, &wt)) in near.iter().zip(weight).enumerate() {
            let score = wt * d * d;
            if score > best.0 {
                best = (score, i);
            }
        }
        if best.1 == usize::MAX {
            break;
        }
        let c = colors[best.1];
        pal.push(c);
        for (n, &x) in near.iter_mut().zip(colors) {
            *n = n.min(mix_distance(x, c));
        }
    }
    for _ in 0..ROUNDS {
        let mut sum = vec![[0f64; 3]; pal.len()];
        let mut tot = vec![0f64; pal.len()];
        for (&c, &wt) in colors.iter().zip(weight) {
            let m = nearest(&pal, c);
            for (s, &v) in sum[m].iter_mut().zip(&c) {
                *s += f64::from(v) * f64::from(wt);
            }
            tot[m] += f64::from(wt);
        }
        let mut moved = false;
        for (m, p) in pal.iter_mut().enumerate() {
            if tot[m] > 0.0 {
                let next = sum[m].map(|s| (s / tot[m]) as f32);
                moved |= next
                    .iter()
                    .zip(p.iter())
                    .any(|(a, b)| a.total_cmp(b).is_ne());
                *p = next;
            }
        }
        if !moved {
            break;
        }
    }
    pal
}
