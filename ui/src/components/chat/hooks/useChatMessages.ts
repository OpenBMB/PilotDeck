/**
 * Message normalization utilities.
 * Converts NormalizedMessage[] from the session store into ChatMessage[] for the UI.
 */

import { normalizeCompactionMessage, type NormalizedMessage } from '../../../stores/useSessionStore';
import type { ChatMessage, SubagentChildTool } from '../types/types';
import { projectWorkflowTimeline } from '../utils/workflowTimeline';
import { formatUsageLimitText } from '../utils/chatFormatting';
import { mergeUserAttachments, parseUserAttachmentNote } from '../utils/attachmentNotes';

// Per-message conversion cache keyed by NormalizedMessage reference.
// When patchMergedStreamingMessage creates a new object for the streaming
// message, only THAT entry misses — all other messages hit the cache,
// preventing expensive re-creation of ChatMessage objects that would bust
// memo(MessageRow) for every message in the session.
const msgConversionCache = new WeakMap<NormalizedMessage, ChatMessage | null>();

type ConvertSingleMessageOptions = {
  preserveEmptyAssistantShell?: boolean;
};

function normalizeAssistantText(content: string): string {
  // The transport has already decoded JSON. Preserve Markdown/code verbatim.
  return formatUsageLimitText(content);
}

function isEmptyAssistantTextMessage(msg: NormalizedMessage): boolean {
  if (msg.kind !== 'text' || msg.role !== 'assistant') {
    return false;
  }
  return normalizeAssistantText(msg.content || '').trim().length === 0;
}

function isNonRenderableTransportMessage(msg: NormalizedMessage): boolean {
  return (
    msg.kind === 'tool_result' ||
    msg.kind === 'stream_end' ||
    msg.kind === 'complete' ||
    msg.kind === 'status' ||
    msg.kind === 'permission_request' ||
    msg.kind === 'permission_cancelled' ||
    msg.kind === 'session_created'
  );
}

function findNeighborRenderableMessage(
  messages: NormalizedMessage[],
  index: number,
  direction: -1 | 1,
): NormalizedMessage | null {
  for (let i = index + direction; i >= 0 && i < messages.length; i += direction) {
    const msg = messages[i];
    if (!msg || isNonRenderableTransportMessage(msg)) {
      continue;
    }
    return msg;
  }
  return null;
}

function shouldPreserveEmptyAssistantShell(
  messages: NormalizedMessage[],
  index: number,
): boolean {
  const msg = messages[index];
  if (!msg || !isEmptyAssistantTextMessage(msg)) {
    return false;
  }

  const previous = findNeighborRenderableMessage(messages, index, -1);
  const next = findNeighborRenderableMessage(messages, index, 1);
  return previous?.kind === 'tool_use' || next?.kind === 'tool_use';
}

