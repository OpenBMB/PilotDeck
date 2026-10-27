import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const base='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5',author=path.join(base,'ao-producer-durable-wire-20261026');
const producer=path.join(base,'r0503-automation-crash-recovery-b'),savedHome=path.join(producer,'automation-crash-OrNWxM');
const successor=process.argv.includes('--successor-b');
const originalAttempt=path.join(base,'ao-manual-quiescent-recovery-20261026');
const out=successor?originalAttempt+'-b':originalAttempt;assert.equal(fs.existsSync(out),false);
if(successor){const failed=JSON.parse(fs.readFileSync(path.join(originalAttempt,'receipt.json')));assert.equal(failed.exit_code,1);assert.equal(failed.counts.fail,1);assert.ok(fs.readFileSync(path.join(originalAttempt,'test.log'),'utf8').includes('manual-new-2.discovery'));}
assert.ok(fs.statfsSync(root).bavail*fs.statfsSync(root).bsize>=10*1024**3);
const manifest=JSON.parse(fs.readFileSync(path.join(author,'candidate.json')));
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):e.isFile()?[path.join(dir,e.name)]:[]);}
function snap(file){return{file,bytes:fs.readFileSync(file),mtime:fs.statSync(file,{bigint:true}).mtimeNs};}
function changed(rows){return rows.filter(r=>!r.bytes.equals(fs.readFileSync(r.file))||r.mtime!==fs.statSync(r.file,{bigint:true}).mtimeNs).map(r=>r.file);}
const old=JSON.parse(fs.readFileSync(path.join(producer,'receipt.json')));assert.equal(old.exit_code,0);
assert.ok(old.passing.includes('ok 1 - W5 3060 actual killed automation process recovers original Cron unknown and refuses original apply without replay'));
const preserved=[...files(savedHome),path.join(producer,'receipt.json'),path.join(producer,'test.log'),
  ...manifest.inputs.map(r=>path.join(manifest.candidate,r.file)),path.join(author,'candidate.json'),path.join(author,'receipt.json'),
  ...(successor?[path.join(originalAttempt,'receipt.json'),path.join(originalAttempt,'test.log'),path.join(originalAttempt,'candidate/tests/nonfrontend-conformance/W5-ao-manual-quiescent-recovery-20261026.spec.ts')]:[])].map(snap);
fs.mkdirSync(out);const candidate=path.join(out,'candidate'),home=path.join(out,'saved-home');
execFileSync('cp',['-cR',manifest.candidate,candidate]);execFileSync('cp',['-cR',savedHome,home]);
const test='tests/nonfrontend-conformance/W5-ao-manual-quiescent-recovery-20261026.spec.ts';fs.copyFileSync(path.join(root,test),path.join(candidate,test),fs.constants.COPYFILE_EXCL);
const before=[...manifest.inputs.map(r=>path.join(candidate,r.file)),path.join(candidate,test)].map(snap);
const env={...process.env,TSX_DISABLE_CACHE:'1',NO_COLOR:'1',PILOTDECK_TELEMETRY_ENABLED:'0',W5_AO_SAVED_HOME:home,
  W5_AO_ORIGINAL_PROJECT:path.join(savedHome,'project'),W5_AO_MAINTENANCE:path.join(out,'maintenance'),W5_AO_RECOVERY_OBSERVATIONS:path.join(out,'recovery-observations.json')};
for(const[key,d]of [['HOME','home'],['PILOT_HOME','pilot-home'],['TMPDIR','tmp']]){env[key]=path.join(out,d);fs.mkdirSync(env[key]);}delete env.NODE_OPTIONS;
const setup={candidate,author,producer_receipt:path.join(producer,'receipt.json'),original_native_home:savedHome,saved_home:home,
  source_inputs:before.length,test,dependencies:manifest.dependencies,external_mutable_dependencies:true,
  boundary:'Frozen AO reader819 plus one W5 private quiescent manual lock recovery exercise;original killed-owner proof reused,no signal/replay/live shared-home recovery;all original producer files retained'};
fs.writeFileSync(path.join(out,'candidate.json'),JSON.stringify(setup,null,2)+'\n',{flag:'wx'});fs.copyFileSync(new URL(import.meta.url),path.join(out,'runner.mjs'));
const argv=['--import','tsx','--test','--test-concurrency=1','--test-timeout=30000',test],started_at=new Date().toISOString();
const result=spawnSync(process.execPath,argv,{cwd:candidate,env,encoding:'utf8',timeout:45000,maxBuffer:3*1024**2}),log=(result.stdout??'')+(result.stderr??'');
fs.writeFileSync(path.join(out,'test.log'),log,{flag:'wx'});
const counts=Object.fromEntries(['tests','pass','fail','cancelled','skipped'].map(k=>[k,Number(log.match(new RegExp('^# '+k+' (\\d+)$','m'))?.[1]??0)]));
const receipt={run_id:'W5-AO-MANUAL-QUIESCENT-RECOVERY-20261026'+(successor?'-B':''),...setup,original_failed_receipt:successor?path.join(originalAttempt,'receipt.json'):undefined,command:[process.execPath,...argv],started_at,finished_at:new Date().toISOString(),
  exit_code:result.status,signal:result.signal,error:result.error?.message,natural_exit:result.status!==null&&result.signal===null,counts,
  observations:fs.existsSync(env.W5_AO_RECOVERY_OBSERVATIONS)?JSON.parse(fs.readFileSync(env.W5_AO_RECOVERY_OBSERVATIONS)):null,
  drift:changed(before),preservation_drift:changed(preserved),production_edits:[],independent_acceptance:false,whole_clause_pass:false,parent_acceptance:0};
fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});console.log(log);
console.log(JSON.stringify({run_id:receipt.run_id,exit_code:receipt.exit_code,signal:receipt.signal,counts,drift:receipt.drift,preservation_drift:receipt.preservation_drift}));
assert.equal(result.status,0);assert.equal(result.signal,null);assert.deepEqual(counts,{tests:1,pass:1,fail:0,cancelled:0,skipped:0});assert.deepEqual(receipt.drift,[]);assert.deepEqual(receipt.preservation_drift,[]);
