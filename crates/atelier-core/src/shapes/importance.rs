//! The importance map of the Shapes view: where the eye goes, so the subject keeps smaller
//! shapes and the ground gets bigger ones. It is spectral residual saliency (Hou and Zhang, CVPR
//! 2007) on a 64 px thumbnail of the lightness, blended with a soft weight on the middle of the
//! picture and a skin hint (the hue and lightness of skin, for a portrait). No model file. The
//! map runs from `IMP_MIN` (the ground) to 1 (the subject).

use crate::filters::box_mean;
use crate::oklab::Ok3;

/// The thumbnail size, a power of two for the FFT.
const N: usize = 64;
/// The importance of the least important place.
const IMP_MIN: f32 = 0.3;
/// The share of the middle weight in the blend...
const CENTER_SHARE: f32 = 0.25;
/// ...and of the skin hint; the saliency takes the rest.
const SKIN_SHARE: f32 = 0.3;
/// The skin hue in `OKLab` (the angle of a and b, in radians, about 55 degrees) and its spread.
const SKIN_HUE: (f32, f32) = (0.96, 0.45);
/// The chroma of skin, from to (`OKLab`), and its lightness, from to.
const SKIN_CHROMA: (f32, f32) = (0.02, 0.16);
const SKIN_L: (f32, f32) = (0.4, 0.92);
/// The blend is raised to this power, so the ground falls further below the subject.
const CONTRAST: f32 = 1.5;
/// The spread of the middle weight, in parts of the picture side.
const CENTER_SIGMA: f32 = 0.35;
/// Passes and radius of the box blur of the saliency on the thumbnail.
const BLUR: (usize, usize) = (3, 2);

/// The importance of every pixel of a `w` by `h` picture in `OKLab`.
pub(super) fn map(lab: &[Ok3], w: usize, h: usize) -> Vec<f32> {
    let thumb = thumbnail(lab, w, h);
    let mut sal = spectral_residual(&thumb.iter().map(|c| c[0]).collect::<Vec<_>>());
    for _ in 0..BLUR.0 {
        sal = box_mean(&sal, N, N, BLUR.1);
    }
    let top = sal.iter().copied().fold(0f32, f32::max).max(1e-12);
    let mut skin: Vec<f32> = thumb.iter().map(|&c| skin_hint(c)).collect();
    for _ in 0..BLUR.0 {
        skin = box_mean(&skin, N, N, BLUR.1);
    }
    let mut t: Vec<f32> = (0..N * N)
        .map(|i| {
            let (u, v) = (i % N, i / N);
            let du = (u as f32 + 0.5) / N as f32 - 0.5;
            let dv = (v as f32 + 0.5) / N as f32 - 0.5;
            let c = libm::expf(-(du * du + dv * dv) / (2.0 * CENTER_SIGMA * CENTER_SIGMA));
            (1.0 - CENTER_SHARE - SKIN_SHARE) * sal[i] / top
                + CENTER_SHARE * c
                + SKIN_SHARE * skin[i]
        })
        .collect();
    let most = t.iter().copied().fold(0f32, f32::max).max(1e-12);
    for v in &mut t {
        *v = IMP_MIN + (1.0 - IMP_MIN) * libm::powf(*v / most, CONTRAST);
    }
    upscale(&t, w, h)
}

/// How much an `OKLab` color looks like skin, 0 to 1: its hue near `SKIN_HUE`, its chroma and
/// its lightness within the skin ranges.
fn skin_hint(c: Ok3) -> f32 {
    let chroma = libm::hypotf(c[1], c[2]);
    if !(SKIN_CHROMA.0..=SKIN_CHROMA.1).contains(&chroma) || !(SKIN_L.0..=SKIN_L.1).contains(&c[0])
    {
        return 0.0;
    }
    let d = (libm::atan2f(c[2], c[1]) - SKIN_HUE.0) / SKIN_HUE.1;
    libm::expf(-0.5 * d * d)
}

/// The mean `OKLab` color over each of the N by N cells of the picture.
fn thumbnail(lab: &[Ok3], w: usize, h: usize) -> Vec<Ok3> {
    let mut out = vec![[0f32; 3]; N * N];
    for v in 0..N {
        let y0 = (v * h / N).min(h - 1);
        let y1 = ((v + 1) * h / N).max(y0 + 1).min(h);
        for u in 0..N {
            let x0 = (u * w / N).min(w - 1);
            let x1 = ((u + 1) * w / N).max(x0 + 1).min(w);
            let mut s = [0f64; 3];
            for y in y0..y1 {
                for x in x0..x1 {
                    for (t, &c) in s.iter_mut().zip(&lab[y * w + x]) {
                        *t += f64::from(c);
                    }
                }
            }
            let n = ((y1 - y0) * (x1 - x0)) as f64;
            out[v * N + u] = s.map(|t| (t / n) as f32);
        }
    }
    out
}

