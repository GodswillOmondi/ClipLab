import { describe, expect, it } from 'vitest';
import { classifyGeometry, isValidRect, pointsEqual, polygonArea, removeDuplicateVertices } from './validation';

describe('geometry utilities', () => {
  it('validates finite, positive rectangles', () => {
    expect(isValidRect({ xmin: -2, xmax: 2, ymin: -1, ymax: 1 })).toBe(true);
    expect(isValidRect({ xmin: 2, xmax: 2, ymin: -1, ymax: 1 })).toBe(false);
    expect(isValidRect({ xmin: 0, xmax: Infinity, ymin: 0, ymax: 1 })).toBe(false);
  });

  it('removes adjacent and closing duplicate vertices using tolerance', () => {
    const cleaned = removeDuplicateVertices([
      { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 0 },
    ]);
    expect(cleaned).toEqual([{ x: 0, y: 0 }, { x: 2, y: 0 }]);
    expect(pointsEqual({ x: 1, y: 1 }, { x: 1 + 1e-10, y: 1 })).toBe(true);
  });

  it('calculates absolute polygon area and identifies degenerate results', () => {
    expect(polygonArea([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 0, y: 3 }])).toBe(12);
    expect(classifyGeometry([])).toBe('empty');
    expect(classifyGeometry([{ x: 1, y: 1 }])).toBe('point');
    expect(classifyGeometry([{ x: 0, y: 0 }, { x: 2, y: 0 }])).toBe('segment');
    expect(classifyGeometry([{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }])).toBe('area');
  });
});
