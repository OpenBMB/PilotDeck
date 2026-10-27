import assert from 'node:assert/strict';
import test from 'node:test';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const {LoopPluginRuntime}=await import(pathToFileURL(join(process.env.W1_RUNTIME_ROOT,'dist/src/agent/loop/plugins/LoopPluginRuntime.js')));
const result=(id='c',patch={})=>({type:'success',toolCallId:id,toolName:'fixture',content:[],startedAt:'start',completedAt:'end',...patch});

async function dispatch(original,replacement,generator){
  let cleanup=0,later=0;const events=[];
  const effect={type:'toolResults',results:replacement};
  const hook=generator?async function*(){try{yield effect;return {};}finally{cleanup++;}}:()=>({effects:[effect]});
  const runtime=new LoopPluginRuntime({now:()=>new Date(0),services:{},options:[],emitStatus:async()=>assert.fail('no status')},[
    {id:'review',apiVersion:2,create:()=>({hooks:{beforeToolCommit:hook}})},
    {id:'later',apiVersion:2,create:()=>({order:{beforeToolCommit:{after:['review']}},hooks:{beforeToolCommit:()=>{later++;return {};}}})},
  ]);
  const frame={input:{turn:{sessionId:'s',turnId:'t',messages:[]}},messages:[],results:original};
  runtime.subscribeUnitEvents(event=>events.push(event));
  try{
    await runtime.initialize(frame.input,'run');const stream=runtime.dispatch('beforeToolCommit',frame);
    let next;do{next=await stream.next();if(!next.done)assert.fail('no business event');}while(!next.done);
    return {outcome:next.value,frame,events,cleanup,later};
  }finally{await runtime.dispose();}
}

for(const generator of [false,true])test(`independent plugin validator preserves permission, order and generator cleanup (${generator})`,async()=>{
  const fixtures=[...['permission_denied','permission_required','permission_cancelled'].map(code=>({
    original:[result('c',{type:'error',error:{code,message:'original refusal'}})],replacement:[result()],message:/permission decisions/,
  })),{original:[result('one'),result('two')],replacement:[result('two'),result('one')],message:/identities and order/},
  {original:[result()],replacement:[result('c',{metadata:{lifecycle:{decision:'stop'}}})],message:/lifecycle decisions/},
  {original:[result()],replacement:[result('c',{content:[{type:'image',mimeType:'image/png',data:'',detail:'invented'}]})],message:/Invalid plugin toolResults/}];
  for(const fixture of fixtures){
    const before=structuredClone(fixture.original);
    const {outcome,frame,events,cleanup,later}=await dispatch(fixture.original,fixture.replacement,generator);
    assert.equal(outcome.type,'stop');assert.match(outcome.failure.message,fixture.message);
    assert.equal(frame.results,fixture.original);assert.deepEqual(frame.results,before);assert.equal(later,0);
    assert.equal(cleanup,generator?1:0);assert.deepEqual(events.map(event=>event.type),['started','failed','skipped']);
    assert.equal(events[0].invocationId,events[1].invocationId);
  }
});

test('independent plugin valid unknown result retains opaque cyclic data without promoting confirmed',async()=>{
  const cause={opaque:true};cause.self=cause;
  const replacement=[result('c',{type:'error',error:{code:'result_unknown',message:'unknown',outcome:'result_unknown',cause}})];
  const {outcome,frame,later,cleanup}=await dispatch([result()],replacement,true);
  assert.equal(outcome.type,'proceed');assert.equal(later,1);assert.equal(cleanup,1);
  assert.equal(frame.results[0].error.code,'result_unknown');assert.equal(frame.results[0].error.outcome,'result_unknown');
  assert.equal(frame.results[0].error.cause.self,frame.results[0].error.cause);
  assert.equal(replacement[0].error.cause,cause);
});
