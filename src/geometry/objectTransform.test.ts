import { describe, expect, it } from 'vitest';
import { getObjectBounds, transformGeometryToBounds } from './objectTransform';
import type { LineSegment, PolygonGeometry } from '../types/geometry';

describe('object bounds and transforms', () => {
  it('reports a top-left world bound while world y increases upward', () => {
    const line: LineSegment = {
      id: 'line-test', label: 'Test line', start: { x: -2, y: 3 }, end: { x: 5, y: -1 },
    };
    expect(getObjectBounds(line)).toEqual({ x: -2, y: 3, width: 7, height: 4 });
  });

  it('scales a polygon into new bounds without changing vertex order', () => {
    const polygon: PolygonGeometry = {
      id: 'polygon-test', label: 'Test polygon', vertices: [
        { x: 1, y: 4 }, { x: 3, y: 4 }, { x: 3, y: 2 }, { x: 1, y: 2 },
      ],
    };
    const resized = transformGeometryToBounds(polygon, { x: -1, y: 8, width: 8, height: 4 });
    expect(resized.vertices).toEqual([
      { x: -1, y: 8 }, { x: 7, y: 8 }, { x: 7, y: 4 }, { x: -1, y: 4 },
    ]);
  });

  it('expands a zero-width line symmetrically around the new axis center', () => {
    const line: LineSegment = {
      id: 'line-vertical', label: 'Vertical', start: { x: 3, y: 6 }, end: { x: 3, y: 2 },
    };
    const resized = transformGeometryToBounds(line, { x: 1, y: 6, width: 6, height: 4 });
    expect(resized.start.x).toBe(7);
    expect(resized.end.x).toBe(1);
    expect((resized.start.x + resized.end.x) / 2).toBe(4);
  });

  it('rejects negative dimensions and non-finite bounds', () => {
    const polygon: PolygonGeometry = { id: 'polygon-test', label: 'Test', vertices: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }] };
    expect(() => transformGeometryToBounds(polygon, { x: 0, y: 1, width: -1, height: 1 })).toThrow(RangeError);
    expect(() => transformGeometryToBounds(polygon, { x: Number.NaN, y: 1, width: 1, height: 1 })).toThrow(RangeError);
  });
});
