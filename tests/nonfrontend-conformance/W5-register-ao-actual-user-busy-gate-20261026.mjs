import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const dir=join(root,'docs/plan/nonfrontend-conformance/W5/remediation'),rows=f=>readFileSync(join(dir,f),'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length,1239);assert.equal(rows('coordination-requests.jsonl').length,656);assert.equal(rows('changes.jsonl').length,290);
const base='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5',report='reviews/ao-actual-user-busy-gate-20261026.md';
const runs=['','-b','-c'].map((suffix,index)=>{
  const receipt=join(base,'ao-actual-user-busy-gate-20261026'+suffix,'receipt.json'),raw=JSON.parse(readFileSync(receipt));
  assert.equal(raw.exit_code,index===2?0:1);assert.equal(raw.signal,null);assert.deepEqual(raw.drift,[]);assert.deepEqual(raw.author_changed,[]);
  return{...raw,receipt,report,classification:index===2?'AUTHOR_ACTUAL_USER_AGENTLOOP_NATIVE_BUSY_ADMISSION_PASS':'PARTIAL_READER_CLOSURE_EXECUTION_FAILURE_PRESERVED'};
});
const latest=runs.at(-1);assert.deepEqual(latest.observations[0].busySamples,[true,false,false]);
assert.equal(latest.observations[0].actualUserModelRequests,1);assert.equal(latest.observations[0].submits.length,1);
for(const[f,values]of Object.entries({'runs.jsonl':runs,'coordination-requests.jsonl':[{request_id:'W5-AO-ACTUAL-USER-BUSY-GATE-20261026',
  status:'AUTHOR_ACTUAL_USER_AGENTLOOP_NATIVE_BUSY_ADMISSION_PASS_INDEPENDENT_REVIEW_REQUESTED',receipt:latest.receipt,report,
  result:'Successor-c1/1 natural0;1630 inputs;actual user host/stdio sidecar/AgentLoop held model;native busy true blocks AO before lock/budget/dispatch;after original user drain same runtime fires once;[true,false,false];source+author drift[];no external provider',
  preserved:'Original timeout/cancelled1 and successor-b missing sidecar closure fail1 retained;preexecution Fire equality refusal no behavior credit;only selected helper extraction differs',
  request:'Coordinator route bounded F11 nonauthor review;admission point only,no late-user reservation/full AO model chain/final-union acceptance',
  whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false}],
  'changes.jsonl':[{change_id:'W5-AO-ACTUAL-USER-BUSY-GATE-20261026',report,runs_added:3,coordination_added:1,new_raw_defects:0,
  production_edits:[],historical_reds_preserved:true,whole_clause_pass:false,parent_acceptance:0,goal_status:'active'}]})){
  const file=join(dir,f),last=readFileSync(file,'utf8').trimEnd().split('\n').at(-1);
  execFileSync('apply_patch',[],{input:'*** Begin Patch\n*** Update File: '+file+'\n@@\n '+last+'\n'+values.map(v=>'+'+JSON.stringify(v)+'\n').join('')+'*** End Patch\n'});
}
console.log(JSON.stringify({runs:rows('runs.jsonl').length,coordination:rows('coordination-requests.jsonl').length,changes:rows('changes.jsonl').length}));
