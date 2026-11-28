//! The Grid line: white with a thin dark edge, the same on any photo.

use atelier_core::img::Rgb;
use atelier_core::render::grid_layer;

#[test]
fn test_grid_line_is_white_with_a_dark_edge_on_any_photo() {
    // a dark left half and a light right half: the line looks the same on both. At a long side
    // of 1024 the line is 1 px wide and fully strong.
    let mut w = Rgb::filled(1024, 768, &[20, 20, 20]);
    for (i, p) in w.data.chunks_exact_mut(3).enumerate() {
        if i % 1024 >= 512 {
            p.copy_from_slice(&[235; 3]);
        }
    }
    // 8 squares of 128 px: the horizontal line is at y 128
    let l = grid_layer(&w, 8000).unwrap();
    let at = |x: usize, y: usize| &l.rgba[(y * w.width + x) * 4..][..4];
    for x in [200, 800] {
        assert_eq!(at(x, 128), [255, 255, 255, 230], "white line at {x}");
        assert_eq!(at(x, 127), [0, 0, 0, 115], "dark edge above at {x}");
        assert_eq!(at(x, 129), [0, 0, 0, 115], "dark edge below at {x}");
        assert_eq!(at(x, 120)[3], 0, "clear off the line");
    }
}
