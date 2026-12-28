import { test, expect } from '@playwright/test';
import { readable, token } from './theme-assertions.mjs';

test.use({ serviceWorkers: 'block' });

for (const scenario of ['create', 'clone', 'retry completion', 'skip']) {
  test(`onboarding opens the selected workspace: ${scenario}`, async ({ page, context }) => {
    const project = { name: 'onboarding space-项目', displayName: 'New workspace', fullPath: '/fixture/new-workspace', sessions: [] };
    const general = { name: 'general', displayName: 'General conversation', fullPath: '/fixture/general', sessions: [] };
    let completed = false, created = false, creations = 0, completions = 0;
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.addInitScript(() => localStorage.setItem('userLanguage', 'en'));
    await context.routeWebSocket('**/ws**', socket => socket.onMessage(() => {}));
    await context.route('**/api/**', async route => {
      const url = new URL(route.request().url());
      const pathname = url.pathname;
      let body = {}, status = 200;
      if (pathname === '/api/auth/status') body = { authDisabled: true };
      else if (pathname === '/api/user/onboarding-status') body = { hasCompletedOnboarding: completed };
      else if (pathname === '/api/user/complete-onboarding') {
        completions++;
        if (scenario === 'retry completion' && completions === 1) {
          status = 503; body = { error: 'Please retry completion' };
        } else completed = true;
      } else if (pathname === '/api/projects/create-workspace' || pathname === '/api/projects/clone-progress') {
        creations++; created = true;
        if (pathname.endsWith('clone-progress')) {
          expect(url.searchParams.get('path')).toBe('/fixture/new-workspace');
          expect(url.searchParams.get('githubUrl')).toBe('https://github.com/example/demo.git');
          await route.fulfill({ contentType: 'text/event-stream', body: `data: ${JSON.stringify({ type: 'complete', project })}\n\n` });
          return;
        }
        expect(route.request().postDataJSON()).toMatchObject({ path: '/fixture/new-workspace', workspaceType: 'new' });
        body = { project };
      } else if (pathname === '/api/projects') body = created ? [general, project] : [general];
      else if (pathname === '/api/config/provider') body = { exists: false, provider: null };
      else if (pathname === '/api/config/models') body = { models: [{ id: 'fixture-model' }] };
      else if (pathname === '/api/config') body = { config: {}, raw: '', exists: false, success: true };
      else if (pathname === '/api/v1/providers') body = { providers: [{ id: 'ollama', displayName: 'Ollama', requiresApiKey: false }] };
      else if (pathname.includes('sessions')) body = { sessions: [], total: 0, hasMore: false };
      else if (pathname.includes('credentials')) body = { credentials: [] };
      else if (pathname.includes('providers') || pathname.includes('models')) body = { providers: [], models: [] };
      else if (pathname.includes('tasks')) body = { tasks: [] };
      else if (pathname.includes('skills') || pathname.includes('plugins')) body = { skills: [], plugins: [] };
      await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    });

    // Replace a previous workspace selection when onboarding finishes.
    await page.goto('/p/general');
    await page.getByRole('button', { name: 'Start setup', exact: true }).click();
    await page.getByRole('button', { name: 'Ollama', exact: true }).click();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('button', { name: 'fixture-model', exact: true }).click();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Create your workspace', exact: true })).toBeVisible();
    if (scenario === 'skip') {
      await page.getByRole('button', { name: 'Start chatting', exact: true }).click();
    } else {
      await page.getByRole('textbox', { name: /^Workspace / }).fill('/fixture/new-workspace');
      if (scenario === 'clone') await page.getByRole('textbox', { name: /^GitHub URL / }).fill('https://github.com/example/demo.git');
      await page.getByRole('button', { name: 'Create workspace', exact: true }).click();
      if (scenario === 'retry completion') {
        await expect(page.getByText('Please retry completion', { exact: true })).toBeVisible();
        await expect(page).toHaveURL(/\/p\/general$/);
        await page.getByRole('button', { name: 'Create workspace', exact: true }).click();
      }
    }
    await expect(page.locator('.app-shell')).toBeVisible();
    const selected = scenario === 'skip' ? general : project;
    await expect(page).toHaveURL(new RegExp(`/p/${encodeURIComponent(selected.name)}$`));
    await expect(page.locator('.workspace-title')).toContainText(selected.displayName);
    await expect(page.locator('.onboarding-shell')).toHaveCount(0);
    expect(creations).toBe(scenario === 'skip' ? 0 : 1);
    expect(completions).toBe(scenario === 'retry completion' ? 2 : 1);
    expect(errors).toEqual([]);
  });
}

