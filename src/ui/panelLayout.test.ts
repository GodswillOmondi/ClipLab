import { describe, expect, it } from 'vitest';
import { DEFAULT_PANEL_LAYOUT, parsePanelLayout } from './panelLayout';

describe('panel layout persistence', () => {
  it('uses defaults for unsupported or malformed saved layouts', () => {
    expect(parsePanelLayout(null)).toBe(DEFAULT_PANEL_LAYOUT);
    expect(parsePanelLayout({ version: 2 })).toBe(DEFAULT_PANEL_LAYOUT);
    expect(parsePanelLayout({ version: 1, floating: '{bad' })).toMatchObject(DEFAULT_PANEL_LAYOUT);
  });

  it('normalizes and clamps persisted sizes and floating bounds', () => {
    const result = parsePanelLayout({
      version: 1,
      inspectorWidth: 900,
      dockHeight: 100,
      dockCollapsed: false,
      activeDockPanel: 'viewport',
      floating: {
        viewport: { x: -20, y: 80, width: 120, height: 100, zIndex: 500 },
      },
    });
    expect(result.inspectorWidth).toBe(440);
    expect(result.dockHeight).toBe(190);
    expect(result.dockCollapsed).toBe(false);
    expect(result.activeDockPanel).toBe('viewport');
    expect(result.floating.viewport).toEqual({ x: 0, y: 80, width: 300, height: 220, zIndex: 100 });
  });
});
