import type { Point, Rect } from '../types/geometry';

/** Shared world-coordinate tolerance for inclusive boundary and duplicate checks. */
export const GEOMETRY_EPSILON = 1e-9;

export function isFinitePoint(point: Point): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

export function isValidRect(rect: Rect): boolean {
  return Number.isFinite(rect.xmin)
    && Number.isFinite(rect.xmax)
    && Number.isFinite(rect.ymin)
    && Number.isFinite(rect.ymax)
    && rect.xmin < rect.xmax
    && rect.ymin < rect.ymax;
}

export function assertValidRect(rect: Rect): void {
  if (!isValidRect(rect)) {
    throw new RangeError('Clipping window bounds must be finite and have positive width and height.');
  }
}

export function assertFinitePoint(point: Point, name = 'Point'): void {
  if (!isFinitePoint(point)) {
    throw new RangeError(`${name} coordinates must be finite numbers.`);
  }
}

export function pointsEqual(a: Point, b: Point, epsilon = GEOMETRY_EPSILON): boolean {
  return Math.abs(a.x - b.x) <= epsilon && Math.abs(a.y - b.y) <= epsilon;
}

/** Removes adjacent duplicate vertices and a repeated closing vertex without changing order. */
export function removeDuplicateVertices(
  vertices: readonly Point[],
  epsilon = GEOMETRY_EPSILON,
): Point[] {
  const cleaned: Point[] = [];
  for (const vertex of vertices) {
    const previous = cleaned.at(-1);
    if (previous === undefined || !pointsEqual(previous, vertex, epsilon)) cleaned.push(vertex);
  }
  const first = cleaned[0];
  const last = cleaned.at(-1);
  if (cleaned.length > 1 && first !== undefined && last !== undefined && pointsEqual(first, last, epsilon)) cleaned.pop();
  return cleaned;
}

export function polygonArea(vertices: readonly Point[]): number {
  if (vertices.length < 3) return 0;
  let twiceArea = 0;
  for (let index = 0; index < vertices.length; index += 1) {
    const current = vertices[index];
    const next = vertices[(index + 1) % vertices.length];
    if (current === undefined || next === undefined) continue;
    twiceArea += current.x * next.y - next.x * current.y;
  }
  return Math.abs(twiceArea) / 2;
}

export function classifyGeometry(vertices: readonly Point[]): 'empty' | 'point' | 'segment' | 'area' {
  const cleaned = removeDuplicateVertices(vertices);
  if (cleaned.length === 0) return 'empty';
  if (cleaned.length === 1) return 'point';
  if (cleaned.length === 2 || polygonArea(cleaned) <= GEOMETRY_EPSILON) {
    const first = cleaned[0];
    if (first === undefined) return 'empty';
    return cleaned.every((point) => pointsEqual(point, first)) ? 'point' : 'segment';
  }
  return 'area';
}
