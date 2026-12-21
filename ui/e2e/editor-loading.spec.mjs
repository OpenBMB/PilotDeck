import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installEditorFixture, initialText } from './support/editor-loading-fixture.mjs';

const uiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.resolve(process.env.PILOTDECK_EDITOR_BUILD_DIR || path.join(uiRoot, 'dist'));
const expectLazy = process.env.PILOTDECK_EDITOR_EXPECT_LAZY !== '0';
const editorSource = 'src/components/code-editor/view/CodeEditor.tsx';
const pdfSource = 'src/components/code-editor/view/subcomponents/PdfDocumentPreview.tsx';

test('production chat defers editors while text drafts and PDF navigation remain functional', async ({ page, baseURL }, testInfo) => {
  const manifest = JSON.parse(await fs.readFile(path.join(dist, '.vite/manifest.json'), 'utf8'));
  const requested = new Set();
  const errors = [];
  const snapshots = {};
  page.on('request', request => requested.add(new URL(request.url()).pathname.replace(/^\//, '')));
  page.on('pageerror', error => errors.push(error.message));
  const codeMirrorFiles = Object.entries(manifest).filter(([key, chunk]) =>
    /(?:^|\/)vendor-codemirror(?:-|\.)/.test(chunk.file) || /^_?vendor-codemirror(?:-|\.)/.test(key)).map(([, chunk]) => chunk.file);
  expect(codeMirrorFiles.length).toBeGreaterThan(0);
  const sawCodeMirror = () => codeMirrorFiles.some(file => requested.has(file));
  const sawPdf = () => [...requested].some(file => /(?:^|\/)(?:PdfDocumentPreview-|pdf(?:\.worker)?[.-])/.test(file));
  const { textFiles, foreignRequests } = await installEditorFixture(page, baseURL);
  try {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible({ timeout: 30000 });
    await expect(page.locator('.pd-startup-screen')).toHaveCount(0);
    await page.waitForLoadState('networkidle');
    snapshots.chat = [...requested].sort();
    if (expectLazy) {
      expect(sawCodeMirror(), 'Chat must not request the editor runtime').toBe(false);
      expect(manifest[editorSource], 'Editor must have its own lazy entry').toBeTruthy();
      expect(manifest[pdfSource], 'PDF must have its own lazy entry').toBeTruthy();
      expect(requested.has(manifest[editorSource].file)).toBe(false);
      expect(sawPdf()).toBe(false);
    } else expect(sawCodeMirror(), 'Baseline captures the intentional eager-loading difference').toBe(true);

    const toggleFiles = page.locator('.workspace-actions').getByRole('button', { name: 'Files', exact: true });
    await toggleFiles.click();
    await page.getByRole('navigation', { name: 'Workbench panels' }).getByRole('button', { name: 'Files', exact: true }).click();
    await expect(page.getByText('first.ts', { exact: true })).toBeVisible();
    if (expectLazy) {
      expect(sawCodeMirror(), 'Browsing the file tree must not open an editor').toBe(false);
      expect(requested.has(manifest[editorSource].file)).toBe(false);
    }
    await page.getByText('first.ts', { exact: true }).click();
    const editor = page.locator('.cm-content:visible');
    await expect(editor).toContainText(initialText.trim());
    expect(sawCodeMirror()).toBe(true);
    if (expectLazy) {
      expect(requested.has(manifest[editorSource].file)).toBe(true);
      expect(sawPdf()).toBe(false);
    }
    snapshots.textEditor = [...requested].sort();
    await editor.click();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.insertText('// unsaved synthetic edit');
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
    await expect(page.getByRole('tab', { name: /first.ts/ }).getByLabel('Modified')).toBeVisible();
    await page.getByText('second.ts', { exact: true }).click();
    await expect(page.locator('.cm-content:visible')).toContainText('export const second = true;');
    await page.getByRole('tab', { name: /first.ts/ }).click();
    await expect(page.locator('.cm-content:visible')).toContainText('// unsaved synthetic edit');
    expect(textFiles.get('first.ts')).toBe(initialText);

    await page.getByText('sample.pdf', { exact: true }).click();
    await expect(page.locator('[data-pdf-page-number="1"] canvas').first()).toBeVisible({ timeout: 30000 });
    await expect(page.getByRole('textbox', { name: 'Go to page', exact: true })).toBeEnabled();
    if (expectLazy) expect(requested.has(manifest[pdfSource].file)).toBe(true);
    expect(sawPdf()).toBe(true);
    const pageNumber = page.getByRole('textbox', { name: 'Go to page', exact: true });
    await pageNumber.fill('2');
    await pageNumber.press('Enter');
    await expect(pageNumber).toHaveValue('2');
    await expect(page.locator('[data-pdf-page-number="2"] canvas').first()).toBeVisible();
    await expect(page.locator('[data-pdf-page-number="2"]')).toBeInViewport({ ratio: 0.5 });
    const zoom = page.getByRole('textbox', { name: 'Zoom percentage', exact: true });
    const previousZoom = Number.parseInt(await zoom.inputValue(), 10);
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect.poll(async () => Number.parseInt(await zoom.inputValue(), 10)).toBeGreaterThan(previousZoom);
    await expect(page.locator('[data-pdf-page-number="2"] canvas').first()).toBeVisible();
    snapshots.pdf = [...requested].sort();
    await page.getByRole('tab', { name: /first.ts/ }).click();
    await expect(page.locator('.cm-content:visible')).toContainText('// unsaved synthetic edit');
    await toggleFiles.click();
    await expect(toggleFiles).toHaveAttribute('aria-pressed', 'false');
    await expect(editor).toHaveCount(0);
    // A hidden editor must not consume the chat's keyboard shortcuts.
    const intercepted = await page.evaluate(() => !document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 's', ctrlKey: true, bubbles: true, cancelable: true,
    })));
    expect(intercepted).toBe(false);
    await toggleFiles.click();
    await expect(editor).toContainText('// unsaved synthetic edit');
    await expect(page.getByRole('tab', { name: /first.ts/ }).getByLabel('Modified')).toBeVisible();
    expect(textFiles.get('first.ts')).toBe(initialText);
    expect(foreignRequests, 'Production renderer must use only this isolated fixture server').toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    const evidence = testInfo.outputPath('production-request-stages.json');
    await fs.writeFile(evidence, JSON.stringify({ expectLazy, snapshots, errors, foreignRequests }, null, 2));
    await testInfo.attach('production-request-stages', { path: evidence, contentType: 'application/json' });
  }
});

