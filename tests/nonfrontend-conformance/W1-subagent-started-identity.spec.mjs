import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.env.W1_RUNTIME_ROOT;
const load=file=>import(pathToFileURL(join(root,'dist/src/session',file)));
const {JsonlTranscriptWriter}=await load('transcript/JsonlTranscriptWriter.js');
const {InMemoryTranscriptWriter}=await load('transcript/InMemoryTranscriptWriter.js');
const {readTranscript}=await load('transcript/TranscriptReader.js');
const {JsonlSessionEventStore}=await load('events/JsonlSessionEventStore.js');
const args=(subagentId,toolCallId)=>({subagentId,subagentType:'explore',prompt:'original directive',
  transcriptRelativePath:`subagents/${subagentId}.jsonl`,subagentSessionId:'child-session-'+subagentId,
  ...(toolCallId!==undefined?{toolCallId}:{})});

test('JSONL subagent starts cold-read exact supplied tool IDs without matching launch order or creating missing IDs',async t=>{
  const directory=await mkdtemp(join(process.env.TMPDIR,'W1-subagent-identity-'));t.after(()=>rm(directory,{recursive:true,force:true}));
  const path=join(directory,'parent.jsonl');const writer=new JsonlTranscriptWriter({path});t.after(()=>writer.close());
  const supplied=[args('second-child','call-second-original'),args('legacy-child'),args('first-child','call-first-original')];
  for(const start of supplied)await writer.recordSubagentStarted('parent','same-turn',start);
  await writer.close();
  const before=await readFile(path,'utf8');const raw=before.trim().split('\n').map(JSON.parse);
  const cold=await readTranscript(path);assert.deepEqual(cold.diagnostics,[]);
  assert.deepEqual(cold.entries.map(entry=>entry.toolCallId),['call-second-original',undefined,'call-first-original']);
  assert.deepEqual(cold.entries.map(entry=>entry.subagentId),supplied.map(start=>start.subagentId));
  assert.equal(Object.hasOwn(cold.entries[1],'toolCallId'),false);
  assert.deepEqual(raw.map(entry=>entry.toolCallId),cold.entries.map(entry=>entry.toolCallId));
  const reader=new JsonlSessionEventStore({path});t.after(()=>reader.close());
  assert.deepEqual((await reader.read()).entries,cold.entries);
  assert.equal(await readFile(path,'utf8'),before);
  for(let index=0;index<3;index++){
    const entry=cold.entries[index];assert.equal(entry.sessionId,'parent');assert.equal(entry.turnId,'same-turn');
    assert.equal(entry.sequence,index+1);assert.equal(entry.transcriptRelativePath,supplied[index].transcriptRelativePath);
    assert.equal(entry.subagentSessionId,supplied[index].subagentSessionId);assert.equal(entry.promptPreview,supplied[index].prompt);
  }
});

test('memory subagent starts preserve exact optional tool identity and omission using original event store',async()=>{
  const writer=new InMemoryTranscriptWriter();
  await writer.recordSubagentStarted('parent','t',args('b','original-b'));
  await writer.recordSubagentStarted('parent','t',args('missing'));
  await writer.recordSubagentStarted('parent','t',args('a','original-a'));
  assert.deepEqual(writer.entries.map(entry=>entry.toolCallId),['original-b',undefined,'original-a']);
  assert.equal(Object.hasOwn(writer.entries[1],'toolCallId'),false);
  assert.deepEqual(writer.entries.map(entry=>entry.subagentId),['b','missing','a']);
  assert.deepEqual(writer.entries.map(entry=>entry.sequence),[1,2,3]);
});

test('legacy subagent starts without tool identity remain byte-unchanged across cold read and new identity append',async t=>{
  const directory=await mkdtemp(join(process.env.TMPDIR,'W1-subagent-legacy-'));t.after(()=>rm(directory,{recursive:true,force:true}));
  for(const version of [undefined,0,1]){
    const path=join(directory,`legacy-${version}.jsonl`);
    const legacy={type:'subagent_started',sessionId:'parent',turnId:'old-turn',sequence:1,entryId:'legacy-entry',
      createdAt:'2026-10-23T00:00:00Z',subagentId:'old-child',subagentType:'explore',promptPreview:'old',promptTruncated:false,
      transcriptRelativePath:'old-child.jsonl',...(version!==undefined?{transcriptFormatVersion:version}:{})};
    const bytes=JSON.stringify(legacy)+'\n';await writeFile(path,bytes);
    const read=await readTranscript(path);assert.deepEqual(read.diagnostics,[]);assert.equal(read.entries.length,1);
    assert.equal(Object.hasOwn(read.entries[0],'toolCallId'),false);assert.equal(await readFile(path,'utf8'),bytes);
    const writer=new JsonlTranscriptWriter({path});
    writer.restoreState(read.entries.at(-1).sequence,read.entries.at(-1).entryId);
    try{await writer.recordSubagentStarted('parent','new-turn',args('new-child','original-new-call'));}finally{await writer.close();}
    const combined=await readTranscript(path);assert.deepEqual(combined.diagnostics,[]);
    assert.equal(Object.hasOwn(combined.entries[0],'toolCallId'),false);assert.equal(combined.entries[1].toolCallId,'original-new-call');
    assert.equal(combined.entries[1].sequence,2);assert.ok((await readFile(path,'utf8')).startsWith(bytes));
  }
});
