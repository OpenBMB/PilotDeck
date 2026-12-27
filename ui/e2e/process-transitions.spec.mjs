import { test, expect } from '@playwright/test';

async function watchHeight(page, selector) {
  await page.evaluate(selector => {
    const node = document.querySelector(selector);
    window.transitionSamples = [];
    window.originalTransitionNode = node;
    const token = (window.transitionSamplingToken ?? 0) + 1;
    window.transitionSamplingToken = token;
    const sample = () => {
      if (window.transitionSamplingToken !== token) return;
      window.transitionSamples.push(node?.getBoundingClientRect().height ?? 0);
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  }, selector);
}

async function expectSmoothClose(page) {
  await expect.poll(() => page.evaluate(() => window.originalTransitionNode?.getBoundingClientRect().height ?? 0)).toBe(0);
  const heights = await page.evaluate(() => { window.transitionSamplingToken++; return window.transitionSamples; });
  expect(heights.some(height => height > 0 && height < Math.max(...heights) - 1)).toBe(true);
}

async function expectSmoothOpen(page) {
  await expect.poll(() => page.evaluate(() => window.transitionSamples.at(-1))).toBeGreaterThan(0);
  await page.waitForTimeout(520);
  const heights = await page.evaluate(() => { window.transitionSamplingToken++; return window.transitionSamples; });
  expect(heights.some(height => height > 0 && height < Math.max(...heights) - 1)).toBe(true);
}

async function watchWidths(page) {
  await expect(page.locator('[data-chat-scroll-content]')).toBeAttached();
  await page.evaluate(() => {
    window.widthSamples = [];
    const end = performance.now() + 650;
    const sample = () => {
      const viewport = document.querySelector('[data-chat-search-surface]');
      const content = document.querySelector('[data-chat-scroll-content]').getBoundingClientRect();
      window.widthSamples.push([viewport.clientWidth, content.width, content.left, document.documentElement.scrollWidth]);
      if (performance.now() < end) requestAnimationFrame(sample);
    };
    sample();
  });
}

async function expectStableWidths(page) {
  await page.waitForTimeout(680);
  const samples = await page.evaluate(() => window.widthSamples);
  for (let index = 0; index < 4; index++) {
    const values = samples.map(sample => sample[index]);
    expect(Math.max(...values) - Math.min(...values)).toBeLessThan(1);
  }
}

test('thinking closes smoothly, continuous work keeps its seat, and prose closes just its interval', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(() => window.streamFixture.think('A reasoning paragraph.\n\n'.repeat(20)));
  const thinkingBody = '[data-thinking-state] > .chat-process-disclosure';
  await expect.poll(() => page.locator(thinkingBody).evaluate(node => node.getBoundingClientRect().height)).toBeGreaterThan(100);
  await watchHeight(page, thinkingBody);
  await page.evaluate(() => window.streamFixture.tool());
  await expectSmoothClose(page);
  const seat = page.locator('[data-process-block]');
  await seat.evaluate(node => { window.workSeat = node; });
  await page.evaluate(() => { window.streamFixture.finishTool(); window.streamFixture.think('Check again.'); });
  expect(await seat.evaluate(node => node === window.workSeat)).toBe(true);
  await expect(seat.locator(':scope > button')).toHaveAttribute('aria-expanded', 'true');
  await watchHeight(page, '[data-process-block] > .chat-process-disclosure');
  await page.evaluate(() => window.streamFixture.text('First visible progress reply.'));
  await expectSmoothClose(page);
  expect(await seat.evaluate(node => node === window.workSeat)).toBe(true);
  await expect(page.getByText('First visible progress reply.', { exact: true })).toBeVisible();
  await page.evaluate(() => { window.streamFixture.tool('next-tool'); window.streamFixture.finishTool('next-tool');
    window.streamFixture.text('Final visible answer.'); window.streamFixture.complete(); });
  const runHeader = page.locator('[data-turn-process-header] button');
  await expect(runHeader).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('First visible progress reply.', { exact: true })).not.toBeInViewport();
  await expect(page.getByText('Final visible answer.', { exact: true })).toBeVisible();
  await runHeader.click();
  await expect(page.locator('[data-process-block]')).toHaveCount(2);
  await expect(page.locator('[data-process-block] > button[aria-expanded="false"]')).toHaveCount(2);
  await expect(page.getByText('First visible progress reply.', { exact: true })).toBeVisible();
  await expect(page.getByText('Final visible answer.', { exact: true })).toBeVisible();
});

