import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

interface Box { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

function canvasPoint(box: Box, x: number, y: number) {
  const scale = Math.min(box.width / 1000, box.height / 620);
  const letterboxX = (box.width - 1000 * scale) / 2;
  const letterboxY = (box.height - 620 * scale) / 2;
  return { x: box.x + letterboxX + (500 + x * 22) * scale, y: box.y + letterboxY + (310 - y * 22) * scale };
}

async function clickWorld(page: Page, x: number, y: number) {
  const canvas = page.locator('svg.world-canvas');
  const box = await canvas.boundingBox();
  if (box === null) throw new Error('Workspace canvas is not visible.');
  const point = canvasPoint(box, x, y);
  await page.mouse.click(point.x, point.y);
}

async function openDockPanel(page: Page, panel: 'Algorithm' | 'Viewport') {
  const expandButton = page.getByRole('button', { name: 'Expand analysis panel' });
  if (await expandButton.isVisible()) await expandButton.click();
  await page.getByRole('tab', { name: panel, exact: true }).click();
}

test('starts with the compact workspace and exposes a live line trace on demand', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Clipping workspace' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Properties inspector' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Expand analysis panel' })).toBeVisible();
  await openDockPanel(page, 'Algorithm');
  await expect(page.getByRole('heading', { name: 'Algorithm inspector' })).toBeVisible();
  await expect(page.getByText('CLIP STEP')).toBeVisible();
  await openDockPanel(page, 'Viewport');
  await expect(page.getByRole('heading', { name: 'Viewport output' })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('creates a line and polygon through the drawing tools', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Line tool' }).click();
  await clickWorld(page, -4, -2);
  await clickWorld(page, 4, 2);
  await expect(page.getByRole('button', { name: 'Line 1', exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Polygon tool' }).click();
  await clickWorld(page, -4, -3);
  await clickWorld(page, 2, -3);
  await clickWorld(page, 2, 3);
  await expect(page.getByRole('button', { name: /Finish polygon/ })).toBeVisible();
  await page.getByRole('button', { name: /Finish polygon/ }).click();
  await expect(page.getByRole('button', { name: 'Polygon 3', exact: false })).toBeVisible();
});

test('loads a polygon scenario and shows its boundary walkthrough', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Demonstration scenario').selectOption('concave-polygon');
  await expect(page.locator('.breadcrumb b')).toHaveText('Concave polygon');
  await openDockPanel(page, 'Algorithm');
  await page.getByRole('tab', { name: 'Polygon clipping' }).click();
  await expect(page.getByRole('heading', { name: 'Clip against left' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Polygon before and after clipping/ })).toBeVisible();
});

test('drags and resizes the clipping window and edits its dimensions', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Move window tool' }).click();
  const canvas = page.locator('svg.world-canvas');
  const box = await canvas.boundingBox();
  if (box === null) throw new Error('Workspace canvas is not visible.');
  const inspector = page.getByRole('complementary', { name: 'Properties inspector' });
  const xminInput = inspector.locator('.window-properties').getByRole('spinbutton', { name: 'X', exact: true });
  const before = await xminInput.inputValue();
  const start = canvasPoint(box, 0, 0);
  const end = canvasPoint(box, 2, 1);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 4 });
  await page.mouse.up();
  await expect(xminInput).not.toHaveValue(before);

  const handle = page.locator('[aria-label="nw resize handle"]');
  const handleBox = await handle.boundingBox();
  if (handleBox === null) throw new Error('Resize handle is not visible.');
  await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(handleBox.x + handleBox.width / 2 + 15, handleBox.y + handleBox.height / 2 - 15);
  await page.mouse.up();

  const widthInput = inspector.locator('.window-properties').getByRole('spinbutton', { name: 'W', exact: true });
  await widthInput.fill('18');
  await expect(widthInput).toHaveValue('18');
});

test('viewport size changes recalculate mapping and reset restores the scenario', async ({ page }) => {
  await page.goto('/');
  await openDockPanel(page, 'Viewport');
  const viewport = page.locator('.viewport-controls');
  const widthInput = viewport.getByRole('spinbutton', { name: 'W', exact: true });
  await widthInput.fill('400');
  await expect(widthInput).toHaveValue('400');
  await expect(page.getByText('px / unit').first()).toBeVisible();
  await page.getByRole('button', { name: 'Open concept guide' }).click();
  await expect(page.getByRole('dialog', { name: 'Clipping, step by step' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to workspace' }).click();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(widthInput).toHaveValue('300');
  const inspector = page.getByRole('complementary', { name: 'Properties inspector' });
  await expect(inspector.locator('.window-properties').getByRole('spinbutton', { name: 'X', exact: true })).toHaveValue('-10');
});

test('opens a separate live viewport projection window', async ({ page }) => {
  await page.goto('/');
  await openDockPanel(page, 'Viewport');
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open viewport projection in a separate window' }).click();
  const popup = await popupPromise;
  await expect(popup.getByRole('heading', { name: 'Viewport output' })).toBeVisible();
  await expect(popup.getByRole('img', { name: 'Clipped geometry mapped to the destination viewport' })).toBeVisible();
  const stageBounds = await popup.locator('.viewport-stage').boundingBox();
  const footerBounds = await popup.locator('.viewport-footer').boundingBox();
  if (stageBounds === null || footerBounds === null) throw new Error('Projection output or footer is missing.');
  expect(stageBounds.height).toBeGreaterThan(footerBounds.height);

  const popupWidth = popup.locator('.viewport-controls').getByRole('spinbutton', { name: 'W', exact: true });
  await popupWidth.fill('420');
  const editorWidth = page.locator('.viewport-controls').getByRole('spinbutton', { name: 'W', exact: true });
  await expect(editorWidth).toHaveValue('420');
  await popup.getByRole('button', { name: 'Close projection window' }).click();
});

test('splitters resize with the pointer and keyboard, while numeric labels scrub', async ({ page }) => {
  await page.goto('/');
  const inspectorSplitter = page.getByRole('separator', { name: 'Resize properties panel' });
  const initialInspectorWidth = Number(await inspectorSplitter.getAttribute('aria-valuenow'));
  await inspectorSplitter.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(inspectorSplitter).toHaveAttribute('aria-valuenow', String(initialInspectorWidth + 12));

  await openDockPanel(page, 'Algorithm');
  const dockSplitter = page.getByRole('separator', { name: 'Resize bottom panel' });
  const initialDockHeight = Number(await dockSplitter.getAttribute('aria-valuenow'));
  await dockSplitter.focus();
  await page.keyboard.press('ArrowUp');
  await expect(dockSplitter).toHaveAttribute('aria-valuenow', String(initialDockHeight + 12));

  const xScrubButton = page.getByRole('button', { name: 'Drag or use arrow keys to adjust X' }).first();
  const xInput = page.locator('.window-properties').getByRole('spinbutton', { name: 'X', exact: true });
  const before = Number(await xInput.inputValue());
  await xScrubButton.focus();
  await page.keyboard.press('ArrowRight');
  await expect(xInput).toHaveValue(String(before + 1));
});

test('docks, floats, resizes and tears off analysis panes', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Detach Algorithm' }).click();
  const floatingAlgorithm = page.getByRole('region', { name: 'Algorithm inspector floating window' });
  await expect(floatingAlgorithm).toBeVisible();
  const initialWidth = await floatingAlgorithm.evaluate((element) => element.style.width);
  const eastHandle = page.getByRole('separator', { name: 'Resize Algorithm inspector e' });
  await eastHandle.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => floatingAlgorithm.evaluate((element) => element.style.width)).not.toBe(initialWidth);
  await floatingAlgorithm.getByRole('button', { name: 'Dock Algorithm inspector' }).click();
  await expect(floatingAlgorithm).toHaveCount(0);

  const algorithmTab = page.getByRole('tab', { name: 'Algorithm', exact: true });
  const tabBox = await algorithmTab.boundingBox();
  const canvasBox = await page.locator('svg.world-canvas').boundingBox();
  if (tabBox === null || canvasBox === null) throw new Error('Dock tab or canvas is not visible.');
  const floatingPoint = { x: canvasBox.x + canvasBox.width * 0.75, y: canvasBox.y + canvasBox.height * 0.35 };
  await page.mouse.move(tabBox.x + tabBox.width / 2, tabBox.y + tabBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(floatingPoint.x, floatingPoint.y, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole('region', { name: 'Algorithm inspector floating window' })).toBeVisible();
});
