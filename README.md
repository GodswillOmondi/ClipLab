# ClipLab — 2D Clipping & Window–Viewport Demonstrator

ClipLab is a standalone, client-side computer graphics laboratory for exploring rectangular line clipping, polygon clipping and mapping from a world-coordinate window to a screen-coordinate viewport. The canvas shows original geometry beside results calculated by the project's TypeScript algorithms. Inspectors expose the intermediate values used by those algorithms.

## Academic objectives

- Implement Cohen–Sutherland line clipping with four-bit endpoint outcodes, trivial accept/reject tests and iterative boundary intersections.
- Implement Sutherland–Hodgman polygon clipping against the four edges of a convex rectangular window.
- Distinguish world-coordinate windows from destination viewports and demonstrate independent scaling with SVG's downward screen y-axis.
- Connect each result to a step-by-step trace and an interactive geometric workspace.

## Technology

- React and strict TypeScript, bundled with Vite.
- Native SVG rendering; clipping calculations are implemented in `src/algorithms` and are not delegated to SVG clipping paths.
- Tailwind CSS utilities and application-specific CSS tokens.
- Lucide React icons, Vitest unit tests and Playwright browser interaction tests.

## Prerequisites and installation

- Node.js 20.19+ or 22.12+ and npm 10 or newer.

```bash
npm install
npm run dev
```

Vite prints the local URL (normally `http://localhost:5173`). All calculations run in the browser. Once dependencies are installed, the app does not contact a server or require internet access.

## Commands

```bash
npm run dev          # Start the local development server
npm run typecheck    # Strict TypeScript project check
npm test             # Run all Vitest unit tests once
npm run test:watch   # Run Vitest in watch mode
npm run test:e2e     # Run Playwright browser interaction tests
npm run build        # Type-check and create dist/
npm run preview      # Serve the built bundle locally
```

Playwright needs a browser installed once for the selected project:

```bash
npx playwright install chromium
```

## Application architecture

```text
src/
  algorithms/
    cohenSutherland.ts          line outcodes, iterative clipper and trace
    sutherlandHodgman.ts        four-pass polygon clipper and edge trace
  components/
    AlgorithmPanel.tsx          line, polygon, mapping and concept views
    InspectorPanel.tsx          compact window, object and coordinate controls
    NumericScrubber.tsx          editable number fields with drag scrubbing
    PanelWindows.tsx             splitters, dock tabs and floating panels
    Toolbar.tsx                 drawing tools, undo and object actions
    ViewportPanel.tsx            mapped output and destination dimensions
    Workspace.tsx               SVG scene, pointer gestures and coordinate grid
  data/scenarios.ts              twelve required demonstration cases
  geometry/
    objectTransform.ts           selected-object bounds and resize transforms
    validation.ts                tolerance, finite checks and polygon utilities
    viewportMapping.ts           independent world-to-viewport transformation
  hooks/usePanelLayout.ts        persisted panel arrangement
  hooks/useViewportProjection.ts same-origin presentation window lifecycle
  ui/panelLayout.ts              normalized dock and floating-window state
  types/geometry.ts              shared geometry and state types
  App.tsx                        single source of truth and orchestration
```

The React root owns the clipping window, objects, selection, viewport size and undo snapshots. Clipping results are derived from this shared state, so edits and pointer gestures cannot leave stale copies in the canvas, inspector, trace or viewport. SVG components only render the calculated results.

## Workspace layout

The editor uses a Figma-inspired dark shell: neutral charcoal panels, Inter-style system typography, monospaced coordinate values, and a bright blue selection/window accent. Original geometry, clipped results and intersections keep distinct colors so the graphics stay legible. A slim tool rail frames the large drawing canvas; properties sit on the right and the Algorithm/Viewport dock stays collapsed until needed.

Drag a panel divider to resize the inspector or open dock, or use its arrow keys for precise adjustments. Double-click a divider to restore its default size.

Window and selected-object X/Y/W/H values can be typed or adjusted by dragging the field label horizontally. Hold Shift while dragging for fine control. Selected-object width and height resize the geometry from its top-left bounds; the optional ratio lock preserves proportions.

The Viewport pane gives the mapped SVG most of its space, with viewport dimensions and scale factors in the footer. Choose **Project** to open a separate browser window; it stays live with the active clipping window and selection, and can be moved to another display for projection.

Use the detach icon on a dock tab or drag its tab outside the dock to open an in-app floating panel. Floating panels can be moved by their title bar and resized from any edge or corner. Use **Dock** to return a panel. Both Algorithm and Viewport can float at once. On narrow screens, floating panels become bottom sheets. The panel arrangement is saved locally in the browser; geometry and scenario edits remain session-only.

## Coordinate conventions and formulas

World geometry is Cartesian: x increases to the right and y increases upward. A clipping rectangle is `{ xmin, xmax, ymin, ymax }`, with `xmin < xmax` and `ymin < ymax`. All edges are inclusive. `GEOMETRY_EPSILON` is `1e-9` world units and is used for boundary comparisons and duplicate-point cleanup. Display rounding never feeds back into calculations.

