import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const base=join(root,'docs/plan/nonfrontend-conformance/W5/remediation'),artifacts='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read=file=>readFileSync(file,'utf8'),json=file=>JSON.parse(read(file));
const rows=name=>read(join(base,name)).trimEnd().split('\n').map(JSON.parse);
const results=[
 {name:'sdk-abort-owned-mcp',status:'INDEPENDENT_BOUNDED_SDK_ABORT_OWNED_MCP',controls:34,
  covered:'Two frozen native loopback schedules independently2/2:direct abort and external AbortController after MCP configuration while thinking request remains held. Both release owned MCP second-before-first before unrelated request resumes;borrowed listener stays406,result aborted,submits0,no repeated acquired close after continuation. Direct abort waits held cleanup;signal joins through disposal.',
  limit:'Red-green delta includes client.ts AND one signal-test asyncDispose wait after releasing cleanup gate;direct abort test unchanged. This is explicit successor-fixture evidence,not byte-identical original signal red-green. Current client.ts has later shared-close delta;all other14 inputs equal at review. Frozen abort delta only,not whole current client.',
  delta:['packages/sdk/src/client.ts','tests/nonfrontend-conformance/W6-sdk-abort-owned-mcp.spec.mjs'],current:['packages/sdk/src/client.ts']},
 {name:'sdk-close-failure-sharing',status:'INDEPENDENT_BOUNDED_SDK_CLOSE_SHARED_DRAIN',controls:39,
  covered:'Two unchanged frozen regression entries independently2/2:sync selected transport.close throws and external abort listener reenters query.close. Published closePromise prevents duplicate acquisition/drain;disposal remains pending behind held actual endpoint close,endpoint and transport each close once. Transport refusal is retained as sole original error in AggregateError;repeated disposal rejects same object. Native listener released.',
  limit:'Red-green15-input delta only client.ts;all15 current inputs equal at review. Normal multi-endpoint disposal remains concurrent. Controlled callback/close schedules only;no arbitrary recursion,hostile listener/transport release,OS crash,remote business effect or full lifecycle/instance registry.',
  delta:['packages/sdk/src/client.ts'],current:[]},
].map(item=>{const receipt=join(artifacts,'private-'+item.name+'-20261025','receipt.json'),run=json(receipt);
 assert.equal(run.exit_code,0);assert.deepEqual(run.counts,{tests:2,pass:2,fail:0,cancelled:0,skipped:0});
 assert.deepEqual(run.drift,[]);assert.deepEqual(run.author_changed,[]);assert.deepEqual(run.red_green_delta,item.delta);assert.deepEqual(run.current_drift,item.current);
 return {...item,receipt,run,report:'reviews/w6-'+item.name+'-independent-20261025.md',whole_clause_pass:false,parent_acceptance:0};});
assert.equal(rows('runs.jsonl').length,916);assert.equal(rows('coordination-requests.jsonl').length,408);
let patch='*** Begin Patch\n';
const add=(file,value)=>{assert.ok(!existsSync(file));patch+='*** Add File: '+file+'\n'+value.trimEnd().split('\n').map(l=>'+'+l).join('\n')+'\n';};
const replace=(file,before,after)=>{patch+='*** Update File: '+file+'\n@@\n'+before.split('\n').map(l=>'-'+l).join('\n')+'\n'+after.split('\n').map(l=>'+'+l).join('\n')+'\n';};
const append=(name,values)=>{const file=join(base,name),last=read(file).trimEnd().split('\n').at(-1);replace(file,last,last+'\n'+values.map(JSON.stringify).join('\n'));};
for(const result of results){
 assert.equal(rows('runs.jsonl').filter(row=>row.run_id===result.run.run_id).length,0);
 add(join(base,result.report.replace('.md','.json')),JSON.stringify(result,null,2));
 add(join(base,result.report),`# W5 ${result.name} Independent Review\n\n${result.covered}\n\n${result.limit}\n\nReceipt:${result.receipt}. Frozen15 inputs drift0;author/red source/logs/receipts bytes+mtime unchanged. Author${result.controls} controls and strict0 are provenance only,not independently rerun. Generated JS frozen but generator/schema/type authority and borrowed node_modules not certified. No Gateway Session compensation or whole MAN/lifecycle/parent acceptance.\n\nNo production/W6/cross-chat changes,subagents,build,install or provider effects;Windows USER_EXCLUDED_NOT_TESTED;original67/1096 unchanged;goal ACTIVE.\n`);
}
append('runs.jsonl',results.map(result=>({...result.run,receipt:result.receipt,review_report:result.report})));
append('coordination-requests.jsonl',results.map(result=>({request_id:result.run.run_id,report:result.report,receipt:result.receipt,status:result.status,whole_clause_pass:false})));
for(const name of ['status.md','handoff.md']){const file=join(base,name),first=read(file).split('\n')[0];replace(file,first,'2026-10-25 SDK abort/close checkpoint:two separate frozen independent2/2 runs;abort signal fixture wait delta explicit,current client later close delta excluded;close-sharing all15 current inputs equal. Public Manager CAS1/1 and AO activity binding2/2 retained.918 runs/410 queue/73 defects/531 clauses;no production edit;AO31/32 pendingW4;goal ACTIVE;whole_clause_pass=false.\n\n'+first);}
console.log(execFileSync('apply_patch',[],{input:patch+'*** End Patch\n',encoding:'utf8',maxBuffer:2*1024**2}));
