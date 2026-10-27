import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join, relative, resolve } from 'node:path';

const workspace = process.cwd(), base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r70-successor-frozen-20261025-1715-c';
const read = path => readFileSync(path, 'utf8'), json = path => JSON.parse(read(path));
const manifest = json(join(out, 'candidate.json')), candidate = manifest.candidate;
const runs = ['original','supplement','w6'].map(name => json(join(out, name + '-receipt.json')));
assert.deepEqual(runs.map(x => [x.counts.pass,x.counts.fail,x.exit_code,x.natural_exit]), [[8,0,0,true],[4,1,1,true],[26,0,0,true]]);
const types = json(join(out, 'types-receipt.json')); assert.equal(types.diagnostics.length, 0);
const preservation = json(join(out, 'preservation.json'));
for (const row of preservation) {
  assert.equal(statSync(row.source).mtimeMs, row.source_mtime_ms); assert.ok(readFileSync(row.source).equals(readFileSync(row.copy)));
}
const selectedCheck = join(out, 'selected-verification'); mkdirSync(selectedCheck, { recursive: true });
execFileSync('tar', ['-xf', join(out, 'historical/w6-selected-inputs.tar'), '-C', selectedCheck]);
for (const file of manifest.selected) assert.ok(readFileSync(join(selectedCheck,file)).equals(readFileSync(join(candidate,file))),file);
for (const row of manifest.controls) assert.ok(readFileSync(row.original).equals(readFileSync(row.copy)),row.file);
const metadata = [];
function inventory(directory) {
  for (const item of readdirSync(directory)) {
    const path = join(directory,item), info=lstatSync(path);
    if (info.isDirectory()) inventory(path);
    else if (info.isSymbolicLink()) {
      const target=readlinkSync(path), resolved=resolve(directory,target);
      assert.ok(resolved.startsWith(candidate+'/'), 'external dependency link '+path);
      metadata.push({ path, kind:'symlink', target, bytes:info.size, mtime_ms:info.mtimeMs });
    } else metadata.push({ path, kind:'file', bytes:info.size, mtime_ms:info.mtimeMs });
  }
}
inventory(join(candidate,'node_modules')); inventory(join(candidate,'packages/sdk/dist')); inventory(join(candidate,'packages/sdk/generated'));
inventory(join(candidate,'src/extension/plugins/builtin'));
const currentDifferences = manifest.sources.filter(row => row.origin === 'CURRENT_DEPENDENCY_CAPTURE' &&
  (!existsSync(row.source) || !readFileSync(row.source).equals(readFileSync(row.copy)))).map(row=>row.file);
const report='reviews/r70-frozen-successor-delivery-20261025.md';
const w6report='reviews/w6-plugin-native-coverage-frozen-independent-20261025.md';
const verification={ candidate, selected_tar_inputs:manifest.selected.length, selected_tar_bytes_equal:true,
  original_r70_files:manifest.controls, captured_source_inputs:manifest.sources.length,
  private_dependency_entries:metadata.length, current_dependency_byte_differences:currentDifferences,
  preservation_drift:[], historical_author_input_binding:false, historical_raw_broad_tsc_available:false,
  original8:runs[0], supplement:runs[1], w6:runs[2], types,
  remaining:['builtin callback/resource reconstruction red','W4 independent successor disposition','W6 newer participant interface successor not covered','formal Web HTTP/subprocess/config/files full chain'],
  whole_clause_pass:false,parent_acceptance:0 };