test('answering a question collapses its original card while a batched final reply drains gradually', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  const fullText = 'The task continues with the selected route. '.repeat(100) + 'FINAL_END';
  await page.evaluate(text => window.streamFixture.askQuestion(text), fullText);
  const question = page.locator('[data-question-seat]');
  await question.getByRole('button', { name: /Continue Keep working/ }).click();
  await page.screenshot({ path: test.info().outputPath('question-light.png'), animations: 'disabled' });
  await page.evaluate(() => { window.streamFixture.setAppearance('default', true); return window.streamFixture.setLanguage('zh-CN'); });
  await page.screenshot({ path: test.info().outputPath('question-dark-zh.png'), animations: 'disabled' });
  await watchHeight(page, '[data-question-seat]');
  await question.getByRole('button', { name: /提交/ }).click();
  // The same seat survives the response dispatch; its subtree is inaccessible during exit.
  expect(await page.evaluate(() => window.originalTransitionNode.getAttribute('aria-hidden'))).toBe('true');
  const firstLength = await page.locator('[class~="group/assistant-msg"]').last().textContent();
  expect(firstLength?.length ?? 0).toBeLessThan(fullText.length);
  await expectSmoothClose(page);
  await expect(question).toHaveCount(0);
  await expect(page.getByText(/FINAL_END/)).toBeVisible();
  await expect(page.locator('[data-question-seat]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Next step Continue 已回答/ })).toHaveCount(0);
  await page.locator('[data-turn-process-header] button').click();
  await page.locator('[data-question-tool] > button').click();
  await expect(page.getByRole('button', { name: /Next step Continue 已回答/ })).toBeVisible();
});

test('reduced motion closes disclosures without a height transition', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(() => window.streamFixture.think('A short thought.'));
  const body = page.locator('[data-thinking-state] > .chat-process-disclosure');
  expect(await body.evaluate(node => parseFloat(getComputedStyle(node).transitionDuration))).toBeLessThan(0.001);
  await page.evaluate(() => window.streamFixture.tool());
  await expect.poll(() => body.evaluate(node => node.getBoundingClientRect().height)).toBe(0);
});

