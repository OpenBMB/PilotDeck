import { useCallback, useEffect, useRef, useState } from 'react';
import { authenticatedFetch } from '../../../../../utils/api';

/** Follow an in-progress verification with metadata reads only. */
export function useRuntimeStatus<T extends { state: string }>(url: string, states: readonly string[], key?: boolean, checkUrl?: string) {
  const [status, setStatus] = useState<T | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<'failed' | 'timeout' | null>(null);
  const current = useRef<{ controller: AbortController; timer: ReturnType<typeof setTimeout> } | null>(null);
  const followUp = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = useCallback(() => {
    if (followUp.current !== null) clearTimeout(followUp.current);
    followUp.current = null;
    const request = current.current; current.current = null;
    if (request) { clearTimeout(request.timer); request.controller.abort(); }
  }, []);
  const refresh = useCallback(async function read(fullCheck = false, started?: number) {
    cancel();
    setChecking(started === undefined);
    setError(null);
    const controller = new AbortController();
    const request = { controller, timer: setTimeout(() => {
      if (current.current !== request) return;
      setError('timeout'); setChecking(false); controller.abort();
    }, fullCheck && checkUrl ? 90_000 : 20_000) };
    current.current = request;
    try {
      const response = await authenticatedFetch(fullCheck && checkUrl ? checkUrl : url, {
        ...(fullCheck && checkUrl ? { method: 'POST', headers: { Prefer: 'respond-async' } } : { method: 'GET' }),
        signal: controller.signal, suppressServerErrorToast: true,
      });
      if (!response.ok) throw new Error('Runtime status unavailable');
      const value = await response.json();
      if (!value || !states.includes(value.state)) throw new Error('Invalid runtime status');
      if (current.current !== request || controller.signal.aborted) return;
      setStatus(value);
      if (checkUrl && value.state === 'initializing') {
        const since = started ?? Date.now();
        if (Date.now() - since >= 7 * 60_000) setError('timeout');
        else followUp.current = setTimeout(() => void read(false, since), 2000);
      }
    } catch {
      if (current.current === request && !controller.signal.aborted) setError('failed');
    } finally {
      clearTimeout(request.timer);
      if (current.current === request) setChecking(false);
    }
  }, [url, checkUrl, states, cancel]);
  useEffect(() => { void refresh(); return cancel; }, [refresh, key, cancel]);
  return { status, checking, error, refresh };
}
