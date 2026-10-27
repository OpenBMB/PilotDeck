import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const dir=path.join(root,'docs/plan/nonfrontend-conformance/W5/remediation');
const rows=f=>fs.readFileSync(path.join(dir,f),'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length,1255);assert.equal(rows('coordination-requests.jsonl').length,671);assert.equal(rows('changes.jsonl').length,299);
const candidate='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/final-integration-successor-b-20261026/PilotDeck';
const paths=['src/agent/runtime/DomainModuleAssembly.ts','src/cli/ProjectAutomationBundle.ts','src/cron/runtime/CronManager.ts','src/cron/runtime/CronRuntime.ts','src/always-on/runtime/AlwaysOnManager.ts','src/always-on/runtime/AlwaysOnRuntime.ts','src/cli/SessionPlanTodoBundle.ts','src/cli/ProjectSessionRuntimeBundle.ts','src/cli/createLocalGateway.ts'];
for(const file of paths)assert.ok(fs.readFileSync(path.join(root,file)).equals(fs.readFileSync(path.join(candidate,file))),file);
const report='reviews/f12b-exact-production-graph-handoff-20261026.md';
const common={report,whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false};
const coordination=[{...common,request_id:'W5-F12B-EXACT-PRODUCTION-GRAPH-HANDOFF-20261026',status:'EXACT_SOURCE_ASSOCIATION_GAPS_NARROWED_NO_GENERIC_HELPER_REQUEST',candidate,paths,
 original_clauses:['cron/MAN/BEHAVIOR','always-on/MAN/BEHAVIOR','plan-todo/MAN/BEHAVIOR'],
 observed:'Gateway root remains reader/registry subset;automation generation has no retained graph snapshot;Cron/AO facade binding validates/discards records;Session PlanTodo native records are not added to published session list;consumer borrowed placeholders are local structural associations',
 request:'W6 name actual selected root/session provider/dependency/capability/lifecycle records and exact missing domain return surface,then request W5 minimal retained metadata where necessary. W1 existing validator needs real producer facts,not generic new API. Validate before activation and retain actual rollback/drain evidence. Do not fabricate a complete graph from structural borrowed placeholders.'}];
const changes=[{...common,change_id:'W5-F12B-EXACT-GRAPH-HANDOFF-20261026',runs_added:0,coordination_added:1,new_behavior_runs:0,new_type_runs:0,new_raw_defects:0,production_edits:[],goal_status:'active'}];
for(const[f,values]of Object.entries({'coordination-requests.jsonl':coordination,'changes.jsonl':changes})){
 const full=path.join(dir,f),last=fs.readFileSync(full,'utf8').trimEnd().split('\n').at(-1);
 execFileSync('apply_patch',[],{input:`*** Begin Patch\n*** Update File: ${full}\n@@\n ${last}\n${values.map(v=>'+'+JSON.stringify(v)+'\n').join('')}*** End Patch\n`});
}
const note='2026-10-26 F12b exact production handoff: `reviews/f12b-exact-production-graph-handoff-20261026.md`;nine inspected current/B files equal. Exact missing associations:automation generation/root graph,Cron/AO discarded facade-binding records,PlanTodo native metadata absent from published session inventory. Existing validator/selected greens reused;W6 must name required actual producer/return surfaces,no generic W1 API re-request or fabricated global borrowed graph. Zero new behavior/types/production edits;ledger1255/672/300,parent0,whole_clause_pass=false,goal active. All-five AO independent/final input,PlanTodo cold-query red,paused recovery and constrained Linux remain distinct;no completion/exhaustion claim/cross-chat send.';
for(const f of ['status.md','handoff.md','reviews/finite-remainder-disposition-20261026.md']){
 const full=path.join(dir,f),last=fs.readFileSync(full,'utf8').trimEnd().split('\n').at(-1);
 execFileSync('apply_patch',[],{input:`*** Begin Patch\n*** Update File: ${full}\n@@\n ${last}\n+\n+${note}\n*** End Patch\n`});
}
console.log(JSON.stringify({runs:rows('runs.jsonl').length,coordination:rows('coordination-requests.jsonl').length,changes:rows('changes.jsonl').length}));
