//! The borders of the Shapes view, simplified as shared lines. Each border between two shapes is
//! traced once, as a line on the pixel corners from one meeting point of three shapes (or the
//! picture edge) to the next. The line is simplified (Douglas-Peucker), its sharp turns stay as
//! corners, and the rest is rounded (Chaikin). Both shapes use the same line, so the new borders
//! leave no gap and no overlap. The pixels are filled again row by row from the lines.

use super::NONE;

/// The Douglas-Peucker tolerance in px at a long side of 1024: a pixel staircase becomes a
/// straight line.
const TOL_PX: f32 = 1.0;
/// A turn whose two segments meet with a cosine below this (about 60 degrees or sharper) is a
/// corner and stays sharp.
const CORNER_COS: f32 = 0.5;
/// Rounds of Chaikin corner cutting between the corners.
const CHAIKIN: usize = 2;

/// A point on the pixel corner grid (x right, y down; pixel (x, y) is the square from (x, y) to
/// (x + 1, y + 1)).
type Pt = (f32, f32);

/// One traced border: its points, and the label on the left (`pos`, the side where the cross
/// product of the direction and the point is positive) and on the other side (`neg`).
struct Line {
    pts: Vec<Pt>,
    pos: u32,
    neg: u32,
}

/// The labels with their borders simplified. `scale` is the long side over 1024.
pub(super) fn smooth(labels: &[u32], w: usize, h: usize, scale: f32) -> Vec<u32> {
    let tol = TOL_PX * scale;
    let lines: Vec<Line> = trace(labels, w, h)
        .into_iter()
        .map(|l| Line {
            pts: shape_line(&l.pts, tol),
            ..l
        })
        .collect();
    fill(labels, w, h, &lines)
}

/// The boundary edges of the label grid and how to walk them.
struct Grid<'a> {
    labels: &'a [u32],
    w: usize,
    h: usize,
}

impl Grid<'_> {
    /// The label of pixel (x, y), `NONE` outside the picture.
    fn at(&self, x: isize, y: isize) -> u32 {
        if x < 0 || y < 0 || x >= self.w as isize || y >= self.h as isize {
            NONE
        } else {
            self.labels[y as usize * self.w + x as usize]
        }
    }

    /// The id of the horizontal edge from corner (x, y) to (x + 1, y).
    fn h_id(&self, x: usize, y: usize) -> usize {
        y * self.w + x
    }

    /// The id of the vertical edge from corner (x, y) to (x, y + 1).
    fn v_id(&self, x: usize, y: usize) -> usize {
        self.w * (self.h + 1) + y * (self.w + 1) + x
    }

    /// How many edges there are.
    fn edges(&self) -> usize {
        self.w * (self.h + 1) + (self.w + 1) * self.h
    }

    /// Whether edge `e` lies between two different labels inside the picture.
    fn is_border(&self, e: usize) -> bool {
        let (a, b) = self.sides(e);
        a != b && a != NONE && b != NONE
    }

    /// The two ends of edge `e`.
    fn ends(&self, e: usize) -> ((usize, usize), (usize, usize)) {
        let hn = self.w * (self.h + 1);
        if e < hn {
            let (x, y) = (e % self.w, e / self.w);
            ((x, y), (x + 1, y))
        } else {
            let k = e - hn;
            let (x, y) = (k % (self.w + 1), k / (self.w + 1));
            ((x, y), (x, y + 1))
        }
    }

    /// The labels on the (pos, neg) sides of edge `e` walked from its first end to its second:
    /// for a horizontal edge the pixel below, then above; for a vertical one the pixel to the
    /// left, then to the right.
    fn sides(&self, e: usize) -> (u32, u32) {
        let hn = self.w * (self.h + 1);
        if e < hn {
            let (x, y) = ((e % self.w) as isize, (e / self.w) as isize);
            (self.at(x, y), self.at(x, y - 1))
        } else {
            let k = e - hn;
            let (x, y) = ((k % (self.w + 1)) as isize, (k / (self.w + 1)) as isize);
            (self.at(x - 1, y), self.at(x, y))
        }
    }

    /// The border edges that meet at corner (x, y), at most 4.
    fn around(&self, x: usize, y: usize) -> Vec<usize> {
        let mut out = Vec::with_capacity(4);
        if x > 0 {
            out.push(self.h_id(x - 1, y));
        }
        if x < self.w {
            out.push(self.h_id(x, y));
        }
        if y > 0 {
            out.push(self.v_id(x, y - 1));
        }
        if y < self.h {
            out.push(self.v_id(x, y));
        }
        out.retain(|&e| self.is_border(e));
        out
    }

    /// Whether a line must stop at corner (x, y): on the picture edge, or where other than two
    /// border edges meet (three or four shapes, or a checkerboard).
    fn is_stop(&self, x: usize, y: usize) -> bool {
        x == 0 || y == 0 || x == self.w || y == self.h || self.around(x, y).len() != 2
    }
}

