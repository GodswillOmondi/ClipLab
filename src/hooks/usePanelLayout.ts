import { useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { DEFAULT_PANEL_LAYOUT, loadPanelLayout, savePanelLayout } from '../ui/panelLayout';
import type { PanelLayout } from '../ui/panelLayout';

function browserStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try { return window.localStorage; }
  catch { return null; }
}

export function usePanelLayout(): readonly [PanelLayout, Dispatch<SetStateAction<PanelLayout>>] {
  const [layout, setLayout] = useState<PanelLayout>(() => loadPanelLayout(browserStorage()));
  useEffect(() => {
    savePanelLayout(browserStorage(), layout);
  }, [layout]);
  return [layout, setLayout] as const;
}

export { DEFAULT_PANEL_LAYOUT };
