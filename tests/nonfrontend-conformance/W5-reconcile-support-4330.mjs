import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),cwd);
const base=join(cwd,'docs/plan/nonfrontend-conformance/W5/remediation'),artifacts='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read=p=>readFileSync(p,'utf8'),rows=p=>read(p).trimEnd().split('\n').map(JSON.parse);
const disk=statfsSync(cwd);assert.ok(disk.bavail*disk.bsize>=10*1024**3);
assert.equal(rows(join(base,'runs.jsonl')).length,693);assert.equal(rows(join(base,'coordination-requests.jsonl')).length,196);
const indexPath=join(base,'reviews/remaining-disposition-3720.jsonl'),index=rows(indexPath),parent=index.find(r=>r.parent_id==='support-product/CODE');assert.ok(parent);
const mapping='docs/plan/nonfrontend-conformance/W5/remediation/reviews/W6/support-product-executable-map.jsonl';
const notes='docs/plan/nonfrontend-conformance/W5/executable-reviews.jsonl';
const applicability='docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/support-product-applicability-0403.jsonl';
const semantics='docs/plan/nonfrontend-conformance/W5/remediation/reviews/support-semantics-3850.jsonl';
const profiles='docs/plan/nonfrontend-conformance/W5/remediation/reviews/profile-owner-semantics-3950.jsonl';
for(const path of [mapping,notes,applicability,semantics,profiles])assert.ok(existsSync(join(cwd,path)));
// Reuse named bounded receipts only; original E04/E05 accounting is not rerun.
const cases=[['r3300-support-command-3790-a',1],['r3300-support-command-3790-repaired',0],['r3300-support-sop-path-3800-a',0],['r3300-support-profiles-3840-a',0],['r3300-support-hook-3930-a',0]].map(([name,exit])=>{
  const root=join(artifacts,name),receipt=JSON.parse(read(join(root,'receipt.json')));assert.equal(receipt.exit_code,exit);assert.deepEqual(receipt.drift,[]);
  const log=read(receipt.artifact);for(const line of [...receipt.passing,...receipt.failing])assert.ok(log.split('\n').includes(line));
  const manifest=JSON.parse(read(receipt.candidate));
  const productFiles=manifest.files.filter(f=>f.startsWith('products/'));
  const changed=productFiles.filter(f=>!readFileSync(join(cwd,f)).equals(readFileSync(join(root,f))));
  const allowed=['products/_example/plugins/example-compliance/plugin.json','products/_example/plugins/example-compliance/hooks/hooks.json'];
  assert.ok(changed.every(f=>allowed.includes(f)),name+':'+changed.join(','));
  if(name==='r3300-support-hook-3930-a')assert.deepEqual(changed,[]);
  return {receipt:join(root,'receipt.json'),run_id:receipt.run_id,exit_code:receipt.exit_code,passing:receipt.passing,failing:receipt.failing,
    product_sources:productFiles,changed_product_sources:changed,interpretation:'Original3790 red retained;later authorized3950 two-config change is explicit,not silent current equality. Old snapshots before hook repair may differ at those exact files.',whole_clause_pass:false};
});
const profileRows=rows(join(cwd,profiles));for(const row of profileRows)assert.ok(read(join(cwd,row.actual_consumer.path)).includes(row.actual_consumer.text));
const report='reviews/support-disposition-4330.md',structured='reviews/support-disposition-4330.json';
const evidence={id:'W5-4330-SUPPORT-RECONCILIATION',parent_id:parent.parent_id,
  exact_requirements:parent.subrequirements.map(r=>({id:r.id,requirement:r.requirement})),
  prior_evidence:{mapping,source_notes:notes,independent_applicability:applicability,consumer_semantics:semantics,profile_surface_correction:profiles,
    classification:'Pointers to original per-file applicability/R1 and30-file concrete semantics;not new full per-file acceptance,not E04/E05 accounting'},
  behavioral_receipts:cases,
  bounded_coverage:'Existing per-file language/config/document applicability distinguishes program execution from source/consumer review.3850 concrete30-file consumer semantics and3840 actual18-profile modules parser have precise path/binding limits.3790 original command-path red preserved;authorized3950 native command load and JSON-stdin native shell hook each1/1.3800 relative portable SOP definitions base actual native path. Raw Web settings defaultBaseId/resultLimit/management remain supported separate surfaces per3950.',
  remaining_requirement:'Original per-file historical-document/evidence accuracy and embedded-language semantic gaps remain open;generic static applicability is not substantive full document acceptance. No rerun of historic deploy/model/channel/approval scripts or export/build. Native-versus-raw-Web schema ownership needs W1/W6/domain decision. SOP duplicate top/content graph/version representation remains backend-owner semantics. External StaffDeck checkout/service/credentials required for deployment;no user-account effect authorized. Windows excluded,frontend excluded.',
  requirement_disposition:parent.subrequirements.map(r=>({id:r.id,status:'BOUNDED_EVIDENCE_WITH_OPEN_SOURCE_SEMANTICS',proof:'Existing mapping/R1,0403 reviewer issues,3850 exact consumer rows and3950 superseding authorized config results',
    missing:'Historical/document/embedded-language per-file correctness not yet fully established where original row explicitly retains generic semantic gaps;this is local source work,not all environment blocked'})),
  source_drift:'Only selected original product inputs compared;two authorized example configs supersede old captures explicitly. Current shared parser/loader/Web full dependency closures unaccepted.',
  production_edits:[],behavioral_tests_rerun:false,accounting_recomputed:false,whole_clause_pass:false,local_exhaustion_claimed:false};