test('completion smoothly folds every intermediate process into the single measured turn header', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(() => { window.streamFixture.beginTurn(); window.streamFixture.think('Inspect the first step.'); });
  await page.evaluate(() => { window.streamFixture.tool(); window.streamFixture.finishTool(); window.streamFixture.text('Visible progress reply.'); });
  await expect(page.getByText('Visible progress reply.', { exact: true })).toBeVisible();
  await page.getByText('Visible progress reply.', { exact: true }).evaluate(node => { window.progressProse = node; });
  await page.evaluate(() => { window.streamFixture.tool('second'); window.streamFixture.finishTool('second'); window.streamFixture.think('Final checks.\n\n'.repeat(20)); });
  const header = page.locator('[data-turn-process-header] button');
  await expect(header).toHaveAttribute('aria-expanded', 'true');
  const regions = page.locator('[data-turn-process-member]');
  await expect(regions).toHaveCount(2);
  await regions.first().evaluate(node => { window.originalRunRegion = node; });
  await watchHeight(page, '[data-turn-process-region]');
  await page.evaluate(() => { window.streamFixture.text('Final answer stays visible.'); window.streamFixture.complete(29000); });
  await expect(header).toHaveText('Processed 29s');
  await expect(header).toHaveAttribute('aria-expanded', 'false');
  await expect(regions).toHaveCount(3);
  await expectSmoothClose(page);
  await expect.poll(() => regions.evaluateAll(nodes => nodes.reduce((height, node) => height + node.getBoundingClientRect().height, 0))).toBe(0);
  expect(await regions.first().evaluate(node => node === window.originalRunRegion)).toBe(true);
  expect(await page.getByText('Visible progress reply.', { exact: true }).evaluate(node => node === window.progressProse)).toBe(true);
  await expect(page.getByText('Visible progress reply.', { exact: true })).not.toBeInViewport();
  await expect(page.getByText('Final answer stays visible.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Fetched https:\/\/example.com/ })).toHaveCount(0);
  const controlIds = (await header.getAttribute('aria-controls')).split(' ');
  expect(controlIds).toHaveLength(3);
  await page.evaluate(() => window.streamFixture.setLanguage('zh-CN'));
  await expect(header).toHaveText('已处理 29 秒');
  await page.screenshot({ path: test.info().outputPath('turn-completed-collapsed-light.png'), animations: 'disabled' });
  await page.evaluate(() => window.streamFixture.setAppearance('default', true));
  await page.screenshot({ path: test.info().outputPath('turn-completed-collapsed-dark.png'), animations: 'disabled' });
  await header.click();
  await expect(page.locator('[data-process-block] > button')).toHaveCount(2);
  await expect(page.locator('[data-process-block] > button').first()).toBeVisible();
  await expect(page.locator('[data-process-block] > button').last()).toBeVisible();
  await expect(page.getByText('Visible progress reply.', { exact: true })).toBeVisible();
  expect(await regions.evaluateAll(nodes => nodes.map(node => node.hasAttribute('data-turn-process-prose') ? 'prose' : 'work'))).toEqual(['work', 'prose', 'work']);
  await page.evaluate(() => window.streamFixture.beginTurn('next-user'));
  await expect(header.first()).toHaveAttribute('aria-expanded', 'false');
});

test('nested work and tool details animate both ways without changing conversation width', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 500 });
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(() => {
    window.streamFixture.beginTurn();
    window.streamFixture.tool('shell', 'Bash', { command: 'echo ' + 'wide-command-'.repeat(200), description: 'Inspect output' });
    window.streamFixture.finishTool('shell', 'output line\n'.repeat(60));
    window.streamFixture.text('Final response.'); window.streamFixture.complete(3000);
  });
  const run = page.locator('[data-turn-process-header] button');
  const block = page.locator('[data-process-block] > button');
  for (const theme of ['default', 'mint']) {
    await page.evaluate(theme => window.streamFixture.setAppearance(theme, theme === 'mint'), theme);
    await watchWidths(page);
    await watchHeight(page, '[data-turn-process-member]');
    await run.click();
    await expectSmoothOpen(page); await expectStableWidths(page);

    await watchWidths(page); await watchHeight(page, '[data-process-block] > .chat-process-disclosure');
    await block.click();
    await expectSmoothOpen(page); await expectStableWidths(page);
    const tool = page.locator('[data-tool-id="shell"] button').first();
    const body = '[data-tool-id="shell"] > .chat-process-disclosure';
    await watchWidths(page); await watchHeight(page, body);
    await tool.click();
    await expectSmoothOpen(page); await expectStableWidths(page);
    await expect(page.locator('[data-chat-search-surface]')).toHaveCSS('scrollbar-gutter', 'stable');
    expect(await page.locator('[data-chat-search-surface]').evaluate(node => node.scrollHeight > node.clientHeight)).toBe(true);
    const details = page.getByRole('region', { name: 'Tool details' });
    await expect(details).toHaveCSS('max-height', '320px');
    await page.getByRole('button', { name: 'Expand fully' }).click();
    await expect.poll(() => details.evaluate(node => node.getBoundingClientRect().height)).toBeGreaterThan(600);
    await page.getByRole('button', { name: 'Limit height' }).click();
    await expect(details).toHaveCSS('max-height', '320px');
    await page.screenshot({ path: test.info().outputPath(`tool-expanded-${theme}.png`), animations: 'disabled' });

    for (const [button, selector] of [[tool, body], [block, '[data-process-block] > .chat-process-disclosure'], [run, '[data-turn-process-member]']]) {
      await watchWidths(page); await watchHeight(page, selector); await button.click();
      await expectSmoothClose(page); await expectStableWidths(page);
    }
  }
});

