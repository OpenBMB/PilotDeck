// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Markdown } from './Markdown';

afterEach(cleanup);

describe('Markdown special token literals', () => {
  it('preserves Chinese stdout in a legacy Bash result without character substitutions', () => {
    const stdout = '\u516c\u6587\u5199\u4f5c | None\n\u4f1a\u8bae\u7eaa\u8981 | None\n'
      + '\u529e\u516c\u4fe1\u606f\u5316\u64cd\u4f5c\u52a9\u624b | None\n'
      + '\u4f01\u4e1a\u95ee\u7b54 | None\n\u667a\u6167\u95ee\u6570 | None';
    const content = `BASH_RESULT[success][stdout_data]\n\nstdout:\n${stdout}`;
    const { container } = render(<Markdown>{content}</Markdown>);
    expect(container.textContent).toContain(stdout);
  });
  it('shows a paragraph wrapped in bare think tags as literal text', () => {
    const content = '<think>这是一段示例文字，用于表达一个简单、清晰的想法。</think>';
    const { container } = render(<Markdown>{content}</Markdown>);

    expect(container.textContent).toBe(content);
    expect(container.querySelector('think')).toBeNull();
  });

  it('preserves bare tags as they arrive and after streaming finishes', () => {
    const content = '<think>这里是正文</think>AFTER_THINK';
    const { container, rerender } = render(<Markdown isStreaming>{''}</Markdown>);

    for (let end = 1; end <= content.length; end += 1) {
      const prefix = content.slice(0, end);
      rerender(<Markdown isStreaming>{prefix}</Markdown>);
      expect(container.textContent).toBe(prefix);
      expect(container.querySelector('think')).toBeNull();
    }
    rerender(<Markdown>{content}</Markdown>);
    expect(container.textContent).toBe(content);
  });

  it('preserves EOS examples and the text following them', () => {
    const content = 'BEGIN `<|endoftext|>` `<|endofprompt|>` `<|im_end|>` AFTER_EOS';
    const { container } = render(<Markdown>{content}</Markdown>);

    expect(container.textContent).toBe('BEGIN <|endoftext|> <|endofprompt|> <|im_end|> AFTER_EOS');
    expect(Array.from(container.querySelectorAll('code'), (node) => node.textContent))
      .toEqual(['<|endoftext|>', '<|endofprompt|>', '<|im_end|>']);
  });
});
