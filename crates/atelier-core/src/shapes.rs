//! Shapes: the photo cut into flat shapes to paint, each in one of a few mixes of paint.
//!
//! [`view`] is the entry of the Shapes layer. The steps of the cut, in order:
//!
//! 1. sRGB to `OKLab`, at the size of the work picture.
//! 2. A rolling guidance filter (4 passes, a guided filter with box sums from an integral image)
//!    removes texture and keeps big edges. The lightness guide is blended with the color guide.
//! 3. An importance map (see [`importance`]): the subject keeps smaller shapes, the ground gets
//!    bigger ones.
//! 4. SNIC superpixels on the filtered image, seeds on a fixed grid, ties broken by pixel index.
//! 5. A region adjacency graph and a greedy merge. The cost is a Ward distance in `OKLab` (L weighs
//!    more than a and b), plus the contrast along the shared border, plus a small size term, all
//!    times the importance. Ties break by (cost, id). It stops at `CUT_OVER` times the shape count
//!    of the Detail knob, so the mixes below can still join shapes.
//! 6. The borders snap to the picture (see `snap_labels`): a border moves to the line where the
//!    two mean colors are equally near, straight on a gradient, on the edge where there is one.
//! 7. The mixes (see [`palette`]): k-means in `OKLab` on the superpixel means. Each shape takes
//!    its nearest mix.
//! 8. The cleanup (see [`regions`]): neighbors of one mix join; a shape under its floor, or a thin
//!    step between two neighbors (a halo), joins its nearest neighbor. A small or thin shape
//!    darker or lighter than all its neighbors (a nostril, an eyelid line) stays.
//! 9. The borders are simplified as shared lines (see [`borders`]), so there is no gap and no
//!    overlap, and the corners stay.
//! 10. Each shape is painted in its mix, the mean color of the pixels of that mix. Each shape gets
//!     one anchor for its number (see [`anchors`]).
//!
//! Same input, same bytes: no randomness, no hash map order, floats only through plain `f32` and
//! `f64` arithmetic and `libm`.

mod anchors;
mod borders;
mod importance;
mod palette;
mod regions;

use std::cmp::Reverse;
use std::collections::{BTreeMap, BinaryHeap};

use crate::error::{Error, Result, unit};
use crate::filters::{GuideStats, box_mean, guided, guided_with};
use crate::img::{Rgb, neighbors4, right_down};
use crate::oklab::{self, Ok3};

pub use anchors::Anchor;

/// Marks "no label" and "no parent".
const NONE: u32 = u32::MAX;

/// The fewest mixes [`view`] takes.
pub const MIXES_MIN: u8 = 4;
/// The most mixes [`view`] takes.
pub const MIXES_MAX: u8 = 24;

/// The shape count at Detail 0...
const COUNT_MIN: f32 = 20.0;
/// ...times this at Detail 100 (about 150 shapes); about 55 at Detail 50.
const COUNT_SPAN: f32 = 7.5;
/// The merge stops at this many times the shape count, so the mixes can still join shapes.
const CUT_OVER: f32 = 2.0;
/// The smallest shape at Detail 50, in percent of the picture: about 1 cm across on a 30 by 40 cm
/// canvas. It is 4 times this at Detail 0 (about 2 cm) and a quarter at Detail 100 (about 5 mm).
const FLOOR_PCT: f32 = 0.083;

/// The knobs of the cut.
#[derive(Clone, Debug, PartialEq)]
struct ShapesOpts {
    /// Passes of the rolling guidance filter.
    rgf_iters: usize,
    /// Box radius of the guided filter in pixels at a long side of 1024. It scales with the long side.
    rgf_radius: f32,
    /// Range sigma of the guided filter on L. The guided filter uses sigma squared as its eps.
    rgf_sigma: f32,
    /// About how many superpixel seeds, on a fixed grid.
    seeds: usize,
    /// SNIC compactness: the `OKLab` distance that counts as much as one grid step.
    compactness: f32,
    /// Weights of L, a and b in the Ward distance and in the boundary contrast.
    weights: [f32; 3],
    /// Weight of the summed boundary contrast in the merge cost.
    edge_weight: f32,
    /// Weight of the square root of the smaller area in the merge cost.
    size_weight: f32,
    /// A merge whose Ward plus edge cost is at most this is free: it happens even at the count.
    free_cost: f32,
    /// Weight of the color guide against the lightness guide in the rolling guidance filter,
    /// 0 to 1.
    guide: f32,
    /// The merge cost is times the importance to this power.
    imp_pow: f32,
}

