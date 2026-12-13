import { useRef } from 'react';
import { ArrowDownToLine, GripVertical } from 'lucide-react';
import type { KeyboardEvent, PointerEvent, ReactNode, RefObject } from 'react';
import type { DockPanelId, ResizeDirection } from '../types/ui';
import type { FloatingPaneBounds } from '../ui/panelLayout';
import { ActionMenu } from './ActionMenu';

interface PanelSplitterProps {
  readonly orientation: 'vertical' | 'horizontal';
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly defaultValue: number;
  readonly label: string;
  readonly onChange: (value: number) => void;
}

interface SplitGesture {
  readonly start: number;
  readonly value: number;
}

export function PanelSplitter({ orientation, value, min, max, defaultValue, label, onChange }: PanelSplitterProps) {
  const gesture = useRef<SplitGesture | null>(null);
  const vertical = orientation === 'vertical';

  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { start: vertical ? event.clientX : event.clientY, value };
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const initial = gesture.current;
    if (initial === null) return;
    const coordinate = vertical ? event.clientX : event.clientY;
    const direction = vertical ? -1 : -1;
    onChange(Math.min(max, Math.max(min, initial.value + (coordinate - initial.start) * direction)));
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    const increment = event.shiftKey ? 32 : 12;
    const positive = vertical ? event.key === 'ArrowLeft' : event.key === 'ArrowUp';
    const negative = vertical ? event.key === 'ArrowRight' : event.key === 'ArrowDown';
    if (!positive && !negative) return;
    event.preventDefault();
    onChange(Math.min(max, Math.max(min, value + (positive ? increment : -increment))));
  }

  return (
    <div
      className={`panel-splitter ${vertical ? 'splitter-vertical' : 'splitter-horizontal'}`}
      role="separator"
      aria-orientation={orientation}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      tabIndex={0}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={() => { gesture.current = null; }}
      onPointerCancel={() => { gesture.current = null; }}
      onKeyDown={keyDown}
      onDoubleClick={() => onChange(Math.min(max, Math.max(min, defaultValue)))}
    >
      <span aria-hidden="true"><GripVertical size={16} strokeWidth={1.5} /></span>
    </div>
  );
}

interface DockTabProps {
  readonly panel: DockPanelId;
  readonly title: string;
  readonly active: boolean;
  readonly floating: boolean;
  readonly container: HTMLElement | null;
  readonly dockBarRef: RefObject<HTMLElement | null>;
  readonly onSelect: (panel: DockPanelId) => void;
  readonly onDetach: (panel: DockPanelId, position?: { x: number; y: number }) => void;
  readonly onRaise: (panel: DockPanelId) => void;
}

interface TabGesture {
  readonly panel: DockPanelId;
  readonly startX: number;
  readonly startY: number;
  detached: boolean;
}

export function DockTab({ panel, title, active, floating, container, dockBarRef, onSelect, onDetach, onRaise }: DockTabProps) {
  const gesture = useRef<TabGesture | null>(null);

  function pointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { panel, startX: event.clientX, startY: event.clientY, detached: false };
  }

  function pointerMove(event: PointerEvent<HTMLButtonElement>) {
    const activeGesture = gesture.current;
    if (activeGesture === null || activeGesture.detached) return;
    const distance = Math.hypot(event.clientX - activeGesture.startX, event.clientY - activeGesture.startY);
    if (distance < 22) return;
    const dockBounds = dockBarRef.current?.getBoundingClientRect();
    if (dockBounds !== undefined
      && event.clientX >= dockBounds.left && event.clientX <= dockBounds.right
      && event.clientY >= dockBounds.top && event.clientY <= dockBounds.bottom) return;
    activeGesture.detached = true;
    const bounds = container?.getBoundingClientRect();
    if (bounds === undefined) return;
    onDetach(panel, {
      x: Math.max(0, Math.min(bounds.width - 300, event.clientX - bounds.left - 180)),
      y: Math.max(45, Math.min(bounds.height - 120, event.clientY - bounds.top - 18)),
    });
  }

  function pointerUp() {
    const activeGesture = gesture.current;
    gesture.current = null;
    if (activeGesture?.detached) onRaise(panel);
  }

  return (
    <div className={`dock-tab-wrap ${active ? 'active' : ''} ${floating ? 'is-floating' : ''}`}>
      <button
        type="button"
        role="tab"
        aria-selected={active}
        aria-label={`${title}${floating ? ', floating' : ''}`}
        className="dock-tab"
        onClick={() => floating ? onRaise(panel) : onSelect(panel)}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={pointerUp}
      >
        <span className={`dock-tab-dot ${panel}`} aria-hidden="true" />{title}
        {floating && <span className="dock-tab-state">Floating</span>}
      </button>
      {!floating && <ActionMenu
        label={`More ${title} actions`}
        className="dock-tab-actions-trigger"
        items={[{ label: `Detach ${title}`, onSelect: () => onDetach(panel) }]}
      />}
    </div>
  );
}

interface FloatingPanelProps {
  readonly panel: DockPanelId;
  readonly title: string;
  readonly bounds: FloatingPaneBounds;
  readonly layerSize: { width: number; height: number };
  readonly onBoundsChange: (bounds: FloatingPaneBounds) => void;
  readonly onFocus: (panel: DockPanelId) => void;
  readonly onDock: (panel: DockPanelId) => void;
  readonly children: ReactNode;
}

interface PaneGesture {
  readonly direction: ResizeDirection | 'move';
  readonly pointerX: number;
  readonly pointerY: number;
  readonly bounds: FloatingPaneBounds;
}

