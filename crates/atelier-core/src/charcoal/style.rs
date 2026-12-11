//! Every knob of the drawing and the four styles. The reflectance numbers are starting guesses;
//! calibrate them against scanned swatches of real paper and charcoal. Lengths in px are for a
//! picture of 1000 px on the long side and scale with it.

/// The most styles (0 vine, 1 compressed, 2 eraser, 3 toned).
pub(crate) const STYLES: u32 = 4;

/// What the pipeline needs to draw one style.
pub(super) struct Params {
    /// Tone levels of the soft value simplification, and how much of them is mixed in.
    pub steps: f32,
    pub posterize: f32,
    /// Boost of the local detail on top of the base.
    pub local_contrast: f32,
    /// Reflectance of the bare paper and of the thickest charcoal (linear, 0 to 1).
    pub paper: f32,
    pub charcoal: f32,
    /// The tone above which the paper stays bare (1: the whole range is charcoal).
    pub tone_mid: f32,
    pub kuwahara: f32,
    pub kuwahara_q: f32,
    pub edge: f32,
    pub edge_sigma: f32,
    pub edge_gain: f32,
    pub edge_eps: f32,
    pub edge_flow: f32,
    pub smudge: f32,
    pub smudge_sigma: f32,
    /// How rough the paper is, 0 (smooth) to 1.
    pub tooth: f32,
    /// How much the midtones follow the strokes, and the stroke length in px.
    pub stroke: f32,
    pub stroke_len: f32,
    /// Loose pigment: a soft blur mixed over the ink.
    pub dust: f32,
    /// Slow pressure changes of the hand.
    pub wobble: f32,
    /// Subtractive drawing: the ground ink (0: off), the ghost left after erasing and how much
    /// ground stays in the mids.
    pub ground: f32,
    pub ghost: f32,
    pub ground_keep: f32,
    /// White chalk on the lights (0: off). Needs `tone_mid` below 1.
    pub chalk: f32,
    pub paper_tint: [f32; 3],
    pub ink_tint: [f32; 3],
}

/// The style `id` (0 vine, 1 compressed, 2 eraser, 3 toned), its Grain, Edges and Smudge scaled
/// by the knobs (0 to 1). A knob at 0.5 is the style as it is, 0 turns the part off and 1 doubles
/// it (it stops at the most the part can do).
pub(super) fn params(id: u8, grain: f32, edges: f32, smudge: f32) -> Params {
    let mut p = Params {
        steps: 7.0,
        posterize: 0.5,
        local_contrast: 0.6,
        paper: 0.88,
        charcoal: 0.12,
        tone_mid: 1.0,
        kuwahara: 4.0,
        kuwahara_q: 8.0,
        edge: 0.6,
        edge_sigma: 0.8,
        edge_gain: 8.0,
        edge_eps: 0.08,
        edge_flow: 0.7,
        smudge: 0.5,
        smudge_sigma: 5.0,
        tooth: 0.75,
        stroke: 0.7,
        stroke_len: 10.0,
        dust: 0.2,
        wobble: 0.08,
        ground: 0.0,
        ghost: 0.06,
        ground_keep: 0.7,
        chalk: 0.0,
        paper_tint: [1.0, 0.965, 0.90],
        ink_tint: [1.0, 0.94, 0.86],
    };
    match id {
        1 => {
            p.charcoal = 0.04;
            p.edge = 0.8;
            p.smudge = 0.35;
            p.dust = 0.1;
            p.local_contrast = 0.8;
        }
        2 => {
            p.charcoal = 0.06;
            p.ground = 0.62;
            p.ground_keep = 0.85;
            p.smudge = 0.7;
            p.edge = 0.45;
            p.steps = 6.0;
        }
        3 => {
            p.paper = 0.45;
            p.charcoal = 0.05;
            p.tone_mid = 0.6;
            p.chalk = 0.9;
            p.paper_tint = [1.0, 0.90, 0.78];
        }
        _ => {}
    }
    let scale = |own: f32, knob: f32| (own * 2.0 * knob).min(1.0);
    p.tooth = scale(p.tooth, grain);
    p.edge = scale(p.edge, edges);
    p.smudge = scale(p.smudge, smudge);
    p
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_the_middle_knob_is_the_style_and_the_ends_turn_it_off_or_double_it() {
        let own = params(0, 0.5, 0.5, 0.5);
        assert_eq!((own.tooth, own.edge, own.smudge), (0.75, 0.6, 0.5));
        let off = params(0, 0.0, 0.0, 0.0);
        assert_eq!((off.tooth, off.edge, off.smudge), (0.0, 0.0, 0.0));
        let top = params(1, 1.0, 1.0, 1.0);
        assert_eq!((top.tooth, top.edge, top.smudge), (1.0, 1.0, 0.7));
    }

    #[test]
    fn test_every_style_keeps_the_charcoal_below_the_paper() {
        for id in 0..STYLES as u8 {
            let p = params(id, 0.5, 0.5, 0.5);
            assert!(
                0.0 < p.charcoal && p.charcoal < p.paper && p.paper <= 1.0,
                "{id}"
            );
            assert!(p.tone_mid > 0.0 && p.tone_mid <= 1.0, "{id}");
        }
    }
}