test('multi-select answers survive history refresh in a compact full-width question tool', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  const questions = [
    { header: 'Scope', question: 'Which paths?', multiSelect: true, options: [{ label: 'A, B' }, { label: 'C' }, { label: 'D' }] },
    { header: 'Detail', question: 'How detailed?', options: [{ label: 'Summary' }, { label: 'Full' }] },
  ];
  await page.evaluate(questions => {
    window.streamFixture.beginTurn(); window.streamFixture.askQuestions(questions, 'Final selected route.');
  }, questions);
  const panel = page.locator('[data-question-panel]');
  const counter = panel.getByRole('button', { name: /[12] \/ 2/ });
  await counter.click();
  await expect(counter).toHaveText('2 / 2');
  await expect(panel.getByRole('button', { name: /Submit/ })).toBeDisabled();
  await page.keyboard.press('Enter');
  await expect(counter).toHaveText('1 / 2');
  await page.keyboard.press('0');
  await expect(panel.getByRole('textbox')).toBeFocused();
  await panel.getByRole('button', { name: /Other/ }).click();
  const option = label => panel.getByRole('button', { name: new RegExp(` ${label}$`) });
  await option('A, B').click(); await option('C').click(); await option('D').click(); await option('C').click();
  expect(await option('A, B').evaluate(node => node.getBoundingClientRect().height)).toBeLessThanOrEqual(40);
  await panel.getByRole('button', { name: /Other/ }).click();
  await panel.getByRole('textbox').fill('Custom, answer');
  await panel.getByRole('button', { name: /Next/ }).click(); await option('Summary').click();
  await counter.click();
  await expect(panel.getByRole('textbox')).toHaveValue('Custom, answer');
  await page.keyboard.press('Enter');
  await expect(counter).toHaveText('2 / 2');
  await page.keyboard.press('Enter');
  await expect(counter).toHaveText('1 / 2');
  await counter.click();
  await panel.getByRole('button', { name: /Back/ }).click();
  await expect(option('A, B')).toHaveAttribute('aria-pressed', 'true');
  await expect(option('D')).toHaveAttribute('aria-pressed', 'true');
  await expect(option('C')).toHaveAttribute('aria-pressed', 'false');
  await panel.getByRole('button', { name: /Next/ }).click();
  await page.screenshot({ path: test.info().outputPath('question-compact-options.png'), animations: 'disabled' });
  await panel.getByRole('button', { name: /Submit/ }).click();
  const history = await page.evaluate(() => window.streamFixture.getMessages());
  expect(history.find(message => message.kind === 'tool_result').toolUseResult.answers).toEqual({
    'Which paths?': ['A, B', 'D', 'Custom, answer'], 'How detailed?': 'Summary',
  });
  await page.route('**/api/sessions/scroll-fixture/messages*', route => route.fulfill({ json: { messages: history, total: history.length } }));
  await page.evaluate(() => window.streamFixture.refresh());
  const run = page.locator('[data-turn-process-header] button');
  await expect(run).toHaveAttribute('aria-expanded', 'false'); await run.click();
  const header = page.locator('[data-question-tool] > button');
  await expect(header).toContainText('Answered 2/2');
  await watchHeight(page, '[data-question-tool] > .chat-process-disclosure'); await header.click();
  await expectSmoothOpen(page);
  const card = page.locator('[data-question-transcript]');
  const tool = page.locator('[data-question-tool]');
  expect((await tool.boundingBox()).width - (await card.boundingBox()).width).toBeLessThan(24);
  expect(await card.getByRole('button').first().evaluate(node => node.getBoundingClientRect().height)).toBeLessThanOrEqual(36);
  await card.getByRole('button', { name: /Scope\s*A, B, D, Custom, answer/ }).click();
  await expect(card.locator('[data-answer-selected="true"]')).toHaveCount(3);
  await expect(card.getByText('A, B', { exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('question-compact-transcript.png'), animations: 'disabled' });
});

test('todo acknowledgement has one animated checklist and shares the process rhythm', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(() => {
    window.streamFixture.beginTurn();
    window.streamFixture.tool('todo', 'TodoWrite', { markdown: '- [x] Inspect changes\n- [ ] Verify changes\n- [ ] Publish changes' });
    window.streamFixture.finishTool('todo', 'Todo list updated');
  });
  const todo = page.locator('[data-todo-tool] > button');
  await expect(todo).toHaveText('Todo list1/3 completed');
  await expect(page.getByText('Details', { exact: true })).toHaveCount(0);
  await watchHeight(page, '[data-todo-tool] > .chat-process-disclosure'); await todo.click(); await expectSmoothOpen(page);
  await expect(page.getByText('Inspect changes', { exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('todo-compact-light.png'), animations: 'disabled' });
  await page.evaluate(() => { window.streamFixture.setAppearance('default', true); return window.streamFixture.setLanguage('zh-CN'); });
  await expect(todo).toContainText('待办事项');
  await page.screenshot({ path: test.info().outputPath('todo-compact-dark.png'), animations: 'disabled' });
  await watchHeight(page, '[data-todo-tool] > .chat-process-disclosure'); await todo.click(); await expectSmoothClose(page);
});

