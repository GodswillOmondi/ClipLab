import type { ClipBoundary, Point, Rect } from '../types/geometry';
import { assertFinitePoint, assertValidRect, GEOMETRY_EPSILON, removeDuplicateVertices } from '../geometry/validation';

export type EdgeClassification = 'inside-inside' | 'inside-outside' | 'outside-inside' | 'outside-outside';

export interface PolygonEdgeStep {
  readonly from: Point;
  readonly to: Point;
  readonly fromInside: boolean;
  readonly toInside: boolean;
  readonly classification: EdgeClassification;
  readonly intersection?: Point;
  readonly emittedVertices: readonly Point[];
}

export interface PolygonBoundaryStep {
  readonly boundary: ClipBoundary;
  readonly inputVertices: readonly Point[];
  readonly edges: readonly PolygonEdgeStep[];
  readonly outputVertices: readonly Point[];
}

export interface SutherlandHodgmanResult {
  readonly vertices: readonly Point[];
  readonly steps: readonly PolygonBoundaryStep[];
}

const CLIPPING_ORDER: readonly ClipBoundary[] = ['left', 'right', 'bottom', 'top'];

function isInside(point: Point, boundary: ClipBoundary, window: Rect): boolean {
  switch (boundary) {
    case 'left': return point.x >= window.xmin - GEOMETRY_EPSILON;
    case 'right': return point.x <= window.xmax + GEOMETRY_EPSILON;
    case 'bottom': return point.y >= window.ymin - GEOMETRY_EPSILON;
    case 'top': return point.y <= window.ymax + GEOMETRY_EPSILON;
  }
}

function intersection(
  from: Point,
  to: Point,
  boundary: ClipBoundary,
  window: Rect,
): Point | null {
  if (boundary === 'left' || boundary === 'right') {
    const x = boundary === 'left' ? window.xmin : window.xmax;
    const denominator = to.x - from.x;
    if (Math.abs(denominator) <= GEOMETRY_EPSILON) return null;
    const fraction = (x - from.x) / denominator;
    return { x, y: from.y + fraction * (to.y - from.y) };
  }

  const y = boundary === 'bottom' ? window.ymin : window.ymax;
  const denominator = to.y - from.y;
  if (Math.abs(denominator) <= GEOMETRY_EPSILON) return null;
  const fraction = (y - from.y) / denominator;
  return { x: from.x + fraction * (to.x - from.x), y };
}

function edgeClassification(fromInside: boolean, toInside: boolean): EdgeClassification {
  if (fromInside && toInside) return 'inside-inside';
  if (fromInside && !toInside) return 'inside-outside';
  if (!fromInside && toInside) return 'outside-inside';
  return 'outside-outside';
}

/**
 * Sutherland–Hodgman polygon clipping against a convex rectangular window.
 * Vertices keep their original traversal order; boundary contact is inclusive.
 */
export function clipPolygonSutherlandHodgman(vertices: readonly Point[], window: Rect): SutherlandHodgmanResult {
  assertValidRect(window);
  for (const [index, point] of vertices.entries()) assertFinitePoint(point, `Polygon vertex ${index + 1}`);
  if (vertices.length > 0 && removeDuplicateVertices(vertices).length < 3) {
    throw new RangeError('A polygon must have at least three distinct vertices.');
  }

  let current = removeDuplicateVertices(vertices);
  const steps: PolygonBoundaryStep[] = [];

  for (const boundary of CLIPPING_ORDER) {
    const inputVertices = current;
    const output: Point[] = [];
    const edges: PolygonEdgeStep[] = [];

    if (inputVertices.length > 0) {
      for (let index = 0; index < inputVertices.length; index += 1) {
        const from = inputVertices[(index + inputVertices.length - 1) % inputVertices.length];
        const to = inputVertices[index];
        if (from === undefined || to === undefined) continue;
        const fromInside = isInside(from, boundary, window);
        const toInside = isInside(to, boundary, window);
        const classification = edgeClassification(fromInside, toInside);
        let crossing: Point | null = null;
        const emitted: Point[] = [];

        if (fromInside && toInside) {
          emitted.push(to);
        } else if (fromInside && !toInside) {
          crossing = intersection(from, to, boundary, window);
          if (crossing !== null) emitted.push(crossing);
        } else if (!fromInside && toInside) {
          crossing = intersection(from, to, boundary, window);
          if (crossing !== null) emitted.push(crossing);
          emitted.push(to);
        }

        output.push(...emitted);
        edges.push({
          from,
          to,
          fromInside,
          toInside,
          classification,
          ...(crossing === null ? {} : { intersection: crossing }),
          emittedVertices: emitted,
        });
      }
    }

    current = removeDuplicateVertices(output);
    // When a crossing edge is numerically coincident with an existing boundary vertex,
    // cleanup above removes the duplicate without changing the polygon's winding order.
    steps.push({ boundary, inputVertices, edges, outputVertices: current });
  }

  // A final cleanup handles near-identical first/last points after the top pass.
  current = removeDuplicateVertices(current);
  return { vertices: current, steps };
}

export function polygonHasPositiveArea(vertices: readonly Point[]): boolean {
  if (vertices.length < 3) return false;
  let twiceArea = 0;
  for (let index = 0; index < vertices.length; index += 1) {
    const current = vertices[index];
    const next = vertices[(index + 1) % vertices.length];
    if (current === undefined || next === undefined) continue;
    twiceArea += current.x * next.y - next.x * current.y;
  }
  return Math.abs(twiceArea) / 2 > GEOMETRY_EPSILON;
}

export function polygonOutputKind(vertices: readonly Point[]): 'empty' | 'point' | 'segment' | 'area' {
  const cleaned = removeDuplicateVertices(vertices);
  if (cleaned.length === 0) return 'empty';
  if (cleaned.length === 1) return 'point';
  return polygonHasPositiveArea(cleaned) ? 'area' : 'segment';
}