test('first-run setup follows system appearance through model testing and workspace validation', async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await context.routeWebSocket('**/ws**', socket => socket.onMessage(() => {}));
  await context.addInitScript(() => localStorage.setItem('userLanguage', 'en'));
  const responses = {
    '/api/auth/status': { authDisabled: true },
    '/api/user/onboarding-status': { hasCompletedOnboarding: false },
    '/api/projects': [],
    '/api/v1/providers': { providers: [{ id: 'ollama', displayName: 'Ollama', requiresApiKey: false }] },
    '/api/config/provider': { exists: false, provider: null },
    '/api/config/models': { models: [{ id: 'fixture-model' }] },
    '/api/config/test-connections': { status: 'manual_input_required', testId: 'fixture' },
    '/api/config': { config: {}, raw: '', exists: false, success: true },
  };
  await context.route('**/api/**', route => route.fulfill({ json: responses[new URL(route.request().url()).pathname] ?? {} }));
  await page.goto('/');
  const content = page.locator('.setup-content');
  const next = page.getByRole('button', { name: 'Continue', exact: true });
  const checkText = async (...selectors) => {
    for (const selector of selectors) await readable(page.locator(selector).first(), selector);
  };
  await expect(content).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveClass(/dark/);
  const surface = await token(page, '--pd-surface');
  const elevated = await token(page, '--pd-elevated');
  await expect(content).toHaveCSS('background-color', surface);
  await expect(page.locator('.setup-sidebar h2')).toHaveCSS('color', await token(page, '--pd-sidebar-ink'));
  await checkText('.page-intro h1', '.intro-copy', '.language-fieldset legend', '.language-option:not(.selected) strong', '.language-option.selected small');

  await page.getByRole('button', { name: 'Start setup' }).click();
  // The fixture replaces the initial catalog with the custom card and Ollama.
  await expect(page.locator('.provider-card')).toHaveCount(2);
  await checkText('.provider-card.selected strong', '.provider-card:not(.selected) strong');
  await next.click();
  await page.locator('#custom-provider-id').fill('openai');
  await expect(page.locator('#custom-provider-id')).toHaveCSS('background-color', surface);
  await checkText('.field-error', '#custom-protocol', '#custom-provider-id');
  await page.locator('.button.secondary').click();
  await page.getByRole('button', { name: 'Ollama' }).click();
  await next.click();
  await expect(page.locator('.connection-form')).toHaveCSS('background-color', elevated);
  await checkText('.select-control', '.model-id-section-label', '.model-chip-label');
  await page.getByRole('button', { name: 'fixture-model', exact: true }).click();
  await checkText('.selected-model-name', '.selected-model-test-button');
  await page.locator('.selected-model-test-button').click();
  await expect(page.getByRole('dialog')).toHaveCSS('background-color', elevated);
  await checkText('.image-capability-model', '.image-capability-choice');
  await page.locator('.image-capability-cancel').click();
  await checkText('.selected-model-status.error', '.connection-failure-reason span');
  await next.click();

  const path = page.locator('.workspace-path-control input');
  await expect(path).toHaveCSS('background-color', surface);
  await checkText('.workspace-form-row', '.workspace-name-help');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(path).toHaveAttribute('aria-invalid', 'true');
  await checkText('.invalid .workspace-name-help');
  await page.getByRole('textbox', { name: /^GitHub URL / }).fill('https://github.com/example/demo.git');
  const credential = page.locator('.workspace-simple-form input[type=password]');
  await expect(credential).toHaveCSS('background-color', surface);
  await readable(credential, 'GitHub token placeholder', '::placeholder');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(content).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(path).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});