/// Every border as a line from stop to stop. A closed border with no stop (a shape inside one
/// other shape) is a loop that starts and ends at its first corner.
fn trace(labels: &[u32], w: usize, h: usize) -> Vec<Line> {
    let g = Grid { labels, w, h };
    let mut used = vec![false; g.edges()];
    let mut lines = Vec::new();
    let walk = |start: (usize, usize), first: usize, used: &mut Vec<bool>| {
        let (a, b) = g.ends(first);
        let forward = a == start;
        let (pos, neg) = if forward {
            g.sides(first)
        } else {
            let (p, n) = g.sides(first);
            (n, p)
        };
        let mut pts = vec![(start.0 as f32, start.1 as f32)];
        let (mut cur, mut e) = (if forward { b } else { a }, first);
        loop {
            used[e] = true;
            pts.push((cur.0 as f32, cur.1 as f32));
            if cur == start || g.is_stop(cur.0, cur.1) {
                break;
            }
            let Some(&next) = g.around(cur.0, cur.1).iter().find(|&&x| x != e) else {
                break;
            };
            if used[next] {
                break;
            }
            let (p, q) = g.ends(next);
            cur = if p == cur { q } else { p };
            e = next;
        }
        Line { pts, pos, neg }
    };
    for y in 0..=h {
        for x in 0..=w {
            if !g.is_stop(x, y) {
                continue;
            }
            for e in g.around(x, y) {
                if !used[e] {
                    lines.push(walk((x, y), e, &mut used));
                }
            }
        }
    }
    for e in 0..g.edges() {
        if g.is_border(e) && !used[e] {
            let start = g.ends(e).0;
            lines.push(walk(start, e, &mut used));
        }
    }
    lines
}

/// The simplified line: Douglas-Peucker with the ends kept, then rounded between its corners. A
/// loop (same first and last point) is split in two halves first, so it keeps two fixed points.
fn shape_line(pts: &[Pt], tol: f32) -> Vec<Pt> {
    if pts.len() > 3 && pts[0] == pts[pts.len() - 1] {
        let mid = pts.len() / 2;
        let mut a = shape_line(&pts[..=mid], tol);
        let b = shape_line(&pts[mid..], tol);
        a.pop();
        a.extend(b);
        return a;
    }
    let kept = douglas_peucker(pts, tol);
    let mut out = vec![kept[0]];
    let mut piece = vec![kept[0]];
    for i in 1..kept.len() {
        piece.push(kept[i]);
        let corner = i + 1 < kept.len() && is_corner(kept[i - 1], kept[i], kept[i + 1]);
        if corner || i + 1 == kept.len() {
            let round = chaikin(&piece, CHAIKIN);
            out.extend_from_slice(&round[1..]);
            piece = vec![kept[i]];
        }
    }
    out
}

/// Whether the turn at `b` from `a` to `c` is sharp enough to be a corner.
fn is_corner(a: Pt, b: Pt, c: Pt) -> bool {
    let (ux, uy) = (b.0 - a.0, b.1 - a.1);
    let (vx, vy) = (c.0 - b.0, c.1 - b.1);
    let n = (libm::hypotf(ux, uy) * libm::hypotf(vx, vy)).max(1e-9);
    (ux * vx + uy * vy) / n < CORNER_COS
}

