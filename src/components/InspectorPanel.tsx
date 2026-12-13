import { useState } from "react";
import {
  ChevronRight,
  LockKeyhole,
  LockKeyholeOpen,
  RotateCcw,
} from "lucide-react";
import type { CohenSutherlandResult } from "../algorithms/cohenSutherland";
import type { SutherlandHodgmanResult } from "../algorithms/sutherlandHodgman";
import { NumericScrubber } from "./NumericScrubber";
import { getObjectBounds } from "../geometry/objectTransform";
import { removeDuplicateVertices } from "../geometry/validation";
import type {
  LineSegment,
  Point,
  PolygonGeometry,
  Rect,
  Selection,
} from "../types/geometry";
import type { ObjectBounds } from "../geometry/objectTransform";

interface InspectorPanelProps {
  readonly window: Rect;
  readonly lines: readonly LineSegment[];
  readonly polygons: readonly PolygonGeometry[];
  readonly selection: Selection;
  readonly lineResults: ReadonlyMap<string, CohenSutherlandResult>;
  readonly polygonResults: ReadonlyMap<string, SutherlandHodgmanResult>;
  readonly onWindowChange: (window: Rect) => void;
  readonly onLineEdit: (id: string, start: Point, end: Point) => void;
  readonly onPolygonVertexEdit: (
    id: string,
    index: number,
    point: Point,
  ) => void;
  readonly onObjectBoundsChange: (id: string, bounds: ObjectBounds) => void;
  readonly onSelect: (selection: Selection) => void;
  readonly onEditStart: () => void;
  readonly onResetWindow: () => void;
  readonly onCollapse: () => void;
}

interface GeometryFieldProps {
  readonly label: string;
  readonly value: number;
  readonly onChange: (value: number) => void;
  readonly onEditStart: () => void;
  readonly min?: number;
  readonly disabled?: boolean;
  readonly step?: number;
  readonly pixelsPerUnit?: number;
  readonly precision?: number;
  readonly unit?: string;
}

function GeometryField({
  label,
  value,
  onChange,
  onEditStart,
  min,
  disabled,
  step,
  pixelsPerUnit,
  precision,
  unit = "",
}: GeometryFieldProps) {
  return (
    <NumericScrubber
      label={label}
      value={value}
      onChange={onChange}
      onScrubStart={onEditStart}
      onEditStart={onEditStart}
      {...(min === undefined ? {} : { min })}
      {...(step === undefined ? {} : { step })}
      {...(pixelsPerUnit === undefined ? {} : { pixelsPerUnit })}
      {...(precision === undefined ? {} : { precision })}
      unit={unit}
      {...(disabled === undefined ? {} : { disabled })}
    />
  );
}

function CoordinatePair({
  point,
  prefix,
  onChange,
  onEditStart,
}: {
  readonly point: Point;
  readonly prefix: string;
  readonly onChange: (point: Point) => void;
  readonly onEditStart: () => void;
}) {
  return (
    <div className="coordinate-pair">
      <GeometryField
        label={`${prefix} X`}
        value={point.x}
        onChange={(x) => onChange({ ...point, x })}
        onEditStart={onEditStart}
        step={1}
        unit="u"
      />
      <GeometryField
        label={`${prefix} Y`}
        value={point.y}
        onChange={(y) => onChange({ ...point, y })}
        onEditStart={onEditStart}
        step={1}
        unit="u"
      />
    </div>
  );
}

