import { useCallback, useEffect, useState } from 'react';
import { authenticatedFetch } from '../../utils/api';
import type { Project } from '../../types/app';

export const REMOTE_FILES_CHANGED = 'pilotdeck:remote-files-changed';
export type RemoteStatus = { state: 'connecting' | 'slow' | 'connected' | 'reconnecting' | 'disconnected'; manual?: boolean; error?: string };
export function useRemoteWorkspace(project: Project | null): RemoteStatus & { retry: () => void } {
  const [retryToken, setRetryToken] = useState(0);
  const retry = useCallback(() => setRetryToken(value => value + 1), []);
  const [status, setStatus] = useState<RemoteStatus>({ state: 'connecting' });
  const remote = project?.location?.kind === 'ssh';
  const name = project?.name;
  useEffect(() => {
    if (!remote || !name) return;
    const abort = new AbortController();
    setStatus({ state: 'connecting' });
    let retryTimer: ReturnType<typeof setTimeout>;
    let wakeRetry: (() => void) | undefined;
    void (async () => {
      let attempts = 0;
      while (!abort.signal.aborted) {
        try {
          const response = await authenticatedFetch(`/api/remote/projects/${encodeURIComponent(name)}/events`, { signal: abort.signal, suppressServerErrorToast: true });
          if (!response.ok || !response.body) throw new Error(`SSH status: HTTP ${response.status}`);
          const reader = response.body.getReader(), decoder = new TextDecoder();
          let pending = '';
          try {
            for (;;) {
              const result = await reader.read();
              if (result.done) throw new Error('SSH status stream closed');
              pending += decoder.decode(result.value, { stream: true });
              if (pending.length > 1_000_000) throw new Error('SSH status frame too large');
              let end;
              while ((end = pending.indexOf('\n\n')) >= 0) {
                const frame = pending.slice(0, end); pending = pending.slice(end + 2);
                if (!frame.startsWith('data: ') || abort.signal.aborted) continue;
                const event = JSON.parse(frame.slice(6));
                attempts = 0;
                if (event.type === 'status') setStatus({ state: event.state, manual: event.manual === true, error: event.error });
                if (event.type === 'files') window.dispatchEvent(new CustomEvent(REMOTE_FILES_CHANGED, { detail: { projectName: name, revision: event.revision } }));
              }
            }
          } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
        } catch (error) {
          if (abort.signal.aborted) break;
          setStatus({ state: 'reconnecting', error: String(error instanceof Error ? error.message : error) });
          await new Promise<void>(resolve => { wakeRetry = resolve; retryTimer = setTimeout(resolve, Math.min(15000, 1000 * 2 ** Math.min(attempts++, 4))); });
        }
      }
    })();
    return () => { abort.abort(); clearTimeout(retryTimer); wakeRetry?.(); };
  }, [name, remote, retryToken]);
  return { ...status, retry };
}
