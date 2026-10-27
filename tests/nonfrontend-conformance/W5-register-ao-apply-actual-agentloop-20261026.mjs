import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const dir=join(root,'docs/plan/nonfrontend-conformance/W5/remediation'),rows=f=>readFileSync(join(dir,f),'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length,1242);assert.equal(rows('coordination-requests.jsonl').length,657);assert.equal(rows('changes.jsonl').length,291);
const base='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5',report='reviews/ao-apply-actual-agentloop-20261026.md';
const runs=['','-b'].map((suffix,index)=>{
  const receipt=join(base,'ao-apply-actual-agentloop-20261026'+suffix,'receipt.json'),raw=JSON.parse(readFileSync(receipt));
  assert.equal(raw.exit_code,index===1?0:1);assert.equal(raw.signal,null);assert.deepEqual(raw.drift,[]);assert.deepEqual(raw.author_changed,[]);
  return{...raw,receipt,report,classification:index===1?'AUTHOR_PUBLIC_APPLY_ACTUAL_AGENTLOOP_NATIVE_PROJECT_EFFECT_DRAIN_PASS':'HARNESS_FINAL_RUN_METHOD_NAME_FAILURE_PRESERVED'};
});
const latest=runs.at(-1);assert.equal(latest.observations[0].modelRequests,2);assert.equal(latest.observations[0].run.state,'completed');
assert.equal(latest.observations[0].stopWaitedForOriginalModel,true);
for(const[f,values]of Object.entries({'runs.jsonl':runs,'coordination-requests.jsonl':[{request_id:'W5-AO-APPLY-ACTUAL-AGENTLOOP-20261026',
  status:'AUTHOR_PUBLIC_APPLY_ACTUAL_AGENTLOOP_NATIVE_PROJECT_EFFECT_PASS_INDEPENDENT_REVIEW_REQUESTED',receipt:latest.receipt,report,
  result:'Successor-b1/1 natural0;1630 inputs;authenticated apply RPC/Manager/native lock/actual stdio sidecar/AgentLoop/write_file/project effect;held model stop drain;two local model calls;run_get completed/success;cycle active/lock+override gone;source+author drift[]',
  preserved:'Original0/1 final getRun method-name harness failure after effect/settlement checks retained',
  request:'Coordinator route bounded F04/F06/lifecycle nonauthor review;seed setup/deterministic model,no external provider/fallback/current union or phase-mapping acceptance',
  whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false}],
  'changes.jsonl':[{change_id:'W5-AO-APPLY-ACTUAL-AGENTLOOP-20261026',report,runs_added:2,coordination_added:1,new_raw_defects:0,
  production_edits:[],historical_reds_preserved:true,whole_clause_pass:false,parent_acceptance:0,goal_status:'active'}]})){
  const file=join(dir,f),last=readFileSync(file,'utf8').trimEnd().split('\n').at(-1);
  execFileSync('apply_patch',[],{input:'*** Begin Patch\n*** Update File: '+file+'\n@@\n '+last+'\n'+values.map(v=>'+'+JSON.stringify(v)+'\n').join('')+'*** End Patch\n'});
}
console.log(JSON.stringify({runs:rows('runs.jsonl').length,coordination:rows('coordination-requests.jsonl').length,changes:rows('changes.jsonl').length}));
