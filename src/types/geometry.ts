export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A world-coordinate rectangle with normalized min/max bounds and y increasing upward. */
export interface Rect {
  readonly xmin: number;
  readonly xmax: number;
  readonly ymin: number;
  readonly ymax: number;
}

export interface LineSegment {
  readonly id: string;
  readonly label: string;
  readonly start: Point;
  readonly end: Point;
}

export interface PolygonGeometry {
  readonly id: string;
  readonly label: string;
  readonly vertices: readonly Point[];
}

export interface Viewport {
  /** SVG-style top-left origin in destination coordinates. */
  readonly vx: number;
  readonly vy: number;
  readonly width: number;
  readonly height: number;
}

export type ClipBoundary = 'left' | 'right' | 'bottom' | 'top';

export type GeometryKind = 'empty' | 'point' | 'segment' | 'area';

export type Selection =
  | { readonly kind: 'line'; readonly id: string }
  | { readonly kind: 'polygon'; readonly id: string }
  | null;

export type DrawingTool = 'select' | 'line' | 'polygon' | 'window' | 'inspect';
