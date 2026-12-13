import { X } from "lucide-react";
import { ActionMenu } from "./ActionMenu";
import type { CohenSutherlandResult } from "../algorithms/cohenSutherland";
import type { SutherlandHodgmanResult } from "../algorithms/sutherlandHodgman";
import { NumericScrubber } from "./NumericScrubber";
import { createViewportTransform } from "../geometry/viewportMapping";
import type {
  LineSegment,
  Point,
  PolygonGeometry,
  Rect,
  Selection,
} from "../types/geometry";

interface ViewportPanelProps {
  readonly window: Rect;
  readonly lines: readonly LineSegment[];
  readonly polygons: readonly PolygonGeometry[];
  readonly lineResults: ReadonlyMap<string, CohenSutherlandResult>;
  readonly polygonResults: ReadonlyMap<string, SutherlandHodgmanResult>;
  readonly selection: Selection;
  readonly width: number;
  readonly height: number;
  readonly onDimensionsChange: (dimensions: {
    width: number;
    height: number;
  }) => void;
  readonly onEditStart: () => void;
  readonly onOpenProjection?: () => void;
  readonly onCloseProjection?: () => void;
  readonly projectionError?: string;
  readonly embedded?: boolean;
  readonly projection?: boolean;
}

function mappedCoordinates(
  points: readonly Point[],
  transform: ReturnType<typeof createViewportTransform>,
): string {
  return points
    .map((point) => {
      const mapped = transform.mapPoint(point);
      return `${mapped.x.toFixed(1)},${mapped.y.toFixed(1)}`;
    })
    .join(" ");
}