### Cohen–Sutherland

The bits are `TOP=1000`, `BOTTOM=0100`, `RIGHT=0010`, `LEFT=0001`. For each iteration:

1. Recompute both endpoint codes.
2. If `code1 OR code2 = 0000`, accept the current segment.
3. If `code1 AND code2 != 0000`, reject the segment.
4. Otherwise, choose an endpoint with a nonzero outcode, intersect it with one indicated edge, replace it and repeat.

For a horizontal clipping edge `yb`,

```text
x = x1 + (x2 - x1)(yb - y1)/(y2 - y1),  y = yb
```

For a vertical edge `xb`,

```text
y = y1 + (y2 - y1)(xb - x1)/(x2 - x1),  x = xb
```

Near-zero denominators are handled explicitly. The trace records actual endpoint codes, bitwise values, the selected endpoint, boundary, formula substitution and updated point for each iteration. A safety limit prevents a non-converging calculation from being presented as a successful clip.

### Sutherland–Hodgman

The input vertex order is preserved while the polygon is passed through `left`, `right`, `bottom`, and `top`. For each directed edge `S → E`: inside/inside emits `E`; inside/outside emits the crossing; outside/inside emits the crossing followed by `E`; outside/outside emits neither. Each boundary trace records input vertices, edge classifications, intersections and outputs. Adjacent duplicates and a repeated closing point are removed using the shared tolerance.

The result may have positive area, be a degenerate line/point caused by boundary contact, or be empty. ClipLab displays these states separately. Sutherland–Hodgman emits one ordered contour, so disconnected results from a concave input require a multi-contour extension beyond this classic representation; the included concave example clips to one connected result.

### Window-to-viewport mapping

For viewport origin `(vx, vy)`, width `vw` and height `vh`:

```text
sx = vw / (xmax - xmin)
sy = vh / (ymax - ymin)
xv = vx + (xw - xmin) × sx
yv = vy + (ymax - yw) × sy
```

Subtracting `xmin` and `ymax` expresses the point relative to the selected world rectangle. Multiplication scales it to the destination size, then `(vx, vy)` translates it. The y expression inverts orientation from upward world coordinates to downward SVG coordinates. Independent scales are the default, so a non-square destination can stretch geometry. Invalid or non-positive dimensions raise validation errors instead of dividing by zero.

## Demonstrations and interaction

The scenario selector includes fully inside/outside lines, horizontal, vertical and diagonal crossings, a boundary line, corner contact, contained/partial/outside polygons, a concave polygon and a point-contact polygon. Each scenario selects a focus shape and retains reference lines and polygons for comparison. Scenarios load as editable geometry.

- **Select:** click an object or choose it in the inspector; edit line endpoints or polygon vertices numerically.
- **Line:** click twice to create a segment.
- **Polygon:** place successive vertices and explicitly finish once three distinct points exist.
- **Move window:** drag its body or one of eight resize handles. Pointer events support mouse and touch.
- **Inspect:** move over the canvas to read coordinates. Shortcuts are V, L, P, W and I; Delete removes a selected shape, Escape cancels a draft, and Undo restores the last edit.
- **Viewport:** change destination width/height; clipped output and scale factors update immediately.

## Testing

Mathematical tests cover outcodes, accepted/rejected/clipped lines, horizontal/vertical and corner cases, polygon boundary passes, concavity, duplicate vertices, degenerate contact and viewport scaling. The Playwright specification covers startup, drawing, scenario selection, window gestures, viewport changes, panel splitters, numeric scrubbing, floating/docking, the separate projection window and reset.

```bash
npm test
npm run test:e2e
```

Delivery verification in the implementation environment: `npm test -- --reporter=dot` passed (6 files, 35 tests), and `npm run build` passed including the strict TypeScript project check. Browser interaction scenarios are defined in `e2e/cliplab.spec.ts`, but `npm run test:e2e` could not start because `@playwright/test` is absent from the installed `node_modules` (`playwright: not found`). The cached Chromium binary also could not launch in this sandbox (`setsockopt: Operation not permitted`), so rendered browser interaction was not verified. Run the browser suite in an environment with Playwright installed and browser processes permitted. A production build emitted only a stale Browserslist data warning.

## Known limitations

- Classic Sutherland–Hodgman returns one contour. A concave polygon whose intersection has multiple disconnected components needs an extension that returns multiple contours.
- The workspace has a fixed world-coordinate extent; window movement and resizing are limited to that visible range.
- Geometry edits and scenario selection are not persisted; only panel layout is saved in local storage. The application has no file export.
- The separate projection window relies on the browser's popup permission. If it is blocked, allow popups for ClipLab and use **Project** again.
- Browser-level tests require the Playwright package and an environment that permits launching Chromium.