test('native task disclosures keep their content mounted through both transitions', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(() => {
    window.streamFixture.tool('tasks', 'TaskList', {});
    window.streamFixture.finishTool('tasks', Array.from({ length: 8 }, (_, index) => `#${index + 1}. [pending] Verify task ${index + 1}`).join('\n'));
  });
  const summary = page.locator('details > summary');
  await expect(summary).toHaveAttribute('aria-expanded', 'true');
  await watchHeight(page, 'details > .chat-process-disclosure'); await summary.click(); await expectSmoothClose(page);
  await expect(summary).toHaveAttribute('aria-expanded', 'false');
  await watchHeight(page, 'details > .chat-process-disclosure'); await summary.click(); await expectSmoothOpen(page);
  await expect(page.getByText('Verify task 8', { exact: true })).toBeVisible();
  await watchHeight(page, 'details > .chat-process-disclosure'); await summary.press('Enter'); await expectSmoothClose(page);
});

test('file generation shows live path and size before writing, then opens a bounded large-file preview', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(() => {
    window.streamFixture.beginTurn(); window.streamFixture.think('Review the implementation.');
    window.streamFixture.prepareFile('write-large', 0);
  });
  const preparing = page.locator('[data-file-input-status]');
  await expect(preparing).toHaveCount(1);
  await expect(preparing).toContainText('Generating file content');
  await preparing.evaluate(node => { window.preparingNode = node; });
  await watchWidths(page);
  await page.evaluate(() => window.streamFixture.prepareFile('write-large', 64 * 1024, 'src/example.ts'));
  await expect(preparing).toContainText('example.ts');
  await expect(preparing).toContainText('64.0 KB received');
  await expectStableWidths(page);
  expect(await preparing.evaluate(node => node === window.preparingNode)).toBe(true);
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await page.evaluate(() => { window.streamFixture.setAppearance('mint', true); return window.streamFixture.setLanguage('zh-CN'); });
  await expect(preparing).toContainText('正在生成文件内容');
  await expect(preparing).toContainText('已接收 64.0 KB');
  await page.screenshot({ path: test.info().outputPath('file-preparation-dark-zh.png'), animations: 'disabled' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await preparing.locator('svg').evaluate(node => getComputedStyle(node).animationName)).toBe('none');
  await page.evaluate(() => window.streamFixture.tool('write-large', 'write_file', {
    file_path: 'src/example.ts', content: Array.from({ length: 10_000 }, (_, index) => `// line ${index}`).join('\n'),
  }));
  await expect(preparing).toHaveCount(0);
  const tool = page.locator('[data-tool-id="write-large"]');
  await expect(tool).toHaveCount(1);
  await expect(tool.locator(':scope button').first()).toContainText('example.ts');
  await tool.locator(':scope button').first().click();
  await expect(tool.locator('[data-file-preview-line]')).toHaveCount(200);
  await expect(tool).toContainText('已显示 200/10000 行');
  await page.screenshot({ path: test.info().outputPath('large-file-preview-dark-zh.png'), animations: 'disabled' });
  await tool.getByRole('button', { name: '显示更多行' }).click();
  await expect(tool.locator('[data-file-preview-line]')).toHaveCount(400);
  await page.evaluate(() => { window.streamFixture.finishTool('write-large', 'Saved');
    window.streamFixture.text('File written successfully.'); window.streamFixture.complete(); });
  const turn = page.locator('[data-turn-process-header] button');
  await expect(turn).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('File written successfully.', { exact: true })).toBeVisible();
  await turn.click();
  const process = page.locator('[data-process-block] > button');
  await expect(process).toHaveAttribute('aria-expanded', 'false');
  await process.click();
  await expect(tool.locator('[data-file-preview-line]')).toHaveCount(400);
});

