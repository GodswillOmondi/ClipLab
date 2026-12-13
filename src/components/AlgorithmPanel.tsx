import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Pause, Play, RotateCcw } from 'lucide-react';
import { formatRegionCode, RegionCode } from '../algorithms/cohenSutherland';
import type { CohenSutherlandResult, CohenSutherlandStep } from '../algorithms/cohenSutherland';
import type { PolygonBoundaryStep, SutherlandHodgmanResult } from '../algorithms/sutherlandHodgman';
import type { LineSegment, Point, PolygonGeometry, Rect, Selection, Viewport } from '../types/geometry';
import { createViewportTransform } from '../geometry/viewportMapping';

export type AlgorithmTab = 'line' | 'polygon' | 'viewport' | 'explanation';

interface AlgorithmPanelProps {
  readonly window: Rect;
  readonly lines: readonly LineSegment[];
  readonly polygons: readonly PolygonGeometry[];
  readonly selection: Selection;
  readonly lineResults: ReadonlyMap<string, CohenSutherlandResult>;
  readonly polygonResults: ReadonlyMap<string, SutherlandHodgmanResult>;
  readonly lineStepIndex: number;
  readonly polygonStepIndex: number;
  readonly viewport: Viewport;
  readonly onLineStepChange: (index: number) => void;
  readonly onPolygonStepChange: (index: number) => void;
  readonly activeTab?: AlgorithmTab;
  readonly onActiveTabChange?: (tab: AlgorithmTab) => void;
  readonly embedded?: boolean;
}

const tabs: readonly { id: AlgorithmTab; label: string }[] = [
  { id: 'line', label: 'Line clipping' },
  { id: 'polygon', label: 'Polygon clipping' },
  { id: 'viewport', label: 'Viewport transform' },
  { id: 'explanation', label: 'Concept guide' },
];

function codeBits(code: number) {
  return [
    { label: 'Left', value: RegionCode.LEFT },
    { label: 'Right', value: RegionCode.RIGHT },
    { label: 'Bottom', value: RegionCode.BOTTOM },
    { label: 'Top', value: RegionCode.TOP },
  ].filter((bit) => (code & bit.value) !== 0).map((bit) => bit.label);
}

function fmt(point: Point): string {
  return `(${point.x.toFixed(3)}, ${point.y.toFixed(3)})`;
}

