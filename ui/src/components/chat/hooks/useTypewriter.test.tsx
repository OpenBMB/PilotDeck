import { act, cleanup, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTypewriter } from './useTypewriter';

let frames: Map<number, FrameRequestCallback>;
let next: number;
let time: number;
function advance(milliseconds: number, hz = 60) {
  const end = time + milliseconds;
  while (time < end - 0.01) {
    time = Math.min(end, time + 1000 / hz);
    act(() => {
      const pending = [...frames.values()]; frames.clear();
      pending.forEach((callback) => callback(time));
    });
  }
}
beforeEach(() => {
  frames = new Map(); next = 0; time = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => time);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frames.set(++next, callback); return next; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('stream text presentation', () => {
  it('never reveals half of a supplementary Chinese character', () => {
    const text = '\u{20000}'.repeat(20);
    const view = renderHook(() => useTypewriter(text, true, 1));
    for (let i = 0; i < 60; i++) {
      advance(1000 / 60);
      expect(view.result.current).not.toMatch(/[\uD800-\uDBFF]$/);
    }
    advance(1000);
    expect(view.result.current).toBe(text);
  });
  it('holds a high surrogate until the next stream update completes it', () => {
    const view = renderHook(({ text }) => useTypewriter(text, true), {
      initialProps: { text: '\u4e2d\uD840' },
    });
    advance(1000);
    expect(view.result.current).toBe('\u4e2d');
    view.rerender({ text: '\u4e2d\u{20000}\u6587' });
    advance(1000);
    expect(view.result.current).toBe('\u4e2d\u{20000}\u6587');
  });
  it.each([false, true])('restores a virtual reply immediately and animates only later output (streaming=%s)', streaming => {
    const previous = 'Already presented. '.repeat(80);
    const view = renderHook(({ text }) => useTypewriter(text, streaming, 6, { animateOnMount: true, restoreOnMount: true }), { initialProps: { text: previous } });
    expect(view.result.current).toBe(previous);
    expect(frames.size).toBe(0);
    const next = previous + 'New output. '.repeat(40);
    view.rerender({ text: next });
    expect(view.result.current).toBe(previous);
    advance(1000);
    expect(view.result.current).toBe(next);
  });
  it('reveals a new live reply when its text and completion arrive in the same render', () => {
    const fullText = 'x'.repeat(1000);
    const view = renderHook(() => useTypewriter(fullText, false, 6, { animateOnMount: true }));
    expect(view.result.current).toBe('');
    advance(50);
    expect(view.result.current.length).toBeGreaterThan(0);
    expect(view.result.current.length).toBeLessThan(fullText.length);
    advance(1000);
    expect(view.result.current).toBe(fullText);
  });
  it('resumes after Strict Mode replays the effects', () => {
    const view = renderHook(() => useTypewriter('Live response', true), { wrapper: StrictMode });
    advance(1000);
    expect(view.result.current).toBe('Live response');
  });
  it('uses elapsed time instead of display refresh rate', () => {
    const a = renderHook(() => useTypewriter('x'.repeat(40), true, 4));
    advance(100, 60); const at60 = a.result.current.length; a.unmount();
    const b = renderHook(() => useTypewriter('x'.repeat(40), true, 4));
    advance(100, 120);
    expect(Math.abs(b.result.current.length - at60)).toBeLessThanOrEqual(1);
  });
  it('drains outstanding text on completion without dumping the remaining block', () => {
    const fullText = 'x'.repeat(1000);
    const view = renderHook(({ streaming }) => useTypewriter(fullText, streaming), { initialProps: { streaming: true } });
    advance(30); const before = view.result.current;
    view.rerender({ streaming: false });
    expect(view.result.current).toBe(before);
    advance(50);
    expect(view.result.current.length).toBeGreaterThan(before.length);
    expect(view.result.current.length).toBeLessThan(fullText.length);
    advance(1000);
    expect(view.result.current).toBe(fullText);
    expect(frames.size).toBe(0);
  });
  it('shows history immediately and cancels pending animation when unmounted', () => {
    const history = renderHook(() => useTypewriter('Saved response', false));
    expect(history.result.current).toBe('Saved response');
    const live = renderHook(() => useTypewriter('Live response', true));
    live.unmount();
    expect(frames.size).toBe(0);
  });
});


it('limits long Markdown publishes and still delivers the complete text', () => {
  let renders = 0;
  const fullText = 'x'.repeat(10_000);
  const view = renderHook(({ streaming }) => { renders++; return useTypewriter(fullText, streaming); },
    { initialProps: { streaming: true } });
  advance(1000, 120);
  expect(renders).toBeLessThan(25);
  view.rerender({ streaming: false });
  advance(2000, 120);
  expect(view.result.current).toBe(fullText);
  expect(frames.size).toBe(0);
});
