import { test, expect } from '@playwright/test';

test('an inspected batch closes at the limit while a short tail stays open', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  const appendCalls = async (start, end) => page.evaluate(({ start, end }) => {
    for (let index = start; index < end; index++) {
      window.streamFixture.tool(`fold-${index}`, 'bash', { command: `check ${index}` });
      window.streamFixture.finishTool(`fold-${index}`, `Result ${index}`);
    }
  }, { start, end });
  await page.evaluate(() => window.streamFixture.beginTurn());
  await appendCalls(0, 2);
  const batches = page.locator('[data-process-block]');
  const first = batches.first().locator(':scope > button');
  const tool = page.locator('[data-tool-id="fold-0"] button[aria-expanded]').first();
  await tool.click();
  await expect(tool).toHaveAttribute('aria-expanded', 'true');
  await appendCalls(2, 11);
  await page.evaluate(() => window.streamFixture.tool('fold-11', 'bash', { command: 'check 11' }));
  await expect(batches).toHaveCount(1);
  await expect(batches.first()).toHaveAttribute('data-process-live', 'true');
  await expect(first).toHaveAttribute('aria-expanded', 'false');
  const body = batches.first().locator(':scope > .chat-process-disclosure');
  await expect(body).toHaveAttribute('aria-hidden', 'true');
  await expect(body).toHaveAttribute('inert', '');
  await expect.poll(() => body.evaluate(node => node.getBoundingClientRect().height)).toBeLessThan(1);
  await page.evaluate(() => window.streamFixture.finishTool('fold-11', 'Result 11'));
  await expect(batches.first()).toHaveAttribute('data-process-live', 'false');
  await expect(first).toHaveAttribute('aria-expanded', 'false');
  await appendCalls(12, 25);
  await expect(batches).toHaveCount(3);
  await expect(batches.nth(1).locator(':scope > button')).toHaveAttribute('aria-expanded', 'false');
  await expect(batches.last().locator(':scope > button')).toHaveAttribute('aria-expanded', 'true');
  await first.click();
  await expect(tool).toBeVisible();
  await expect(tool).toHaveAttribute('aria-expanded', 'true');
  await page.screenshot({ path: test.info().outputPath('inspected-batch-folding.png') });
});

test('a streaming reply closes inspected mixed work before the turn completes', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(() => {
    window.streamFixture.beginTurn();
    window.streamFixture.tool('todos', 'TodoWrite', { todos: [{ content: 'Update the page', status: 'pending' }] });
    window.streamFixture.finishTool('todos', 'ok');
    window.streamFixture.tool('write-page', 'write_file', { file_path: 'index.html', content: '<main>Example</main>' });
    window.streamFixture.finishTool('write-page', 'Written');
    window.streamFixture.think('Checking the page.');
    window.streamFixture.tool('check-page', 'bash', { command: 'verify page' });
    window.streamFixture.finishTool('check-page', 'Verified');
  });
  const process = page.locator('[data-process-block] > button').last();
  const tool = page.locator('[data-tool-id="write-page"] button[aria-expanded]').first();
  await tool.click();
  await expect(process).toHaveAttribute('aria-expanded', 'true');
  await page.evaluate(() => window.streamFixture.text('The page is ready.'));
  await expect(process).toHaveAttribute('aria-expanded', 'false');
  const body = page.locator('[data-process-block] > .chat-process-disclosure').last();
  await expect(body).toHaveAttribute('aria-hidden', 'true');
  await expect(body).toHaveAttribute('inert', '');
  await expect.poll(() => body.evaluate(node => node.getBoundingClientRect().height)).toBeLessThan(1);
  const turn = page.locator('[data-turn-process-header] button');
  await expect(turn).toHaveAttribute('aria-expanded', 'true');
  await process.click();
  await expect(tool).toBeVisible();
  await page.evaluate(() => window.streamFixture.text('The page is ready. Checks passed.'));
  await expect(process).toHaveAttribute('aria-expanded', 'true');
  await page.evaluate(() => window.streamFixture.complete(5000));
  await expect(turn).toHaveAttribute('aria-expanded', 'false');
  await turn.click();
  await expect(process).toHaveAttribute('aria-expanded', 'false');
  await process.click();
  await expect(tool).toBeVisible();
  await expect(tool).toHaveAttribute('aria-expanded', 'false');
  await tool.click();
  await expect(tool).toHaveAttribute('aria-expanded', 'true');
});