export function ViewportPanel(props: ViewportPanelProps) {
  const {
    window,
    lines,
    polygons,
    lineResults,
    polygonResults,
    selection,
    width,
    height,
    onDimensionsChange,
    onEditStart,
    onOpenProjection,
    onCloseProjection,
    projectionError,
    embedded = false,
    projection = false,
  } = props;
  const viewport = { vx: 22, vy: 20, width, height };
  const transform = createViewportTransform(window, viewport);
  const selectedLine =
    selection?.kind === "line"
      ? lines.find((line) => line.id === selection.id)
      : undefined;
  const selectedPolygon =
    selection?.kind === "polygon"
      ? polygons.find((polygon) => polygon.id === selection.id)
      : undefined;
  let selectedWorldPoints: readonly Point[] = [];
  if (selectedLine !== undefined) {
    const segment = lineResults.get(selectedLine.id)?.segment;
    if (segment !== null && segment !== undefined)
      selectedWorldPoints = [segment.start, segment.end];
  } else if (selectedPolygon !== undefined) {
    selectedWorldPoints =
      polygonResults.get(selectedPolygon.id)?.vertices ?? [];
  }
  const selectedMappedPoints = transform.mapPoints(selectedWorldPoints);
  const svgWidth = width + 44;
  const svgHeight = height + 40;

  return (
    <section
      className={`viewport-card ${projection ? "is-projection" : ""}`}
      aria-label={projection ? "Viewport output projection" : "Viewport output"}
    >
      {!embedded && !projection && (
        <div className="panel-heading-row">
          <div>
            <span className="eyebrow">Destination space</span>
            <h2>Viewport output</h2>
          </div>
          <span className="space-badge">Screen coordinates · y ↓</span>
        </div>
      )}
      {projection && (
        <div className="viewport-projection-header">
          <div>
            <span className="eyebrow">ClipLab · presentation</span>
            <h1>Viewport output</h1>
          </div>
          {onCloseProjection !== undefined && (
            <button
              className="icon-button"
              type="button"
              aria-label="Close projection window"
              title="Close projection window"
              onClick={onCloseProjection}
            >
              <X size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <div className="viewport-stage">
        <svg
          className="viewport-svg"
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          role="img"
          aria-label="Clipped geometry mapped to the destination viewport"
        >
          <defs>
            <pattern
              id="viewport-grid"
              width="20"
              height="20"
              patternUnits="userSpaceOnUse"
            >
              <path d="M 20 0 L 0 0 0 20" className="viewport-grid-line" />
            </pattern>
          </defs>
          <rect
            x="0"
            y="0"
            width={svgWidth}
            height={svgHeight}
            fill="url(#viewport-grid)"
          />
          <rect
            x={viewport.vx}
            y={viewport.vy}
            width={width}
            height={height}
            className="viewport-boundary"
          />
          {lines.map((line) => {
            const clipped = lineResults.get(line.id)?.segment;
            if (clipped === null || clipped === undefined) return null;
            const start = transform.mapPoint(clipped.start);
            const end = transform.mapPoint(clipped.end);
            const selected =
              selection?.kind === "line" && selection.id === line.id;
            return (
              <line
                key={line.id}
                x1={start.x}
                y1={start.y}
                x2={end.x}
                y2={end.y}
                className={`viewport-line ${selected ? "viewport-selected" : ""}`}
              />
            );
          })}
          {polygons.map((polygon) => {
            const clipped = polygonResults.get(polygon.id)?.vertices ?? [];
            if (clipped.length === 0) return null;
            const mapped = mappedCoordinates(clipped, transform);
            const selected =
              selection?.kind === "polygon" && selection.id === polygon.id;
            if (clipped.length === 1) {
              const firstPoint = clipped[0];
              if (firstPoint === undefined) return null;
              const point = transform.mapPoint(firstPoint);
              return (
                <circle
                  key={polygon.id}
                  cx={point.x}
                  cy={point.y}
                  r="3"
                  className={`viewport-point ${selected ? "viewport-selected-point" : ""}`}
                />
              );
            }
            return (
              <polygon
                key={polygon.id}
                points={mapped}
                className={`viewport-polygon ${selected ? "viewport-selected-polygon" : ""}`}
              />
            );
          })}
        </svg>
        <div className="viewport-origin-label">
          origin (22, 20) · screen y ↓
        </div>
      </div>

      <footer className="viewport-footer">
        <div className="viewport-quick-readout">
          <span>
            Window{" "}
            <b>
              {window.xmax - window.xmin} × {window.ymax - window.ymin}
            </b>{" "}
            world units
          </span>
          <div className="scale-factors">
            <span>
              <b>sₓ</b> {transform.sx.toFixed(3)} <small>px / unit</small>
            </span>
            <span>
              <b>sᵧ</b> {transform.sy.toFixed(3)} <small>px / unit</small>
            </span>
          </div>
        </div>
        <div className="viewport-footer-controls">
          {onOpenProjection !== undefined && (
            <ActionMenu
              label="More viewport actions"
              className="viewport-actions-trigger"
              items={[{ label: "Open projection", onSelect: onOpenProjection }]}
            />
          )}
          <div className="viewport-controls" aria-label="Viewport dimensions">
            <NumericScrubber
              label="W"
              value={width}
              min={80}
              max={680}
              step={1}
              pixelsPerUnit={4}
              precision={0}
              unit="px"
              onScrubStart={onEditStart}
              onEditStart={onEditStart}
              onChange={(nextWidth) =>
                onDimensionsChange({ width: Math.round(nextWidth), height })
              }
            />
            <NumericScrubber
              label="H"
              value={height}
              min={60}
              max={420}
              step={1}
              pixelsPerUnit={4}
              precision={0}
              unit="px"
              onScrubStart={onEditStart}
              onEditStart={onEditStart}
              onChange={(nextHeight) =>
                onDimensionsChange({ width, height: Math.round(nextHeight) })
              }
            />
          </div>
        </div>
        <details className="viewport-mapping-details">
          <summary>Mapping details</summary>
          <div className="transform-summary">
            <div className="formula-strip">
              <code>xᵥ = 22 + (xw − xmin) · sₓ</code>
              <code>yᵥ = 20 + (ymax − yw) · sᵧ</code>
            </div>
            <p className="mapping-dimensions">
              Viewport {width} × {height} px · world window{" "}
              {window.xmax - window.xmin} × {window.ymax - window.ymin}
            </p>
            {selectedWorldPoints.length > 0 && (
              <div className="mapped-points" aria-live="polite">
                <span>Selected mapped coordinates</span>
                {selectedWorldPoints.map((world, index) => {
                  const mapped = selectedMappedPoints[index];
                  if (mapped === undefined) return null;
                  return (
                    <code key={`${world.x}-${world.y}-${index}`}>
                      ({world.x.toFixed(2)}, {world.y.toFixed(2)}) → (
                      {mapped.x.toFixed(2)}, {mapped.y.toFixed(2)})
                    </code>
                  );
                })}
              </div>
            )}
          </div>
        </details>
        {projectionError !== undefined && (
          <p className="projection-error" role="alert">
            {projectionError}
          </p>
        )}
      </footer>
    </section>
  );
}
