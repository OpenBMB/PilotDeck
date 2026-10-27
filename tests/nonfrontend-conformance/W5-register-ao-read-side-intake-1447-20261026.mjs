import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const dir=path.join(root,'docs/plan/nonfrontend-conformance/W5/remediation');
const rows=file=>fs.readFileSync(path.join(dir,file),'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length,1287);assert.equal(rows('coordination-requests.jsonl').length,691);assert.equal(rows('changes.jsonl').length,318);
function patch(file,before,after){execFileSync('apply_patch',[],{input:`*** Begin Patch\n*** Update File: ${path.join(dir,file)}\n@@\n${before.split('\n').map(x=>'-'+x).join('\n')}\n${after.split('\n').map(x=>'+'+x).join('\n')}\n*** End Patch\n`});}
function append(file,value){const last=fs.readFileSync(path.join(dir,file),'utf8').trimEnd().split('\n').at(-1);patch(file,last,last+'\n'+value);}
const common={report:'reviews/ao-read-side-receiver-and-i-intake-1447-20261026.md',whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false};
const request={...common,request_id:'W5-AO-SELECTED-READSIDE-RECEIVER-1447-20261026',responds_to:'Coordinator14:47;W6-G-PRODUCER-INTEGRATION-RED-1417-20261026',status:'OWNED_SOURCE_REPAIR_UNVERIFIED_DISK_GATE_BLOCKS_FREEZE',
  production_edits:['src/always-on/runtime/NativeAutomationStorageAssembly.ts','src/always-on/runtime/AlwaysOnRuntime.ts','src/always-on/runtime/createApplyHandler.ts'],
  exact_I:'/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/final-integration-successor-i-20261026/PilotDeck',
  original_three_producer_test_unchanged:true,original_G_red:'2/3 retained;AO catalog/reader missing',I_independent_review:'source delta read;behavior not executed',
  available_bytes:10188939264,required_bytes:10737418240,capture_started:false,behavior_runs:0,type_runs:0,frozen_delivery:false,
  R86_D_consumed:'bounded independent pass;R85 original red retained',goal_tool_status:'blocked;no supported active transition;human1447 explicitly resumed authorized task',
  request:'Restore >=10GiB disk headroom then execute serial exact-I independent review and separate three-file W5 repair successor;do not consume unverified moving edits as frozen delivery. Coordinator routes only after successful named manifest/receipt. W1/W4 P2 and full final union remain pending.'};
append('runs.jsonl',JSON.stringify({...common,run_id:'W5-1447-I-CAPTURE-DISK-PREFLIGHT-FAIL-20261026',kind:'preflight_not_behavior',exit:1,available_bytes:10188939264,required_bytes:10737418240,behavior_runs:0,type_runs:0,capture_started:false,error:'10GiB gate failed before candidate creation'}));
append('coordination-requests.jsonl',JSON.stringify(request));
append('changes.jsonl',JSON.stringify({...common,change_id:request.request_id,production_edits:request.production_edits,runs_added:1,coordination_added:1,new_raw_defects:0,goal_tool_status:'blocked',authorized_work_status:'in_progress_disk_blocked_validation',goal_turn_classification:'progress_owned_repair_not_verified'}));
const current='reviews/finite-remainder-current-20261026.json';
patch(current,'    "runs": 1287,\n    "coordination": 691,\n    "changes": 318,','    "runs": 1288,\n    "coordination": 692,\n    "changes": 319,');
patch(current,'  "production_edits": [],','  "ao_read_side_receiver_1447": '+JSON.stringify(request)+',\n  "production_edits": [],');
const note='2026-10-26 Coordinator14:47 resumes work;exact G/I delivered,old missing-G blocker obsolete. W5 three owned AO files now consume exact selected read-side snapshots and validate/bind before acquisition;source UNVERIFIED,not frozen. Exact-I finite delta source-read only,prepared independent actual inventory test;no behavior/type runs.10GiB preflight failed10188939264B before capture,follow-up10160226304B;await disk headroom,no evidence deletion. R86 D independent bounded pass consumed,old reds retained. Goal tool remains blocked with no active transition;authorized work continued,no false complete. Report reviews/ao-read-side-receiver-and-i-intake-1447-20261026.md. Ledger1288/692/319,raw78/physical80,original67/1096,parent0,whole false,no cross-chat.';
for(const file of ['status.md','handoff.md','reviews/finite-remainder-disposition-20261026.md'])append(file,'\n'+note);
JSON.parse(fs.readFileSync(path.join(dir,current)));console.log(JSON.stringify({runs:rows('runs.jsonl').length,coordination:rows('coordination-requests.jsonl').length,changes:rows('changes.jsonl').length}));
