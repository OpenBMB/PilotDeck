import { test, expect } from './fixtures/scroll-test.mjs';
import { readable, token } from './theme-assertions.mjs';

test.use({ serviceWorkers: 'block' });

async function openChat(page, baseURL, theme) {
  const frames = [];
  const model = { mode: 'model', provider: 'fixture', model: 'chat' };
  const sessionId = 'web:composer';
  await page.addInitScript(theme => {
    localStorage.setItem('userLanguage', 'en');
    localStorage.setItem('themeMode', theme);
    localStorage.setItem('pilotdeck-light-appearance-v1', JSON.stringify({ preset: theme === 'dark' ? 'mint' : 'blue' }));
  }, theme);
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    let json = {};
    if (path === '/api/auth/status') json = { authDisabled: true };
    else if (path.includes('onboarding-status')) json = { hasCompletedOnboarding: true };
    else if (path === '/api/projects') json = [{ name: 'general', kind: 'general', fullPath: '/fixture/general', sessions: [] }];
    else if (path === '/api/settings/permissions') json = { success: true, permissions: { skipPermissions: false, allowedTools: [], askTools: [], disallowedTools: [] } };
    else if (path === '/api/models') json = { items: [{ ...model, id: 'fixture/chat', displayName: 'Chat model', available: true, capabilities: {} }], defaultSelection: model };
    else if (path.includes('/sessions')) json = { sessions: [], messages: [], hasMore: false, total: 0 };
    else if (path.includes('/files')) json = [];
    await route.fulfill({ json });
  });
  await page.routeWebSocket('**/ws**', socket => socket.onMessage(message => {
    const frame = JSON.parse(String(message));
    frames.push(frame);
    if (frame.type === 'pilotdeck-command') {
      socket.send(JSON.stringify({ kind: 'session_created', sessionId, newSessionId: sessionId, provider: 'pilotdeck', runId: frame.options.runId }));
    }
  }));
  await page.goto(new URL('/p/general', baseURL).href);
  const surface = page.locator('.pd-composer-input-surface');
  await expect(surface).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#root')).not.toHaveAttribute('data-pilotdeck-startup');
  return { surface, frames };
}