impl Default for ShapesOpts {
    fn default() -> Self {
        Self {
            rgf_iters: 4,
            rgf_radius: 4.0,
            rgf_sigma: 0.07,
            seeds: 6000,
            compactness: 0.1,
            weights: [1.75, 0.75, 0.75],
            edge_weight: 1.0,
            size_weight: 0.01,
            free_cost: 0.25,
            guide: 0.5,
            imp_pow: 2.0,
        }
    }
}

/// The Shapes view: the picture, the mixes (sRGB bytes, darkest first) and one anchor per shape.
#[derive(Clone, Debug, PartialEq)]
pub struct Painted {
    /// Every pixel in the color of its mix.
    pub picture: Rgb,
    /// The mixes, darkest first.
    pub mixes: Vec<[u8; 3]>,
    /// One anchor per shape: where its number goes and which mix it is.
    pub anchors: Vec<Anchor>,
}

/// The shape count of the Detail knob (0 to 1): about 20 at 0, 55 at a half, 150 at 1.
fn shape_count(detail: f32) -> usize {
    (COUNT_MIN * libm::powf(COUNT_SPAN, detail)).round() as usize
}

/// The smallest shape of the Detail knob (0 to 1), in pixels of a `w` by `h` picture.
fn floor_px(detail: f32, w: usize, h: usize) -> f32 {
    FLOOR_PCT / 100.0 * libm::powf(4.0, 1.0 - 2.0 * detail) * (w * h) as f32
}

/// The Shapes view: the photo cut into about [`shape_count`] flat shapes, each painted in one of
/// at most `mixes` mixes of paint, the whole picture filled. `detail` is 0 to 1.
///
/// # Errors
/// [`BadInput`](crate::error::Error::BadInput) for a `detail` outside 0 to 1 or `mixes` outside
/// [`MIXES_MIN`] to [`MIXES_MAX`]. `work` is a checked RGB picture.
pub fn view(work: &Rgb, detail: f32, mixes: u8) -> Result<Painted> {
    unit(detail, "shapes detail must be 0 to 1")?;
    if !(MIXES_MIN..=MIXES_MAX).contains(&mixes) {
        return Err(Error::bad(format!(
            "shapes mixes must be {MIXES_MIN} to {MIXES_MAX}"
        )));
    }
    let opts = ShapesOpts::default();
    let (w, h) = (work.width, work.height);
    let long = w.max(h) as f32 / 1024.0;
    let lab = oklab::image_to_oklab(work);
    let radius = ((opts.rgf_radius * long).round() as usize).max(1);
    let filtered = rolling_guidance(&lab, w, h, radius, &opts);
    let imp = importance::map(&lab, w, h);
    let (sp, n_sp) = snic(&filtered, w, h, opts.seeds, opts.compactness);
    let count = shape_count(detail);
    let mut rag = Rag::new(&filtered, &imp, &sp, n_sp, w, &opts);
    rag.run_until(((count as f32 * CUT_OVER).round() as usize).max(1));
    let (labels, n) = rag.snapshot(&sp, n_sp);
    let passes = seed_step(w, h, opts.seeds).round() as usize;
    let labels = snap_labels(&labels, n, &filtered, w, h, opts.weights, passes);

    // the mixes, from the superpixels weighted by area and importance
    let sp_mean = label_means(&sp, n_sp, &lab);
    let mut sp_weight = vec![0f32; n_sp];
    for (&s, &v) in sp.iter().zip(&imp) {
        sp_weight[s as usize] += v;
    }
    let pal = palette::mixes(&sp_mean, &sp_weight, usize::from(mixes));

    let ctx = regions::Ctx {
        lab: &lab,
        imp: &imp,
        w,
        h,
        floor: floor_px(detail, w, h),
        count,
        thin: regions::THIN_PX * long.max(1.0),
    };
    let (labels, mix) = regions::clean(&ctx, &labels, &pal);

    let labels = borders::smooth(&labels, w, h, long.max(0.25));
    let (labels, mix) = regions::clean_after(&ctx, &labels, &mix, &pal);
    Ok(paint(&labels, &mix, &lab, w, h, pal.len()))
}

