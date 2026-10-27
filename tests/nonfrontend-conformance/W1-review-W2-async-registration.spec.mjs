import assert from 'node:assert/strict';
import test from 'node:test';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const root=process.env.W1_RUNTIME_ROOT;
assert.ok(root);
const {AsyncHookRegistry}=await import(pathToFileURL(path.join(root,'src/extension/hooks/execution/AsyncHookRegistry.ts')));

test('independent review async registration handle keeps admitted identity after caller mutates original DTO',async()=>{
  const registry=new AsyncHookRegistry();
  const input={id:'admitted',hookName:'fixture',hookEvent:'PermissionRequest',startedAt:new Date(),stdout:'',stderr:''};
  const handle=registry.register(input);
  input.id='changed-by-caller';
  assert.equal(handle.id,'admitted');
  assert.equal(handle.active,true,'handle must use admitted identity, not mutable caller DTO');
  handle.dispose();
  assert.deepEqual(registry.list(),[],'dispose must revoke its admitted generation');
  await registry.dispose();
});

test('independent review async registration dispose revokes admitted identity after caller mutation',async()=>{
  const registry=new AsyncHookRegistry();
  const input={id:'admitted',hookName:'fixture',hookEvent:'PermissionRequest',startedAt:new Date(),stdout:'',stderr:''};
  const handle=registry.register(input);
  input.id='changed-by-caller';
  handle.dispose();
  assert.deepEqual(registry.list(),[],'mutating the caller DTO must not leave the admitted hook pending');
  await registry.dispose();
});