test('file results wait for execution to stop and remain last when work is reopened', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(() => {
    window.streamFixture.beginTurn();
    window.streamFixture.tool('write', 'write_file', { file_path: 'report.txt', content: 'Synthetic report.' });
    window.streamFixture.finishTool('write', 'Written');
    window.streamFixture.text('Checking the generated report.');
    window.streamFixture.files('incomplete');
    window.streamFixture.tool('verify', 'run_command', { command: 'verify report.txt' });
    window.streamFixture.finishTool('verify', 'Verified');
  });
  const card = page.getByTestId('turn-changes-card');
  await expect(card).toHaveCount(0);
  await page.evaluate(() => window.streamFixture.complete(5000));
  await expect(card).toBeVisible();
  await expect(page.locator('[data-turn-process-header] button')).toHaveAttribute('aria-expanded', 'false');
  expect(await card.evaluate(node => {
    const work = [...document.querySelectorAll('[data-process-block]')].at(-1);
    return Boolean(work.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)
      && !node.closest('[data-turn-process-region]');
  })).toBe(true);
  // A later final reply moves the one footer to the new tail, after all prose.
  await page.evaluate(() => { window.streamFixture.text('Report complete.'); window.streamFixture.complete(5000); });
  await expect(card).toHaveCount(1);
  await expect(card).toBeVisible();
  await expect(page.getByText('Report complete.', { exact: true })).toBeVisible();
  expect(await card.evaluate(node => Boolean([...document.querySelectorAll('[data-assistant-quote-source]')].at(-1)
    .compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  const turn = page.locator('[data-turn-process-header] button');
  await expect(turn).toHaveAttribute('aria-expanded', 'false');
  await turn.click();
  await expect(page.getByText('Checking the generated report.', { exact: true })).toBeVisible();
  await expect(card).toBeVisible();
  await turn.click();
  await expect(card).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('turn-file-footer.png'), animations: 'disabled' });
});

for (const toolName of ['generate_image', 'edit_image', 'generate_video']) {
  test(`intermediate ${toolName} shows independent generation feedback and closes smoothly`, async ({ page }) => {
    const image = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
    await page.route('**/api/image-generation/**', route => route.fulfill({ contentType: 'image/gif', body: image }));
    await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
    await page.evaluate(name => {
      window.streamFixture.beginTurn();
      window.streamFixture.tool('media-call', name, { purpose: 'intermediate', prompt: 'A site asset', output_path: 'assets/example.png' });
    }, toolName);
    const generation = page.locator('[data-media-surface]');
    const surface = generation.locator('.generated-image-surface');
    await expect(surface).toBeVisible();
    await expect(surface).toHaveAttribute('aria-busy', 'true');
    expect(await surface.evaluate(node => getComputedStyle(node, '::before').animationName)).toBe('image-generation-shimmer');
    await page.locator('[data-turn-process-header] button').click();
    await expect(surface).toBeVisible();
    expect(await surface.evaluate(node => !node.closest('[data-turn-process-region], [data-process-block]'))).toBe(true);
    await page.evaluate(() => window.streamFixture.setAppearance('default', true));
    await page.screenshot({ path: test.info().outputPath(`${toolName}-generating-dark.png`), animations: 'disabled' });
    await watchHeight(page, '[data-media-surface]');
    await page.evaluate(name => {
      const result = name === 'generate_video'
        ? { videoGeneration: { videoId: 'video-1', sessionId: 'fixture', purpose: 'intermediate' } }
        : { imageGeneration: { imageId: 'image-1', sessionId: 'fixture', purpose: 'intermediate', width: 24, height: 16, mimeType: 'image/gif' } };
      window.streamFixture.finishTool('media-call', 'Site asset ready', result);
      window.streamFixture.text('The site is ready.');
      window.streamFixture.complete(5000);
    }, toolName);
    await expectSmoothClose(page);
    await expect(surface).toHaveCount(0);
    await expect(page.getByText('The site is ready.', { exact: true })).toBeVisible();
    await page.locator('[data-turn-process-header] button').click();
    await page.locator('[data-process-block] > button').click();
    await page.locator('.tool-call[data-tool-id="media-call"] > div > button').click();
    if (toolName === 'generate_video') await expect(page.locator('video')).toBeVisible();
    else await expect(page.locator('.generated-image-preview.is-loaded img')).toBeVisible();
    await expect(page.locator('[data-media-surface] .generated-image-surface')).toHaveCount(0);
  });
}