/// The spectral residual saliency of an N by N picture: the log amplitude spectrum minus its local
/// mean, back with the phase, squared.
fn spectral_residual(img: &[f32]) -> Vec<f32> {
    let mut re = img.to_vec();
    let mut im = vec![0f32; N * N];
    fft2(&mut re, &mut im, false);
    let amp: Vec<f32> = re
        .iter()
        .zip(&im)
        .map(|(&a, &b)| libm::hypotf(a, b))
        .collect();
    let log: Vec<f32> = amp.iter().map(|&a| libm::logf(a + 1e-6)).collect();
    let avg = box_mean(&log, N, N, 1);
    for i in 0..N * N {
        let mag = libm::expf(log[i] - avg[i]);
        if amp[i] > 0.0 {
            re[i] *= mag / amp[i];
            im[i] *= mag / amp[i];
        } else {
            re[i] = mag;
            im[i] = 0.0;
        }
    }
    fft2(&mut re, &mut im, true);
    re.iter().zip(&im).map(|(&a, &b)| a * a + b * b).collect()
}

/// A 2D FFT of an N by N complex picture in place, on the rows then on the columns. `inverse`
/// runs it backward and divides by N squared.
fn fft2(re: &mut [f32], im: &mut [f32], inverse: bool) {
    let mut lr = vec![0f32; N];
    let mut li = vec![0f32; N];
    for pass in 0..2 {
        for o in 0..N {
            let at = |k: usize| if pass == 0 { o * N + k } else { k * N + o };
            for k in 0..N {
                lr[k] = re[at(k)];
                li[k] = im[at(k)];
            }
            fft(&mut lr, &mut li, inverse);
            for k in 0..N {
                re[at(k)] = lr[k];
                im[at(k)] = li[k];
            }
        }
    }
    if inverse {
        let s = 1.0 / (N * N) as f32;
        for (a, b) in re.iter_mut().zip(im.iter_mut()) {
            *a *= s;
            *b *= s;
        }
    }
}

/// An iterative radix-2 FFT of length N in place, without the 1 / N of the inverse.
fn fft(re: &mut [f32], im: &mut [f32], inverse: bool) {
    let n = re.len();
    let mut j = 0;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 {
            j ^= bit;
            bit >>= 1;
        }
        j |= bit;
        if i < j {
            re.swap(i, j);
            im.swap(i, j);
        }
    }
    let sign = if inverse { 1.0 } else { -1.0 };
    let mut len = 2;
    while len <= n {
        let ang = sign * 2.0 * std::f32::consts::PI / len as f32;
        for s in (0..n).step_by(len) {
            for k in 0..len / 2 {
                let (wr, wi) = (libm::cosf(ang * k as f32), libm::sinf(ang * k as f32));
                let (a, b) = (s + k, s + k + len / 2);
                let (xr, xi) = (re[b] * wr - im[b] * wi, re[b] * wi + im[b] * wr);
                re[b] = re[a] - xr;
                im[b] = im[a] - xi;
                re[a] += xr;
                im[a] += xi;
            }
        }
        len <<= 1;
    }
}

/// The N by N map stretched to `w` by `h` with bilinear steps.
fn upscale(t: &[f32], w: usize, h: usize) -> Vec<f32> {
    let coord = |p: usize, size: usize| -> (usize, usize, f32) {
        let f = ((p as f32 + 0.5) * N as f32 / size as f32 - 0.5).clamp(0.0, (N - 1) as f32);
        let i = f.floor() as usize;
        (i, (i + 1).min(N - 1), f - i as f32)
    };
    let mut out = vec![0f32; w * h];
    for y in 0..h {
        let (y0, y1, fy) = coord(y, h);
        for x in 0..w {
            let (x0, x1, fx) = coord(x, w);
            let top = t[y0 * N + x0] * (1.0 - fx) + t[y0 * N + x1] * fx;
            let bot = t[y1 * N + x0] * (1.0 - fx) + t[y1 * N + x1] * fx;
            out[y * w + x] = top * (1.0 - fy) + bot * fy;
        }
    }
    out
}
