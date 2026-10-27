import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const base='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5',author=path.join(base,'ao-producer-durable-wire-20261026');
const out=path.join(base,'ao-all-phase-session-repair-20261026');assert.equal(fs.existsSync(out),false);
assert.ok(fs.statfsSync(root).bavail*fs.statfsSync(root).bsize>=10*1024**3);
const manifest=JSON.parse(fs.readFileSync(path.join(author,'candidate.json')));
const roots=['src/always-on/protocol/phaseSessionKey.ts','src/always-on/storage/AlwaysOnEntitySource.ts','src/always-on/runtime/DiscoveryFire.ts'];
const test='tests/nonfrontend-conformance/W5-ao-all-phase-session-repair-20261026.spec.ts';
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):e.isFile()?[path.join(dir,e.name)]:[]);}
function snap(file){return{file,bytes:fs.readFileSync(file),mtime:fs.statSync(file,{bigint:true}).mtimeNs};}
function changed(rows){return rows.filter(r=>!r.bytes.equals(fs.readFileSync(r.file))||r.mtime!==fs.statSync(r.file,{bigint:true}).mtimeNs).map(r=>r.file);}
const timer=path.join(base,'r3300-ao-manager-timer-four-phase-20261025-a'),timerHome=path.join(timer,'manager-timer-four-2CC5CF');
const timerRequests=JSON.parse(fs.readFileSync(path.join(timer,'test.log'),'utf8').split('\n').find(l=>l.startsWith('# {"requests":')).slice(2)).requests;
const apply=path.join(base,'ao-apply-producer-cold-wire-20261026');
const applyReceipt=JSON.parse(fs.readFileSync(path.join(apply,'receipt.json'))),applyHome=path.dirname(applyReceipt.observations[0].native[0].projectKey);
const originalHomes=[timerHome,applyHome],nativeProject=home=>JSON.parse(fs.readFileSync(files(path.join(home,'always-on/projects')).find(f=>path.basename(f)==='events.jsonl'),'utf8').trim().split('\n')[0]).projectKey;
const preserved=[...originalHomes.flatMap(files),...manifest.inputs.map(r=>path.join(manifest.candidate,r.file)),...roots.map(f=>path.join(root,f)),
  path.join(timer,'receipt.json'),path.join(timer,'test.log'),path.join(apply,'receipt.json')].map(snap);
