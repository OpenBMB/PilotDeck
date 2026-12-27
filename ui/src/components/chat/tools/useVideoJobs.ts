import { useEffect, useMemo, useState } from 'react';
import { authenticatedFetch } from '../../../utils/api';
import type { ChatMessage } from '../types/types';
import { videoAttachment, type VideoJobView } from './videoPresentation';

function jobSession(message: ChatMessage): string | undefined {
  if (typeof message.sessionId !== 'string' || !message.sessionId) return;
  // Live child frames use their parent's transport session plus subagentId;
  // history may already use the display scope or the actual child session.
  const suffix = message.subagentId ? `::sub::${message.subagentId}` : '';
  return suffix && !message.sessionId.endsWith(suffix) ? message.sessionId + suffix : message.sessionId;
}

type Call = { session: string; call: string; turn: string; settled: boolean };
const keyOf = ({ session, call, turn }: Call) => JSON.stringify([session, call, turn]);

function pendingCall(message: ChatMessage): Call | undefined {
  if (message.toolName !== 'generate_video' || !message.toolId || videoAttachment(message)) return;
  const session = jobSession(message);
  if (!session) return;
  return { session, call: message.toolId, turn: message.turnId || message.runId || '', settled: Boolean(message.toolResult) };
}

/** Poll the host's durable record, never the provider or a model. This remains
 * mounted when execution traces are collapsed or the original turn has ended. */
export function useVideoJobs(messages: ChatMessage[]) {
  const [jobs, setJobs] = useState<Record<string, VideoJobView>>({});
  // Streaming unrelated messages must not abort a pending request or restart its timer.
  const scope = useMemo(() => {
    const calls: Call[] = [];
    for (const message of messages) {
      const call = pendingCall(message);
      if (call) calls.push(call);
    }
    return calls.length ? JSON.stringify(calls) : '';
  }, [messages]);

  useEffect(() => {
    const calls: Call[] = scope ? JSON.parse(scope) : [];
    const pending = new Map(calls.map(call => [keyOf(call), call]));
    const activeKeys = new Set(pending.keys());
    setJobs(previous => {
      const keys = Object.keys(previous);
      if (keys.every(key => activeKeys.has(key))) return previous;
      return Object.fromEntries(keys.filter(key => activeKeys.has(key)).map(key => [key, previous[key]]));
    });
    if (!pending.size) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      await Promise.all(Array.from(pending, async ([key, { session, call, turn, settled }]) => {
        const query = turn && !session.includes('::sub::') ? `?turnId=${encodeURIComponent(turn)}` : '';
        try {
          const response = await authenticatedFetch(
            `/api/video-generation/jobs/${encodeURIComponent(session)}/call/${encodeURIComponent(call)}${query}`,
            { signal: controller.signal, suppressServerErrorToast: true },
          );
          if (!response.ok) {
            if (response.status === 404 && settled) pending.delete(key);
            return;
          }
          const job: VideoJobView = await response.json();
          if (controller.signal.aborted) return;
          if (['completed', 'failed', 'cancelled'].includes(job.state)) pending.delete(key);
          setJobs(old => JSON.stringify(old[key]) === JSON.stringify(job) ? old : { ...old, [key]: job });
        } catch { /* The next local poll also recovers a restarted Web host. */ }
      }));
      if (!controller.signal.aborted && pending.size) timer = setTimeout(poll, 2500);
    };
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [scope]);

  return useMemo(() => {
    if (!scope || !Object.keys(jobs).length) return messages;
    return messages.map(message => {
      const call = pendingCall(message);
      const job = call && jobs[keyOf(call)];
      if (!job) return message;
      return { ...message, videoJob: job, ...(job.video ? { toolResult: {
        ...message.toolResult, content: `Video recovered. video_id: ${job.video.videoId}.`, isError: false, toolUseResult: { videoGeneration: job.video },
      } } : {}) };
    });
  }, [messages, scope, jobs]);
}
