import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Loader2, XCircle, Bot } from 'lucide-react';
import type { ChatMessage, SessionRuntimeState } from '../types/types';

function parseToolInput(toolInput: unknown): Record<string, unknown> {
  if (typeof toolInput === 'string') {
    try { return JSON.parse(toolInput); } catch { return {}; }
  }
  return (toolInput as Record<string, unknown>) || {};
}

const MAX_THINKING_LINES = 6;

interface SubagentCardProps {
  message: ChatMessage;
  liveActivity?: ChatMessage;
  onOpenDetail?: (subagentId: string) => void;
  thinkingContent?: string;
  sessionRuntimeState?: SessionRuntimeState;
}

export default function SubagentCard({
  message,
  liveActivity,
  onOpenDetail,
  thinkingContent,
  sessionRuntimeState = 'synchronizing',
}: SubagentCardProps) {
  const { t } = useTranslation('chat');
  const parsed = useMemo(() => parseToolInput(message.toolInput), [message.toolInput]);

  const subagentType = (parsed.subagent_type || parsed.subagentType || 'agent') as string;
  const delegated = subagentType === "local" || subagentType === "cloud";
  const description = (parsed.description || t('subagent.defaultDescription')) as string;
  const childTools = message.subagentState?.childTools ?? [];
  const isComplete = message.subagentState?.isComplete ?? false;
  const isFailed = Boolean(message.subagentState?.isFailed || message.toolResult?.isError);
  const currentToolIndex = message.subagentState?.currentToolIndex ?? -1;
  const currentTool = currentToolIndex >= 0 ? childTools[currentToolIndex] : null;
  const subagentId = (message as Record<string, unknown>).subagentId as string | undefined;

  const hasToolResult = Boolean(message.toolResult);
  const statusLine = useMemo(() => {
    if (liveActivity) {
      const state = String(liveActivity.state || 'running');
      const text = String(liveActivity.detail || liveActivity.content || '');
      if (state === 'failed') {
        return { icon: 'failed' as const, text: text || t('subagent.status.failed') };
      }
      if (state === 'completed') {
        return { icon: 'completed' as const, text: text || t('subagent.status.completed') };
      }
      if (delegated && state === 'running') return { icon: 'running' as const, text: text || t('subagent.status.thinking') };
      if (state === 'cancelled') {
        return { icon: 'failed' as const, text: t('subagent.status.stopped') };
      }
    }
    if (isFailed) {
      return { icon: 'failed' as const, text: t('subagent.status.stopped') };
    }
    if (isComplete || (hasToolResult && !delegated)) {
      return { icon: 'completed' as const, text: t('subagent.status.completed') };
    }
    if (sessionRuntimeState === 'inactive') {
      return { icon: 'failed' as const, text: t('subagent.status.stopped') };
    }
    if (liveActivity) {
      const text = String(liveActivity.detail || liveActivity.content || '');
      return { icon: 'running' as const, text: text || t('subagent.status.thinking') };
    }
    if (sessionRuntimeState === 'running' && !subagentId) {
      return { icon: 'running' as const, text: t('subagent.status.connecting', '连接中…') };
    }
    if (currentTool) {
      return { icon: 'running' as const, text: t('subagent.status.executingTool', { toolName: currentTool.toolName }) };
    }
    return { icon: 'running' as const, text: t('subagent.status.thinking') };
  }, [delegated, isComplete, isFailed, hasToolResult, currentTool, liveActivity, sessionRuntimeState, subagentId, t]);

  const handleClick = () => {
    if (subagentId && onOpenDetail) {
      onOpenDetail(subagentId);
    }
  };

  const isClickable = Boolean(subagentId && onOpenDetail);
  const showThinking = statusLine.icon === 'running' && !hasToolResult && !!thinkingContent?.trim();

  const thinkingLines = useMemo(() => {
    if (!showThinking || !thinkingContent) return [];
    const lines = thinkingContent.split('\n');
    return lines.slice(-MAX_THINKING_LINES);
  }, [showThinking, thinkingContent]);
  const hasThinkingOverflow = showThinking && thinkingContent
    ? thinkingContent.split('\n').length > MAX_THINKING_LINES
    : false;

  return (
    <div
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onClick={isClickable ? handleClick : undefined}
      onKeyDown={isClickable ? (e) => { if (e.key === 'Enter' || e.key === ' ') handleClick(); } : undefined}
      className={`flex items-stretch gap-0 rounded-lg border border-neutral-200 dark:border-neutral-700 ${
        isClickable
          ? 'cursor-pointer transition-shadow hover:shadow-md hover:border-[var(--pd-accent-border,#d8b4fe)] dark:hover:border-[var(--pd-accent-border,#9333ea)]'
          : ''
      }`}
    >
      {/* Purple left accent bar */}
      <div className="w-1 shrink-0 rounded-l-lg bg-[var(--pd-accent,#a855f7)] dark:bg-[var(--pd-accent,#c084fc)]" />

      <div className="flex min-w-0 flex-1 flex-col gap-0.5 px-3 py-2">
        {/* Line 1: type badge + description */}
        <div className="flex min-w-0 items-center gap-2">
          <Bot className="h-3.5 w-3.5 shrink-0 text-[var(--pd-accent,#a855f7)] dark:text-[var(--pd-accent-strong,#c084fc)]" strokeWidth={1.8} />
          <span className="shrink-0 rounded bg-[var(--pd-accent-soft,#f3e8ff)] px-1.5 py-0.5 text-[10px] font-medium uppercase leading-none text-[var(--pd-accent-strong,#9333ea)] dark:bg-[var(--pd-accent-soft,#581c87)] dark:text-[var(--pd-accent-strong,#d8b4fe)]">
            {delegated ? t(`subagent.roles.${subagentType}`) : subagentType}
          </span>
          <span className="truncate text-[13px] font-medium text-neutral-700 dark:text-neutral-200">
            {description}
          </span>
        </div>

        {/* Line 2: status */}
        <div className="flex min-w-0 items-center gap-1.5 pl-[22px] text-xs">
          {statusLine.icon === 'running' && (
            <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[var(--pd-accent,#a855f7)] dark:text-[var(--pd-accent-strong,#c084fc)]" strokeWidth={2} />
          )}
          {statusLine.icon === 'completed' && (
            <CheckCircle2 className="h-3 w-3 shrink-0 text-green-500 dark:text-green-400" strokeWidth={2} />
          )}
          {statusLine.icon === 'failed' && (
            <XCircle className="h-3 w-3 shrink-0 text-red-500 dark:text-red-400" strokeWidth={2} />
          )}
          <span className={`truncate ${
            statusLine.icon === 'running'
              ? 'text-neutral-500 dark:text-neutral-400'
              : statusLine.icon === 'completed'
                ? 'text-green-600 dark:text-green-400'
                : 'text-red-600 dark:text-red-400'
          }`}>
            {statusLine.text}
          </span>
        </div>

        {/* Thinking content preview */}
        {showThinking && thinkingLines.length > 0 ? (
          <div
            className="mt-1 overflow-hidden border-t border-neutral-100 pt-1.5 font-mono text-[11px] leading-relaxed text-neutral-400 dark:border-neutral-700/50 dark:text-neutral-500"
            style={
              hasThinkingOverflow
                ? {
                    maskImage: 'linear-gradient(to bottom, transparent 0%, black 30%)',
                    WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 30%)',
                  }
                : undefined
            }
          >
            {thinkingLines.map((line, i) => (
              <div key={i} className="whitespace-pre-wrap break-words">
                {line || '\u00A0'}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
