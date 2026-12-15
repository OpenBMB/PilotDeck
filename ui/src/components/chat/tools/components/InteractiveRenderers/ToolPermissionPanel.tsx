import { useEffect, useId, useRef, useState } from 'react';
import { Info, ShieldAlert, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PendingPermissionRequest } from '../../../types/types';
import { buildPilotDeckToolPermissionEntry, formatToolInputForDisplay, reviewReason } from '../../../utils/chatPermissions';
import { getPilotDeckSettings } from '../../../utils/chatStorage';
import { objectValue } from '../../toolPresentation';
import { DecisionCard, DecisionDisclosure } from './DecisionCard';

export interface ToolPermissionHandlers {
  handlePermissionDecision: (
    requestIds: string | string[],
    decision: { allow?: boolean; message?: string; rememberEntry?: string | null; updatedInput?: unknown },
  ) => void;
  handleGrantToolPermission: (suggestion: { entry: string; toolName: string }) => { success: boolean };
}

function preview(request: PendingPermissionRequest) {
  const input = objectValue(request.input);
  const raw = formatToolInputForDisplay(request.input);
  const { command, file_path: path, old_string: before, new_string: after, content } = input;
  if (['Bash', 'bash'].includes(request.toolName) && typeof command === 'string' && command.trim()) {
    return { kind: 'command' as const, raw, body: (
      <div className="flex gap-2"><span aria-hidden className="pd-decision-muted">$</span><span>{command}</span></div>
    ) };
  }
  if (typeof path === 'string' && path.trim()) {
    if (['Edit', 'edit_file'].includes(request.toolName) && typeof before === 'string' && typeof after === 'string') {
      return { kind: 'edit' as const, raw, body: (
        <><div>{path}</div><div className="pd-decision-remove">− {before}</div><div className="pd-decision-add">+ {after}</div></>
      ) };
    }
    if (['Write', 'write_file'].includes(request.toolName) && typeof content === 'string') {
      return { kind: 'write' as const, raw, body: <><div>{path}</div><div className="pd-decision-add">+ {content}</div></> };
    }
  }
  return { kind: 'tool' as const, raw, body: raw || request.toolName };
}

export function ToolPermissionPanel({ requests, handleGrantToolPermission, handlePermissionDecision }: ToolPermissionHandlers & {
  requests: PendingPermissionRequest[];
}) {
  const { t } = useTranslation('chat');
  const [expanded, setExpanded] = useState(false);
  const [remember, setRemember] = useState(false);
  const detailsId = useId();
  const scopeId = useId();
  const scopeRef = useRef<HTMLDivElement>(null);
  const detailsRef = useRef<HTMLDivElement>(null);
  const first = requests[0];
  const tool = first.toolName;
  const ids = requests.map(request => request.requestId);
  const batch = requests.length > 1;
  const previews = requests.map(preview);
  const kind = previews.every(item => item.kind === previews[0].kind) ? previews[0].kind : 'tool';
  const input = objectValue(first.input);
  const entry = buildPilotDeckToolPermissionEntry(tool, first.input);
  const reason = reviewReason(first);
  const warning = reason === 'risk' || reason === 'scope';
  const saved = Boolean(entry && getPilotDeckSettings().allowedTools.includes(entry));
  const canRemember = entry && !saved && !warning && reason !== 'manual';
  const rememberEntry = canRemember && remember ? entry : null;
  const prefix = entry?.match(/^bash:(.+):\*$/)?.[1];
  const file = kind === 'edit' || kind === 'write';
  const label = prefix && prefix.length <= 48 ? t('permissionBanner.rememberCommand', { prefix })
    : file ? t(`permissionBanner.remember.${kind}`) : t('permissionBanner.remember.tool', { tool });
  const title = batch
    ? t(kind === 'command' ? 'permissionBanner.commands' : 'permissionBanner.batch', { count: ids.length })
    : t(`permissionBanner.prompt.${kind}`, { tool });
  const description = !batch && typeof input.description === 'string' ? input.description.trim() : '';
  const subtitle = description || (kind !== 'tool' || batch ? tool : undefined);

  // Long inputs scroll independently of the buttons. Reveal what changed on opt-in.
  useEffect(() => {
    if (rememberEntry) scopeRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [rememberEntry]);
  useEffect(() => {
    if (expanded) detailsRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [expanded]);

  const approve = () => {
    if (rememberEntry) handleGrantToolPermission({ entry: rememberEntry, toolName: tool });
    handlePermissionDecision(ids, rememberEntry ? { allow: true, rememberEntry } : { allow: true });
  };

  return (
    <DecisionCard icon={warning ? ShieldAlert : ShieldCheck} title={title} subtitle={subtitle} warning={warning}
      trailing={<DecisionDisclosure open={expanded} onChange={setExpanded} controls={detailsId}
        label={t('permissionBanner.details')} />}
      secondary={canRemember && (
        <label className="pd-decision-remember">
          <input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)}
            aria-describedby={rememberEntry ? scopeId : undefined} />
          {label}
        </label>
      )}
      actions={<>
        <button type="button" className="pd-decision-button"
          onClick={() => handlePermissionDecision(ids, { allow: false, message: 'User denied tool use' })}>
          {t(batch ? 'permissionBanner.denyAll' : 'permissionBanner.deny')}
        </button>
        <button type="button" className="pd-decision-button primary" onClick={approve}>
          {rememberEntry ? t('permissionBanner.allowRemember')
            : t(batch ? 'permissionBanner.allowBatch' : 'permissionBanner.allowOnce')}
        </button>
      </>}>
      {(reason || saved) && (
        <div className="pd-decision-note">
          {warning ? <TriangleAlert size={16} aria-hidden /> : <Info size={16} aria-hidden />}
          {reason ? t(`permissionBanner.review.${reason}`) : t('permissionBanner.saved')}
        </div>
      )}
      <div className="pd-decision-preview" dir="ltr">
        {previews.map(({ body }, index) => <div key={ids[index]}>{body}</div>)}
      </div>
      <div ref={detailsRef} hidden={!expanded} id={detailsId}>
        {expanded && <>
          <dl className="pd-decision-details">
            <dt>{t('permissionBanner.tool')}</dt><dd>{tool}</dd>
            {entry && (saved || canRemember) && <>
              <dt>{t(saved ? 'permissionBanner.savedRule' : 'permissionBanner.allowRule')}</dt><dd>{entry}</dd>
            </>}
            {!batch && typeof input.cwd === 'string' && input.cwd && <>
              <dt>{t('permissionBanner.cwd')}</dt><dd>{input.cwd}</dd>
            </>}
          </dl>
          {previews.map(({ kind, raw }, index) => kind !== 'tool' &&
            <pre className="pd-decision-preview" key={ids[index]}>{raw}</pre>)}
        </>}
      </div>
      {rememberEntry && (
        <div ref={scopeRef} className="pd-decision-scope" id={scopeId} aria-live="polite">
          {t(prefix ? 'permissionBanner.commandScope' : file ? 'permissionBanner.fileScope' : 'permissionBanner.toolScope')}
          <code>{rememberEntry}</code>
        </div>
      )}
    </DecisionCard>
  );
}
