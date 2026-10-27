import assert from 'node:assert/strict';
import { readFileSync } from './W5-archive-inputs-20261026.mjs';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { join } from 'node:path';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const dir=join(root,'docs/plan/nonfrontend-conformance/W5/remediation');
const rows=f=>readFileSync(join(dir,f),'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length,1227);assert.equal(rows('coordination-requests.jsonl').length,651);assert.equal(rows('changes.jsonl').length,286);
const artifact='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/c4-current-integration-independent-20261026';
const review=JSON.parse(readFileSync(join(artifact,'receipt.json')));
assert.equal(review.receipts.length,6);
const report='reviews/c4-current-integration-independent-20261026.md';
const runs=review.receipts.map(r=>{
 assert.equal(r.exit_code,r.expected_code);assert.equal(r.natural_exit,true);assert.deepEqual(r.drift,[]);assert.deepEqual(r.author_changed,[]);
 assert.ok(!rows('runs.jsonl').some(x=>x.run_id===r.run_id));
 return {...r,receipt:join(artifact,r.check+'.receipt.json'),report};
});
const coordination=[{request_id:'W5-W6-C4-CURRENT-INTEGRATION-INDEPENDENT-20261026',status:'BOUNDED_CURRENT_FROZEN_ADAPTER_INDEPENDENT_ACCEPTED',
 report,receipt:join(artifact,'receipt.json'),author_candidate:review.author_roots.boundaries,
 result:'Exact1629 red0/1->same fixed1/1;boundaries2/2;W5 failure/phase supplement2/2;same-tree actual Web cancelled1/1;types0/0;all natural/source+author drift[]',
 PluginRuntime_author_boundary:'Byte-equal W4 R76 final-d;domain acceptance remains W4-owned',
 request62:'Read-only raw diagnostic/power evidence disposition;13 confirmed;historical timeout/SIGTERM remains failed;no exact historical instruction',
 alternate_retained_owner:'Controlled coverage integration accepted only within tested scope',wholeRegistryDrain:'Actual native Web cancelled accepted only within tested scope',
 whole_C4_pass:false,whole_clause_pass:false,parent_acceptance:0,final_unified_assembly_accepted:false,cross_chat_message_sent:false}];
for(const[f,values]of Object.entries({'runs.jsonl':runs,'coordination-requests.jsonl':coordination,'changes.jsonl':[{
 change_id:'W5-C4-CURRENT-INTEGRATION-INDEPENDENT-20261026',report,runs_added:6,coordination_added:1,new_raw_defects:0,production_edits:[],
 historical_reds_preserved:true,whole_clause_pass:false,parent_acceptance:0,goal_status:'active'}]})){
 const file=join(dir,f),last=readFileSync(file,'utf8').trimEnd().split('\n').at(-1);
 execFileSync('apply_patch',[],{input:'*** Begin Patch\n*** Update File: '+file+'\n@@\n '+last+'\n'+values.map(v=>'+'+JSON.stringify(v)+'\n').join('')+'*** End Patch\n'});
}
console.log(JSON.stringify({runs:rows('runs.jsonl').length,coordination:rows('coordination-requests.jsonl').length,changes:rows('changes.jsonl').length}));
