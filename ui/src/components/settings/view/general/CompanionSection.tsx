import { useState } from 'react';
import { Bird } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCompanionEnabled } from '../../../desktop/useCompanionEnabled';
import { SettingsToggle } from '../../shared/view';
import { GeneralCardHeader, GeneralSettingsIcon, GeneralSettingRow } from '../../shared/view/GeneralSettingsPrimitives';

export default function CompanionSection() {
  const { t } = useTranslation('settings');
  const enabled = useCompanionEnabled();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const update = async (value: boolean) => {
    setBusy(true);
    setError(false);
    try { await window.pilotdeckDesktop?.companionEnabled?.(value); }
    catch { setError(true); }
    finally { setBusy(false); }
  };
  if (!window.pilotdeckDesktop?.companionEnabled) return null;
  return <section className="general-section">
    <article className="general-card" aria-label={t('companion.title')}>
      <GeneralCardHeader icon={<GeneralSettingsIcon icon={Bird} />} title={t('companion.title')} />
      <GeneralSettingRow title={t('companion.enabled')} detail={t('companion.description')}>
        <SettingsToggle checked={Boolean(enabled)} disabled={busy || enabled === null} showSuccessToast={false}
          ariaLabel={t('companion.enabled')} onChange={value => { void update(value); }} />
      </GeneralSettingRow>
      {error && <p role="alert" className="general-notification-help text-red-600">{t('companion.saveError')}</p>}
    </article>
  </section>;
}
