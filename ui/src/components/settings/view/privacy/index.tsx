import { useEffect, useRef, useState } from 'react';
import { Bot, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { projectDisplayName } from '../../../../lib/customNames';
import { isGeneralProject } from '../../../app-shell/appShellSelection';
import type { SettingsProject } from '../../shared/types';
import { usePilotDeckConfig } from '../../../../hooks/usePilotDeckConfig';
import type { PilotDeckSettings } from '../../../chat/types/types';
import {
  PILOTDECK_SETTINGS_KEY, fetchPilotDeckPermissionSettings,
  safeLocalStorage, savePilotDeckPermissionSettings,
} from '../../../chat/utils/chatStorage';
import { globalPermissionModeStore } from '../../../chat/utils/globalPermissionMode';
import { ConfigSaveError } from '../../shared/view';
import { GeneralSelectControl, GeneralSettingRow, GeneralSettingsIcon } from '../../shared/view/GeneralSettingsPrimitives';
import { showSettingsSuccess } from '../../shared/SettingsSuccessToast';
import { configToYamlString, safeParseYaml } from '../modelPool/utils/configYaml';
import { readTelemetryEnabled, setTelemetryEnabled } from './utils/telemetry';
import PermissionRulesSection from './components/PermissionRulesSection';
import TelemetrySection from './components/TelemetrySection';
import './privacy.css';

export default function PrivacySections({ title, projects = [] }: { title: string; projects?: SettingsProject[] }) {
  const { t } = useTranslation('settings');
  const { raw, commitRaw, loading, saving: savingConfig, error } = usePilotDeckConfig();
  const [projectKey, setProjectKey] = useState('');
  const [settings, setSettings] = useState<PilotDeckSettings | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'failed' | 'ready'>('loading');
  const writing = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    let revision = 0;
    const refresh = () => {
      // Cache events are hints only. Our own writes already receive the server response.
      if (writing.current) return;
      const request = ++revision;
      setLoadState('loading');
      fetchPilotDeckPermissionSettings().then(next => {
        if (request !== revision) return;
        safeLocalStorage.setItem(PILOTDECK_SETTINGS_KEY, JSON.stringify(next));
        setSettings(next);
        setLoadState('ready');
      }).catch(() => { if (request === revision) setLoadState('failed'); });
    };
    refresh();
    const onStorage = (event: StorageEvent) => {
      if (event.key === PILOTDECK_SETTINGS_KEY) refresh();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('pilotdeck-settings-changed', refresh);
    return () => {
      revision++;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pilotdeck-settings-changed', refresh);
    };
  }, [attempt]);

  const save = async (operation: () => Promise<unknown>) => {
    if (writing.current || loadState !== 'ready') return false;
    writing.current = true;
    setSaving(true);
    setSaveFailed(false);
    try {
      await operation();
      showSettingsSuccess();
      return true;
    } catch {
      setSaveFailed(true);
      return false;
    } finally {
      writing.current = false;
      setSaving(false);
    }
  };

  const changeMode = (mode: NonNullable<PilotDeckSettings['mode']>) => save(async () => {
    await globalPermissionModeStore.select(mode);
    if (globalPermissionModeStore.getSnapshot().mode !== mode) throw new Error('Access mode was not applied.');
    setSettings(current => current && { ...current, mode, skipPermissions: mode === 'bypassPermissions' });
  });

  const projectNames = new Map<string, string>();
  for (const project of projects) {
    const fullPath = project.fullPath || project.path;
    if (!fullPath) continue;
    const item = { ...project, fullPath, displayName: project.displayName || project.name };
    projectNames.set(fullPath, isGeneralProject(item) ? t('generalWorkspace.title') : projectDisplayName(item));
  }
  // Keep rules editable for projects no longer in the sidebar.
  for (const key of [...Object.keys(settings?.projectRules ?? {}), projectKey]) {
    if (key && !projectNames.has(key)) projectNames.set(key, key.split(/[\\/]/).filter(Boolean).pop() || key);
  }
  const labels = new Set([t('permissions.globalRules')]);
  const projectOptions = Array.from(projectNames, ([value, name]) => {
    let label = name;
    for (let i = 2; labels.has(label); i++) label = name + ' (' + i + ')';
    labels.add(label);
    return { value, label };
  });
  const full = settings?.skipPermissions;
  const review = settings?.mode === 'autoReview';
  const config = review ? safeParseYaml(raw) : null;
  const selected = config?.approval === undefined ? 'inherit'
    : typeof config.approval?.model === 'string' ? config.approval.model.trim() : '';
  const models = Object.entries(config?.model?.providers ?? {}).flatMap(([provider, value]) =>
    Object.keys(value?.models ?? {}).map(id => provider + '/' + id));
  const missing = selected !== 'inherit' && !models.includes(selected);
  return (
    <div className="security-page-content">
      <span className="sr-only">{title}</span>
      <section className="security-card general-card" aria-label={t('permissions.mode')}>
        {settings && loadState !== 'failed' ? (
          <>
            <GeneralSettingRow
              icon={<GeneralSettingsIcon icon={full ? ShieldAlert : ShieldCheck} />}
              title={t('permissions.mode')} htmlFor="security-global-mode"
              detail={t(full ? 'permissions.fullHint' : review ? 'permissions.reviewHint' : 'permissions.defaultHint')}
            >
              <GeneralSelectControl compact id="security-global-mode" value={full ? 'full' : review ? 'autoReview' : 'default'}
                disabled={saving || loadState !== 'ready'} options={[
                  { value: 'default', label: t('permissions.defaultMode') },
                  { value: 'autoReview', label: t('permissions.autoReview') },
                  { value: 'full', label: t('permissions.fullMode') },
                ]}
                onChange={value => {
                  if (value === 'full') void changeMode('bypassPermissions');
                  else if (value === 'default' || value === 'autoReview') void changeMode(value);
                }}
              />
            </GeneralSettingRow>
            {review && (
              <div data-model-reference="approval.model" tabIndex={-1}>
                <GeneralSettingRow icon={<GeneralSettingsIcon icon={Bot} />}
                  title={t('permissions.approvalModel')} htmlFor="security-approval-model"
                  detail={t(missing ? 'permissions.missingModel' : 'permissions.modelHint')}>
                  <GeneralSelectControl id="security-approval-model" value={selected}
                    disabled={!config || loading || savingConfig || saving || loadState !== 'ready'}
                    options={[
                      { value: 'inherit', label: t('permissions.inherit') },
                      ...(missing ? [{ value: selected, label: selected || t('permissions.unavailable') }] : []),
                      ...models.map(value => ({ value, label: value })),
                    ]}
                    onChange={model => {
                      if (config && (model === 'inherit' || models.includes(model))) {
                        void commitRaw(configToYamlString({ ...config, approval: { ...config.approval, model } }));
                      }
                    }}
                  />
                </GeneralSettingRow>
              </div>
            )}
          </>
        ) : loadState === 'failed' ? (
          <div className="security-load-error" role="alert">
            <span>{t('permissions.loadError')}</span>
            <button className="button compact secondary" type="button"
              onClick={() => setAttempt(n => n + 1)}>{t('permissions.retry')}</button>
          </div>
        ) : <div className="security-empty" role="status">{t('permissions.loading')}</div>}
      </section>
      {saveFailed && <ConfigSaveError error={t('permissions.saveError')} />}
      {settings && !full && (
        <PermissionRulesSection key={projectKey} projectKey={projectKey} projectOptions={projectOptions} onProject={setProjectKey}
          rules={projectKey ? settings.projectRules?.[projectKey] ?? { allowedTools: [], askTools: [], disallowedTools: [] } : settings}
          busy={saving || loadState !== 'ready'}
          onSave={rules => save(async () => {
            setSettings(await savePilotDeckPermissionSettings(projectKey ? { ...rules, projectKey } : rules));
          })}
        />
      )}
      <ConfigSaveError error={error} />
      <TelemetrySection enabled={readTelemetryEnabled(raw)} loading={loading || savingConfig} onToggle={value => {
        const nextRaw = setTelemetryEnabled(raw, value);
        if (nextRaw) void commitRaw(nextRaw);
      }} />
    </div>
  );
}
