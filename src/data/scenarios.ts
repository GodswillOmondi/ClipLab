import type { LineSegment, PolygonGeometry, Rect, Selection } from '../types/geometry';

export interface ScenarioDefinition {
  readonly id: string;
  readonly title: string;
  readonly category: 'line' | 'polygon';
  readonly objective: string;
  readonly window: Rect;
  readonly lines: readonly LineSegment[];
  readonly polygons: readonly PolygonGeometry[];
  readonly selection: Selection;
}

const DEMO_WINDOW: Rect = { xmin: -10, xmax: 10, ymin: -7, ymax: 7 };

function line(id: string, label: string, start: readonly [number, number], end: readonly [number, number]): LineSegment {
  return { id, label, start: { x: start[0], y: start[1] }, end: { x: end[0], y: end[1] } };
}

function polygon(id: string, label: string, points: readonly (readonly [number, number])[]): PolygonGeometry {
  return { id, label, vertices: points.map(([x, y]) => ({ x, y })) };
}

function makeScenario(
  id: string,
  title: string,
  category: 'line' | 'polygon',
  objective: string,
  focusLine: LineSegment | null,
  focusPolygon: PolygonGeometry | null,
): ScenarioDefinition {
  const supportingLines = [
    line('axis-guide', 'Inside reference', [-6, 0], [6, 0]),
    line('outside-guide', 'Outside reference', [-16, -11], [-12, -11]),
  ];
  const supportingPolygons = [
    polygon('inside-quad', 'Inside quadrilateral', [[-6, -4], [2, -4], [3, 2], [-5, 3]]),
    polygon('crossing-quad', 'Crossing quadrilateral', [[-14, 4], [-3, 4], [-3, 6], [-14, 6]]),
  ];
  const lines = focusLine === null ? supportingLines : [focusLine, ...supportingLines];
  const polygons = focusPolygon === null ? supportingPolygons : [focusPolygon, ...supportingPolygons];
  return {
    id,
    title,
    category,
    objective,
    window: DEMO_WINDOW,
    lines,
    polygons,
    selection: focusLine !== null
      ? { kind: 'line', id: focusLine.id }
      : focusPolygon !== null
        ? { kind: 'polygon', id: focusPolygon.id }
        : null,
  };
}

export const SCENARIOS: readonly ScenarioDefinition[] = [
  makeScenario('inside-line', 'Fully inside line', 'line', 'Both endpoints are inside, so the zero OR code accepts the original segment unchanged.',
    line('focus-inside', 'Inside segment', [-7, -4], [7, 4]), null),
  makeScenario('outside-line', 'Fully outside line', 'line', 'Both endpoints share the LEFT bit. Their nonzero AND rejects the segment without intersection work.',
    line('focus-outside', 'Outside segment', [-18, -4], [-12, 5]), null),
  makeScenario('horizontal-crossing', 'Horizontal crossing', 'line', 'The segment crosses the left and right edges; the visible part ends at x = xmin and x = xmax.',
    line('focus-horizontal', 'Horizontal crossing', [-16, 2], [16, 2]), null),
  makeScenario('vertical-crossing', 'Vertical crossing', 'line', 'The segment crosses the bottom and top edges; the visible part ends at y = ymin and y = ymax.',
    line('focus-vertical', 'Vertical crossing', [3, -11], [3, 11]), null),
  makeScenario('diagonal-crossing', 'Diagonal crossing', 'line', 'A diagonal is clipped iteratively against two different boundaries using slope-based intersections.',
    line('focus-diagonal', 'Diagonal crossing', [-16, -10], [16, 10]), null),
  makeScenario('boundary-line', 'Boundary line', 'line', 'Points exactly on the left edge are inside under the inclusive boundary convention.',
    line('focus-boundary', 'Boundary segment', [-10, -5], [-10, 5]), null),
  makeScenario('corner-contact', 'Corner contact', 'line', 'The segment ends exactly at the lower-left corner; the accepted result has zero length.',
    line('focus-corner', 'Corner contact', [-14, -11], [-10, -7]), null),
  makeScenario('inside-polygon', 'Fully inside polygon', 'polygon', 'Every vertex is inside each boundary, so the polygon is preserved in its original order.', null,
    polygon('focus-poly-inside', 'Contained polygon', [[-7, -4], [5, -4], [5, 5], [-7, 5]])),
  makeScenario('partial-polygon', 'Partially outside polygon', 'polygon', 'Crossing edges add intersections at x = xmin while the inside vertices retain their order.', null,
    polygon('focus-poly-crossing', 'Partially clipped polygon', [[-14, -3], [2, -3], [2, 4], [-14, 4]])),
  makeScenario('outside-polygon', 'Fully outside polygon', 'polygon', 'All vertices lie to the right of the window, so clipping produces no visible geometry.', null,
    polygon('focus-poly-outside', 'Outside polygon', [[12, -4], [18, -4], [18, 4], [12, 4]])),
  makeScenario('concave-polygon', 'Concave polygon', 'polygon', 'A concave C-shaped polygon crosses the left boundary; each rectangular edge is processed in sequence.', null,
    polygon('focus-poly-concave', 'Concave C shape', [[-14, -5], [4, -5], [4, -1], [-2, -1], [-2, 2], [4, 2], [4, 6], [-14, 6]])),
  makeScenario('polygon-corner-contact', 'Polygon corner contact', 'polygon', 'A triangle touches the window at one point. The result contains a point but has no visible area.', null,
    polygon('focus-poly-contact', 'Point-contact triangle', [[-14, -8], [-10, -7], [-14, -6]])),
];

export const DEFAULT_SCENARIO_ID = 'horizontal-crossing';

export function findScenario(id: string): ScenarioDefinition {
  const scenario = SCENARIOS.find((item) => item.id === id);
  if (scenario !== undefined) return scenario;
  const fallback = SCENARIOS.find((item) => item.id === DEFAULT_SCENARIO_ID);
  if (fallback === undefined) throw new Error('The default ClipLab scenario is missing.');
  return fallback;
}