test('a new message folds inspected work and removes the previous file card', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(() => {
    window.streamFixture.beginTurn('first-user');
    window.streamFixture.think('Inspect the implementation.');
    window.streamFixture.tool('first-tool', 'run_command', { command: 'check first' });
    window.streamFixture.finishTool('first-tool', 'First result');
    window.streamFixture.text('First task complete.');
    window.streamFixture.files();
    window.streamFixture.complete(5000);
  });
  const card = page.getByTestId('turn-changes-card');
  await expect(card).toBeVisible();
  const oldTurn = page.locator('[data-turn-process-header] button').first();
  await oldTurn.click();
  const oldProcess = page.locator('[data-process-block] > button').first();
  await oldProcess.click();
  await page.locator('[data-tool-id="first-tool"] button[aria-expanded]').first().click();
  await page.locator('[data-thinking-state] > button').click();
  await page.evaluate(() => window.streamFixture.beginTurn('second-user', 'Continue with the next task.'));
  await expect(page.getByText('Continue with the next task.', { exact: true })).toBeVisible();
  await expect(oldTurn).toHaveAttribute('aria-expanded', 'false');
  await expect(card).toHaveCount(0);
  await oldTurn.click();
  await expect(oldProcess).toHaveAttribute('aria-expanded', 'false');
  await oldProcess.click();
  await expect(page.locator('[data-tool-id="first-tool"] button[aria-expanded]').first()).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('[data-thinking-state] > button')).toHaveAttribute('aria-expanded', 'false');
  await page.screenshot({ path: test.info().outputPath('new-turn-folding.png') });
});

test('long work folds bounded batches and shows the latest action without indentation', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(() => {
    window.streamFixture.beginTurn();
    for (let index = 0; index < 100; index++) {
      window.streamFixture.tool(`batch-${index}`, 'run_command', { command: `check ${index}` });
      window.streamFixture.finishTool(`batch-${index}`, 'ok');
    }
    window.streamFixture.tool('current', 'run_command', { command: 'verify latest output' });
  });
  const blocks = page.locator('[data-process-block]');
  await expect.poll(() => blocks.count()).toBeGreaterThan(1);
  const batchCount = await blocks.count();
  expect(batchCount).toBeLessThan(20);
  await expect(page.locator('[data-process-block] > button[aria-expanded="false"]')).toHaveCount(batchCount - 1);
  const live = blocks.last();
  await expect(live.locator(':scope > button')).toContainText('verify latest output');
  await expect(live.locator(':scope > button')).toHaveAttribute('aria-expanded', 'true');
  const call = live.locator('[data-tool-id="current"] button[aria-expanded]');
  await expect(call).toBeVisible();
  const parentBox = await live.locator(':scope > button').boundingBox();
  const childBox = await call.boundingBox();
  expect(Math.abs(parentBox.x - childBox.x)).toBeLessThan(1);
  await expect(live.locator('.chat-process-shimmer')).toHaveCount(2);
  const shimmer = live.locator(':scope > button .chat-process-shimmer');
  await expect(shimmer).toHaveCSS('animation-duration', '3.2s');
  const firstPosition = await shimmer.evaluate(node => getComputedStyle(node).backgroundPosition);
  await expect.poll(() => shimmer.evaluate(node => getComputedStyle(node).backgroundPosition)).not.toBe(firstPosition);
  await page.screenshot({ path: test.info().outputPath('long-work-light.png') });
  await page.evaluate(() => { window.streamFixture.setLanguage('zh-CN'); window.streamFixture.setAppearance('default', true); });
  await expect(live.locator(':scope > button')).toContainText('verify latest output');
  await page.screenshot({ path: test.info().outputPath('long-work-dark-zh.png') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(shimmer).toHaveCSS('animation-name', 'none');
  await expect(shimmer).not.toHaveCSS('color', 'rgba(0, 0, 0, 0)');
  await page.evaluate(() => {
    window.streamFixture.finishTool('current', 'verified');
    window.streamFixture.think('Rechecking the final result.');
  });
  await expect(live.locator(':scope > button')).toContainText('思考');
  // Old batch details remain available, including the first command.
  await blocks.first().locator(':scope > button').click();
  const firstBatchCalls = await blocks.first().locator('[data-tool-id]').count();
  expect(firstBatchCalls).toBeGreaterThan(1);
  expect(firstBatchCalls).toBeLessThanOrEqual(16);
});

test('reverse momentum frames remain reader-owned while a response streams', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html');
  await page.evaluate(() => window.streamFixture.text('Streaming paragraph.\n\n'.repeat(80)));
  const viewport = page.locator('[data-chat-search-surface]');
  await expect.poll(() => viewport.evaluate(node => node.scrollHeight - node.clientHeight - node.scrollTop)).toBeLessThan(3);
  await viewport.hover({ position: { x: 50, y: 300 } });
  await page.mouse.wheel(0, -300);
  await expect(viewport).toHaveAttribute('data-scroll-follow-paused', 'true');
  await page.waitForTimeout(300);
  for (const direction of [-1, 1, -1, 1]) {
    const expected = await viewport.evaluate((node, direction) => {
      node.dispatchEvent(new WheelEvent('wheel', { deltaY: direction * 60, bubbles: true }));
      node.scrollTop += direction * 30;
      node.dispatchEvent(new Event('scroll'));
      node.dispatchEvent(new WheelEvent('wheel', { deltaY: -direction * 60, bubbles: true }));
      node.scrollTop += direction * 10;
      const top = node.scrollTop;
      window.streamFixture.text('Streaming paragraph.\n\n'.repeat(100));
      return top;
    }, direction);
    await expect.poll(() => viewport.evaluate(node => node.scrollTop)).toBeCloseTo(expected, 0);
    await page.waitForTimeout(150);
    expect(await viewport.evaluate(node => node.scrollTop)).toBeCloseTo(expected, 0);
  }
});

