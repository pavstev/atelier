//! The cleanup of the Shapes view: shapes of one mix join, and shapes too small or too thin join
//! their nearest neighbor. A small or thin shape darker or lighter than all its neighbors is an
//! accent (a nostril, an eyelid line, a highlight) and stays.

use std::cmp::Reverse;
use std::collections::BTreeMap;

use super::palette::nearest;
use super::{NONE, label_means, mix_distance, relabel};
use crate::img::{neighbors4, right_down};
use crate::oklab::Ok3;

/// A shape whose widest inner point is less than this many px from its border (at a long side of
/// 1024) is thin: a strip about 9 px wide or less, like the soft rim of a head on a dark ground.
pub(super) const THIN_PX: f32 = 5.0;
/// An accent stays down to this share of its floor.
const KEEP_SHARE: f32 = 0.25;
/// An accent is at least this much darker or lighter (`OKLab` L) than every neighbor.
const KEEP_DL: f32 = 0.04;
/// An accent stays only where the mean importance is at least this, so the ground has none.
const ACCENT_IMP: f32 = 0.55;
/// The floor of a shape is the floor times this over its mean importance...
const FLOOR_IMP: f32 = 0.5;
/// ...within these bounds: half the floor in the subject, up to 1.67 times in the ground.
const FLOOR_GAIN: (f32, f32) = (0.5, 1.67);
/// The cleanup stops after this many rounds even when it could go on.
const ROUNDS: usize = 40;

/// What the cleanup reads: the picture in `OKLab`, the importance, the size, the floor in px and
/// the thin limit in px.
pub(super) struct Ctx<'a> {
    pub(super) lab: &'a [Ok3],
    pub(super) imp: &'a [f32],
    pub(super) w: usize,
    pub(super) h: usize,
    pub(super) floor: f32,
    pub(super) thin: f32,
    /// The shape count of the Detail knob: over it, the least important small shapes join too.
    pub(super) count: usize,
}

/// Cleans the labels of the merge: each connected shape takes its nearest mix of `pal`, then
/// [`run`]. Gives the labels and the mix of each label.
pub(super) fn clean(ctx: &Ctx, labels: &[u32], pal: &[Ok3]) -> (Vec<u32>, Vec<usize>) {
    let (labels, n) = components(labels, ctx.w, ctx.h);
    let mix = label_means(&labels, n, ctx.lab)
        .into_iter()
        .map(|c| nearest(pal, c))
        .collect();
    run(ctx, labels, mix, pal)
}

/// Cleans the labels again after the borders moved: a shape keeps the mix of its old label
/// (`mix`); a shape split in two becomes two shapes, and a crumb joins a neighbor.
pub(super) fn clean_after(
    ctx: &Ctx,
    labels: &[u32],
    mix: &[usize],
    pal: &[Ok3],
) -> (Vec<u32>, Vec<usize>) {
    let (new, n) = components(labels, ctx.w, ctx.h);
    let mut new_mix = vec![0usize; n];
    for (&a, &b) in new.iter().zip(labels) {
        new_mix[a as usize] = mix[b as usize];
    }
    run(ctx, new, new_mix, pal)
}

/// The 4-connected parts of `labels`, numbered 0.. in order of first pixel, and how many.
pub(super) fn components(labels: &[u32], w: usize, h: usize) -> (Vec<u32>, usize) {
    let mut out = vec![NONE; w * h];
    let mut next = 0u32;
    let mut stack = Vec::new();
    for s in 0..w * h {
        if out[s] != NONE {
            continue;
        }
        out[s] = next;
        stack.push(s);
        while let Some(i) = stack.pop() {
            for j in neighbors4(i, w, h).into_iter().flatten() {
                if out[j] == NONE && labels[j] == labels[s] {
                    out[j] = next;
                    stack.push(j);
                }
            }
        }
        next += 1;
    }
    (out, next as usize)
}

