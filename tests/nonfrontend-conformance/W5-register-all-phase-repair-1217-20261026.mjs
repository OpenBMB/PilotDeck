import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const dir=join(root,'docs/plan/nonfrontend-conformance/W5/remediation'),rows=f=>fs.readFileSync(join(dir,f),'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length,1245);assert.equal(rows('coordination-requests.jsonl').length,659);assert.equal(rows('changes.jsonl').length,293);
const base='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5',repair=join(base,'ao-all-phase-session-repair-20261026');
const report='reviews/mandatory-repair-current-1217-20261026.md';
const manualPath=join(base,'ao-manual-quiescent-recovery-20261026/receipt.json'),manual=JSON.parse(fs.readFileSync(manualPath));
assert.equal(manual.exit_code,1);assert.deepEqual(manual.drift,[]);assert.deepEqual(manual.preservation_drift,[]);
const runs=[{...manual,receipt:manualPath,report,classification:'FAILED_PRIVATE_MANUAL_RECOVERY_UUID_HARNESS_PAUSED_BY_COORDINATOR_1217'}];
for(const stage of ['red','fixed']){
  const receipt=join(repair,stage,'receipt.json'),raw=JSON.parse(fs.readFileSync(receipt));
  assert.equal(raw.exit_code,stage==='red'?1:0);assert.equal(raw.counts.pass,stage==='red'?0:2);assert.deepEqual(raw.drift,[]);assert.deepEqual(raw.preservation_drift,[]);
  runs.push({...raw,receipt,report,classification:stage==='red'?'ALL_PHASE_ORIGINAL_REQUIREMENT_RED_PRESERVED':'AUTHORIZED_ALL_PHASE_MAPPING_REPAIR_AUTHOR_PASS',
    type_receipts:[join(repair,'types.json'),join(repair,'types-successor.json')],additional_review_type_input:'src/always-on/protocol/types.ts',review_inputs:821});
}
assert.equal(JSON.parse(fs.readFileSync(join(repair,'types-successor.json'))).diagnostics,0);
for(const file of runs[2].roots)assert.ok(fs.readFileSync(join(root,file)).equals(fs.readFileSync(join(runs[2].candidate,file))),file);
const coord=[{request_id:'W5-AO-ALL-PHASE-MAPPING-1217-20261026',status:'AUTHORIZED_W5_PRODUCTION_REPAIR_AUTHOR_PASS_EXACT_W4_REVIEW_W6_DELIVERY',
  report,receipt:runs[2].receipt,candidate:runs[2].candidate,roots:runs[2].roots,
  request:'W4 review exact three-root successor old0/2->fixed2/2,types0/214;W6 include these roots in named final candidate,superseding execute/report-only AO source. Actual saved discovery/workspace/apply keys now resolve original phase admission;negative scopes/phase/missing controls retained. Do not accept prior explicit incomplete evidence as implemented mapping or author pass as final union.',
  whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false},
 {request_id:'W5-PLAN-TODO-DURABLE-SOURCE-OWNER-1217-20261026',status:'EXACT_CROSS_OWNER_REQUIRED_IMPLEMENTATION_REQUEST',report,
  owner:'W1 shared transcript/query;W4 native reader/dispose review;W6 root resolver/final candidate',
  original_clauses:['plan-todo/CALL/BOUNDARY','plan-todo/LIFE/BOUNDARY','plan-todo/PERSIST/BOUNDARY','plan-todo/ENTITY/BOUNDARY'],
  paths:['src/plan-todo/runtime/NativePlanTodoRuntime.ts','src/session/events/SessionEntitySource.ts','src/cli/createLocalGateway.ts'],
  insufficiency:'Native writer commits plan_todo_plan_changed/written/progressed but SessionEntitySource advertises/projects no plan-todo;only runtime-live serves plan-todo and cannot prove cold durable query/retention. RQ41 close/nativeTCP and queued input do not close this source.',
  request:'W1/W4 add or bind read-only durable PlanTodo original transcript projection using original entryId/sequence/timestamp/session/turn/runtimeCommit receipt;reuse scope/auth/anchored paging;declare diagnostics/sequence/retention gaps;no new authoritative store/tool replay. W6 include exact source and test actual native committed mutation->drain->fresh SDK query with stable IDs/no model replay in final candidate.',
  whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false},
 {request_id:'W5-ACTUAL-AGENTLOOP-THREE-SCENES-W4-1217-20261026',status:'EXACT_EXISTING_AUTHOR_RECEIPTS_NONAUTHOR_REVIEW_REQUESTED_NO_RERUN',report,
  receipts:['ao-actual-user-busy-gate-20261026-c','ao-apply-actual-agentloop-20261026-b','ao-standalone-apply-actual-agentloop-20261026'].map(d=>join(base,d,'receipt.json')),
  request:'W4 finite review actual user native busy admission1/1,enabled public actual apply project effect1/1,disabled standalone1/1;1630 existing frozen inputs each. Deterministic host models/no external provider. Preserve prior failures;no more author variants in place of final same-candidate acceptance.',
  whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false},
 {request_id:'W5-1217-REMAINDER-SCOPE-STOP-VARIANTS-20261026',status:'COORDINATOR_STEERING_APPLIED_FINITE_OWNER_DISPOSITION',report,
  stopped:'AO historical scenario variants;private manual recovery first0/1 retained with no successor;no final-exhaustion claim',
  next:'W5 all-phase source repaired;W4 exact bounded reviews;W1/W4 PlanTodo source implementation;W6 named same-candidate final integration;W3 constrained Linux binding',
  whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false}];
for(const[f,values]of Object.entries({'runs.jsonl':runs,'coordination-requests.jsonl':coord,'changes.jsonl':[{change_id:'W5-ALL-PHASE-REPAIR-1217-20261026',
 report,runs_added:3,coordination_added:4,authority:'Coordinator12:17 ordinary W5 required production repair',production_edits:runs[2].roots,
 new_raw_defects:0,historical_reds_preserved:true,whole_clause_pass:false,parent_acceptance:0,goal_status:'active'}]})){
 const file=join(dir,f),last=fs.readFileSync(file,'utf8').trimEnd().split('\n').at(-1);
 execFileSync('apply_patch',[],{input:'*** Begin Patch\n*** Update File: '+file+'\n@@\n '+last+'\n'+values.map(v=>'+'+JSON.stringify(v)+'\n').join('')+'*** End Patch\n'});
}
console.log(JSON.stringify({runs:rows('runs.jsonl').length,coordination:rows('coordination-requests.jsonl').length,changes:rows('changes.jsonl').length}));
