import { useEffect, useState, useSyncExternalStore } from 'react';
import type { CompanionProgress } from '../../../shared/companion';
import type { Project } from '../../types/app';
import { useWebSocket } from '../../contexts/WebSocketContext';
import type { useSessionIndicators } from '../app-shell/useSessionIndicators';
import { useChatModelSelection } from '../chat/hooks/useChatModelSelection';
import { useChatPermissionMode } from '../chat/hooks/useChatPermissionMode';
import { createUserTurnRunId, getNotificationSessionSummary, startSessionCommand } from '../chat/utils/sessionLauncher';
import { followLegacyProgress } from './legacyCompanionProgress';
import { companionTasks, type Indicators } from './useCompanionEnabled';
import { hasBlockingDialog } from './useDesktopCommands';

type Props = { indicators: Indicators & Pick<ReturnType<typeof useSessionIndicators>, 'progressStore' | 'markResultsRead'>;
  scope: string; projects: Project[]; names: Record<string, string> };

export default function DesktopCompanion({ indicators, scope, projects, names }: Props) {
  const { isConnected, sendMessage, ws } = useWebSocket();
  const { modelSelection, isModelSelectionReady } = useChatModelSelection();
  const { permissionMode, isPermissionModeReady } = useChatPermissionMode();
  const desktop = window.pilotdeckDesktop!;
  const { progressStore, markResultsRead } = indicators;
  const progress = useSyncExternalStore(progressStore.subscribe, progressStore.getSnapshot);
  const serverScope = progressStore.legacyScope();
  const [legacy, setLegacy] = useState<{ scope: string; socket: WebSocket; updates: Map<string, CompanionProgress> }>();
  useEffect(() => {
    if (!isConnected || !ws || !serverScope || (scope !== 'local' && scope !== serverScope)) return;
    return followLegacyProgress(ws.url, serverScope, updates => setLegacy({ scope: serverScope, socket: ws, updates }));
  }, [isConnected, ws, serverScope, scope]);
  const { processingSessions, waitingSessions, unreadSessionIds, unreadRun } = indicators;
  useEffect(() => {
    const tasks = companionTasks({ processingSessions, waitingSessions, unreadSessionIds, unreadRun }, names);
    for (const task of tasks) {
      const current = progress.get(task.sessionId) ?? (legacy && legacy.scope === serverScope && legacy.socket === ws
        ? legacy.updates.get(task.sessionId) : undefined);
      if (current && processingSessions.has(task.sessionId)) task.progress = current;
    }
    void desktop.publishCompanion?.({ scope, connected: isConnected, tasks }).catch(() => {});
  }, [scope, desktop, isConnected, names, processingSessions, waitingSessions, unreadSessionIds, unreadRun, progress, legacy, serverScope, ws]);
  useEffect(() => () => { void desktop.publishCompanion?.(null).catch(() => {}); }, [desktop, scope]);
  useEffect(() => desktop.onCompanionRead?.((results, sourceScope) => {
    if (scope === sourceScope) markResultsRead(results);
  }), [desktop, scope, markResultsRead]);
  useEffect(() => desktop.onCompanionSubmit?.((text, sourceScope) => {
    const general = projects.find(project => project.kind === 'general' || project.name === 'general');
    if (sourceScope !== scope || !general?.fullPath || general.workspaceUnavailable || !isConnected
      || !isModelSelectionReady || !modelSelection || !isPermissionModeReady || hasBlockingDialog()) return false;
    return Boolean(startSessionCommand({
      selectedProject: general, sendMessage, command: text, userVisibleInput: text, runId: createUserTurnRunId(),
      background: true, modelSelection, runMode: 'agent', permissionMode, basePermissionMode: permissionMode,
      sessionSummary: getNotificationSessionSummary(null, text),
    }));
  }), [desktop, scope, projects, isConnected, isModelSelectionReady, modelSelection, isPermissionModeReady, permissionMode, sendMessage]);
  return null;
}
