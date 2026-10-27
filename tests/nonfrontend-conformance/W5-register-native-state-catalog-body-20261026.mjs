import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const dir = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const rows = f => readFileSync(join(dir, f), 'utf8').trim().split('\n').map(JSON.parse);
const read = p => JSON.parse(readFileSync(p));
assert.equal(rows('runs.jsonl').length,1224); assert.equal(rows('coordination-requests.jsonl').length,649); assert.equal(rows('changes.jsonl').length,285);
const report = 'reviews/native-state-wire-catalog-body-20261026.md';
const runs = ['w6-catalog-body-independent-20261026','ao-native-state-wire-20261026','ao-native-state-wire-20261026-b'].map((name,index) => {
  const receipt = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/' + name + '/receipt.json',r=read(receipt);
  assert.equal(r.exit_code,index===1?1:0); assert.equal(r.natural_exit,true); assert.deepEqual(r.drift,[]);
  assert.deepEqual(index===0?r.author_changed:r.preservation_drift,[]);
  assert.ok(!rows('runs.jsonl').some(x=>x.run_id===r.run_id));
  return {...r,receipt,report,classification:index===1?'PRESERVED_SDK_ERROR_CODE_HARNESS_FAILURE':index===0?'BOUNDED_HISTORICAL_W6_CATALOG_RESPONSE_INDEPENDENT_PASS':'AUTHOR_NATIVE_AO_CREATION_SCOPED_STATE_PUBLIC_WIRE_PASS'};
});
const coordination=[{
  request_id:'W5-W6-CATALOG-BODY-INDEPENDENT-20261026',status:'BOUNDED_FROZEN_ORIGINAL_RESPONSE_BODY_INDEPENDENT_ACCEPTED',receipt:runs[0].receipt,report,
  result:'Original catalog operation returns exact plugin command;held scan/deletion release schedule unchanged;1625 original inputs+2 wrappers;natural0;drift[];repeated scope not new distinct scope',
  whole_clause_pass:false,parent_acceptance:0,current_combined_assembly_accepted:false,cross_chat_message_sent:false
},{
  request_id:'W5-AO-NATIVE-STATE-WIRE-20261026',status:'AUTHOR_NATIVE_PLAN_CYCLE_STATE_WIRE_PASS_INDEPENDENT_REVIEW_REQUESTED',receipt:runs[2].receipt,original_attempt:runs[1].receipt,report,
  result:'1/1 natural0;actual SDK wire;original seed creation scope/IDs/status/filter/read-only;no producer replay/model;uppercase SDK-code harness0/1 preserved',
  routing:'Coordinator dispatch only;no cross-chat sends',whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false
}];
for(const [f,values]of Object.entries({'runs.jsonl':runs,'coordination-requests.jsonl':coordination,'changes.jsonl':[{
  change_id:'W5-NATIVE-STATE-WIRE-CATALOG-BODY-20261026',report,runs_added:3,coordination_added:2,new_raw_defects:0,production_edits:[],original_reds_preserved:true,
  new_distinct_w6_scopes:0,whole_clause_pass:false,parent_acceptance:0,goal_status:'active'
}]})){
  const file=join(dir,f),last=readFileSync(file,'utf8').trimEnd().split('\n').at(-1);
  execFileSync('apply_patch',[],{input:'*** Begin Patch\n*** Update File: '+file+'\n@@\n '+last+'\n'+values.map(v=>'+'+JSON.stringify(v)+'\n').join('')+'*** End Patch\n'});
}
console.log(JSON.stringify({runs:rows('runs.jsonl').length,coordination:rows('coordination-requests.jsonl').length,changes:rows('changes.jsonl').length}));
