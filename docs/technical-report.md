# ClipLab: Interactive Demonstration of Two-Dimensional Clipping

## Abstract

ClipLab is a browser-based laboratory that demonstrates rectangular line clipping, polygon clipping and mapping from a world-coordinate window to a screen-coordinate viewport. It implements Cohen–Sutherland and Sutherland–Hodgman in standalone TypeScript modules. The application exposes endpoint outcodes, bitwise decisions, intersection formulas, polygon edge cases, intermediate vertex lists and viewport scale factors. Original geometry remains visible beside the computed result. This report describes the mathematical model, implementation, interaction design, testing strategy and limitations of the delivered application.

## 1. Introduction

Computer graphics systems often model objects in a coordinate space larger than the visible region. Before displaying a scene, a graphics pipeline must determine which parts of its geometry fall within the viewing region and map those parts to a display area. Clipping is therefore both a geometric operation and an efficiency measure: shapes beyond the selected viewing region do not contribute to the rendered image.

ClipLab was developed as an educational tool for a third-year Computer Graphics practical. A static illustration can show a clipped line, but it cannot explain why the line has those endpoints. ClipLab couples editable geometry, actual algorithm execution and a separate viewport. A student can change a coordinate or move the window and follow how the calculation responds.

## 2. Problem statement and objectives

The practical requires the independent implementation of two algorithms and a correct window-to-viewport transformation. The engineering challenge is to preserve the mathematics while presenting enough intermediate state for students to follow each decision. The interface must not hide or replace the algorithms with a rendering feature.

The project objectives are to:

1. implement Cohen–Sutherland line clipping with four endpoint outcode bits and iterative boundary intersections;
2. implement Sutherland–Hodgman polygon clipping using its four edge traversal cases;
3. show original and clipped geometry at the same time;
4. support clipping-window movement, resizing and direct coordinate edits;
5. expose intermediate values produced by the actual algorithms;
6. map clipped results into a separate, resizable viewport; and
7. provide reproducible mathematical and browser-interaction tests.

## 3. Graphics concepts and coordinate model

### 3.1 Clipping

Clipping identifies portions of a graphical primitive that lie inside a specified region and excludes portions outside it. For the rectangular window used in this application, the accepted region is the intersection of four half-planes. Clipping is needed to keep displayed geometry within a view, avoid drawing invisible sections, and focus rasterization or later rendering work on visible content.

### 3.2 Window versus viewport

The **window** is a selected rectangle in world space, represented by `xmin`, `xmax`, `ymin` and `ymax`. It answers “which part of the modeled scene is being viewed?” The **viewport** is a destination rectangle in display coordinates with a top-left origin and positive width and height. It answers “where and at what size will that selected part be displayed?”

ClipLab uses upward-increasing y in its mathematical world and downward-increasing y in SVG display coordinates. The drawing workspace maps world points into SVG screen positions. The independent viewport transform maps clipped world geometry into a destination rectangle. Keeping these conversions separate makes the coordinate conventions visible and independently testable.

## 4. Software architecture

The application uses React with strict TypeScript and Vite. The root component owns one workspace state containing the clipping window, line and polygon arrays, current selection and viewport dimensions. It derives clipping results from this state rather than storing a second mutable copy. Window gestures, coordinate edits and viewport changes therefore feed the same calculations used by the canvas, trace and properties panel.

The architecture separates four concerns:

- `src/types/geometry.ts` declares points, normalized rectangles, line segments, polygons, viewports and selections.
- `src/geometry/` contains finite-value and rectangle validation, polygon cleanup/area checks, and viewport mapping.
- `src/algorithms/` contains the clipping calculations and trace types, independent of React and SVG.
- `src/components/` renders the workspace, tool rail, compact inspector, number scrubbing, dock splitters, floating panels, algorithm walkthrough and destination viewport.
- `src/hooks/usePanelLayout.ts` and `src/ui/panelLayout.ts` restore and persist validated dock, inspector and floating-window layout preferences in browser local storage.
- `src/hooks/useViewportProjection.ts` opens and closes the separate browser presentation window and hosts the shared React portal.
- `src/geometry/objectTransform.ts` moves or scales selected geometry to an edited world-space bounding box while preserving vertex order.

SVG draws original geometry and algorithm results. No SVG `clipPath`, canvas clipping operation or geometry library participates in the clipping calculation. Scenario definitions provide editable input; they do not provide precomputed answers.

