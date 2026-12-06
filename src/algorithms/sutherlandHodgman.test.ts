import { describe, expect, it } from 'vitest';
import { clipPolygonSutherlandHodgman, polygonOutputKind } from './sutherlandHodgman';
import type { Point, Rect } from '../types/geometry';

const window: Rect = { xmin: 0, xmax: 10, ymin: 0, ymax: 10 };
const points = (values: readonly (readonly [number, number])[]): Point[] => values.map(([x, y]) => ({ x, y }));
const sortPoints = (values: readonly Point[]): Point[] => [...values].sort((a, b) => a.x - b.x || a.y - b.y);

describe('Sutherland–Hodgman polygon clipping', () => {
  it('preserves a fully contained polygon in its original order', () => {
    const input = points([[2, 2], [8, 2], [8, 8], [2, 8]]);
    const result = clipPolygonSutherlandHodgman(input, window);
    expect(result.vertices).toEqual(input);
    expect(result.steps.map((step) => step.boundary)).toEqual(['left', 'right', 'bottom', 'top']);
  });

  it('clips a partially outside rectangle to the specified corners', () => {
    const result = clipPolygonSutherlandHodgman(points([[-5, 2], [5, 2], [5, 8], [-5, 8]]), window);
    expect(sortPoints(result.vertices)).toEqual(sortPoints(points([[0, 2], [5, 2], [5, 8], [0, 8]])));
    expect(result.vertices).toHaveLength(4);
  });

  it('returns no vertices for a polygon fully outside one side', () => {
    expect(clipPolygonSutherlandHodgman(points([[12, 2], [15, 2], [15, 8], [12, 8]]), window).vertices).toEqual([]);
  });

  it('clips a polygon crossing the left boundary and exposes intersections', () => {
    const result = clipPolygonSutherlandHodgman(points([[-5, 2], [5, 2], [5, 8], [-5, 8]]), window);
    const leftStep = result.steps.find((step) => step.boundary === 'left');
    expect(leftStep).toBeDefined();
    if (leftStep === undefined) throw new Error('The left boundary trace is missing.');
    expect(leftStep.edges.some((edge) => edge.intersection?.x === 0)).toBe(true);
    expect(leftStep.outputVertices).toHaveLength(4);
  });

  it('clips a polygon crossing all four boundaries', () => {
    const result = clipPolygonSutherlandHodgman(points([[-5, -5], [15, -5], [15, 15], [-5, 15]]), window);
    expect(sortPoints(result.vertices)).toEqual(sortPoints(points([[0, 0], [10, 0], [10, 10], [0, 10]])));
  });

  it('preserves a concave polygon vertex order while clipping it', () => {
    const input = points([[-5, 2], [6, 2], [6, 4], [2, 4], [2, 6], [6, 6], [6, 8], [-5, 8]]);
    const result = clipPolygonSutherlandHodgman(input, window);
    expect(result.vertices.length).toBeGreaterThan(4);
    expect(polygonOutputKind(result.vertices)).toBe('area');
    expect(result.vertices.some((vertex) => Math.abs(vertex.x) < 1e-9)).toBe(true);
    expect(result.vertices.every((vertex) => vertex.x >= -1e-9 && vertex.x <= 10 + 1e-9 && vertex.y >= -1e-9 && vertex.y <= 10 + 1e-9)).toBe(true);
  });

  it('keeps a polygon that lies exactly on a clipping boundary', () => {
    const input = points([[0, 2], [0, 8], [4, 8], [4, 2]]);
    expect(clipPolygonSutherlandHodgman(input, window).vertices).toEqual(input);
  });

  it('removes duplicate consecutive and closing vertices', () => {
    const input = points([[-5, 2], [-5, 2], [5, 2], [5, 8], [-5, 8], [-5, 2]]);
    const result = clipPolygonSutherlandHodgman(input, window);
    expect(result.vertices).toHaveLength(4);
    expect(result.vertices[0]).not.toEqual(result.vertices.at(-1));
  });

  it('represents a point contact as one vertex with no area', () => {
    const result = clipPolygonSutherlandHodgman(points([[-4, -2], [0, 0], [-4, 2]]), window);
    expect(result.vertices).toEqual(points([[0, 0]]));
    expect(polygonOutputKind(result.vertices)).toBe('point');
  });

  it('keeps window-corner vertices without duplicate intersections', () => {
    const result = clipPolygonSutherlandHodgman(points([[-2, 2], [0, 0], [2, 2], [2, 8], [-2, 8]]), window);
    expect(result.vertices.filter((vertex) => vertex.x === 0 && vertex.y === 0)).toHaveLength(1);
    expect(result.vertices).toHaveLength(4);
  });

  it('rejects invalid polygon input', () => {
    expect(() => clipPolygonSutherlandHodgman(points([[0, 0], [1, 1]]), window)).toThrow(RangeError);
    expect(() => clipPolygonSutherlandHodgman(points([[0, 0], [1, 1], [Number.POSITIVE_INFINITY, 0]]), window)).toThrow(RangeError);
  });
});
