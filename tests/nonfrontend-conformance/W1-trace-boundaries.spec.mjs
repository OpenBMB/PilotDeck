import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const runtime=process.env.W1_RUNTIME_ROOT;
assert.ok(runtime);
const {RuntimeObservation}=await import(pathToFileURL(join(runtime,'dist/src/agent/runtime/observation/RuntimeObservation.js')));
const {JsonlRuntimeTraceSink,queryRuntimeTrace}=await import(pathToFileURL(join(runtime,'dist/src/agent/runtime/observation/TraceStore.js')));

async function fixture(t,change=()=>{}) {
  const root=await mkdtemp(join(tmpdir(),'W1-trace-boundaries-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const scope={workspaceId:'workspace',sessionId:'session',turnId:'turn'};
  const sink=new JsonlRuntimeTraceSink({root},scope,'snapshot');
  const observation=new RuntimeObservation(scope,sink);
  const message={role:'user',content:[{type:'text',text:'original'}]};
  const messages=[message];
  const refs=[{messageId:'message',version:1}];
  const canonical={provider:'fixture',model:'fixture',messages};
  const body={model:'fixture',messages:[{role:'user',content:'original'}]};
  const correlation={...observation.correlation,logicalCallId:'call',contextId:'context',contextRevision:0};
  observation.record('mutation','context.initialized',{snapshot:{contextId:'context',revision:0,messages:[{...refs[0],value:message}]}});
  for(const [transformation,input,output] of [
    ['normalize-assistant',messages,messages],['context-preparation',messages,messages],
    ['request-policy-and-media',messages,canonical],['model-preparation',canonical,canonical],
  ]) observation.record('request','request.transformed',{transformation,contextId:'context',revision:0,mapping:'complete',
    request:{input,output},...(transformation==='normalize-assistant'?{sources:[{outputIndex:0,sources:refs}]}:{})},correlation);
  observation.record('request','request.canonical',{request:canonical,contextId:'context',revision:0,
    sourceMapping:{status:'complete',reasons:[]},contextSources:refs},correlation);
  const attempt={...correlation,requestId:'request',attempt:1};
  observation.record('request','request.transformed',{transformation:'provider-encoding',requestLogId:'log',mapping:'complete',
    outputBoundary:'http-request-body',request:{input:canonical,output:body}},attempt);
  observation.record('request','provider.attempt.started',{requestLogId:'log',provider:'fixture',model:'fixture'},attempt);
  observation.record('lifecycle','producer.ended');
  await sink.flush();
  const auditPath=join(root,'workspaces/workspace/sessions/session/llm/invocations.jsonl');
  await mkdir(join(auditPath,'..'),{recursive:true});
  const requestBody=JSON.stringify(body);
  const audits=[{...scope,logicalCallId:'call',requestLogId:'log',requestId:'request',attempt:1,
    provider:'fixture',model:'fixture',requestBody,requestBytes:Buffer.byteLength(requestBody)}];
  const rows=(await readFile(sink.path,'utf8')).trim().split('\n').map(JSON.parse);
  change(rows,audits);
  await writeFile(sink.path,rows.map(JSON.stringify).join('\n')+'\n');
  await writeFile(auditPath,audits.map(JSON.stringify).join('\n')+'\n');
  const before=[await readFile(sink.path),await readFile(auditPath)];
  const result=await queryRuntimeTrace({root},scope);
  assert.deepEqual([await readFile(sink.path),await readFile(auditPath)],before,'read must not repair source');
  return {root,scope,result};
}

test('trace legacy complete flags require actual normalization source identities',async t=>{
  const {result}=await fixture(t,rows=>{
    rows.find(row=>row.record?.data.transformation==='normalize-assistant').record.data.sources[0].sources=[{messageId:'forged',version:1}];
  });
  assert.equal(result.reconstructable,false);
  assert.ok(result.reasons.includes('request_transform_sources_invalid:normalize-assistant'));
});
test('trace query excludes foreign scope even when stored in the selected file',async t=>{
  const {result}=await fixture(t,rows=>{
    for(const row of rows)row.record.correlation.workspaceId='foreign';
  });
  assert.equal(result.reconstructable,false);
  assert.equal(result.records.length,0);
  assert.ok(result.reasons.includes('trace_scope_mismatch'));
});
test('trace rejects duplicate canonical and duplicate required stages',async t=>{
  const {result}=await fixture(t,rows=>{
    const stage=rows.find(row=>row.record?.data.transformation==='model-preparation');
    const canonical=rows.find(row=>row.record?.name==='request.canonical');
    rows.push({...structuredClone(stage),record:{...structuredClone(stage.record),eventId:'second-stage',producerSequence:10}});
    rows.push({...structuredClone(canonical),record:{...structuredClone(canonical.record),eventId:'second-canonical',producerSequence:11}});
  });
  assert.equal(result.reconstructable,false);
  assert.ok(result.reasons.includes('canonical_identity_conflict'));
  assert.ok(result.reasons.includes('request_transform_duplicate:model-preparation'));
});
test('trace rejects missing provider attempt identity rather than joining undefined fields',async t=>{
  const {result}=await fixture(t,(rows,audits)=>{
    for(const row of rows.filter(row=>['provider-encoding'].includes(row.record?.data.transformation)||row.record?.name==='provider.attempt.started')){
      delete row.record.correlation.requestId;delete row.record.correlation.attempt;
    }
    delete audits[0].requestId;delete audits[0].attempt;
  });
  assert.equal(result.reconstructable,false);
  assert.ok(result.reasons.includes('provider_attempt_identity_invalid'));
});
test('trace rejects conflicting duplicate provider audit under the same original attempt',async t=>{
  const {result}=await fixture(t,(_rows,audits)=>{
    const requestBody=JSON.stringify({different:'body'});
    audits.push({...audits[0],requestBody,requestBytes:Buffer.byteLength(requestBody)});
  });
  assert.equal(result.reconstructable,false);
  assert.ok(result.reasons.includes('provider_attempt_audit_conflict'));
});
test('trace full chain preserves named gaps for changed stage, final canonical, attempt and body',async t=>{
  for(const [name,change,reason] of [
    ['shape',rows=>{rows.find(r=>r.record?.data.transformation==='context-preparation').record.data.request.output={messages:[]};},'request_transform_chain_broken'],
    ['canonical',rows=>{rows.find(r=>r.record?.data.transformation==='model-preparation').record.data.request.output={messages:[]};},'request_transform_canonical_mismatch'],
    ['attempt',(_rows,audits)=>{audits[0].attempt=2;},'provider_log_reference_missing'],
    ['body',(_rows,audits)=>{audits[0].requestBytes++;},'provider_body_invalid'],
  ])await t.test(name,async child=>{
    const {result}=await fixture(child,change);assert.equal(result.reconstructable,false);assert.ok(result.reasons.includes(reason),JSON.stringify(result.reasons));
  });
});
test('trace known same-source full snapshot fixture remains readable without fabricated gaps',async t=>{
  const {result}=await fixture(t);assert.equal(result.reconstructable,true,JSON.stringify(result.reasons));
});
test('trace normalization uses the replayed revision rather than original snapshot identities',async t=>{
  for(const forged of [false,true])await t.test(forged?'stale source rejected':'replayed source accepted',async child=>{
    const {result}=await fixture(child,rows=>{
      const initial=rows.find(row=>row.record?.name==='context.initialized');
      const next=structuredClone(initial.record.data.snapshot.messages);
      next[0].version=2;
      const mutation=structuredClone(initial);
      mutation.record.eventId='revision-one';
      mutation.record.producerSequence=initial.record.producerSequence+1;
      mutation.record.name='operation.applied';
      mutation.record.data={receipt:{contextId:'context',beforeRevision:0,afterRevision:1},
        operation:{type:'replace',messages:next.map(message=>message.value)},
        snapshot:{contextId:'context',revision:1,messages:next}};
      for(const row of rows){
        if(row.record.producerSequence>initial.record.producerSequence)row.record.producerSequence++;
        if(row.record.correlation.contextId==='context')row.record.correlation.contextRevision=1;
        if(row.record.data.contextId==='context')row.record.data.revision=1;
        if(row.record.name==='request.canonical')row.record.data.contextSources=[{messageId:'message',version:2}];
        if(row.record.data.transformation==='normalize-assistant'&&!forged)row.record.data.sources[0].sources=[{messageId:'message',version:2}];
      }
      rows.splice(rows.indexOf(initial)+1,0,mutation);
    });
    assert.equal(result.reconstructable,!forged,JSON.stringify(result.reasons));
    if(forged)assert.ok(result.reasons.includes('request_transform_sources_invalid:normalize-assistant'));
  });
});
test('trace unknown transform and unverified optional attribution cannot be certified by complete flags',async t=>{
  const {result}=await fixture(t,rows=>{
    rows.find(row=>row.record?.data.transformation==='context-preparation').record.data.transformation='opaque-new-stage';
    rows.find(row=>row.record?.data.transformation==='provider-encoding').record.data.nativeEncoding={status:'complete'};
  });
  assert.equal(result.reconstructable,false);
  assert.ok(result.reasons.includes('request_transform_unknown:opaque-new-stage'));
  assert.ok(result.reasons.includes('provider_encoding_attribution_unverified'));
});