assert.equal(evidence.exact_requirements.length,3);
let patch='*** Begin Patch\n';
function replace(file,before,after){assert.ok(read(file).includes(before));patch+='*** Update File: '+file+'\n@@\n'+before.split('\n').map(l=>'-'+l).join('\n')+'\n'+after.split('\n').map(l=>'+'+l).join('\n')+'\n';}
function add(file,data){assert.ok(!existsSync(file));patch+='*** Add File: '+file+'\n'+data.trimEnd().split('\n').map(l=>'+'+l).join('\n')+'\n';}
function append(file,values){const last=read(file).trimEnd().split('\n').at(-1);replace(file,last,last+'\n'+values.map(JSON.stringify).join('\n'));}
add(join(base,structured),JSON.stringify(evidence,null,2));
add(join(base,report),`# W5 Support Parent Disposition4330

support-product/CODE exact LANG/SOURCE/LIMIT texts now have explicit bounded disposition. This brings detailed parent disposition to177/177 and leaves zero unclassified parents,but does not close177 parents or531 subrequirements. Existing substantive and generic gaps remain explicit. No E04/E05 accounting or original suites rerun.

Reuse original per-file executable-map/R1 notes and W4 applicability0403,with3850 concrete30-file consumer semantics and3950 later corrections. Original execution N/A is only execution exemption;it cannot prove config/schema/path or historical-document truth.30-file active config/loaded-Markdown subset includes actual18-profile modules parse,relative portable definitions and exact example command-path red. Later authorized two-config3950 repair makes original3790 assertion1/1 and native JSON-stdin shell hook1/1. Old product snapshots may differ at only those two allowed configs;the original red remains unchanged. No new behavior run or current shared full closure claim.

3950 supersedes3850 claims that defaultBaseId/resultLimit/management are stale:raw Web consumers support them,while native parser omission/warning is a surface/schema ownership decision. Three semantic fields remain. SOP duplicated graph/version authorities,external StaffDeck checkout/runtime/build/credentials and historic deployment evidence remain separate. No real channel/provider/approval/helper-account call or deploy authorized.

Local remaining work includes concrete semantic audit of historical documents/evidence and embedded language where original per-file rows retain generic conclusions. Those are not automatically blocked by missing external environment;they remain explicitly unexecuted source work. Historical claimed product acceptance cannot certify current worktree. Windows USER_EXCLUDED_NOT_TESTED;frontend excluded. No full style/build acceptance.

693 unique W5 runs/374 selected W5 names/197 coordination rows.177 parents now detailed,not passed;65 W6 repaired groups/provider10/original67 findings and1096 parents unchanged. PL04 open;AO23/TASK01 repairs pending W4 exact review. Goal ACTIVE;local exhaustion not claimed.
`);
const before=read(indexPath).trimEnd().split('\n').find(line=>JSON.parse(line).parent_id===parent.parent_id),row=JSON.parse(before);
row.support_reconciliation_4330={report,structured,coverage:evidence.bounded_coverage,remaining:evidence.remaining_requirement,whole_clause_pass:false};replace(indexPath,before,JSON.stringify(row));
for(const before of read(join(base,'clauses.jsonl')).trimEnd().split('\n')){const row=JSON.parse(before);if(!row.subrequirement_id.startsWith('support-product/CODE/'))continue;
  row.support_reconciliation_4330={report,structured,covered:evidence.bounded_coverage,remaining:evidence.remaining_requirement,whole_clause_pass:false};replace(join(base,'clauses.jsonl'),before,JSON.stringify(row));}
append(join(base,'coordination-requests.jsonl'),[{request_id:evidence.id,owner:'W4 review;W1 config/W6 Web/SOP backend',status:'BOUNDED_RECONCILIATION_SOURCE_SEMANTICS_OPEN',report,
  request:'Review exact support LANG/SOURCE/LIMIT bounded evidence;preserve per-file source gaps and raw-Web/native-parser distinction. No E04/E05 accounting rerun or parent acceptance.',cross_chat_message_sent:false,whole_clause_pass:false}]);
append(join(base,'changes.jsonl'),[{id:evidence.id,production:[],new_runs:[],w5_runs:693,detailed_parents:177,remaining_parent_reconciliation:0,
  selected_w5_green_names:374,bounded_w6_repaired_groups:65,queue_rows:197,whole_clause_pass:false}]);
const update='Checkpoint4330:support-product/CODE3 exact texts explicitly reconciled against original per-file R1/applicability,3850 semantics and3950 corrections. All177 parents now detailed but none newly passed;historical-doc/embedded-language local gaps remain. No accounting/behavior rerun.693 runs/374 W5 names/65 W6 groups/197 queue,goal ACTIVE,no local-exhaustion claim.';
for(const name of ['status.md','handoff.md']){const path=join(base,name),heading=read(path).split('\n')[0];replace(path,heading,heading+'\n\n'+update);}
execFileSync('apply_patch',[],{input:patch+'*** End Patch\n',encoding:'utf8',maxBuffer:1024*1024});
console.log(JSON.stringify({runs:693,detailed_parents:177,remaining_unclassified_parents:0,queue:197,goal:'ACTIVE',acceptance:false}));
