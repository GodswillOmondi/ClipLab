import type { DockPanelId } from '../types/ui';

export interface FloatingPaneBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly zIndex: number;
}

export interface PanelLayout {
  readonly version: 1;
  readonly inspectorWidth: number;
  readonly inspectorCollapsed: boolean;
  readonly dockHeight: number;
  readonly dockCollapsed: boolean;
  readonly activeDockPanel: DockPanelId;
  readonly floating: Partial<Record<DockPanelId, FloatingPaneBounds>>;
}

export const PANEL_LAYOUT_STORAGE_KEY = 'cliplab:ui-layout:v1';

export const DEFAULT_PANEL_LAYOUT: PanelLayout = {
  version: 1,
  inspectorWidth: 304,
  inspectorCollapsed: false,
  dockHeight: 300,
  dockCollapsed: true,
  activeDockPanel: 'algorithm',
  floating: {},
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function boundedNumber(value: unknown, fallback: number, minimum: number, maximum: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(maximum, Math.max(minimum, value));
}

function parseFloatingBounds(value: unknown): FloatingPaneBounds | undefined {
  if (!isRecord(value)) return undefined;
  return {
    x: boundedNumber(value.x, 20, 0, 5000),
    y: boundedNumber(value.y, 56, 0, 5000),
    width: boundedNumber(value.width, 420, 300, 900),
    height: boundedNumber(value.height, 320, 220, 700),
    zIndex: Math.round(boundedNumber(value.zIndex, 40, 20, 100)),
  };
}

/** Parse and normalize saved editor layout. Bad or old storage safely falls back to defaults. */
export function parsePanelLayout(value: unknown): PanelLayout {
  if (!isRecord(value) || value.version !== 1) return DEFAULT_PANEL_LAYOUT;
  const floatingValue = isRecord(value.floating) ? value.floating : {};
  const algorithm = parseFloatingBounds(floatingValue.algorithm);
  const viewport = parseFloatingBounds(floatingValue.viewport);
  return {
    version: 1,
    inspectorWidth: boundedNumber(value.inspectorWidth, DEFAULT_PANEL_LAYOUT.inspectorWidth, 264, 440),
    inspectorCollapsed: value.inspectorCollapsed === true,
    dockHeight: boundedNumber(value.dockHeight, DEFAULT_PANEL_LAYOUT.dockHeight, 190, 520),
    dockCollapsed: value.dockCollapsed !== false,
    activeDockPanel: value.activeDockPanel === 'viewport' ? 'viewport' : 'algorithm',
    floating: {
      ...(algorithm === undefined ? {} : { algorithm }),
      ...(viewport === undefined ? {} : { viewport }),
    },
  };
}

export function loadPanelLayout(storage: Pick<Storage, 'getItem'> | null): PanelLayout {
  if (storage === null) return DEFAULT_PANEL_LAYOUT;
  try {
    const serialized = storage.getItem(PANEL_LAYOUT_STORAGE_KEY);
    return serialized === null ? DEFAULT_PANEL_LAYOUT : parsePanelLayout(JSON.parse(serialized) as unknown);
  } catch {
    return DEFAULT_PANEL_LAYOUT;
  }
}

export function savePanelLayout(storage: Pick<Storage, 'setItem'> | null, layout: PanelLayout): void {
  if (storage === null) return;
  try {
    storage.setItem(PANEL_LAYOUT_STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // Private browsing or a full storage quota must not prevent the editor from working.
  }
}
