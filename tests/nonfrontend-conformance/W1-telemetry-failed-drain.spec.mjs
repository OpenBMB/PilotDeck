import assert from 'node:assert/strict';
import test from 'node:test';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

const root=process.env.W1_RUNTIME_ROOT;
if(!root) throw new Error('W1_RUNTIME_ROOT required');
const {TelemetryObserverRegistry}=await import(pathToFileURL(path.join(root,'dist/src/telemetry/TelemetryObserverRegistry.js')));

test('failed telemetry disposal retains draining ownership and one original failure across repeated dispose',async()=>{
  const original=new Error('original disposer failure');
  let failedCalls=0;
  let healthyCalls=0;
  const registry=new TelemetryObserverRegistry();
  const failed=registry.register('failed',{observe(){},dispose(){failedCalls++;throw original;}});
  const healthy=registry.register('healthy',{observe(){},dispose(){healthyCalls++;}});
  const closing=registry.dispose();
  assert.equal(registry.state,'draining');
  assert.equal(registry.dispose(),closing);
  await assert.rejects(closing,error=>error===original);
  assert.equal(registry.state,'draining');
  assert.equal(failed.state,'draining');
  assert.equal(healthy.state,'disposed');
  assert.equal(registry.size,0);
  assert.throws(()=>registry.register('late',{observe(){}}),/draining/);
  assert.equal(registry.dispose(),closing);
  await assert.rejects(registry.dispose(),error=>error===original);
  assert.equal(failedCalls,1);
  assert.equal(healthyCalls,1);
});

test('failed retired telemetry owner remains in total registry drain without replaying its disposer',async()=>{
  const original=new Error('retired disposer failure');
  let calls=0;
  const registry=new TelemetryObserverRegistry();
  const old=registry.register('observer',{observe(){},dispose(){calls++;throw original;}});
  const replacement=registry.replace('observer',{observe(){}});
  await assert.rejects(replacement.previousDisposed,error=>error===original);
  assert.equal(old.state,'draining');
  assert.equal(registry.state,'active');
  await assert.rejects(registry.dispose(),error=>error===original);
  assert.equal(registry.state,'draining');
  assert.equal(replacement.registration.state,'disposed');
  assert.equal(calls,1);
});
