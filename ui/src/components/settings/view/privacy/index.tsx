import { useEffect, useRef, useState } from 'react';
import { Bot, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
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

export default function PrivacySections({ title }: { title: string }) {
  const { t } = useTranslation('settings');
  const { raw, commitRaw, loading, saving: savingConfig, error } = usePilotDeckConfig();
  const [settings, setSettings] = useState<PilotDeckSettings | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'failed' | 'ready'>('loading');
  const writing = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [confirmFull, setConfirmFull] = useState(false);

  useEffect(() => {
    let revision = 0;
    const refresh = () => {
      // Cache events are hints only. Our own writes already receive the server response.
      if (writing.current) return;
      const request = ++revision;
      setLoadState('loading');
      setConfirmFull(false);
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
    setConfirmFull(false);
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
                onChange={value => value === 'full' ? setConfirmFull(true) : void changeMode(value === 'autoReview' ? 'autoReview' : 'default')}
              />
            </GeneralSettingRow>
            {review && (
              <div data-model-reference="approval.model" tabIndex={-1}>
                <GeneralSettingRow icon={<GeneralSettingsIcon icon={Bot} />}
                  title={t('permissions.approvalModel')} htmlFor="security-approval-model"
                  detail={t(missing ? 'permissions.missingModel' : 'permissions.modelHint')}>
                  <GeneralSelectControl id="security-approval-model" value={selected}
                    disabled={!config || loading || savingConfig || saving || confirmFull || loadState !== 'ready'}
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
            {confirmFull && (
              <div className="security-confirm" role="alert">
                <span>{t('permissions.confirmFull')}</span>
                <button className="button compact secondary" type="button" disabled={saving}
                  onClick={() => setConfirmFull(false)}>{t('settingsPage.actions.cancel')}</button>
                <button className="button compact destructive-outline" type="button" disabled={saving}
                  onClick={() => void changeMode('bypassPermissions')}>{t('permissions.enableFull')}</button>
              </div>
            )}
          </>
        ) : loadState === 'failed' ? (
          <div className="security-confirm" role="alert">
            <span>{t('permissions.loadError')}</span>
            <button className="button compact secondary" type="button"
              onClick={() => setAttempt(n => n + 1)}>{t('permissions.retry')}</button>
          </div>
        ) : <div className="security-empty" role="status">{t('permissions.loading')}</div>}
      </section>
      {saveFailed && <ConfigSaveError error={t('permissions.saveError')} />}
      {settings && !full && (
        <PermissionRulesSection rules={settings} busy={saving || confirmFull || loadState !== 'ready'}
          onSave={rules => save(async () => { setSettings(await savePilotDeckPermissionSettings(rules)); })}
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
