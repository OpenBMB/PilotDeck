import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const base='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5',author=path.join(base,'../W6/remediation/c4-restoration-boundaries-20261026');
const out=path.join(base,'ao-actual-user-busy-gate-20261026-c');assert.equal(fs.existsSync(out),false);
assert.ok(fs.statfsSync(root).bavail*fs.statfsSync(root).bsize>=10*1024**3);
const manifest=JSON.parse(fs.readFileSync(path.join(author,'inputs.json')));
function snap(file){return{file,bytes:fs.readFileSync(file),mtime:fs.statSync(file,{bigint:true}).mtimeNs};}
function changed(rows){return rows.filter(r=>!r.bytes.equals(fs.readFileSync(r.file))||r.mtime!==fs.statSync(r.file,{bigint:true}).mtimeNs).map(r=>r.file);}
const preserved=[...manifest.inputs.map(r=>path.join(manifest.candidate,r.file)),path.join(author,'result.json'),path.join(author,'inputs.json')].map(snap);
const aoAuthor=path.join(base,'ao-producer-durable-wire-20261026/candidate');
for(const file of ['src/always-on/runtime/AlwaysOnRuntime.ts','src/always-on/runtime/DiscoveryScheduler.ts'])
  assert.ok(fs.readFileSync(path.join(manifest.candidate,file)).equals(fs.readFileSync(path.join(aoAuthor,file))),file);
fs.mkdirSync(out);const candidate=path.join(out,'candidate');execFileSync('cp',['-cR',manifest.candidate,candidate]);
const test='tests/nonfrontend-conformance/W5-ao-actual-user-busy-gate-20261026.spec.ts';fs.copyFileSync(path.join(root,test),path.join(candidate,test),fs.constants.COPYFILE_EXCL);
const before=[...manifest.inputs.map(r=>path.join(candidate,r.file)),path.join(candidate,test)].map(snap);
const env={...process.env,TSX_DISABLE_CACHE:'1',NO_COLOR:'1',PILOTDECK_TELEMETRY_ENABLED:'0'};
for(const[key,d]of [['HOME','home'],['PILOT_HOME','pilot-home'],['TMPDIR','tmp'],['W5_ARTIFACT_ROOT','storage']]){env[key]=path.join(out,d);fs.mkdirSync(env[key]);}delete env.NODE_OPTIONS;
const setup={candidate,author,source_inputs:before.length,test,dependencies:manifest.dependencies,dependency_boundary:manifest.dependency_boundary,
  boundary:'Existing complete frozen1629 runtime including AgentLoop sidecar plus one W5 actual user/native busy admission test;AO Runtime/Scheduler directly equal earlier AO reader;DiscoveryFire only selected execute/report key helper extraction differs;no production overlay;no C4/union acceptance'};
fs.writeFileSync(path.join(out,'candidate.json'),JSON.stringify(setup,null,2)+'\n',{flag:'wx'});fs.copyFileSync(new URL(import.meta.url),path.join(out,'runner.mjs'));
const argv=['--import','tsx','--test','--test-concurrency=1','--test-timeout=30000',test],started_at=new Date().toISOString();
const result=spawnSync(process.execPath,argv,{cwd:candidate,env,encoding:'utf8',timeout:45000,maxBuffer:3*1024**2}),log=(result.stdout??'')+(result.stderr??'');
fs.writeFileSync(path.join(out,'test.log'),log,{flag:'wx'});
const counts=Object.fromEntries(['tests','pass','fail','cancelled','skipped'].map(k=>[k,Number(log.match(new RegExp('^# '+k+' (\\d+)$','m'))?.[1]??0)]));
const observations=fs.readdirSync(env.W5_ARTIFACT_ROOT).flatMap(d=>{const f=path.join(env.W5_ARTIFACT_ROOT,d,'busy-observations.json');return fs.existsSync(f)?[JSON.parse(fs.readFileSync(f))]:[];});
const receipt={run_id:'W5-AO-ACTUAL-USER-BUSY-GATE-20261026-C',...setup,command:[process.execPath,...argv],started_at,finished_at:new Date().toISOString(),
  exit_code:result.status,signal:result.signal,error:result.error?.message,natural_exit:result.status!==null&&result.signal===null,counts,observations,
  drift:changed(before),author_changed:changed(preserved),production_edits:[],independent_acceptance:false,whole_clause_pass:false,parent_acceptance:0};
fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});console.log(log);
console.log(JSON.stringify({run_id:receipt.run_id,exit_code:receipt.exit_code,signal:receipt.signal,counts,drift:receipt.drift,author_changed:receipt.author_changed}));
assert.equal(result.status,0);assert.equal(result.signal,null);assert.deepEqual(counts,{tests:1,pass:1,fail:0,cancelled:0,skipped:0});assert.deepEqual(receipt.drift,[]);assert.deepEqual(receipt.author_changed,[]);
