import type {ArrowPath, GridPoint} from '../models/types';
import {DIR_VECTORS} from '../models/types';
import type {ArrowHeadSize} from '../../utils/layout';
import {arrowHeadSizeFor, strokeWidthFor} from '../../utils/layout';

/**
 * Path and arrowhead geometry in board dp. Pure functions, memoised by the renderer
 * per (arrow, cellSize) — nothing here touches React or Reanimated, so the same code
 * serves the board, the hint pulse and the contact-sheet renderer in tools/.
 */

interface Point {
  x: number;
  y: number;
}

/** Everything a renderer needs to draw an arrow: two paths and the width between them. */
export interface ArrowStrokes {
  /** Polyline through cell centres, stopping short of the head for the triangle. */
  body: string;
  /** Filled triangle at the head, aligned to `direction`. */
  head: string;
  strokeWidth: number;
  headSize: ArrowHeadSize;
}

export interface ArrowGeometry extends ArrowStrokes {
  /** Head cell centre, used to centre a hint's auto-pan (§3.4). */
  headCentre: Point;
  /** Board-space bounds, used by the off-screen blocker chevron (§9.3). */
  bounds: {minX: number; minY: number; maxX: number; maxY: number};
}

const centreOf = (cell: GridPoint, cellSize: number): Point => ({
  x: (cell.x + 0.5) * cellSize,
  y: (cell.y + 0.5) * cellSize,
});

const distanceBetween = (a: Point, b: Point): number => {
  'worklet';
  return Math.hypot(b.x - a.x, b.y - a.y);
};

/**
 * A single-cell arrow has no run between cell centres to draw, and a bare triangle
 * floating in a cell does not read as an arrow — it reads as a caret. It gets a stub
 * of body behind the head instead, as a fraction of a cell, so the whole board speaks
 * one visual language: a line with a small head on it.
 */
export const SINGLE_CELL_STUB = 0.34;

/**
 * The centreline an arrow is drawn along, tail first.
 *
 * For a real path this is just the cell centres. For a single cell it is a stub
 * reaching back from the centre against the direction of travel — which is what makes
 * the stub travel with the arrow rather than being tacked on at draw time, since the
 * exit slides along this same polyline.
 */
export function bodyPolyline(arrow: ArrowPath, cellSize: number): Point[] {
  const centres = arrow.cells.map(cell => centreOf(cell, cellSize));
  if (centres.length > 1) {
    // Preserve every turn while dropping intermediate points on straight runs.
    return centres.filter((p, i) => {
      if (i === 0 || i === centres.length - 1) {
        return true;
      }
      const a = centres[i - 1];
      const b = centres[i + 1];
      return (p.x === a.x) !== (p.x === b.x);
    });
  }
  const step = DIR_VECTORS[arrow.direction];
  const only = centres[0];
  const stub = cellSize * SINGLE_CELL_STUB;
  return [{x: only.x - step.x * stub, y: only.y - step.y * stub}, only];
}

/**
 * How the head straddles its cell centre: `HEAD_AHEAD` of its length past the centre
 * and the rest behind it. Measured off the reference, where a 37px head on a 63px
 * cell puts its tip 17px past the centre and its base 20px behind — so the triangle
 * is centred slightly *short* of the cell it occupies rather than overhanging it,
 * which is what keeps a head from crowding whatever sits in the next cell along.
 */
const HEAD_AHEAD = 0.46;
const HEAD_BEHIND = 1 - HEAD_AHEAD;

function headTriangle(
  nose: Point,
  step: GridPoint,
  headSize: ArrowHeadSize,
): string {
  'worklet';
  const tip = {
    x: nose.x + step.x * headSize.length * HEAD_AHEAD,
    y: nose.y + step.y * headSize.length * HEAD_AHEAD,
  };
  const base = {
    x: nose.x - step.x * headSize.length * HEAD_BEHIND,
    y: nose.y - step.y * headSize.length * HEAD_BEHIND,
  };
  const perp = {x: -step.y, y: step.x};
  const w = headSize.halfWidth;
  return (
    `M ${tip.x.toFixed(2)} ${tip.y.toFixed(2)} ` +
    `L ${(base.x + perp.x * w).toFixed(2)} ${(base.y + perp.y * w).toFixed(
      2,
    )} ` +
    `L ${(base.x - perp.x * w).toFixed(2)} ${(base.y - perp.y * w).toFixed(
      2,
    )} Z`
  );
}

/**
 * The body as an SVG path, with its last point pulled back inside the triangle's
 * base. A round cap then fills the join invisibly at any stroke width, so the line and
 * the head read as one object rather than as a stick with a blob on the end.
 */
