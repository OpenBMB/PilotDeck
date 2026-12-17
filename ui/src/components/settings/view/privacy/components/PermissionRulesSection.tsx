import { useState } from 'react';
import { Blocks, File, Folder, Pencil, Plus, Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { GeneralSelectControl, GeneralSettingsIcon } from '../../../shared/view/GeneralSettingsPrimitives';
import type { Decision, Rules } from '../types';
import { commandPresets, decisions, groups, isKnownTool, tools, type Group } from '../utils/constants';
import { changeRule, configuredEntries, decisionFor, draftFor, groupRules, isCommand, isFile } from '../utils/permissions';
import RuleEditor from './RuleEditor';

type Props = {
  rules: Rules;
  projectKey: string;
  projectOptions: { value: string; label: string }[];
  onProject: (key: string) => void;
  busy: boolean;
  onSave: (rules: Rules) => Promise<boolean>;
};

export default function PermissionRulesSection({ rules, projectKey, projectOptions, onProject, busy, onSave }: Props) {
  const { t } = useTranslation('settings');
  const [group, setGroup] = useState<Group>('common');
  const [query, setQuery] = useState('');
  const [editor, setEditor] = useState<{ entry: string; decision: Decision; previous: Decision } | null>(null);
  const configured = configuredEntries(rules);
  const term = query.trim().toLocaleLowerCase();
  const toolTitle = (name: string) => isKnownTool(name) ? t('permissions.tools.' + name) : name;
  const entries = groupRules(configured, group, term ? entry => {
    const preset = commandPresets.get(entry);
    const terms = [entry, toolTitle(entry.split(':')[0]), preset && t('permissions.presets.' + preset)];
    return terms.some(text => text?.toLocaleLowerCase().includes(term));
  } : undefined);
  const options = ['default', ...decisions].map(value => ({ value, label: t('permissions.decision.' + value), hint: t('permissions.decisionHint.' + value) }));

  const saveEditor = async (entry: string, decision: Decision) => {
    if (await onSave(changeRule(rules, entry, decision, editor?.entry || entry))) {
      setEditor(null);
      setQuery('');
      setGroup('configured');
    }
  };

  const renderRule = (entry: string, child = false) => {
    const name = entry.split(':')[0];
    const draft = draftFor(entry);
    const decision = decisionFor(rules, entry);
    const unsupported = child && !isCommand(name) && !isFile(name) && !['domain', 'type'].includes(draft.scope);
    const editable = !unsupported && draft.scope !== 'fingerprint' && (isCommand(name) || isFile(name)
      || name === 'web_fetch' || name === 'agent' || !isKnownTool(name)) && decision !== 'default';
    const path = draft.scope === 'folder' || draft.scope === 'single';
    const target = path ? draft.target.split(/[\\/]/).filter(Boolean).pop() || draft.target
      : draft.scope === 'fingerprint' ? draft.target.slice(0, 12) + '…' : draft.target;
    const preset = commandPresets.get(entry);
    const label = child ? target : toolTitle(name);
    const detail = child ? t('permissions.scope.' + draft.scope)
      : isKnownTool(name) ? t('permissions.details.' + name) : t('permissions.customTitle');
    return <>
      {!child && <span className="security-operation-icon">
        <GeneralSettingsIcon icon={isKnownTool(name) ? tools[name].icon : Blocks} />
      </span>}
      <div className="security-rule-name" title={child ? draft.target : entry}>
        <strong>
          {draft.scope === 'folder' && <Folder size={15} aria-hidden />}
          {draft.scope === 'single' && <File size={15} aria-hidden />}
          {label}
        </strong>
        <span>{preset && t('permissions.presets.' + preset) + ' · '}{detail}</span>
        {unsupported && <span className="security-warning">{t('permissions.errors.unsupported')}</span>}
      </div>
      {editable && <button className="security-edit" type="button" aria-label={t('permissions.edit', { entry })}
        disabled={busy} onClick={() => setEditor({ entry, decision, previous: decision })}><Pencil size={15} /></button>}
      <div className="security-decision" data-policy={decision}>
        <GeneralSelectControl compact value={decision} disabled={busy}
          options={unsupported ? options.filter(o => o.value === 'default' || o.value === decision) : options}
          ariaLabel={t('permissions.choose', { name: child ? entry : label })}
          onChange={value => {
            if (value === 'allowedTools' && draft.scope !== 'fingerprint' && (isCommand(name) || entry.includes('*') || name === 'execute_code')) {
              setEditor({ entry, decision: 'allowedTools', previous: decision });
              return;
            }
            void onSave(changeRule(rules, entry, value as Decision));
          }} />
      </div>
    </>;
  };

  return (
    <section aria-labelledby="security-permissions-title">
      <div className="security-heading">
        <h2 id="security-permissions-title">
          {t(!editor ? 'permissions.rules' : editor.entry ? 'permissions.editRule' : 'permissions.newRule')}
        </h2>
        {projectOptions.length > 0 && (
          <GeneralSelectControl compact ariaLabel={t('permissions.ruleProject')} value={projectKey}
            disabled={busy || !!editor} onChange={onProject}
            options={[{ value: '', label: t('permissions.globalRules') }, ...projectOptions]} />
        )}
        {!editor && (
          <button type="button" className="button primary compact" onClick={() => setEditor({ entry: '', decision: 'askTools', previous: 'default' })} disabled={busy}>
            <Plus size={15} aria-hidden="true" />{t('permissions.newRule')}
          </button>
        )}
      </div>
      <div className="security-card general-card" aria-busy={busy}>
        {editor ? (
          <RuleEditor original={editor.entry} configured={configured} busy={busy}
            initialDecision={editor.decision} stale={editor.previous !== decisionFor(rules, editor.entry)}
            onSave={saveEditor} onCancel={() => setEditor(null)} />
        ) : (
          <>
            <div className="security-toolbar">
              <div className="security-groups" role="group" aria-label={t('permissions.categories')}>
                {groups.map(value => (
                  <button type="button" key={value} aria-pressed={!term && group === value}
                    onClick={() => { setGroup(value); setQuery(''); }}>
                    {t('permissions.groups.' + value)}
                    {value === 'configured' && <span>{configured.length}</span>}
                  </button>
                ))}
              </div>
              <label className="security-search">
                <Search size={15} aria-hidden="true" />
                <input className="general-input" value={query} placeholder={t('permissions.search')}
                  aria-label={t('permissions.search')} onChange={event => setQuery(event.target.value)} />
                {query && <button type="button" aria-label={t('permissions.clear')} onClick={() => setQuery('')}><X size={14} /></button>}
              </label>
            </div>
            {entries.length === 0 && (
              <div className="security-empty" role="status">{t(term ? 'permissions.noResults' : 'permissions.empty')}</div>
            )}
            <ul className="security-rows">
              {entries.map(([name, children]) => (
                <li key={name} className="security-tool">
                  <div className="security-row">{renderRule(name)}</div>
                  {children.length > 0 && (
                    <ul className="security-subrules" aria-label={toolTitle(name)}>
                      {children.map(entry => (
                        <li key={entry} className="security-subrule">{renderRule(entry, true)}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
            {!term && group === 'configured' && configured.length > 0 && (
              <p className="security-priority">{t('permissions.priority')}</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