let patch='*** Begin Patch\n';
function add(file,value) { assert.ok(!existsSync(file)); patch+='*** Add File: '+file+'\n'+value.trimEnd().split('\n').map(x=>'+'+x).join('\n')+'\n'; }
function replace(file,before,after) { patch+='*** Update File: '+file+'\n@@\n'+before.split('\n').map(x=>'-'+x).join('\n')+'\n'+after.split('\n').map(x=>'+'+x).join('\n')+'\n'; }
function append(name,rows) { const file=join(base,name),last=read(file).trimEnd().split('\n').at(-1); replace(file,last,last+'\n'+rows.map(JSON.stringify).join('\n')); }
add(join(out,'dependency-inputs.json'),JSON.stringify(metadata,null,2));
add(join(out,'verification.json'),JSON.stringify(verification,null,2));
add(join(base,report.replace('.md','.json')),JSON.stringify(verification,null,2));
add(join(base,report),`# R70 Frozen Successor Delivery

New stable candidate: ${candidate}. Manifest: ${out}/candidate.json (888 captured source inputs, original source/copy paths, byte lengths and mtimes). Dependency inventory: ${out}/dependency-inputs.json (${metadata.length} private node_modules/SDK generated entries). Dependencies are private copies, all symlinks remain inside candidate; no live workspace node_modules link. The W6 16:39 selected tar's 25 inputs compare byte-equal after execution. Other local dependency closure inputs were captured at this new candidate's actual timestamp; this is not a reconstruction of the historical author closure. Current dependency byte differences after capture: ${JSON.stringify(currentDifferences)}.

Original R70 two test files were copied verbatim from its frozen candidate at their exact repository-relative paths. Their original source mtimes are 1792912603789.315 and 1792913347682.2607, lengths3393 and8444 bytes. The new manifest records both provenance and copy paths; verification.json records byte equality. Original six W4 plus two W5 controls pass8/8 exit0 with natural process completion, no force-exit, private HOME/PILOT_HOME/TMPDIR/output, disabled TSX cache, one serial runner. Full command/cwd/times/exit/TAP names are in original-receipt.json and original.log. Original disposer-pending and repeated lease-release assertions are retained exactly.

Supplement separately4pass/1fail exit1, natural completion: failed disk reconstruction retains fence and explicit repaired retry loads version2/style content; a native held full refresh and style reload cannot publish through a deletion fence; held cancellation rebuild stays fenced through concurrent refresh. The resource freshness assertion is RED: builtin cloneBuiltinPlugin creates a new wrapper but copies createCustomRouter/dispose closures. After the original disposer closes its resource, cancelled finish succeeds and re-admits a router whose decide rejects 'original resource closed'. This is a concrete author counterexample, not a type/fixture failure. It is retained as W5-PLUGIN-DELETE-CANCELLED-RESOURCE-01; no production repair. Original8 green does not close resource usability or all builtin reconstruction.

Complete focused type output: ${out}/types-raw.log; roots/exit/times: types-receipt.json. Sixteen roots include original tests, supplementary test, W5 runtime/registry and eleven W6 roots;1440 source files, selected0/dependency0,total0,exit0. No filtering can hide dependency diagnostics in this runner.

Historical correction: the earlier author types.log is only a319-byte summary of broad tsc exit2; its raw broad compiler output and exact historical inputs were not captured and cannot be supplied retrospectively. Do not call that historical check green. Preserved W6 historical types-final.log provides the three dependency diagnostics: TS18048 'result is possibly undefined' twice and TS2339 authorization absent on PluginDeletionResult once, all in PluginRuntime. Those are relevant, contrary to the earlier filename-filter summary. New selected PluginRuntime captures result in deletionResult, rejects absent/non-authorized variants and then accesses its authorization; the full new selected+dependency check is0. No claim that current0 rewrites historical exit2. All original logs/receipts remain unchanged; historical/ contains byte/mtime-bound copies, preservation drift0.

Capture history: initial directory1715 stopped on transpileModule attempting a declaration file before any behavior. Predecessor1715-b executed8/8,4/5,26/26 but dependency inventory found three absolute pnpm symlinks pointing at the workspace. Those raw runs and type0 are retained and registered with the limitation, not accepted as private dependency proof. Successor1715-c relocates exactly those three links to candidate-local same package paths before execution, preserves all source bytes, and reruns the three commands plus types. dependency-relocations.json records the exact changes. No additional unique behavior coverage is inferred from the repeated predecessor runs.

Same candidate independently executes W6 native coverage26/26 natural exit0; see ${w6report}. This only accepts the frozen native26 scope. The current W6 participant interface has a newer successor; it is not silently included. Programmatically driven participant records and fixture resource adapters do not prove original Web HTTP deletion/subprocess/config/file completion. W4 independently signs its own successor disposition; this W5 delivery does not manufacture a W4 PASS.

New local74th raw defect is supplemental; original67/1096 unchanged. No production/W6/W4 files edited, external provider effects, cross-chat sends or goal mutation. Windows USER_EXCLUDED_NOT_TESTED;parent_acceptance0;whole_clause_pass=false;goal ACTIVE.
`);
add(join(base,w6report),`# W6 Native Coverage Frozen Independent Review

W5 independently executed the six original selected test files from W6 plugin-native-coverage-20261025/selected-inputs.tar on the new private frozen candidate. Native provider/SDK/authority/barrier/assembly and repaired owner controls:26/26,exit0,natural completion,no force-exit. Receipt:${out}/w6-receipt.json;raw TAP:${out}/w6.log. Same candidate type roots/dependencies0,exit0;raw ${out}/types-raw.log. All25 tar entries are byte-equal, including all six test files; local transitive dependencies have their own new input paths/length/mtime manifest. No claim of historical complete-closure equivalence.

Real SQLite/canonical temporary files/PluginRuntime and child-process authority are exercised. Provider waits held catalog and original SDK disposal, retains exact failed false disposer without replay, rebuilds surviving SDK disk objects and refuses absent/foreign participants. Fixture retained project resource adapters and programmatically prepared/completed participant records remain limited evidence. Two actual createLocalGateway command-generation controls do not exercise a permitted native Web delete. Formal HTTP DELETE, real plugin subprocess stop, config/files commit, lost ACK and W8 participant consumer remain separate. The newer participant-alignment source is outside this frozen predecessor.

The separate W5 cancellation-resource supplement has a preserved1/5 red despite original8 and native26 greens. Do not merge counts into a synthetic end-to-end PASS or infer callback freshness from wrapper identity. Independent bounded native26 only;whole_clause_pass=false;parent_acceptance0;goal ACTIVE. No production or W6 edits and no cross-chat send.
`);
const counts=Object.fromEntries(['runs.jsonl','coordination-requests.jsonl','changes.jsonl','defects.jsonl'].map(name=>[name,read(join(base,name)).trimEnd().split('\n').length]));
assert.deepEqual(counts,{'runs.jsonl':1152,'coordination-requests.jsonl':588,'changes.jsonl':247,'defects.jsonl':73});
const predecessorRuns = ['original','supplement','w6'].map(name => json(join(out.replace(/-c$/, '-b'),name+'-receipt.json')));
append('runs.jsonl',[...predecessorRuns.map(run=>({...run,review_report:report,classification:'PRESERVED_PREDECESSOR_WITH_THREE_EXTERNAL_PNPM_SYMLINKS_NOT_PRIVATE_DEPENDENCY_ACCEPTANCE',production_edits:[]})),...runs.map(run=>({...run,review_report:run===runs[2]?w6report:report,classification:run===runs[1]?'AUTHOR_COUNTEREXAMPLE_RESOURCE_FRESHNESS_WITH_FOUR_BOUNDED_CONTROLS':'FROZEN_BOUND_SOURCE_BOUNDED_RECHECK',production_edits:[]}))]);
append('defects.jsonl',[{id:'W5-PLUGIN-DELETE-CANCELLED-RESOURCE-01',canonical_id:'W5-PLUGIN-DELETE-CANCELLED-RESOURCE-01',priority:1,status:'OPEN_AUTHOR_COUNTEREXAMPLE',supplemental:true,owner:'PluginRuntime cancelled reconstruction owner;W4 independent disposition pending',summary:'Cancelled builtin deletion re-admits shallow-cloned callback closure backed by a disposed resource.',source:['src/extension/plugins/runtime/PluginRuntime.ts:335','src/extension/plugins/runtime/PluginRuntime.ts:902'],test:manifest.extraTest,receipt:runs[1].receipt,report,production_repair:false,original_global_findings_denominator_unchanged:true,whole_clause_pass:false,parent_acceptance:0}]);
append('coordination-requests.jsonl',[{request_id:'W5-R70-FROZEN-SUCCESSOR-DELIVERY-20261025',responds_to:'Coordinator16:55 / W4 R70 intake1625',status:'FROZEN_ORIGINAL8_PASS_SUPPLEMENT_RESOURCE_RED',report,candidate:join(out,'candidate.json'),receipt:runs[0].receipt,types:join(out,'types-raw.log'),original_controls_byte_equal:true,natural_exit:true,resource_red:runs[1].receipt,whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false},
{request_id:'W5-W6-NATIVE26-FROZEN-INDEPENDENT-20261025',status:'INDEPENDENTLY_VERIFIED_BOUNDED_NATIVE26',report:w6report,receipt:runs[2].receipt,fixture_participant_only:true,formal_web_chain_accepted:false,whole_clause_pass:false,parent_acceptance:0,cross_chat_message_sent:false}]);
append('changes.jsonl',[{change_id:'W5-R70-FROZEN-SUCCESSOR-DELIVERY-20261025',report,candidate:join(out,'candidate.json'),runs_added:2,production_edits:[],original_red_preserved:true,new_resource_red_preserved:true,whole_clause_pass:false},
{change_id:'W5-W6-NATIVE26-FROZEN-INDEPENDENT-20261025',report:w6report,receipt:runs[2].receipt,runs_added:1,production_edits:[],whole_clause_pass:false}]);
for(const name of ['status.md','handoff.md']) {const file=join(base,name),first=read(file).split('\n')[0];replace(file,first,'2026-10-25 R70 frozen delivery:exact original8/8 natural exit0;separate supplement4/5 preserves builtin callback-resource red;W6 tar native26/26 natural exit0;types selected0/dependency0/1440.888 input manifest/private dependencies,old exit2 preserved and not accepted.1158 runs/590 coordination/74 raw defects/531 subrequirements/249 changes;formal Web chain/new participant successor unaccepted;goal ACTIVE;whole_clause_pass=false.\n\n'+first);}
console.log(execFileSync('apply_patch',[],{input:patch+'*** End Patch\n',encoding:'utf8',maxBuffer:2*1024**2}));
console.log(JSON.stringify({runs:1158,coordination:590,raw_defects:74,changes:249,dependency_entries:metadata.length}));