test('image views, file edits and other actions share the batch limit and keep semantic summaries', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(() => {
    window.streamFixture.beginTurn();
    const actions = [
      ['read_file', { file_path: 'source.ts' }], ['Read', { file_path: 'diagram.png' }],
      ['view_image', { path: 'reference.jpg' }], ['edit_file', { file_path: 'source.ts' }],
      ['write_file', { file_path: 'result.ts' }], ['web_search', { query: 'reference' }],
      ['web_fetch', { url: 'https://example.com' }], ['bash', { command: 'verify' }],
      ['browser_navigate', { url: 'https://example.com' }], ['read_skill', { skillName: 'testing' }],
    ];
    actions.forEach(([name, input], index) => {
      window.streamFixture.tool(`mixed-${index}`, name, input);
      window.streamFixture.finishTool(`mixed-${index}`, 'ok');
    });
    window.streamFixture.tool('latest-image', 'read_file', { file_path: 'latest.png' });
  });
  const batches = page.locator('[data-process-block]');
  await expect(batches).toHaveCount(2);
  const summary = batches.first().locator(':scope > button');
  await expect(summary).toHaveAttribute('aria-expanded', 'false');
  await expect(summary).toContainText('Viewed 2 images');
  await expect(summary).toContainText('Edited 2 files');
  await expect(summary).toContainText('Ran 1 command');
  await expect(summary).toContainText('Loaded 1 skill');
  await expect(batches.last().locator(':scope > button')).toContainText('Viewing latest.png');
  await expect(page.getByRole('button', { name: 'Viewing latest.png', exact: true })).toBeVisible();
  await page.evaluate(() => window.streamFixture.setLanguage('zh-CN'));
  await expect(summary).toContainText('已查看 2 张图片');
  await expect(summary).toContainText('已编辑 2 个文件');
  await expect(summary).toContainText('已运行 1 条命令');
  await page.screenshot({ path: test.info().outputPath('mixed-actions-summary.png') });
  await summary.click();
  await expect(batches.first().locator('[data-tool-id]')).toHaveCount(10);
});

