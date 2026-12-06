import { describe, expect, it } from 'vitest';
import { createViewportTransform, mapWorldPoint } from './viewportMapping';
import type { Point, Rect, Viewport } from '../types/geometry';

const window: Rect = { xmin: 0, xmax: 10, ymin: 0, ymax: 10 };
const viewport: Viewport = { vx: 100, vy: 50, width: 200, height: 100 };
const point = (x: number, y: number): Point => ({ x, y });

describe('window-to-viewport mapping', () => {
  it('maps the lower-left, upper-right and centre with upward world y', () => {
    expect(mapWorldPoint(point(0, 0), window, viewport)).toEqual(point(100, 150));
    expect(mapWorldPoint(point(10, 10), window, viewport)).toEqual(point(300, 50));
    expect(mapWorldPoint(point(5, 5), window, viewport)).toEqual(point(200, 100));
  });

  it('calculates independent non-square horizontal and vertical scales', () => {
    const transform = createViewportTransform(window, viewport);
    expect(transform.sx).toBe(20);
    expect(transform.sy).toBe(10);
    expect(transform.mapPoint(point(2, 8))).toEqual(point(140, 70));
  });

  it('maps negative world coordinates and arbitrary window bounds', () => {
    const nonzeroWindow: Rect = { xmin: -5, xmax: 15, ymin: -10, ymax: 10 };
    const destination: Viewport = { vx: 4, vy: 8, width: 400, height: 200 };
    expect(mapWorldPoint(point(-5, -10), nonzeroWindow, destination)).toEqual(point(4, 208));
    expect(mapWorldPoint(point(15, 10), nonzeroWindow, destination)).toEqual(point(404, 8));
    expect(mapWorldPoint(point(0, 0), nonzeroWindow, destination)).toEqual(point(104, 108));
  });

  it('rejects invalid window and viewport dimensions', () => {
    expect(() => createViewportTransform({ ...window, xmax: 0 }, viewport)).toThrow(RangeError);
    expect(() => createViewportTransform(window, { ...viewport, width: 0 })).toThrow(RangeError);
    expect(() => createViewportTransform(window, { ...viewport, height: Number.NaN })).toThrow(RangeError);
  });
});