const resizeDirections: readonly ResizeDirection[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function resizePane(
  original: FloatingPaneBounds,
  direction: ResizeDirection,
  dx: number,
  dy: number,
  layerSize: { width: number; height: number },
): FloatingPaneBounds {
  let left = original.x;
  let right = original.x + original.width;
  let top = original.y;
  let bottom = original.y + original.height;
  if (direction.includes('w')) {
    const minimumWidth = Math.min(300, right);
    left = clamp(original.x + dx, 0, right - minimumWidth);
  }
  if (direction.includes('e')) {
    const minimumWidth = Math.min(300, Math.max(1, layerSize.width - left));
    right = clamp(original.x + original.width + dx, left + minimumWidth, layerSize.width);
  }
  if (direction.includes('n')) {
    const minimumHeight = Math.min(220, bottom);
    top = clamp(original.y + dy, 0, bottom - minimumHeight);
  }
  if (direction.includes('s')) {
    const minimumHeight = Math.min(220, Math.max(1, layerSize.height - top));
    bottom = clamp(original.y + original.height + dy, top + minimumHeight, layerSize.height);
  }
  return { ...original, x: left, y: top, width: right - left, height: bottom - top };
}

export function FloatingPanel({ panel, title, bounds, layerSize, onBoundsChange, onFocus, onDock, children }: FloatingPanelProps) {
  const gesture = useRef<PaneGesture | null>(null);

  function startGesture(event: PointerEvent<HTMLElement>, direction: PaneGesture['direction']) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { direction, pointerX: event.clientX, pointerY: event.clientY, bounds };
  }

  function updateGesture(event: PointerEvent<HTMLElement>) {
    const start = gesture.current;
    if (start === null) return;
    const dx = event.clientX - start.pointerX;
    const dy = event.clientY - start.pointerY;
    const next = { ...start.bounds, zIndex: bounds.zIndex };
    if (start.direction === 'move') {
      next.x = Math.max(0, Math.min(layerSize.width - next.width, start.bounds.x + dx));
      next.y = Math.max(0, Math.min(layerSize.height - 48, start.bounds.y + dy));
    } else {
      onBoundsChange({ ...resizePane(start.bounds, start.direction, dx, dy, layerSize), zIndex: bounds.zIndex });
      return;
    }
    onBoundsChange(next);
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!event.altKey || !event.key.startsWith('Arrow')) return;
    event.preventDefault();
    const increment = event.shiftKey ? 32 : 12;
    const next = { ...bounds };
    if (event.key === 'ArrowLeft') next.x = Math.max(0, next.x - increment);
    if (event.key === 'ArrowRight') next.x = Math.min(layerSize.width - next.width, next.x + increment);
    if (event.key === 'ArrowUp') next.y = Math.max(0, next.y - increment);
    if (event.key === 'ArrowDown') next.y = Math.min(layerSize.height - 48, next.y + increment);
    onBoundsChange(next);
  }

  function resizeKeyDown(event: KeyboardEvent<HTMLDivElement>, direction: ResizeDirection) {
    const delta = event.shiftKey ? 32 : 12;
    let dx = 0;
    let dy = 0;
    if (event.key === 'ArrowRight') dx = delta;
    if (event.key === 'ArrowLeft') dx = -delta;
    if (event.key === 'ArrowDown') dy = delta;
    if (event.key === 'ArrowUp') dy = -delta;
    if (dx === 0 && dy === 0) return;
    event.preventDefault();
    onBoundsChange(resizePane(bounds, direction, dx, dy, layerSize));
  }

  return (
    <section
      className={`floating-panel floating-panel-${panel}`}
      aria-label={`${title} floating window`}
      style={{ left: bounds.x, top: bounds.y, width: bounds.width, height: bounds.height, zIndex: bounds.zIndex }}
      onPointerDown={() => onFocus(panel)}
    >
      <div
        className="floating-panel-titlebar"
        role="toolbar"
        aria-label={`${title} window controls`}
        tabIndex={0}
        onPointerDown={(event) => startGesture(event, 'move')}
        onPointerMove={updateGesture}
        onPointerUp={() => { gesture.current = null; }}
        onPointerCancel={() => { gesture.current = null; }}
        onKeyDown={keyDown}
      >
        <span className={`dock-tab-dot ${panel}`} aria-hidden="true" />
        <strong>{title}</strong>
        <span className="floating-panel-spacer" />
        <button type="button" className="floating-panel-dock" aria-label={`Dock ${title}`} title="Dock back" onPointerDown={(event) => event.stopPropagation()} onClick={() => onDock(panel)}>
          <ArrowDownToLine size={16} strokeWidth={1.5} aria-hidden="true" /><span>Dock</span>
        </button>
      </div>
      <div className="floating-panel-content">{children}</div>
      {resizeDirections.map((direction) => (
        <div
          key={direction}
          className={`floating-resize-handle resize-${direction}`}
          role="separator"
          aria-label={`Resize ${title} ${direction}`}
          aria-orientation={direction === 'e' || direction === 'w' ? 'vertical' : 'horizontal'}
          tabIndex={0}
          onPointerDown={(event) => startGesture(event, direction)}
          onPointerMove={updateGesture}
          onPointerUp={() => { gesture.current = null; }}
          onPointerCancel={() => { gesture.current = null; }}
          onKeyDown={(event) => resizeKeyDown(event, direction)}
        />
      ))}
    </section>
  );
}
