import type { CompanionProgress } from '../../../shared/companion';
import { createProgressTracker, isProgressFrame } from '../../../shared/companionProgress.js';
import { withClientRequestContext } from '../../utils/requestContext';
import { globalModelSelectionStore } from '../chat/utils/globalModelSelection';

// Older UI servers publish run state without progress. Keep watch-session
// traffic off the composer socket, which may be displaying a different chat.
// Both scopes come from authenticated server snapshots, never the local UI key.
export function followLegacyProgress(url: string, serverScope: string,
  publish: (updates: Map<string, CompanionProgress>, submit?: (message: unknown) => boolean) => void) {
  const active = new Map<string, { runId?: string; advance: ReturnType<typeof createProgressTracker> }>();
  const progress = new Map<string, CompanionProgress>();
  let socket: WebSocket;
  let retry: ReturnType<typeof setTimeout>;
  let stopped = false;

  function connect() {
    let verified = false;
    const observer = socket = new WebSocket(url);
    // Old servers ignore background:true and echo session_created to the
    // sender. A command on the composer socket would replace its draft.
    const submit = (message: unknown) => {
      if (stopped || !verified || observer.readyState !== WebSocket.OPEN) return false;
      try {
        observer.send(JSON.stringify(withClientRequestContext(message)));
        globalModelSelectionStore.trackMessage(message);
        return true;
      } catch { return false; }
    };
    const send = (type: string, sessionId?: string) => socket.send(JSON.stringify({ type, sessionId }));
    socket.onopen = () => send('get-session-activity');
    const track = (item: { sessionId: string; processing: boolean; runId?: string }) => {
      const id = item?.sessionId;
      if (!id || id.includes('::sub::')) return;
      const previous = active.get(id);
      if (item.processing) {
        if (previous && previous.runId === item.runId) return;
        if (!previous) send('watch-session', id);
        const advance = createProgressTracker();
        active.set(id, { runId: item.runId, advance });
        progress.set(id, advance({ kind: 'status', text: 'started' }) as CompanionProgress);
      } else if (active.delete(id)) {
        send('unwatch-session', id);
        progress.delete(id);
      } else return;
      publish(new Map(progress), submit);
    };
    socket.onmessage = ({ data }) => {
      if (stopped || typeof data !== 'string') return;
      let frame;
      try { frame = JSON.parse(data); } catch { return; }
      if (frame?.type === 'session-activity-snapshot') {
        if (frame.scope !== serverScope || !Array.isArray(frame.activities)) {
          stopped = true;
          socket.close();
          return;
        }
        verified = true;
        frame.activities.forEach(track);
        if (!active.size) publish(new Map(), submit);
        return;
      }
      if (!verified || !frame) return;
      if (frame.type === 'model-selection-saved') return globalModelSelectionStore.receiveMessage(frame);
      if (frame.type === 'session-activity') return track(frame.activity);
      const item = active.get(frame.sessionId);
      if (!item || frame.isSubagentDetail || frame.parentToolUseId || frame.isSubagentContainer ||
        (frame.runId && item.runId && frame.runId !== item.runId) || !isProgressFrame(frame)) return;
      const next = item.advance(frame) as CompanionProgress;
      if (next === progress.get(frame.sessionId)) return;
      progress.set(frame.sessionId, next);
      publish(new Map(progress), submit);
    };
    socket.onclose = () => {
      verified = false;
      if (stopped) return;
      active.clear();
      progress.clear();
      publish(new Map());
      retry = setTimeout(connect, 2000);
    };
  }
  connect();
  return () => { stopped = true; clearTimeout(retry); socket.close(); };
}
