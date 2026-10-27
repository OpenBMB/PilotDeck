import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const dir = path.join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const c = path.join(artifacts, 'standalone-project-authority-20261026-c'), d = path.join(artifacts, 'standalone-project-authority-20261026-d');
const receipts = [c,d].map(root => JSON.parse(fs.readFileSync(path.join(root, 'receipt.json'))));
assert.equal(receipts[0].results.length,4); assert.equal(receipts[0].results.filter(result => result.ok).length,3);
assert.equal(receipts[1].results.length,2); assert.ok(receipts[1].results.every(result => result.ok));
for (const receipt of receipts) assert.deepEqual(receipt.drift, []);
const production = 'src/always-on/runtime/createApplyHandler.ts';
assert.ok(fs.readFileSync(path.join(c, 'PilotDeck', production)).equals(fs.readFileSync(path.join(d, 'PilotDeck', production))));
const reviewPath = path.join(workspace,'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/producer-interfaces-b-review-1347.json');
const review = JSON.parse(fs.readFileSync(reviewPath)); assert.equal(review.status,'REQUEST_CHANGES'); assert.equal(review.findings.length,1);
const rows = file => fs.readFileSync(path.join(dir,file),'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length,1281); assert.equal(rows('coordination-requests.jsonl').length,690); assert.equal(rows('changes.jsonl').length,317);
function patch(file,before,after) { execFileSync('apply_patch',[],{input:`*** Begin Patch\n*** Update File: ${path.join(dir,file)}\n@@\n${before.split('\n').map(line=>'-'+line).join('\n')}\n${after.split('\n').map(line=>'+'+line).join('\n')}\n*** End Patch\n`}); }
function append(file,value) { const last=fs.readFileSync(path.join(dir,file),'utf8').trimEnd().split('\n').at(-1);patch(file,last,last+'\n'+value); }
const common = {report:'reviews/standalone-project-authority-repair-20261026.md',parent_acceptance:0,whole_clause_pass:false,cross_chat_message_sent:false};
for(let index=0;index<receipts.length;index++) for(const result of receipts[index].results) append('runs.jsonl',JSON.stringify({...common,...result,run_id:'W5-PROJECT-AUTHORITY-'+(index?'D':'C')+'-20261026-'+result.id,receipt:path.join(index?d:c,'receipt.json'),candidate:receipts[index].candidate,independent_acceptance:false,drift:[]}));
const request = {...common,request_id:'W5-STANDALONE-PROJECT-AUTHORITY-SUCCESSOR-D-20261026',status:'AUTHOR_REPAIRED_W4_R85_PENDING_INDEPENDENT_SAME_G',
  candidate:receipts[1].candidate,manifest:path.join(d,'inputs.json'),receipt:path.join(d,'receipt.json'),inputs:1697,production_edits:[production],
  consumed_review:reviewPath,original_W4_red:'0/1 natural1 retained',unchanged_W4_counterexample:'1/1 natural0 on C',unchanged_original_drain:'2/2 natural0 on C',
  focused_authority:'2/2 natural0 on D',types:'0/1398 natural0 on C and D',C_assertion_failure_preserved:true,C_D_production_equal:true,
  request:'Coordinator route successor D exact nine W5 production paths (manifest production_delivery) to W4 independent review and W6 final G. D supersedes B only for this producer delivery;full native graph and unchanged original producer red remain pending same-G. No historical green expansion.',
  cron_multiwriter_cross_process_expectedRevision_required:true,full_G_accepted:false,independent_acceptance:false};
append('coordination-requests.jsonl',JSON.stringify(request));
append('defects.jsonl',JSON.stringify({...common,id:'W5-STANDALONE-PROJECT-AUTHORITY-01',canonical_id:'W5-STANDALONE-PROJECT-AUTHORITY-01',priority:1,supplemental:true,status:'AUTHOR_REPAIR_PASS_PENDING_W4_SUCCESSOR_REVIEW',owner:'W5',source:[production],summary:review.findings[0].actual,independent_red_receipt:review.receipt,successor_receipt:path.join(d,'receipt.json'),original_red_preserved:true}));
append('changes.jsonl',JSON.stringify({...common,change_id:request.request_id,production_edits:[production],runs_added:6,coordination_added:1,new_raw_defects:1,goal_status:'active',goal_turn_classification:'progress'}));
const current='reviews/finite-remainder-current-20261026.json';
patch(current,'    "runs": 1281,\n    "coordination": 690,\n    "changes": 317,\n    "distinct_raw_defects": 77,\n    "physical_defect_rows": 79,','    "runs": 1287,\n    "coordination": 691,\n    "changes": 318,\n    "distinct_raw_defects": 78,\n    "physical_defect_rows": 80,');
patch(current,'  "production_edits": [],','  "standalone_project_authority_successor_D": '+JSON.stringify(request)+',\n  "production_edits": [],');
const note='2026-10-26 W4 R85 final B REQUEST_CHANGES consumed:independent same-project repeat0/1 retained. W5 own createApplyHandler repair reuses exact selected native storage per canonical project,clears only after successful original stop,retains on failed drain. Successor D1697 inputs:unchanged W4 counterexample1/1 and unchanged original drain2/2 on production-equal C;focused sequential/concurrent identity+success/failure2/2 on D;types0/1398,drift[]. C provider-vs-store assertion failure1/2 preserved,only assertion fixed D. Exact D nine production delivery pending W4 independent review/W6 final G;no full graph acceptance or historical green expansion. Ledger1287/691/318,raw78/physical80,original67/1096,parent0,whole false,goal active. Report reviews/standalone-project-authority-repair-20261026.md. Cron multiwriter cross-process expectedRevision mandatory;no cross-chat sends.';
for(const file of ['status.md','handoff.md','reviews/finite-remainder-disposition-20261026.md']) append(file,'\n'+note);
JSON.parse(fs.readFileSync(path.join(dir,current)));console.log(JSON.stringify({runs:rows('runs.jsonl').length,coordination:rows('coordination-requests.jsonl').length,changes:rows('changes.jsonl').length}));