/// The picture, the mixes and the anchors from the final labels and the mix of each label. A
/// mix is the mean color of all its pixels; the mixes go darkest first, and unused ones go.
fn paint(labels: &[u32], mix: &[usize], lab: &[Ok3], w: usize, h: usize, k: usize) -> Painted {
    let of_mix: Vec<u32> = labels.iter().map(|&l| mix[l as usize] as u32).collect();
    let mean = label_means(&of_mix, k, lab);
    // every label has pixels, so a mix is used when some label has it
    let mut used: Vec<usize> = (0..k).filter(|m| mix.contains(m)).collect();
    used.sort_by(|&a, &b| mean[a][0].total_cmp(&mean[b][0]).then(a.cmp(&b)));
    let mut rank = vec![0u8; k];
    for (r, &m) in used.iter().enumerate() {
        rank[m] = r as u8;
    }
    let rgb: Vec<[u8; 3]> = (0..k).map(|m| oklab::to_srgb(mean[m])).collect();
    let data = labels.iter().flat_map(|&l| rgb[mix[l as usize]]).collect();
    let label_mix: Vec<u8> = mix.iter().map(|&m| rank[m]).collect();
    Painted {
        picture: Rgb::from_vec(w, h, 3, data),
        mixes: used.iter().map(|&m| rgb[m]).collect(),
        anchors: anchors::find(labels, &label_mix, w, h),
    }
}

/// How much the hue and chroma (a and b of `OKLab`) count in [`mix_distance`]: their range is
/// about a third of the range of L, so a red against a skin tone weighs like a value step.
const MIX_AB: f32 = 2.0;

/// The paint distance of two `OKLab` colors, with a and b times `MIX_AB`.
fn mix_distance(a: Ok3, b: Ok3) -> f32 {
    let [dl, da, db] = [0, 1, 2].map(|k| a[k] - b[k]);
    (dl * dl + MIX_AB * MIX_AB * (da * da + db * db)).sqrt()
}

/// Snaps the borders of the small labels to the picture. For every pair of shapes that share a
/// border, a pixel's color projects on the line from the one mean color to the other (0 at the
/// first, 1 at the second, in the filtered image, weighted like the merge), and the threshold of
/// the pair is the mean projection of the pixels along their border. Then `passes` times, every
/// pixel on a border moves to the neighbor shape its projection is past the threshold of, the one
/// it is past by the most. So a border moves, one px per pass, to the iso line of its threshold:
/// straight on a flat gradient, where the superpixel cells gave a staircase, and on the edge where
/// there is one, while its mean position stays where the merge put it. A pair with no border at
/// the start, or with the same mean, does not trade pixels. Every pass reads the labels of the
/// pass before, so the order of the pixels does not matter.
fn snap_labels(
    labels: &[u32],
    count: usize,
    lab: &[Ok3],
    w: usize,
    h: usize,
    weights: [f32; 3],
    passes: usize,
) -> Vec<u32> {
    let mut snap = Snap {
        lab,
        mean: label_means(labels, count, lab),
        weights,
        count,
        threshold: Vec::new(),
    };
    snap.threshold = snap.border_thresholds(labels, w, h);
    let mut cur = labels.to_vec();
    // the pixels to look at in the next pass, each once
    let mut seen = vec![0u32; w * h];
    let mut active: Vec<usize> = (0..w * h)
        .filter(|&i| {
            neighbors4(i, w, h)
                .into_iter()
                .flatten()
                .any(|j| cur[j] != cur[i])
        })
        .collect();
    for pass in 1..=passes as u32 {
        if active.is_empty() {
            break;
        }
        let moves = snap.moves(&cur, &active, w, h);
        active.clear();
        for &(i, l) in &moves {
            cur[i] = l;
        }
        for &(i, _) in &moves {
            for j in std::iter::once(i).chain(neighbors4(i, w, h).into_iter().flatten()) {
                if seen[j] != pass {
                    seen[j] = pass;
                    active.push(j);
                }
            }
        }
    }
    cur
}

