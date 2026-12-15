import { ShieldAlert, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PendingPermissionRequest } from '../../../types/types';
import { buildPilotDeckToolPermissionEntry, formatToolInputForDisplay, reviewReason } from '../../../utils/chatPermissions';
import { getPilotDeckSettings } from '../../../utils/chatStorage';
import { objectValue } from '../../toolPresentation';
import { DecisionCard } from './DecisionCard';

export interface ToolPermissionHandlers {
  handlePermissionDecision: (
    requestIds: string | string[],
    decision: { allow?: boolean; message?: string; rememberEntry?: string | null; updatedInput?: unknown },
  ) => void;
  handleGrantToolPermission: (suggestion: { entry: string; toolName: string }) => { success: boolean };
}

function preview(request: PendingPermissionRequest) {
  const input = objectValue(request.input);
  const { command, file_path: path, old_string: before, new_string: after, content } = input;
  if (['Bash', 'bash'].includes(request.toolName) && typeof command === 'string' && command.trim()) {
    return { kind: 'command' as const, body: (
      <div className="flex gap-2"><span aria-hidden className="pd-decision-muted">$</span><span className="min-w-0">{command}</span></div>
    ) };
  }
  if (typeof path === 'string' && path.trim()) {
    if (['Edit', 'edit_file'].includes(request.toolName) && typeof before === 'string' && typeof after === 'string') {
      return { kind: 'edit' as const, body: (
        <><div>{path}{input.replace_all === true && ' · replace_all'}</div><div className="pd-decision-remove">− {before}</div><div className="pd-decision-add">+ {after}</div></>
      ) };
    }
    if (['Write', 'write_file'].includes(request.toolName) && typeof content === 'string') {
      return { kind: 'write' as const, body: <><div>{path}</div><div className="pd-decision-add">+ {content}</div></> };
    }
  }
  return { kind: 'tool' as const, body: (
    <><div>{request.toolName}</div>{formatToolInputForDisplay(request.input)}</>
  ) };
}

export function ToolPermissionPanel({ requests, handleGrantToolPermission, handlePermissionDecision }: ToolPermissionHandlers & {
  requests: PendingPermissionRequest[];
}) {
  const { t } = useTranslation('chat');
  const first = requests[0];
  const tool = first.toolName;
  const ids = requests.map(request => request.requestId);
  const batch = requests.length > 1;
  const previews = requests.map(preview);
  const kind = previews.every(item => item.kind === previews[0].kind) ? previews[0].kind : 'tool';
  const entry = buildPilotDeckToolPermissionEntry(tool, first.input);
  const reason = reviewReason(first);
  const warning = reason === 'risk' || reason === 'scope';
  const saved = Boolean(entry && getPilotDeckSettings().allowedTools.includes(entry));
  const canRemember = Boolean(entry) && !saved && !warning && reason !== 'manual';
  const scopeKey = kind === 'command' ? 'commandScope'
    : kind === 'edit' || kind === 'write' ? 'fileScope' : 'toolScope';
  const scope = canRemember ? `${entry} · ${t(`permissionBanner.${scopeKey}`)}` : t('permissionBanner.onceOnly');
  const description = !batch && objectValue(first.input).description;
  const subtitle = typeof description === 'string' ? description.trim() : undefined;
  const title = batch
    ? t(kind === 'command' ? 'permissionBanner.commands' : 'permissionBanner.batch', { count: ids.length })
    : t(`permissionBanner.prompt.${kind}`, { tool });

  const allowAlways = () => {
    if (!canRemember || !entry) return;
    handleGrantToolPermission({ entry, toolName: tool });
    handlePermissionDecision(ids, { allow: true, rememberEntry: entry });
  };

  return (
    <DecisionCard icon={warning ? ShieldAlert : ShieldCheck} title={title} subtitle={subtitle}
      actions={<>
        <button type="button" className="pd-decision-button primary"
          title={reason && !warning ? t(`permissionBanner.review.${reason}`) : undefined}
          onClick={() => handlePermissionDecision(ids, { allow: true })}>
          {t(batch ? 'permissionBanner.allowBatch' : 'permissionBanner.allowOnce')}
        </button>
        <button type="button" className="pd-decision-button" disabled={!canRemember}
          title={scope} onClick={allowAlways}>
          {t('permissionBanner.allowAlways')}
        </button>
        <button type="button" className="pd-decision-button"
          onClick={() => handlePermissionDecision(ids, { allow: false, message: 'User denied tool use' })}>
          {t(batch ? 'permissionBanner.denyAll' : 'permissionBanner.deny')}
        </button>
      </>}>
      {warning && (
        <div className="pd-decision-note">
          <TriangleAlert size={16} aria-hidden />
          {t(`permissionBanner.review.${reason}`)}
        </div>
      )}
      <div className="pd-decision-preview" dir="ltr">
        {previews.map(({ body }, index) => <div key={ids[index]}>{body}</div>)}
      </div>
    </DecisionCard>
  );
}
