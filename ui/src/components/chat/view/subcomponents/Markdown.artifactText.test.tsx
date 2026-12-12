// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Markdown } from './Markdown';

afterEach(cleanup);

const artifact = {
  name: '今日热点-2026-08-0803.docx',
  path: 'reports/今日热点-2026-08-0803.docx',
};

describe('Markdown artifact file text', () => {
  it.each([
    ['plain filename', `已完成今日热点总结并生成文件： ${artifact.name}`, `已完成今日热点总结并生成文件： ${artifact.name}`],
    ['Markdown link', `[打开 Word 文件：${artifact.name}](${artifact.name})`, `打开 Word 文件：${artifact.name}`],
  ])('presents a generated Unicode artifact as text for a %s', (_, input, expected) => {
    render(<Markdown artifactFiles={[artifact]} onFileOpen={vi.fn()}>{input}</Markdown>);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(expected)).toBeTruthy();
  });

  it('cleans malformed sandbox links with spaces without exposing the target', () => {
    const spacedArtifact = {
      name: '优秀共产党员推荐审批表-补充 DSMDEM.docx',
      path: 'deliverables/优秀共产党员推荐审批表-补充 DSMDEM.docx',
    };
    render(
      <Markdown artifactFiles={[spacedArtifact]} onFileOpen={vi.fn()}>
        {`[下载：${spacedArtifact.name}](sandbox:/mnt/data/${spacedArtifact.name})`}
      </Markdown>,
    );

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(`下载：${spacedArtifact.name}`)).toBeTruthy();
    expect(document.body.textContent).not.toContain('sandbox:');
  });

  it('keeps external web links clickable', () => {
    render(
      <Markdown artifactFiles={[artifact]} onFileOpen={vi.fn()}>
        {'查看 [官方网站](https://example.com/report)。'}
      </Markdown>,
    );

    const link = screen.getByRole('link', { name: '官方网站' });
    expect(link.getAttribute('href')).toBe('https://example.com/report');
  });

  it('does not rewrite artifact-looking text inside code', () => {
    render(
      <Markdown artifactFiles={[artifact]} onFileOpen={vi.fn()}>
        {`\`[${artifact.name}](${artifact.name})\``}
      </Markdown>,
    );

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(`[${artifact.name}](${artifact.name})`)).toBeTruthy();
  });
});
