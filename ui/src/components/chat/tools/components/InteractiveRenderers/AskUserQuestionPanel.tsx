import { useTranslation } from 'react-i18next';
import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Check, MessageCircleQuestion } from 'lucide-react';
import type { PermissionPanelProps } from '../../configs/permissionPanelRegistry';
import type { Question } from '../../../types/types';
import { cn } from '../../../../../lib/utils.js';
import { isImeEnterEvent } from '../../../../../utils/ime';
import { DecisionCard } from './DecisionCard';

function normalizeOption(option: unknown) {
  if (!option || typeof option !== 'object') return null;
  const raw = option as Record<string, unknown>;
  const label = typeof raw.label === 'string' ? raw.label : '';
  if (!label.trim()) return null;
  return {
    label,
    description: typeof raw.description === 'string' ? raw.description : undefined,
  };
}

function normalizeQuestion(question: unknown): Question | null {
  if (!question || typeof question !== 'object') return null;
  const raw = question as Record<string, unknown>;
  const text = typeof raw.question === 'string' ? raw.question : '';
  if (!text.trim()) return null;

  return {
    question: text,
    header: typeof raw.header === 'string' ? raw.header : undefined,
    options: Array.isArray(raw.options)
      ? raw.options.map(normalizeOption).filter((option): option is NonNullable<ReturnType<typeof normalizeOption>> => Boolean(option))
      : [],
    multiSelect: Boolean(raw.multiSelect),
  };
}

function normalizeQuestions(value: unknown): Question[] {
  if (!Array.isArray(value)) return [];
  return value.map(normalizeQuestion).filter((question): question is Question => Boolean(question));
}

