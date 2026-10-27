import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const dir = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const rows = f => readFileSync(join(dir, f), 'utf8').trim().split('\n').map(JSON.parse);
const read = p => JSON.parse(readFileSync(p));
assert.equal(rows('runs.jsonl').length, 1222);assert.equal(rows('coordination-requests.jsonl').length,646);assert.equal(rows('changes.jsonl').length,284);
const report = 'reviews/public-source-gaps-r80-consumed-20261026.md';
const runs = ['cron-event-wire-source-gaps-20261026','ao-event-wire-source-gaps-20261026'].map(n => {
 const receipt = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/' + n + '/receipt.json',r=read(receipt);
 assert.equal(r.exit_code,0);assert.equal(r.counts.pass,1);assert.deepEqual(r.drift,[]);assert.deepEqual(r.preservation_drift,[]);
 assert.ok(!rows('runs.jsonl').some(x=>x.run_id===r.run_id));
 return {...r,receipt,report,classification:'AUTHOR_ACTUAL_SAVED_PRODUCER_PUBLIC_WIRE_SOURCE_GAPS_AND_EXPLICIT_RESTORATION'};
});
const review=read(join(root,'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/ao-process-wire-review-1117.json'));
const r80=read(review.receipt);assert.equal(r80.exit_code,0);assert.equal(r80.counts.pass,1);
assert.deepEqual(r80.source_drift,[]);assert.deepEqual(r80.preservation_drift,[]);assert.deepEqual(r80.native_drift,[]);
const coordination=runs.map(r=>({request_id:r.run_id,status:'PUBLIC_DURABLE_SOURCE_GAPS_EXPLICIT_RESTORATION_AUTHOR_PASS',
 receipt:r.receipt,report,result:'1/1 natural0;actual SDK/WebSocket;saved real producer;no replay;private source faults;repeat/no-write/restored IDs;model0',
 whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false}));
coordination.push({request_id:'W5-W4-R80-AO-PROCESS-WIRE-INDEPENDENT-CONSUMED-20261026',status:'BOUNDED_ORIGINAL_NATIVE_DIRECTORY_READER_INDEPENDENT_ACCEPTED_NO_RERUN',
 receipt:review.receipt,report,result:'1/1 natural0;820 inputs;two original phase sessions6+6;same original native directory via symlink;native/source/preservation drift[];model0',
 whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false});
for(const [f,values]of Object.entries({'runs.jsonl':runs,'coordination-requests.jsonl':coordination,'changes.jsonl':[{
 change_id:'W5-PUBLIC-SOURCE-GAPS-R80-CONSUMED-20261026',report,runs_added:2,coordination_added:3,new_raw_defects:0,production_edits:[],original_reds_preserved:true,duplicate_independent_credit:0,whole_clause_pass:false,parent_acceptance:0,goal_status:'active'}]})){
 const path=join(dir,f),last=readFileSync(path,'utf8').trimEnd().split('\n').at(-1);
 execFileSync('apply_patch',[],{input:'*** Begin Patch\n*** Update File: '+path+'\n@@\n '+last+'\n'+values.map(v=>'+'+JSON.stringify(v)+'\n').join('')+'*** End Patch\n'});
}
console.log(JSON.stringify({runs:rows('runs.jsonl').length,coordination:rows('coordination-requests.jsonl').length,changes:rows('changes.jsonl').length}));

