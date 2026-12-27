import { describe, expect, it } from 'vitest';
import type { NormalizedMessage } from '../../../stores/useSessionStore';
import { normalizedToChatMessages } from './useChatMessages';

const base = { sessionId: 's', provider: 'pilotdeck', timestamp: '2026-09-05T00:00:00Z' } as const;
const call: NormalizedMessage = {
  ...base, id: 'read', kind: 'tool_use', toolId: 'call_0', toolName: 'Read', toolInput: { file_path: 'a.ts' },
};
const result: NormalizedMessage = {
  ...base, id: 'result', kind: 'tool_result', toolId: call.toolId, content: 'first', isError: false,
};

describe('tool message conversion during streaming', () => {
  it('reuses a settled call across text deltas but reflects replacement inputs and late results', () => {
    const [first] = normalizedToChatMessages([call, result]);
    const delta: NormalizedMessage = { ...base, id: 'text', kind: 'stream_delta', content: 'next' };
    expect(normalizedToChatMessages([call, result, delta])[0]).toBe(first);
    const [revised] = normalizedToChatMessages([call, { ...result, content: 'updated', resultPath: 'output.txt' }]);
    expect(revised.toolResult).toMatchObject({ content: 'updated', resultPath: 'output.txt' });
    expect(first.toolResult?.content).toBe('first');
    expect(normalizedToChatMessages([call])[0].toolResult).toBeNull();
    const [edited] = normalizedToChatMessages([{ ...call, toolInput: 'b.ts' }, result]);
    expect(edited.toolInput).toBe('b.ts');
  });

  it('consumes queued results even on cache hits and never pairs inline calls with a later result', () => {
    const inline = { ...call, id: 'inline', toolResult: { content: 'embedded', isError: false } };
    const next = { ...call, id: 'next', turnId: 'next' };
    const second = { ...result, id: 'second', turnId: 'next', content: 'second' };
    const earlier = normalizedToChatMessages([inline, call, result]);
    const rows = normalizedToChatMessages([inline, call, result, next, second]);
    expect(rows.map(row => row.toolResult?.content)).toEqual(['embedded', 'first', 'second']);
    expect(rows[0]).toBe(earlier[0]);
    expect(rows[1]).toBe(earlier[1]);
    expect(normalizedToChatMessages([call, second])[0].toolResult?.content).toBe('second');
  });

  it.each(['Agent', 'Task'])('reflects late %s links when the call and result are unchanged', toolName => {
    const agent = { ...call, toolName };
    const links = new Map<string, { subagentId: string; subagentType: string }>();
    expect(normalizedToChatMessages([agent, result], links)[0].subagentId).toBeUndefined();
    links.set('call_0', { subagentId: 'child', subagentType: 'agent' });
    expect(normalizedToChatMessages([agent, result], links)[0].subagentId).toBe('child');
  });
});