/// How far each pixel is from the border of its shape, in px: 1 on the border, more inside (a
/// chamfer distance with steps of 1 and the square root of 2, within the shape). With `edge` the
/// picture edge is a border too. A shape with no border at all stays at infinity.
pub(super) fn inner_distance(labels: &[u32], w: usize, h: usize, edge: bool) -> Vec<f32> {
    let mut d: Vec<f32> = (0..w * h)
        .map(|i| {
            let (x, y) = (i % w, i / w);
            let at_edge = x == 0 || y == 0 || x + 1 == w || y + 1 == h;
            let border = neighbors4(i, w, h)
                .into_iter()
                .flatten()
                .any(|j| labels[j] != labels[i]);
            if border || (edge && at_edge) {
                1.0
            } else {
                f32::INFINITY
            }
        })
        .collect();
    let diag = std::f32::consts::SQRT_2;
    let step = |d: &mut Vec<f32>, i: usize, j: usize, c: f32| {
        if labels[j] == labels[i] && d[j] + c < d[i] {
            d[i] = d[j] + c;
        }
    };
    for y in 0..h {
        for x in 0..w {
            let i = y * w + x;
            if x > 0 {
                step(&mut d, i, i - 1, 1.0);
            }
            if y > 0 {
                step(&mut d, i, i - w, 1.0);
                if x > 0 {
                    step(&mut d, i, i - w - 1, diag);
                }
                if x + 1 < w {
                    step(&mut d, i, i - w + 1, diag);
                }
            }
        }
    }
    for y in (0..h).rev() {
        for x in (0..w).rev() {
            let i = y * w + x;
            if x + 1 < w {
                step(&mut d, i, i + 1, 1.0);
            }
            if y + 1 < h {
                step(&mut d, i, i + w, 1.0);
                if x + 1 < w {
                    step(&mut d, i, i + w + 1, diag);
                }
                if x > 0 {
                    step(&mut d, i, i + w - 1, diag);
                }
            }
        }
    }
    d
}

/// The shared border length of every pair of touching labels (lo, hi).
fn borders(labels: &[u32], w: usize, h: usize) -> BTreeMap<(u32, u32), u32> {
    let mut b = BTreeMap::new();
    for (i, j) in right_down(w, h) {
        let (p, q) = (labels[i], labels[j]);
        if p != q {
            *b.entry((p.min(q), p.max(q))).or_insert(0) += 1;
        }
    }
    b
}

/// The root of `a` in a union-find, with path halving.
fn root(up: &mut [u32], mut a: u32) -> u32 {
    while up[a as usize] != a {
        up[a as usize] = up[up[a as usize] as usize];
        a = up[a as usize];
    }
    a
}

/// The labels with every label sent to `to[label]`, numbered again 0.., and the mix of each new
/// label (the mix of the label it was sent to).
fn apply(labels: &[u32], to: &[u32], mix: &[usize]) -> (Vec<u32>, Vec<usize>) {
    let sent: Vec<u32> = labels.iter().map(|&l| to[l as usize]).collect();
    let (out, n) = relabel(&sent);
    let mut new_mix = vec![0usize; n];
    for (&a, &b) in out.iter().zip(&sent) {
        new_mix[a as usize] = mix[b as usize];
    }
    (out, new_mix)
}

/// The cleanup rounds. Each round first joins all touching shapes of one mix. When there are none
/// it joins the shapes under their floor or thin into their nearest neighbor, the smallest
/// first; a shape that takes others in a round does not go itself in that round. It stops when nothing changes.
fn run(
    ctx: &Ctx,
    mut labels: Vec<u32>,
    mut mix: Vec<usize>,
    pal: &[Ok3],
) -> (Vec<u32>, Vec<usize>) {
    let (w, h) = (ctx.w, ctx.h);
    for _ in 0..ROUNDS {
        let n = mix.len();
        let pairs = borders(&labels, w, h);
        let mut up: Vec<u32> = (0..n as u32).collect();
        let mut joined = false;
        for &(a, b) in pairs.keys() {
            if mix[a as usize] == mix[b as usize] {
                let (ra, rb) = (root(&mut up, a), root(&mut up, b));
                if ra != rb {
                    up[ra.max(rb) as usize] = ra.min(rb);
                    joined = true;
                }
            }
        }
        if joined {
            let to: Vec<u32> = (0..n as u32).map(|a| root(&mut up, a)).collect();
            (labels, mix) = apply(&labels, &to, &mix);
            continue;
        }
        let to = small_and_thin(ctx, &labels, &mix, pal, &pairs);
        if to.iter().enumerate().all(|(a, &t)| a as u32 == t) {
            break;
        }
        (labels, mix) = apply(&labels, &to, &mix);
    }
    (labels, mix)
}

