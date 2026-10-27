import assert from 'node:assert/strict';
import test from 'node:test';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const {assembleModules}=await import(pathToFileURL(join(process.env.W1_RUNTIME_ROOT,'dist/src/composition/moduleAssembly.js')));
const record=(id,changes={})=>({moduleId:id,instanceId:id,contract:'fixture',contractVersion:'1',implementationId:'fixture',
  scope:{kind:'session',id:'s'},instancePolicy:'single',owner:id,
  provides:[{port:'run',version:'1',methods:['run'],capabilities:['isolated']}],requires:[],requiredCapabilities:[],
  optionalCapabilities:[],safetyCapabilities:[],alternatives:[],state:[],
  lifecycle:{activate:'activate',ready:'ready',stopAccepting:'stop',drain:'drain',dispose:'dispose',rollback:'reverse'},
  observation:{tracking:'incomplete',producer:'fixture',entities:[],queryScope:'s',gaps:'fixture-only'},...changes});
const dependency={providerId:'provider',port:'run',version:'1',methods:['run']};

for(const kind of ['missing','version','method','required-capability','safety-capability','cycle','optional-default'])
test(`shared assembly rejects ${kind} across complete selection before any factory side effect`,async()=>{
  let creates=0;
  const provider=record('provider');let consumer=record('consumer',{requires:[dependency]});
  if(kind==='missing')consumer.requires=[{...dependency,providerId:'absent'}];
  if(kind==='version')consumer.requires=[{...dependency,version:'2'}];
  if(kind==='method')consumer.requires=[{...dependency,methods:['absent']}];
  if(kind==='required-capability')consumer.requiredCapabilities=[{providerId:'provider',port:'run',capability:'absent'}];
  if(kind==='safety-capability')consumer.safetyCapabilities=[{providerId:'provider',port:'run',capability:'absent'}];
  if(kind==='cycle')provider.requires=[{...dependency,providerId:'consumer'}];
  if(kind==='optional-default')consumer.optionalCapabilities=[{providerId:'absent',port:'run',capability:'optional',defaultBehavior:''}];
  await assert.rejects(assembleModules([provider,consumer].map(record=>({record,create(){creates++;assert.fail('invalid selection acquired');}}))));
  assert.equal(creates,0);
});

test('shared assembly readiness rollback waits for reverse drain and disposes dependencies only after consumer',async()=>{
  const primary=new Error('consumer readiness');const events=[];let release;
  const pending=new Promise(resolve=>{release=resolve;});let finished=false;
  const definitions=[record('consumer',{requires:[dependency]}),record('provider')].map(record=>({record,create(dependencies){
    if(record.instanceId==='consumer')assert.deepEqual([...dependencies.keys()],['provider']);
    return {value:record.instanceId,activate(){events.push('activate:'+record.instanceId);},ready(){if(record.instanceId==='consumer')throw primary;},
      stopAccepting(){events.push('stop:'+record.instanceId);},async drain(){events.push('drain:'+record.instanceId);if(record.instanceId==='consumer')await pending;},
      dispose(){events.push('dispose:'+record.instanceId);}};
  }}));
  const result=assembleModules(definitions).catch(error=>{finished=true;return error;});
  await new Promise(resolve=>setImmediate(resolve));assert.equal(finished,false);
  assert.deepEqual(events,['activate:provider','activate:consumer','stop:consumer','stop:provider','drain:consumer']);
  release();assert.equal(await result,primary);
  assert.deepEqual(events.slice(5),['dispose:consumer','drain:provider','dispose:provider']);
});

test('shared assembly failed stop retains consumer and transitive dependencies while releasing unrelated instance',async()=>{
  const failure=new Error('consumer stop');const events=[];
  const definitions=[record('root'),record('provider',{requires:[{...dependency,providerId:'root'}]}),
    record('consumer',{requires:[dependency]}),record('unrelated')].map(record=>({record,create:()=>({value:record.instanceId,activate(){},ready(){},
      stopAccepting(){events.push('stop:'+record.instanceId);if(record.instanceId==='consumer')throw failure;},
      drain(){events.push('drain:'+record.instanceId);},dispose(){events.push('dispose:'+record.instanceId);}})}));
  const assembly=await assembleModules(definitions);const closing=assembly.dispose();assert.equal(assembly.dispose(),closing);
  await assert.rejects(closing,error=>error instanceof AggregateError&&error.errors[0]===failure);
  assert.deepEqual(events.filter(event=>!event.startsWith('stop:')),['drain:unrelated','dispose:unrelated']);
  assert.deepEqual([...assembly.instances.keys()],['root','provider','consumer']);
});
