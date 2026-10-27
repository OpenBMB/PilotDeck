import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const dir=path.join(root,'docs/plan/nonfrontend-conformance/W5/remediation');
const rows=f=>fs.readFileSync(path.join(dir,f),'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length,1251);assert.equal(rows('coordination-requests.jsonl').length,669);assert.equal(rows('changes.jsonl').length,297);
const base='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/w6-metadata-observation-independent-20261026/c4-boundaries';
const report='reviews/w6-metadata-c4-boundaries-independent-20261026.md';
const runs=['boundaries','failure-expiry'].map(id=>{const receipt=path.join(base,id+'.json'),r=JSON.parse(fs.readFileSync(receipt));
  assert.equal(r.exit_code,0);assert.equal(r.counts.pass,2);assert.deepEqual(r.source_drift,[]);assert.deepEqual(r.candidate_drift,[]);
  return{...r,receipt,report,classification:'INDEPENDENT_EXACT_B_METADATA_NEIGHBOR_C4_GATES_PASS'};});
const common={report,whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false};
const coordination=[{...common,request_id:'W5-W6-METADATA-C4-BOUNDARIES-INDEPENDENT-20261026',status:'EXACT_B_METADATA_NEIGHBOR_C4_2_PLUS_2_INDEPENDENT_PASS',receipt:path.join(base,'receipt.json'),
 result:'Same1643 B clone as metadata active-MCP review;unchanged original C4 boundaries2/2 and failure-expiry2/2 natural0;external admission,wrong binding/phase,failed cleanup fence and expired async context retained;source/candidate drift[]',
 request:'Consume bounded metadata+C4 neighboring evidence only;PlanTodo original cold durable-query red,all-five AO input/review and corrected final candidate remain open.'}];
const changes=[{...common,change_id:'W5-W6-METADATA-C4-BOUNDARIES-20261026',runs_added:2,coordination_added:1,new_behavior_runs:2,new_type_runs:0,new_raw_defects:0,production_edits:[],historical_reds_preserved:true,goal_status:'active'}];
for(const[f,values]of Object.entries({'runs.jsonl':runs,'coordination-requests.jsonl':coordination,'changes.jsonl':changes})){
 const full=path.join(dir,f),last=fs.readFileSync(full,'utf8').trimEnd().split('\n').at(-1);
 execFileSync('apply_patch',[],{input:`*** Begin Patch\n*** Update File: ${full}\n@@\n ${last}\n${values.map(v=>'+'+JSON.stringify(v)+'\n').join('')}*** End Patch\n`});
}
const note='2026-10-26 exact B metadata neighboring C4 independent supplement:original boundaries2/2 and original failure/expiry2/2 natural0 on same1643 fixed clone as active-MCP metadata review;source/candidate drift[]. Report `reviews/w6-metadata-c4-boundaries-independent-20261026.md`;owner/runtime/target/operation,external admission,failed cleanup fence and expired async context remain guarded. No production/types/currentHTTP/build/provider/cross-chat action. PlanTodo original cold durable-source0/1 and all-five AO independent/input/final same-candidate remain open. Ledger1253/670/298;original counts unchanged,parent0,whole_clause_pass=false,goal active.';
for(const f of ['status.md','handoff.md','reviews/finite-remainder-disposition-20261026.md']){
 const full=path.join(dir,f),last=fs.readFileSync(full,'utf8').trimEnd().split('\n').at(-1);
 execFileSync('apply_patch',[],{input:`*** Begin Patch\n*** Update File: ${full}\n@@\n ${last}\n+\n+${note}\n*** End Patch\n`});
}
console.log(JSON.stringify({runs:rows('runs.jsonl').length,coordination:rows('coordination-requests.jsonl').length,changes:rows('changes.jsonl').length}));