function bodyPath(points: Point[], headSize: ArrowHeadSize): string {
  'worklet';
  if (points.length < 2) {
    return '';
  }
  const drawn = points;
  const last = drawn[drawn.length - 1];
  const previous = drawn[drawn.length - 2];
  const dx = last.x - previous.x;
  const dy = last.y - previous.y;
  const length = Math.hypot(dx, dy) || 1;
  const shortenBy = Math.min(length * 0.45, headSize.length * HEAD_BEHIND);
  const endX = last.x - (dx / length) * shortenBy;
  const endY = last.y - (dy / length) * shortenBy;
  let d = 'M ' + drawn[0].x.toFixed(2) + ' ' + drawn[0].y.toFixed(2);
  // A short quadratic corner rolls out continuously as the tail reaches it.
  for (let i = 1; i < drawn.length - 1; i++) {
    const a = drawn[i - 1], c = drawn[i], b = drawn[i + 1];
    if ((a.x === c.x) === (b.x === c.x)) {
      continue;
    }
    const r = Math.min(headSize.length * 0.32, distanceBetween(c, a) * 0.45, distanceBetween(c, b) * 0.4);
    d += ' L ' + (c.x + Math.sign(a.x - c.x) * r).toFixed(2) + ' ' +
      (c.y + Math.sign(a.y - c.y) * r).toFixed(2) +
      ' Q ' + c.x.toFixed(2) + ' ' + c.y.toFixed(2) + ' ' +
      (c.x + Math.sign(b.x - c.x) * r).toFixed(2) + ' ' +
      (c.y + Math.sign(b.y - c.y) * r).toFixed(2);
  }
  return d + ' L ' + endX.toFixed(2) + ' ' + endY.toFixed(2);
}

export function buildArrowGeometry(
  arrow: ArrowPath,
  cellSize: number,
): ArrowGeometry {
  const strokeWidth = strokeWidthFor(cellSize);
  const headSize = arrowHeadSizeFor(cellSize, strokeWidth, arrow.cells.length);
  const step = DIR_VECTORS[arrow.direction];
  const points = bodyPolyline(arrow, cellSize);
  const head = centreOf(arrow.cells[arrow.cells.length - 1], cellSize);

  const xs = arrow.cells.map(c => c.x);
  const ys = arrow.cells.map(c => c.y);

  return {
    body: bodyPath(points, headSize),
    head: headTriangle(head, step, headSize),
    strokeWidth,
    headSize,
    headCentre: head,
    bounds: {
      minX: Math.min(...xs),
      minY: Math.min(...ys),
      maxX: Math.max(...xs),
      maxY: Math.max(...ys),
    },
  };
}

// ---------------------------------------------------------------------------
// Exit motion
//
// An arrow leaving the board behaves like a rope pulled from its head, not like a
// rigid pipe sliding sideways. Translating the whole shape keeps every bend intact,
// which looks wrong the moment a path has a corner in it: an L drifts away still
// shaped like an L.
//
// The rope is modelled by arc-length reparameterisation along an *extended* path:
// the arrow's own polyline, continued straight out of the head in its pointing
// direction. The arrow occupies a fixed length of that curve, and pulling it out
// only slides which stretch of the curve it occupies.
//
//     travelled = 0    tail~~~~~~~~~head
//     travelled = k         tail~~~~~~~~~head
//
// Because the curve is straight past the head, every point behind the head
// eventually rounds the last corner and joins the straight run. Bends therefore
// travel backwards along the body and vanish off the tail, exactly as rope pulled
// through a bend does. No point ever moves in a direction the rope had not already
// gone, which is what makes it read as flexible rather than as a shape being dragged.
// ---------------------------------------------------------------------------

/** How far past the board edge the tail is pulled before the arrow is retired. */
export const EXIT_MARGIN_CELLS = 2;

/**
 * Length of the arrow's own body, tail to head. Measured off the drawn polyline
 * rather than assumed from the cell count, so a single cell's stub is carried out of
 * the board like any other body instead of vanishing at the boundary.
 */
export const bodyLengthOf = (arrow: ArrowPath, cellSize: number): number => {
  // Paths are unit, cardinal steps, validated in every packed level.
  return (arrow.cells.length === 1 ? SINGLE_CELL_STUB : arrow.cells.length - 1) * cellSize;
};

/**
 * Distance the tail travels for the whole arrow to be *out of sight*.
 *
 * Clearing the board is not enough, and that is the trap this walked into twice. The
 * board sits centred in a viewport that clips (`overflow: 'hidden'`), so there is a
 * band of empty space between the board edge and the point where an arrow actually
 * stops being visible — on a width-fitted board that band is a couple of dp at the
 * sides and around 90dp above and below. An arrow retired at the board edge is
 * retired in open space, in full view, which reads as the arrow being deleted rather
 * than leaving. `clearance` is the dp from the board edge to the clip in the
 * direction of travel; the caller measures it because only the screen knows it.
 *
 * The sum: the body's own length, which carries the tail to where the head started,
 * plus the head's run to the board edge, plus the clearance, plus a margin so the
 * arrow is gone rather than resting on the boundary.
 */
