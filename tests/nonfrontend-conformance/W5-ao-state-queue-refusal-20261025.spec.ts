import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

function deferred(){let resolve!:()=>void;const promise=new Promise<void>(done=>{resolve=done;});return{promise,resolve};}
async function fixture(){
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home=await mkdtemp(join(process.env.W5_ARTIFACT_ROOT,'ao-state-queue-refusal-'));
  const paths=resolveAlwaysOnPaths({pilotHome:home,projectKey:join(home,'project')});
  const now=new Date('2026-10-25T09:00:00Z'),one=new DiscoveryStateStore(paths),two=new DiscoveryStateStore(paths);
  await one.write({...defaultDiscoveryState(now),todayRunCount:4,lastRunId:'original',activeWorkCycleId:'cycle'});
  return{home,paths,now,one,two};
}

test('W5 AO native state queue retains exact prewrite refusal and rereads successor without failed budget',async()=>{
  for(const failure of [new Error('original state prewrite refusal'),undefined]){
    const f=await fixture(),entered=deferred(),release=deferred();
    const before=await readFile(f.paths.stateFile),write=f.one.write.bind(f.one);
    let successorRead=false;const read=f.two.read.bind(f.two);
    f.two.read=async at=>{successorRead=true;return read(at);};
    f.one.write=async()=>{entered.resolve();await release.promise;throw failure;};
    const first=f.one.markFireStarted('failed-start',f.now),observed=Promise.allSettled([first]);
    let next:ReturnType<typeof f.two.clearActiveWorkCycleId>|undefined;
    try{
      await entered.promise;next=f.two.clearActiveWorkCycleId(f.now);
      await new Promise<void>(resolve=>setImmediate(resolve));assert.equal(successorRead,false);
      assert.deepEqual(await readFile(f.paths.stateFile),before);
      release.resolve();const [result]=await observed;assert.equal(result.status,'rejected');
      if(result.status==='rejected')assert.equal(result.reason,failure);
      const cleared=await next;assert.equal(cleared.activeWorkCycleId,undefined);
      assert.equal(cleared.todayRunCount,4);assert.equal(cleared.lastRunId,'original');
      assert.equal(cleared.lastFireStartedAt,undefined);assert.equal(successorRead,true);
      f.one.write=write;
      const retry=await f.one.markFireStarted('explicit-retry',f.now);
      assert.equal(retry.todayRunCount,5);assert.equal(retry.activeWorkCycleId,undefined);
      assert.equal((await new DiscoveryStateStore(f.paths).read(f.now)).lastRunId,'explicit-retry');
    }finally{release.resolve();await observed;await next;f.one.write=write;}
  }
});

test('W5 AO native state queue isolates project paths and no-op clears preserve original bytes and mtime',async()=>{
  const f=await fixture(),entered=deferred(),release=deferred();
  const otherPaths=resolveAlwaysOnPaths({pilotHome:f.home,projectKey:join(f.home,'other')});
  const other=new DiscoveryStateStore(otherPaths);await other.write(defaultDiscoveryState(f.now));
  const before={bytes:await readFile(otherPaths.stateFile),mtime:(await stat(otherPaths.stateFile)).mtimeMs};
  let writes=0;const otherWrite=other.write.bind(other);other.write=async state=>{writes++;return otherWrite(state);};
  const read=f.one.read.bind(f.one);f.one.read=async at=>{const value=await read(at);entered.resolve();await release.promise;return value;};
  const held=f.one.markFireStarted('held',f.now),observed=Promise.allSettled([held]);
  try{
    await entered.promise;
    await other.clearDormant(f.now);await other.clearActiveWorkCycleId(f.now);
    assert.equal(writes,0);assert.deepEqual({bytes:await readFile(otherPaths.stateFile),mtime:(await stat(otherPaths.stateFile)).mtimeMs},before);
    assert.equal((await other.markFireStarted('independent',f.now)).todayRunCount,1);assert.equal(writes,1);
    assert.equal((await f.two.read(f.now)).todayRunCount,4);
    release.resolve();assert.equal((await held).todayRunCount,5);
  }finally{release.resolve();await observed;}
});