/// The mean color of every label (`count` labels), summed in `f64`.
fn label_means(labels: &[u32], count: usize, lab: &[Ok3]) -> Vec<[f32; 3]> {
    let mut sum = vec![[0f64; 3]; count];
    let mut n = vec![0u32; count];
    for (&l, c) in labels.iter().zip(lab) {
        let s = &mut sum[l as usize];
        for k in 0..3 {
            s[k] += f64::from(c[k]);
        }
        n[l as usize] += 1;
    }
    sum.iter()
        .zip(&n)
        .map(|(s, &n)| {
            let inv = 1.0 / f64::from(n.max(1));
            [
                (s[0] * inv) as f32,
                (s[1] * inv) as f32,
                (s[2] * inv) as f32,
            ]
        })
        .collect()
}

/// What the border snap needs to judge a pixel: the filtered colors, the mean color of every shape
/// and the threshold of every pair of shapes.
struct Snap<'a> {
    lab: &'a [Ok3],
    mean: Vec<[f32; 3]>,
    weights: [f32; 3],
    count: usize,
    /// The threshold of the pair (lo, hi) at `lo * count + hi`, `None` for a pair with no border.
    threshold: Vec<Option<f32>>,
}

impl Snap<'_> {
    /// The projection of pixel `i` on the line from mean `a` to mean `b`, and the length of that
    /// line, both in weighted color units; `None` when the means are the same.
    fn project(&self, i: usize, a: u32, b: u32) -> Option<(f32, f32)> {
        let (c, ma, mb) = (self.lab[i], self.mean[a as usize], self.mean[b as usize]);
        let (mut along, mut len2) = (0f32, 0f32);
        for k in 0..3 {
            let d = mb[k] - ma[k];
            along += self.weights[k] * (c[k] - ma[k]) * d;
            len2 += self.weights[k] * d * d;
        }
        (len2 > SAME_MEAN).then(|| (along / len2, len2.sqrt()))
    }

    /// The threshold of every pair (lo, hi) at `lo * count + hi`: the mean projection of the
    /// pixels along the border of the pair.
    fn border_thresholds(&self, labels: &[u32], w: usize, h: usize) -> Vec<Option<f32>> {
        let mut threshold = vec![(0f64, 0u32); self.count * self.count];
        for (i, j) in right_down(w, h) {
            let (a, b) = (labels[i], labels[j]);
            if a == b {
                continue;
            }
            let (lo, hi) = (a.min(b), a.max(b));
            let t = &mut threshold[lo as usize * self.count + hi as usize];
            for p in [i, j] {
                if let Some((along, _)) = self.project(p, lo, hi) {
                    t.0 += f64::from(along);
                    t.1 += 1;
                }
            }
        }
        threshold
            .iter()
            .map(|&(s, n)| (n > 0).then(|| (s / f64::from(n)) as f32))
            .collect()
    }

    /// How far past the threshold pixel `i` of shape `own` is toward shape `other`, in weighted
    /// color units; `None` when the pair does not trade pixels.
    fn margin(&self, i: usize, own: u32, other: u32) -> Option<f32> {
        let (lo, hi) = (own.min(other), own.max(other));
        let t = self.threshold[lo as usize * self.count + hi as usize]?;
        let (along, len) = self.project(i, lo, hi)?;
        let past = if own == lo { along - t } else { t - along };
        Some(past * len)
    }

    /// The pixels of `active` that change shape in one pass, with their new shape. Each reads the
    /// labels `cur` of the pass before.
    fn moves(&self, cur: &[u32], active: &[usize], w: usize, h: usize) -> Vec<(usize, u32)> {
        let mut moves: Vec<(usize, u32)> = Vec::new();
        for &i in active {
            let own = cur[i];
            let (mut best, mut best_margin) = (own, 0f32);
            for j in neighbors4(i, w, h).into_iter().flatten() {
                let l = cur[j];
                if l != own
                    && l != best
                    && let Some(m) = self.margin(i, own, l)
                    && m > best_margin
                {
                    (best, best_margin) = (l, m);
                }
            }
            if best != own {
                moves.push((i, best));
            }
        }
        moves
    }
}

/// Two mean colors closer than this (squared, weighted) count as the same: the border between
/// them does not snap.
const SAME_MEAN: f32 = 1e-8;

