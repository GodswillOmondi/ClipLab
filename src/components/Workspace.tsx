import { useRef, useState } from 'react';
import type { PointerEvent, ReactNode } from 'react';
import { Crosshair } from 'lucide-react';
import type { CohenSutherlandResult } from '../algorithms/cohenSutherland';
import type { SutherlandHodgmanResult } from '../algorithms/sutherlandHodgman';
import type { DrawingTool, LineSegment, Point, PolygonGeometry, Rect, Selection } from '../types/geometry';

const SVG_WIDTH = 1000;
const SVG_HEIGHT = 620;
const WORLD_SCALE = 22;
const ORIGIN_X = 500;
const ORIGIN_Y = 310;
const MIN_WINDOW_SIZE = 0.5;
const WORLD_BOUNDS = { xmin: -19.2, xmax: 19.2, ymin: -11.2, ymax: 11.2 };

export function worldToCanvas(point: Point): Point {
  return { x: ORIGIN_X + point.x * WORLD_SCALE, y: ORIGIN_Y - point.y * WORLD_SCALE };
}

export function screenToWorld(clientX: number, clientY: number, bounds: DOMRect): Point {
  const scale = Math.min(bounds.width / SVG_WIDTH, bounds.height / SVG_HEIGHT);
  const letterboxX = (bounds.width - SVG_WIDTH * scale) / 2;
  const letterboxY = (bounds.height - SVG_HEIGHT * scale) / 2;
  const localX = (clientX - bounds.left - letterboxX) / scale;
  const localY = (clientY - bounds.top - letterboxY) / scale;
  return { x: (localX - ORIGIN_X) / WORLD_SCALE, y: (ORIGIN_Y - localY) / WORLD_SCALE };
}

type ResizeHandle = 'move' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

interface GestureStart {
  readonly handle: ResizeHandle;
  readonly pointer: Point;
  readonly initialWindow: Rect;
}

interface WorkspaceProps {
  readonly window: Rect;
  readonly lines: readonly LineSegment[];
  readonly polygons: readonly PolygonGeometry[];
  readonly lineResults: ReadonlyMap<string, CohenSutherlandResult>;
  readonly polygonResults: ReadonlyMap<string, SutherlandHodgmanResult>;
  readonly selection: Selection;
  readonly activeTool: DrawingTool;
  readonly lineStart: Point | null;
  readonly polygonDraft: readonly Point[];
  readonly onSelect: (selection: Selection) => void;
  readonly onCanvasClick: (point: Point) => void;
  readonly onWindowChange: (rect: Rect) => void;
  readonly onWindowGestureStart: () => void;
  readonly onWindowGestureEnd: () => void;
  readonly onCoordinateReadout: (point: Point | null) => void;
}

function pointList(points: readonly Point[]): string {
  return points.map((point) => {
    const screen = worldToCanvas(point);
    return `${screen.x},${screen.y}`;
  }).join(' ');
}

function onCanvasPointer(event: PointerEvent<SVGSVGElement>): Point | null {
  const rect = event.currentTarget.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return null;
  return screenToWorld(event.clientX, event.clientY, rect);
}

function clippedLinePath(result: CohenSutherlandResult | undefined, selected: boolean): ReactNode {
  if (result?.segment === null || result?.segment === undefined) return null;
  const start = worldToCanvas(result.segment.start);
  const end = worldToCanvas(result.segment.end);
  if (Math.hypot(start.x - end.x, start.y - end.y) < 0.5) {
    return <circle cx={start.x} cy={start.y} r={4.5} className={`clip-point ${selected ? 'selected-clipped-point' : ''}`} />;
  }
  return <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} className={`clipped-line ${selected ? 'selected-clipped-line' : ''}`} />;
}

function handleCursor(handle: ResizeHandle): string {
  const cursors: Record<ResizeHandle, string> = {
    move: 'move', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize',
    ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize',
  };
  return cursors[handle];
}

