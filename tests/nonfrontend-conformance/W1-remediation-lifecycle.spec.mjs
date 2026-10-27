import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm, writeFile, readdir, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';

const root = process.env.W1_RUNTIME_ROOT;
const load = file => import(pathToFileURL(join(root,'dist/src',file)));
const { JsonlTranscriptWriter } = await load('session/transcript/JsonlTranscriptWriter.js');
const { createAgentProjectSessionStorage } = await load('session/storage/ProjectSessionStorage.js');
const { AgentSessionEventRecorder } = await load('agent/session/AgentSessionEventRecorder.js');
const { commitTranscript } = await load('agent/runtime/context/CommitReceipt.js');
const { updatePilotLocalSettings } = await load('pilot/config/updateLocalSettings.js');
const { createPilotConfigStoreSync } = await load('pilot/config/PilotConfigStore.js');
const { parse } = await import(pathToFileURL(join(root,'node_modules/yaml/dist/index.js')));
const config = 'schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: fixture\n      models:\n        test: {}\n';

test('writer concurrent close shares cleanup and reports admitted write failure by identity', async () => {
  const failure = new Error('original append failure');
  let flushes=0, closes=0;
  const store = { append: async () => { throw failure; }, flush:async()=>{flushes++;}, close:async()=>{closes++;} };
  const writer = new JsonlTranscriptWriter({path:'unused',eventStore:store});
  const writing = assert.rejects(writer.recordSessionMetadata('s','m',{title:'failed'}), error=>error===failure);
  const closing = writer.close();
  assert.equal(writer.close(),closing);
  await writing;
  await assert.rejects(closing,error=>error===failure);
  assert.equal(writer.close(),closing);
  assert.deepEqual({flushes,closes},{flushes:1,closes:1});
});

test('writer close preserves flush and cleanup errors while cleanup runs once', async () => {
  const flushError=new Error('flush'), closeError=new Error('close');
  let closes=0;
  const writer=new JsonlTranscriptWriter({path:'unused',eventStore:{flush:async()=>{throw flushError;},close:async()=>{closes++;throw closeError;}}});
  await assert.rejects(writer.close(),error=>error instanceof AggregateError && error.errors[0]===flushError && error.errors[1]===closeError);
  assert.equal(closes,1);
});

test('writer close does not rethrow a previously observed validation failure',async()=>{
  const failure=new Error('invalid candidate already rejected');
  const writer=new JsonlTranscriptWriter({path:'unused',eventStore:{append:async()=>{throw failure;},flush:async()=>{}}});
  await assert.rejects(writer.recordSessionMetadata('s','t',{title:'invalid'}),error=>error===failure);
  await writer.close();
});