export const AskUserQuestionPanel: React.FC<PermissionPanelProps> = ({
  request,
  onDecision,
}) => {
  const { t } = useTranslation('common');
  const input = request.input as { questions?: unknown } | undefined;
  const questions = normalizeQuestions(input?.questions);

  const [currentStep, setCurrentStep] = useState(0);
  const [selections, setSelections] = useState<Map<number, Set<string>>>(() => new Map());
  const [otherTexts, setOtherTexts] = useState<Map<number, string>>(() => new Map());
  const [otherActive, setOtherActive] = useState<Map<number, boolean>>(() => new Map());
  const [mounted, setMounted] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLButtonElement>(null);
  const otherInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    // Keep keyboard focus on the counter while cycling through questions.
    if (document.activeElement === counterRef.current) return;
    const target = otherActive.get(currentStep) ? otherInputRef : containerRef;
    target.current?.focus();
  }, [currentStep, otherActive]);

  const toggleOption = useCallback((qIdx: number, label: string, multiSelect: boolean) => {
    if (!multiSelect) setOtherActive(prev => new Map(prev).set(qIdx, false));
    setSelections(prev => {
      const next = new Map(prev);
      const current = new Set(next.get(qIdx) || []);
      if (multiSelect) {
        if (current.has(label)) current.delete(label);
        else current.add(label);
      } else {
        current.clear();
        current.add(label);
      }
      next.set(qIdx, current);
      return next;
    });
  }, []);

  const toggleOther = useCallback((qIdx: number, multiSelect: boolean) => {
    if (!multiSelect) setSelections(prev => new Map(prev).set(qIdx, new Set()));
    setOtherActive(prev => new Map(prev).set(qIdx, !prev.get(qIdx)));
  }, []);

  const setOtherText = useCallback((qIdx: number, text: string) => {
    setOtherTexts(prev => { const next = new Map(prev); next.set(qIdx, text); return next; });
  }, []);

  const buildAnswers = useCallback(() => {
    const answers: Record<string, string | string[]> = {};
    questions.forEach((q, idx) => {
      const selected = Array.from(selections.get(idx) || []);
      const isOther = otherActive.get(idx) || false;
      const otherText = (otherTexts.get(idx) || '').trim();
      if (isOther && otherText) selected.push(otherText);
      if (selected.length > 0) answers[q.question] = q.multiSelect ? selected : selected[0];
    });
    return answers;
  }, [questions, selections, otherActive, otherTexts]);

  const hasSelectionForStep = useCallback((qIdx: number) => {
    const selected = selections.get(qIdx) || new Set<string>();
    const isOther = otherActive.get(qIdx) || false;
    const otherText = (otherTexts.get(qIdx) || '').trim();
    return isOther ? otherText.length > 0 : selected.size > 0;
  }, [selections, otherActive, otherTexts]);

  const handleSubmit = useCallback(() => {
    if (!questions.every((_, idx) => hasSelectionForStep(idx))) return;
    const answers = buildAnswers();
    if (Object.keys(answers).length !== questions.length) return;
    onDecision(request.requestId, { allow: true, updatedInput: { ...input, answers } });
  }, [onDecision, request.requestId, input, buildAnswers, questions, hasSelectionForStep]);

  const handleSkip = useCallback(() => {
    onDecision(request.requestId, { allow: true, updatedInput: { ...input, answers: {} } });
  }, [onDecision, request.requestId, input]);

  // Keyboard handler for number keys and navigation
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.key === 'Enter' && e.target instanceof HTMLButtonElement) return;

    const q = questions[currentStep];
    if (!q) return;
    const multi = q.multiSelect || false;
    const optCount = q.options.length;

    // Number keys 1-9 for options
    const num = parseInt(e.key);
    if (!isNaN(num) && num >= 1 && num <= optCount) {
      e.preventDefault();
      toggleOption(currentStep, q.options[num - 1].label, multi);
      return;
    }

    // 0 for "Other"
    if (e.key === '0') {
      e.preventDefault();
      if (e.target === counterRef.current) containerRef.current?.focus();
      toggleOther(currentStep, multi);
      return;
    }

    // Enter to advance / submit
    if (e.key === 'Enter') {
      if (isImeEnterEvent(e)) {
        return;
      }
      e.preventDefault();
      if (!hasSelectionForStep(currentStep)) return;
      const isLast = currentStep === questions.length - 1;
      if (isLast) handleSubmit();
      else setCurrentStep(s => s + 1);
      return;
    }

    // Escape to skip
    if (e.key === 'Escape') {
      e.preventDefault();
      handleSkip();
      return;
    }
  }, [currentStep, questions, toggleOption, toggleOther, handleSubmit, handleSkip, hasSelectionForStep]);

  if (questions.length === 0) return null;

  const total = questions.length;
  const isSingle = total === 1;
  const q = questions[currentStep];
  const multi = q.multiSelect || false;
  const selected = selections.get(currentStep) || new Set<string>();
  const isOtherOn = otherActive.get(currentStep) || false;
  const isLast = currentStep === total - 1;
  const isFirst = currentStep === 0;
  const nextStep = (currentStep + 1) % total;
  const progress = `${currentStep + 1} / ${total}`;
  const nextLabel = t('common:uiText.goToQuestion', { number: nextStep + 1 });
  const hasCurrentSelection = hasSelectionForStep(currentStep);
  const allQuestionsAnswered = questions.every((_, idx) => hasSelectionForStep(idx));

  const selectionLabel = t(multi ? 'chat:decisionQuestion.multiple' : 'chat:decisionQuestion.single');
  const advance = () => isLast ? handleSubmit() : setCurrentStep(step => step + 1);

  return (
    <div ref={containerRef} data-question-panel tabIndex={-1} onKeyDown={handleKeyDown}
      className={cn('w-full outline-none transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none',
        mounted ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0')}>
      <DecisionCard icon={MessageCircleQuestion} title={q.question}
        subtitle={q.header ? `${q.header} · ${selectionLabel}` : selectionLabel}
        trailing={!isSingle && (
          <button type="button" ref={counterRef} className="pd-decision-link pd-decision-counter"
            title={nextLabel} aria-label={`${progress} · ${nextLabel}`}
            onClick={() => setCurrentStep(nextStep)}>
            {progress}
          </button>
        )}
        secondary={<button type="button" onClick={handleSkip} className="pd-decision-link" aria-keyshortcuts="Escape">
          {isSingle ? t('common:uiText.skip') : t('common:uiText.skipAll')}
        </button>}
        actions={<>
          {!isFirst && <button type="button" className="pd-decision-button" onClick={() => setCurrentStep(s => s - 1)}>
            {t('common:uiText.back')}
          </button>}
          <button type="button" className="pd-decision-button primary" onClick={advance} aria-keyshortcuts="Enter"
            disabled={!hasCurrentSelection || (isLast && !allQuestionsAnswered)}>
            {isLast ? t('common:uiText.submit') : t('common:uiText.next')}
          </button>
        </>}>
        <div className="pd-decision-options" key={currentStep} role="group" aria-label={q.question}>
          {[...q.options, null].map((opt, index) => {
            const checked = opt ? selected.has(opt.label) : isOtherOn;
            const shortcut = opt ? index + 1 : 0;
            const label = opt?.label ?? t('common:uiText.other');
            return (
              <button type="button" className="pd-decision-option" key={index}
                aria-label={`${shortcut} ${label}${opt?.description ? ' ' + opt.description : ''}`}
                aria-pressed={checked} aria-keyshortcuts={shortcut < 10 ? String(shortcut) : undefined}
                onClick={() => opt ? toggleOption(currentStep, opt.label, multi) : toggleOther(currentStep, multi)}>
                <span className="pd-decision-mark" data-multi={multi} aria-hidden>
                  {multi && checked && <Check size={12} strokeWidth={3} />}
                </span>
                <span className="pd-decision-option-copy">
                  <span>{label}</span>
                  {opt?.description && <span className="pd-decision-caption">{opt.description}</span>}
                </span>
              </button>
            );
          })}
          {isOtherOn && (
            <input ref={otherInputRef} type="text" className="pd-decision-field"
              aria-label={t('common:uiText.typeAnswer')} placeholder={t('common:uiText.typeAnswer')}
              value={otherTexts.get(currentStep) || ''}
              onChange={event => setOtherText(currentStep, event.target.value)}
              onKeyDown={event => {
                event.stopPropagation();
                if (isImeEnterEvent(event) || event.key !== 'Enter') return;
                event.preventDefault();
                if (hasCurrentSelection) advance();
              }} />
          )}
        </div>
      </DecisionCard>
    </div>
  );
};