fs.mkdirSync(out);fs.copyFileSync(new URL(import.meta.url),path.join(out,'runner.mjs'));
const stages=[];
for(const stage of ['red','fixed']){
  const stageOut=path.join(out,stage);fs.mkdirSync(stageOut);const candidate=path.join(stageOut,'candidate');execFileSync('cp',['-cR',manifest.candidate,candidate]);
  fs.copyFileSync(path.join(root,test),path.join(candidate,test),fs.constants.COPYFILE_EXCL);
  if(stage==='fixed')for(const f of roots)fs.copyFileSync(path.join(root,f),path.join(candidate,f));
  const before=[...manifest.inputs.map(r=>path.join(candidate,r.file)),path.join(candidate,test)].map(snap),cases=[];
  for(const[index,original]of originalHomes.entries()){
    const home=path.join(stageOut,'native-'+index);execFileSync('cp',['-cR',original,home]);
    const projectKey=nativeProject(original),nativeDir=files(path.join(original,'always-on/projects')).find(f=>path.basename(f)==='events.jsonl');
    const marker=path.join(home,'projects',path.basename(path.dirname(nativeDir)));fs.mkdirSync(marker,{recursive:true});fs.writeFileSync(path.join(marker,'.cwd'),projectKey);
    cases.push({name:index===0?'original-timer':'original-apply',home,projectKey,parent:index===0?'timer-parent':applyReceipt.observations[0].parent,
      sessions:index===0?timerRequests.map(r=>r.sessionKey):[applyReceipt.observations[0].result.sessionKey]});
  }
  const casesFile=path.join(stageOut,'cases.json'),config=path.join(stageOut,'query-config.json');
  fs.writeFileSync(casesFile,JSON.stringify(cases,null,2)+'\n');
  fs.writeFileSync(config,JSON.stringify({schemaVersion:1,agent:{model:'test/test',interactionProfile:'headless'},modules:{skills:{enabled:false}},extension:{builtinPluginsEnabled:{funasr:false}},model:{providers:{test:{protocol:'openai',url:'http://127.0.0.1:1',apiKey:'fixture',models:{test:{}}}}}}));
  const env={...process.env,TSX_DISABLE_CACHE:'1',NO_COLOR:'1',PILOTDECK_TELEMETRY_ENABLED:'0',W5_AO_ALL_PHASE_CASES:casesFile,
    W5_AO_QUERY_CONFIG:config,W5_AO_ALL_PHASE_OBSERVATIONS:path.join(stageOut,'observations.json')};
  for(const[key,d]of [['HOME','home'],['PILOT_HOME','pilot-home'],['TMPDIR','tmp']]){env[key]=path.join(stageOut,d);fs.mkdirSync(env[key]);}delete env.NODE_OPTIONS;
  const argv=['--import','tsx','--test','--test-concurrency=1','--test-timeout=30000',test],started_at=new Date().toISOString();
  const result=spawnSync(process.execPath,argv,{cwd:candidate,env,encoding:'utf8',timeout:45000,maxBuffer:3*1024**2}),log=(result.stdout??'')+(result.stderr??'');fs.writeFileSync(path.join(stageOut,'test.log'),log);
  const counts=Object.fromEntries(['tests','pass','fail','cancelled','skipped'].map(k=>[k,Number(log.match(new RegExp('^# '+k+' (\\d+)$','m'))?.[1]??0)]));
  const receipt={run_id:'W5-AO-ALL-PHASE-SESSION-'+stage.toUpperCase()+'-20261026',stage,candidate,source_inputs:before.length,test,roots:stage==='fixed'?roots:[],command:[process.execPath,...argv],started_at,finished_at:new Date().toISOString(),
    exit_code:result.status,signal:result.signal,counts,drift:changed(before),preservation_drift:changed(preserved),
    observations:fs.existsSync(env.W5_AO_ALL_PHASE_OBSERVATIONS)?JSON.parse(fs.readFileSync(env.W5_AO_ALL_PHASE_OBSERVATIONS)):null,
    dependencies:manifest.dependencies,external_mutable_dependencies:true,whole_clause_pass:false,parent_acceptance:0};
  fs.writeFileSync(path.join(stageOut,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');stages.push(receipt);
  console.log(JSON.stringify({stage,exit_code:result.status,counts,drift:receipt.drift,preservation_drift:receipt.preservation_drift}));
  if(result.status!==(stage==='red'?1:0))console.log(log);
  assert.equal(result.status,stage==='red'?1:0);assert.equal(result.signal,null);assert.deepEqual(receipt.drift,[]);assert.deepEqual(receipt.preservation_drift,[]);
  assert.equal(counts.tests,2);assert.equal(counts.pass,stage==='red'?0:2);
}
const ts=createRequire(import.meta.url)('typescript'),candidate=stages[1].candidate;
const config=ts.readConfigFile(path.join(root,'tsconfig.json'),ts.sys.readFile),parsed=ts.parseJsonConfigFileContent(config.config,ts.sys,candidate);
const program=ts.createProgram(roots.slice(0,2).map(f=>path.join(candidate,f)),{...parsed.options,noEmit:true,incremental:false,baseUrl:candidate});
const diagnostics=[...parsed.errors,...ts.getPreEmitDiagnostics(program)],types={diagnostics:diagnostics.length,sources:program.getSourceFiles().length,
  roots:roots.slice(0,2),messages:diagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,'\n'))};
fs.writeFileSync(path.join(out,'types.json'),JSON.stringify(types,null,2)+'\n');
fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify({stages:stages.map(r=>({run_id:r.run_id,candidate:r.candidate,exit_code:r.exit_code,counts:r.counts})),roots,types,preservation_drift:changed(preserved),whole_clause_pass:false,parent_acceptance:0},null,2)+'\n');
console.log(JSON.stringify({types}));assert.equal(diagnostics.length,0);assert.deepEqual(changed(preserved),[]);
