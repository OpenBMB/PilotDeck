import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,readFile,writeFile,rm,realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
const root=process.env.W1_RUNTIME_ROOT;
const load=file=>import(pathToFileURL(join(root,'dist/src',file)));
const {RuntimeObservation}=await load('agent/runtime/observation/RuntimeObservation.js');
const {JsonlRuntimeTraceSink,createRuntimeTraceEntitySource}=await load('agent/runtime/observation/TraceStore.js');
const {createEntityQuery}=await load('composition/entityQuery.js');
const {createSessionEntitySource}=await load('session/events/SessionEntitySource.js');
const {JsonlSessionEventStore}=await load('session/events/JsonlSessionEventStore.js');
const {createNodeStdioLspProvider}=await load('lsp/provider/NodeStdioLspProvider.js');
const {LspService}=await load('lsp/runtime/LspService.js');
const {createNodeFsPort}=await load('tool/execution-world/NodeFsPort.js');

test('retained original runtime entities cold-page with unchanged IDs and explicit coverage/loss gaps',async t=>{
  const directory=await mkdtemp(join(process.env.TMPDIR,'W1-retained-runtime-'));t.after(()=>rm(directory,{recursive:true,force:true}));
  const scope={projectId:'project',sessionId:'session',actorId:'actor'};
  const sink=new JsonlRuntimeTraceSink({root:directory},{workspaceId:'w',sessionId:'session',turnId:'turn'},'snapshot');
  const original=[];
  const observation=new RuntimeObservation({...scope,workspaceId:'w',turnId:'turn'},{emit:r=>{original.push(r);sink.emit(r);}});
  for(const type of ['tool.call','permission.decision','interaction.question','execution.world','sandbox.query','mcp.call','lsp.query'])
    observation.record('diagnostic','original.fact',{entityChange:{entity:{type,id:type+'-original',owner:'original-provider',scope:'session'},action:'observed',phase:'result_unknown'}},{...observation.correlation,operationId:type+'-operation'});
  observation.record('lifecycle','producer.ended');await sink.flush();
  const make=()=>createRuntimeTraceEntitySource({scope,workspaceId:'w',config:{root:directory}});
  const source=make();
  const first=await source.read({scope,limit:2});assert.ok(first.nextCursor);
  const sessionScope={projectId:scope.projectId,sessionId:scope.sessionId};
  const sessionPage=await createRuntimeTraceEntitySource({scope:sessionScope,workspaceId:'w',config:{root:directory}}).read({scope:sessionScope,limit:2});
  assert.deepEqual(sessionPage.records,first.records,'authorized session scope includes its actors');
  const otherScope={...scope,actorId:'other'};
  const otherPage=await createRuntimeTraceEntitySource({scope:otherScope,workspaceId:'w',config:{root:directory}}).read({scope:otherScope,limit:2});
  assert.deepEqual(otherPage.records,[]);assert.ok(otherPage.reasons.includes('trace_entity_scope_mismatch'));
  assert.equal(first.completeness,'incomplete');assert.ok(first.reasons.includes('runtime_entity_producer_coverage_unavailable'));
  assert.deepEqual(first.records,original.slice(0,2));
  const second=await make().read({scope,limit:2,cursor:first.nextCursor});
  assert.deepEqual(second.records,original.slice(2,4));
  const before=await readFile(sink.path);
  assert.deepEqual(await make().read({scope,limit:2,cursor:first.nextCursor}),second);
  assert.deepEqual(await readFile(sink.path),before);
  observation.record('diagnostic','later.fact',{entityChange:{entity:{type:'tool.call',id:'later',owner:'original-provider',scope:'session'},action:'observed',phase:'started'}},observation.correlation);
  await sink.flush();
  assert.deepEqual((await make().read({scope,limit:2,cursor:first.nextCursor})).records,second.records,'append does not move the frozen page');
  for(const cursor of ['null','{}',JSON.stringify({...JSON.parse(Buffer.from(first.nextCursor,'base64url')),retained:[]})])
    await assert.rejects(make().read({scope,limit:2,cursor:Buffer.from(cursor).toString('base64url')}));
  await assert.rejects(make().read({scope,limit:3,cursor:first.nextCursor}),/Invalid trace entity cursor/);
  await assert.rejects(source.read({scope:{...scope,projectId:'foreign'},limit:2}),/scope mismatch/);
  let authorized=0;
  const query=createEntityQuery({authorize:async q=>{authorized++;assert.equal(q.projectId,scope.projectId);return scope;},resolve:async()=>[source]});
  const queried=await query({...scope,entityType:'mcp.call',limit:2});
  assert.equal(authorized,1);assert.equal(queried.records[0].eventId,original[5].eventId);
  assert.equal(queried.records[0].data.entityChange.phase,'result_unknown');
  assert.equal(queried.records[0].correlation.operationId,'mcp.call-operation');
  const rows=before.toString().trim().split('\n').map(JSON.parse);
  rows.splice(3,1);await writeFile(sink.path,rows.map(JSON.stringify).join('\n')+'\n');
  const lost=await make().read({scope,limit:2,cursor:first.nextCursor});
  assert.deepEqual(lost.records,[]);assert.ok(lost.reasons.includes('trace_entity_cursor_history_lost'));
  assert.ok(lost.reasons.some(r=>r.startsWith('sequence_gap:')));
});

