import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const dir=join(root,'docs/plan/nonfrontend-conformance/W5/remediation'),rows=f=>readFileSync(join(dir,f),'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length,1234);assert.equal(rows('coordination-requests.jsonl').length,654);assert.equal(rows('changes.jsonl').length,288);
const receipt='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/ao-apply-producer-cold-wire-20261026/receipt.json';
const raw=JSON.parse(readFileSync(receipt));assert.equal(raw.exit_code,0);assert.equal(raw.counts.pass,1);assert.deepEqual(raw.drift,[]);assert.deepEqual(raw.author_changed,[]);
assert.equal(raw.observations[0].phasePage.completeness,'incomplete');assert.equal(raw.observations[0].parentPage.records.length,2);
const {env,...run}=raw;
const report='reviews/ao-apply-producer-cold-wire-20261026.md';
for(const[f,values]of Object.entries({'runs.jsonl':[{...run,receipt,report,classification:'AUTHOR_PUBLIC_APPLY_PRODUCER_COLD_QUERY_EXPLICIT_MAPPING_GAP',env_overrides:Object.fromEntries(['HOME','PILOT_HOME','TMPDIR','W5_ARTIFACT_ROOT','TSX_DISABLE_CACHE'].map(k=>[k,env[k]]))}],
 'coordination-requests.jsonl':[{request_id:raw.run_id,status:'AUTHOR_PUBLIC_APPLY_DRAIN_PARENT_QUERY_PASS_PHASE_MAPPING_EXPLICIT_INCOMPLETE',receipt,report,
 result:'1/1 natural0;public apply RPC/native lifecycle;stop waits original turn;parent exact2 persisted events;actual apply session incomplete;query read-only/model0',
 request:'Coordinator route finite review if needed;apply-session mapping remains unaccepted,no new production authorization inferred',whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false}],
 'changes.jsonl':[{change_id:'W5-AO-APPLY-PRODUCER-COLD-WIRE-20261026',report,runs_added:1,coordination_added:1,new_raw_defects:0,production_edits:[],historical_reds_preserved:true,whole_clause_pass:false,parent_acceptance:0,goal_status:'active'}]})){
 const file=join(dir,f),last=readFileSync(file,'utf8').trimEnd().split('\n').at(-1);
 execFileSync('apply_patch',[],{input:'*** Begin Patch\n*** Update File: '+file+'\n@@\n '+last+'\n'+values.map(v=>'+'+JSON.stringify(v)+'\n').join('')+'*** End Patch\n'});
}
console.log(JSON.stringify({runs:rows('runs.jsonl').length,coordination:rows('coordination-requests.jsonl').length,changes:rows('changes.jsonl').length}));
