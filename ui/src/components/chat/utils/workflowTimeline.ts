import type { CollaborationTaskView } from '../../../../../src/agent/collaboration/presentation';
import type { ChatMessage } from '../types/types';

const turnKey = (m: ChatMessage) => m.turnId || m.runId;

function returnedWorker(message: ChatMessage): string | undefined {
  const content = message.toolResult?.content;
  if (typeof content !== 'string') return;
  try { return JSON.parse(content)?.id; } catch { return; }
}

/** Put status snapshots at the originating invocation, even when they arrive after later prose. */
export function projectWorkflowTimeline(messages: ChatMessage[]): ChatMessage[] {
  const headers = messages.filter(m => m.collaboration?.workflow);
  const turns = new Map(headers.map(m => [turnKey(m), m.collaboration!]));
  const pendingHeaders = new Map(headers.map(m => [turnKey(m), m]));
  if (!turns.size) return messages;
  const userTurns = new Set(messages.filter(m => m.type === 'user').map(turnKey));
  const callsByTurn = new Map<string, ChatMessage[]>();
  for (const m of messages) {
    const turn = turnKey(m);
    if (!turn || !turns.has(turn) || !m.isSubagentContainer || m.toolResult?.isError) continue;
    const calls = callsByTurn.get(turn) ?? [];
    calls.push(m);
    callsByTurn.set(turn, calls);
  }

  const assigned = new Map<ChatMessage, CollaborationTaskView[]>();
  const anchored = new Set<CollaborationTaskView>();
  for (const [turn, calls] of callsByTurn) {
    const tasks = turns.get(turn)!.tasks;
    const byCall = new Map(calls.filter(m => m.toolId).map(m => [m.toolId, m]));
    const byWorker = new Map<string, ChatMessage>();
    for (const call of calls) {
      if (call.subagentId) byWorker.set(call.subagentId, call);
      const id = returnedWorker(call);
      if (id) byWorker.set(id, call);
    }
    for (const task of tasks) {
      let call = (task.dispatchCallId && byCall.get(task.dispatchCallId)) || byWorker.get(task.id);
      // Older sessions do not carry dispatchCallId. Automatic phases belong to
      // their predecessor's assignment. A directly delegated task may also have
      // prerequisite workers, so never inherit its anchor from those parents.
      if (!call && !task.explicitHandoff && (task.phase === 'execute' || task.phase === 'integrate' ||
        (task.phase === 'prepare' && tasks.some(p => p.phase === 'execute' && task.parents?.includes(p.id))))) {
        call = task.parents?.map(id => byWorker.get(id)).find(Boolean);
      }
      if (!call) continue;
      byWorker.set(task.id, call);
      const workers = assigned.get(call) ?? [];
      workers.push(task);
      assigned.set(call, workers);
      anchored.add(task);
    }
  }
  const out: ChatMessage[] = [];
  let batch: ChatMessage | undefined;
  for (const m of messages) {
    const turn = turnKey(m);
    if (!turn || !turns.has(turn)) { batch = undefined; out.push(m); continue; }
    // History may interleave timeline blocks before non-timeline status records.
    // The coordinator identity belongs immediately after the user who started the turn.
    if (m.type === 'user') {
      batch = undefined;
      out.push(m);
      const header = pendingHeaders.get(turn);
      if (header) { out.push(header); pendingHeaders.delete(turn); }
      continue;
    }
    const header = pendingHeaders.get(turn);
    if (header && !userTurns.has(turn)) { out.push(header); pendingHeaders.delete(turn); }
    if (m.collaboration?.workflow) continue;
    let workers = assigned.get(m);
    if (m.delegatedWorkers) {
      const latest = turns.get(turn)!.tasks.find(t => t.id === m.delegatedWorkers![0].id);
      if (!latest || anchored.has(latest)) continue;
      workers = [latest]; // Partial histories and recovered assignments can have no parent tool call.
    }
    if (workers) {
      if (batch && turnKey(batch) === turn) batch.delegatedWorkers!.push(...workers);
      else {
        batch = { id: 'delegation:' + turn + ':' + (m.toolId || workers[0].id), type: 'delegation', turnId: turn,
          timestamp: m.timestamp, workflowTurn: true, delegatedWorkers: [...workers] };
        out.push(batch);
      }
      continue;
    }
    if (m.isAgentActivity || m.isAgentActivitySummary || (m.type === 'assistant' && !m.content?.trim()
        && !m.isThinking && !m.isToolUse && !m.artifacts?.length && !m.isInteractivePrompt && !m.isTaskNotification)) {
      out.push(m); continue;
    }
    batch = undefined;
    if (m.isToolUse && !m.toolResult?.isError && ['wait_tasks', 'task_status'].includes(m.toolName || '')) continue;
    // A dispatched tool can precede the first durable worker frame. Errors still use the normal tool UI.
    if (m.isSubagentContainer && (!m.toolResult || returnedWorker(m)) && !m.toolResult?.isError && !m.subagentState?.isFailed) {
      out.push({id: 'delegation:' + turn + ':' + (m.toolId || m.id), type: 'delegation', turnId: turn,
        timestamp: m.timestamp, workflowTurn: true, delegatedWorkers: []});
      continue;
    }
    out.push(m.type === 'assistant' && !m.isToolUse ? {...m, workflowTurn: true} : m);
  }
  return out;
}
