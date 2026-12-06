import type { ClipBoundary, LineSegment, Point, Rect } from '../types/geometry';
import { assertFinitePoint, assertValidRect, GEOMETRY_EPSILON } from '../geometry/validation';

export const RegionCode = {
  INSIDE: 0b0000,
  LEFT: 0b0001,
  RIGHT: 0b0010,
  BOTTOM: 0b0100,
  TOP: 0b1000,
} as const;

export type RegionCodeValue = number;

export interface IntersectionCalculation {
  readonly boundary: ClipBoundary;
  readonly formula: string;
  readonly substitution: string;
  readonly point: Point;
}

export interface CohenSutherlandStep {
  readonly iteration: number;
  readonly start: Point;
  readonly end: Point;
  readonly startCode: RegionCodeValue;
  readonly endCode: RegionCodeValue;
  readonly bitwiseOr: RegionCodeValue;
  readonly bitwiseAnd: RegionCodeValue;
  readonly decision: 'accept' | 'reject' | 'clip';
  readonly endpoint?: 'start' | 'end';
  readonly boundary?: ClipBoundary;
  readonly calculation?: IntersectionCalculation;
  readonly updatedPoint?: Point;
  readonly updatedCode?: RegionCodeValue;
}

export interface CohenSutherlandResult {
  readonly status: 'accepted' | 'rejected';
  readonly segment: { readonly start: Point; readonly end: Point } | null;
  readonly trace: readonly CohenSutherlandStep[];
}

export function computeRegionCode(point: Point, window: Rect): RegionCodeValue {
  assertFinitePoint(point);
  assertValidRect(window);
  let code = RegionCode.INSIDE;
  if (point.x < window.xmin - GEOMETRY_EPSILON) code |= RegionCode.LEFT;
  else if (point.x > window.xmax + GEOMETRY_EPSILON) code |= RegionCode.RIGHT;
  if (point.y < window.ymin - GEOMETRY_EPSILON) code |= RegionCode.BOTTOM;
  else if (point.y > window.ymax + GEOMETRY_EPSILON) code |= RegionCode.TOP;
  return code;
}

export function formatRegionCode(code: RegionCodeValue): string {
  return (code & 0b1111).toString(2).padStart(4, '0');
}

function intersectionForBoundary(
  start: Point,
  end: Point,
  boundary: ClipBoundary,
  window: Rect,
): IntersectionCalculation | null {
  let x: number;
  let y: number;
  let formula: string;
  let substitution: string;

  if (boundary === 'top' || boundary === 'bottom') {
    const boundaryY = boundary === 'top' ? window.ymax : window.ymin;
    const denominator = end.y - start.y;
    if (Math.abs(denominator) <= GEOMETRY_EPSILON) return null;
    const ratio = (boundaryY - start.y) / denominator;
    x = start.x + (end.x - start.x) * ratio;
    y = boundaryY;
    formula = `x = x₁ + (x₂ − x₁)(yᵦ − y₁)/(y₂ − y₁),  y = yᵦ`;
    substitution = `x = ${start.x} + (${end.x} − ${start.x})(${boundaryY} − ${start.y})/(${end.y} − ${start.y}) = ${x}; y = ${boundaryY}`;
  } else {
    const boundaryX = boundary === 'right' ? window.xmax : window.xmin;
    const denominator = end.x - start.x;
    if (Math.abs(denominator) <= GEOMETRY_EPSILON) return null;
    const ratio = (boundaryX - start.x) / denominator;
    x = boundaryX;
    y = start.y + (end.y - start.y) * ratio;
    formula = `y = y₁ + (y₂ − y₁)(xᵦ − x₁)/(x₂ − x₁),  x = xᵦ`;
    substitution = `y = ${start.y} + (${end.y} − ${start.y})(${boundaryX} − ${start.x})/(${end.x} − ${start.x}) = ${y}; x = ${boundaryX}`;
  }

  return { boundary, formula, substitution, point: { x, y } };
}

function boundaryForCode(code: RegionCodeValue): ClipBoundary | null {
  if ((code & RegionCode.TOP) !== 0) return 'top';
  if ((code & RegionCode.BOTTOM) !== 0) return 'bottom';
  if ((code & RegionCode.RIGHT) !== 0) return 'right';
  if ((code & RegionCode.LEFT) !== 0) return 'left';
  return null;
}

/** Cohen–Sutherland iterative line clipping. Window boundaries are inclusive. */
export function clipLineCohenSutherland(
  line: Pick<LineSegment, 'start' | 'end'>,
  window: Rect,
  maxIterations = 16,
): CohenSutherlandResult {
  assertValidRect(window);
  assertFinitePoint(line.start, 'Line start');
  assertFinitePoint(line.end, 'Line end');
  if (!Number.isInteger(maxIterations) || maxIterations < 1) {
    throw new RangeError('Maximum iterations must be a positive integer.');
  }

  let start = { ...line.start };
  let end = { ...line.end };
  const trace: CohenSutherlandStep[] = [];

  for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
    const startCode = computeRegionCode(start, window);
    const endCode = computeRegionCode(end, window);
    const bitwiseOr = startCode | endCode;
    const bitwiseAnd = startCode & endCode;

    if (bitwiseOr === 0) {
      trace.push({ iteration, start, end, startCode, endCode, bitwiseOr, bitwiseAnd, decision: 'accept' });
      return { status: 'accepted', segment: { start, end }, trace };
    }

    if (bitwiseAnd !== 0) {
      trace.push({ iteration, start, end, startCode, endCode, bitwiseOr, bitwiseAnd, decision: 'reject' });
      return { status: 'rejected', segment: null, trace };
    }

    const endpoint = startCode !== 0 ? 'start' : 'end';
    const outsideCode = endpoint === 'start' ? startCode : endCode;
    const boundary = boundaryForCode(outsideCode);
    if (boundary === null) {
      trace.push({ iteration, start, end, startCode, endCode, bitwiseOr, bitwiseAnd, decision: 'reject' });
      return { status: 'rejected', segment: null, trace };
    }

    const outsidePoint = endpoint === 'start' ? start : end;
    const insideCandidate = endpoint === 'start' ? end : start;
    const calculation = intersectionForBoundary(outsidePoint, insideCandidate, boundary, window);
    if (calculation === null || !Number.isFinite(calculation.point.x) || !Number.isFinite(calculation.point.y)) {
      trace.push({ iteration, start, end, startCode, endCode, bitwiseOr, bitwiseAnd, decision: 'reject' });
      return { status: 'rejected', segment: null, trace };
    }

    const updatedCode = computeRegionCode(calculation.point, window);
    trace.push({
      iteration,
      start,
      end,
      startCode,
      endCode,
      bitwiseOr,
      bitwiseAnd,
      decision: 'clip',
      endpoint,
      boundary,
      calculation,
      updatedPoint: calculation.point,
      updatedCode,
    });

    if (endpoint === 'start') start = calculation.point;
    else end = calculation.point;
  }

  // A valid finite segment converges in at most four boundary updates. If it does not,
  // reject explicitly rather than exposing a partial result as accepted geometry.
  const startCode = computeRegionCode(start, window);
  const endCode = computeRegionCode(end, window);
  trace.push({
    iteration: maxIterations + 1,
    start,
    end,
    startCode,
    endCode,
    bitwiseOr: startCode | endCode,
    bitwiseAnd: startCode & endCode,
    decision: 'reject',
  });
  return { status: 'rejected', segment: null, trace };
}
