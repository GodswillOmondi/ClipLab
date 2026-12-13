import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  CircleHelp,
  RotateCcw,
} from "lucide-react";
import { clipLineCohenSutherland } from "./algorithms/cohenSutherland";
import { clipPolygonSutherlandHodgman } from "./algorithms/sutherlandHodgman";
import { AlgorithmPanel } from "./components/AlgorithmPanel";
import type { AlgorithmTab } from "./components/AlgorithmPanel";
import {
  InspectorPanel,
  isPolygonEditValid,
} from "./components/InspectorPanel";
import {
  DockTab,
  FloatingPanel,
  PanelSplitter,
} from "./components/PanelWindows";
import { Toolbar } from "./components/Toolbar";
import { ViewportPanel } from "./components/ViewportPanel";
import { Workspace } from "./components/Workspace";
import { DEFAULT_SCENARIO_ID, findScenario, SCENARIOS } from "./data/scenarios";
import type { ScenarioDefinition } from "./data/scenarios";
import { usePanelLayout } from "./hooks/usePanelLayout";
import { useViewportProjection } from "./hooks/useViewportProjection";
import { transformGeometryToBounds } from "./geometry/objectTransform";
import { removeDuplicateVertices } from "./geometry/validation";
import type { ObjectBounds } from "./geometry/objectTransform";
import type {
  DrawingTool,
  LineSegment,
  Point,
  PolygonGeometry,
  Rect,
  Selection,
  Viewport,
} from "./types/geometry";
import type { DockPanelId } from "./types/ui";

interface WorkspaceData {
  readonly window: Rect;
  readonly lines: readonly LineSegment[];
  readonly polygons: readonly PolygonGeometry[];
  readonly selection: Selection;
  readonly viewport: Viewport;
}

function scenarioWorkspace(scenario: ScenarioDefinition): WorkspaceData {
  return {
    window: { ...scenario.window },
    lines: scenario.lines.map((line) => ({
      ...line,
      start: { ...line.start },
      end: { ...line.end },
    })),
    polygons: scenario.polygons.map((polygon) => ({
      ...polygon,
      vertices: polygon.vertices.map((point) => ({ ...point })),
    })),
    selection: scenario.selection,
    viewport: { vx: 22, vy: 20, width: 300, height: 180 },
  };
}

