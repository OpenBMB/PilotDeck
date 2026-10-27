import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const base='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const author=path.join(base,'ao-producer-durable-wire-20261026');
const out=path.join(base,'ao-apply-producer-cold-wire-20261026');assert.equal(fs.existsSync(out),false);
assert.ok(fs.statfsSync(root).bavail*fs.statfsSync(root).bsize>=10*1024**3);
const manifest=JSON.parse(fs.readFileSync(path.join(author,'candidate.json')));
function snap(file){return{file,bytes:fs.readFileSync(file),mtime:fs.statSync(file,{bigint:true}).mtimeNs};}
function changed(rows){return rows.filter(r=>!r.bytes.equals(fs.readFileSync(r.file))||r.mtime!==fs.statSync(r.file,{bigint:true}).mtimeNs).map(r=>r.file);}
const preserved=[...manifest.inputs.map(r=>path.join(manifest.candidate,r.file)),path.join(author,'receipt.json'),path.join(author,'candidate.json')].map(snap);
fs.mkdirSync(out);const candidate=path.join(out,'candidate');execFileSync('cp',['-cR',manifest.candidate,candidate]);
const test='tests/nonfrontend-conformance/W5-ao-apply-producer-cold-wire-20261026.spec.ts';fs.copyFileSync(path.join(root,test),path.join(candidate,test),fs.constants.COPYFILE_EXCL);
const before=[...manifest.inputs.map(r=>path.join(candidate,r.file)),path.join(candidate,test)].map(snap);
const env={...process.env,TSX_DISABLE_CACHE:'1',NO_COLOR:'1',PILOTDECK_TELEMETRY_ENABLED:'0'};
for(const[key,d]of [['HOME','home'],['PILOT_HOME','pilot-home'],['TMPDIR','tmp'],['W5_ARTIFACT_ROOT','storage']]){env[key]=path.join(out,d);fs.mkdirSync(env[key]);}delete env.NODE_OPTIONS;
const setup={candidate,author,source_inputs:before.length,test,dependencies:manifest.dependencies,dependency_boundary:manifest.dependency_boundary,
 boundary:'Frozen AO producer-wire819 inputs plus one new W5 actual public apply producer/cold query assertion;no production overlay'};
fs.writeFileSync(path.join(out,'candidate.json'),JSON.stringify(setup,null,2)+'\n',{flag:'wx'});fs.copyFileSync(new URL(import.meta.url),path.join(out,'runner.mjs'));
const argv=['--import','tsx','--test','--test-concurrency=1','--test-timeout=30000',test],started_at=new Date().toISOString();
const result=spawnSync(process.execPath,argv,{cwd:candidate,env,encoding:'utf8',timeout:45000,maxBuffer:3*1024**2});const log=(result.stdout??'')+(result.stderr??'');
fs.writeFileSync(path.join(out,'test.log'),log,{flag:'wx'});
const counts=Object.fromEntries(['tests','pass','fail','cancelled','skipped'].map(k=>[k,Number(log.match(new RegExp('^# '+k+' (\\d+)$','m'))?.[1]??0)]));
const observations=fs.readdirSync(env.W5_ARTIFACT_ROOT).flatMap(name=>{const f=path.join(env.W5_ARTIFACT_ROOT,name,'apply-wire-observations.json');return fs.existsSync(f)?[JSON.parse(fs.readFileSync(f))]:[];});
const recordedEnv=Object.fromEntries(['HOME','PILOT_HOME','TMPDIR','W5_ARTIFACT_ROOT','TSX_DISABLE_CACHE','NO_COLOR','PILOTDECK_TELEMETRY_ENABLED'].map(key=>[key,env[key]]));
const receipt={run_id:'W5-AO-APPLY-PRODUCER-COLD-WIRE-20261026',...setup,command:[process.execPath,...argv],env_overrides:recordedEnv,started_at,finished_at:new Date().toISOString(),exit_code:result.status,signal:result.signal,error:result.error?.message,
 natural_exit:result.status!==null&&result.signal===null,counts,observations,drift:changed(before),author_changed:changed(preserved),production_edits:[],whole_clause_pass:false,parent_acceptance:0,independent_acceptance:false};
fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});console.log(log);console.log(JSON.stringify(receipt));
assert.equal(result.status,0);assert.equal(result.signal,null);assert.deepEqual(counts,{tests:1,pass:1,fail:0,cancelled:0,skipped:0});assert.deepEqual(receipt.drift,[]);assert.deepEqual(receipt.author_changed,[]);