test('cold permission/question legacy facts retain original operation and terminal status without live approval recovery',async t=>{
  const directory=await mkdtemp(join(process.env.TMPDIR,'W1-cold-decisions-'));t.after(()=>rm(directory,{recursive:true,force:true}));
  const file=join(directory,'history.jsonl');
  const events=[{type:'permission_started',operationId:'permission-original',toolCallId:'tool-original',toolName:'fixture',mode:'default',step:1},
    {type:'permission_failed',operationId:'permission-original',toolCallId:'tool-original',toolName:'fixture',mode:'default',step:1,error:'unknown'},
    {type:'question_started',operationId:'question-original',toolCallId:'question-tool',toolName:'ask',questionCount:1},
    {type:'question_completed',operationId:'question-original',status:'cancelled',questionCount:1}];
  const entries=events.map((event,i)=>({...event,sessionId:'s',turnId:'t',sequence:i+1,entryId:'original-'+i,createdAt:'2026-10-23T00:00:00Z'}));
  const bytes=entries.map(JSON.stringify).join('\n')+'\n';await writeFile(file,bytes);
  const reader=new JsonlSessionEventStore({path:file});t.after(()=>reader.close());
  const scope={projectId:'project',sessionId:'s'};
  const source=createSessionEntitySource({scope,reader,durability:'durable'});
  const permission=await source.read({scope,entityType:'permission.decision',limit:1});
  assert.equal(permission.records[0].correlation.operationId,'permission-original');
  const terminal=await source.read({scope,entityType:'permission.decision',limit:1,cursor:permission.nextCursor});
  assert.equal(terminal.records[0].data.entityChange.phase,'failed');
  const question=await source.read({scope,entityType:'interaction.question',limit:10});
  assert.equal(question.records[1].correlation.logicalCallId,'question-tool');
  assert.equal(await readFile(file,'utf8'),bytes);
  assert.ok(question.reasons.includes('interaction_live_recovery_unavailable'));
  assert.equal(question.records[1].data.entityChange.phase,'result_unknown','cancelled question is not an answered confirmation');
});

test('trace entity producer watermarks freeze earlier-sorting appends and retain original conflict/loss reasons',async t=>{
  const directory=await mkdtemp(join(process.env.TMPDIR,'W1-producer-ranges-'));t.after(()=>rm(directory,{recursive:true,force:true}));
  const scope={projectId:'p',sessionId:'s'};
  const sink=new JsonlRuntimeTraceSink({root:directory},{workspaceId:'w',sessionId:'s',turnId:'t'},'snapshot');
  const records=[];
  const makeObservation=()=>new RuntimeObservation({...scope,workspaceId:'w',turnId:'t'},{emit:record=>{records.push(record);sink.emit(record);}});
  const observations=[makeObservation(),makeObservation()];
  const fact=observation=>observation.record('diagnostic','original',{entityChange:{entity:{type:'tool.call',id:'original',owner:'fixture',scope:'s'},action:'observed',phase:'result_unknown'}});
  for(const observation of observations){fact(observation);fact(observation);}
  if(records[0].producerId.localeCompare(records[2].producerId)>0)observations.reverse();
  await sink.flush();
  const source=()=>createRuntimeTraceEntitySource({scope,workspaceId:'w',config:{root:directory}});
  const first=await source().read({scope,limit:1});
  const expected=await source().read({scope,limit:1,cursor:first.nextCursor});
  fact(observations[0]);await sink.flush();
  assert.deepEqual((await source().read({scope,limit:1,cursor:first.nextCursor})).records,expected.records);
  const before=(await source().read({scope,limit:1})).nextCursor;
  for(let index=0;index<20;index++){fact(observations[0]);await sink.flush();}
  const after=(await source().read({scope,limit:1})).nextCursor;
  assert.ok(after.length<before.length+40,'cursor grows with producers, not retained events');
  sink.emit({...records[0],name:'conflicting-original'});
  observations[0].record('diagnostic','source.incomplete',{completeness:'incomplete',reasons:['original_provider_history_lost'],
    entityChange:{entity:{type:'tool.call',id:'original',owner:'fixture',scope:'s'},action:'observed',phase:'result_unknown'}});
  observations[0].record('lifecycle','producer.ended',{droppedRecords:1});await sink.flush();
  const lost=await source().read({scope,limit:100});
  assert.ok(lost.reasons.includes('event_identity_conflict'));assert.ok(lost.reasons.includes('sink_loss'));
  assert.ok(lost.reasons.includes('entity_source_incomplete'));assert.ok(lost.reasons.includes('original_provider_history_lost'));
  assert.equal(lost.completeness,'incomplete');
});

