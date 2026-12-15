import React, { useId, useMemo, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PermissionPanelProps } from '../../configs/permissionPanelRegistry';
import { MarkdownContent } from '../ContentRenderers/MarkdownContent';
import { DecisionCard, DecisionDisclosure } from './DecisionCard';

const EXIT_PLAN_MODE_QUESTION = 'What should happen next?';

function normalizePlanText(text: string): string {
  return text.replace(/\\n/g, '\n').trim();
}

function stringifyPlanCandidate(value: unknown): string | null {
  if (typeof value === 'string') {
    const normalized = normalizePlanText(value);
    return normalized || null;
  }

  if (Array.isArray(value)) {
    const parts = value
      .map((item) => stringifyPlanCandidate(item))
      .filter((item): item is string => Boolean(item));
    return parts.length > 0 ? parts.join('\n\n') : null;
  }

  if (!value || typeof value !== 'object') {
    return null;
  }

  const record = value as Record<string, unknown>;
  for (const key of ['plan', 'planContent', 'content', 'markdown', 'text', 'body']) {
    const candidate = stringifyPlanCandidate(record[key]);
    if (candidate) return candidate;
  }

  return null;
}

function extractPlanMarkdown(input: unknown): string {
  const plan = stringifyPlanCandidate(input);
  if (plan) return plan;

  if (input === undefined || input === null) {
    return '';
  }

  if (typeof input === 'object' && !Array.isArray(input)) {
    const record = input as Record<string, unknown>;
    const keys = Object.keys(record);
    const onlyPermissionHints = keys.length === 0 || keys.every((key) => (
      key === 'allowedPrompts' ||
      key === 'planFilePath'
    ));
    if (onlyPermissionHints) {
      return '';
    }
  }

  try {
    return JSON.stringify(input, null, 2);
  } catch {
    return String(input);
  }
}

export const ExitPlanModePanel: React.FC<PermissionPanelProps> = ({
  request,
  onDecision,
  onPlanExecutionApproved,
}) => {
  const { t } = useTranslation('chat');
  const [feedback, setFeedback] = useState('');
  const [expanded, setExpanded] = useState(true);
  const [editing, setEditing] = useState(false);
  const planId = useId();
  const plan = useMemo(() => {
    const extracted = extractPlanMarkdown(request.input);
    return extracted || t('plan.exitMode.syncingPlan');
  }, [request.input, t]);

  const handleExecute = () => {
    onPlanExecutionApproved?.();
    onDecision(request.requestId, {
      allow: true,
      updatedInput: {
        answers: {
          [EXIT_PLAN_MODE_QUESTION]: 'execute_plan',
        },
      },
    });
  };

  const handleContinuePlanning = () => {
    const trimmed = feedback.trim();
    onDecision(request.requestId, {
      allow: true,
      updatedInput: {
        answers: {
          [EXIT_PLAN_MODE_QUESTION]: 'continue_planning',
        },
        ...(trimmed
          ? {
              annotations: {
                [EXIT_PLAN_MODE_QUESTION]: {
                  notes: trimmed,
                },
              },
            }
          : {}),
      },
    });
  };

  return (
    <DecisionCard icon={ClipboardList} title={t('plan.exitMode.header')} subtitle={t('plan.exitMode.subtitle')}
      trailing={<DecisionDisclosure controls={planId} open={expanded} onChange={setExpanded}
        label={t('plan.exitMode.expand')} />}
      actions={editing ? <>
        <button type="button" className="pd-decision-button" onClick={() => setEditing(false)}>
          {t('plan.exitMode.cancel')}
        </button>
        <button type="button" className="pd-decision-button primary" onClick={handleContinuePlanning}
          disabled={!feedback.trim()}>
          {t('plan.exitMode.sendFeedback')}
        </button>
      </> : <>
        <button type="button" className="pd-decision-button" onClick={() => setEditing(true)}>
          {t('plan.exitMode.continueButton')}
        </button>
        <button type="button" className="pd-decision-button primary" onClick={handleExecute}>
          {t('plan.exitMode.executeButton')}
        </button>
      </>}>
      <div id={planId} hidden={!expanded} className="pd-decision-plan">
        <MarkdownContent content={plan} className="prose prose-sm max-w-none dark:prose-invert" />
      </div>
      {editing && (
        <textarea autoFocus value={feedback} rows={3} className="pd-decision-field"
          aria-label={t('plan.exitMode.feedbackLabel')} placeholder={t('plan.exitMode.feedbackPlaceholder')}
          onChange={event => setFeedback(event.target.value)} />
      )}
    </DecisionCard>
  );
};
