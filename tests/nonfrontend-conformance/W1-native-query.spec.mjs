import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.env.W1_RUNTIME_ROOT;
const load=file=>import(pathToFileURL(join(root,'dist/src',file)));
const {RuntimeObservation}=await load('agent/runtime/observation/RuntimeObservation.js');
const {JsonlRuntimeTraceSink,queryRuntimeTrace}=await load('agent/runtime/observation/TraceStore.js');
const {DefaultContextRuntime}=await load('context/DefaultContextRuntime.js');
const {parseModelConfig}=await load('model/config/parseModelConfig.js');
const {complete}=await load('model/streaming/streamModel.js');
const {JsonlInvocationLogSink}=await load('storage/invocationStorage.js');
const {AgentLoop}=await load('agent/loop/AgentLoop.js');
const {createSidecarAgentTurnCapabilities}=await load('agent/runtime/createSidecarAgentTurnCapabilities.js');
const {createDefaultPermissionContext}=await load('permission/index.js');
const {readNativeContextPreparation}=await load('context/ContextRuntime.js');
const {createDurableContextRuntime}=await load('agent/modules/context/durableContextRuntime.js');

async function fixture(t,protocol,alter=()=>{},options={}){
  const directory=await mkdtemp(join(process.env.TMPDIR,'W1-native-query-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const scope={workspaceId:'w',sessionId:'s',turnId:'t',logicalCallId:'call',contextId:'context',contextRevision:0};
  const sink=new JsonlRuntimeTraceSink({root:directory},scope,'snapshot');
  const observation=new RuntimeObservation(scope,sink);
  const native=new DefaultContextRuntime({...(options.instructions?{instructionDiscovery:{discover:async()=>[{scope:'project',path:'/fixture/AGENTS.md',content:'original instructions'}]}}:{}),
    ...(options.surface?{runtimeContextSurface:options.surface}:{})});t.after(()=>native.dispose());
  const context=options.durable?createDurableContextRuntime(native,{peekAdmissionStep:()=>7,recordContextMaterialization:async()=>{}}):native;
  const messages=[{role:'user',content:[{type:'text',text:'task'}]}];
  const modelConfig=parseModelConfig({providers:{p:{protocol,url:'https://fixture.invalid/v1',apiKey:'fixture',
    models:{m:{}},extraBody:{model:'override',custom:{nested:true},temperature:0.4},retry:{requestMaxRetries:0}}}});
  modelConfig.providers.p.extraBody.temperature=0.4;
  const journal=new JsonlInvocationLogSink({root:directory});
  const writes=[];let wire;
  const stage=(transformation,input,output,extra={})=>observation.record('request','request.transformed',{
    transformation,contextId:'context',revision:0,mapping:'unavailable',request:{input,output},...extra});
  await observation.run(async()=>{
    observation.record('mutation','context.initialized',{snapshot:{contextId:'context',revision:0,messages:[{messageId:'message',version:1,value:messages[0]}]}});
    stage('normalize-assistant',messages,messages,{mapping:'complete',sources:[{outputIndex:0,sources:[{messageId:'message',version:1}]}]});
    const input={sessionId:'s',turnId:'t',cwd:directory,provider:'p',model:'m',permissionMode:'default',additionalWorkingDirectories:[],messages,tools:[],customSystemPrompt:'system'};
    if(options.cache){input.protocol='anthropic';input.supportsPromptCache=true;}
    stage('prepare-input',messages,input);stage('request-policy-prepare',input,input);
    const prepared=await context.prepareForModel(input);
    stage('context-preparation',input,prepared,{...(options.bind?{nativePreparation:readNativeContextPreparation(prepared)}:{})});stage('request-policy-finalize',prepared,prepared);
    const canonical={provider:'p',model:'m',messages:prepared.messages,tools:prepared.tools,systemPrompt:prepared.systemPrompt,stream:false};
    stage('request-policy-and-media',prepared,canonical);stage('model-preparation',canonical,canonical);
    observation.record('request','request.canonical',{contextId:'context',revision:0,request:canonical,sourceMapping:{status:'unavailable'}});
    const response={openai:{choices:[{message:{role:'assistant',content:'ok'},finish_reason:'stop'}]},
      anthropic:{type:'message',content:[{type:'text',text:'ok'}],stop_reason:'end_turn'},
      'openai-responses':{status:'completed',output:[{type:'message',content:[{type:'output_text',text:'ok'}]}]}};
    await complete(canonical,modelConfig,{invocation:{context:{...scope,runId:'r',caller:'agent',runtimeCorrelation:observation.correlation},sink:{stage:r=>journal.stage(r),append:r=>{const p=journal.append(r);writes.push(p);return p;}}},
      fetch:async(_url,init)=>{wire=String(init.body);return Response.json(response[protocol]);}});
    observation.record('lifecycle','producer.ended');
  });
  await Promise.all(writes);await observation.flush();await sink.flush();
  const rows=(await readFile(sink.path,'utf8')).trim().split('\n').map(JSON.parse);
  alter(rows);
  await writeFile(sink.path,rows.map(JSON.stringify).join('\n')+'\n');
  const before=await readFile(sink.path);
  const result=await queryRuntimeTrace({root:directory},scope);
  assert.deepEqual(await readFile(sink.path),before);
  assert.equal(result.reconstructable,false,'upstream configuration/policy and companion binding remain unavailable');
  assert.equal(result.providerLogs[0].requestBody,wire);
  assert.ok(result.records.some(record=>record.name==='provider.attempt.started'));
  assert.ok(!result.reasons.includes('unknown_trace_entry'));
  return result;
}
for(const protocol of ['openai','anthropic','openai-responses'])test(`query validates actual ${protocol} encoder while retaining unbound native Context`,async t=>{
  const result=await fixture(t,protocol);
  assert.ok(!result.reasons.includes('provider_encoding_mapping_unavailable'),JSON.stringify(result.reasons));
  assert.ok(!result.reasons.includes('provider_encoding_attribution_unverified'),JSON.stringify(result.reasons));
  assert.ok(!result.reasons.includes('provider_encoding_native_evidence_requires_query_validation'));
  assert.ok(!result.reasons.includes('request_transform_chain_broken'));
  assert.ok(!result.reasons.includes('native_context_boundary_mismatch'));
  assert.ok(result.reasons.includes('native_context_companion_unbound'));
});
for(const mutation of ['missing-edge','forged-source','changed-output','context-output','phantom-presence','phantom-omission'])test(`query refuses actual native evidence tamper ${mutation}`,async t=>{
  const result=await fixture(t,'openai',rows=>{
    const encoding=rows.find(r=>r.record?.data.transformation==='provider-encoding').record.data;
    if(mutation==='missing-edge')encoding.nativeEncoding.edges.pop();
    if(mutation==='forged-source')encoding.nativeEncoding.edges[0].sources=[{kind:'input',path:'/not-original'}];
    if(mutation==='changed-output')encoding.request.output.model='forged';
    if(mutation==='context-output')rows.find(r=>r.record?.name==='context.prepared').record.data.request.output.tools=[{name:'forged'}];
    if(mutation==='phantom-presence')encoding.nativeEncoding.inputPaths.push('/not-persisted');
    if(mutation==='phantom-omission')encoding.nativeEncoding.omittedInputPaths.push('/not-persisted');
  });
  assert.ok(result.reasons.includes(mutation==='context-output'?'native_context_boundary_mismatch':'provider_encoding_attribution_unverified'),JSON.stringify(result.reasons));
});

test('actual AgentLoop native Context and encoder reach query with bound attempt and conservative upstream gaps',async t=>{
  const directory=await mkdtemp(join(process.env.TMPDIR,'W1-native-loop-'));t.after(()=>rm(directory,{recursive:true,force:true}));
  const scope={workspaceId:'w',sessionId:'s',turnId:'t'};
  const sink=new JsonlRuntimeTraceSink({root:directory},scope,'snapshot');
  const observation=new RuntimeObservation(scope,sink);
  const context=new DefaultContextRuntime();t.after(()=>context.dispose());
  const journal=new JsonlInvocationLogSink({root:directory}),writes=[];
  const modelConfig=parseModelConfig({providers:{p:{protocol:'openai',url:'https://fixture.invalid/v1',apiKey:'fixture',models:{m:{}},retry:{requestMaxRetries:0}}}});
  const config={provider:'p',model:'m',cwd:directory,permissionMode:'default',requestMaxOutputTokens:20,
    agentLoop:{preset:'minimal',plugins:[]},permissionContext:createDefaultPermissionContext({cwd:directory,canPrompt:false})};
  let wire;
  const loop=new AgentLoop(config,createSidecarAgentTurnCapabilities(config,{context,ports:{model:{
    prepare:async({request})=>({request:{...request,stream:false,maxOutputTokens:40},provider:'p',model:'m'}),
    async *stream({prepared,context:call}){
      await complete(prepared.request,modelConfig,{invocation:{context:{...scope,runId:'r',caller:'agent',logicalCallId:call.invocationId,runtimeCorrelation:call.runtimeCorrelation},
        sink:{stage:r=>journal.stage(r),append:r=>{const p=journal.append(r);writes.push(p);return p;}}},
        fetch:async(_url,init)=>{wire=String(init.body);return Response.json({choices:[{message:{role:'assistant',content:'done'},finish_reason:'stop'}]});}});
      yield {type:'text_delta',text:'done'};yield {type:'message_end',finishReason:'stop'};
    },
  },toolExecution:{list:()=>[],executeAll:async()=>assert.fail('no tool')}}}));
  for await(const _event of loop.run({turn:{sessionId:'s',turnId:'t',messages:[{role:'user',content:[{type:'text',text:'task'}]}]},execution:{identity:{runId:'r'}},host:{observation}})){}
  observation.record('lifecycle','producer.ended');
  await Promise.all(writes);await observation.flush();await sink.flush();
  const result=await queryRuntimeTrace({root:directory},scope);
  assert.equal(result.providerLogs[0].requestBody,wire);
  assert.equal(result.reconstructable,false);
  for(const reason of ['provider_encoding_native_references_unavailable','provider_encoding_attribution_unverified'])
    assert.ok(!result.reasons.includes(reason),JSON.stringify(result.reasons));
  const encoding=result.records.find(record=>record.data.transformation==='provider-encoding').data;
  assert.deepEqual(encoding.nativeEncoding.inputPaths,Object.keys(encoding.request.input).map(key=>'/'+key));
  for(const reason of ['request_transform_chain_broken','request_transform_order_invalid','native_context_boundary_mismatch','native_context_companion_invalid'])
    assert.ok(!result.reasons.includes(reason),JSON.stringify(result.reasons));
  const stage=result.records.find(record=>record.data.transformation==='context-preparation');
  assert.ok(!result.reasons.includes('native_context_rule_unverified'),JSON.stringify(result.reasons));
  assert.ok(!result.reasons.includes('request_transform_mapping_unavailable:context-preparation'));
  assert.ok(result.reasons.includes('canonical_source_mapping_unavailable'));
  const chain=result.records.filter(record=>record.name==='request.transformed'&&record.data.transformation!=='provider-encoding');
  assert.ok(chain.some(record=>record.data.transformation==='output-cap-adjustment'));
  for(let i=1;i<chain.length;i++)assert.deepEqual(chain[i].data.request.input,chain[i-1].data.request.output);
});

for(const options of [{bind:true},{bind:true,durable:true},{bind:true,instructions:true},{bind:true,surface:'user_message'},{bind:true,cache:true}])
test(`query replays original native Context rule and full snapshot coverage ${JSON.stringify(options)}`,async t=>{
  const result=await fixture(t,'openai',()=>{},options);
  assert.ok(!result.reasons.includes('native_context_rule_unverified'),JSON.stringify(result.reasons));
  assert.ok(!result.reasons.includes('native_context_companion_invalid'));
  assert.ok(!result.reasons.includes('request_transform_mapping_unavailable:context-preparation'));
  assert.ok(!result.reasons.includes('context_preparation_native_evidence_requires_query_validation'));
});

for(const tamper of ['projection','prompt','instructions','coverage','rule','output','date-state','cache-generation'])
test(`native Context rule replay rejects ${tamper} instead of trusting complete`,async t=>{
  const result=await fixture(t,'openai',rows=>{
    const data=rows.find(r=>r.record?.data.transformation==='context-preparation').record.data;
    const native=data.nativePreparation;
    if(tamper==='projection')native.snapshots.projection.messages=[];
    if(tamper==='prompt')native.snapshots.prompt.parts=['forged'];
    if(tamper==='instructions')native.snapshots.instructions=[{scope:'project',path:'/fixture/AGENTS.md',content:'changed'}];
    if(tamper==='coverage')delete native.snapshots.cache;
    if(tamper==='rule')native.edges[0].rule='unknown';
    if(tamper==='output'){native.request.output.tools=[{name:'forged'}];data.request.output.tools=[{name:'forged'}];}
    if(tamper==='date-state')native.snapshots.dateUpdates=[{index:0,date:'2026-10-24',message:{role:'user',content:[]}}];
    if(tamper==='cache-generation')native.snapshots.cache.output={generation:2};
  },{bind:true});
  assert.ok(result.reasons.includes('native_context_rule_unverified'),JSON.stringify(result.reasons));
});
