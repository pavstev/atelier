//! Charcoal: the deposit, the tone range, repeatability and the odd pictures.

use super::style::params;
use super::*;
use crate::srgb::linear_luma;

/// A ramp from black to white with a dark disc and some color.
fn photo(w: usize, h: usize) -> Rgb {
    let mut data = Vec::with_capacity(w * h * 3);
    for y in 0..h {
        for x in 0..w {
            let v = (x * 255 / w.max(2).saturating_sub(1)) as u8;
            let (dx, dy) = (x as f32 - w as f32 / 2.0, y as f32 - h as f32 / 2.0);
            let px = if dx * dx + dy * dy < (w * w) as f32 / 40.0 {
                [20, 10, 10]
            } else if y * 4 > h * 3 {
                [v, 40, 200 - v / 2]
            } else {
                [v, v, v]
            };
            data.extend_from_slice(&px);
        }
    }
    Rgb::from_vec(w, h, 3, data)
}

#[test]
fn test_deposit_keeps_the_mean_tone() {
    // with the paper height spread evenly over 0 to 1, the mean of the deposit is the wanted ink
    let n = 1000;
    for a in [0.0f32, 0.1, 0.25, 0.5, 0.75, 0.9, 1.0] {
        let mean = (0..n)
            .map(|i| deposit(a, (i as f32 + 0.5) / n as f32))
            .sum::<f32>()
            / n as f32;
        assert!((mean - a).abs() < 0.01, "a={a}: mean {mean}");
    }
}

#[test]
fn test_light_ink_sits_on_peaks_only() {
    assert_eq!(deposit(0.2, 0.0), 0.0);
    assert!(deposit(0.2, 1.0) > 0.3);
    assert!(deposit(0.8, 0.0) > 0.5);
}

#[test]
fn test_the_tones_stay_between_the_paper_and_the_charcoal() {
    // the styles without chalk: no pixel is lighter than the paper or darker than the charcoal
    let w = photo(96, 80);
    for style in 0..3u8 {
        let p = params(style, 0.5, 0.5, 0.5);
        let out = view(&w, style, 0.5, 0.5, 0.5).unwrap();
        assert_eq!((out.width, out.height), (96, 80));
        let (lo, hi) = out
            .data
            .chunks_exact(3)
            .map(linear_luma)
            .fold((1.0f32, 0.0f32), |(a, b), v| (a.min(v), b.max(v)));
        assert!(lo >= p.charcoal - 0.01, "style {style}: darkest {lo}");
        assert!(hi <= p.paper + 0.01, "style {style}: lightest {hi}");
        assert!(hi > 0.5 && lo < 0.5, "style {style} uses light and dark");
    }
}

#[test]
fn test_it_draws_the_same_twice_and_every_style_differs() {
    let w = photo(64, 48);
    let pics: Vec<Rgb> = (0..4)
        .map(|s| view(&w, s, 0.5, 0.5, 0.5).unwrap())
        .collect();
    assert_eq!(pics[1], view(&w, 1, 0.5, 0.5, 0.5).unwrap());
    for i in 0..4 {
        for j in i + 1..4 {
            assert_ne!(pics[i], pics[j], "{i} and {j}");
        }
    }
}

#[test]
fn test_the_knobs_change_the_picture() {
    let w = photo(64, 48);
    let base = view(&w, 0, 0.5, 0.5, 0.5).unwrap();
    for knobs in [(0.0, 0.5, 0.5), (0.5, 0.0, 0.5), (0.5, 0.5, 0.0)] {
        assert_ne!(
            base,
            view(&w, 0, knobs.0, knobs.1, knobs.2).unwrap(),
            "{knobs:?}"
        );
    }
}

#[test]
fn test_odd_pictures_and_bad_numbers() {
    for (w, h) in [(1, 1), (1, 9), (9, 1), (2, 3), (17, 5)] {
        for style in 0..4u8 {
            let out = view(&photo(w, h), style, 0.5, 0.5, 0.5).unwrap();
            assert_eq!((out.width, out.height, out.data.len()), (w, h, w * h * 3));
        }
    }
    let p = photo(8, 8);
    assert!(view(&p, 4, 0.5, 0.5, 0.5).is_err());
    assert!(view(&p, 0, 1.01, 0.5, 0.5).is_err());
    assert!(view(&p, 0, 0.5, f32::NAN, 0.5).is_err());
    assert!(view(&p, 0, 0.5, 0.5, -0.1).is_err());
}
