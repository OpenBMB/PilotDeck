import { useEffect, useState } from 'react';
import type { CompanionTask } from '../../../shared/companion';
import type { useSessionIndicators } from '../app-shell/useSessionIndicators';

export type Indicators = Pick<ReturnType<typeof useSessionIndicators>,
  'processingSessions' | 'waitingSessions' | 'unreadSessionIds' | 'unreadRun'>;

const priority = { approval: 0, question: 0, error: 1, completed: 2, running: 3 };

export function companionTasks(indicators: Indicators, names: Record<string, string>): CompanionTask[] {
  const { processingSessions, waitingSessions, unreadSessionIds, unreadRun } = indicators;
  const tasks: CompanionTask[] = [];
  for (const sessionId of new Set([...waitingSessions.keys(), ...processingSessions, ...unreadSessionIds])) {
    const unread = unreadRun(sessionId);
    const waiting = waitingSessions.get(sessionId);
    // A cancelled prompt can remain unread. Only an active wait needs a decision.
    const status = waiting ?? (processingSessions.has(sessionId) ? 'running'
      : !unread || /^(question|approval|disconnected):/.test(unread) ? null
      : unread.startsWith('error:') ? 'error' : 'completed');
    if (status) tasks.push({
      sessionId, status, title: Object.hasOwn(names, sessionId) ? names[sessionId].slice(0, 80) : '',
      ...(status === 'completed' || status === 'error' ? { unreadId: unread } : {}),
    });
  }
  return tasks.sort((a, b) => priority[a.status] - priority[b.status]);
}

export function useCompanionEnabled() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    const desktop = window.pilotdeckDesktop;
    if (!desktop?.companionEnabled) return;
    let current = true;
    const stop = desktop.onCompanionEnabled?.(value => { current = false; setEnabled(value); });
    void desktop.companionEnabled().then(value => { if (current) setEnabled(value); })
      .catch(() => { if (current) setEnabled(false); });
    return () => { current = false; stop?.(); };
  }, []);
  return enabled;
}
