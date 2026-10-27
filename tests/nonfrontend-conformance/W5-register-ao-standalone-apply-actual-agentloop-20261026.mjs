import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const dir=join(root,'docs/plan/nonfrontend-conformance/W5/remediation'),rows=f=>readFileSync(join(dir,f),'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length,1244);assert.equal(rows('coordination-requests.jsonl').length,658);assert.equal(rows('changes.jsonl').length,292);
const receipt='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/ao-standalone-apply-actual-agentloop-20261026/receipt.json';
const raw=JSON.parse(readFileSync(receipt)),report='reviews/ao-standalone-apply-actual-agentloop-20261026.md';
assert.equal(raw.exit_code,0);assert.equal(raw.counts.pass,1);assert.deepEqual(raw.drift,[]);assert.deepEqual(raw.author_changed,[]);
assert.equal(raw.observations[0].standalone,true);assert.equal(raw.observations[0].run.state,'completed');assert.equal(raw.observations[0].modelRequests,2);
for(const[f,values]of Object.entries({'runs.jsonl':[{...raw,receipt,report,classification:'AUTHOR_DISABLED_STANDALONE_PUBLIC_APPLY_ACTUAL_AGENTLOOP_PROJECT_EFFECT_DRAIN_PASS'}],
  'coordination-requests.jsonl':[{request_id:raw.run_id,status:'AUTHOR_DISABLED_STANDALONE_PUBLIC_APPLY_ACTUAL_AGENTLOOP_PASS_INDEPENDENT_REVIEW_REQUESTED',receipt,report,
  result:'1/1 natural0;1630 inputs;alwaysOn.disabled native fallback/authenticated RPC/stdio sidecar/AgentLoop/write_file/project effect;held model stop drain;two local model calls;run_get completed/success;cycle active/lock+override gone;source+author drift[]',
  request:'Coordinator route bounded disabled fallback nonauthor review;reuse enabled/3320 evidence without rerun;no external provider/current final union/phase mapping acceptance',
  whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false}],
  'changes.jsonl':[{change_id:raw.run_id,report,runs_added:1,coordination_added:1,new_raw_defects:0,production_edits:[],
  historical_reds_preserved:true,whole_clause_pass:false,parent_acceptance:0,goal_status:'active'}]})){
  const file=join(dir,f),last=readFileSync(file,'utf8').trimEnd().split('\n').at(-1);
  execFileSync('apply_patch',[],{input:'*** Begin Patch\n*** Update File: '+file+'\n@@\n '+last+'\n'+values.map(v=>'+'+JSON.stringify(v)+'\n').join('')+'*** End Patch\n'});
}
console.log(JSON.stringify({runs:rows('runs.jsonl').length,coordination:rows('coordination-requests.jsonl').length,changes:rows('changes.jsonl').length}));
