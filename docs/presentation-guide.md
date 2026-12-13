# ClipLab presentation guide

## 12–15 minute live demonstration

| Time | Demonstration | Presenter notes |
|---|---|---|
| 0:00–1:00 | Introduce the lab and coordinate spaces | Explain that dashed shapes are original world geometry, the blue rectangle is the clipping window, green is visible clipped geometry, and amber marks intersections. Point out upward world y. |
| 1:00–2:30 | Explain window and viewport | Expand the bottom dock and select Viewport. Open **Project** and move the browser window to the second display. Change width from 300 to 420 in the footer. Read `sx` and `sy`, map the selected line, and note the screen y inversion. |
| 2:30–3:30 | Fully inside line | Load **Fully inside line**. Show both `0000` outcodes, `OR = 0000`, and the accepted unchanged segment. |
| 3:30–4:30 | Fully outside line | Load **Fully outside line**. Show the shared LEFT bit and nonzero AND, then explain trivial rejection. |
| 4:30–6:30 | Crossing line | Load **Horizontal crossing**. Step through left and right intersections. Read the formula substitution and compare the result with the original line. |
| 6:30–7:30 | Boundary and corner cases | Load **Boundary line**, then **Corner contact**. Explain inclusive comparisons and why a zero-length line contact is accepted. |
| 7:30–9:00 | Move and resize window | Choose **Move window**, drag its body, then a corner handle. Observe outcodes and clipped geometry update. Drag the window X or W label in Properties to scrub its position or size, or type a value; reset the window afterward. |
| 9:00–11:00 | Polygon clipping | Load **Partially outside polygon**. Switch to the polygon tab and walk through boundary passes. Highlight each edge case and the before/after mini diagram. |
| 11:00–12:00 | Concave and degenerate polygons | Load **Concave polygon** and explain traversal order. Load **Polygon corner contact** to show a point result with no fill/area. |
| 12:00–13:30 | Create geometry | Draw a line with two clicks. Draw a polygon, explicitly finish it, then edit a vertex in the inspector. |
| 13:30–14:30 | Summarize algorithm tradeoffs | Contrast endpoint outcodes for segments with sequential edge clipping for polygons. Mention the single-contour limitation for disconnected concave results. |
| 14:30–15:00 | Reset and close | Reset the active scenario and summarize how window selection, clipping and viewport mapping form a viewing pipeline. |

### Workspace controls to introduce

- The canvas is the main work area; the left rail holds drawing tools and the right inspector holds the selected geometry's properties.
- The bottom Algorithm and Viewport tabs open the relevant pane only when needed. Drag a divider to change its size; double-click the divider to restore it.
- Drag a numeric field label horizontally to adjust its value. Hold Shift for fine movement, or focus the field and type a precise number.
- In Viewport, **Project** opens a separate live browser window. Move that window to the projector display; changes to the workspace clipping window and selection update there immediately.
- Click the detach icon or drag a dock tab outside the dock to float that pane. Move it by its title bar, resize an edge or corner, and choose **Dock** to return it.

## Five-minute question preparation

### Why can Cohen–Sutherland accept or reject without calculating an intersection?

If both outcodes are zero, both endpoints lie inside the rectangle and the segment is accepted. If their bitwise AND is nonzero, both endpoints share an outside half-plane, so the segment cannot enter the rectangle. The remaining cases require an intersection test.

### What does each region-code bit mean?

LEFT is `0001`, RIGHT is `0010`, BOTTOM is `0100`, and TOP is `1000`. A point can have two bits set, such as LEFT and TOP. A point on an edge has no bit for that edge because boundaries are inclusive.

![](image.png)

### Why do the two algorithms have different trace structures?

Cohen–Sutherland repeatedly updates one line endpoint and recomputes its outcode. Sutherland–Hodgman walks every polygon edge against each clipping boundary, using four inside/outside cases to build a new vertex list.

### Why are polygon boundaries processed sequentially?

The rectangle is the intersection of four half-planes. Clipping against one half-plane produces a polygon that can be input to the next. After all four passes, the remaining vertices satisfy all four constraints.

### Why is the viewport y formula different from x?

World y increases upward, but SVG screen y increases downward. `yv = vy + (ymax − yw) sy` measures downward from the top of the world window and maps to the top of the viewport.

### Does changing viewport dimensions change clipping?

No. Clipping uses world coordinates and the selected window. The viewport transformation maps already-clipped points to a destination rectangle, so changing viewport dimensions changes scale but not visibility.

### Can Sutherland–Hodgman represent every concave intersection?

It traverses concave input contours, but the classic output is one vertex sequence. Some concave polygons intersect a convex clip region in multiple disconnected components; a single sequence cannot represent those components cleanly. Multi-contour output or another polygon clipping algorithm is needed for that case.

### How are boundary contact and floating-point errors handled?

Comparisons are inclusive with a documented `1e-9` tolerance. Intersections use full-precision coordinates; rounding is applied only when formatting text. Adjacent and closing duplicate polygon vertices are cleaned with the same tolerance.

### Does SVG perform the clipping?

No. SVG renders original shapes and geometry returned from `cohenSutherland.ts` and `sutherlandHodgman.ts`. The application does not use SVG clipping paths or canvas clipping to create the mathematical results.

### What if a polygon clips down to a line or point?

The vertices are retained and classified as a segment or point with zero area. The canvas draws a line or marker instead of filling a polygon.

### How would you extend the application?

Add multi-contour polygon output, persistence and export, adaptive zoom/pan, robust scale-aware predicates, and an optional aspect-preserving viewport mode while keeping algorithms independent from rendering.