export function InspectorPanel({
  window,
  lines,
  polygons,
  selection,
  lineResults,
  polygonResults,
  onWindowChange,
  onLineEdit,
  onPolygonVertexEdit,
  onObjectBoundsChange,
  onSelect,
  onEditStart,
  onResetWindow,
  onCollapse,
}: InspectorPanelProps) {
  const [windowError, setWindowError] = useState<string | null>(null);
  const [ratioLocked, setRatioLocked] = useState(false);
  const selectedLine =
    selection?.kind === "line"
      ? lines.find((line) => line.id === selection.id)
      : undefined;
  const selectedPolygon =
    selection?.kind === "polygon"
      ? polygons.find((polygon) => polygon.id === selection.id)
      : undefined;
  const selectedGeometry = selectedLine ?? selectedPolygon;
  const selectedBounds =
    selectedGeometry === undefined
      ? undefined
      : getObjectBounds(selectedGeometry);
  const lineResult =
    selectedLine === undefined ? undefined : lineResults.get(selectedLine.id);
  const polygonResult =
    selectedPolygon === undefined
      ? undefined
      : polygonResults.get(selectedPolygon.id);

  function changeWindowPosition(axis: "x" | "y", value: number) {
    const width = window.xmax - window.xmin;
    const height = window.ymax - window.ymin;
    const next =
      axis === "x"
        ? { ...window, xmin: value, xmax: value + width }
        : { ...window, ymax: value, ymin: value - height };
    setWindowError(null);
    onWindowChange(next);
  }

  function changeWindowDimension(dimension: "width" | "height", value: number) {
    if (value <= 0) {
      setWindowError("Window width and height must stay above zero.");
      return;
    }
    const next =
      dimension === "width"
        ? { ...window, xmax: window.xmin + value }
        : { ...window, ymin: window.ymax - value };
    setWindowError(null);
    onWindowChange(next);
  }

  function changeObjectBounds(key: keyof ObjectBounds, value: number) {
    if (selectedGeometry === undefined || selectedBounds === undefined) return;
    let next: ObjectBounds = { ...selectedBounds, [key]: value };
    if (
      ratioLocked &&
      selectedBounds.width > 1e-9 &&
      selectedBounds.height > 1e-9
    ) {
      const ratio = selectedBounds.width / selectedBounds.height;
      if (key === "width") next = { ...next, height: value / ratio };
      if (key === "height") next = { ...next, width: value * ratio };
    }
    onObjectBoundsChange(selectedGeometry.id, next);
  }

  function coordinateEditStart() {
    onEditStart();
    setWindowError(null);
  }

  return (
    <aside className="inspector-panel" aria-label="Properties inspector">
      <div className="inspector-title-row">
        <div>
          <span className="eyebrow">Properties</span>
          <h2>Inspector</h2>
        </div>
        <div className="inspector-title-actions">
          <span className="object-count">{lines.length + polygons.length}</span>
          <button
            className="icon-button subtle"
            type="button"
            aria-label="Collapse properties inspector"
            title="Collapse inspector"
            onClick={onCollapse}
          >
            <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </div>

      <section className="inspector-section window-properties">
        <div className="section-heading">
          <div>
            <span className="eyebrow">World space</span>
            <h3>Clipping window</h3>
          </div>
          <button
            className="icon-button subtle"
            type="button"
            aria-label="Reset clipping window"
            title="Reset window"
            onClick={onResetWindow}
          >
            <RotateCcw size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
        <div className="property-grid window-property-grid">
          <GeometryField
            label="X"
            value={window.xmin}
            onChange={(value) => changeWindowPosition("x", value)}
            onEditStart={coordinateEditStart}
            step={1}
            unit="u"
          />
          <GeometryField
            label="Y · top"
            value={window.ymax}
            onChange={(value) => changeWindowPosition("y", value)}
            onEditStart={coordinateEditStart}
            step={1}
            unit="u"
          />
          <GeometryField
            label="W"
            value={window.xmax - window.xmin}
            onChange={(value) => changeWindowDimension("width", value)}
            onEditStart={coordinateEditStart}
            min={0.01}
            step={1}
            unit="u"
          />
          <GeometryField
            label="H"
            value={window.ymax - window.ymin}
            onChange={(value) => changeWindowDimension("height", value)}
            onEditStart={coordinateEditStart}
            min={0.01}
            step={1}
            unit="u"
          />
        </div>
        <details className="advanced-properties">
          <summary>Window edges</summary>
          <div className="edge-values">
            <code>xmin {window.xmin.toFixed(2)}</code>
            <code>xmax {window.xmax.toFixed(2)}</code>
            <code>ymin {window.ymin.toFixed(2)}</code>
            <code>ymax {window.ymax.toFixed(2)}</code>
          </div>
        </details>
        {windowError !== null && (
          <p className="field-error" role="alert">
            {windowError}
          </p>
        )}
      </section>

      <section className="inspector-section selection-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Selection</span>
            <h3>{selectedGeometry?.label ?? "Nothing selected"}</h3>
          </div>
          {selectedLine !== undefined && lineResult !== undefined && (
            <span className={`result-pill ${lineResult.status}`}>
              {lineResult.status}
            </span>
          )}
          {selectedPolygon !== undefined && (
            <span className="vertex-count">
              {selectedPolygon.vertices.length} vertices
            </span>
          )}
        </div>
        <div className="object-list" aria-label="Drawing objects">
          {lines.map((line) => (
            <button
              key={line.id}
              className={`object-row ${selection?.kind === "line" && selection.id === line.id ? "active" : ""}`}
              type="button"
              aria-pressed={
                selection?.kind === "line" && selection.id === line.id
              }
              onClick={() => onSelect({ kind: "line", id: line.id })}
            >
              <span className="object-marker line-marker" aria-hidden="true" />
              <span>{line.label}</span>
              <span
                className={`status-dot ${lineResults.get(line.id)?.status === "accepted" ? "status-accepted" : "status-rejected"}`}
              />
            </button>
          ))}
          {polygons.map((polygon) => (
            <button
              key={polygon.id}
              className={`object-row ${selection?.kind === "polygon" && selection.id === polygon.id ? "active" : ""}`}
              type="button"
              aria-pressed={
                selection?.kind === "polygon" && selection.id === polygon.id
              }
              onClick={() => onSelect({ kind: "polygon", id: polygon.id })}
            >
              <span
                className="object-marker polygon-marker"
                aria-hidden="true"
              />
              <span>{polygon.label}</span>
              <span className="vertex-count">{polygon.vertices.length}v</span>
            </button>
          ))}
        </div>

        {selectedGeometry !== undefined && selectedBounds !== undefined && (
          <>
            <div className="object-transform-heading">
              <span>
                Bounds <small>world units</small>
              </span>
              {selectedBounds.width > 1e-9 && selectedBounds.height > 1e-9 && (
                <button
                  className={`ratio-lock ${ratioLocked ? "locked" : ""}`}
                  type="button"
                  aria-pressed={ratioLocked}
                  onClick={() => setRatioLocked((locked) => !locked)}
                  title={
                    ratioLocked ? "Unlock aspect ratio" : "Lock aspect ratio"
                  }
                >
                  {ratioLocked ? (
                    <LockKeyhole size={16} strokeWidth={1.5} />
                  ) : (
                    <LockKeyholeOpen size={16} strokeWidth={1.5} />
                  )}
                  <span>Ratio</span>
                </button>
              )}
            </div>
            <div className="property-grid object-property-grid">
              <GeometryField
                label="X"
                value={selectedBounds.x}
                onChange={(value) => changeObjectBounds("x", value)}
                onEditStart={onEditStart}
                step={1}
                unit="u"
              />
              <GeometryField
                label="Y · top"
                value={selectedBounds.y}
                onChange={(value) => changeObjectBounds("y", value)}
                onEditStart={onEditStart}
                step={1}
                unit="u"
              />
              <GeometryField
                label="W"
                value={selectedBounds.width}
                onChange={(value) => changeObjectBounds("width", value)}
                onEditStart={onEditStart}
                min={0}
                step={1}
                unit="u"
              />
              <GeometryField
                label="H"
                value={selectedBounds.height}
                onChange={(value) => changeObjectBounds("height", value)}
                onEditStart={onEditStart}
                min={0}
                step={1}
                unit="u"
              />
            </div>
          </>
        )}

        {selectedLine !== undefined && lineResult !== undefined && (
          <div className="selection-summary">
            <b>
              {lineResult.status === "accepted"
                ? "Visible segment"
                : "No visible segment"}
            </b>
            {lineResult.segment !== null && (
              <code>{`(${lineResult.segment.start.x.toFixed(2)}, ${lineResult.segment.start.y.toFixed(2)}) → (${lineResult.segment.end.x.toFixed(2)}, ${lineResult.segment.end.y.toFixed(2)})`}</code>
            )}
          </div>
        )}
        {selectedPolygon !== undefined && polygonResult !== undefined && (
          <div className="selection-summary">
            <b>Clipped vertices · {polygonResult.vertices.length}</b>
            <code>
              {polygonResult.vertices
                .map(
                  (point) => `(${point.x.toFixed(1)}, ${point.y.toFixed(1)})`,
                )
                .join(" · ") || "No visible result"}
            </code>
          </div>
        )}

        {selectedLine !== undefined && (
          <details className="advanced-properties coordinate-details">
            <summary>Endpoint coordinates</summary>
            <CoordinatePair
              point={selectedLine.start}
              prefix="P1"
              onEditStart={coordinateEditStart}
              onChange={(point) =>
                onLineEdit(selectedLine.id, point, selectedLine.end)
              }
            />
            <CoordinatePair
              point={selectedLine.end}
              prefix="P2"
              onEditStart={coordinateEditStart}
              onChange={(point) =>
                onLineEdit(selectedLine.id, selectedLine.start, point)
              }
            />
          </details>
        )}
        {selectedPolygon !== undefined && (
          <details className="advanced-properties coordinate-details">
            <summary>Vertex coordinates</summary>
            <div className="vertex-editor">
              {selectedPolygon.vertices.map((vertex, index) => (
                <CoordinatePair
                  key={`${selectedPolygon.id}-${index}`}
                  point={vertex}
                  prefix={`V${index + 1}`}
                  onEditStart={coordinateEditStart}
                  onChange={(point) =>
                    onPolygonVertexEdit(selectedPolygon.id, index, point)
                  }
                />
              ))}
            </div>
          </details>
        )}
      </section>
    </aside>
  );
}

export function isPolygonEditValid(vertices: readonly Point[]): boolean {
  return removeDuplicateVertices(vertices).length >= 3;
}
