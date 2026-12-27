// Build the UI and desktop first. Static responses keep the native window offline.
import { _electron as electron, expect } from '@playwright/test';
import { readPermissionSettings, writePermissionSettings } from '../server/services/permissionSettings.js';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { resolve, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const dir = join(repo, 'artifacts/privacy', process.platform);
const dist = join(repo, 'ui/dist');
fs.mkdirSync(dir, { recursive: true });
for (const [lang, mode] of [
  ['zh-CN', 'dark'],
  ['en', 'light'],
]) {
  const profile = fs.mkdtempSync(join(dir, 'profile-'));
  const env = { PILOT_HOME: join(profile, 'pilot') };
  fs.writeFileSync(join(profile, 'appearance.json'), JSON.stringify({ language: lang, themeMode: mode }));
  const app = await electron.launch({
    executablePath: createRequire(import.meta.url)(join(repo, 'apps/desktop/node_modules/electron')),
    args: [
      ...(process.env.PILOTDECK_TEST_NO_SANDBOX === '1' ? ['--no-sandbox'] : []),
      join(repo, 'apps/desktop/scripts/fixtures/appearance.cjs'),
    ],
    env: { ...process.env, ...env, ELECTRON_RUN_AS_NODE: undefined, PILOTDECK_APPEARANCE_PROFILE: profile },
  });
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].showInactive());
    await page.setViewportSize({ width: 1265, height: 845 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://127.0.0.1:5187') return route.abort();
      const file = resolve(
        dist,
        ['/settings/privacy', '/p/general'].includes(url.pathname) ? 'index.html' : url.pathname.slice(1),
      );
      if (!file.startsWith(dist + sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
        return route.fulfill({ status: 404 });
      }
      return route.fulfill({ path: file });
    });
    let raw = JSON.stringify({
      agent: { model: 'test/chat' },
      model: { providers: { test: { protocol: 'openai', models: { chat: {}, 'fast/v1': {} } } } },
    });
    await page.addInitScript(
      ({ lang, mode }) => {
        localStorage.setItem('userLanguage', lang);
        localStorage.setItem('themeMode', mode);
        if ('serviceWorker' in navigator)
          navigator.serviceWorker.register = () => Promise.reject(new Error('no service worker'));
      },
      { lang, mode },
    );
    await page.route('**/api/**', async (route) => {
      const request = route.request(),
        p = new URL(request.url()).pathname;
      let body = {};
      if (p === '/api/settings/permissions')
        body = {
          success: true,
          permissions:
            request.method() === 'PUT'
              ? writePermissionSettings(request.postDataJSON(), env)
              : readPermissionSettings(env),
        };
      else if (p === '/api/config/permission-catalog') {
        body = {
          tools: ['read_file', 'write_file', 'edit_file', 'glob', 'grep', 'send_attachment', 'bash', 'terminal',
            'web_search', 'web_fetch', 'edit_notebook', 'agent', 'task_stop', 'generate_image', 'cron_create', 'read_skill'],
          agents: ['explore', 'verify'],
          mcp: [{ name: 'mcp__docs__search', server: 'docs', tool: 'search' }],
          suggestions: { bash: ['pnpm lint'], terminal: [], domains: ['docs.example'] },
        };
      } else if (p === '/api/browse-filesystem') {
        const path = new URL(request.url()).searchParams.get('path');
        body = { path: path === '~' ? '/work/demo' : path, suggestions: [] };
      } else if (p === '/api/projects')
        body = [
          {
            name: 'general',
            displayName: 'general',
            fullPath: '/work',
            workspaceCwd: '/work/demo',
            kind: 'general',
            sessions: [],
          },
        ];
      else if (p === '/api/settings/general-workspace')
        body = { directory: '', effectiveDirectory: '/work/demo', defaultDirectory: '/work/demo' };
      else if (p === '/api/models')
        body = {
          items: [
            {
              id: 'test/chat',
              provider: 'test',
              model: 'chat',
              displayName: 'Chat',
              available: true,
              capabilities: {},
            },
          ],
          defaultSelection: { mode: 'model', provider: 'test', model: 'chat' },
        };
      else if (p === '/api/auth/status') body = { authDisabled: true };
      else if (p === '/api/config') {
        if (request.method() === 'PUT') raw = request.postDataJSON().raw;
        body = { exists: true, raw, validation: { valid: true, errors: [], warnings: [] } };
      } else if (p.includes('onboarding-status')) body = { hasCompletedOnboarding: true };
      else if (p.includes('tasks')) body = { tasks: [] };
      else if (p.includes('sessions')) body = { sessions: [], hasMore: false, total: 0 };
      else if (p.includes('models')) body = { models: [] };
      else if (p.includes('skills')) body = { skills: [], plugins: [] };
      else if (p.includes('cron')) body = { jobs: [] };
      await route.fulfill({ json: body });
    });
    await page.routeWebSocket('**/ws**', (socket) => socket.onMessage(() => {}));
    await page.goto('http://127.0.0.1:5187/settings/privacy');
    const root = page.locator('.security-page-content');
    const rows = root.locator('.security-row');
    const group = (i) => root.locator('.security-groups button').nth(i);
    const snap = async (id) => {
      await page.mouse.move(0, 0);
      await page.waitForTimeout(160);
      const problems = await root.evaluate((el) =>
        [el, ...el.querySelectorAll('section,li,button,input,select,form,div,span')]
          .filter(
            (n) => !n.classList.contains('sr-only') && n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 2,
          )
          .map((n) => [n.className, n.scrollWidth, n.clientWidth]),
      );
      expect(problems, lang + ' ' + id).toEqual([]);
      await page.screenshot({ path: dir + '/' + lang + '-' + id + '.png', animations: 'disabled' });
    };
    try {
      await expect(rows).toHaveCount(6, { timeout: 18000 });
      await expect(root.locator('h2')).toHaveText(
        lang === 'zh-CN' ? ['工具规则', '权限审批'] : ['Tool rules', 'Permission approvals'],
      );
      await expect(root.getByRole('switch')).toHaveCount(0);
      const project = root.locator('.security-heading select');
      await expect(project.locator('option')).toHaveText(
        lang === 'zh-CN' ? ['所有项目', '通用对话'] : ['All projects', 'General conversations'],
      );
      await expect(project.locator('option[data-hint]')).toHaveCount(0);
      const access = root.locator('#security-global-mode');
      const reviewer = root.locator('#security-approval-model');
      await expect(access).toHaveCount(0);
      const composer = page.locator('.pd-composer-permission-button');
      const choices = page.getByRole('menuitemradio');
      const switchMode = async (from, to, expected) => {
        await page.goto('http://127.0.0.1:5187/p/general');
        await expect(composer).toBeVisible({ timeout: 18000 });
        await composer.click();
        await expect(choices).toHaveCount(3);
        await expect(choices.nth(from)).toHaveAttribute('aria-checked', 'true');
        await choices.nth(to).click();
        await expect.poll(() => readPermissionSettings(env).mode).toBe(expected);
        await page.goto('http://127.0.0.1:5187/settings/privacy');
        await expect(rows).toHaveCount(6);
        await expect(access).toHaveCount(0);
      };
      const write = rows.nth(0).locator('select');
      await expect(write.locator('option:checked')).toHaveText(lang === 'zh-CN' ? '执行前确认' : 'Ask first');
      await expect(reviewer).toHaveValue('inherit');
      await expect(root.locator('option[value="reviewTools"]')).toHaveCount(0);
      await snap('initial');
      await reviewer.selectOption('test/fast/v1');
      await expect.poll(() => parse(raw).approval?.model).toBe('test/fast/v1');
      expect(readPermissionSettings(env).mode).toBe('default');
      await switchMode(0, 1, 'autoReview');
      await expect(reviewer).toHaveValue('test/fast/v1');
      await expect(write.locator('option[value="askTools"]')).toHaveText(lang === 'zh-CN' ? '始终询问' : 'Always ask');
      await write.selectOption('reviewTools');
      await expect.poll(() => readPermissionSettings(env).reviewTools).toEqual(['write_file']);
      await page.reload();
      await expect(write).toHaveValue('reviewTools');
      await page.setViewportSize({ width: 390, height: 844 });
      await snap('mobileReview');
      await page.setViewportSize({ width: 1265, height: 845 });
      await switchMode(1, 0, 'default');
      await expect(reviewer).toHaveValue('test/fast/v1');
      await expect(write).toHaveValue('askTools');
      await expect(write.locator('option:checked')).toHaveText(lang === 'zh-CN' ? '执行前确认' : 'Ask first');
      expect(readPermissionSettings(env).reviewTools).toEqual(['write_file']);
      await switchMode(0, 1, 'autoReview');
      await expect(write).toHaveValue('reviewTools');
      await write.selectOption('default');
      await expect.poll(() => readPermissionSettings(env).reviewTools).toEqual([]);
      await expect(reviewer).toHaveValue('test/fast/v1');
      await page.reload();
      expect(readPermissionSettings(env).mode).toBe('autoReview');
      await expect(reviewer).toHaveValue('test/fast/v1');
      await snap('review');
      await switchMode(1, 0, 'default');
      await rows.nth(0).locator('select').selectOption('askTools');
      await expect(rows.nth(0).locator('select')).toHaveValue('askTools');
      await rows.nth(3).locator('select').selectOption('allowedTools');
      await expect(rows.nth(3).locator('select')).toHaveValue('allowedTools');
      await rows.nth(5).locator('select').selectOption('disallowedTools');
      await expect(rows.nth(5).locator('select')).toHaveValue('disallowedTools');
      await page.waitForTimeout(2450);
      await snap('common');

      // A project override must survive reload without replacing the global rule.
      const search = rows.nth(3).locator('select');
      await project.selectOption('/work');
      await expect(search).toHaveValue('default');
      await search.selectOption('disallowedTools');
      await expect.poll(() => readPermissionSettings(env).projectRules?.['/work']?.disallowedTools).toEqual(['web_search']);
      await page.reload();
      await expect(search).toHaveValue('allowedTools');
      await project.selectOption('/work');
      await expect(search).toHaveValue('disallowedTools');
      await search.selectOption('default');
      await expect.poll(() => readPermissionSettings(env).projectRules?.['/work']).toBeUndefined();
      await project.selectOption('');
      await expect(search).toHaveValue('allowedTools');

      await group(4).click();
      await root.locator('.security-more button').filter({ hasText: 'MCP' }).click();
      await expect(rows).toHaveCount(1);
      await expect(rows).toContainText('MCP · docs');
      await snap('catalog');
      await root.locator('.security-heading button').click();
      const fields = root.locator('.security-editor select');
      await fields.first().selectOption('@mcp');
      await fields.nth(1).selectOption('docs');
      await fields.nth(2).selectOption('mcp__docs__search');
      await expect(root.locator('.security-preview code')).toHaveText('mcp__docs__search');
      await snap('mcp');
      await root.locator('.security-editor-actions .secondary').click();
      await root.locator('.security-heading button').click();
      const form = page.locator('.security-editor');
      await form.getByRole('button', { name: 'pnpm lint' }).click();
      await expect(form.locator('input')).toHaveValue('pnpm lint');
      await form.locator('select').nth(1).selectOption('prefix');
      await form.locator('input').fill('npm install');
      await snap('editor');
      await form.locator('[type=submit]').click();
      await expect(rows).toHaveCount(4);
      await page.reload();
      await expect(rows).toHaveCount(6);
      await group(2).click();
      await snap('commands');
      await group(5).click();
      await expect(rows).toHaveCount(4);
      await expect(root.locator('.security-subrule strong')).toHaveText('npm install');
      await snap('configured');
      await page.setViewportSize({ width: 390, height: 844 });
      await snap('mobile');
      await group(0).click();
      await snap('mobileCommon');
      await root.locator('.security-heading button').click();
      await form.locator('select').nth(0).selectOption('read_file');
      await form.locator('select').nth(1).selectOption('folder');
      await form.locator('.security-target button').click();
      await page.locator('.folder-picker-confirm').click();
      await expect(form.locator('input')).toHaveValue('/work/demo');
      await snap('mobileEditor');
      await form.locator('[type=submit]').click();
      await expect(rows).toHaveCount(5);
      const folder = root.locator('.security-subrule').filter({ hasText: 'demo' });
      await expect(folder.locator('strong')).toHaveText('demo');
      await expect(folder.locator('.security-rule-name')).toHaveAttribute('title', '/work/demo/');
      await snap('mobileFolder');
      expect(readPermissionSettings(env).askTools).toContain('read_file:/work/demo/*');
      await page.setViewportSize({ width: 1265, height: 845 });
      await switchMode(0, 2, 'bypassPermissions');
      await expect(root.getByRole('alert')).toHaveCount(0);
      await expect(root.locator('.security-rule-status')).toBeVisible();
      await expect(reviewer).toHaveValue('test/fast/v1');
      expect(parse(raw).approval?.model).toBe('test/fast/v1');
      await rows.nth(1).locator('select').selectOption('askTools');
      await expect.poll(() => readPermissionSettings(env).askTools).toContain('edit_file');
      await page.reload();
      await expect(reviewer).toHaveValue('test/fast/v1');
      await expect(rows.nth(1).locator('select')).toHaveValue('askTools');
      expect(readPermissionSettings(env).mode).toBe('bypassPermissions');
      await snap('full');
      await switchMode(2, 1, 'autoReview');
      await expect(reviewer).toHaveValue('test/fast/v1');
      await reviewer.selectOption('inherit');
      await expect.poll(() => parse(raw).approval?.model).toBe('inherit');
      await page.reload();
      await expect(rows.nth(4).locator('select option:checked')).toHaveText(lang === 'zh-CN' ? '模型审批' : 'Model review');
      await expect(root.locator('.security-rule-status')).toHaveCount(0);
      await expect(rows.nth(1).locator('select')).toHaveValue('askTools');
      await expect(reviewer).toHaveValue('inherit');
      expect(readPermissionSettings(env).askTools).toContain('read_file:/work/demo/*');
      await page.goto('http://127.0.0.1:5187/p/general');
      await expect(composer).toContainText(lang === 'zh-CN' ? '帮我审批' : 'Review for me', { timeout: 18000 });
      await composer.click();
      await expect(choices.nth(1)).toHaveAttribute('aria-checked', 'true');
      await choices.first().click();
      await expect.poll(() => readPermissionSettings(env).mode).toBe('default');
      await page.goto('http://127.0.0.1:5187/settings/privacy');
      await expect(rows).toHaveCount(6);
      await expect(reviewer).toHaveValue('inherit');
      await expect(access).toHaveCount(0);
      expect(readPermissionSettings(env).skipPermissions).toBe(false);
      expect(errors).toEqual([]);
      console.log('PASS', process.platform, lang, mode);
    } catch (e) {
      console.log((await page.locator('body').innerText()).slice(0, 1500));
      throw e;
    }
  } finally {
    await app.close();
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10 });
  }
}