function nextWindowFromGesture(start: GestureStart, pointer: Point): Rect {
  const { initialWindow: rect, handle } = start;
  const dx = pointer.x - start.pointer.x;
  const dy = pointer.y - start.pointer.y;
  if (handle === 'move') {
    const moveX = Math.max(WORLD_BOUNDS.xmin - rect.xmin, Math.min(WORLD_BOUNDS.xmax - rect.xmax, dx));
    const moveY = Math.max(WORLD_BOUNDS.ymin - rect.ymin, Math.min(WORLD_BOUNDS.ymax - rect.ymax, dy));
    return { xmin: rect.xmin + moveX, xmax: rect.xmax + moveX, ymin: rect.ymin + moveY, ymax: rect.ymax + moveY };
  }

  let { xmin, xmax, ymin, ymax } = rect;
  if (handle.includes('w')) xmin = Math.max(WORLD_BOUNDS.xmin, Math.min(rect.xmax - MIN_WINDOW_SIZE, rect.xmin + dx));
  if (handle.includes('e')) xmax = Math.min(WORLD_BOUNDS.xmax, Math.max(rect.xmin + MIN_WINDOW_SIZE, rect.xmax + dx));
  if (handle.includes('s')) ymin = Math.max(WORLD_BOUNDS.ymin, Math.min(rect.ymax - MIN_WINDOW_SIZE, rect.ymin + dy));
  if (handle.includes('n')) ymax = Math.min(WORLD_BOUNDS.ymax, Math.max(rect.ymin + MIN_WINDOW_SIZE, rect.ymax + dy));
  return { xmin, xmax, ymin, ymax };
}

interface HandlePosition {
  readonly handle: Exclude<ResizeHandle, 'move'>;
  readonly point: Point;
}

function resizeHandles(window: Rect): readonly HandlePosition[] {
  const middleX = (window.xmin + window.xmax) / 2;
  const middleY = (window.ymin + window.ymax) / 2;
  return [
    { handle: 'nw', point: { x: window.xmin, y: window.ymax } },
    { handle: 'n', point: { x: middleX, y: window.ymax } },
    { handle: 'ne', point: { x: window.xmax, y: window.ymax } },
    { handle: 'e', point: { x: window.xmax, y: middleY } },
    { handle: 'se', point: { x: window.xmax, y: window.ymin } },
    { handle: 's', point: { x: middleX, y: window.ymin } },
    { handle: 'sw', point: { x: window.xmin, y: window.ymin } },
    { handle: 'w', point: { x: window.xmin, y: middleY } },
  ];
}

