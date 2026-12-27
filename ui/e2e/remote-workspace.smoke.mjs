// Run against Vite on 5187. Synthetic projects/network only; no user profile or SSH host.
import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
const base = process.env.PILOTDECK_TEST_URL || 'http://127.0.0.1:5187';
const output = path.resolve('artifacts/ssh-polish/browser');
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PILOTDECK_TEST_BROWSER_CHANNEL || 'chrome', headless: true });
try {
  for (const [language, theme] of [['en', 'light'], ['zh-CN', 'dark']]) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await context.addInitScript(({ language, theme }) => {
      localStorage.setItem('userLanguage', language); localStorage.setItem('themeMode', theme); localStorage.setItem('theme', theme);
      window.nativeOpenCalls = [];
      const original = window.fetch;
      window.fetch = (url, options) => {
        if (String(url).includes('/api/remote/projects/') && String(url).endsWith('/events')) {
          const body = new ReadableStream({ start(controller) {
            window.remoteEvents = event => controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`));
            window.remoteEvents({ type: 'status', state: 'connected' });
            options?.signal?.addEventListener('abort', () => controller.close(), { once: true });
          } });
          return Promise.resolve(new Response(body, { headers: { 'Content-Type': 'text/event-stream' } }));
        }
        return original(url, options);
      };
      if ('serviceWorker' in navigator) navigator.serviceWorker.register = () => Promise.reject(new Error('Disabled in fixture'));
    }, { language, theme });
    const page = await context.newPage(), errors = [], calls = [], creates = [];
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
    let ports = [], files = [{ name: 'hello.txt', path: '/srv/demo/hello.txt', type: 'file' }];
    await page.route('**/api/**', async route => {
      const request = route.request(), p = new URL(request.url()).pathname;
      let body = {};
      if (p === '/api/auth/status') body = { authDisabled: true };
      else if (p === '/api/projects') body = [
        { name: 'general', displayName: 'general', fullPath: '/fixture/profile', kind: 'general', workspaceCwd: '/fixture/general', sessions: [] },
        { name: 'local-demo', displayName: 'Local demo', fullPath: '/fixture/local', executionHost: 'This computer', sessions: [] },
        { name: 'remote-demo', displayName: 'Remote demo', fullPath: '/fixture/metadata', location: { kind: 'ssh', connectionId: 'fixture-host', rootPath: '/srv/demo' }, executionHost: 'Development', remoteLabel: 'Development:/srv/demo', sessions: [] },
      ];
      else if (p === '/api/remote/connections') body = { connections: [{ id: 'fixture-host', name: 'Development', host: 'example.com' }] };
      else if (p === '/api/browse-filesystem') body = { path: '/workspace', suggestions: [] };
      else if (p === '/api/remote/connections/fixture-host/browse') body = { path: '/remote', entries: [] };
      else if (p === '/api/create-folder') {
        creates.push(request.postDataJSON());
        body = { path: '/workspace/web draft' };
      }
      else if (p === '/api/remote/connections/fixture-host/folders') {
        const data = request.postDataJSON();
        creates.push(data);
        if (data.name === 'exists') return route.fulfill({ status: 409, json: { error: 'Folder already exists' } });
        body = { path: '/remote/资料 1' };
      }
      else if (p === '/api/browse-filesystem/native-folder') errors.push('Opened the server OS dialog from the browser');
      else if (p === '/api/remote/projects/remote-demo/tasks') errors.push('Unexpected task polling');
      else if (p === '/api/remote/projects/remote-demo/check' || p === '/api/remote/projects/remote-demo/reconnect') {
        body = { elapsedMs: 12 };
      }
      else if (p.includes('/remote/connections/fixture-host/ports')) {
        if (request.method() === 'POST') { calls.push(request.postDataJSON()); ports = [{ id: 'forward', remotePort: 3000, localPort: 43123, state: 'connected' }]; body = ports[0]; }
        else if (request.method() === 'DELETE') { ports = []; body = { deleted: true }; }
        else body = { ports };
      }
      else if (p.includes('onboarding-status')) body = { hasCompletedOnboarding: true };
      else if (p.includes('/messages')) body = { messages: [], hasMore: false, total: 0 };
      else if (p.includes('/sessions')) body = { sessions: [], hasMore: false, total: 0 };
      else if (p.endsWith('/files')) body = files;
      else if (p.includes('/file')) body = { content: 'Hello from the server', hash: 'fixture' };
      else if (p === '/api/config') body = { exists: true, raw: JSON.stringify({ model: { providers: {} }, memory: { enabled: false } }), validation: { valid: true, errors: [], warnings: [] } };
      else if (p.includes('/permissions')) body = { success: true, permissions: { skipPermissions: false, allowedTools: [], askTools: [], disallowedTools: [] } };
      else if (p.includes('/skills')) body = { skills: [] };
      else if (p.includes('/plugins')) body = { plugins: [] };
      else if (p.includes('models')) body = { models: [] };
      else if (p.includes('/cron')) body = { jobs: [] };
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    });
    await page.routeWebSocket('**/ws**', socket => socket.onMessage(message => { if (JSON.parse(String(message)).type === 'ping') socket.send(JSON.stringify({ type: 'pong' })); }));
    await page.goto(`${base}/p/local-demo`);
    const button = (en, zh) => page.getByRole('button', { name: language === 'en' ? en : zh, exact: true });
    await button('Create new project', '创建新项目').click();
    const location = button('Select project location', '选择项目位置');
    await expect(location).toContainText(language === 'en' ? 'Add a folder on This computer' : '在 此电脑 上添加文件夹');
    await button('Add folder', '添加文件夹').click();
    await button('Use this folder', '使用此文件夹').click();
    await expect(page.getByText('/workspace', { exact: true })).toBeVisible();
    const newFolder = page.getByRole('textbox', { name: language === 'en' ? 'New folder name' : '新文件夹名称' });
    const confirm = button('Use this folder', '使用此文件夹');
    const startFolder = async () => {
      await button('Change folder', '更换文件夹').click();
      await button('Create new folder', '新建文件夹').click();
      await expect(button('Create', '创建')).toHaveCount(0);
      await expect(confirm).toBeDisabled();
    };
    await startFolder();
    await newFolder.press('Escape');
    await expect(button('Create new folder', '新建文件夹')).toBeFocused();
    await page.keyboard.press('Enter');
    await newFolder.fill('web draft');
    await newFolder.press('Enter');
    await expect(page.getByText('/workspace/web draft', { exact: true })).toBeVisible();
    await expect(newFolder).toHaveCount(0);
    await location.click();
    await page.getByRole('menuitemradio', { name: /Development/ }).click();
    await button('Add folder', '添加文件夹').click();
    await button('Use this folder', '使用此文件夹').click();
    await expect(page.getByText('/remote', { exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: language === 'en' ? 'Project name' : '项目名称' })).toHaveValue('remote');
    await startFolder();
    await newFolder.fill('exists');
    await confirm.click();
    await expect(page.getByText(language === 'en' ? 'A file or folder with this name already exists.' : '已存在同名文件或文件夹')).toBeVisible();
    await expect(newFolder).toHaveValue('exists');
    await expect(newFolder).toBeFocused();
    await newFolder.fill('资料 1');
    await confirm.click();
    await expect(newFolder).toHaveCount(0);
    await expect(page.getByText('/remote/资料 1', { exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: language === 'en' ? 'Project name' : '项目名称' })).toHaveValue('资料 1');
    expect(creates).toEqual([{ path: '/workspace/web draft' }, { parentPath: '/remote', name: 'exists' }, { parentPath: '/remote', name: '资料 1' }]);
    await button('Cancel', '取消').click();
    try { await page.getByText('Remote demo', { exact: true }).click({ button: 'right' }); }
    catch (error) { await page.screenshot({ path: path.join(output, 'failure.png') }); await fs.writeFile(path.join(output, 'failure.txt'), await page.locator('body').innerText()); throw error; }
    await page.getByRole('menuitem', { name: language === 'en' ? 'Browse remote files' : '浏览远程文件' }).click();
    await expect(page.getByText('hello.txt', { exact: true }).first()).toBeVisible();
    expect(await page.evaluate(() => window.nativeOpenCalls)).toEqual([]);
    const connected = page.getByRole('button', { name: language === 'en' ? 'Connected' : '已连接', exact: true });
    await expect(connected).toBeVisible();
    files = [...files, { name: 'server-created.txt', path: '/srv/demo/server-created.txt', type: 'file' }];
    await page.evaluate(() => window.remoteEvents({ type: 'files', revision: 'fixture:1' }));
    await expect(page.getByText('server-created.txt', { exact: true }).first()).toBeVisible();
    const portsButton = page.getByRole('button', { name: language === 'en' ? 'Port forwarding' : '端口转发', exact: true });
    await expect(portsButton).toHaveCount(0);
    await connected.click();
    const menu = page.getByRole('dialog').filter({ has: portsButton });
    await expect(menu).toContainText('Development');
    await expect(menu).not.toContainText('/srv/demo');
    await page.getByRole('button', { name: language === 'en' ? 'Refresh connection status' : '刷新连接状态' }).click();
    await expect(page.getByText(language === 'en' ? 'Project reachable · 12 ms' : '项目可访问 · 12 毫秒')).toBeVisible();
    await portsButton.click();
    const dialog = page.getByRole('dialog', { name: language === 'en' ? 'Port forwarding' : '端口转发', exact: true });
    await dialog.getByLabel(language === 'en' ? 'Server port' : '服务器端口', { exact: true }).fill('3000');
    await dialog.getByRole('button', { name: language === 'en' ? 'Forward port' : '转发端口', exact: true }).click();
    await expect(dialog.getByRole('link')).toHaveAttribute('href', 'http://127.0.0.1:43123');
    expect(calls).toEqual([{ remotePort: 3000, localPort: 0 }]);
    const bounds = await dialog.boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0); expect(bounds.x + bounds.width).toBeLessThanOrEqual(1280);
    await page.screenshot({ path: path.join(output, `${language}-${theme}.png`) });
    await dialog.getByRole('button', { name: language === 'en' ? 'Stop forwarding port 43123' : '停止转发端口 43123' }).click();
    await expect(dialog.getByRole('link')).toHaveCount(0);
    await dialog.getByRole('button', { name: language === 'en' ? 'Back to connection' : '返回连接菜单' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: language === 'en' ? 'Remote background tasks' : '远程后台任务' })).toHaveCount(0);
    await page.getByRole('button', { name: language === 'en' ? 'Reconnect' : '重新连接', exact: true }).click();
    await expect(page.getByText(language === 'en' ? 'Reconnected · 12 ms' : '已重新连接 · 12 毫秒')).toBeVisible();
    const paused = page.getByText(language === 'en' ? 'Auto-refresh paused' : '自动刷新已暂停', { exact: true });
    await page.evaluate(() => window.remoteEvents({ type: 'status', state: 'connected', manual: true }));
    await expect(paused).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(paused).toHaveCount(0);
    await page.evaluate(() => window.remoteEvents({ type: 'status', state: 'slow' }));
    await expect(page.getByText(language === 'en' ? 'Slow response' : '响应缓慢', { exact: true })).toBeVisible();
    await page.evaluate(() => window.remoteEvents({ type: 'status', state: 'reconnecting', error: 'Synthetic connection loss' }));
    await page.getByRole('button', { name: language === 'en' ? 'Reconnecting' : '正在重连', exact: true }).click();
    await expect(page.getByText('Synthetic connection loss')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.remoteEvents({ type: 'status', state: 'connected' }));
    await expect(connected).toBeVisible();
    expect(errors).toEqual([]);
    await context.close();
    console.log(`PASS: ${language} ${theme}, workspace pickers, remote context navigation, live file tree, ports and connection actions`);
  }
} finally { await browser.close(); }