test('model-call gaps show one spinning status between tools and real output', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  const status = page.locator('[data-process-status="live-model-call"]');
  await page.evaluate(() => { window.streamFixture.beginTurn(); window.streamFixture.tool('gap-tool'); });
  await expect(status).toHaveCount(0);
  await page.evaluate(() => window.streamFixture.finishTool('gap-tool'));
  await expect(status).toHaveText('Calling model...');
  await expect(status.locator('svg').first()).toHaveCSS('animation-name', 'spin');
  const order = await status.evaluate(node => Boolean(document.querySelector('[data-process-block]')
    .compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING));
  expect(order).toBe(true);
  for (const preset of ['default', 'paper', 'mint', 'sand', 'custom', 'dark']) {
    await page.evaluate(p => window.streamFixture.setAppearance(p === 'dark' ? 'default' : p, p === 'dark'), preset);
    await expect(status).toHaveCount(1);
    await expect(status.locator('svg').first()).toHaveCSS('animation-name', 'spin');
  }
  await page.evaluate(() => window.streamFixture.setLanguage('zh-CN'));
  await expect(status).toHaveText('调用模型中...');
  await page.screenshot({ path: test.info().outputPath('model-call-gap-dark-zh.png'), animations: 'disabled' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(status.locator('svg').first()).toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => window.streamFixture.think('Continue reasoning.'));
  await expect(status).toHaveCount(0);
  await page.evaluate(() => { window.streamFixture.tool('gap-next'); window.streamFixture.finishTool('gap-next'); });
  await expect(status).toBeVisible();
  await page.evaluate(() => window.streamFixture.prepareFile('gap-write', 2048, 'src/example.ts'));
  await expect(status).toHaveCount(0);
  await page.evaluate(() => { window.streamFixture.tool('gap-write', 'write_file', { file_path: 'src/example.ts', content: 'Example' });
    window.streamFixture.finishTool('gap-write'); });
  await expect(status).toBeVisible();
  await page.evaluate(() => window.streamFixture.askQuestion());
  await expect(status).toHaveCount(0);
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(() => { window.streamFixture.beginTurn(); window.streamFixture.tool('reply-tool'); window.streamFixture.finishTool('reply-tool'); });
  await expect(status).toBeVisible();
  await page.evaluate(() => window.streamFixture.text('The answer is streaming.'));
  await expect(status).toHaveCount(0);
  await page.evaluate(() => window.streamFixture.complete(5000));
  await expect(status).toHaveCount(0);
});

test('decision card previews the batch and keeps its controls reachable on narrow screens', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(async () => {
    window.streamFixture.setAppearance('default');
    await window.streamFixture.setLanguage('zh-CN');
    window.streamFixture.showRequests(['beijing', 'shanghai'].map(city => ({
      requestId: city, toolName: 'bash', context: { proposedRules: ['bash:curl:*'] }, input: { command: 'curl https://example.com/' + city },
    })));
  });
  const panel = page.getByRole('region', { name: /允许执行这 2 条命令/ });
  await expect(panel.getByText('curl https://example.com/beijing')).toBeVisible();
  await expect(panel.getByText('curl https://example.com/shanghai')).toBeVisible();
  await expect(panel.getByRole('checkbox')).toHaveCount(0);
  await expect(panel.getByRole('button')).toHaveText(['本次全部允许', '始终允许', '全部拒绝']);
  await expect(panel.getByRole('button', { name: '始终允许' })).toHaveAttribute('title', /bash:curl:/);
  await panel.screenshot({ path: test.info().outputPath('approval-zh.png') });
  await page.setViewportSize({ width: 360, height: 560 });
  await expect(panel.getByRole('button', { name: '始终允许' })).toBeInViewport();
  await panel.getByRole('button', { name: '全部拒绝' }).click();
  await expect(panel).toHaveCount(0);
  await page.evaluate(() => {
    window.streamFixture.setAppearance('default', true);
    window.streamFixture.showRequests([{
      requestId: 'risk', toolName: 'bash', context: { reviewReason: 'risk' },
      input: { command: 'curl https://example.com/' + 'x'.repeat(1200), description: '查询北京今天的天气' },
    }]);
  });
  const risk = page.getByRole('region', { name: '允许执行这条命令吗？' });
  await expect(risk.getByRole('button')).toHaveText(['允许一次', '始终允许', '拒绝']);
  await expect(risk.getByRole('button', { name: '始终允许' })).toBeDisabled();
  await expect(risk.getByRole('heading', { name: '允许执行这条命令吗？' })).toBeVisible();
  await expect(risk.getByText('查询北京今天的天气')).toBeVisible();
  await expect(risk.getByText('详情')).toHaveCount(0);
  await expect(risk.getByRole('button', { name: '允许一次' })).toBeInViewport();
  const body = risk.locator('.pd-decision-body');
  expect(await body.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight > el.clientHeight)).toBe(true);
  await body.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect(risk.getByRole('button', { name: '拒绝' })).toBeInViewport();
  await risk.screenshot({ path: test.info().outputPath('risk-zh-dark.png') });
});

