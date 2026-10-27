import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const base='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const author=path.join(base,'ao-producer-durable-wire-20261026'),producer=path.join(base,'r3300-ao-manager-timer-four-phase-20261025-a');
const savedHome=path.join(producer,'manager-timer-four-2CC5CF'),out=path.join(base,'ao-timer-saved-phase-wire-20261026-d');assert.equal(fs.existsSync(out),false);
assert.ok(fs.statfsSync(root).bavail*fs.statfsSync(root).bsize>=10*1024**3);
const manifest=JSON.parse(fs.readFileSync(path.join(author,'candidate.json')));
function snap(file){return{file,bytes:fs.readFileSync(file),mtime:fs.statSync(file,{bigint:true}).mtimeNs};}
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):e.isFile()?[path.join(dir,e.name)]:[]);}
function changed(rows){return rows.filter(r=>!r.bytes.equals(fs.readFileSync(r.file))||r.mtime!==fs.statSync(r.file,{bigint:true}).mtimeNs).map(r=>r.file);}
const preserved=[...files(savedHome),...['candidate.json','receipt.json','test.log'].map(f=>path.join(producer,f)),
  ...manifest.inputs.map(r=>path.join(manifest.candidate,r.file)),path.join(author,'receipt.json'),path.join(author,'candidate.json')].map(snap);
const diagnostic=fs.readFileSync(path.join(producer,'test.log'),'utf8').split('\n').find(line=>line.startsWith('# {"requests":'));
const original=JSON.parse(diagnostic.slice(2));assert.equal(original.requests.length,4);assert.equal(original.actualTimer,true);
const eventsFile=files(path.join(savedHome,'always-on/projects')).find(file=>path.basename(file)==='events.jsonl');
original.nativeProject=JSON.parse(fs.readFileSync(eventsFile,'utf8').trim().split('\n')[0]).projectKey;
fs.mkdirSync(out);const candidate=path.join(out,'candidate'),home=path.join(out,'saved-home');
execFileSync('cp',['-cR',manifest.candidate,candidate]);execFileSync('cp',['-cR',savedHome,home]);
const projectMarker=path.join(home,'projects',path.basename(path.dirname(eventsFile)));fs.mkdirSync(projectMarker,{recursive:true});
fs.writeFileSync(path.join(projectMarker,'.cwd'),original.nativeProject,{flag:'wx'});
const test='tests/nonfrontend-conformance/W5-ao-timer-saved-phase-wire-20261026.spec.ts';fs.copyFileSync(path.join(root,test),path.join(candidate,test),fs.constants.COPYFILE_EXCL);
const before=[...manifest.inputs.map(r=>path.join(candidate,r.file)),path.join(candidate,test)].map(snap);
const requests=path.join(out,'original-timer-requests.json'),config=path.join(out,'query-config.json');
fs.writeFileSync(requests,JSON.stringify(original,null,2)+'\n',{flag:'wx'});
fs.writeFileSync(config,JSON.stringify({schemaVersion:1,agent:{model:'test/test',interactionProfile:'headless'},modules:{skills:{enabled:false}},
  extension:{builtinPluginsEnabled:{funasr:false}},model:{providers:{test:{protocol:'openai',url:'http://127.0.0.1:1',apiKey:'fixture',models:{test:{}}}}}})+'\n',{flag:'wx'});
const env={...process.env,TSX_DISABLE_CACHE:'1',NO_COLOR:'1',PILOTDECK_TELEMETRY_ENABLED:'0',W5_AO_SAVED_HOME:home,W5_AO_TIMER_REQUESTS:requests,
  W5_AO_QUERY_CONFIG:config,W5_AO_WIRE_OBSERVATIONS:path.join(out,'wire-observations.json')};
for(const[key,d]of [['HOME','home'],['PILOT_HOME','pilot-home'],['TMPDIR','tmp']]){env[key]=path.join(out,d);fs.mkdirSync(env[key]);}delete env.NODE_OPTIONS;
const setup={candidate,author,producer_receipt:path.join(producer,'receipt.json'),original_native_home:savedHome,saved_home:home,
  source_inputs:before.length,test,dependencies:manifest.dependencies,dependency_boundary:manifest.dependency_boundary,
  boundary:'Frozen AO reader819 plus one W5 test;private APFS clone of original real timer native home;original project identity and four captured session keys retained;Gateway project-registration marker added outside native AO facts;no producer replay'};
fs.writeFileSync(path.join(out,'candidate.json'),JSON.stringify(setup,null,2)+'\n',{flag:'wx'});fs.copyFileSync(new URL(import.meta.url),path.join(out,'runner.mjs'));
const argv=['--import','tsx','--test','--test-concurrency=1','--test-timeout=30000',test],started_at=new Date().toISOString();
const result=spawnSync(process.execPath,argv,{cwd:candidate,env,encoding:'utf8',timeout:45000,maxBuffer:3*1024**2}),log=(result.stdout??'')+(result.stderr??'');
fs.writeFileSync(path.join(out,'test.log'),log,{flag:'wx'});
const counts=Object.fromEntries(['tests','pass','fail','cancelled','skipped'].map(k=>[k,Number(log.match(new RegExp('^# '+k+' (\\d+)$','m'))?.[1]??0)]));
const receipt={run_id:'W5-AO-TIMER-SAVED-PHASE-WIRE-20261026-D',...setup,command:[process.execPath,...argv],started_at,finished_at:new Date().toISOString(),
  exit_code:result.status,signal:result.signal,error:result.error?.message,natural_exit:result.status!==null&&result.signal===null,counts,
  observations:fs.existsSync(env.W5_AO_WIRE_OBSERVATIONS)?JSON.parse(fs.readFileSync(env.W5_AO_WIRE_OBSERVATIONS)):null,
  drift:changed(before),preservation_drift:changed(preserved),producer_rerun:false,production_edits:[],independent_acceptance:false,whole_clause_pass:false,parent_acceptance:0};
fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});console.log(log);
console.log(JSON.stringify({run_id:receipt.run_id,exit_code:receipt.exit_code,signal:receipt.signal,counts,drift:receipt.drift,preservation_drift:receipt.preservation_drift}));
assert.equal(result.status,0);assert.equal(result.signal,null);assert.deepEqual(counts,{tests:1,pass:1,fail:0,cancelled:0,skipped:0});assert.deepEqual(receipt.drift,[]);assert.deepEqual(receipt.preservation_drift,[]);