test('General preferences change the mounted editor and survive reopening it', async ({ page, baseURL }) => {
  const settings = await page.context().newPage();
  const reader = await installEditorFixture(page, baseURL);
  const writer = await installEditorFixture(settings, baseURL);
  const openEditor = async () => {
    await page.goto('/');
    const files = page.locator('.workspace-actions').getByRole('button', { name: 'Files', exact: true });
    await expect(files).toBeVisible();
    await expect(page.locator('.pd-startup-screen')).toHaveCount(0);
    if (await files.getAttribute('aria-pressed') !== 'true') await files.click();
    await page.getByRole('navigation', { name: 'Workbench panels' }).getByRole('button', { name: 'Files', exact: true }).click();
    await page.getByText('first.ts', { exact: true }).click();
    await expect(page.locator('.cm-content:visible')).toContainText(initialText.trim());
  };
  const line = page.locator('.cm-line:visible').first();
  const numbers = page.locator('.cm-lineNumbers:visible');
  const minimap = page.locator('.cm-minimap-overlay-container');
  await openEditor();
  await expect(line).toHaveCSS('font-size', '14px');
  await expect(numbers).toBeVisible();
  await expect(minimap).toHaveCount(1);
  await settings.goto('/');
  await settings.getByRole('button', { name: 'Settings', exact: true }).click();
  const size = settings.getByRole('combobox', { name: 'Font Size' });
  await expect(size).toHaveValue('14');
  expect(await settings.evaluate(() => localStorage.getItem('codeEditorFontSize'))).toBeNull();
  await size.selectOption('20');
  await expect(line).toHaveCSS('font-size', '20px');
  await expect(numbers).toHaveCSS('font-size', '20px');
  for (const name of ['Word Wrap', 'Show Line Numbers', 'Show Minimap']) {
    await settings.getByRole('switch', { name, exact: true }).click();
  }
  for (const reopen of [false, true]) {
    if (reopen) await openEditor();
    await expect(page.locator('.cm-content:visible')).toHaveClass(/cm-lineWrapping/);
    await expect(line).toHaveCSS('font-size', '20px');
    await expect(numbers).toHaveCount(0);
    await expect(minimap).toHaveCount(0);
  }
  await settings.getByRole('button', { name: 'Back to projects' }).click();
  await settings.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(size).toHaveValue('20');
  await size.selectOption('10');
  await expect(line).toHaveCSS('font-size', '10px');
  expect([...reader.foreignRequests, ...writer.foreignRequests]).toEqual([]);
});
