import { useCallback, useEffect, useRef, useState } from 'react';

function completeUnicodePrefix(text: string, length: number): string {
  let end = Math.min(length, text.length);
  const last = text.charCodeAt(end - 1);
  // A stream update or animation frame may end between UTF-16 surrogates.
  if (last >= 0xd800 && last <= 0xdbff) end--;
  return text.slice(0, end);
}

/** Reveal text at the same pace on 60/120 Hz displays, draining the final tail. */
export function useTypewriter(fullText: string, isStreaming: boolean, baseCharsPerFrame = 3, {
  enabled = true, animateOnMount = false, restoreOnMount = false,
}: { enabled?: boolean; animateOnMount?: boolean; restoreOnMount?: boolean } = {}): string {
  const [displayLen, setDisplayLen] = useState(enabled && !restoreOnMount && (isStreaming || animateOnMount) ? 0 : fullText.length);
  const lengthRef = useRef(displayLen);
  const hasStreamedRef = useRef(isStreaming || animateOnMount);
  const targetRef = useRef({ fullText, isStreaming, baseCharsPerFrame });
  targetRef.current = { fullText, isStreaming, baseCharsPerFrame };
  const frameRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);
  const budgetRef = useRef(0);
  const publishedAtRef = useRef(0);

  const pump = useCallback((time: number) => {
    frameRef.current = null;
    const target = targetRef.current;
    const lag = target.fullText.length - lengthRef.current;
    if (lag <= 0) {
      lastTimeRef.current = null;
      return;
    }
    const elapsed = Math.min(64, Math.max(0, time - (lastTimeRef.current ?? time)));
    lastTimeRef.current = time;
    const rate = Math.max(target.baseCharsPerFrame * 60, lag / (target.isStreaming ? 0.2 : 0.08));
    budgetRef.current += rate * elapsed / 1000;
    const count = Math.floor(budgetRef.current);
    budgetRef.current -= count;
    if (count > 0) {
      lengthRef.current = Math.min(target.fullText.length, lengthRef.current + count);
      // Parsing a growing Markdown document every display frame starves
      // keyboard/pointer work. Long replies publish at most every 50ms, while
      // short replies retain the existing animation and the final tail flushes.
      if (target.fullText.length < 4000 || lengthRef.current === target.fullText.length
        || time - publishedAtRef.current >= 50) {
        publishedAtRef.current = time;
        setDisplayLen(lengthRef.current);
      }
    }
    if (lengthRef.current < target.fullText.length) frameRef.current = requestAnimationFrame(pump);
    else lastTimeRef.current = null;
  }, []);

  useEffect(() => {
    if (isStreaming) hasStreamedRef.current = true;
    if (!enabled || !hasStreamedRef.current) {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      lastTimeRef.current = null;
      budgetRef.current = 0;
      lengthRef.current = fullText.length;
      setDisplayLen(fullText.length);
      return;
    }
    if (lengthRef.current > fullText.length) {
      lengthRef.current = fullText.length;
      setDisplayLen(fullText.length);
    }
    if (frameRef.current === null && lengthRef.current < fullText.length) {
      lastTimeRef.current = performance.now();
      frameRef.current = requestAnimationFrame(pump);
    }
  }, [enabled, fullText, isStreaming, pump]);

  useEffect(() => () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    lastTimeRef.current = null;
  }, []);

  return !enabled || (!hasStreamedRef.current && !isStreaming)
    ? fullText
    : completeUnicodePrefix(fullText, displayLen);
}
