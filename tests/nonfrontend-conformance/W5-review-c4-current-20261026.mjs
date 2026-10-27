import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const out = path.join(base, 'W5/c4-current-integration-independent-20261026');
assert.equal(fs.existsSync(out), false);
assert.ok(fs.statfsSync(root).bavail * fs.statfsSync(root).bsize >= 10 * 1024 ** 3);
function snap(file) { return { file, bytes: fs.readFileSync(file), mtime: fs.statSync(file, { bigint: true }).mtimeNs }; }
function changed(rows) { return rows.filter(r => !r.bytes.equals(fs.readFileSync(r.file)) || r.mtime !== fs.statSync(r.file, { bigint: true }).mtimeNs).map(r => r.file); }
const authors = Object.fromEntries(['red','fixed','boundaries'].map(name => {
  const dir = path.join(base, 'W6/remediation/c4-restoration-' + name + '-20261026');
  return [name, { dir, manifest: JSON.parse(fs.readFileSync(path.join(dir, 'inputs.json'))) }];
}));
const preserved = Object.values(authors).flatMap(({ dir, manifest }) => [...manifest.inputs.map(r => r.copy),
  ...fs.readdirSync(dir).map(f => path.join(dir, f)).filter(f => fs.statSync(f).isFile())]).map(snap);
const differences = authors.red.manifest.inputs.filter(r => !fs.readFileSync(r.copy).equals(fs.readFileSync(path.join(authors.fixed.manifest.candidate,r.file)))).map(r=>r.file);
assert.deepEqual(differences.sort(), ['src/cli/PluginContributionAuthority.ts','src/cli/ProjectRuntimeRegistry.ts']);
fs.mkdirSync(out);
const candidates = {};
for (const [name,{manifest}] of Object.entries(authors)) {
  const candidate = path.join(out, name, 'PilotDeck'); fs.mkdirSync(path.dirname(candidate));
  execFileSync('cp',['-cR',manifest.candidate,candidate]);
  assert.equal(manifest.inputs.length,1629);
  for (const row of manifest.inputs) assert.ok(fs.readFileSync(row.copy).equals(fs.readFileSync(path.join(candidate,row.file))));
  candidates[name] = candidate;
}
const test = 'tests/nonfrontend-conformance/W5-c4-current-integration-20261026.spec.mjs';
fs.copyFileSync(path.join(root,test),path.join(candidates.boundaries,test),fs.constants.COPYFILE_EXCL);
const before = Object.entries(authors).flatMap(([name,{manifest}]) => manifest.inputs.map(r=>path.join(candidates[name],r.file))).map(snap);
before.push(snap(path.join(candidates.boundaries,test)));
const originalTest = 'tests/nonfrontend-conformance/W6-c4-cancelled-restoration.spec.mjs';
const checks = [
  { name:'red',candidate:'red',argv:authors.red.manifest.argv,expectedCode:1,expected:{tests:1,pass:0,fail:1,cancelled:0,skipped:0} },
  { name:'fixed',candidate:'fixed',argv:authors.fixed.manifest.argv,expectedCode:0,expected:{tests:1,pass:1,fail:0,cancelled:0,skipped:0} },
  { name:'boundaries',candidate:'boundaries',argv:authors.boundaries.manifest.argv,expectedCode:0,expected:{tests:2,pass:2,fail:0,cancelled:0,skipped:0} },
  { name:'supplement',candidate:'boundaries',argv:['--import','tsx','--test','--test-concurrency=1','--test-timeout=20000',test],expectedCode:0,expected:{tests:2,pass:2,fail:0,cancelled:0,skipped:0} },
  { name:'web-cancelled',candidate:'boundaries',argv:['--import','tsx','--test','--test-concurrency=1','--test-timeout=90000','--test-name-pattern=cancelled$','tests/nonfrontend-conformance/W8-native-delete-split.spec.mjs'],expectedCode:0,expected:{tests:1,pass:1,fail:0,cancelled:0,skipped:0} },
  { name:'types',candidate:'boundaries',argv:['tests/nonfrontend-conformance/W6-plugin-deletion-types.mjs'],expectedCode:0 },
];
const setup = { author_roots:Object.fromEntries(Object.entries(authors).map(([n,a])=>[n,a.dir])),candidates,differences,
  original_assertion_bytes_equal:fs.readFileSync(path.join(candidates.red,originalTest)).equals(fs.readFileSync(path.join(candidates.fixed,originalTest))),
  frozen_inputs_each:1629,supplement:test,dependencies:authors.boundaries.manifest.dependencies,external_mutable_dependencies:true };