export function exitTravelDistance(
  arrow: ArrowPath,
  gridSize: number,
  cellSize: number,
  clearance = 0,
): number {
  const head = centreOf(arrow.cells[arrow.cells.length - 1], cellSize);
  const size = gridSize * cellSize;
  let headToEdge: number;
  switch (arrow.direction) {
    case 'R':
      headToEdge = size - head.x;
      break;
    case 'L':
      headToEdge = head.x;
      break;
    case 'D':
      headToEdge = size - head.y;
      break;
    case 'U':
      headToEdge = head.y;
      break;
  }
  return (
    bodyLengthOf(arrow, cellSize) +
    headToEdge +
    clearance +
    EXIT_MARGIN_CELLS * cellSize
  );
}

interface ExtendedPath {
  vertices: Point[];
  /** Cumulative arc length at each vertex. */
  cumulative: number[];
}

/** The arrow's polyline, continued out of the head far enough to finish the exit on. */
function extendedPath(
  arrow: ArrowPath,
  gridSize: number,
  cellSize: number,
  clearance: number,
): ExtendedPath {
  const step = DIR_VECTORS[arrow.direction];
  const centreline = bodyPolyline(arrow, cellSize);
  const head = centreline[centreline.length - 1];
  const runway =
    exitTravelDistance(arrow, gridSize, cellSize, clearance) +
    bodyLengthOf(arrow, cellSize) +
    cellSize;

  const vertices: Point[] = [
    ...centreline,
    {x: head.x + step.x * runway, y: head.y + step.y * runway},
  ];
  const cumulative = [0];
  for (let i = 1; i < vertices.length; i++) {
    cumulative.push(
      cumulative[i - 1] + distanceBetween(vertices[i - 1], vertices[i]),
    );
  }
  return {vertices, cumulative};
}

/** The point at arc length `s` along the extended path. */
function pointAt(path: ExtendedPath, s: number): Point {
  'worklet';
  const {vertices, cumulative} = path;
  const clamped = Math.max(0, Math.min(cumulative[cumulative.length - 1], s));
  let i = 1;
  while (i < cumulative.length - 1 && cumulative[i] < clamped) {
    i++;
  }
  const span = cumulative[i] - cumulative[i - 1];
  const t = span === 0 ? 0 : (clamped - cumulative[i - 1]) / span;
  const a = vertices[i - 1];
  const b = vertices[i];
  return {x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t};
}

/** The stretch of the extended path between two arc lengths, as a polyline. */
function sliceBetween(path: ExtendedPath, from: number, to: number): Point[] {
  'worklet';
  const points: Point[] = [pointAt(path, from)];
  for (let i = 0; i < path.vertices.length; i++) {
    if (path.cumulative[i] > from && path.cumulative[i] < to) {
      points.push(path.vertices[i]);
    }
  }
  points.push(pointAt(path, to));

  // A corner landing on an endpoint would otherwise appear twice, giving a
  // zero-length segment and a visible pip under a round line cap.
  return points.filter(
    (p, i) => i === 0 || distanceBetween(points[i - 1], p) > 0.01,
  );
}

/** A rope-deformed arrow: the same two paths a resting one has. */
export type RopeGeometry = ArrowStrokes;

/**
 * The arrow's shape after being pulled `travelled` dp along its extended path.
 *
 * `stretch` briefly lengthens the body — the rope giving a little as it is yanked —
 * and is back to 1 by the time the arrow is clear, so its resting size never changes.
 */
export function buildRopeGeometry(
  arrow: ArrowPath,
  gridSize: number,
  cellSize: number,
  travelled: number,
  stretch = 1,
  clearance = 0,
): RopeGeometry {
  return drawRopeFrame(
    prepareRopeMotion(arrow, gridSize, cellSize, clearance),
    travelled,
    stretch,
  );
}

// The exit flight's duration now lives with the rest of the arrow-speed tuning, in
// src/config/arrowMotion.ts — `escapeDurationMs` is exported from there.

/** Fixed geometry is prepared once per arrow, never rebuilt for every frame. */
export interface RopeMotion {
  path: ExtendedPath;
  length: number;
  step: GridPoint;
  strokeWidth: number;
  headSize: ArrowHeadSize;
}

export function prepareRopeMotion(
  arrow: ArrowPath,
  gridSize: number,
  cellSize: number,
  clearance = 0,
): RopeMotion {
  const strokeWidth = strokeWidthFor(cellSize);
  return {
    path: extendedPath(arrow, gridSize, cellSize, clearance),
    length: bodyLengthOf(arrow, cellSize),
    step: DIR_VECTORS[arrow.direction],
    strokeWidth,
    headSize: arrowHeadSizeFor(cellSize, strokeWidth, arrow.cells.length),
  };
}

/** UI-thread worklet: preserve bends while pulling the tail along the exit lane. */
export function drawRopeFrame(
  motion: RopeMotion,
  travelled: number,
  stretch = 1,
): RopeGeometry {
  'worklet';
  const points = sliceBetween(
    motion.path,
    travelled,
    travelled + motion.length * stretch,
  );
  return {
    body: bodyPath(points, motion.headSize),
    head: headTriangle(points[points.length - 1], motion.step, motion.headSize),
    strokeWidth: motion.strokeWidth,
    headSize: motion.headSize,
  };
}