function nextIdentifier(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

export default function App() {
  const [scenarioId, setScenarioId] = useState(DEFAULT_SCENARIO_ID);
  const scenario = findScenario(scenarioId);
  const [panelLayout, setPanelLayout] = usePanelLayout();
  const viewportProjection = useViewportProjection();
  const [workspace, setWorkspace] = useState<WorkspaceData>(() =>
    scenarioWorkspace(findScenario(DEFAULT_SCENARIO_ID)),
  );
  const [undoStack, setUndoStack] = useState<WorkspaceData[]>([]);
  const [tool, setTool] = useState<DrawingTool>("select");
  const [lineStart, setLineStart] = useState<Point | null>(null);
  const [polygonDraft, setPolygonDraft] = useState<Point[]>([]);
  const [lineStepIndex, setLineStepIndex] = useState(0);
  const [polygonStepIndex, setPolygonStepIndex] = useState(0);
  const [algorithmTab, setAlgorithmTab] = useState<AlgorithmTab>("line");
  const [helpOpen, setHelpOpen] = useState(false);
  const [geometryError, setGeometryError] = useState<string | null>(null);
  const lineIdSeed = useRef(0);
  const editorRef = useRef<HTMLDivElement>(null);
  const dockBarRef = useRef<HTMLElement>(null);
  const [layerSize, setLayerSize] = useState({ width: 1200, height: 900 });

  const lineResults = useMemo(
    () =>
      new Map(
        workspace.lines.map((line) => [
          line.id,
          clipLineCohenSutherland(line, workspace.window),
        ]),
      ),
    [workspace.lines, workspace.window],
  );
  const polygonResults = useMemo(
    () =>
      new Map(
        workspace.polygons.map((polygon) => [
          polygon.id,
          clipPolygonSutherlandHodgman(polygon.vertices, workspace.window),
        ]),
      ),
    [workspace.polygons, workspace.window],
  );

  function rememberCurrentWorkspace() {
    setUndoStack((stack) => [...stack.slice(-39), workspace]);
  }

  function commitWorkspace(next: WorkspaceData) {
    rememberCurrentWorkspace();
    setWorkspace(next);
  }

  function updateWorkspace(patch: Partial<WorkspaceData>) {
    commitWorkspace({ ...workspace, ...patch });
  }

  function previewWorkspace(patch: Partial<WorkspaceData>) {
    setWorkspace((current) => ({ ...current, ...patch }));
  }

  function selectObject(selection: Selection) {
    setWorkspace((current) => ({ ...current, selection }));
    setLineStepIndex(0);
    setPolygonStepIndex(0);
    setGeometryError(null);
  }

  function setActiveTool(nextTool: DrawingTool) {
    setTool(nextTool);
    setLineStart(null);
    setPolygonDraft([]);
    setGeometryError(null);
  }

  function resetWorkspace() {
    const next = scenarioWorkspace(scenario);
    commitWorkspace(next);
    setLineStart(null);
    setPolygonDraft([]);
    setLineStepIndex(0);
    setPolygonStepIndex(0);
    setGeometryError(null);
    setTool("select");
  }

  function loadScenario(id: string) {
    const nextScenario = findScenario(id);
    setScenarioId(nextScenario.id);
    setWorkspace(scenarioWorkspace(nextScenario));
    setUndoStack([]);
    setTool("select");
    setLineStart(null);
    setPolygonDraft([]);
    setLineStepIndex(0);
    setPolygonStepIndex(0);
    setGeometryError(null);
  }

  function undo() {
    const previous = undoStack.at(-1);
    if (previous !== undefined) {
      setWorkspace(previous);
      setUndoStack((stack) => stack.slice(0, -1));
    }
    setLineStart(null);
    setPolygonDraft([]);
  }

  function deleteSelected() {
    const selected = workspace.selection;
    if (selected === null) return;
    if (selected.kind === "line") {
      updateWorkspace({
        lines: workspace.lines.filter((line) => line.id !== selected.id),
        selection: null,
      });
    } else {
      updateWorkspace({
        polygons: workspace.polygons.filter(
          (polygon) => polygon.id !== selected.id,
        ),
        selection: null,
      });
    }
  }

  function clearDrawing() {
    if (workspace.lines.length === 0 && workspace.polygons.length === 0) return;
    updateWorkspace({ lines: [], polygons: [], selection: null });
    setLineStart(null);
    setPolygonDraft([]);
  }

  function handleCanvasClick(point: Point) {
    setGeometryError(null);
    if (tool === "line") {
      if (lineStart === null) {
        setLineStart(point);
        return;
      }
      const line: LineSegment = {
        id: nextIdentifier("line"),
        label: `Line ${++lineIdSeed.current}`,
        start: lineStart,
        end: point,
      };
      updateWorkspace({
        lines: [...workspace.lines, line],
        selection: { kind: "line", id: line.id },
      });
      setLineStart(null);
      setTool("select");
      return;
    }
    if (tool === "polygon") {
      setPolygonDraft((vertices) => [...vertices, point]);
      return;
    }
    if (tool === "select") selectObject(null);
  }

  function finishPolygon() {
    const vertices = removeDuplicateVertices(polygonDraft);
    if (vertices.length < 3) {
      setGeometryError(
        "A polygon needs at least three distinct vertices. Add another vertex before finishing.",
      );
      return;
    }
    const polygon: PolygonGeometry = {
      id: nextIdentifier("polygon"),
      label: `Polygon ${workspace.polygons.length + 1}`,
      vertices,
    };
    updateWorkspace({
      polygons: [...workspace.polygons, polygon],
      selection: { kind: "polygon", id: polygon.id },
    });
    setPolygonDraft([]);
    setTool("select");
  }

  function cancelDraft() {
    setLineStart(null);
    setPolygonDraft([]);
    setGeometryError(null);
  }

  function moveWindowWithoutHistory(window: Rect) {
    setWorkspace((current) => ({ ...current, window }));
  }

  function editLine(id: string, start: Point, end: Point) {
    previewWorkspace({
      lines: workspace.lines.map((line) =>
        line.id === id ? { ...line, start, end } : line,
      ),
    });
  }

  function editPolygonVertex(id: string, index: number, point: Point) {
    const polygon = workspace.polygons.find((item) => item.id === id);
    if (polygon === undefined) return;
    const vertices = polygon.vertices.map((vertex, vertexIndex) =>
      vertexIndex === index ? point : vertex,
    );
    if (!isPolygonEditValid(vertices)) {
      setGeometryError(
        "This edit would leave fewer than three distinct polygon vertices.",
      );
      return;
    }
    setGeometryError(null);
    previewWorkspace({
      polygons: workspace.polygons.map((item) =>
        item.id === id ? { ...item, vertices } : item,
      ),
    });
  }

  function editObjectBounds(id: string, bounds: ObjectBounds) {
    const line = workspace.lines.find((item) => item.id === id);
    if (line !== undefined) {
      const resized = transformGeometryToBounds(line, bounds);
      previewWorkspace({
        lines: workspace.lines.map((item) => (item.id === id ? resized : item)),
      });
      return;
    }
    const polygon = workspace.polygons.find((item) => item.id === id);
    if (polygon === undefined) return;
    const resized = transformGeometryToBounds(polygon, bounds);
    if (!isPolygonEditValid(resized.vertices)) {
      setGeometryError(
        "This transform would leave fewer than three distinct polygon vertices.",
      );
      return;
    }
    setGeometryError(null);
    previewWorkspace({
      polygons: workspace.polygons.map((item) =>
        item.id === id ? resized : item,
      ),
    });
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName));
      if (typing || event.altKey) return;
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key === "z") {
        event.preventDefault();
        undo();
        return;
      }
      if (event.ctrlKey || event.metaKey) return;
      const shortcuts: Record<string, DrawingTool> = {
        v: "select",
        l: "line",
        p: "polygon",
        w: "window",
      };
      const shortcut = shortcuts[key];
      if (shortcut !== undefined) setActiveTool(shortcut);
      else if (event.key === "Escape") {
        cancelDraft();
        setHelpOpen(false);
      } else if (event.key === "Delete" || event.key === "Backspace")
        deleteSelected();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  useEffect(() => {
    const editor = editorRef.current;
    if (editor === null) return undefined;
    const measure = () =>
      setLayerSize({ width: editor.clientWidth, height: editor.clientHeight });
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);
      observer.observe(editor);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    setPanelLayout((current) => {
      let changed = false;
      const floating = { ...current.floating };
      for (const panel of ["algorithm", "viewport"] as const) {
        const bounds = floating[panel];
        if (bounds === undefined) continue;
        const width = Math.min(bounds.width, Math.max(300, layerSize.width));
        const height = Math.min(
          bounds.height,
          Math.max(220, layerSize.height - 24),
        );
        const x = Math.max(0, Math.min(layerSize.width - width, bounds.x));
        const y = Math.max(0, Math.min(layerSize.height - 48, bounds.y));
        if (
          width !== bounds.width ||
          height !== bounds.height ||
          x !== bounds.x ||
          y !== bounds.y
        ) {
          floating[panel] = { ...bounds, x, y, width, height };
          changed = true;
        }
      }
      return changed ? { ...current, floating } : current;
    });
  }, [layerSize, setPanelLayout]);

  function handleScenarioChange(id: string) {
    loadScenario(id);
  }

  function setInspectorWidth(width: number) {
    setPanelLayout((current) => ({ ...current, inspectorWidth: width }));
  }

  function bringPanelForward(panel: DockPanelId) {
    setPanelLayout((current) => {
      const bounds = current.floating[panel];
      if (bounds === undefined) return current;
      const zIndex =
        Math.max(
          20,
          ...Object.values(current.floating).map((item) => item?.zIndex ?? 20),
        ) + 1;
      return {
        ...current,
        floating: { ...current.floating, [panel]: { ...bounds, zIndex } },
      };
    });
  }

  function detachPanel(
    panel: DockPanelId,
    position?: { x: number; y: number },
  ) {
    setPanelLayout((current) => {
      const existing = current.floating[panel];
      const zIndex =
        Math.max(
          20,
          ...Object.values(current.floating).map((item) => item?.zIndex ?? 20),
        ) + 1;
      const defaultWidth = panel === "algorithm" ? 540 : 440;
      const defaultHeight = panel === "algorithm" ? 430 : 360;
      const width = Math.min(defaultWidth, Math.max(300, layerSize.width - 24));
      const height = Math.min(
        defaultHeight,
        Math.max(220, layerSize.height - 24),
      );
      const floatingBounds = existing ?? {
        x: Math.max(12, layerSize.width - width - 28),
        y: 56 + Object.keys(current.floating).length * 32,
        width,
        height,
        zIndex,
      };
      return {
        ...current,
        floating: {
          ...current.floating,
          [panel]: {
            ...floatingBounds,
            ...(position === undefined ? {} : { x: position.x, y: position.y }),
            zIndex,
          },
        },
      };
    });
  }

  function dockPanel(panel: DockPanelId) {
    setPanelLayout((current) => {
      const floating = { ...current.floating };
      delete floating[panel];
      return {
        ...current,
        floating,
        activeDockPanel: panel,
        dockCollapsed: false,
      };
    });
  }

  function selectDockPanel(panel: DockPanelId) {
    if (panelLayout.floating[panel] !== undefined) {
      bringPanelForward(panel);
      return;
    }
    setPanelLayout((current) => ({
      ...current,
      activeDockPanel: panel,
      dockCollapsed: false,
    }));
  }

  function setFloatingBounds(
    panel: DockPanelId,
    bounds: (typeof panelLayout.floating)[DockPanelId],
  ) {
    if (bounds === undefined) return;
    setPanelLayout((current) => ({
      ...current,
      floating: { ...current.floating, [panel]: bounds },
    }));
  }

  function renderPane(panel: DockPanelId, projection = false) {
    if (panel === "algorithm") {
      return (
        <AlgorithmPanel
          window={workspace.window}
          lines={workspace.lines}
          polygons={workspace.polygons}
          selection={workspace.selection}
          lineResults={lineResults}
          polygonResults={polygonResults}
          lineStepIndex={lineStepIndex}
          polygonStepIndex={polygonStepIndex}
          viewport={workspace.viewport}
          onLineStepChange={setLineStepIndex}
          onPolygonStepChange={setPolygonStepIndex}
          activeTab={algorithmTab}
          onActiveTabChange={setAlgorithmTab}
          embedded
        />
      );
    }
    return (
      <ViewportPanel
        window={workspace.window}
        lines={workspace.lines}
        polygons={workspace.polygons}
        lineResults={lineResults}
        polygonResults={polygonResults}
        selection={workspace.selection}
        width={workspace.viewport.width}
        height={workspace.viewport.height}
        onDimensionsChange={(dimensions) =>
          previewWorkspace({
            viewport: { ...workspace.viewport, ...dimensions },
          })
        }
        onEditStart={rememberCurrentWorkspace}
        {...(projection
          ? { onCloseProjection: viewportProjection.close }
          : { onOpenProjection: viewportProjection.open })}
        {...(viewportProjection.error === null
          ? {}
          : { projectionError: viewportProjection.error })}
        embedded
        projection={projection}
      />
    );
  }

  const floatingPanels = (["algorithm", "viewport"] as const).filter(
    (panel) => panelLayout.floating[panel] !== undefined,
  );
  const activeDockIsFloating =
    panelLayout.floating[panelLayout.activeDockPanel] !== undefined;

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="brand-name">
            Clip<span>Lab</span>
          </div>
        </div>
        <div className="header-spacer" />
        <label className="scenario-select-wrap">
          <span className="sr-only">Demonstration scenario</span>
          <select
            value={scenarioId}
            onChange={(event) =>
              handleScenarioChange(event.currentTarget.value)
            }
            aria-label="Demonstration scenario"
          >
            <optgroup label="Cohen–Sutherland · lines">
              {SCENARIOS.filter((item) => item.category === "line").map(
                (item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ),
              )}
            </optgroup>
            <optgroup label="Sutherland–Hodgman · polygons">
              {SCENARIOS.filter((item) => item.category === "polygon").map(
                (item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ),
              )}
            </optgroup>
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </label>
        <button
          className="header-icon-button"
          type="button"
          aria-label="Open concept guide"
          title="Concept guide"
          onClick={() => setHelpOpen(true)}
        >
          <CircleHelp size={16} aria-hidden="true" />
        </button>
        <button
          className="button button-reset"
          type="button"
          onClick={resetWorkspace}
        >
          <RotateCcw size={16} aria-hidden="true" /> Reset
        </button>
      </header>

      <main className="main-content">
        <div className="editor-workarea" ref={editorRef}>
          <div className="editor-layout">
            <Toolbar
              activeTool={tool}
              polygonDraftCount={polygonDraft.length}
              hasLineDraft={lineStart !== null}
              canUndo={undoStack.length > 0}
              hasSelection={workspace.selection !== null}
              hasDrawing={
                workspace.lines.length > 0 || workspace.polygons.length > 0
              }
              onToolChange={setActiveTool}
              onFinishPolygon={finishPolygon}
              onCancelDraft={cancelDraft}
              onUndo={undo}
              onDelete={deleteSelected}
              onClear={clearDrawing}
            />

            <div className="editor-main-column">
              <div
                className={`editor-top-row ${panelLayout.inspectorCollapsed ? "inspector-is-collapsed" : ""}`}
                style={{
                  gridTemplateColumns: panelLayout.inspectorCollapsed
                    ? "minmax(0, 1fr) 42px"
                    : `minmax(0, 1fr) 6px ${panelLayout.inspectorWidth}px`,
                }}
              >
                <div className="canvas-column">
                  {geometryError !== null && (
                    <div className="geometry-error" role="alert">
                      {geometryError}
                      <button
                        type="button"
                        aria-label="Dismiss message"
                        onClick={() => setGeometryError(null)}
                      >
                        ×
                      </button>
                    </div>
                  )}
                  <Workspace
                    window={workspace.window}
                    lines={workspace.lines}
                    polygons={workspace.polygons}
                    lineResults={lineResults}
                    polygonResults={polygonResults}
                    selection={workspace.selection}
                    activeTool={tool}
                    lineStart={lineStart}
                    polygonDraft={polygonDraft}
                    onSelect={selectObject}
                    onCanvasClick={handleCanvasClick}
                    onWindowChange={moveWindowWithoutHistory}
                    onWindowGestureStart={rememberCurrentWorkspace}
                    onWindowGestureEnd={() => undefined}
                    onCoordinateReadout={() => undefined}
                  />
                </div>

                {!panelLayout.inspectorCollapsed && (
                  <>
                    <PanelSplitter
                      orientation="vertical"
                      value={panelLayout.inspectorWidth}
                      min={264}
                      max={440}
                      defaultValue={304}
                      label="Resize properties panel"
                      onChange={setInspectorWidth}
                    />
                    <InspectorPanel
                      window={workspace.window}
                      lines={workspace.lines}
                      polygons={workspace.polygons}
                      selection={workspace.selection}
                      lineResults={lineResults}
                      polygonResults={polygonResults}
                      onWindowChange={(window) => previewWorkspace({ window })}
                      onLineEdit={editLine}
                      onPolygonVertexEdit={editPolygonVertex}
                      onObjectBoundsChange={editObjectBounds}
                      onSelect={selectObject}
                      onEditStart={rememberCurrentWorkspace}
                      onResetWindow={() =>
                        updateWorkspace({ window: { ...scenario.window } })
                      }
                      onCollapse={() =>
                        setPanelLayout((current) => ({
                          ...current,
                          inspectorCollapsed: true,
                        }))
                      }
                    />
                  </>
                )}
                {panelLayout.inspectorCollapsed && (
                  <button
                    type="button"
                    className="inspector-expand-tab"
                    aria-label="Expand properties inspector"
                    title="Show properties"
                    onClick={() =>
                      setPanelLayout((current) => ({
                        ...current,
                        inspectorCollapsed: false,
                      }))
                    }
                  >
                    <ChevronLeft size={16} aria-hidden="true" />
                    <span>Properties</span>
                  </button>
                )}
              </div>

              {!panelLayout.dockCollapsed && (
                <PanelSplitter
                  orientation="horizontal"
                  value={panelLayout.dockHeight}
                  min={190}
                  max={520}
                  defaultValue={300}
                  label="Resize bottom panel"
                  onChange={(dockHeight) =>
                    setPanelLayout((current) => ({ ...current, dockHeight }))
                  }
                />
              )}
              <section
                ref={dockBarRef}
                className={`panel-dock ${panelLayout.dockCollapsed ? "is-collapsed" : ""}`}
                aria-label="Analysis panels"
              >
                <div
                  className="dock-tabbar"
                  role="tablist"
                  aria-label="Dock panels"
                >
                  <DockTab
                    panel="algorithm"
                    title="Algorithm"
                    active={panelLayout.activeDockPanel === "algorithm"}
                    floating={panelLayout.floating.algorithm !== undefined}
                    container={editorRef.current}
                    dockBarRef={dockBarRef}
                    onSelect={selectDockPanel}
                    onDetach={detachPanel}
                    onRaise={bringPanelForward}
                  />
                  <DockTab
                    panel="viewport"
                    title="Viewport"
                    active={panelLayout.activeDockPanel === "viewport"}
                    floating={panelLayout.floating.viewport !== undefined}
                    container={editorRef.current}
                    dockBarRef={dockBarRef}
                    onSelect={selectDockPanel}
                    onDetach={detachPanel}
                    onRaise={bringPanelForward}
                  />
                  <div className="dock-tabbar-spacer" />
                  <button
                    type="button"
                    className="icon-button dock-collapse-button"
                    aria-label={
                      panelLayout.dockCollapsed
                        ? "Expand analysis panel"
                        : "Collapse analysis panel"
                    }
                    title={
                      panelLayout.dockCollapsed
                        ? "Expand panels"
                        : "Collapse panels"
                    }
                    onClick={() =>
                      setPanelLayout((current) => ({
                        ...current,
                        dockCollapsed: !current.dockCollapsed,
                      }))
                    }
                  >
                    {panelLayout.dockCollapsed ? (
                      <ChevronUp size={16} aria-hidden="true" />
                    ) : (
                      <ChevronDown size={16} aria-hidden="true" />
                    )}
                  </button>
                </div>
                {!panelLayout.dockCollapsed && (
                  <>
                    <div
                      className="dock-content"
                      style={{ height: panelLayout.dockHeight }}
                    >
                      {activeDockIsFloating ? (
                        <div className="dock-floating-notice">
                          <span>This pane is floating.</span>
                          <button
                            className="text-button"
                            type="button"
                            onClick={() =>
                              bringPanelForward(panelLayout.activeDockPanel)
                            }
                          >
                            Bring to front
                          </button>
                          <button
                            className="text-button"
                            type="button"
                            onClick={() =>
                              dockPanel(panelLayout.activeDockPanel)
                            }
                          >
                            Dock here
                          </button>
                        </div>
                      ) : (
                        renderPane(panelLayout.activeDockPanel)
                      )}
                    </div>
                  </>
                )}
              </section>
            </div>
          </div>

          <div className="floating-pane-layer" aria-label="Floating panels">
            {floatingPanels.map((panel) => {
              const bounds = panelLayout.floating[panel];
              if (bounds === undefined) return null;
              return (
                <FloatingPanel
                  key={panel}
                  panel={panel}
                  title={
                    panel === "algorithm"
                      ? "Algorithm inspector"
                      : "Viewport output"
                  }
                  bounds={bounds}
                  layerSize={layerSize}
                  onBoundsChange={(next) => setFloatingBounds(panel, next)}
                  onFocus={bringPanelForward}
                  onDock={dockPanel}
                >
                  {renderPane(panel)}
                </FloatingPanel>
              );
            })}
          </div>
        </div>
      </main>

      {helpOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setHelpOpen(false);
          }}
        >
          <section
            className="help-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="help-title"
          >
            <div className="dialog-heading">
              <div className="brand-mark small" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <div>
                <span className="eyebrow">Field guide</span>
                <h2 id="help-title">Clipping, step by step</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close guide"
                onClick={() => setHelpOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="dialog-copy">
              <p>
                <b>Window</b> selects a region of world space. Dashed shapes
                show original geometry, the blue rectangle marks the clipping
                window, and colored overlays show each algorithm's computed
                result.
              </p>
              <ol>
                <li>Choose a scenario to focus on a known edge case.</li>
                <li>
                  Select an object to inspect its outcodes or polygon boundary
                  passes.
                </li>
                <li>
                  Use the step controls to walk through each computed decision.
                </li>
                <li>
                  Choose <b>Move window</b> and drag the rectangle or one of its
                  eight handles.
                </li>
                <li>
                  Use the viewport controls to see the selected window mapped
                  into screen space.
                </li>
              </ol>
              <p>
                For drawing, choose Line and click twice. Choose Polygon, place
                at least three vertices, then click <b>Finish polygon</b>. Use
                the inspector to edit coordinates directly.
              </p>
              <p>
                <b>Keyboard:</b> V Select · L Line · P Polygon · W Move window ·
                Delete Remove selected object · Ctrl/Cmd+Z Undo.
              </p>
              <section className="guide-scenario">
                <h3>{scenario.title}</h3>
                <p>{scenario.objective}</p>
              </section>
            </div>
            <button
              className="button button-primary"
              type="button"
              onClick={() => setHelpOpen(false)}
            >
              Back to workspace
            </button>
          </section>
        </div>
      )}
      {viewportProjection.host !== null &&
        createPortal(renderPane("viewport", true), viewportProjection.host)}
    </div>
  );
}