test('mixed attachments share the input surface, scroll horizontally and collapse after removal', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 400, height: 760 });
  const { surface } = await openChat(page, baseURL, 'dark');
  const editor = surface.locator('textarea');
  const empty = await surface.boundingBox();
  let attachments;
  const upload = Promise.withResolvers();
  await page.route('**/api/uploads**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/uploads') {
      attachments = request.postDataJSON().files.map(file => ({
        attachmentId: file.clientFileId, name: file.name, bytes: file.size, mimeType: file.mimeType,
        relativePath: '.tmp/chat-uploads/draft/' + file.name,
      }));
      await upload.promise;
    }
    if (path.endsWith('/events')) return route.fulfill({ contentType: 'text/event-stream', body: '' });
    await route.fulfill({ json: { uploadId: 'draft', status: 'completed', attachments } });
  });
  const image = { name: 'image.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#5279a2"/></svg>') };
  const files = ['notes.txt', 'draft.txt'].map(name => ({ name, mimeType: 'text/plain', buffer: Buffer.from('Example') }));
  await surface.locator('input[type=file]:not([webkitdirectory])').setInputFiles([image, ...files]);
  try {
    await expect(surface.getByRole('progressbar')).toHaveCount(3);
    await expect(surface.locator('button[type=submit]')).toBeDisabled();
  } finally {
    upload.resolve();
  }
  const send = surface.getByRole('button', { name: 'Send', exact: true });
  await expect(send).toBeEnabled();
  await expect(send).toHaveCSS('background-color', await token(page, '--pd-accent-strong'));
  await expect(send).toHaveCSS('border-radius', '50%');
  await readable(send, 'dark composer action');
  const preview = name => surface.getByRole('button', { name: 'Preview ' + name, exact: true });
  await expect(preview(image.name).getByRole('img')).toHaveJSProperty('naturalWidth', 80);
  await expect(preview('notes.txt')).toContainText('TXT · 7 B');
  const first = await preview(image.name).boundingBox();
  const last = await preview(files[1].name).boundingBox();
  expect(first.y).toBe(last.y);
  expect(first.y + first.height).toBeLessThanOrEqual((await editor.boundingBox()).y);
  expect(await surface.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  const next = surface.getByRole('button', { name: 'Scroll attachments right' });
  const previous = surface.getByRole('button', { name: 'Scroll attachments left' });
  const rail = surface.getByRole('group', { name: '3 attachments' });
  await expect(next).toBeVisible();
  const bounds = await rail.boundingBox();
  expect((await next.boundingBox()).x).toBeGreaterThanOrEqual(bounds.x + bounds.width);
  await next.click();
  await expect(preview(files[0].name)).toBeInViewport({ ratio: 0.99 });
  await next.click();
  await expect(preview(files[1].name)).toBeInViewport({ ratio: 0.99 });
  const back = await previous.boundingBox();
  expect(back.x + back.width).toBeLessThanOrEqual(bounds.x);
  await preview(files[1].name).click();
  await expect(page.getByRole('dialog').locator('pre')).toHaveText('Example');
  await page.keyboard.press('Escape');
  await previous.click();
  await expect(preview(files[0].name)).toBeInViewport({ ratio: 0.99 });
  await previous.click();
  await expect(preview(image.name)).toBeInViewport({ ratio: 0.99 });
  await page.setViewportSize({ width: 900, height: 760 });
  await expect(next).toHaveCount(0);
  await expect(previous).toHaveCount(0);
  await page.setViewportSize({ width: 400, height: 760 });
  await expect(next).toBeVisible();
  for (const file of [...files.toReversed(), image]) {
    await surface.getByRole('button', { name: 'Remove attachment ' + file.name, exact: true }).click();
  }
  await expect(send).toBeDisabled();
  await expect.poll(async () => (await surface.boundingBox()).height).toBe(empty.height);
});

test('themed send and stop share a circle and preserve queue and abort behavior', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 400, height: 760 });
  const { surface, frames } = await openChat(page, baseURL, 'light');
  const editor = surface.locator('textarea');
  const send = surface.getByRole('button', { name: 'Send', exact: true });
  const stop = surface.getByRole('button', { name: 'Stop', exact: true });
  await editor.fill('Review the draft');
  await expect(send).toBeEnabled();
  const accent = await token(page, '--pd-accent');
  await expect(send).toHaveCSS('background-color', accent);
  await expect(send).toHaveCSS('border-radius', '50%');
  await expect(send.locator('.lucide-arrow-up')).toBeVisible();
  await readable(send, 'light composer action');
  const { width, height } = await send.boundingBox();
  expect(width).toBe(height);
  await send.click();
  await expect(stop).toBeEnabled();
  await expect(page).toHaveURL(/\/web(%3A|:)composer$/);
  await expect(stop).toHaveCSS('border-radius', '50%');
  await expect(stop.locator('.lucide-square')).toBeVisible();
  expect(await stop.boundingBox()).toMatchObject({ width, height });
  await editor.fill('Follow-up');
  await expect(surface.getByRole('button', { name: 'Queue message' })).toBeEnabled();
  await editor.fill('');
  await expect(stop).toHaveCSS('background-color', accent);
  const beforeStop = await stop.boundingBox();
  await stop.click();
  await expect.poll(() => frames.filter(frame => frame.type === 'abort-session')).toMatchObject([{ sessionId: 'web:composer' }]);
  await expect(surface.getByRole('status')).toHaveText('Waiting for stop confirmation…');
  const stopping = surface.getByRole('button', { name: /Stopping/ });
  await expect(stopping).toBeDisabled();
  expect(await stopping.boundingBox()).toEqual(beforeStop);
});