## 5. Cohen–Sutherland line clipping

### 5.1 Region codes

Each endpoint is compared with the four window edges. The assigned bits are `LEFT = 0001`, `RIGHT = 0010`, `BOTTOM = 0100` and `TOP = 1000`; a point on an edge is considered inside. A point outside in two directions can have two bits set, for example LEFT and TOP produce `1001`. ClipLab applies a shared tolerance of `10⁻⁹` world units to inclusive boundary comparisons.

### 5.2 Iterative procedure

Let the endpoint codes be `C1` and `C2`. If `C1 OR C2` is zero, both endpoints lie inside and the current segment is accepted. If `C1 AND C2` is nonzero, both endpoints share an outside half-plane and the segment is rejected. In the remaining case, the segment may cross the rectangle. The implementation selects an endpoint with a nonzero code, chooses one indicated boundary, computes an intersection, replaces that endpoint and recomputes its outcode.

For a horizontal edge `y = yb`, linear interpolation gives:

```text
t = (yb - y1) / (y2 - y1)
x = x1 + t(x2 - x1)
y = yb
```

For a vertical edge `x = xb`:

```text
t = (xb - x1) / (x2 - x1)
y = y1 + t(y2 - y1)
x = xb
```

The denominator is checked before division. A candidate intersection must also be finite. If either check fails, the algorithm safely rejects the segment. A valid segment converges after a small number of edge updates; an iteration limit guarantees termination and prevents a partial result from being displayed as accepted geometry.

### 5.3 Trace fidelity

Each trace record is created inside the same loop that makes the clipping decision. It stores the iteration number, current endpoints, both outcodes, OR and AND results, decision, selected endpoint and boundary, formula substitution, intersection and updated code. The interface renders these records directly, avoiding an explanatory sequence that could become inconsistent with the calculation.

## 6. Sutherland–Hodgman polygon clipping

The rectangular window is convex, so the input contour is passed sequentially through its left, right, bottom and top boundaries. For each pass the algorithm walks the directed polygon edges in their existing order. Given edge `S → E`, it classifies each endpoint as inside or outside the current half-plane:

| Start | End | Output vertices |
|---|---|---|
| Inside | Inside | `E` |
| Inside | Outside | Intersection of `S → E` with boundary |
| Outside | Inside | Intersection, then `E` |
| Outside | Outside | None |

Vertical boundaries solve for y at fixed x; horizontal boundaries solve for x at fixed y. Boundary comparisons are inclusive. Each pass output becomes the next pass input, retaining traversal order. Adjacent duplicate vertices and an unnecessary repeated closing vertex are removed using the shared tolerance.

The trace records each boundary, its input list, every edge’s classification, any calculated crossing, emitted vertices and output list. The visual walkthrough displays the before and after contours as well as the current edge cases. Output is identified as area, line segment, point or empty, so a boundary-only result is not drawn as a filled polygon.

The classic algorithm returns one ordered contour. Some concave polygons can intersect a convex rectangle in multiple disconnected components; a single vertex sequence cannot represent those components cleanly. Handling them requires a multi-contour extension or another polygon clipping algorithm. ClipLab includes a connected concave case and documents this representational limitation.

## 7. Window-to-viewport transformation

For a window of width `xmax − xmin` and height `ymax − ymin`, and a viewport `vw × vh`, independent scales are:

```text
sx = vw / (xmax - xmin)
sy = vh / (ymax - ymin)
```

For a world point `(xw, yw)`:

```text
xv = vx + (xw - xmin) sx
yv = vy + (ymax - yw) sy
```

Subtracting `xmin` and `ymax` expresses the point relative to the selected world rectangle. Multiplication scales it to the destination size; `(vx, vy)` translates it to the viewport origin. The y subtraction reverses direction. Separate horizontal and vertical scales are intentional and exposed numerically; a non-square viewport can stretch the geometry. The mapping module validates window and viewport dimensions before computing scales.

## 8. User-interface design and interaction