/// Labels renumbered 0.. in order of first pixel, and how many there are.
fn relabel(labels: &[u32]) -> (Vec<u32>, usize) {
    let top = labels.iter().copied().max().map_or(0, |m| m as usize + 1);
    let mut map = vec![NONE; top];
    let mut next = 0u32;
    let out = labels
        .iter()
        .map(|&l| {
            let m = &mut map[l as usize];
            if *m == NONE {
                *m = next;
                next += 1;
            }
            *m
        })
        .collect();
    (out, next as usize)
}

// ---------------------------------------------------------------------------------------------
// Rolling guidance filter with a guided filter as the joint filter.
// ---------------------------------------------------------------------------------------------

/// How much a and b count in the color guide, so their small range weighs like L.
const COLOR_GAIN: f32 = 3.0;

/// Rolling guidance filter (Zhang et al. 2014). The first pass has a flat guide, so it is a box
/// blur that removes small structure. Each later pass filters the original with the last result
/// as the guide, which brings the big edges back.
fn rolling_guidance(lab: &[Ok3], w: usize, h: usize, r: usize, opts: &ShapesOpts) -> Vec<Ok3> {
    let planes: [Vec<f32>; 3] = std::array::from_fn(|c| lab.iter().map(|p| p[c]).collect());
    let mut cur: [Vec<f32>; 3] = std::array::from_fn(|c| box_mean(&planes[c], w, h, r));
    let eps = opts.rgf_sigma * opts.rgf_sigma;
    let g = opts.guide.clamp(0.0, 1.0);
    for _ in 1..opts.rgf_iters {
        // L is always guided by L. Each of a and b is guided by a blend of L and itself.
        let lstats = GuideStats::new(&cur[0], w, h, r);
        let next: [Vec<f32>; 3] = std::array::from_fn(|c| {
            if c == 0 || g == 0.0 {
                guided_with(&lstats, &cur[0], &planes[c], eps)
            } else {
                let guide: Vec<f32> = cur[0]
                    .iter()
                    .zip(&cur[c])
                    .map(|(&l, &v)| (1.0 - g) * l + g * COLOR_GAIN * v)
                    .collect();
                guided(&guide, &planes[c], w, h, r, eps)
            }
        });
        cur = next;
    }
    (0..w * h)
        .map(|i| [cur[0][i], cur[1][i], cur[2][i]])
        .collect()
}

// ---------------------------------------------------------------------------------------------
// SNIC superpixels (Achanta and Susstrunk, CVPR 2017).
// ---------------------------------------------------------------------------------------------

/// The distance in px between two seeds of a grid of about `seeds` on `w` by `h` pixels.
fn seed_step(w: usize, h: usize, seeds: usize) -> f32 {
    ((w * h) as f32 / seeds.max(1) as f32).sqrt().max(1.0)
}

/// Superpixel labels (0..count) of every pixel and the count.
/// SNIC superpixels.
fn snic(lab: &[Ok3], w: usize, h: usize, seeds: usize, compact: f32) -> (Vec<u32>, usize) {
    let step = seed_step(w, h, seeds);
    let nx = ((w as f32 / step).round() as usize).clamp(1, w);
    let ny = ((h as f32 / step).round() as usize).clamp(1, h);
    let n = nx * ny;
    let inv_m2 = 1.0 / (compact * compact);
    let inv_s2 = 1.0 / (step * step);
    let mut labels = vec![NONE; w * h];
    let mut sum = vec![[0f64; 5]; n];
    let mut cnt = vec![0u32; n];
    // (distance bits, pixel index, label): the smallest distance first, ties by pixel index
    let mut heap: BinaryHeap<Reverse<(u32, u32, u32)>> = BinaryHeap::new();
    for gy in 0..ny {
        for gx in 0..nx {
            let x = (2 * gx + 1) * w / (2 * nx);
            let y = (2 * gy + 1) * h / (2 * ny);
            let k = gy * nx + gx;
            heap.push(Reverse((0, (y * w + x) as u32, k as u32)));
        }
    }
    while let Some(Reverse((_, i, k))) = heap.pop() {
        let i = i as usize;
        if labels[i] != NONE {
            continue;
        }
        let k = k as usize;
        labels[i] = k as u32;
        let (x, y) = (i % w, i / w);
        let c = lab[i];
        let s = &mut sum[k];
        s[0] += f64::from(c[0]);
        s[1] += f64::from(c[1]);
        s[2] += f64::from(c[2]);
        s[3] += x as f64;
        s[4] += y as f64;
        cnt[k] += 1;
        let inv = 1.0 / f64::from(cnt[k]);
        let m = [
            (s[0] * inv) as f32,
            (s[1] * inv) as f32,
            (s[2] * inv) as f32,
            (s[3] * inv) as f32,
            (s[4] * inv) as f32,
        ];
        for j in neighbors4(i, w, h).into_iter().flatten() {
            if labels[j] != NONE {
                continue;
            }
            let p = lab[j];
            let (dl, da, db) = (p[0] - m[0], p[1] - m[1], p[2] - m[2]);
            let (dx, dy) = ((j % w) as f32 - m[3], (j / w) as f32 - m[4]);
            let d = (dl * dl + da * da + db * db) * inv_m2 + (dx * dx + dy * dy) * inv_s2;
            heap.push(Reverse((d.to_bits(), j as u32, k as u32)));
        }
    }
    (labels, n)
}