assert.equal(setup.original_assertion_bytes_equal,true);
fs.writeFileSync(path.join(out,'candidate.json'),JSON.stringify(setup,null,2)+'\n',{flag:'wx'});
fs.copyFileSync(new URL(import.meta.url),path.join(out,'runner.mjs'));
const receipts = [];
for (const check of checks) {
  const runtime = path.join(out,'runtime',check.name);
  for(const dir of ['home','tmp','scenes','web']) fs.mkdirSync(path.join(runtime,dir),{recursive:true});
  const env={...authors.boundaries.manifest.env,HOME:path.join(runtime,'home'),TMPDIR:path.join(runtime,'tmp'),
    W6_OWNER_ARTIFACT:path.join(runtime,'scenes'),W8_SPLIT_C5:'1',W8_NATIVE_ARTIFACT:path.join(runtime,'web')};
  delete env.NODE_OPTIONS;
  const started_at = new Date().toISOString();
  const result=spawnSync(authors.boundaries.manifest.executable,check.argv,{cwd:candidates[check.candidate],env,encoding:'utf8',timeout:check.name==='web-cancelled'?100000:60000,maxBuffer:4*1024**2});
  const log=(result.stdout??'')+(result.stderr??'');
  fs.writeFileSync(path.join(out,check.name+'.stdout.log'),result.stdout??'',{flag:'wx'});
  fs.writeFileSync(path.join(out,check.name+'.stderr.log'),result.stderr??'',{flag:'wx'});
  const counts=Object.fromEntries(['tests','pass','fail','cancelled','skipped'].map(k=>[k,Number(log.match(new RegExp('^# '+k+' (\\d+)$','m'))?.[1]??0)]));
  const receipt={run_id:'W5-C4-CURRENT-INDEPENDENT-20261026-'+check.name.toUpperCase(),check:check.name,candidate:candidates[check.candidate],
    executable:authors.boundaries.manifest.executable,argv:check.argv,env,started_at,finished_at:new Date().toISOString(),exit_code:result.status,signal:result.signal,error:result.error?.message,
    natural_exit:result.status!==null&&result.signal===null,counts,drift:changed(before),author_changed:changed(preserved),expected_code:check.expectedCode,
    classification:check.name==='red'?'ORIGINAL_RED_REPRODUCED_NOT_PASS':check.name==='types'?'FOCUSED_TYPES':'INDEPENDENT_CURRENT_INTEGRATION',
    whole_clause_pass:false,parent_acceptance:0};
  fs.writeFileSync(path.join(out,check.name+'.receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'}); receipts.push(receipt);
  console.log(JSON.stringify({check:check.name,exit_code:result.status,counts,drift:receipt.drift,author_changed:receipt.author_changed}));
  assert.equal(result.status,check.expectedCode,log); assert.equal(result.signal,null); assert.equal(result.error,undefined);
  if(check.expected)assert.deepEqual(counts,check.expected);
  if(check.name==='types')assert.match(log,/"selectedDiagnostics":0,"otherDependencyDiagnostics":0/);
  assert.deepEqual(receipt.drift,[]);assert.deepEqual(receipt.author_changed,[]);
}
fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify({...setup,receipts,production_edits:[],whole_clause_pass:false,parent_acceptance:0},null,2)+'\n',{flag:'wx'});
