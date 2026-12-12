import { Share2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SettingsToggle } from '../../../shared/view';
import { GeneralSettingRow, GeneralSettingsIcon } from '../../../shared/view/GeneralSettingsPrimitives';

type TelemetrySectionProps = {
  enabled: boolean;
  loading: boolean;
  onToggle: (value: boolean) => void;
};

export default function TelemetrySection({ enabled, loading, onToggle }: TelemetrySectionProps) {
  const { t } = useTranslation('settings');
  return (
    <section aria-labelledby="security-telemetry-title">
      <h2 id="security-telemetry-title">{t('permissions.dataPrivacy')}</h2>
      <div className="security-card general-card">
        <GeneralSettingRow icon={<GeneralSettingsIcon icon={Share2} />}
          title={t('permissions.telemetry.title')} detail={t('permissions.telemetry.description')}>
          <SettingsToggle checked={enabled} onChange={onToggle}
            ariaLabel={t('permissions.telemetry.title')} disabled={loading} suppressNextSaveToast />
        </GeneralSettingRow>
      </div>
    </section>
  );
}