test('dense file changes fold earlier than short commands', async ({ page }) => {
  const measure = async dense => {
    await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
    await page.evaluate(dense => {
      window.streamFixture.beginTurn();
      for (let index = 0; index < 30; index++) {
        window.streamFixture.tool(`density-${index}`, dense ? 'write_file' : 'bash', dense
          ? { file_path: `file-${index}.ts`, content: 'large input\n'.repeat(1000) }
          : { command: 'check' });
        window.streamFixture.finishTool(`density-${index}`, 'ok');
      }
    }, dense);
    const batches = page.locator('[data-process-block]');
    await expect.poll(() => batches.count()).toBeGreaterThan(1);
    await batches.first().locator(':scope > button').click();
    return { groups: await batches.count(), firstCalls: await batches.first().locator('[data-tool-id]').count() };
  };
  const simple = await measure(false);
  const dense = await measure(true);
  expect(dense.groups).toBeGreaterThan(simple.groups);
  expect(dense.firstCalls).toBeLessThan(simple.firstCalls);
  expect(dense.firstCalls).toBeGreaterThan(1);
});

test('coordinator keeps both dispatches between its replies while worker states update in place', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(() => {
    const f = window.streamFixture;
    const task = (id, description, dispatchCallId) => ({
      id, description, dispatchCallId, role: 'local', phase: 'direct', state: 'running',
      model: 'local/test', materials: [], readMaterials: [], files: [], sent: false, updates: 0, received: 0,
    });
    const first = task('first-worker', 'Count categories', 'call-a');
    const other = task('second-worker', 'Check examples', 'call-b');
    f.beginTurn();
    f.collaboration(1);
    f.text('I will request counts and examples.');
    f.tool('call-a', 'agent', {subagent_type: 'local', prompt: first.description});
    f.tool('call-b', 'agent', {subagent_type: 'local', prompt: other.description});
    f.collaboration(2, first);
    f.collaboration(3, other);
    f.finishTool('call-a', JSON.stringify({ id: first.id }));
    f.finishTool('call-b', JSON.stringify({ id: other.id }));
    f.text('Now I can request a summary.');
    f.tool('call-c', 'agent', {subagent_type: 'cloud', prompt: 'Summarize counts'});
    f.collaboration(4, { ...task('third-worker', 'Summarize counts', 'call-c'), phase: 'prepare', parents: ['first-worker'] });
    f.finishTool('call-c', JSON.stringify({ id:'third-worker' }));
    f.collaboration(5, {...first, state:'accepted'});
  });
  const batches = page.locator('[data-workflow-delegation]');
  await expect(batches).toHaveCount(2);
  await expect(batches.first().locator('button')).toHaveCount(2);
  await expect(batches.first()).toContainText('Completed');
  await expect(page.getByText('I will request counts and examples.', {exact:true})).toBeVisible();
  await expect(page.getByText('Now I can request a summary.', {exact:true})).toBeVisible();
  await page.evaluate(() => {
    window.streamFixture.text('The weekly summary is ready.');
    window.streamFixture.complete(1200);
  });
  const main = page.locator('[data-chat-scroll-content]').first();
  await expect(main.getByText('The weekly summary is ready.', {exact:true})).toBeVisible();
  const text = await main.innerText();
  const labels = ['I will request counts and examples.', 'Count categories', 'Now I can request a summary.', 'Review cloud materials', 'The weekly summary is ready.'];
  const offsets = labels.map(label => text.indexOf(label));
  expect(offsets.every(n => n >= 0)).toBe(true);
  expect(offsets).toEqual([...offsets].sort((a,b) => a-b));
  await batches.last().getByRole('button').click();
  await expect(page.getByRole('dialog')).toContainText('Summarize counts');
  await expect(page.locator('[data-modal-overlay][role=dialog]')).toBeVisible();
  await page.getByRole('button',{name:'Back to conversation'}).click();
  await page.getByRole('button',{name:'View turn workflow'}).click();
  await page.locator('[data-worker-node="first-worker"]').click();
  await expect(page.getByRole('dialog')).toContainText('Count categories');
  await page.getByRole('button',{name:'Back to workflow'}).click();
  await expect(page.locator('[data-worker-node]')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('worker conversation shows the full assignment and a single formatted reply', async ({ page }) => {
  const report = 'The calendar works with the **public data**. It is ready for local review.';
  const assignment = 'Build the calendar\nUse the supplied holidays.';
  await page.route('**/subagent/builder/file?**', route => {
    const params = new URL(route.request().url()).searchParams;
    return route.fulfill({ body: params.get('source') === 'material' ? 'Original calendar' : '<h1>Updated calendar</h1>' });
  });
  await page.route('**/api/sessions/scroll-fixture/subagent/builder/messages*', route => route.fulfill({
    json: { messages: [
      { id: 'assignment', kind: 'text', role: 'user', content: assignment },
      { id: 'reply', kind: 'text', role: 'assistant', content: report },
    ].map(message => ({ ...message, sessionId: 'scroll-fixture::sub::builder', provider: 'pilotdeck', timestamp: '2026-09-05T00:00:00Z' })) },
  }));
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0&workerHistory');
  await page.evaluate(report => {
    const f = window.streamFixture;
    f.beginTurn();
    f.collaboration(1);
    f.tool('build', 'agent', { subagent_type: 'cloud', prompt: 'Build the calendar', delivery: 'files' });
    f.collaboration(2, { id: 'builder', dispatchCallId: 'build', phase: 'execute', role: 'cloud',
      explicitHandoff: true, parents: [], model: 'cloud/test', state: 'accepted', description: 'Build the calendar',
      report,
      sent: true, materials: ['index.html'], readMaterials: [], files: ['index.html', 'work/check.log'], updates: 0, received: 0 });
    f.finishTool('build', JSON.stringify({ id: 'builder' }));
    f.complete(500);
  }, report);
  await page.locator('[data-worker-chip="builder"]').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Completed in sandbox');
  const bubble = dialog.locator('.pd-user-message-bubble');
  await expect(bubble).toHaveCount(1);
  await expect(bubble).toContainText('Use the supplied holidays.');
  await expect(dialog.locator('strong').filter({ hasText: /^public data$/ })).toBeVisible();
  await expect(dialog.getByText(/It is ready for local review\./)).toHaveCount(1);
  await expect(dialog.getByText('Report to coordinator')).toHaveCount(0);
  await expect(dialog.getByText('work/check.log', { exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Files (2)' }).click();
  const sandbox = dialog.getByRole('region', { name: 'Sandbox changes' });
  await expect(sandbox.getByRole('button', { name: 'check.log' })).toBeHidden();
  await sandbox.getByText('work/', { exact: true }).click();
  await expect(sandbox.getByRole('button', { name: 'check.log' })).toBeVisible();
  await dialog.getByRole('region', { name: 'Received materials' }).getByRole('button', { name: 'index.html' }).click();
  await expect(dialog.locator('pre')).toHaveText('Original calendar');
  await dialog.getByRole('button', { name: 'File list' }).click();
  await sandbox.getByRole('button', { name: 'index.html' }).click();
  await expect(dialog.locator('pre')).toHaveText('<h1>Updated calendar</h1>');
  await dialog.getByRole('button', { name: 'Back to worker chat' }).click();
  await expect(bubble).toBeVisible();
  await expect(dialog.getByText(/It is ready for local review\./)).toHaveCount(1);
});

test('local worker file view opens the written destination while a report-only worker has no file button', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(() => {
    const f = window.streamFixture;
    f.beginTurn();
    f.collaboration(1);
    for (const [i, id] of ['notes', 'merge'].entries()) {
      f.tool(id, 'agent', { subagent_type: 'local', prompt: id });
      f.collaboration(i + 2, { id, description: id, dispatchCallId: id, explicitHandoff: true, role: 'local',
        phase: i ? 'integrate' : 'direct', state: 'accepted', model: 'local/test', report: 'Ready',
        materials: [], readMaterials: [], files: i ? ['release/calendar.html'] : [], publishedRoot: '/project',
        sent: false, updates: 0, received: 0 });
      f.finishTool(id, JSON.stringify({ id }));
    }
    f.complete(500);
  });
  await page.locator('[data-worker-chip="notes"]').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: /Files \(/ })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Back to conversation' }).click();
  await page.locator('[data-worker-chip="merge"]').click();
  await dialog.getByRole('button', { name: 'Files (1)' }).click();
  const published = dialog.getByRole('region', { name: 'Written to project' });
  await published.getByText('release/').click();
  await published.getByRole('button', { name: 'calendar.html' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => window.streamFixture.openedFile)).toBe('/project/release/calendar.html');
});
