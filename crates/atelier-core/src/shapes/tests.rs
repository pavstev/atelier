//! Tests of the Shapes view: flat mixes, a full picture, the floors, the anchors and the same
//! bytes for the same input.

use super::*;

/// A 160 by 120 picture: a dark ground, a light disc with a soft rim, a thin dark bar, a small
/// light dot and a red patch.
fn scene() -> Rgb {
    let (w, h) = (160usize, 120usize);
    let mut data = Vec::with_capacity(w * h * 3);
    for y in 0..h {
        for x in 0..w {
            let (dx, dy) = (x as f32 - 80.0, y as f32 - 60.0);
            let r = (dx * dx + dy * dy).sqrt();
            // a soft rim from 33 to 36 px
            let t = ((36.0 - r) / 3.0).clamp(0.0, 1.0);
            let mut c = [20.0 + 200.0 * t, 22.0 + 180.0 * t, 30.0 + 150.0 * t];
            if (70..90).contains(&y) && (20..50).contains(&x) {
                c = [200.0, 40.0, 40.0];
            }
            if (55..58).contains(&y) && (95..140).contains(&x) {
                c = [10.0, 10.0, 10.0];
            }
            if (95..100).contains(&y) && (120..125).contains(&x) {
                c = [250.0, 250.0, 250.0];
            }
            data.extend(c.map(|v| v as u8));
        }
    }
    Rgb::from_vec(w, h, 3, data)
}

fn colors(img: &Rgb) -> std::collections::BTreeSet<[u8; 3]> {
    img.data
        .chunks_exact(3)
        .map(|p| [p[0], p[1], p[2]])
        .collect()
}

#[test]
fn test_view_paints_only_the_mixes() {
    let p = view(&scene(), 0.5, 6).unwrap();
    let got = colors(&p.picture);
    assert!(!p.mixes.is_empty() && p.mixes.len() <= 6);
    let mixes: std::collections::BTreeSet<[u8; 3]> = p.mixes.iter().copied().collect();
    assert_eq!(got, mixes, "every pixel is a mix and every mix is used");
}

#[test]
fn test_mixes_go_darkest_first() {
    let p = view(&scene(), 0.5, 8).unwrap();
    let l: Vec<f32> = p.mixes.iter().map(|&c| oklab::from_srgb(c)[0]).collect();
    assert!(l.windows(2).all(|w| w[0] <= w[1]), "{l:?}");
}

#[test]
fn test_one_anchor_per_shape_inside_its_shape() {
    let img = scene();
    let p = view(&img, 0.5, 8).unwrap();
    let (labels, n) = regions::components(
        &p.picture
            .data
            .chunks_exact(3)
            .map(|c| u32::from(c[0]) << 16 | u32::from(c[1]) << 8 | u32::from(c[2]))
            .collect::<Vec<_>>(),
        img.width,
        img.height,
    );
    assert_eq!(p.anchors.len(), n, "one anchor per shape");
    let mut seen = vec![false; n];
    for a in &p.anchors {
        assert!((a.mix as usize) < p.mixes.len());
        let i = usize::from(a.y) * img.width + usize::from(a.x);
        let px = &p.picture.data[3 * i..3 * i + 3];
        assert_eq!(px, &p.mixes[a.mix as usize], "the anchor sits in its mix");
        assert!(a.r >= 1);
        seen[labels[i] as usize] = true;
    }
    assert!(seen.iter().all(|&s| s), "each shape has its own anchor");
}

#[test]
fn test_keeps_the_red_patch_and_the_thin_dark_bar() {
    let p = view(&scene(), 0.5, 8).unwrap();
    let at = |x: usize, y: usize| {
        let i = 3 * (y * 160 + x);
        [
            p.picture.data[i],
            p.picture.data[i + 1],
            p.picture.data[i + 2],
        ]
    };
    let red = at(35, 80);
    assert!(
        red[0] > red[1] + 60,
        "the red patch keeps a red mix: {red:?}"
    );
    let bar = at(120, 56);
    let disc = at(80, 60);
    assert!(
        oklab::from_srgb(bar)[0] + 0.2 < oklab::from_srgb(disc)[0],
        "the thin dark bar stays dark: {bar:?} on {disc:?}"
    );
}

#[test]
fn test_no_halo_ring_on_the_soft_rim() {
    // across the soft rim (x from 110 to 120 on the middle row) at most one border: no ring
    let p = view(&scene(), 0.5, 8).unwrap();
    let row: Vec<&[u8]> = (110..122)
        .map(|x| &p.picture.data[3 * (60 * 160 + x)..3 * (60 * 160 + x) + 3])
        .collect();
    let steps = row.windows(2).filter(|w| w[0] != w[1]).count();
    assert!(steps <= 1, "a halo ring on the rim: {steps} steps");
}

#[test]
fn test_detail_moves_the_count() {
    let img = scene();
    let few = view(&img, 0.0, 12).unwrap().anchors.len();
    let many = view(&img, 1.0, 12).unwrap().anchors.len();
    assert!(few <= many, "{few} at detail 0, {many} at 1");
}

#[test]
fn test_same_input_same_bytes() {
    let img = scene();
    assert_eq!(view(&img, 0.5, 12).unwrap(), view(&img, 0.5, 12).unwrap());
}

#[test]
fn test_bad_numbers_are_bad_input() {
    let img = scene();
    assert!(view(&img, 1.5, 12).is_err());
    assert!(view(&img, 0.5, 3).is_err());
    assert!(view(&img, 0.5, 25).is_err());
}

#[test]
fn test_tiny_pictures_do_not_panic() {
    for (w, h) in [(1, 1), (2, 1), (1, 7), (3, 3), (9, 2)] {
        let img = Rgb::from_vec(
            w,
            h,
            3,
            (0..w * h * 3).map(|i| (i * 37 % 256) as u8).collect(),
        );
        let p = view(&img, 0.5, 4).unwrap();
        assert_eq!(p.picture.data.len(), w * h * 3);
        assert!(!p.anchors.is_empty());
    }
}

#[test]
fn test_borders_keep_a_full_tiling() {
    // two labels split by a staircase: the smoothed labels use only those two and fill all
    let (w, h) = (40usize, 30usize);
    let labels: Vec<u32> = (0..w * h)
        .map(|i| u32::from((i % w) > (i / w) + 5))
        .collect();
    let out = borders::smooth(&labels, w, h, 1.0);
    assert_eq!(out.len(), w * h);
    assert!(out.iter().all(|&l| l < 2));
}