/// Chaikin corner cutting, `rounds` times, with both ends kept.
fn chaikin(pts: &[Pt], rounds: usize) -> Vec<Pt> {
    let mut cur = pts.to_vec();
    for _ in 0..rounds {
        if cur.len() < 3 {
            break;
        }
        let n = cur.len();
        let mut next = Vec::with_capacity(2 * n);
        next.push(cur[0]);
        for i in 0..n - 1 {
            let (p, q) = (cur[i], cur[i + 1]);
            if i > 0 {
                next.push((0.75 * p.0 + 0.25 * q.0, 0.75 * p.1 + 0.25 * q.1));
            }
            if i + 2 < n {
                next.push((0.25 * p.0 + 0.75 * q.0, 0.25 * p.1 + 0.75 * q.1));
            }
        }
        next.push(cur[n - 1]);
        cur = next;
    }
    cur
}

/// The points of `pts` that Douglas-Peucker keeps at tolerance `tol`, the ends always.
fn douglas_peucker(pts: &[Pt], tol: f32) -> Vec<Pt> {
    let n = pts.len();
    if n < 3 {
        return pts.to_vec();
    }
    let mut keep = vec![false; n];
    keep[0] = true;
    keep[n - 1] = true;
    let mut stack = vec![(0usize, n - 1)];
    while let Some((a, b)) = stack.pop() {
        if b <= a + 1 {
            continue;
        }
        let (p, q) = (pts[a], pts[b]);
        let (dx, dy) = (q.0 - p.0, q.1 - p.1);
        let len = libm::hypotf(dx, dy);
        let mut best = (0f32, a);
        for (i, &r) in pts.iter().enumerate().take(b).skip(a + 1) {
            let d = if len > 0.0 {
                ((r.0 - p.0) * dy - (r.1 - p.1) * dx).abs() / len
            } else {
                libm::hypotf(r.0 - p.0, r.1 - p.1)
            };
            if d > best.0 {
                best = (d, i);
            }
        }
        if best.0 > tol {
            keep[best.1] = true;
            stack.push((a, best.1));
            stack.push((best.1, b));
        }
    }
    pts.iter()
        .zip(&keep)
        .filter(|&(_, &k)| k)
        .map(|(&p, _)| p)
        .collect()
}

/// One place where a line crosses the middle of a pixel row: the x, the label to its west and
/// the label to its east.
type Cross = (f32, u32, u32);

/// The labels filled again from the lines. Each row is walked from the left edge; at each line
/// it crosses the label becomes the label east of that line. A crossing whose west label is not
/// the label so far (two lines crossed after the simplification) leaves the pixels after it as
/// they were, up to the next crossing that agrees.
fn fill(labels: &[u32], w: usize, h: usize, lines: &[Line]) -> Vec<u32> {
    let mut rows: Vec<Vec<Cross>> = vec![Vec::new(); h];
    for l in lines {
        for s in l.pts.windows(2) {
            let (p, q) = (s[0], s[1]);
            if p.1.total_cmp(&q.1).is_eq() {
                continue;
            }
            // going up (y falls), the left side `pos` is to the east
            let (west, east) = if q.1 < p.1 {
                (l.neg, l.pos)
            } else {
                (l.pos, l.neg)
            };
            let (lo, hi) = (p.1.min(q.1), p.1.max(q.1));
            let y0 = ((lo - 0.5).ceil().max(0.0)) as usize;
            let y1 = ((hi - 0.5).ceil().max(0.0) as usize).min(h);
            for (y, row) in rows.iter_mut().enumerate().take(y1).skip(y0) {
                let yc = y as f32 + 0.5;
                if (p.1 <= yc) != (q.1 <= yc) {
                    let x = p.0 + (yc - p.1) * (q.0 - p.0) / (q.1 - p.1);
                    row.push((x, west, east));
                }
            }
        }
    }
    let mut out = labels.to_vec();
    for (y, row) in rows.iter_mut().enumerate() {
        row.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.cmp(&b.1)).then(a.2.cmp(&b.2)));
        let mut state = labels[y * w];
        let (mut ok, mut k) = (true, 0);
        for x in 0..w {
            let xc = x as f32 + 0.5;
            while k < row.len() && row[k].0 < xc {
                ok = row[k].1 == state;
                state = row[k].2;
                k += 1;
            }
            if ok {
                out[y * w + x] = state;
            }
        }
    }
    out
}