function TraceControls({
  index, count, onChange, isPlaying, onPlay, onPause, label,
}: {
  readonly index: number;
  readonly count: number;
  readonly onChange: (index: number) => void;
  readonly isPlaying: boolean;
  readonly onPlay: () => void;
  readonly onPause: () => void;
  readonly label: string;
}) {
  return (
    <div className="trace-controls" aria-label={`${label} walkthrough controls`}>
      <div className="step-counter"><b>{Math.min(index + 1, count)}</b><span>of {count || 1}</span></div>
      <div className="trace-control-buttons">
        <button className="icon-button trace-button" type="button" aria-label="Previous step" title="Previous step" disabled={index <= 0 || count === 0} onClick={() => onChange(Math.max(0, index - 1))}>
          <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
        {isPlaying
          ? <button className="icon-button trace-button" type="button" aria-label="Pause steps" title="Pause" onClick={onPause}><Pause size={16} strokeWidth={1.5} aria-hidden="true" /></button>
          : <button className="icon-button trace-button play-button" type="button" aria-label="Play steps" title="Play" disabled={count === 0 || index >= count - 1} onClick={onPlay}><Play size={16} strokeWidth={1.5} aria-hidden="true" /></button>}
        <button className="icon-button trace-button" type="button" aria-label="Next step" title="Next step" disabled={index >= count - 1} onClick={() => onChange(Math.min(count - 1, index + 1))}>
          <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
        <button className="icon-button trace-button" type="button" aria-label="Reset steps" title="Reset steps" disabled={count === 0 || index === 0} onClick={() => onChange(0)}>
          <RotateCcw size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function RegionCodeCard({ label, code }: { readonly label: string; readonly code: number }) {
  const bits = codeBits(code);
  return (
    <div className="region-code-card">
      <span>{label}</span>
      <code>{formatRegionCode(code)}</code>
      <small>{bits.length === 0 ? 'Inside' : bits.join(' · ')}</small>
    </div>
  );
}

function LineTrace({ step, count }: { readonly step: CohenSutherlandStep | undefined; readonly count: number }) {
  if (step === undefined) return <div className="empty-trace">Select a line to build its Cohen–Sutherland trace.</div>;
  const decision = step.decision === 'accept' ? 'Accepted' : step.decision === 'reject' ? 'Rejected' : 'Clip step';
  return (
    <div className="line-trace-content">
      <div className={`decision-banner ${step.decision}`}>
        <span className="decision-led" />
        <strong>{decision}</strong>
        <span>Iteration {step.iteration} / {count}</span>
      </div>

      <div className="endpoint-summary">
        <div><span className="endpoint-symbol">P₁</span><code>{fmt(step.start)}</code><RegionCodeCard label="Outcode" code={step.startCode} /></div>
        <div><span className="endpoint-symbol">P₂</span><code>{fmt(step.end)}</code><RegionCodeCard label="Outcode" code={step.endCode} /></div>
      </div>

      <div className="bitwise-row">
        <div><span>P₁ OR P₂</span><code>{formatRegionCode(step.bitwiseOr)}</code><small>{step.bitwiseOr === 0 ? '0 → trivially accept' : 'non-zero → continue'}</small></div>
        <div><span>P₁ AND P₂</span><code>{formatRegionCode(step.bitwiseAnd)}</code><small>{step.bitwiseAnd !== 0 ? 'non-zero → trivially reject' : '0 → may intersect'}</small></div>
      </div>

      {step.decision === 'clip' && step.calculation !== undefined
        && step.updatedPoint !== undefined && step.updatedCode !== undefined && (
        <div className="calculation-block">
          <div className="calculation-heading"><span>Intersection</span><b>{step.endpoint === 'start' ? 'Replace P₁' : 'Replace P₂'} at {step.boundary?.replace(/^./, (character) => character.toUpperCase())}</b></div>
          <div className="formula-line"><code>{step.calculation.formula}</code></div>
          <div className="substitution-line"><span>Substitute current endpoints</span><code>{step.calculation.substitution}</code></div>
          <div className="updated-point"><span>Updated point</span><code>{fmt(step.updatedPoint)}</code><span className="updated-code">new outcode <b>{formatRegionCode(step.updatedCode)}</b></span></div>
        </div>
      )}
      {step.decision === 'accept' && <p className="trace-reason">The bitwise OR is zero, so both endpoints lie inside or on the inclusive window boundary. Accept the current segment.</p>}
      {step.decision === 'reject' && (
        <p className="trace-reason">{step.bitwiseAnd !== 0 ? 'Both outcodes share an outside bit, so the segment cannot enter the window.' : 'The segment did not converge to an intersection within the safety limit.'}</p>
      )}
    </div>
  );
}

function miniPoint(point: Point, bounds: { minX: number; maxX: number; minY: number; maxY: number; scale: number; left: number; top: number }): Point {
  return {
    x: bounds.left + (point.x - bounds.minX) * bounds.scale,
    y: 150 - bounds.top - (point.y - bounds.minY) * bounds.scale,
  };
}

function PolygonStepGraphic({ step, window }: { readonly step: PolygonBoundaryStep; readonly window: Rect }) {
  const allPoints = [...step.inputVertices, ...step.outputVertices, { x: window.xmin, y: window.ymin }, { x: window.xmax, y: window.ymax }];
  const minX = Math.min(...allPoints.map((point) => point.x));
  const maxX = Math.max(...allPoints.map((point) => point.x));
  const minY = Math.min(...allPoints.map((point) => point.y));
  const maxY = Math.max(...allPoints.map((point) => point.y));
  const rangeX = Math.max(maxX - minX, 1);
  const rangeY = Math.max(maxY - minY, 1);
  const scale = Math.min(190 / rangeX, 112 / rangeY);
  const drawnWidth = (window.xmax - window.xmin) * scale;
  const drawnHeight = (window.ymax - window.ymin) * scale;
  const originX = 120 - ((minX + maxX) / 2 - minX) * scale;
  const originY = 75 - rangeY * scale / 2;
  const mapBounds = { minX, maxX, minY, maxY, scale, left: originX, top: originY };
  const windowStart = miniPoint({ x: window.xmin, y: window.ymax }, mapBounds);
  const drawnPoints = (points: readonly Point[]) => points.map((point) => {
    const mapped = miniPoint(point, mapBounds);
    return `${mapped.x},${mapped.y}`;
  }).join(' ');

  return (
    <svg viewBox="0 0 240 150" className="polygon-step-graphic" role="img" aria-label={`Polygon before and after clipping against the ${step.boundary} boundary`}>
      <rect x="0" y="0" width="240" height="150" className="mini-canvas-bg" />
      <rect x={windowStart.x} y={windowStart.y} width={drawnWidth} height={drawnHeight} className="mini-window" />
      {step.inputVertices.length >= 3 && <polygon points={drawnPoints(step.inputVertices)} className="mini-input-polygon" />}
      {step.outputVertices.length >= 3 && <polygon points={drawnPoints(step.outputVertices)} className="mini-output-polygon" />}
      {step.outputVertices.length === 2 && <polyline points={drawnPoints(step.outputVertices)} className="mini-output-line" />}
      {step.outputVertices.length === 1 && (() => {
        const firstPoint = step.outputVertices[0];
        if (firstPoint === undefined) return null;
        const point = miniPoint(firstPoint, mapBounds);
        return <circle cx={point.x} cy={point.y} r="4" className="mini-output-point" />;
      })()}
    </svg>
  );
}

function PolygonTrace({ step, index, count, window }: { readonly step: PolygonBoundaryStep | undefined; readonly index: number; readonly count: number; readonly window: Rect }) {
  if (step === undefined) return <div className="empty-trace">Select a polygon to inspect its four boundary passes.</div>;
  const inputLabel = step.inputVertices.length === 0 ? 'empty polygon' : `${step.inputVertices.length} vertices`;
  const outputLabel = step.outputVertices.length === 0 ? 'empty' : `${step.outputVertices.length} vertices`;
  return (
    <div className="polygon-trace-content">
      <div className="polygon-boundary-heading">
        <div><span className="eyebrow">Boundary {index + 1} of {count}</span><h3>Clip against {step.boundary}</h3></div>
        <span className="boundary-axis">{step.boundary === 'left' || step.boundary === 'right' ? `x = ${step.boundary === 'left' ? window.xmin : window.xmax}` : `y = ${step.boundary === 'bottom' ? window.ymin : window.ymax}`}</span>
      </div>
      <div className="polygon-visual-row">
        <PolygonStepGraphic step={step} window={window} />
        <div className="polygon-list-states">
          <div><span>Input · {inputLabel}</span><code>{step.inputVertices.length === 0 ? '∅' : step.inputVertices.map(fmt).join('  ')}</code></div>
          <div><span>Output · {outputLabel}</span><code>{step.outputVertices.length === 0 ? '∅' : step.outputVertices.map(fmt).join('  ')}</code></div>
        </div>
      </div>
      <div className="edge-traversal">
        <div className="edge-table-header"><span>Edge traversal</span><span>Emitted</span></div>
        {step.edges.length === 0 && <p className="empty-inline">No vertices enter this pass.</p>}
        {step.edges.map((edge, edgeIndex) => (
          <div className="edge-row" key={`${step.boundary}-edge-${edgeIndex}`}>
            <span className={`edge-case ${edge.classification}`}><b>E{edgeIndex + 1}</b> {edge.classification.replaceAll('-', ' → ')}</span>
            <span>{fmt(edge.from)} → {fmt(edge.to)}</span>
            {edge.intersection !== undefined && <span className="edge-intersection">I {fmt(edge.intersection)}</span>}
            <code>{edge.emittedVertices.length === 0 ? '—' : edge.emittedVertices.map(fmt).join(' ')}</code>
          </div>
        ))}
      </div>
    </div>
  );
}

function ViewportTransformExplanation({
  window, viewport, points,
}: { readonly window: Rect; readonly viewport: Viewport; readonly points: readonly Point[] }) {
  const transform = createViewportTransform(window, viewport);
  return (
    <div className="transform-explanation">
      <div className="transform-definitions">
        <div><span>Window · world space</span><b>[{window.xmin}, {window.xmax}] × [{window.ymin}, {window.ymax}]</b><small>Y increases upward</small></div>
        <div><span>Viewport · display space</span><b>origin ({viewport.vx}, {viewport.vy}) · {viewport.width} × {viewport.height}</b><small>Y increases downward</small></div>
      </div>
      <div className="transform-scale-cards"><div><span>Horizontal scale</span><code>sₓ = {viewport.width} / ({window.xmax} − {window.xmin}) = {transform.sx.toFixed(4)}</code></div><div><span>Vertical scale</span><code>sᵧ = {viewport.height} / ({window.ymax} − {window.ymin}) = {transform.sy.toFixed(4)}</code></div></div>
      <div className="mapping-equations"><code>xᵥ = vx + (xw − xmin) × sₓ</code><code>yᵥ = vy + (ymax − yw) × sᵧ</code></div>
      {points.length > 0 && <div className="mapping-table"><div><span>World (x, y)</span><span>Substitution → viewport</span></div>{points.slice(0, 5).map((point, index) => {
        const mapped = transform.mapPoint(point);
        return <div key={`${point.x}-${point.y}-${index}`}><code>{fmt(point)}</code><code>xᵥ = {viewport.vx} + ({point.x} − {window.xmin}) × {transform.sx.toFixed(3)} = {mapped.x.toFixed(3)}<br />yᵥ = {viewport.vy} + ({window.ymax} − {point.y}) × {transform.sy.toFixed(3)} = {mapped.y.toFixed(3)}</code></div>;
      })}</div>}
    </div>
  );
}

function ConceptGuide() {
  return (
    <div className="concept-grid">
      <article><span className="concept-index">01</span><h3>Why clip?</h3><p>Clipping determines which parts of a shape fall inside a viewing region. It prevents off-screen geometry from being drawn and keeps rendering work focused on visible content.</p></article>
      <article><span className="concept-index">02</span><h3>Window and viewport</h3><p>The <b>window</b> selects a rectangular region in world coordinates. The <b>viewport</b> is the destination rectangle on the display where that region is mapped.</p></article>
      <article><span className="concept-index">03</span><h3>Cohen–Sutherland</h3><p>Four outcode bits classify each line endpoint as left, right, below or above. OR = 0 accepts trivially; AND ≠ 0 rejects trivially. Otherwise, intersect an outside endpoint with one boundary and repeat.</p></article>
      <article><span className="concept-index">04</span><h3>Sutherland–Hodgman</h3><p>Visit each polygon edge for every clipping boundary. Inside → inside emits the end vertex; inside → outside emits an intersection; outside → inside emits an intersection and the end vertex.</p></article>
      <article><span className="concept-index">05</span><h3>Viewport mapping</h3><p>Scale and translate world coordinates independently. The y formula reverses direction because mathematical coordinates increase upward while SVG screen coordinates increase downward.</p></article>
      <article><span className="concept-index">06</span><h3>Precision and boundaries</h3><p>ClipLab uses inclusive comparisons and a 10⁻⁹ world-unit tolerance for boundary and duplicate checks. Full precision is retained in calculations; rounding appears only in labels.</p></article>
    </div>
  );
}

export function AlgorithmPanel(props: AlgorithmPanelProps) {
  const {
    window, lines, polygons, selection, lineResults, polygonResults,
    lineStepIndex, polygonStepIndex, viewport, onLineStepChange, onPolygonStepChange,
  } = props;
  const [internalTab, setInternalTab] = useState<AlgorithmTab>('line');
  const activeTab = props.activeTab ?? internalTab;
  const [isPlaying, setIsPlaying] = useState(false);
  const selectedLine = selection?.kind === 'line' ? lines.find((line) => line.id === selection.id) : undefined;
  const selectedPolygon = selection?.kind === 'polygon' ? polygons.find((polygon) => polygon.id === selection.id) : undefined;
  const lineResult = selectedLine === undefined ? undefined : lineResults.get(selectedLine.id);
  const polygonResult = selectedPolygon === undefined ? undefined : polygonResults.get(selectedPolygon.id);
  const currentLineStep = lineResult?.trace[Math.min(lineStepIndex, Math.max(0, (lineResult?.trace.length ?? 1) - 1))];
  const currentPolygonStep = polygonResult?.steps[Math.min(polygonStepIndex, Math.max(0, (polygonResult?.steps.length ?? 1) - 1))];
  let selectedPoints: readonly Point[] = [];
  if (selectedLine !== undefined) {
    const segment = lineResult?.segment;
    if (segment !== null && segment !== undefined) selectedPoints = [segment.start, segment.end];
  } else if (selectedPolygon !== undefined) {
    selectedPoints = polygonResult?.vertices ?? [];
  }

  useEffect(() => {
    if (!isPlaying) return undefined;
    const interval = globalThis.setInterval(() => {
      if (activeTab === 'polygon') {
        if (polygonResult === undefined || polygonStepIndex >= polygonResult.steps.length - 1) setIsPlaying(false);
        else onPolygonStepChange(polygonStepIndex + 1);
      } else if (lineResult === undefined || lineStepIndex >= lineResult.trace.length - 1) {
        setIsPlaying(false);
      } else {
        onLineStepChange(lineStepIndex + 1);
      }
    }, 900);
    return () => globalThis.clearInterval(interval);
  }, [activeTab, isPlaying, lineResult, lineStepIndex, onLineStepChange, onPolygonStepChange, polygonResult, polygonStepIndex]);

  function changeTab(tab: AlgorithmTab) {
    setIsPlaying(false);
    if (props.onActiveTabChange !== undefined) props.onActiveTabChange(tab);
    else setInternalTab(tab);
  }

  return (
    <section className="algorithm-card" aria-label="Mathematical algorithm inspector">
      {!props.embedded && <div className="panel-heading-row algorithm-heading">
        <div><span className="eyebrow">Live execution trace</span><h2>Algorithm inspector</h2></div>
        <span className="trace-source">Calculated from current geometry</span>
      </div>}
      <div className="algorithm-tabs" role="tablist" aria-label="Algorithm views">
        {tabs.map((tab) => (
          <button key={tab.id} className={`algorithm-tab ${activeTab === tab.id ? 'active' : ''}`} type="button" role="tab" aria-selected={activeTab === tab.id} aria-controls="algorithm-tab-panel" onClick={() => changeTab(tab.id)}>{tab.label}</button>
        ))}
      </div>
      <div className="algorithm-panel-body" id="algorithm-tab-panel" role="tabpanel">
        {activeTab === 'line' && <>
          <div className="trace-top-row">
            <span>{selectedLine === undefined ? 'No line selected' : <><b>{selectedLine.label}</b> · Cohen–Sutherland</>}</span>
            <TraceControls index={lineStepIndex} count={lineResult?.trace.length ?? 0} onChange={onLineStepChange} isPlaying={isPlaying} onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} label="Line clipping" />
          </div>
          <LineTrace step={currentLineStep} count={lineResult?.trace.length ?? 0} />
          <div className="region-key"><span><i className="bit-left" />0001 Left</span><span><i className="bit-right" />0010 Right</span><span><i className="bit-bottom" />0100 Bottom</span><span><i className="bit-top" />1000 Top</span></div>
        </>}
        {activeTab === 'polygon' && <>
          <div className="trace-top-row">
            <span>{selectedPolygon === undefined ? 'No polygon selected' : <><b>{selectedPolygon.label}</b> · Sutherland–Hodgman</>}</span>
            <TraceControls index={polygonStepIndex} count={polygonResult?.steps.length ?? 0} onChange={onPolygonStepChange} isPlaying={isPlaying} onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} label="Polygon clipping" />
          </div>
          {polygonResult !== undefined && polygonResult.vertices.length > 0 && polygonResult.vertices.length < 3
            ? <div className="degenerate-notice"><b>Boundary contact only</b><span>Output is a {polygonResult.vertices.length === 1 ? 'point' : 'line segment'} with no polygon area.</span></div>
            : null}
          <PolygonTrace step={currentPolygonStep} index={polygonStepIndex} count={polygonResult?.steps.length ?? 0} window={window} />
        </>}
        {activeTab === 'viewport' && <ViewportTransformExplanation window={window} viewport={viewport} points={selectedPoints} />}
        {activeTab === 'explanation' && <ConceptGuide />}
      </div>
    </section>
  );
}