function convertSingleMessage(
  msg: NormalizedMessage,
  toolResultMap: Map<string, NormalizedMessage>,
  subagentLinks?: Map<string, { subagentId: string; subagentType: string }>,
  options: ConvertSingleMessageOptions = {},
): ChatMessage | null {
  const turnIdentity = {
    ...(msg.turnTiming ? { turnTiming: msg.turnTiming } : {}),
    ...(msg.renderKey ? { renderKey: msg.renderKey } : {}),
    ...(msg.runId ? { runId: msg.runId } : {}),
    ...(msg.turnId || msg.runId ? { turnId: msg.turnId || msg.runId } : {}),
  };
  switch (msg.kind) {
    case 'text': {
      const parsedUserContent = msg.role === 'user'
        ? parseUserAttachmentNote(msg.content || '')
        : { content: msg.content || '', attachments: [] };
      const content = parsedUserContent.content;
      const storedAttachments = Array.isArray(msg.attachments)
        ? msg.attachments.filter((attachment) => attachment && typeof attachment.name === 'string')
        : undefined;
      const userAttachments = mergeUserAttachments(
        storedAttachments || [],
        parsedUserContent.attachments,
      );

      if (msg.role === 'user') {
        const userImages = Array.isArray(msg.images)
          ? msg.images
              .filter((d) => typeof d === 'string' && d.length > 0)
              .map((d) => ({ data: d, name: '' }))
          : undefined;
        if (!content.trim() && userAttachments.length === 0 && (!userImages || userImages.length === 0)) return null;
        return {
          id: msg.id,
          entryId: msg.entryId,
          type: 'user',
          content,
          timestamp: msg.timestamp,
          ...turnIdentity,
          ...(msg.forkUnsupportedContent ? {
            forkUnsupportedContent: true,
            forkUnsupportedReason: msg.forkUnsupportedReason,
          } : {}),
          ...(userImages && userImages.length > 0 ? { images: userImages } : {}),
          ...(userAttachments.length > 0 ? { attachments: userAttachments } : {}),
        };
      } else {
        const text = normalizeAssistantText(content);
        if (!text.trim() && !options.preserveEmptyAssistantShell) return null;
        return {
          id: msg.id,
          entryId: msg.entryId,
          type: 'assistant',
          ...(msg.model ? { model: msg.model } : {}),
          content: text,
          timestamp: msg.timestamp,
          ...turnIdentity,
        };
      }
    }

    case 'file_artifacts':
      if (Array.isArray(msg.artifacts) && msg.artifacts.length > 0) {
        return {
          id: msg.id,
          entryId: msg.entryId,
          type: 'assistant',
          ...(msg.model ? { model: msg.model } : {}),
          content: '',
          artifacts: msg.artifacts,
          timestamp: msg.timestamp,
          ...turnIdentity,
        };
      }
      return null;

    case 'tool_use': {
      const tr = msg.toolResult || (msg.toolId ? toolResultMap.get(msg.toolId) : null);
      const normalizedToolName = String(msg.toolName || '').toLowerCase();
      const isSubagentContainer = normalizedToolName === 'task' || normalizedToolName === 'agent';

      const childTools: SubagentChildTool[] = [];
      if (isSubagentContainer && msg.subagentTools && Array.isArray(msg.subagentTools)) {
        for (const tool of msg.subagentTools as any[]) {
          childTools.push({
            toolId: tool.toolId,
            toolName: tool.toolName,
            toolInput: tool.toolInput,
            toolResult: tool.toolResult || null,
            timestamp: new Date(tool.timestamp || Date.now()),
          });
        }
      }

      const toolResultImages = tr && Array.isArray((tr as any).toolResultImages)
        ? ((tr as any).toolResultImages as Array<{ data?: unknown; mimeType?: unknown; name?: unknown }>)
            .filter((image) => image && typeof image.data === 'string' && image.data.length > 0)
            .map((image) => ({
              data: image.data as string,
              name: typeof image.name === 'string' ? image.name : '',
              ...(typeof image.mimeType === 'string' ? { mimeType: image.mimeType } : {}),
            }))
        : undefined;
      const toolResult = tr
        ? {
            content: typeof tr.content === 'string' ? tr.content : JSON.stringify(tr.content),
            isError: Boolean(tr.isError),
            toolUseResult: tr.toolUseResult,
            errorCode: (tr as any).errorCode,
            resultPath: (tr as any).resultPath,
            ...(toolResultImages && toolResultImages.length > 0 ? { images: toolResultImages } : {}),
            ...((tr as any).planFilePath ? {
                planFilePath: (tr as any).planFilePath,
                planTitle: (tr as any).planTitle,
                planSummary: (tr as any).planSummary,
            } : {}),
          }
        : null;

      const subagentLink = isSubagentContainer && msg.toolId
        ? subagentLinks?.get(msg.toolId)
        : undefined;
      const msgSubagentId = msg.subagentId;

      return {
        id: msg.id,
        type: 'assistant',
        content: '',
        timestamp: msg.timestamp,
        ...turnIdentity,
        isToolUse: true,
        toolName: msg.toolName,
        sessionId: msg.sessionId,

        toolInput: typeof msg.toolInput === 'string' ? msg.toolInput : JSON.stringify(msg.toolInput ?? '', null, 2),
        toolId: msg.toolId,
        toolResult,
        isSubagentContainer,
        subagentId: subagentLink?.subagentId || msgSubagentId,
        subagentState: isSubagentContainer
          ? {
              childTools,
              currentToolIndex: childTools.length > 0 ? childTools.length - 1 : -1,
              isComplete: msg.workerState ? msg.workerState === "completed" : Boolean(toolResult),
              isFailed: msg.workerState === "failed" || Boolean(toolResult?.isError),
            }
          : undefined,
      };
    }

    case 'thinking': {
      const thinkingContent = msg.content?.trim()
        ? msg.content
        : msg.reasoningContent || '';
      const isStreaming = msg.timeline ? msg.streamState === 'open' : msg.id.startsWith('__streaming_thinking_') || msg.id.startsWith('__subagent_thinking_');
      if (thinkingContent.trim()) {
        return {
          id: msg.id,
          type: 'assistant',
          ...(msg.model ? { model: msg.model } : {}),
          content: thinkingContent,
          timestamp: msg.timestamp,
          ...turnIdentity,
          isThinking: true,
          isStreaming,
          startedAt: msg.timeline?.startedAt ?? msg.startedAt ?? (isStreaming ? msg.timestamp : undefined),
          durationMs: msg.timeline?.durationMs ?? msg.durationMs,
        };
      }
      return null;
    }

    case 'error':
      return {
        id: msg.id,
        type: 'error',
        content: msg.content || 'Unknown error',
        timestamp: msg.timestamp,
        ...(msg.userHint ? { userHint: msg.userHint } : {}),
        ...(msg.contentI18n ? { contentI18n: msg.contentI18n } : {}),
        ...(msg.userHintI18n ? { userHintI18n: msg.userHintI18n } : {}),
      };

    case 'interactive_prompt':
      return {
        id: msg.id,
        type: 'assistant',
        content: msg.content || '',
        timestamp: msg.timestamp,
        isInteractivePrompt: true,
      };

    case 'task_notification':
      return {
        id: msg.id,
        type: 'assistant',
        content: msg.summary || 'Background task update',
        timestamp: msg.timestamp,
        isTaskNotification: true,
        taskStatus: msg.status || 'completed',
        taskId: msg.taskId || '',
        outputFile: msg.outputFile || '',
        taskResult: msg.taskResult || '',
      };

    case 'interrupted':
      return {
        id: msg.id,
        ...turnIdentity,
        type: 'system',
        content: msg.content || '[Request interrupted by user]',
        timestamp: msg.timestamp,
        isInterruptedNotice: true,
      };

    case 'compact_boundary':
      return {
        id: msg.id,
        type: 'system',
        content: 'Context compacted',
        timestamp: msg.timestamp,
        ...turnIdentity,
        isCompactBoundary: true,
        compactionId: msg.compactionId,
        compactState: normalizeCompactionMessage(msg).compactState,
        renderKey: msg.compactionId ? `compact:${msg.sessionId}:${msg.turnId || msg.runId}:${msg.compactionId}` : msg.renderKey,
        compactTrigger: msg.trigger,
        preTokens: msg.preTokens,
        postTokens: msg.postTokens,
        messagesSummarized: msg.messagesSummarized,
        compactLevel: msg.compactLevel,
        compactStage: msg.compactStage,
        compactStageLabel: msg.compactStageLabel,
      };

    case 'agent_activity':
      return {
        id: msg.id,
        type: 'system',
        content: msg.title || '',
        timestamp: msg.timestamp,
        isAgentActivity: true,
        runId: msg.runId,
        parentRunId: msg.parentRunId,
        activityId: msg.activityId,
        subagentId: msg.subagentId,
        fileInputProgress: msg.fileInputProgress,
        phase: msg.phase,
        state: msg.state,
        title: msg.title,
        detail: msg.detail,
        toolName: msg.toolName,
        toolId: msg.toolId,
        startedAt: msg.startedAt,
        endedAt: msg.endedAt,
        durationMs: msg.durationMs,
        severity: msg.severity,
      };

    case 'agent_activity_summary':
      return {
        id: msg.id,
        type: 'system',
        content: msg.title || 'Process summary',
        timestamp: msg.timestamp,
        isAgentActivitySummary: true,
        runId: msg.runId,
        startedAt: msg.startedAt,
        endedAt: msg.endedAt,
        durationMs: msg.durationMs,
        state: msg.status,
        toolCallCount: msg.toolCallCount,
        toolErrorCount: msg.toolErrorCount,
        ragSearchCount: msg.ragSearchCount,
        webFetchCount: msg.webFetchCount,
        editedFileCount: msg.editedFileCount,
        exploredFileCount: msg.exploredFileCount,
        commandCount: msg.commandCount,
        subagentCount: msg.subagentCount,
        compactCount: msg.compactCount,
        thinkingCount: msg.thinkingCount,
        otherToolCount: msg.otherToolCount,
        keySteps: msg.keySteps,
      };

    case 'stream_delta':
      if (msg.content) {
        return {
          id: msg.id,
          type: 'assistant',
          ...(msg.model ? { model: msg.model } : {}),
          content: msg.content,
          timestamp: msg.timestamp,
          ...turnIdentity,
          isStreaming: msg.timeline ? msg.streamState === 'open' : true,
        };
      }
      return null;

    case 'agent_notice':
      return {
        id: msg.id,
        ...turnIdentity,
        type: 'system',
        content: msg.content,
        contentI18n: msg.contentI18n,
        timestamp: msg.timestamp,
        isAgentNotice: true,
      };

    case 'status':
    case 'complete': {
      const timing = msg.turnTiming;
      // History may stamp execution bounds on an otherwise invisible status
      // before the accepted user input. Retain those bounds as a turn summary.
      if (msg.kind === 'status' && !timing) return null;
      const reason = String(msg.finishReason || timing?.finishReason || 'completed');
      const interrupted = reason.startsWith('aborted') ? {
        id: msg.id, ...turnIdentity, type: 'system' as const, content: '', timestamp: msg.timestamp, isInterruptedNotice: true,
      } : null;
      // A user stop is meaningful even when the run ended before timing was
      // recorded. Do not discard it with non-renderable completion frames.
      if (!timing) return interrupted;
      const durationMs = Date.parse(timing.completedAt) - Date.parse(timing.startedAt);
      if (!Number.isFinite(durationMs) || durationMs < 0) return interrupted;
      const { turnTiming: _timing, ...summaryIdentity } = turnIdentity;
      return { id: msg.id, ...summaryIdentity, type: 'system', content: '', timestamp: timing.completedAt,
        isAgentActivitySummary: true, startedAt: timing.startedAt, endedAt: timing.completedAt, durationMs,
        state: reason === 'completed' ? 'completed' : reason.startsWith('aborted') ? 'cancelled' : 'failed' };
    }
    case 'stream_end':
    case 'permission_request':
    case 'permission_cancelled':
    case 'session_created':
    case 'tool_result':
      return null;

    default:
      return null;
  }
}

