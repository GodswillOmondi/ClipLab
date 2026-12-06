import { useCallback, useEffect, useRef, useState } from 'react';

interface ViewportProjection {
  readonly host: HTMLElement | null;
  readonly error: string | null;
  readonly open: () => void;
  readonly close: () => void;
}

/** Opens a same-origin browser window and provides a host for a React portal. */
export function useViewportProjection(): ViewportProjection {
  const windowRef = useRef<Window | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const close = useCallback(() => {
    const projectionWindow = windowRef.current;
    windowRef.current = null;
    setHost(null);
    if (projectionWindow !== null && !projectionWindow.closed) projectionWindow.close();
  }, []);

  const open = useCallback(() => {
    const existingWindow = windowRef.current;
    if (existingWindow !== null && !existingWindow.closed) {
      existingWindow.focus();
      return;
    }

    const projectionWindow = window.open(
      '',
      'cliplab-viewport-output',
      'popup=yes,width=1180,height=820,resizable=yes,scrollbars=no',
    );
    if (projectionWindow === null) {
      setError('The browser blocked the projection window. Allow popups for ClipLab, then try again.');
      return;
    }

    try {
      const projectionDocument = projectionWindow.document;
      projectionDocument.documentElement.lang = 'en';
      projectionDocument.head.replaceChildren();
      projectionDocument.body.replaceChildren();
      projectionDocument.title = 'ClipLab — Viewport Output';

      const charset = projectionDocument.createElement('meta');
      charset.setAttribute('charset', 'utf-8');
      const viewport = projectionDocument.createElement('meta');
      viewport.name = 'viewport';
      viewport.content = 'width=device-width, initial-scale=1';
      projectionDocument.head.append(charset, viewport);

      // The portal shares React state with the editor. Copy its loaded styles so
      // the separate same-origin document receives the same local application CSS.
      for (const styleNode of document.querySelectorAll('style, link[rel="stylesheet"]')) {
        const clone = styleNode.cloneNode(true);
        if (styleNode instanceof HTMLLinkElement && clone instanceof HTMLLinkElement) clone.href = styleNode.href;
        projectionDocument.head.append(clone);
      }

      const projectionStyles = projectionDocument.createElement('style');
      projectionStyles.textContent = `
        html, body, #root { width: 100%; height: 100%; min-width: 0; min-height: 0; margin: 0; overflow: hidden; }
        body { background: var(--bg); }
      `;
      projectionDocument.head.append(projectionStyles);

      const projectionRoot = projectionDocument.createElement('div');
      projectionRoot.id = 'root';
      projectionRoot.className = 'viewport-projection-root';
      projectionDocument.body.className = 'viewport-projection-document';
      projectionDocument.body.append(projectionRoot);
      projectionWindow.addEventListener('pagehide', () => {
        if (windowRef.current === projectionWindow) {
          windowRef.current = null;
          setHost(null);
        }
      }, { once: true });

      windowRef.current = projectionWindow;
      setError(null);
      setHost(projectionRoot);
      projectionWindow.focus();
    } catch {
      projectionWindow.close();
      setError('ClipLab could not initialize the projection window. Close it and try again.');
    }
  }, []);

  useEffect(() => () => {
    const projectionWindow = windowRef.current;
    windowRef.current = null;
    if (projectionWindow !== null && !projectionWindow.closed) projectionWindow.close();
  }, []);

  return { host, error, open, close };
}