// ---------------------------------------------------------------------------------------------
// Region adjacency graph and the greedy merge tree.
// ---------------------------------------------------------------------------------------------

/// The shared boundary of two regions: its length and the summed color step across it.
#[derive(Clone, Copy)]
struct Edge {
    len: u32,
    grad: f64,
}

/// A region: a superpixel or the merge of two regions.
struct Node {
    area: u32,
    sum: [f64; 3],
    /// The summed importance of its pixels.
    imp: f64,
    adj: BTreeMap<u32, Edge>,
    alive: bool,
}

/// The graph, the heap of candidate merges and the tree (`parent`). The leaves are the
/// superpixels; a merge makes a new node at the end of `nodes`.
struct Rag<'a> {
    nodes: Vec<Node>,
    parent: Vec<u32>,
    /// Candidate merges, cheapest first: the cost bits and the two ids.
    heap: BinaryHeap<Reverse<(u32, u32, u32)>>,
    alive: usize,
    opts: &'a ShapesOpts,
}

impl<'a> Rag<'a> {
    fn new(lab: &[Ok3], imp: &[f32], sp: &[u32], n: usize, w: usize, opts: &'a ShapesOpts) -> Self {
        let mut nodes: Vec<Node> = (0..n)
            .map(|_| Node {
                area: 0,
                sum: [0.0; 3],
                imp: 0.0,
                adj: BTreeMap::new(),
                alive: true,
            })
            .collect();
        for ((p, &l), &v) in lab.iter().zip(sp).zip(imp) {
            let node = &mut nodes[l as usize];
            node.area += 1;
            node.imp += f64::from(v);
            for (s, &v) in node.sum.iter_mut().zip(p) {
                *s += f64::from(v);
            }
        }
        let wt = opts.weights;
        let link = |nodes: &mut Vec<Node>, i: usize, j: usize| {
            let (a, b) = (sp[i], sp[j]);
            if a == b {
                return;
            }
            let (dl, da, db) = (
                lab[i][0] - lab[j][0],
                lab[i][1] - lab[j][1],
                lab[i][2] - lab[j][2],
            );
            let step = f64::from((wt[0] * dl * dl + wt[1] * da * da + wt[2] * db * db).sqrt());
            for (x, y) in [(a, b), (b, a)] {
                let e = nodes[x as usize]
                    .adj
                    .entry(y)
                    .or_insert(Edge { len: 0, grad: 0.0 });
                e.len += 1;
                e.grad += step;
            }
        };
        for (i, j) in right_down(w, lab.len() / w) {
            link(&mut nodes, i, j);
        }
        let mut rag = Self {
            parent: vec![NONE; n],
            nodes,
            heap: BinaryHeap::new(),
            alive: n,
            opts,
        };
        for a in 0..n {
            let list: Vec<(u32, Edge)> = rag.nodes[a].adj.iter().map(|(&x, &e)| (x, e)).collect();
            for (x, e) in list {
                if (x as usize) > a {
                    rag.push_pair(a, x as usize, &e);
                }
            }
        }
        rag
    }