test('decision card fits four described options above the desktop footer and wraps them on mobile', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.evaluate(async () => {
    window.streamFixture.setAppearance('default');
    await window.streamFixture.setLanguage('zh-CN');
    window.streamFixture.showRequests([{
      requestId: 'places', toolName: 'AskUserQuestion', input: { questions: [{
        header: '目的地', question: '周末想去哪些地方？', multiSelect: true,
        options: ['美术馆', '老街', '咖啡馆', '公园'].map(label => ({
          label, description: '适合周末散步，沿途有许多值得停下来拍照的地方。',
        })),
      }] },
    }]);
  });
  const panel = page.getByRole('region', { name: '周末想去哪些地方？' });
  const option = panel.getByRole('button', { name: /美术馆/ });
  const transparent = 'rgba(0, 0, 0, 0)';
  await expect(option).toHaveCSS('background-color', transparent);
  await option.hover();
  await expect(option).not.toHaveCSS('background-color', transparent);
  await option.click();
  await page.mouse.move(0, 0);
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await expect(option).not.toHaveCSS('background-color', transparent);
  await expect(panel.getByRole('button', { name: /老街/ })).toHaveCSS('background-color', transparent);
  const body = panel.locator('.pd-decision-body');
  expect(await body.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
  const rowHeight = await option.evaluate(el => el.offsetHeight);
  expect(rowHeight).toBeLessThanOrEqual(40);
  await panel.screenshot({ path: test.info().outputPath('places.png'), animations: 'disabled' });
  await page.setViewportSize({ width: 360, height: 560 });
  expect(await option.evaluate(el => el.offsetHeight)).toBeGreaterThan(rowHeight);
  expect(await body.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(panel.locator('.pd-decision-button.primary')).toBeInViewport();
});

test('decision card lets users review a long plan and change their feedback', async ({ page }) => {
  await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
  await page.setViewportSize({ width: 720, height: 720 });
  await page.evaluate(() => {
    window.streamFixture.setAppearance('custom');
    window.streamFixture.showRequests([{
      requestId: 'plan', toolName: 'ExitPlanModeV2',
      input: { plan: '# Forecast report\n\n## Steps\n\n1. **Read** the forecast.\n2. Compare the temperatures.\n3. Write the report.\n\n' + 'Additional details.\n\n'.repeat(24) },
    }]);
  });
  const plan = page.getByRole('region', { name: 'Proceed with this plan?' });
  await expect(plan.getByRole('listitem')).toHaveCount(3);
  const heading = plan.getByRole('heading', { name: 'Forecast report' });
  await expect(heading).toHaveCSS('font-size', '14px');
  await expect(heading).toHaveCSS('font-weight', '500');
  const section = plan.getByRole('heading', { name: 'Steps' });
  await expect(section).toHaveCSS('font-size', '13px');
  await expect(section).toHaveCSS('font-weight', '500');
  await expect(plan.getByRole('listitem').first()).toHaveCSS('font-weight', '400');
  await expect(plan.getByText('Read', { exact: true })).toHaveCSS('font-weight', '500');
  await plan.screenshot({ path: test.info().outputPath('plan.png') });
  await plan.getByRole('button', { name: 'Suggest changes' }).click();
  await expect(plan.getByRole('textbox')).toBeFocused();
  await expect(plan.getByRole('textbox')).toBeInViewport();
  await plan.getByRole('textbox').fill('Include wind speed');
  await plan.getByRole('button', { name: 'Cancel' }).click();
  await plan.getByRole('button', { name: 'Suggest changes' }).click();
  await expect(plan.getByRole('textbox')).toHaveValue('Include wind speed');
  await plan.getByRole('button', { name: 'Send feedback' }).click();
  await expect(plan).toHaveCount(0);
});