test('storage dispose drains actual recorder and metadata writes before cold restore', async t => {
  const directory=await mkdtemp(join(process.env.TMPDIR,'W1-storage-drain-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const options={projectRoot:directory,pilotHome:directory,sessionId:'s'};
  const storage=createAgentProjectSessionStorage(options);
  await storage.restore();
  const recorder=new AgentSessionEventRecorder(storage.transcript);
  const start=recorder.startTurn('s','t');
  const metadata=storage.transcript.recordSessionMetadata('s','metadata',{title:'retained'});
  const close=storage.dispose();
  assert.equal(storage.dispose(),close);
  await Promise.all([start,metadata,close]);
  await assert.rejects(recorder.startTurn('s','late'),/closed/);
  const cold=createAgentProjectSessionStorage(options);
  try {
    const {entries}=await cold.restore();
    assert.deepEqual(entries.map(entry=>entry.type),['turn_started','session_metadata']);
    assert.equal(entries[1].metadata.title,'retained');
  } finally {await cold.dispose();}
});

test('admitted owner commit drains at close; cold exact receipt is recovered without save', async t => {
  const directory=await mkdtemp(join(process.env.TMPDIR,'W1-commit-drain-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const path=join(directory,'session.jsonl');
  const writer=new JsonlTranscriptWriter({path});
  const event={type:'session_metadata',metadata:{title:'committed'}};
  let admitted;
  const gate=new Promise(resolve=>{admitted=resolve;});
  const pending=commitTranscript(writer,'operation',event,async()=>{
    const saved=writer.recordSessionMetadata('s','t',event.metadata);
    admitted();
    await saved;
  },{sessionId:'s',turnId:'t',expectedEntries:[event]});
  await gate;
  const close=writer.close();
  const receipt=await pending;
  await close;
  assert.equal(receipt.confirmation,'entries');
  const cold=new JsonlTranscriptWriter({path});
  try {
    const recovered=await commitTranscript(cold,'operation',event,()=>{throw new Error('must not save');},{sessionId:'s',turnId:'t',expectedEntries:[event]});
    assert.deepEqual(recovered,receipt);
  } finally {await cold.close();}
});

test('settings validation failure releases serialization and preserves subsequent independent fields',async t=>{
  const home=await mkdtemp(join(process.env.TMPDIR,'W1-settings-recovery-'));
  t.after(()=>rm(home,{recursive:true,force:true}));
  const file=join(home,'pilotdeck.yaml');
  await writeFile(file,config);
  const projectRoot=join(home,'project');
  await mkdir(join(projectRoot,'.pilotdeck'),{recursive:true});
  await writeFile(join(projectRoot,'.pilotdeck','pilotdeck.yaml'),'agent: [\n');
  const results=await Promise.allSettled([
    updatePilotLocalSettings({env:{PILOT_HOME:home},projectRoot,settings:{agent:{maxOutputTokens:500}}}),
    updatePilotLocalSettings({env:{PILOT_HOME:join(home,'.')},settings:{agent:{maxContextTokens:12000}}}),
    updatePilotLocalSettings({env:{PILOT_HOME:home},settings:{extension:{includeHookEvents:true}}}),
  ]);
  assert.equal(results[0].status,'rejected');
  assert.equal(results[0].reason.code,'LOCAL_SETTINGS_INVALID');
  assert.deepEqual(results.slice(1).map(row=>row.status),['fulfilled','fulfilled']);
  const saved=parse(await readFile(file,'utf8'));
  assert.equal(saved.agent.maxOutputTokens,undefined);
  assert.equal(saved.agent.maxContextTokens,12000);
  assert.equal(saved.extension.includeHookEvents,true);
  assert.deepEqual((await readdir(home)).sort(),['pilotdeck.yaml','project']);
});

test('settings residual owner rejects without overwriting or deleting the lock',async t=>{
  const home=await mkdtemp(join(process.env.TMPDIR,'W1-settings-busy-'));
  t.after(()=>rm(home,{recursive:true,force:true}));
  const file=join(home,'pilotdeck.yaml');
  await writeFile(file,config);
  await writeFile(file+'.settings.lock','prior owner');
  await assert.rejects(updatePilotLocalSettings({env:{PILOT_HOME:home},settings:{agent:{maxContextTokens:12000}}}),error=>error.code==='LOCAL_SETTINGS_BUSY');
  assert.equal(await readFile(file,'utf8'),config);
  assert.equal(await readFile(file+'.settings.lock','utf8'),'prior owner');
});

test('independent settings process respects live original-owner lock then updates after release',async t=>{
  const home=await mkdtemp(join(process.env.TMPDIR,'W1-settings-process-'));
  t.after(()=>rm(home,{recursive:true,force:true}));
  const file=join(home,'pilotdeck.yaml');
  await writeFile(file,config);
  const child=spawn(process.execPath,['--input-type=module','-e',
    'import {open,unlink} from "node:fs/promises"; const p=process.argv[1]; const lock=await open(p,"wx"); process.send("locked"); process.on("message",async()=>{await lock.close();await unlink(p);process.disconnect();});',file+'.settings.lock'],{stdio:['ignore','pipe','pipe','ipc']});
  const exit=new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',(code)=>code===0?resolve():reject(new Error('lock child exit '+code)));});
  try {
    await new Promise((resolve,reject)=>{child.once('message',resolve);child.once('error',reject);});
    await assert.rejects(updatePilotLocalSettings({env:{PILOT_HOME:home},settings:{extension:{includeHookEvents:true}}}),error=>error.code==='LOCAL_SETTINGS_BUSY');
    assert.equal(await readFile(file,'utf8'),config);
  } finally {child.send('release');await exit;}
  await updatePilotLocalSettings({env:{PILOT_HOME:home},settings:{extension:{includeHookEvents:true}}});
  assert.equal(parse(await readFile(file,'utf8')).extension.includeHookEvents,true);
});

test('config reload shares one published candidate, isolates observers and retains prior snapshot on rejection',async t=>{
  const home=await mkdtemp(join(process.env.TMPDIR,'W1-config-reload-'));
  t.after(()=>rm(home,{recursive:true,force:true}));
  const file=join(home,'pilotdeck.yaml');
  await writeFile(file,config);
  const store=createPilotConfigStoreSync({env:{PILOT_HOME:home}});
  let observed=0;
  const unsubscribe=store.subscribe(()=>{observed++;throw new Error('observer failed');});
  await writeFile(file,config+'extension:\n  includeHookEvents: true\n');
  const [first,second]=await Promise.all([store.reload(),store.reload()]);
  assert.equal(first,second);
  assert.equal(first.config.extension.includeHookEvents,true);
  assert.equal(observed,1);
  await writeFile(file,'agent: [\n');
  await assert.rejects(store.reload());
  assert.equal(store.getSnapshot(),first);
  unsubscribe();
  await writeFile(file,config);
  const restored=await store.reload();
  assert.equal(restored.version,first.version+1);
  assert.equal(observed,1);
});
