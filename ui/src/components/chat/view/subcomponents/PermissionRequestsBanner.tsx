import { useEffect, useState } from 'react';
import type { PendingPermissionRequest } from '../../types/types';
import { buildPilotDeckToolPermissionEntry, reviewReason } from '../../utils/chatPermissions';
import { getPermissionPanel, registerPermissionPanel } from '../../tools/configs/permissionPanelRegistry';
import { AskUserQuestionPanel, ExitPlanModePanel, ToolPermissionPanel, type ToolPermissionHandlers } from '../../tools/components/InteractiveRenderers';

registerPermissionPanel('AskUserQuestion', AskUserQuestionPanel);
registerPermissionPanel('ask_user_question', AskUserQuestionPanel);
registerPermissionPanel('ExitPlanMode', ExitPlanModePanel);
registerPermissionPanel('exit_plan_mode', ExitPlanModePanel);
registerPermissionPanel('ExitPlanModeV2', ExitPlanModePanel);

interface PermissionRequestsBannerProps extends ToolPermissionHandlers {
  pendingPermissionRequests: PendingPermissionRequest[];
  onPlanExecutionApproved?: () => void;
}

export default function PermissionRequestsBanner({
  pendingPermissionRequests,
  handlePermissionDecision,
  handleGrantToolPermission,
  onPlanExecutionApproved,
}: PermissionRequestsBannerProps) {
  // Keep answered questions in their original seat for the exit transition.
  const [snapshot, setSnapshot] = useState(pendingPermissionRequests);
  const [leaving, setLeaving] = useState<PendingPermissionRequest[]>([]);
  if (snapshot !== pendingPermissionRequests) {
    setSnapshot(pendingPermissionRequests);
    setLeaving(previous => [...previous, ...snapshot.filter(request =>
      /^(AskUserQuestion|ask_user_question)$/.test(request.toolName)
      && !pendingPermissionRequests.some(next => next.requestId === request.requestId)
      && !previous.some(next => next.requestId === request.requestId))]
      .filter(request => !pendingPermissionRequests.some(next => next.requestId === request.requestId)));
  }
  useEffect(() => {
    if (!leaving.length) return;
    const timer = window.setTimeout(() => setLeaving([]), 240);
    return () => window.clearTimeout(timer);
  }, [leaving]);
  const requestsToRender = [...pendingPermissionRequests, ...leaving];
  if (!requestsToRender.length) return null;

  const customPanelRequests: PendingPermissionRequest[] = [];
  const grouped = new Map<string, PendingPermissionRequest[]>();

  for (const request of requestsToRender) {
    if (getPermissionPanel(request.toolName)) {
      customPanelRequests.push(request);
      continue;
    }
    const rule = buildPilotDeckToolPermissionEntry(request.toolName, request.input);
    const entry = reviewReason(request) || !rule ? `request:${request.requestId}` : `rule:${rule}`;
    const group = grouped.get(entry);
    if (group) {
      group.push(request);
    } else {
      grouped.set(entry, [request]);
    }
  }

  return (
    <div className="pd-decision-stack">
      {customPanelRequests.map((request) => {
        const CustomPanel = getPermissionPanel(request.toolName)!;
        const active = pendingPermissionRequests.some(next => next.requestId === request.requestId);
        return <div key={request.requestId} className="chat-process-disclosure" data-expanded={active}
          data-question-seat={request.requestId} aria-hidden={!active} {...(!active ? { inert: '' } : {})}>
          <div className="min-h-0 overflow-hidden"><div className="pb-3">
            <CustomPanel request={request} onDecision={handlePermissionDecision}
              onPlanExecutionApproved={onPlanExecutionApproved} />
          </div></div>
        </div>;
      })}

      {Array.from(grouped.values(), requests => (
        // A changed batch must never inherit a previously checked persistent grant.
        <div className="pb-3" key={JSON.stringify(requests.map(request => request.requestId))}>
          <ToolPermissionPanel requests={requests} handlePermissionDecision={handlePermissionDecision}
            handleGrantToolPermission={handleGrantToolPermission} />
        </div>
      ))}
    </div>
  );
}
