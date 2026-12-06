import type { Point, Rect, Viewport } from '../types/geometry';
import { assertFinitePoint, assertValidRect } from './validation';

export interface ViewportTransform {
  readonly sx: number;
  readonly sy: number;
  readonly mapPoint: (point: Point) => Point;
  readonly mapPoints: (points: readonly Point[]) => Point[];
}

export function createViewportTransform(window: Rect, viewport: Viewport): ViewportTransform {
  assertValidRect(window);
  if (!Number.isFinite(viewport.vx) || !Number.isFinite(viewport.vy)
    || !Number.isFinite(viewport.width) || !Number.isFinite(viewport.height)
    || viewport.width <= 0 || viewport.height <= 0) {
    throw new RangeError('Viewport origin and dimensions must be finite, with positive width and height.');
  }

  const sx = viewport.width / (window.xmax - window.xmin);
  const sy = viewport.height / (window.ymax - window.ymin);
  const mapPoint = (point: Point): Point => {
    assertFinitePoint(point);
    return {
      x: viewport.vx + (point.x - window.xmin) * sx,
      y: viewport.vy + (window.ymax - point.y) * sy,
    };
  };

  return { sx, sy, mapPoint, mapPoints: (points) => points.map(mapPoint) };
}

export function mapWorldPoint(point: Point, window: Rect, viewport: Viewport): Point {
  return createViewportTransform(window, viewport).mapPoint(point);
}

export function mapWorldPolygon(points: readonly Point[], window: Rect, viewport: Viewport): Point[] {
  return createViewportTransform(window, viewport).mapPoints(points);
}