test('native LSP original facts survive provider disposal and cold-process paged trace reads without redispatch',async t=>{
  const directory=await realpath(await mkdtemp(join(process.env.TMPDIR,'W1-native-lsp-')));t.after(()=>rm(directory,{recursive:true,force:true}));
  await writeFile(join(directory,'source.ts'),'const value = 1;\n');
  const scope={projectId:'lsp-project',sessionId:'lsp-session',actorId:'lsp-actor'};
  const original=[],children=[];
  const sink=new JsonlRuntimeTraceSink({root:directory},{workspaceId:'lsp-workspace',sessionId:scope.sessionId,turnId:'lsp-turn'},'snapshot');
  const observation=new RuntimeObservation({...scope,workspaceId:'lsp-workspace',turnId:'lsp-turn',logicalCallId:'lsp-call',operationId:'lsp-parent'},
    {emit:record=>{original.push(record);sink.emit(record);}});
  const server=String.raw`
let buffer=Buffer.alloc(0);
process.stdin.on('data',chunk=>{
  buffer=Buffer.concat([buffer,chunk]);
  while(true){
    const split=buffer.indexOf('\r\n\r\n');if(split<0)return;
    const size=Number(/Content-Length: (\d+)/i.exec(buffer.subarray(0,split).toString('ascii'))[1]);
    const start=split+4;if(buffer.length<start+size)return;
    const message=JSON.parse(buffer.subarray(start,start+size).toString('utf8'));buffer=buffer.subarray(start+size);
    if(message.method==='exit')process.exit(0);if(message.id===undefined)continue;
    const result=message.method==='initialize'?{capabilities:{hoverProvider:true}}:message.method==='textDocument/hover'?{contents:'original LSP value'}:null;
    const body=Buffer.from(JSON.stringify({jsonrpc:'2.0',id:message.id,result}));
    process.stdout.write('Content-Length: '+body.length+'\r\n\r\n');process.stdout.write(body);
  }
});`;
  const service=new LspService();t.after(()=>service.dispose());
  service.registerProvider(createNodeStdioLspProvider({id:'original-lsp',command:process.execPath,args:['-e',server],
    extensionToLanguage:{'.ts':'typescript'},requestTimeoutMs:1000,shutdownTimeoutMs:50,
    spawn:(...args)=>{const child=spawn(...args);children.push(child);return child;}}));
  const bound=observation.run(()=>service.bindSession({workspaceRoot:directory,fs:{...createNodeFsPort(),realpath},prepareSubprocess:async request=>request}));
  t.after(()=>bound.dispose());
  const result=await observation.run(()=>bound.query({operation:'hover',workspaceRoot:directory,filePath:'source.ts',position:{line:0,character:0}}));
  assert.deepEqual(result,{kind:'hover',hover:{contents:'original LSP value'}});
  await bound.dispose();await service.dispose();observation.record('lifecycle','producer.ended');await sink.flush();
  assert.equal(children.length,1);assert.ok(children[0].exitCode!==null||children[0].signalCode!==null);
  const facts=original.filter(record=>record.data.entityChange?.entity.type==='lsp.query');
  assert.equal(facts.length,2);assert.deepEqual(facts.map(record=>record.data.entityChange.phase),['started','confirmed']);
  assert.equal(facts[0].data.entityChange.entity.owner,'NodeStdioLspProvider');
  assert.equal(facts[0].data.entityChange.entity.id,facts[0].correlation.operationId);
  const bytes=await readFile(sink.path);
  const cold=async cursor=>{
    const script=`import {createRuntimeTraceEntitySource} from ${JSON.stringify(pathToFileURL(join(root,'dist/src/agent/runtime/observation/TraceStore.js')).href)};
const scope=${JSON.stringify(scope)};
const source=createRuntimeTraceEntitySource({scope,workspaceId:'lsp-workspace',config:{root:${JSON.stringify(directory)}}});
console.log(JSON.stringify(await source.read({scope,entityType:'lsp.query',limit:1,cursor:${JSON.stringify(cursor)}})));`;
    const {stdout}=await promisify(execFile)(process.execPath,['--input-type=module','-e',script]);return JSON.parse(stdout);
  };
  const first=await cold();assert.ok(first.nextCursor);const second=await cold(first.nextCursor);
  assert.deepEqual([...first.records,...second.records],facts);
  assert.equal(first.durability,'durable');assert.equal(first.completeness,'incomplete');
  assert.ok(first.reasons.includes('runtime_entity_producer_coverage_unavailable'));
  assert.deepEqual(await cold(first.nextCursor),second);assert.deepEqual(await readFile(sink.path),bytes);
  assert.equal(children.length,1);
});
