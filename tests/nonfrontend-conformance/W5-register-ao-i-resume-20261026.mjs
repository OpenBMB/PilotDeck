import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const dir=path.join(root,'docs/plan/nonfrontend-conformance/W5/remediation'),art='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const roots=[path.join(art,'i-root-owner-independent-1447-20261026-a'),path.join(art,'ao-read-side-receiver-1447-20261026-a')];
const receipts=roots.map(p=>JSON.parse(fs.readFileSync(path.join(p,'receipt.json'))));
for(const receipt of receipts){assert.ok(receipt.results.every(r=>r.ok));assert.deepEqual(receipt.drift,[]);assert.match(receipt.candidate_commit,/^[0-9a-f]{40}$/);}
assert.equal(receipts[0].results.length,5);assert.equal(receipts[1].results.length,4);
const rows=f=>fs.readFileSync(path.join(dir,f),'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length,1288);assert.equal(rows('coordination-requests.jsonl').length,692);assert.equal(rows('changes.jsonl').length,319);
function patch(file,before,after){execFileSync('apply_patch',[],{input:`*** Begin Patch\n*** Update File: ${path.join(dir,file)}\n@@\n${before.split('\n').map(x=>'-'+x).join('\n')}\n${after.split('\n').map(x=>'+'+x).join('\n')}\n*** End Patch\n`});}
function append(file,value){const last=fs.readFileSync(path.join(dir,file),'utf8').trimEnd().split('\n').at(-1);patch(file,last,last+'\n'+value);}
const common={report:'reviews/ao-read-side-receiver-and-i-independent-resume-20261026.md',whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false};
for(let i=0;i<2;i++)for(const result of receipts[i].results)append('runs.jsonl',JSON.stringify({...common,...result,run_id:'W5-RESUME-'+(i?'AO-RECEIVER':'I-INDEPENDENT')+'-20261026-'+result.id,candidate:receipts[i].candidate,candidate_commit:receipts[i].candidate_commit,receipt:path.join(roots[i],'receipt.json'),independent_W6_review:i===0,independent_W5_domain_acceptance:false,drift:[]}));
const requests=receipts.map((receipt,i)=>({...common,request_id:i?'W5-AO-READSIDE-RECEIVER-FROZEN-RESUME-20261026':'W5-I-ROOT-OWNERSHIP-INDEPENDENT-RESUME-20261026',
 status:i?'AUTHOR_ORIGINAL_THREE_PRODUCERS_3_OF_3_READSIDE_3_OF_3_REFUSAL_1_OF_1_TYPES0_PENDING_W4':'INDEPENDENT_BOUNDED_I_ROOT2_LAZY1_DRAIN2_ACTUAL_INVENTORY1_TYPES0_PASS',
 candidate:receipt.candidate,candidate_commit:receipt.candidate_commit,candidate_archive_id:receipt.candidate_archive_id,manifest:path.join(roots[i],'inputs.json'),receipt:path.join(roots[i],'receipt.json'),inputs:1699,
 production_delivery:i?['src/always-on/runtime/NativeAutomationStorageAssembly.ts','src/always-on/runtime/AlwaysOnRuntime.ts','src/always-on/runtime/createApplyHandler.ts']:[],
 original_G_red:'2/3 preserved',original_requires_only_red:'0/1 retained',full_graph_accepted:false,goal_tool_status:'blocked;resume active unsupported;human explicitly resumed authorized work',
 request:i?'Coordinator route exact three-path W5 repair to W6 named successor and W4 independent review. Capture commit before receipt;only owned replacement paths;unchanged original three assertion3/3. Include exact repaired W1/W4 separately;I not final.':'Bounded independent exact-I finite production delta accepted with actual objects captured independently;zero production overlay. Do not reuse as final successor graph acceptance. No findings in bounded scope;known W1/W4 P2 remain.'}));
for(const request of requests){append('coordination-requests.jsonl',JSON.stringify(request));append('changes.jsonl',JSON.stringify({...common,change_id:request.request_id,production_edits:[],runs_added:request===requests[0]?5:4,coordination_added:1,new_raw_defects:0,goal_tool_status:'blocked',authorized_work_status:'progress_verified_frozen_handoff'}));}
const current='reviews/finite-remainder-current-20261026.json';patch(current,'    "runs": 1288,\n    "coordination": 692,\n    "changes": 319,','    "runs": 1297,\n    "coordination": 694,\n    "changes": 321,');
patch(current,'  "production_edits": [],','  "ao_receiver_and_I_resume": '+JSON.stringify(requests)+',\n  "production_edits": [],');
const note='2026-10-26 migration resumed:Git-captured AO receiver02fbba18b18159e06e8818d3bfc7cd6698b56a14 exact3 W5 replacement files,unchanged original producer3/3,selected readside3/3,refusal1/1,types0/1375. Separate exact-I independent1cf10b9294ca85f692778eade06f0c28f1134110 no production overlay:root2/2 lazy1/1 native drain2/2 actual inventory1/1 types0/1504.1699 inputs each,pre/post capture verify,drift[],serial isolated >10GiB,natural exits. Report reviews/ao-read-side-receiver-and-i-independent-resume-20261026.md. Pending W4 W5 repair review/W6 final successor with W1/W4 P2;no final graph acceptance. Ledger1297/694/321,raw78/physical80,original67/1096,parent0,whole false;goal tool blocked cannot active,explicit resumed work performed,no goal mutation/cross-chat/push.';
for(const f of ['status.md','handoff.md','reviews/finite-remainder-disposition-20261026.md'])append(f,'\n'+note);
JSON.parse(fs.readFileSync(path.join(dir,current)));console.log(JSON.stringify({runs:rows('runs.jsonl').length,coordination:rows('coordination-requests.jsonl').length,changes:rows('changes.jsonl').length}));
