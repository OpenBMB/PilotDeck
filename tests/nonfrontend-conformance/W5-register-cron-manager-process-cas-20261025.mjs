import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const runs = ['a','b'].map(suffix => {
  const dir = join(artifacts, 'r3300-cron-manager-process-cas-20261025-' + suffix);
  return { ...json(join(dir,'receipt.json')), receipt: join(dir,'receipt.json'), focused_types: json(join(dir,'focused-types-3810.json')) };
});
assert.equal(runs[0].exit_code, 1); assert.equal(runs[0].focused_types.diagnostics, 13);
assert.equal(runs[1].exit_code, 0); assert.equal(runs[1].counts.pass, 1); assert.equal(runs[1].focused_types.diagnostics, 0);
assert.deepEqual(runs[0].drift, []); assert.deepEqual(runs[1].drift, []);
const dir = join(artifacts, 'r3300-cron-manager-process-cas-20261025-b');
const candidate = json(runs[1].candidate);
for (const file of candidate.files) assert.ok(readFileSync(join(root,file)).equals(readFileSync(join(dir,file))),file);
const log = read(runs[1].artifact), diagnostic = JSON.parse(log.split('\n').find(line => line.startsWith('# {"projectScoped"')).slice(2));
assert.equal(new Set(diagnostic.pids).size, 2); assert.equal(diagnostic.loser,'conflict'); assert.equal(diagnostic.coldRevision,1);
const report = 'reviews/cron-manager-process-cas-20261025.md';
const clauses = ['cron/CALL/BEHAVIOR','cron/LIFE/BEHAVIOR','cron/PERSIST/BEHAVIOR','cron/UNI-03/BOUNDARY'];
const result = { status: 'AUTHOR_EXECUTED_PUBLIC_MANAGER_PROCESS_CAS', runs, diagnostic, frozen_inputs:candidate.files.length,
  covered:'Two independent Node processes each construct,bind and start actual CronManager on one private home/project. Native migration/discovery/registration/recovery complete;each lists same revision0 task and creates exactly one runtime. Winner public updateTask holds original native write inside root SQLite transaction. Loser public updateTask starts;third root-lock acquisition times out and cannot steal live owner. Release commits winner revision1,loser receives explicit conflict. Both public lists and fresh native cold store retain winner message/revision1,history empty,submits0;both managers stop before IPC completion and both worker exits0 are joined. Future once task avoids timer effects.',
  reuse:'R57/R58/R59 already independently cover lower-layer CAS,live/killed owners,mixed writers,migration and execution locks. This adds public started Manager path only,not another independent acceptance or replacement of original3550. No rerun of existing lower-layer tests.',
  fixture_history:'a scoped variant reached correct conflict,but second attempted projectKey omission is unsupported by CronUpdateInput and rejected by Runtime before native mutation;worker exits before held phase. a0/1 and13 fixture-only type diagnostics retained. b removes invalid second variant,retains supported project-scoped behavior,and changes private method injection to structural cast plus explicit env/home types;1/1 strict0. No production edit.',
  remaining:'One supported update call per process,one same-host local filesystem project,upgraded native provider. Controlled Gateway facade never receives turn. No full Gateway startup,timer dispatch,recovery of active business run,power-loss/cross-host/networkFS/old writer or whole shared closure acceptance. Windows USER_EXCLUDED_NOT_TESTED. Original requirement remains multiple writers with cross-process expectedRevision protection.',
  whole_clause_pass:false };
assert.equal(rows('runs.jsonl').length,913); assert.equal(rows('coordination-requests.jsonl').length,406);
let patch='*** Begin Patch\n';
const add=(file,value)=>{assert.ok(!existsSync(file));patch+='*** Add File: '+file+'\n'+value.trimEnd().split('\n').map(l=>'+'+l).join('\n')+'\n';};
const replace=(file,before,after)=>{patch+='*** Update File: '+file+'\n@@\n'+before.split('\n').map(l=>'-'+l).join('\n')+'\n'+after.split('\n').map(l=>'+'+l).join('\n')+'\n';};
const append=(name,values)=>{const file=join(base,name),last=read(file).trimEnd().split('\n').at(-1);replace(file,last,last+'\n'+values.map(JSON.stringify).join('\n'));};
add(join(base,report.replace('.md','.json')),JSON.stringify(result,null,2));
add(join(base,report),`# W5 Public CronManager Cross-Process CAS\n\n${result.covered}\n\nFinal b1/1,strict0/${runs[1].focused_types.sources},${candidate.files.length} frozen inputs drift0. Two PIDs:${diagnostic.pids.join(',')}.\n\n${result.reuse}\n\n${result.fixture_history}\n\n${result.remaining}\n\n915 runs/407 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;goal ACTIVE.\n`);
for(const run of runs)assert.equal(rows('runs.jsonl').filter(row=>row.run_id===run.run_id).length,0);
append('runs.jsonl',runs.map(run=>({...run,review_report:report})));
append('coordination-requests.jsonl',[{request_id:'W5-CRON-MANAGER-PROCESS-CAS-20261025',status:result.status,report,whole_clause_pass:false}]);
let links=0;
for(const before of read(join(base,'clauses.jsonl')).trimEnd().split('\n')){const row=JSON.parse(before);if(!clauses.includes(row.subrequirement_id))continue;
 row.cron_manager_process_cas_20261025={report,receipt:runs[1].receipt,assertions:runs[1].passing,original_remaining_preserved:row.remaining,whole_clause_pass:false};
 replace(join(base,'clauses.jsonl'),before,JSON.stringify(row));links++;}
assert.equal(links,4);
for(const name of ['status.md','handoff.md']){const file=join(base,name),first=read(file).split('\n')[0];replace(file,first,'2026-10-25 public Manager writer checkpoint:two independent started CronManagers public updateTask final b1/1 strict0,one winner revision1/one explicit conflict,submits0,both stopped/exited;initial unsupported omission fixture retained.915 runs/407 queue/73 defects/531 clauses;existing R57/R58/R59 reused;AO31/32 pendingW4;goal ACTIVE;whole_clause_pass=false.\n\n'+first);}
console.log(execFileSync('apply_patch',[],{input:patch+'*** End Patch\n',encoding:'utf8',maxBuffer:2*1024**2}));
