import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';

const root = fileURLToPath(new URL('../../', import.meta.url));
const runner = fileURLToPath(new URL('../../tests/tool/fixtures/run-legacy-chinese.ts', import.meta.url));

for (const [scenario, name] of [
  ['trace', '9\u03bcm\u666e\u901a\u57fa\u819c\u6bcd\u5377'],
  ['ambiguous', '\u6f0f\u4f1a'],
]) {
  test(`real GB18030 subprocess reaches the chat tool output intact: ${scenario}`, async ({ page }) => {
    const { result, progress } = JSON.parse(execFileSync(process.execPath,
      ['--import', 'tsx', runner, scenario], { cwd: root, encoding: 'utf8', timeout: 15_000 }));
    const expected = JSON.stringify({ NAME: name, MATERIALSPEC: 'A\u7ea7' }) + '\n';
    expect(result.type).toBe('success');
    expect(result.data.stdout).toBe(expected);
    const text = result.content.filter(block => block.type === 'text').map(block => block.text).join('');
    expect(text).toContain(`stdout:\n${expected.trimEnd()}`);
    const streamed = progress.filter(event => event.metadata?.stream === 'stdout')
      .map(event => event.metadata.chunk);
    expect(streamed.length).toBeGreaterThan(0);
    expect(streamed.join('')).toBe(expected);
    expect(progress.every(event => event.toolCallId === 'encoding-call')).toBe(true);

    await page.route('**/api/**', route => route.fulfill({ json: { config: {} } }));
    await page.goto('/e2e/fixtures/streaming-scroll.html?history=0');
    await page.waitForFunction(() => Boolean(window.streamFixture));
    await page.evaluate(({ text }) => {
      window.streamFixture.beginTurn('encoding-user', 'Read the query output');
      // Legacy generic tool rendering matches the reported screenshot.
      window.streamFixture.tool('encoding-call', 'legacy_query', {});
      window.streamFixture.finishTool('encoding-call', text);
    }, { text });
    await page.getByRole('button', { name: 'Used legacy_query', exact: true }).click();
    await expect(page.getByText(name, { exact: false })).toBeVisible();
    const body = await page.locator('body').innerText();
    expect(body).toContain('A\u7ea7');
    expect(body).not.toContain('\u0368');
    expect(body).not.toContain('\u0124');
    expect(body).not.toContain('\ufffd');
    await page.getByText(name, { exact: false }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath('chinese-tool-output.png') });
  });
}
