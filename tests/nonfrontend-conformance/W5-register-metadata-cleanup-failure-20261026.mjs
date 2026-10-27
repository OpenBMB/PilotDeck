import assert from 'node:assert/strict';
import fs from './W5-archive-inputs-20261026.mjs';
import path from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const dir=path.join(root,'docs/plan/nonfrontend-conformance/W5/remediation');
const rows=f=>fs.readFileSync(path.join(dir,f),'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length,1253);assert.equal(rows('coordination-requests.jsonl').length,670);assert.equal(rows('changes.jsonl').length,298);
const base='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/w6-metadata-cleanup-failure-independent-20261026';
const report='reviews/w6-metadata-cleanup-failure-independent-20261026.md';
const runs=['red','fixed'].map(stage=>{const receipt=path.join(base,stage,'receipt.json'),r=JSON.parse(fs.readFileSync(receipt));
 assert.equal(r.exit_code,stage==='red'?1:0);assert.equal(r.counts.pass,stage==='red'?0:1);
 assert.deepEqual(r.source_drift,[]);assert.deepEqual(r.candidate_drift,[]);
 return{...r,receipt,report,classification:stage==='red'?'INDEPENDENT_FAILED_MCP_METADATA_OBSERVATION_RED':'INDEPENDENT_FAILED_MCP_METADATA_RETAINED_REFUSAL_PASS'};});
const observation=JSON.parse(fs.readFileSync('/private/tmp/pd-w5-mofail-fixed-20261026/scenes/mcp-cleanup-failure/observations.json'));
assert.equal(observation.effects.stops,1);assert.equal(observation.effects.disposals,0);
assert.equal(observation.retained.stillBoundScopes[0].readiness,'releasing');
const common={report,whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false};
const coordination=[{...common,request_id:'W5-W6-METADATA-FAILED-MCP-INDEPENDENT-20261026',status:'EXACT_A_RED_B_RETAINED_FAILURE_OBSERVATION_INDEPENDENT_PASS',receipt:path.join(base,'receipt.json'),
 result:'Unchanged original mcp-cleanup-failure A0/1 natural1->B1/1 natural0,1643 inputs each,two production differences,drift[];releasing binding/original lease retained,stop1/dispose0,result_unknown and admission/dispose refusal without replay',
 request:'Consume bounded failed-MCP observation branch for new metadata repair;not successful cleanup/full union acceptance. Keep original PlanTodo requirement red,all-five AO source/review and corrected final candidate obligations.'}];
const changes=[{...common,change_id:'W5-W6-METADATA-FAILED-MCP-20261026',runs_added:2,coordination_added:1,new_behavior_runs:2,new_type_runs:0,new_raw_defects:0,production_edits:[],historical_reds_preserved:true,goal_status:'active'}];
for(const[f,values]of Object.entries({'runs.jsonl':runs,'coordination-requests.jsonl':coordination,'changes.jsonl':changes})){
 const full=path.join(dir,f),last=fs.readFileSync(full,'utf8').trimEnd().split('\n').at(-1);
 execFileSync('apply_patch',[],{input:`*** Begin Patch\n*** Update File: ${full}\n@@\n ${last}\n${values.map(v=>'+'+JSON.stringify(v)+'\n').join('')}*** End Patch\n`});
}
const note='2026-10-26 metadata failed-MCP independent supplement:unchanged original assertion A0/1 natural1->B1/1 natural0;1643 inputs each,exact same two production differences,source/candidate drift[]. B observes retained releasing session/original lease after stop error;stop1/dispose0,result_unknown and later admission/dispose refusal retained without replay. Report `reviews/w6-metadata-cleanup-failure-independent-20261026.md`;semantic cleanup remains failed,not successful release. No production/types/currentHTTP/QQ/provider/build/send. Ledger1255/671/299;original counts unchanged,parent0,whole_clause_pass=false,goal active. Original PlanTodo durable-query red,all-five AO review/input and exact final graph/candidate/Linux requirements remain;turn progress,no completion/exhaustion claim.';
for(const f of ['status.md','handoff.md','reviews/finite-remainder-disposition-20261026.md']){
 const full=path.join(dir,f),last=fs.readFileSync(full,'utf8').trimEnd().split('\n').at(-1);
 execFileSync('apply_patch',[],{input:`*** Begin Patch\n*** Update File: ${full}\n@@\n ${last}\n+\n+${note}\n*** End Patch\n`});
}
console.log(JSON.stringify({runs:rows('runs.jsonl').length,coordination:rows('coordination-requests.jsonl').length,changes:rows('changes.jsonl').length}));