/// Where each label goes in one round of the small and thin cleanup (itself when it stays).
fn small_and_thin(
    ctx: &Ctx,
    labels: &[u32],
    mix: &[usize],
    pal: &[Ok3],
    pairs: &BTreeMap<(u32, u32), u32>,
) -> Vec<u32> {
    let n = mix.len();
    let mut area = vec![0u32; n];
    let mut imp = vec![0f64; n];
    for (&l, &v) in labels.iter().zip(ctx.imp) {
        area[l as usize] += 1;
        imp[l as usize] += f64::from(v);
    }
    let mean = label_means(labels, n, ctx.lab);
    let dist = inner_distance(labels, ctx.w, ctx.h, false);
    let mut inner = vec![0f32; n];
    for (&l, &d) in labels.iter().zip(&dist) {
        inner[l as usize] = inner[l as usize].max(d);
    }
    let mut adj: Vec<Vec<(u32, u32)>> = vec![Vec::new(); n];
    for (&(a, b), &len) in pairs {
        adj[a as usize].push((b, len));
        adj[b as usize].push((a, len));
    }
    let mut order: Vec<usize> = (0..n).collect();
    order.sort_by_key(|&a| (area[a], a));
    // over the count, the shapes of the least area times importance cubed join as if under the
    // floor: the ground goes long before a small part of the face
    let mut weighted: Vec<(f64, usize)> = (0..n)
        .map(|a| {
            let m = imp[a] / f64::from(area[a].max(1));
            (f64::from(area[a]) * m * m * m, a)
        })
        .collect();
    weighted.sort_by(|x, y| x.0.total_cmp(&y.0).then(x.1.cmp(&y.1)));
    let mut over = vec![false; n];
    for &(_, a) in weighted.iter().take(n.saturating_sub(ctx.count)) {
        over[a] = true;
    }
    let mut to: Vec<u32> = (0..n as u32).collect();
    // a shape that takes another this round does not go itself, and the reverse, so no chains
    let (mut gives, mut takes) = (vec![false; n], vec![false; n]);
    for a in order {
        if adj[a].is_empty() || takes[a] {
            continue;
        }
        let gain = (f64::from(FLOOR_IMP) * f64::from(area[a]) / imp[a].max(1e-9)) as f32;
        let floor = ctx.floor * gain.clamp(FLOOR_GAIN.0, FLOOR_GAIN.1);
        let small = (area[a] as f32) < floor || over[a];
        let thin = inner[a] < ctx.thin;
        if !small && !thin {
            continue;
        }
        let l = mean[a][0];
        let (lo, hi) =
            adj[a]
                .iter()
                .fold((f32::INFINITY, f32::NEG_INFINITY), |(lo, hi), &(b, _)| {
                    let v = mean[b as usize][0];
                    (lo.min(v), hi.max(v))
                });
        let important = imp[a] >= f64::from(ACCENT_IMP) * f64::from(area[a]);
        let accent = important && (l < lo - KEEP_DL || l > hi + KEEP_DL);
        if accent && area[a] as f32 >= KEEP_SHARE * floor {
            continue;
        }
        // the neighbor of the nearest mix; ties by the longer border, then the lower id
        let mut best: Option<(f32, Reverse<u32>, u32)> = None;
        for &(b, len) in &adj[a] {
            let key = (mix_distance(mean[a], pal[mix[b as usize]]), Reverse(len), b);
            if best.is_none_or(|k| {
                key.0
                    .total_cmp(&k.0)
                    .then((key.1, key.2).cmp(&(k.1, k.2)))
                    .is_lt()
            }) {
                best = Some(key);
            }
        }
        let Some((_, _, b)) = best else {
            continue;
        };
        if gives[b as usize] {
            continue;
        }
        to[a] = b;
        gives[a] = true;
        takes[b as usize] = true;
    }
    to
}
