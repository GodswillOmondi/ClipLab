import type { LineSegment, Point, PolygonGeometry } from '../types/geometry';
import { GEOMETRY_EPSILON, assertFinitePoint } from './validation';

export interface ObjectBounds {
  /** World-space left edge. */
  readonly x: number;
  /** World-space top edge (the larger y value because world y increases upward). */
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type EditableGeometry = LineSegment | PolygonGeometry;

function geometryPoints(geometry: EditableGeometry): readonly Point[] {
  return 'start' in geometry ? [geometry.start, geometry.end] : geometry.vertices;
}

export function getObjectBounds(geometry: EditableGeometry): ObjectBounds {
  const points = geometryPoints(geometry);
  if (points.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  let xmin = Number.POSITIVE_INFINITY;
  let xmax = Number.NEGATIVE_INFINITY;
  let ymin = Number.POSITIVE_INFINITY;
  let ymax = Number.NEGATIVE_INFINITY;
  for (const [index, point] of points.entries()) {
    assertFinitePoint(point, `Geometry point ${index + 1}`);
    xmin = Math.min(xmin, point.x);
    xmax = Math.max(xmax, point.x);
    ymin = Math.min(ymin, point.y);
    ymax = Math.max(ymax, point.y);
  }
  return { x: xmin, y: ymax, width: xmax - xmin, height: ymax - ymin };
}

function mapAxis(
  value: number,
  index: number,
  points: readonly Point[],
  axis: 'x' | 'y',
  oldMin: number,
  oldSize: number,
  newMin: number,
  newSize: number,
  otherMin: number,
  otherSize: number,
): number {
  if (newSize <= GEOMETRY_EPSILON) return newMin + newSize / 2;
  if (oldSize > GEOMETRY_EPSILON) return newMin + ((value - oldMin) / oldSize) * newSize;

  // A zero-sized source axis has no scale ratio. Use the other axis when it varies;
  // a point or zero-length line expands symmetrically in input order around its center.
  const otherAxis = axis === 'x' ? 'y' : 'x';
  const otherValue = points[index]?.[otherAxis] ?? otherMin;
  const fraction = otherSize > GEOMETRY_EPSILON
    ? (otherValue - otherMin) / otherSize
    : points.length <= 1 ? 0.5 : index / (points.length - 1);
  return newMin + Math.min(1, Math.max(0, fraction)) * newSize;
}

/** Move and resize a line or polygon to an axis-aligned world-space box, preserving vertex order. */
export function transformGeometryToBounds(geometry: LineSegment, bounds: ObjectBounds): LineSegment;
export function transformGeometryToBounds(geometry: PolygonGeometry, bounds: ObjectBounds): PolygonGeometry;
export function transformGeometryToBounds(geometry: EditableGeometry, bounds: ObjectBounds): EditableGeometry {
  for (const value of [bounds.x, bounds.y, bounds.width, bounds.height]) {
    if (!Number.isFinite(value)) throw new RangeError('Object bounds must be finite numbers.');
  }
  if (bounds.width < 0 || bounds.height < 0) {
    throw new RangeError('Object width and height cannot be negative.');
  }
  const points = geometryPoints(geometry);
  const previous = getObjectBounds(geometry);
  const previousYMin = previous.y - previous.height;
  const xValues = points.map((point, index) => mapAxis(
    point.x, index, points, 'x', previous.x, previous.width, bounds.x, bounds.width,
    previousYMin, previous.height,
  ));
  const yValues = points.map((point, index) => mapAxis(
    point.y, index, points, 'y', previous.y - previous.height, previous.height,
    bounds.y - bounds.height, bounds.height, previous.x, previous.width,
  ));
  const transformed = points.map((_, index) => ({
    x: xValues[index] ?? bounds.x,
    y: yValues[index] ?? bounds.y,
  }));

  if ('start' in geometry) {
    const start = transformed[0];
    const end = transformed[1];
    if (start === undefined || end === undefined) throw new RangeError('A line needs two endpoints.');
    return { ...geometry, start, end };
  }
  return { ...geometry, vertices: transformed };
}
