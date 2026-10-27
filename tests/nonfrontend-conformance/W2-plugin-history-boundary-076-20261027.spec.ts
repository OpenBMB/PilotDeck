import assert from 'node:assert/strict';
import test from 'node:test';
import { InMemoryTranscriptWriter } from '../../src/session/transcript/InMemoryTranscriptWriter.js';
import { commitTranscript } from '../../src/agent/runtime/context/CommitReceipt.js';
import { commitLoopPluginStateHistory, readLoopPluginStateHistory, retargetLoopPluginStateHistoryEntry } from '../../src/session/plugins/LoopPluginStateHistory.js';
import { createSessionEntitySource } from '../../src/session/events/SessionEntitySource.js';
import type { AgentTurnResult } from '../../src/agent/protocol/result.js';
import type { AgentTranscriptEntry } from '../../src/session/transcript/TranscriptEntry.js';

async function fixture() {
  const writer = new InMemoryTranscriptWriter();
  const result: AgentTurnResult = { type: 'success', sessionId: 's', turnId: 't', startedAt: new Date(0).toISOString(), completedAt: new Date(0).toISOString(), stopReason: 'completed', usage: {}, permissionDenials: [], turns: 1 };
  const event = { type: 'turn_result' as const, result };
  await commitTranscript(writer,'t:result',result,()=>writer.recordTurnResult('s','t',result),{sessionId:'s',turnId:'t',expectedEntries:[event]});
  const entry = writer.entries[0];
  return { writer, anchor: { entryId: entry.entryId!, sequence: entry.sequence }, state: { plugin: {version:1,value:{count:3}} }, readHistory: async () => ({ entries: writer.entries, diagnostics: [] }) };
}

test('076 original plugin history owner requires confirmed anchor, reuses receipt and refuses snapshot beyond selected cut', async () => {
  const f=await fixture();
  const input={...f,sessionId:'s',turnId:'t',operationId:'t:plugin-state'};
  await assert.rejects(commitLoopPluginStateHistory({...input,anchor:{...f.anchor,entryId:'forged'}}),/confirmed successful turn anchor/);
  assert.equal(f.writer.entries.length,1);
  const receipt=await commitLoopPluginStateHistory(input);
  const replay=await commitLoopPluginStateHistory(input);
  assert.equal(receipt.receiptId,replay.receiptId);assert.equal(f.writer.entries.length,2);
  assert.deepEqual(readLoopPluginStateHistory(f.writer.entries,'s',f.anchor),{status:'unavailable',reason:'plugin_state_history_unavailable'});
  const saved=f.writer.entries[1],cut={entryId:saved.entryId!,sequence:saved.sequence};
  const read=readLoopPluginStateHistory(f.writer.entries,'s',cut);
  assert.equal(read.status,'restored');if(read.status!=='restored')assert.fail('expected restored');
  (read.snapshot.state.plugin.value as {count:number}).count=999;
  const again=readLoopPluginStateHistory(f.writer.entries,'s',cut);
  assert.equal(again.status,'restored');if(again.status==='restored')assert.deepEqual(again.snapshot.state,f.state);
  const tampered=structuredClone(f.writer.entries);
  const tail=tampered[1];assert.equal(tail.type,'session_metadata');
  if(tail.type==='session_metadata') {
    const snapshot=tail.metadata.loopPluginStateHistory!;
    tail.metadata={...tail.metadata,loopPluginStateHistory:{...snapshot,anchor:{...snapshot.anchor,entryId:'forged'}}};
  }
  assert.equal(readLoopPluginStateHistory(tampered,'s',cut).status,'unavailable');
});

test('076 plugin snapshot query exposes original source receipt with incomplete recovery reason and retargets matching fork identity', async () => {
  const f=await fixture();await commitLoopPluginStateHistory({...f,sessionId:'s',turnId:'t',operationId:'t:plugin-state'});
  const scope={projectId:'p',sessionId:'s'};
  const source=createSessionEntitySource({scope,reader:{read:f.readHistory},durability:'memory'});
  const page=await source.read({scope,entityType:'session.plugin.snapshot',limit:1});
  assert.equal(page.records.length,1);assert.equal(page.completeness,'incomplete');
  assert.ok(page.reasons.includes('persisted_fact_only_business_recovery_not_verified'));
  assert.equal(page.records[0].producerSequence,f.writer.entries[1].sequence);
  assert.equal((page.records[0].data.entityChange as {receiptId:string}).receiptId,f.writer.entries[1].runtimeCommit!.receiptId);
  await assert.rejects(source.read({scope:{...scope,sessionId:'foreign'},entityType:'session.plugin.snapshot',limit:1}),/scope mismatch/);
  const child=f.writer.entries.map((e):AgentTranscriptEntry=>{
    const retargeted=retargetLoopPluginStateHistoryEntry(e,'s','child');
    return retargeted.type==='turn_result'
      ? {...retargeted,sessionId:'child',result:{...retargeted.result,sessionId:'child'}}
      : {...retargeted,sessionId:'child'};
  });
  const tail=child[1];
  const restored=readLoopPluginStateHistory(child,'child',{entryId:tail.entryId!,sequence:tail.sequence});
  assert.equal(restored.status,'restored');
  if(restored.status==='restored'){assert.equal(restored.snapshot.sessionId,'child');assert.deepEqual(restored.snapshot.state,f.state);}
  assert.equal(f.writer.entries[0].sessionId,'s');
});
