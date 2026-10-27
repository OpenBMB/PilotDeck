import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const base='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const author=path.join(base,'W6/remediation/c4-restoration-boundaries-20261026');
const previous=path.join(base,'W5/c4-current-integration-independent-20261026');
const out=path.join(base,'W5/c4-current-native-failure-independent-20261026');
assert.equal(fs.existsSync(out),false);
assert.ok(fs.statfsSync(root).bavail*fs.statfsSync(root).bsize>=10*1024**3);
const manifest=JSON.parse(fs.readFileSync(path.join(author,'inputs.json')));
function snap(file){return{file,bytes:fs.readFileSync(file),mtime:fs.statSync(file,{bigint:true}).mtimeNs};}
function changed(rows){return rows.filter(r=>!r.bytes.equals(fs.readFileSync(r.file))||r.mtime!==fs.statSync(r.file,{bigint:true}).mtimeNs).map(r=>r.file);}
const preserved=[...manifest.inputs.map(r=>r.copy),...fs.readdirSync(author).map(f=>path.join(author,f)).filter(f=>fs.statSync(f).isFile()),path.join(previous,'receipt.json')].map(snap);
fs.mkdirSync(out);const candidate=path.join(out,'PilotDeck');execFileSync('cp',['-cR',manifest.candidate,candidate]);
assert.equal(manifest.inputs.length,1629);
const before=manifest.inputs.map(r=>{const file=path.join(candidate,r.file);assert.ok(fs.readFileSync(file).equals(fs.readFileSync(r.copy)));return snap(file);});
for(const d of ['home','tmp','scenes','web'])fs.mkdirSync(path.join(out,d));
const env={...manifest.env,HOME:path.join(out,'home'),TMPDIR:path.join(out,'tmp'),W6_OWNER_ARTIFACT:path.join(out,'scenes'),W8_SPLIT_C5:'1',W8_NATIVE_ARTIFACT:path.join(out,'web')};
delete env.NODE_OPTIONS;
const argv=['--import','tsx','--test','--test-concurrency=1','--test-timeout=90000','--test-name-pattern=cancelled-rebuild-failure$','tests/nonfrontend-conformance/W8-native-delete-split.spec.mjs'];
const setup={author,candidate,frozen_inputs:1629,executable:manifest.executable,argv,env,dependencies:manifest.dependencies,external_mutable_dependencies:true,
 boundary:'Exact current C4 boundaries1629;unchanged original Web/Gateway worker/oracle;only missing native wholeRegistryDrain cancellation rebuild failure selected;no alternate-branch substitution'};
fs.writeFileSync(path.join(out,'candidate.json'),JSON.stringify(setup,null,2)+'\n',{flag:'wx'});fs.copyFileSync(new URL(import.meta.url),path.join(out,'runner.mjs'));
const started_at=new Date().toISOString();
const result=spawnSync(manifest.executable,argv,{cwd:candidate,env,encoding:'utf8',timeout:100000,maxBuffer:4*1024**2});
const log=(result.stdout??'')+(result.stderr??'');
fs.writeFileSync(path.join(out,'stdout.log'),result.stdout??'',{flag:'wx'});fs.writeFileSync(path.join(out,'stderr.log'),result.stderr??'',{flag:'wx'});
const counts=Object.fromEntries(['tests','pass','fail','cancelled','skipped'].map(k=>[k,Number(log.match(new RegExp('^# '+k+' (\\d+)$','m'))?.[1]??0)]));
const scene=path.join(out,'web/cancelled-rebuild-failure');const read=name=>fs.existsSync(path.join(scene,name))?JSON.parse(fs.readFileSync(path.join(scene,name))):null;
const receipt={run_id:'W5-C4-CURRENT-NATIVE-FAILURE-INDEPENDENT-20261026',...setup,started_at,finished_at:new Date().toISOString(),exit_code:result.status,signal:result.signal,error:result.error?.message,
 natural_exit:result.status!==null&&result.signal===null,counts,observations:read('observations.json'),gateway:read('gateway-observations.json'),cleanup:read('cleanup.json'),
 drift:changed(before),author_changed:changed(preserved),production_edits:[],whole_C4_pass:false,whole_clause_pass:false,parent_acceptance:0};
fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(receipt));
assert.equal(result.status,0,log);assert.equal(result.signal,null);assert.equal(result.error,undefined);
assert.deepEqual(counts,{tests:1,pass:1,fail:0,cancelled:0,skipped:0});assert.deepEqual(receipt.drift,[]);assert.deepEqual(receipt.author_changed,[]);
assert.equal(receipt.observations.durableFences,1);assert.equal(receipt.observations.ownerState,'result_unknown');assert.equal(receipt.observations.ownerStage,'cancelled');
assert.equal(receipt.gateway.finish,'result_unknown');assert.equal(receipt.gateway.admissionRefused,true);assert.equal(receipt.cleanup.modelRequests,0);assert.equal(receipt.cleanup.signalFallback,false);
