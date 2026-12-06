import { describe, expect, it } from 'vitest';
import { clipLineCohenSutherland, computeRegionCode, formatRegionCode, RegionCode } from './cohenSutherland';
import type { Point, Rect } from '../types/geometry';

const window: Rect = { xmin: 0, xmax: 10, ymin: 0, ymax: 10 };
const point = (x: number, y: number): Point => ({ x, y });

describe('Cohen–Sutherland line clipping', () => {
  it('accepts an inside segment unchanged', () => {
    const result = clipLineCohenSutherland({ start: point(2, 2), end: point(8, 8) }, window);
    expect(result.status).toBe('accepted');
    expect(result.segment).toEqual({ start: point(2, 2), end: point(8, 8) });
    expect(result.trace.at(-1)?.decision).toBe('accept');
  });

  it('rejects a segment wholly left of the window by shared outcode bit', () => {
    const result = clipLineCohenSutherland({ start: point(-5, 2), end: point(-1, 8) }, window);
    expect(result.status).toBe('rejected');
    expect(result.segment).toBeNull();
    expect(result.trace[0]?.bitwiseAnd).toBe(RegionCode.LEFT);
  });

  it('clips a horizontal crossing to the left and right edges', () => {
    const result = clipLineCohenSutherland({ start: point(-5, 5), end: point(15, 5) }, window);
    expect(result.segment).toEqual({ start: point(0, 5), end: point(10, 5) });
  });

  it('clips a vertical crossing to the bottom and top edges', () => {
    const result = clipLineCohenSutherland({ start: point(5, -5), end: point(5, 15) }, window);
    expect(result.segment).toEqual({ start: point(5, 0), end: point(5, 10) });
  });

  it('accepts a segment lying on a boundary', () => {
    const result = clipLineCohenSutherland({ start: point(0, 2), end: point(0, 8) }, window);
    expect(result.status).toBe('accepted');
    expect(result.segment).toEqual({ start: point(0, 2), end: point(0, 8) });
  });

  it('preserves an endpoint that contacts the lower-left corner', () => {
    const result = clipLineCohenSutherland({ start: point(-1, -1), end: point(0, 0) }, window);
    expect(result.status).toBe('accepted');
    expect(result.segment).toEqual({ start: point(0, 0), end: point(0, 0) });
  });

  it('rejects a line above the window', () => {
    const result = clipLineCohenSutherland({ start: point(-5, 12), end: point(15, 12) }, window);
    expect(result.status).toBe('rejected');
  });

  it('clips a diagonal crossing two boundaries to the expected intersections', () => {
    const result = clipLineCohenSutherland({ start: point(-5, -5), end: point(15, 15) }, window);
    expect(result.status).toBe('accepted');
    expect(result.segment?.start.x).toBeCloseTo(0);
    expect(result.segment?.start.y).toBeCloseTo(0);
    expect(result.segment?.end.x).toBeCloseTo(10);
    expect(result.segment?.end.y).toBeCloseTo(10);
    expect(result.trace.filter((step) => step.decision === 'clip')).toHaveLength(2);
  });

  it('safely rejects horizontal and vertical lines outside the window', () => {
    expect(clipLineCohenSutherland({ start: point(-4, 12), end: point(14, 12) }, window).status).toBe('rejected');
    expect(clipLineCohenSutherland({ start: point(12, -4), end: point(12, 14) }, window).status).toBe('rejected');
  });

  it('computes all four outcode bits and formats them as four binary digits', () => {
    expect(computeRegionCode(point(-1, 11), window)).toBe(RegionCode.LEFT | RegionCode.TOP);
    expect(formatRegionCode(RegionCode.LEFT | RegionCode.TOP)).toBe('1001');
  });

  it('rejects invalid windows and non-finite coordinates', () => {
    expect(() => clipLineCohenSutherland({ start: point(0, 0), end: point(1, 1) }, { ...window, xmax: 0 })).toThrow(RangeError);
    expect(() => clipLineCohenSutherland({ start: point(Number.NaN, 0), end: point(1, 1) }, window)).toThrow(RangeError);
  });
});
