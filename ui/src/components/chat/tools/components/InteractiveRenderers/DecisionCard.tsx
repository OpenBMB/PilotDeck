import type { ReactNode } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import './decision-card.css';

interface DecisionCardProps {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  warning?: boolean;
  children?: ReactNode;
  secondary?: ReactNode;
  actions: ReactNode;
}

export function DecisionCard({
  icon: Icon, title, subtitle, trailing, warning, children, secondary, actions,
}: DecisionCardProps) {
  return (
    <section className="pd-decision" aria-label={title} data-warning={warning || undefined}>
      <div className="pd-decision-body">
        <header className="pd-decision-head">
          <span className="pd-decision-icon"><Icon size={19} strokeWidth={1.8} aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <h3>{title}</h3>
            {subtitle && <div className="pd-decision-caption">{subtitle}</div>}
          </div>
          {trailing}
        </header>
        {children}
      </div>
      <footer className="pd-decision-footer">
        {secondary}
        <div className="pd-decision-actions">{actions}</div>
      </footer>
    </section>
  );
}

export function DecisionDisclosure({ open, onChange, controls, label }: {
  open: boolean;
  onChange: (open: boolean) => void;
  controls: string;
  label: string;
}) {
  const { t } = useTranslation('chat');
  return (
    <button type="button" className="pd-decision-link" aria-expanded={open} aria-controls={controls}
      onClick={() => onChange(!open)}>
      {open ? t('permissionBanner.collapse') : label}
      <ChevronDown size={14} aria-hidden className={open ? 'rotate-180' : ''} />
    </button>
  );
}