export function Workspace(props: WorkspaceProps) {
  const {
    window, lines, polygons, lineResults, polygonResults, selection, activeTool, lineStart,
    polygonDraft, onSelect, onCanvasClick, onWindowChange, onWindowGestureStart,
    onWindowGestureEnd, onCoordinateReadout,
  } = props;
  const svgRef = useRef<SVGSVGElement>(null);
  const gestureRef = useRef<GestureStart | null>(null);
  const [cursorPoint, setCursorPoint] = useState<Point | null>(null);

  function startWindowGesture(event: PointerEvent<SVGElement>, handle: ResizeHandle) {
    event.preventDefault();
    event.stopPropagation();
    const svg = svgRef.current;
    if (svg === null) return;
    const pointer = screenToWorld(event.clientX, event.clientY, svg.getBoundingClientRect());
    gestureRef.current = { handle, pointer, initialWindow: window };
    onWindowGestureStart();
    svg.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: PointerEvent<SVGSVGElement>) {
    const point = onCanvasPointer(event);
    if (point !== null) {
      setCursorPoint(point);
      onCoordinateReadout(point);
    }
    if (gestureRef.current !== null && point !== null) {
      onWindowChange(nextWindowFromGesture(gestureRef.current, point));
    }
  }

  function handlePointerUp(event: PointerEvent<SVGSVGElement>) {
    if (gestureRef.current !== null) {
      gestureRef.current = null;
      if (svgRef.current?.hasPointerCapture(event.pointerId)) svgRef.current.releasePointerCapture(event.pointerId);
      onWindowGestureEnd();
    }
  }

  function handleCanvasClick(event: PointerEvent<SVGSVGElement>) {
    if (gestureRef.current !== null) return;
    const point = onCanvasPointer(event);
    if (point !== null) onCanvasClick(point);
  }

  const windowTopLeft = worldToCanvas({ x: window.xmin, y: window.ymax });
  const windowWidth = (window.xmax - window.xmin) * WORLD_SCALE;
  const windowHeight = (window.ymax - window.ymin) * WORLD_SCALE;
  const gridX: number[] = [];
  const gridY: number[] = [];
  for (let x = -20; x <= 20; x += 2) gridX.push(x);
  for (let y = -12; y <= 12; y += 2) gridY.push(y);
  const handles = resizeHandles(window);

  return (
    <section className={`workspace-card ${activeTool === 'window' ? 'window-tool-active' : ''}`} aria-label="Drawing workspace">
      <div className="workspace-topline">
        <div className="workspace-title">
          <span className="eyebrow">WORLD COORDINATES</span>
          <h2>Clipping workspace</h2>
        </div>
        <span className="axis-note"><span className="axis-chip">Y ↑</span> X → &nbsp;·&nbsp; inclusive boundaries</span>
      </div>

      <div className="canvas-wrap">
        <svg
          ref={svgRef}
          className="world-canvas"
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          role="img"
          aria-label="Interactive Cartesian drawing canvas with lines, polygons and a draggable clipping window"
          onClick={handleCanvasClick}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => {
            if (gestureRef.current === null) {
              setCursorPoint(null);
              onCoordinateReadout(null);
            }
          }}
        >
          <defs>
            <pattern id="minor-grid" width={WORLD_SCALE} height={WORLD_SCALE} patternUnits="userSpaceOnUse">
              <path d={`M ${WORLD_SCALE} 0 L 0 0 0 ${WORLD_SCALE}`} className="minor-grid-line" />
            </pattern>
          </defs>
          <rect x="0" y="0" width={SVG_WIDTH} height={SVG_HEIGHT} fill="url(#minor-grid)" />
          <g className="grid-lines" aria-hidden="true">
            {gridX.map((x) => {
              const screen = worldToCanvas({ x, y: 0 });
              return <line key={`gx${x}`} x1={screen.x} y1="20" x2={screen.x} y2="600" className={x === 0 ? 'axis-line' : 'major-grid-line'} />;
            })}
            {gridY.map((y) => {
              const screen = worldToCanvas({ x: 0, y });
              return <line key={`gy${y}`} x1="28" y1={screen.y} x2="972" y2={screen.y} className={y === 0 ? 'axis-line' : 'major-grid-line'} />;
            })}
            {gridX.filter((x) => x !== 0).map((x) => {
              const screen = worldToCanvas({ x, y: 0 });
              return <text key={`lx${x}`} x={screen.x} y="326" className="axis-label" textAnchor="middle">{x}</text>;
            })}
            {gridY.filter((y) => y !== 0).map((y) => {
              const screen = worldToCanvas({ x: 0, y });
              return <text key={`ly${y}`} x="488" y={screen.y + 3} className="axis-label" textAnchor="end">{y}</text>;
            })}
          </g>

          {polygons.map((polygon) => {
            const selected = selection?.kind === 'polygon' && selection.id === polygon.id;
            const clipped = polygonResults.get(polygon.id)?.vertices ?? [];
            const kind = polygonResults.get(polygon.id)?.vertices.length ?? 0;
            return (
              <g
                key={polygon.id}
                className={`geometry-object ${selected ? 'is-selected' : ''}`}
                onClick={(event) => {
                  if (activeTool === 'select') {
                    event.stopPropagation();
                    onSelect({ kind: 'polygon', id: polygon.id });
                  }
                }}
              >
                <polygon points={pointList(polygon.vertices)} className={`original-polygon ${selected ? 'selected-original' : ''}`} />
                {kind >= 3 && <polygon points={pointList(clipped)} className={`clipped-polygon ${selected ? 'selected-clipped' : ''}`} />}
                {kind === 2 && (() => {
                  const first = clipped[0];
                  const second = clipped[1];
                  if (first === undefined || second === undefined) return null;
                  const a = worldToCanvas(first); const b = worldToCanvas(second);
                  return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="clipped-polygon-degenerate" />;
                })()}
                {kind === 1 && (() => {
                  const first = clipped[0];
                  if (first === undefined) return null;
                  const p = worldToCanvas(first);
                  return <circle cx={p.x} cy={p.y} r="4" className="clip-point polygon-contact" />;
                })()}
              </g>
            );
          })}

          {lines.map((line) => {
            const selected = selection?.kind === 'line' && selection.id === line.id;
            const originalStart = worldToCanvas(line.start);
            const originalEnd = worldToCanvas(line.end);
            const result = lineResults.get(line.id);
            return (
              <g
                key={line.id}
                className={`geometry-object ${selected ? 'is-selected' : ''}`}
                onClick={(event) => {
                  if (activeTool === 'select') {
                    event.stopPropagation();
                    onSelect({ kind: 'line', id: line.id });
                  }
                }}
              >
                <line x1={originalStart.x} y1={originalStart.y} x2={originalEnd.x} y2={originalEnd.y} className={`original-line ${selected ? 'selected-original-line' : ''}`} />
                <line x1={originalStart.x} y1={originalStart.y} x2={originalEnd.x} y2={originalEnd.y} className="line-hit-target" />
                {clippedLinePath(result, selected)}
                {result?.trace.filter((step) => step.decision === 'clip' && step.updatedPoint !== undefined).map((step, index) => {
                  const updatedPoint = step.updatedPoint;
                  if (updatedPoint === undefined) return null;
                  const point = worldToCanvas(updatedPoint);
                  return <g key={`${line.id}-intersection-${index}`}><circle cx={point.x} cy={point.y} r="5" className="intersection-ring" /><circle cx={point.x} cy={point.y} r="2" className="intersection-dot" /></g>;
                })}
                {selected && <text x={(originalStart.x + originalEnd.x) / 2 + 6} y={(originalStart.y + originalEnd.y) / 2 - 10} className="geometry-label">{line.label}</text>}
              </g>
            );
          })}

          <rect
            x={windowTopLeft.x}
            y={windowTopLeft.y}
            width={windowWidth}
            height={windowHeight}
            className={`clip-window ${activeTool === 'window' ? 'clip-window-draggable' : ''}`}
            onPointerDown={activeTool === 'window' ? (event) => startWindowGesture(event, 'move') : undefined}
            aria-label="Clipping window"
          />
          <text x={windowTopLeft.x + 9} y={windowTopLeft.y + 17} className="window-label">CLIPPING WINDOW</text>
          {activeTool === 'window' && handles.map(({ handle, point }) => {
            const screen = worldToCanvas(point);
            return (
              <rect
                key={handle}
                x={screen.x - 5}
                y={screen.y - 5}
                width="10"
                height="10"
                rx="2"
                className="resize-handle"
                style={{ cursor: handleCursor(handle) }}
                onPointerDown={(event) => startWindowGesture(event, handle)}
                aria-label={`${handle} resize handle`}
              />
            );
          })}

          {lineStart !== null && (() => {
            const start = worldToCanvas(lineStart);
            return <circle cx={start.x} cy={start.y} r="5" className="draft-point" />;
          })()}
          {polygonDraft.length > 0 && <>
            <polyline points={pointList(polygonDraft)} className="polygon-draft-line" />
            {polygonDraft.map((point, index) => {
              const screen = worldToCanvas(point);
              return <circle key={`draft${index}`} cx={screen.x} cy={screen.y} r="4" className="draft-point" />;
            })}
          </>}
          {cursorPoint !== null && activeTool !== 'select' && (
            <g className="cursor-crosshair" aria-hidden="true">
              <Crosshair x={worldToCanvas(cursorPoint).x - 7} y={worldToCanvas(cursorPoint).y - 7} size={14} />
            </g>
          )}
        </svg>

        <div className="canvas-legend" aria-label="Drawing legend">
          <span><i className="legend-line original" /> Original geometry</span>
          <span><i className="legend-line clipped" /> Visible result</span>
          <span><i className="legend-window" /> Clipping window</span>
          <span><i className="legend-point" /> Intersection</span>
        </div>
        <div className="coordinate-readout" aria-live="polite">
          <Crosshair size={13} aria-hidden="true" />
          {cursorPoint === null ? <span>Move over canvas for coordinates</span> : <code>x {cursorPoint.x.toFixed(2)} &nbsp; y {cursorPoint.y.toFixed(2)}</code>}
        </div>
      </div>
    </section>
  );
}