The interface is a dark, compact laboratory workspace designed for a laptop and projector. A narrow vertical tool rail sits beside a large drawing area and a resizable right-side properties inspector. The bottom dock begins collapsed and switches between the Algorithm and Viewport panes, keeping the trace and mapping controls available without competing with the canvas. Dock tabs can be detached into independent, movable and resizable floating panels; the same panels become bottom sheets at narrow widths. The Viewport pane gives the mapped SVG the main area and keeps dimension controls in its footer. Its Project action opens a separate same-origin browser window as a React portal, so it receives the current geometry, selection, clipping window and viewport dimensions without creating a second copy of the application state. The user can move that window to an external display. Divider movement, floating-window bounds and collapsed state are stored as local layout preferences. Figma-like neutral charcoal surfaces establish the editor hierarchy, with blue for selection and the clipping window, green for visible clipped geometry, and amber for intersections. Inter-style sans-serif text handles controls while monospaced text keeps coordinates and formulas aligned.

Window and object bound values can be edited numerically or changed by horizontal pointer scrubbing on their labels. Holding Shift reduces scrub sensitivity. Resizing selected object bounds scales around the top-left corner, with an optional aspect-ratio lock. Text input and keyboard control remain available for precise edits.

The workspace uses a fixed Cartesian extent. Pointer coordinates are converted from the displayed SVG bounds into world coordinates, accounting for letterboxing. Window dragging and eight resize handles use pointer events and preserve positive width and height. Numeric fields edit bounds directly. Line creation takes two clicks; polygon creation collects vertices and requires an explicit finish action. Object selection, delete, clear, undo, scenario loading and reset are provided.

Keyboard focus is visible and native buttons and labeled inputs support assistive technologies. The layout stacks panels at narrower widths, and reduced-motion preferences suppress transitions. The scenario selector loads a focus case with reference geometry, and these shapes remain editable during a demonstration.

## 9. Testing methodology and results

The test suite is divided by mathematical boundary. Cohen–Sutherland tests assert clipped coordinates, statuses, region bits and trace decisions. Polygon tests check output order, edge passes, intersections, concavity, duplicate cleanup and degenerate contacts. Viewport tests check corner and center mappings, non-square scale, negative world coordinates and invalid dimensions. Geometry utility tests cover rectangle validity, point tolerance, area classification and object-bound transforms. Panel layout tests cover corrupted settings and clamping. The Playwright specification covers startup, drawing, scenario selection, window gestures, viewport changes, keyboard splitters, numeric scrubbing, in-app detaching, the separate projection window, floating resize, docking and reset.

**Execution results:** `npm test -- --reporter=dot` passed with 6 test files and 35 tests. `npm run build` passed, including `tsc -b`, followed by Vite production bundling (1,590 modules transformed). The build printed a non-fatal warning that the cached Browserslist dataset was eight months old. The Playwright specification is present, but `npm run test:e2e` could not start because `@playwright/test` is absent from the current `node_modules` (`playwright: not found`). The cached Chromium binary also failed to launch because the process sandbox denied a required socket operation. Browser rendering and interaction checks are therefore not reported as passing; run the suite in an environment with Playwright installed and browser launch permitted.

## 10. Limitations

The workspace uses a fixed world-coordinate extent rather than zooming or panning. The classic Sutherland–Hodgman single-contour output cannot distinguish multiple disconnected clipped components. Polygon creation does not support holes. Only panel layout preferences are persisted; geometry edits are session-only, and there is no file export. The projection window depends on the browser allowing popups. Browser-level checks need the Playwright package and an environment that permits Chromium to launch. The `10⁻⁹` tolerance is suitable for the teaching-scale coordinate range but is not a scale-adaptive robust-predicate system.

## 11. Conclusion

ClipLab links three Computer Graphics topics to live, inspectable calculations. Cohen–Sutherland exposes outcodes and iterative intersection decisions; Sutherland–Hodgman shows boundary-by-boundary vertex generation; viewport mapping demonstrates scaling, translation and y inversion. The modular engine, derived UI results and targeted tests keep the application accountable to its underlying mathematics.

## References

1. Foley, J. D., van Dam, A., Feiner, S. K., and Hughes, J. F. (1996). *Computer Graphics: Principles and Practice*, 2nd edition. Addison-Wesley.
2. Hearn, D., Baker, M. P., and Carithers, W. (2010). *Computer Graphics with OpenGL*, 4th edition. Pearson.
3. Sutherland, I. E., and Hodgman, G. W. (1974). “Reentrant polygon clipping.” *Communications of the ACM*, 17(1), 32–42. https://doi.org/10.1145/360767.360802
