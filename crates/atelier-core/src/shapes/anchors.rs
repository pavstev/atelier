//! The anchors of the Shapes view: where the number of each shape goes. It is the point of the
//! shape farthest from its border and from the picture edge, so the number sits well inside.

use super::regions::inner_distance;

/// Where the number of one shape goes.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Anchor {
    /// The point, in px of the work picture.
    pub x: u16,
    /// The point, in px of the work picture.
    pub y: u16,
    /// How far the point is from the border of its shape, in px.
    pub r: u16,
    /// The mix of the shape: its index in the mixes, darkest first.
    pub mix: u8,
}

/// One anchor per label (labels are 0.. and dense), in label order. `mix` is the mix of each
/// label. Ties go to the first pixel.
pub(super) fn find(labels: &[u32], mix: &[u8], w: usize, h: usize) -> Vec<Anchor> {
    let d = inner_distance(labels, w, h, true);
    let mut best = vec![(f32::NEG_INFINITY, 0usize); mix.len()];
    for (i, (&l, &v)) in labels.iter().zip(&d).enumerate() {
        let b = &mut best[l as usize];
        if v > b.0 {
            *b = (v, i);
        }
    }
    best.iter()
        .zip(mix)
        .map(|(&(r, i), &m)| Anchor {
            x: (i % w) as u16,
            y: (i / w) as u16,
            r: r.min(f32::from(u16::MAX)).round() as u16,
            mix: m,
        })
        .collect()
}
