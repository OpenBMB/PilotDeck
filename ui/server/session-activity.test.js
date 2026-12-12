import { describe, expect, it } from 'vitest';
import { backgroundChatWriter, createSessionActivityRegistry } from './session-activity.js';
const started = (runId = 'r1') => ({sessionId:'s1',runId,kind:'status',text:'started'});
const complete = (runId = 'r1', finishReason = 'completed') => ({sessionId:'s1',runId,kind:'complete',finishReason,success:true});
describe('sidebar activity notifications', () => {
  it('projects only live, deduplicated phases and numeric plan counts for the current run', () => {
    const store = createSessionActivityRegistry();
    const receive = data => store.receive('owner', { ...started(), ...data });
    const initial = receive({}).progress;
    expect(initial).toEqual({ phase: 'starting', startedAt: expect.any(Number), updatedAt: expect.any(Number) });
    const search = { kind: 'tool_use', toolName: 'web_search', toolInput: { query: 'private' } };
    expect(receive(search).progress).toMatchObject({ phase: 'searching', startedAt: initial.startedAt });
    expect(receive(search)).toBeNull();
    expect(receive({ kind: 'thinking', content: 'private' })).toBeNull();
    expect(receive({ kind: 'tool_use', toolName: 'Edit', sessionId: 's1::sub::abc' })).toBeNull();
    expect(receive({ kind: 'tool_use', toolName: 'Read', isSubagentDetail: true })).toBeNull();
    const result = { kind: 'tool_result', checklist: { done: 1, total: 3, title: 'private' } };
    expect(receive(result).progress.checklist).toEqual({ done: 1, total: 3 });
    expect(receive({ ...result, checklist: { done: 4, total: 3 } })).toBeNull();
    expect(receive({ ...result, isError: true, checklist: null })).toBeNull();
    expect(receive({ kind: 'tool_use', toolName: 'Bash', toolInput: { command: 'private' } }).progress)
      .toMatchObject({ phase: 'executing', checklist: { done: 1, total: 3 }, startedAt: initial.startedAt });
    expect(JSON.stringify(store.snapshot('owner'))).not.toContain('private');
    expect(store.snapshot('other')).toEqual([]);
    expect(receive({ ...result, checklist: null }).progress.checklist).toBeUndefined();
    expect(receive(started('r2')).progress.phase).toBe('starting');
    expect(receive(search)).toBeNull();
    expect(receive(complete('r2')).progress).toBeUndefined();
    expect(receive({ ...search, runId: 'r2' })).toBeNull();
  });
  it('tracks sends and completion once, omits content, and scopes snapshots by user', () => {
    const store = createSessionActivityRegistry();
    expect(store.receive('alice', {type:'input-queue-state',sessionId:'s1',items:[{id:'r1',status:'submitting'}]})).toMatchObject({processing:true});
    expect(store.receive('alice', started())).toBeNull();
    expect(store.receive('alice', {sessionId:'s1',runId:'r1',kind:'stream_delta',content:'private'})).toBeNull();
    expect(store.receive('alice', complete())).toMatchObject({processing:false,completedRunId:'r1'});
    expect(store.receive('alice', complete())).toBeNull();
    expect(store.receive('alice', started())).toBeNull();
    expect(store.snapshot('bob')).toEqual([]);
    expect(JSON.stringify(store.snapshot('alice'))).not.toContain('private');
    expect(store.receive('alice', started('r2'))).toMatchObject({processing:true});
    expect(store.receive('alice', complete('r1'))).toBeNull();
  });
  it('stop/error clears the spinner without creating a completed reply', () => {
    for (const terminal of [complete('r1','aborted'),{...started(),kind:'error'}, {...started(),kind:'interrupted'}]) {
      const store = createSessionActivityRegistry();
      store.receive(null, started());
      expect(store.receive(null, terminal)).toMatchObject({processing:false});
      expect(store.snapshot(null)[0].completedRunId).toBeUndefined();
    }
  });
  it('keeps queued-only messages from looking like executing work and clears failed sends', () => {
    const store = createSessionActivityRegistry();
    expect(store.receive(null,{type:'input-queue-state',sessionId:'s1',items:[{id:'r1',status:'queued'}]})).toBeNull();
    store.receive(null,started());
    expect(store.receive(null,{...started(),kind:'error',terminal:false})).toBeNull();
    expect(store.receive(null,{type:'input-queue-state',sessionId:'s1',items:[{id:'r1',status:'failed'}]})).toMatchObject({processing:false});
  });
});

it('keeps background chat frames out of the foreground composer and publishes activity to the owner', () => {
  const seen = [], watched = [], activity = createSessionActivityRegistry();
  const writer = backgroundChatWriter('test', { send: frame => seen.push(frame) },
    (frame, owner) => activity.receive(owner, frame), (id, frame, owner) => watched.push([id, frame.kind, owner]));
  writer.send({ sessionId: 's1', kind: 'session_created', newSessionId: 's1' });
  writer.send(started());
  writer.send({ sessionId: 's1', kind: 'stream_delta', content: 'private' });
  const receipt = { sessionId: 's1', type: 'model-selection-saved' };
  writer.send(receipt);
  expect(seen).toEqual([receipt]);
  expect(watched).toEqual(['session_created', 'status', 'stream_delta'].map(kind => ['s1', kind, 'test']));
  expect(activity.snapshot('test')[0]).toMatchObject({ sessionId: 's1', processing: true });
  expect(activity.snapshot('other')).toEqual([]);
});
