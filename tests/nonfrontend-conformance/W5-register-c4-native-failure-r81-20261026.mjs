import assert from 'node:assert/strict';
import { readFileSync } from './W5-archive-inputs-20261026.mjs';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { join } from 'node:path';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const dir=join(root,'docs/plan/nonfrontend-conformance/W5/remediation');const rows=f=>readFileSync(join(dir,f),'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length,1233);assert.equal(rows('coordination-requests.jsonl').length,652);assert.equal(rows('changes.jsonl').length,287);
const artifact='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/c4-current-native-failure-independent-20261026';
const receipt=join(artifact,'receipt.json'),r=JSON.parse(readFileSync(receipt));
assert.equal(r.exit_code,0);assert.equal(r.natural_exit,true);assert.equal(r.counts.pass,1);assert.deepEqual(r.drift,[]);assert.deepEqual(r.author_changed,[]);
const r81path='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W4/remediation/R81-cron-event-final-c-1147/receipt.json';const r81=JSON.parse(readFileSync(r81path));
assert.equal(r81.stages.length,3);for(const stage of r81.stages){assert.equal(stage.exit_code,0);assert.equal(stage.natural_exit,true);}
assert.equal(r81.types.diagnostics,0);for(const key of ['source_drift','type_source_drift','preservation_drift'])assert.deepEqual(r81[key],[]);
const report='reviews/c4-native-failure-r81-consumed-20261026.md';
const coordination=[{request_id:'W5-C4-CURRENT-NATIVE-FAILURE-INDEPENDENT-20261026',status:'BOUNDED_CURRENT_NATIVE_WHOLE_REGISTRY_FAILURE_INDEPENDENT_ACCEPTED',receipt,report,
 result:'Exact current1629 actual separate Web/Gateway/plugin cancelled-rebuild-failure1/1 natural0;unknown/fence1/admission refused/original cleanup refusal retained;source+author drift[]',whole_C4_pass:false,whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false},
 {request_id:'W5-W4-R81-CRON-FINAL-C-CONSUMED-20261026',status:'ORIGINAL_CRON_EVENT_REQUIREMENT_BOUNDED_INDEPENDENT_CLOSED_EXACT_C',receipt:r81path,report,
 original_request:'W5-CRON-RUN-EVENT-PROJECTION-REPAIR-INDEPENDENT-20261026',candidate:r81.author+'/candidate',
 roots:['src/cron/storage/CronEntitySource.ts','src/cron/storage/CronTaskStore.ts','src/cron/storage/JsonlSource.ts'],
 result:'W4 exact-c3/3,cold reader1/1,public gaps1/1,types0/1343;773 author inputs;current roots equal;zero duplicate W5 run/type credit',
 routing:'Coordinator consume frozen Cron delivery alongside W5 current C4 review for W6 final union;no worker send or selector edit',
 full_assembly_accepted:false,whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false}];
for(const[f,values]of Object.entries({'runs.jsonl':[{...r,receipt,report,classification:'CURRENT_NATIVE_C4_FAILURE_INDEPENDENT_PASS'}],'coordination-requests.jsonl':coordination,'changes.jsonl':[{
 change_id:'W5-C4-NATIVE-FAILURE-R81-CONSUMED-20261026',report,runs_added:1,coordination_added:2,new_raw_defects:0,production_edits:[],duplicate_review_credit:0,historical_reds_preserved:true,whole_clause_pass:false,parent_acceptance:0,goal_status:'active'}]})){
 const file=join(dir,f),last=readFileSync(file,'utf8').trimEnd().split('\n').at(-1);
 execFileSync('apply_patch',[],{input:'*** Begin Patch\n*** Update File: '+file+'\n@@\n '+last+'\n'+values.map(v=>'+'+JSON.stringify(v)+'\n').join('')+'*** End Patch\n'});
}
console.log(JSON.stringify({runs:rows('runs.jsonl').length,coordination:rows('coordination-requests.jsonl').length,changes:rows('changes.jsonl').length}));