function convertNormalizedMessages(
  messages: NormalizedMessage[],
  subagentLinks?: Map<string, { subagentId: string; subagentType: string }>,
): ChatMessage[] {
  const converted: ChatMessage[] = [];
  const collaborations = new Map<string, { row: ChatMessage; revisions: Map<string, number> }>();

  // First pass: collect tool results as ordered queues per toolId so that
  // cross-turn reuse of the same toolId (call_0, call_1, …) pairs correctly.
  const toolResultQueues = new Map<string, NormalizedMessage[]>();
  for (const msg of messages) {
    if (msg.kind === 'tool_result' && msg.toolId) {
      const queue = toolResultQueues.get(msg.toolId);
      if (queue) queue.push(msg);
      else toolResultQueues.set(msg.toolId, [msg]);
    }
  }
  const toolResultMap = new Map<string, NormalizedMessage>();

  for (let index = 0; index < messages.length; index += 1) {
    const msg = messages[index];
    if (msg.kind === 'collaboration') {
      const turn = msg.turnId || msg.runId;
      const frame = msg.collaboration;
      if (!turn || !frame) continue;
      let group = collaborations.get(turn);
      if (!group) {
        const row: ChatMessage = { id: `collaboration:${turn}`, type: 'collaboration', turnId: turn,
          timestamp: msg.timestamp, collaboration: { coordinator: frame.coordinator, withheld: 0, tasks: [] } };
        group = { row, revisions: new Map() };
        collaborations.set(turn, group);
        converted.push(row);
      }
      if (frame.workflow) group.row.collaboration!.workflow = true;
      group.row.collaboration!.withheld = Math.max(group.row.collaboration!.withheld, frame.withheld ?? 0);
      const task = frame.task;
      if (task && frame.revision > (group.revisions.get(task.id) ?? -1)) {
        group.revisions.set(task.id, frame.revision);
        const tasks = group.row.collaboration!.tasks;
        const index = tasks.findIndex(existing => existing.id === task.id);
        if (index < 0) {
          tasks.push(task);
          if (group.row.collaboration!.workflow) converted.push({
            id: 'worker:' + turn + ':' + task.id, type: 'delegation', turnId: turn,
            timestamp: msg.timestamp, delegatedWorkers: [task],
          });
        }
        else tasks[index] = task;
      }
      continue;
    }
    // tool_use messages depend on toolResultMap + subagentLinks (external state) so skip cache
    if (msg.kind === 'tool_use') {
      if (msg.toolId && !msg.toolResult) {
        const queue = toolResultQueues.get(msg.toolId);
        const next = queue?.shift();
        if (next) toolResultMap.set(msg.toolId, next);
        else toolResultMap.delete(msg.toolId);
      }
      const result = convertSingleMessage(msg, toolResultMap, subagentLinks);
      if (result) converted.push(result);
      continue;
    }

    const preserveEmptyAssistantShell = shouldPreserveEmptyAssistantShell(messages, index);
    const skipCache = isEmptyAssistantTextMessage(msg);

    // All other message types: use WeakMap cache for stable references
    if (!skipCache && msgConversionCache.has(msg)) {
      const cached = msgConversionCache.get(msg);
      if (cached) converted.push(cached);
      continue;
    }

    const result = convertSingleMessage(msg, toolResultMap, undefined, { preserveEmptyAssistantShell });
    if (!skipCache) {
      msgConversionCache.set(msg, result);
    }
    if (result) converted.push(result);
  }

  const isArtifactAnchor = (message: ChatMessage) => (
    message.type === 'assistant'
    && !message.isToolUse
    && !message.isThinking
    && !message.isAgentActivity
    && !message.isAgentActivitySummary
    && !message.isSubagentContainer
    && !message.isTaskNotification
    && typeof message.content === 'string'
    && message.content.trim().length > 0
  );
  const turnKey = (message: ChatMessage) => message.turnId || message.runId || null;

  // Resolve artifact ownership in two passes. Realtime delivery can put the
  // artifact frame before the final prose frame, while history puts it after;
  // anchoring by adjacency therefore produces different UIs until refresh.
  // The last assistant prose in the same turn is the deterministic turn footer.
  const finalAssistantByTurn = new Map<string, number>();
  converted.forEach((message, index) => {
    const key = turnKey(message);
    if (key && isArtifactAnchor(message)) {
      finalAssistantByTurn.set(key, index);
    }
  });

  const artifactsByAnchor = new Map<number, NonNullable<ChatMessage['artifacts']>>();
  const anchoredArtifactIndexes = new Set<number>();
  converted.forEach((message, messageIndex) => {
    if (!Array.isArray(message.artifacts) || message.artifacts.length === 0) return;

    const key = turnKey(message);
    let anchorIndex = key ? (finalAssistantByTurn.get(key) ?? -1) : -1;

    // Legacy transcripts may not have turn identity. Keep the old nearest-
    // preceding behavior as a compatibility fallback, bounded by the user turn.
    if (anchorIndex < 0 && !key) {
      for (let index = messageIndex - 1; index >= 0; index -= 1) {
        const candidate = converted[index];
        if (candidate.type === 'user') break;
        if (isArtifactAnchor(candidate)) {
          anchorIndex = index;
          break;
        }
      }
    }

    if (anchorIndex < 0 || anchorIndex === messageIndex) return;
    anchoredArtifactIndexes.add(messageIndex);
    artifactsByAnchor.set(anchorIndex, [
      ...(artifactsByAnchor.get(anchorIndex) ?? []),
      ...message.artifacts,
    ]);
  });

  return projectWorkflowTimeline(converted.flatMap((message, index) => {
    if (anchoredArtifactIndexes.has(index)) return [];
    const attachedArtifacts = artifactsByAnchor.get(index);
    if (!attachedArtifacts) return [message];
    return [{
      ...message,
      artifacts: [...(message.artifacts ?? []), ...attachedArtifacts],
    }];
  }));
}

/**
 * Convert NormalizedMessage[] from the session store into ChatMessage[]
 * that the existing UI components expect.
 */
export function normalizedToChatMessages(
  messages: NormalizedMessage[],
  subagentLinks?: Map<string, { subagentId: string; subagentType: string }>,
): ChatMessage[] {
  return convertNormalizedMessages(messages, subagentLinks);
}
