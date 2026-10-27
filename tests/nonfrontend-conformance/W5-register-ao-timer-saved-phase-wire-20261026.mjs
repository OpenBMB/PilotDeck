import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const dir=join(root,'docs/plan/nonfrontend-conformance/W5/remediation'),rows=f=>readFileSync(join(dir,f),'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length,1235);assert.equal(rows('coordination-requests.jsonl').length,655);assert.equal(rows('changes.jsonl').length,289);
const base='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5',report='reviews/ao-timer-saved-phase-wire-20261026.md';
const runs=['','-b','-c','-d'].map((suffix,index)=>{
  const receipt=join(base,'ao-timer-saved-phase-wire-20261026'+suffix,'receipt.json'),raw=JSON.parse(readFileSync(receipt));
  assert.equal(raw.exit_code,index===3?0:1);assert.equal(raw.signal,null);assert.deepEqual(raw.drift,[]);assert.deepEqual(raw.preservation_drift,[]);
  return{...raw,receipt,report,classification:index===3?'AUTHOR_SAVED_NATIVE_PHASE_WIRE_EXPLICIT_MAPPING_GAPS_AND_DUPLICATE_FIXTURE_LIMIT':'HARNESS_FAILURE_PRESERVED',
    failure_boundary:['Incorrect expected native phase labels before Gateway','Missing project registration before public query','Nine-record expectation conflicts with original duplicate IDs',null][index]};
});
const latest=runs.at(-1);assert.equal(latest.observations.pages.length,4);
assert.deepEqual(latest.observations.pages.slice(0,2).map(row=>row.page.reasons),[['always_on_session_mapping_incomplete'],['always_on_session_mapping_incomplete']]);
assert.equal(latest.observations.parentPage.records.length,1);
for(const[f,values]of Object.entries({'runs.jsonl':runs,'coordination-requests.jsonl':[{request_id:'W5-AO-TIMER-SAVED-PHASE-WIRE-20261026',
  status:'AUTHOR_SAVED_NATIVE_DISCOVERY_WORKSPACE_WIRE_EXPLICIT_INCOMPLETE_DUPLICATE_FIXTURE_LIMIT_RETAINED',receipt:latest.receipt,report,
  result:'Successor-d1/1 natural0;original timer saved native clone;actual four session keys;discovery/workspace explicit mapping gap;parent/execute/report one final fact after repeated-ID projection;three failed harness attempts retained;820/source+preservation drift[];model0/no replay',
  request:'Coordinator consume bounded incompleteness/fixture limit;no phase mapping closure or nine-fact preservation;no new production authorization inferred',
  whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false}],
  'changes.jsonl':[{change_id:'W5-AO-TIMER-SAVED-PHASE-WIRE-20261026',report,runs_added:4,coordination_added:1,new_raw_defects:0,
  production_edits:[],historical_reds_preserved:true,whole_clause_pass:false,parent_acceptance:0,goal_status:'active'}]})){
  const file=join(dir,f),last=readFileSync(file,'utf8').trimEnd().split('\n').at(-1);
  execFileSync('apply_patch',[],{input:'*** Begin Patch\n*** Update File: '+file+'\n@@\n '+last+'\n'+values.map(v=>'+'+JSON.stringify(v)+'\n').join('')+'*** End Patch\n'});
}
console.log(JSON.stringify({runs:rows('runs.jsonl').length,coordination:rows('coordination-requests.jsonl').length,changes:rows('changes.jsonl').length}));
