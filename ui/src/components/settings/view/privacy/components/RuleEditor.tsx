import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isImeCompositionEvent } from '../../../../../utils/ime';
import { getParentPath } from '../../../../project-creation-wizard/utils/pathUtils';
import FolderBrowserModal from '../../../../project-creation-wizard/components/FolderBrowserModal';
import { GeneralSelectControl } from '../../../shared/view/GeneralSettingsPrimitives';
import type { Decision, Draft, Scope } from '../types';
import type { PermissionCatalog } from '../utils/usePermissionCatalog';
import { decisions, isKnownTool } from '../utils/constants';
import { draftError, draftFor, entryFor, isCommand, isFile } from '../utils/permissions';

type Props = {
  catalog: PermissionCatalog;
  original: string;
  stale: boolean;
  initialDecision: Decision;
  configured: string[];
  busy: boolean;
  onCancel: () => void;
  onSave: (entry: string, decision: Decision) => void;
};

const presets = ['git status', 'git diff', 'git log', 'ls', 'npm test', 'pnpm test', 'pnpm build'];
const mcpOperation = '@mcp';

export default function RuleEditor({ catalog, original, stale, initialDecision, configured, busy, onCancel, onSave }: Props) {
  const { t } = useTranslation('settings');
  const [draft, setDraft] = useState<Draft>(() => {
    if (original) return draftFor(original);
    if (catalog.tools.includes('bash')) return { tool: 'bash', scope: 'exact', target: '', custom: '' };
    return draftFor(catalog.tools[0] ?? '');
  });
  const [operation, setOperation] = useState(() => {
    if (draft.tool !== 'custom') return draft.tool;
    if (catalog.mcp.some(spec => spec.name === draft.custom)) return mcpOperation;
    return catalog.tools.includes(draft.custom) ? draft.custom : 'custom';
  });
  const [server, setServer] = useState(() => catalog.mcp.find(spec => spec.name === draft.custom)?.server ?? '');
  const pick = { value: '', label: t('permissions.pick') };
  const toolNames = [...new Set([...catalog.tools, ...(isKnownTool(operation) ? [operation] : [])])];
  const operations = toolNames.map(value => ({ value, label: isKnownTool(value) ? t('permissions.tools.' + value) : value }));
  if (catalog.mcp.length) operations.push({ value: mcpOperation, label: 'MCP' });
  operations.push({ value: 'custom', label: t('permissions.tools.custom') });
  const [decision, setDecision] = useState<Decision>(initialDecision);
  const [browsing, setBrowsing] = useState(false);
  const entry = entryFor(draft);
  const command = isCommand(draft.tool);
  const file = isFile(draft.tool);
  const scopes: Scope[] = command ? ['exact', 'prefix', 'pattern', 'tool'] : file ? ['tool', 'folder', 'single', 'pattern']
    : draft.tool === 'web_fetch' ? ['tool', 'domain'] : draft.tool === 'agent' ? ['tool', 'type'] : ['tool'];
  const error = stale ? 'stale' : draftError(draft) || (entry !== original && configured.includes(entry) ? 'duplicate' : null);
  const canSave = !busy && !error;
  const setTool = (value: string) => {
    setOperation(value);
    setServer('');
    const tool = isKnownTool(value) ? value : 'custom';
    const custom = tool === 'custom' && value !== mcpOperation && value !== 'custom' ? value : '';
    setDraft({ tool, scope: isCommand(tool) ? 'exact' : 'tool', target: '', custom });
  };
  const suggestions = (label: string, items: string[]) => items.length > 0 && (
    <div className="security-suggestions">
      <span>{t('permissions.' + label)}</span>
      {items.map(target => <button type="button" key={target} disabled={busy} aria-pressed={draft.target === target}
        onClick={() => setDraft({ ...draft, target })}>{target}</button>)}
    </div>
  );
  const agents = [...new Set([...catalog.agents, draft.target].filter(Boolean))];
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
          <GeneralSelectControl ariaLabel={t('permissions.operation')} value={operation} disabled={busy} onChange={setTool} options={operations} />
        </label>
        {operation === mcpOperation && <>
          <label>{t('permissions.mcpServer')}
            <GeneralSelectControl ariaLabel={t('permissions.mcpServer')} disabled={busy} value={server}
              onChange={value => { setServer(value); setDraft({ ...draft, custom: '' }); }}
              options={[pick, ...[...new Set(catalog.mcp.map(spec => spec.server))].map(value => ({ value, label: value }))]} />
          </label>
          <label>{t('permissions.mcpTool')}
            <GeneralSelectControl ariaLabel={t('permissions.mcpTool')} value={draft.custom} disabled={busy || !server}
              onChange={custom => setDraft({ ...draft, custom })}
              options={[pick, ...catalog.mcp.filter(spec => spec.server === server).map(spec => ({ value: spec.name, label: spec.tool }))]} />
          </label>
        </>}
        {operation === 'custom' && (
          <label>{t('permissions.toolName')}
            <input className="general-input" value={draft.custom} placeholder="mcp__example__search" disabled={busy}
              onChange={e => setDraft({ ...draft, custom: e.target.value })} />
          </label>
        )}
        {scopes.length > 1 && (
          <label>
            {t('permissions.match')}
            <GeneralSelectControl ariaLabel={t('permissions.match')} value={draft.scope} disabled={busy}
              onChange={scope => setDraft({ ...draft, scope: scope as Scope, target: file ? '' : draft.target })}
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
            {draft.scope === 'type' ? (
              <GeneralSelectControl ariaLabel={t('permissions.scope.type')} value={draft.target} disabled={busy}
                onChange={target => setDraft({ ...draft, target })}
                options={[pick, ...agents.map(value => ({ value, label: t('permissions.agentTypes.' + value, { defaultValue: value }) }))]} />
            ) : <input className="general-input" disabled={busy} value={draft.target}
              placeholder={draft.scope === 'domain' ? 'example.com' : command ? 'git status' : draft.scope === 'folder' ? '/work/reports' : draft.scope === 'single' ? '/work/report.pdf' : '/work/reports/*.pdf'}
              onChange={e => setDraft({ ...draft, target: e.target.value })} />}
          </label>
          {(draft.scope === 'folder' || draft.scope === 'single') && <button type="button" className="button compact secondary" disabled={busy}
            onClick={() => setBrowsing(true)}>{t('generalWorkspace.browse')}</button>}
        </div>
      )}
      {command && draft.scope !== 'tool' && <>
        {suggestions('presetsLabel', presets)}
        {suggestions('recentCommands', catalog.suggestions[draft.tool === 'terminal' ? 'terminal' : 'bash'].filter(value => !presets.includes(value)))}
      </>}
      {draft.scope === 'domain' && suggestions('recentDomains', catalog.suggestions.domains)}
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
    {browsing && <FolderBrowserModal isOpen selectFile={draft.scope === 'single'} autoAdvanceOnSelect={false}
      initialPath={draft.scope === 'single' && draft.target ? getParentPath(draft.target) ?? '' : draft.target}
      onClose={() => setBrowsing(false)}
      onFolderSelected={target => { setDraft({ ...draft, target }); setBrowsing(false); }} />}
  </>;
}