    /// (total cost, Ward plus edge cost) of merging `a` and `b` that share the edge `e`. Both
    /// are times the mean importance of the more important of the two, to `imp_pow`, so the
    /// ground merges first and the subject last.
    fn pair(&self, a: usize, b: usize, e: &Edge) -> (f32, f32) {
        let (na, nb) = (&self.nodes[a], &self.nodes[b]);
        let (fa, fb) = (f64::from(na.area), f64::from(nb.area));
        let mut d2 = 0f64;
        for c in 0..3 {
            let d = na.sum[c] / fa - nb.sum[c] / fb;
            d2 += f64::from(self.opts.weights[c]) * d * d;
        }
        let ward = fa * fb / (fa + fb) * d2;
        let base = (ward + f64::from(self.opts.edge_weight) * e.grad) as f32;
        let size = self.opts.size_weight * (fa.min(fb) as f32).sqrt();
        let most = (na.imp / fa).max(nb.imp / fb) as f32;
        let gain = libm::powf(most, self.opts.imp_pow);
        ((base + size) * gain, base * gain)
    }

    fn push_pair(&mut self, a: usize, b: usize, e: &Edge) {
        let (total, _) = self.pair(a, b, e);
        self.heap
            .push(Reverse((total.to_bits(), a.min(b) as u32, a.max(b) as u32)));
    }

    /// Merges two alive neighbors into a new node and returns its id.
    fn merge(&mut self, a: usize, b: usize) -> usize {
        let c = self.nodes.len();
        let adj_a = std::mem::take(&mut self.nodes[a].adj);
        let adj_b = std::mem::take(&mut self.nodes[b].adj);
        let mut adj: BTreeMap<u32, Edge> = BTreeMap::new();
        for (x, e) in adj_a.into_iter().chain(adj_b) {
            if x as usize == a || x as usize == b {
                continue;
            }
            adj.entry(x)
                .and_modify(|t| {
                    t.len += e.len;
                    t.grad += e.grad;
                })
                .or_insert(e);
        }
        let (area, sum, imp) = {
            let (na, nb) = (&self.nodes[a], &self.nodes[b]);
            (
                na.area + nb.area,
                [0, 1, 2].map(|k| na.sum[k] + nb.sum[k]),
                na.imp + nb.imp,
            )
        };
        self.nodes[a].alive = false;
        self.nodes[b].alive = false;
        self.parent[a] = c as u32;
        self.parent[b] = c as u32;
        self.parent.push(NONE);
        let list: Vec<(u32, Edge)> = adj.iter().map(|(&x, &e)| (x, e)).collect();
        for &(x, e) in &list {
            let other = &mut self.nodes[x as usize].adj;
            other.remove(&(a as u32));
            other.remove(&(b as u32));
            other.insert(c as u32, e);
        }
        self.nodes.push(Node {
            area,
            sum,
            imp,
            adj,
            alive: true,
        });
        self.alive -= 1;
        for (x, e) in list {
            self.push_pair(c, x as usize, &e);
        }
        c
    }

    /// The cheapest candidate whose two regions are both alive.
    fn top_valid(&mut self) -> Option<(usize, usize)> {
        while let Some(&Reverse((_, a, b))) = self.heap.peek() {
            if self.nodes[a as usize].alive && self.nodes[b as usize].alive {
                return Some((a as usize, b as usize));
            }
            self.heap.pop();
        }
        None
    }

    /// Merges the cheapest pair while more than `target` regions are left, and also while the
    /// cheapest pair is free (`free_cost`).
    fn run_until(&mut self, target: usize) {
        while self.alive > 1 {
            let Some((a, b)) = self.top_valid() else {
                break;
            };
            let e = self.nodes[a].adj[&(b as u32)];
            let (_, base) = self.pair(a, b, &e);
            if self.alive > target || base <= self.opts.free_cost {
                self.heap.pop();
                self.merge(a, b);
            } else {
                break;
            }
        }
    }

    /// Region label of every pixel for the regions alive now, and their count.
    fn snapshot(&self, sp: &[u32], n_sp: usize) -> (Vec<u32>, usize) {
        let mut index = vec![NONE; self.nodes.len()];
        let mut count = 0usize;
        for (i, n) in self.nodes.iter().enumerate() {
            if n.alive {
                index[i] = count as u32;
                count += 1;
            }
        }
        let root: Vec<u32> = (0..n_sp)
            .map(|s| {
                let mut r = s;
                while !self.nodes[r].alive {
                    r = self.parent[r] as usize;
                }
                index[r]
            })
            .collect();
        (sp.iter().map(|&s| root[s as usize]).collect(), count)
    }
}

#[cfg(test)]
mod tests;
