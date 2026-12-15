import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isImeCompositionEvent } from '../../../../../utils/ime';
import FolderBrowserModal from '../../../../project-creation-wizard/components/FolderBrowserModal';
import { GeneralSelectControl } from '../../../shared/view/GeneralSettingsPrimitives';
import type { Decision, Draft, Scope } from '../types';
import { decisions, tools } from '../utils/constants';
import { draftError, draftFor, entryFor, isCommand, isFile } from '../utils/permissions';

type Props = {
  original: string;
  stale: boolean;
  initialDecision: Decision;
  configured: string[];
  busy: boolean;
  onCancel: () => void;
  onSave: (entry: string, decision: Decision) => void;
};

export default function RuleEditor({ original, stale, initialDecision, configured, busy, onCancel, onSave }: Props) {
  const { t } = useTranslation('settings');
  const [draft, setDraft] = useState<Draft>(() => original ? draftFor(original) : { tool: 'bash', scope: 'exact', target: '', custom: '' });
  const [decision, setDecision] = useState<Decision>(initialDecision);
  const [browsing, setBrowsing] = useState(false);
  const entry = entryFor(draft);
  const command = isCommand(draft.tool);
  const file = isFile(draft.tool);
  const scopes: Scope[] = command ? ['exact', 'prefix', 'pattern', 'tool'] : file ? ['tool', 'folder', 'single', 'pattern']
    : draft.tool === 'web_fetch' ? ['tool', 'domain'] : draft.tool === 'agent' ? ['tool', 'type'] : ['tool'];
  const error = stale ? 'stale' : draftError(draft) || (entry !== original && configured.includes(entry) ? 'duplicate' : null);
  const canSave = !busy && !error;
  const setTool = (tool: string) => setDraft({ tool, scope: isCommand(tool) ? 'exact' : 'tool', target: '', custom: '' });
  const scopeLabel = (scope: Scope) => t(scope === 'tool' && ['write_file', 'edit_file'].includes(draft.tool)
    ? 'permissions.scope.workspace' : 'permissions.scope.' + scope);

  return <>
    <form className="security-editor" onSubmit={event => {
      event.preventDefault();
      if (canSave) onSave(entry, decision);
    }} onKeyDown={event => {
      if (isImeCompositionEvent(event)) return;
      if (event.key === 'Escape' && !busy) { event.stopPropagation(); onCancel(); }
    }}>
      <div className="security-fields">
        <label>
          {t('permissions.operation')}
          <GeneralSelectControl ariaLabel={t('permissions.operation')} value={draft.tool} disabled={busy} onChange={setTool}
            options={[...Object.keys(tools), 'custom'].map(value => ({ value, label: t('permissions.tools.' + value) }))} />
        </label>
        {draft.tool === 'custom' && (
          <label>{t('permissions.toolName')}
            <input className="general-input" value={draft.custom} placeholder="mcp__example__search" disabled={busy}
              onChange={e => setDraft({ ...draft, custom: e.target.value })} />
          </label>
        )}
        {scopes.length > 1 && (
          <label>
            {t('permissions.match')}
            <GeneralSelectControl ariaLabel={t('permissions.match')} value={draft.scope} disabled={busy}
              onChange={scope => setDraft({ ...draft, scope: scope as Scope })}
              options={scopes.map(value => ({ value, label: scopeLabel(value) }))} />
          </label>
        )}
        <label>
          {t('permissions.policy')}
          <GeneralSelectControl ariaLabel={t('permissions.policy')} value={decision} disabled={busy} onChange={value => setDecision(value as Decision)}
            options={decisions.map(value => ({ value, label: t('permissions.decision.' + value), hint: t('permissions.decisionHint.' + value) }))} />
        </label>
      </div>
      {draft.scope !== 'tool' && (
        <div className="security-target">
          <label>
            {t(command ? 'permissions.command' : file ? 'permissions.path' : 'permissions.scope.' + draft.scope)}
            <input className="general-input" disabled={busy} value={draft.target}
              placeholder={draft.scope === 'domain' ? 'example.com' : draft.scope === 'type' ? 'explore' : command ? 'git status' : draft.scope === 'folder' ? '/work/reports' : draft.scope === 'single' ? '/work/report.pdf' : '/work/reports/*.pdf'}
              onChange={e => setDraft({ ...draft, target: e.target.value })} />
          </label>
          {draft.scope === 'folder' && <button type="button" className="button compact secondary" disabled={busy}
            onClick={() => setBrowsing(true)}>{t('generalWorkspace.browse')}</button>}
        </div>
      )}
      <div className="security-preview" aria-live="polite">
        {error === 'required' ? <span>{t('permissions.help.required')}</span> : error ? (
          <span className="security-warning">{t(error === 'stale' ? 'permissions.invalid' : 'permissions.errors.' + error)}</span>
        ) : (
          <>
            <div>{t('permissions.preview')} <code>{entry}</code></div>
            {draft.scope !== 'tool' && <span>{t('permissions.help.' + draft.scope)}</span>}
            {draft.tool === 'terminal' && <span>{t('permissions.help.terminal')}</span>}
            {decision === 'allowedTools' && ((command && draft.scope === 'tool') || entry.includes('*') || draft.tool === 'execute_code') &&
              <span className="security-warning">{t('permissions.help.broad')}</span>}
          </>
        )}
      </div>
      <div className="security-editor-actions">
        <button type="button" className="button compact secondary" disabled={busy} onClick={onCancel}>{t('settingsPage.actions.cancel')}</button>
        <button type="submit" className="button compact primary" disabled={!canSave}>{t('permissions.save')}</button>
      </div>
    </form>
    {browsing && <FolderBrowserModal isOpen initialPath={draft.target} autoAdvanceOnSelect={false}
      onClose={() => setBrowsing(false)}
      onFolderSelected={target => { setDraft({ ...draft, target }); setBrowsing(false); }} />}
  </>;
}
