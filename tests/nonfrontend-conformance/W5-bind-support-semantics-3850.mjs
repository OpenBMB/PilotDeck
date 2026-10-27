import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parse } from 'yaml';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = file => readFileSync(file, 'utf8'), rows = file => read(file).trimEnd().split('\n').map(JSON.parse);
const source = join(cwd, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/support-product-applicability-0403.jsonl');
const selected = rows(source).filter(r => r.active_configuration || r.path.endsWith('audit-report.md') || r.path.endsWith('SKILL.md'));
assert.equal(selected.length, 30);
const root = join(artifacts, 'r3300-support-profiles-3840-a'), receipt = join(root, 'receipt.json'), run = JSON.parse(read(receipt));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(run.drift, []);
const parsed = read(run.artifact).split('\n').filter(line => line.startsWith('# {')).map(line => JSON.parse(line.slice(2)));
assert.equal(parsed.length, 18); for (const row of parsed) assert.equal(row.diagnostics.some(d => d.severity === 'fatal'), false);
assert.equal(parsed.flatMap(r => r.diagnostics).length, 1);
const types = JSON.parse(read(join(root, 'focused-types-3810.json'))); assert.equal(types.diagnostics, 0);
const fixed = {
  'E04-002': { consumer: 'Deferred brand contribution in this file and commented example config', conclusion: 'RGB string overrides only;file explicitly says future PilotConfig.brand contribution. No runtime activation claim;frontend remains excluded.', remaining: 'Future brand loader schema/activation belongs product/frontend owner.' },
  'E04-003': { consumer: 'src/pilot/config/parseMemoryConfig.ts:12-79,220-227', conclusion: 'enabled=true/provider=edgeclaw/captureStrategy=full_session/includeAssistant=true match current memory parser. This is an overlay intended for target pilotdeck.yaml;brand and model examples are comments.', remaining: 'No installation,merge,model/memory execution or commented brand acceptance.' },
  'E04-004': { consumer: 'PluginLoader.ts:93 -> PluginCommandLoader.ts:84', conclusion: 'Markdown has no frontmatter;content requests reading a global /tmp audit file and grouping by tool.3790 original native load drops this configured file after ENOTDIR and exposes zero commands.', remaining: 'Native plugin loader/product example owner reconcile file-versus-directory configuration. Command not invoked;no shell or file read of audit target.' },
  'E04-005': { consumer: 'parseHooksConfig.ts:63;matchHook.ts:3;ToolRuntime.ts:530-555 -> lifecycle/runtime/LifecycleRuntime.ts:45 -> CommandHookExecutor.ts:31-40', conclusion: 'Object matcher is normalized to undefined,which current matcher treats as all tools;this wildcard is equivalent in this example. Shell string expands TOOL_NAME,date UTC and appends /tmp/pilotdeck-audit.log. Tool name travels in JSON stdin payload;env is forwarded from context without synthesis along this inspected chain.', remaining: 'TOOL_NAME depends on caller env and may be absent/stale;cannot infer current tool from it. Product hook owner should use declared stdin data or explicit per-call env binding. Shared /tmp target is process-global,not session-scoped. Static review only;command not run.' },
  'E04-006': { consumer: 'parsePluginManifest/loadPluginFromPath;3790 receipt in checkpoint3830', conclusion: 'Name/version/hooks path parsed;hooks command is loaded. Explicit commands/audit-report.md is passed as directory and returns empty after ENOTDIR. Original files retain bytes/mtime.', remaining: 'Support counterexample pending plugin/product owner;no production fix authorized.' },
  'E04-007': { consumer: 'docker-compose.yml environment interpolation', conclusion: 'Blank API key plus model/url/port/no-proxy defaults;relative StaffDeck context is a deployment placeholder. Compose requires PILOTDECK_API_KEY. Variable names are references,not supplied credentials.', remaining: 'Prepared external StaffDeck checkout,image/runtime and credentials needed for actual deployment;no service started.' },
  'E04-056': { consumer: 'src/sop/staffdeck/StaffDeckSopDefinitions.ts:9-67;3800', conclusion: 'One approval SOP with version1 and handoff node. Explicit native loader reads one approval definition without mutation. Loader validates bundle/IDs/contextMode/model,not full node execution semantics.', remaining: 'Portable backend owns node graph validation/execution;parse is not business approval proof.' },
  'E04-083': { consumer: 'Docker Compose spec;docker-entrypoint/config environment bridge', conclusion: 'StaffDeck build context external,portable_sop/Dockerfile;health Python GET /healthz. PilotDeck build context repo root;home volume plus read-only sops bind. Endpoint sop-runtime:8091 and absolute definitionsPath/defaultSopId match mounted operator bundle;NO_PROXY includes service. Embedded health command only statically read.', remaining: 'No compose build/up,health/dependency readiness,real provider or persistent volume acceptance. Exact external checkout/key required.' },
  'E04-120': { consumer: 'Sibling fixtures/build-module-runtime/server.mjs:4-23;export-composition.mjs:540-572,637-659', conclusion: 'Node22 Debian slim,WORKDIR /app,COPY sibling server.mjs,MODULE_PORT9000,CMD node server.mjs. Exported build profiles supply per-slot identity/port,copy build context relative to profile and rewrite managed bindings. AgentLoop fixture serves TCP;other slots HTTP.', remaining: 'Image not built/run;Docker base/dependency/network behavior untested.' },
  'E04-125': { consumer: 'fixtures/replacement-skills-v1/runtime.mjs:7-36;HttpModuleClient.ts:85', conclusion: 'protocol2.0/fixture.replacement-skills.v1/pilotdeck.skills-v1/module-http-v2 with list/read match sibling profile and runtime. Frontend module fields are metadata;runtime reads manifest before serving list/read.', remaining: 'No live runtime or frontend acceptance;static source relation only.' },
  'E04-128': { consumer: 'fixtures/replacement-skills-v1/runtime.mjs:8-12,28-32', conclusion: 'Exact SKILL.md content read at startup;name/description/version align fixture hardcoded descriptor,readonly=true,slug replacement-guide,marker REPLACEMENT-SKILLS-V1-4826. Only list/read declared;read returns unchanged content for builtin slug.', remaining: 'No network launch or imported SkillManager behavior acceptance;fixture metadata is hardcoded,not generic frontmatter parser proof.' },
  'E04-162': { consumer: 'StaffDeckSopDefinitions.ts:9-67;Compose absolute definitionsPath', conclusion: 'Two distinct IDs operator_approval and operator_approval_alternate;default matches first. First includes both top-level nodes and content.nodes,with string outer version1 versus content version1.1.0;loader retains source fields and checks both node collections for contextMode/model. It does not reconcile duplicated graph representations or version authorities.', remaining: 'Backend definition owner must determine graph/version authority. Neither duplicate representation nor generic YAML validity proves business correctness;no execution.' },
};
const details = selected.map(row => {
  const file = join(cwd, row.path), raw = read(file);
  const lines = raw.split('\n');
  const anchors = lines.flatMap((text, i) => /schemaVersion|contract:|transport:|provider:|definitionsPath:|defaultSopId:|management:|defaultBaseId:|resultLimit:|localRuntime:|deployment:|"commands"|"command"|"matcher"|^FROM|^CMD|REPLACEMENT-SKILLS|^sops:|_comment/.test(text) ? [{ line: i + 1, text: text.trim() }] : []);
  const profile = parsed.find(p => p.file === row.path);
  if (!profile) { assert.ok(fixed[row.mapping_id], row.path); return { mapping_id: row.mapping_id, path: row.path, anchors, ...fixed[row.mapping_id], execution: 'STATIC_SOURCE_REVIEW_ONLY_EXCEPT_REFERENCED3790_3800', whole_clause_pass: false }; }
  const rawConfig = parse(raw), bindings = Object.entries(profile.parsed).map(([slot, value]) => ({ slot, ...value }));
  const pathRelations = Object.entries(rawConfig.modules).flatMap(([slot, binding]) => {
    const result = [];
    if (binding.definitionsPath) result.push({ slot, kind: 'SOP definitions', configured: binding.definitionsPath,
      native: profile.parsed[slot]?.definitionsPath, export: resolve(dirname(file), binding.definitionsPath),
      export_exists: existsSync(resolve(dirname(file), binding.definitionsPath)) });
    if (binding.deployment?.mode === 'build') result.push({ slot, kind: 'build context', configured: binding.deployment.context,
      export: resolve(dirname(file), binding.deployment.context), export_exists: existsSync(resolve(dirname(file), binding.deployment.context)) });
    return result;
  });
  const discarded = [];
  for (const [slot, binding] of Object.entries(rawConfig.modules)) for (const key of ['management', 'defaultBaseId', 'resultLimit']) {
    if (key in binding && !(key in (profile.parsed[slot] ?? {}))) discarded.push({ slot, field: key, configured: binding[key] });
  }
  const native = bindings.filter(b => b.provider === 'pilotdeck').map(b => b.slot);
  const external = bindings.filter(b => b.implementationId).map(b => b.slot + ':' + b.contract + '/' + b.transport);
  return { mapping_id: row.mapping_id, path: row.path, anchors, consumer: 'src/pilot/config/parseModulesConfig.ts:30,137,308,500;export-composition.mjs:483,540',
    conclusion: 'Actual native modules parse: no fatal;native=' + native.join(',') + ';external=' + external.join(',') + '. Model/provider placeholders are outside this modules-only assertion.',
    diagnostics: profile.diagnostics, parsed_bindings: bindings, path_relations: pathRelations, configured_but_not_returned: discarded,
    specific_boundary: row.path.includes('independent-v4-local') ? 'Prepared absolute Python/data/config placeholders are accepted structurally;existence/readiness not checked by parse. v4 legacy definitions/default ID intentionally empty.'
      : row.path.includes('native-five-independent') ? 'pilotdeck SOPv3 host gets explicit-import.json default plus compose_approval;KM REST53 methods/agent query scope,not StaffDeck module HTTP32.'
      : row.path.includes('formal-host') ? 'Absolute author-machine definitions path retained;portable bundle not substituted. defaultBaseId allowed but omitted by generic binding return.'
      : row.path.includes('native-five-staffdeck') ? 'SOPv3 defaults hostAdapter=staffdeck;management produces warning and is omitted from native runtime config. Relative definition base differs from exporter.'
      : row.path.includes('replacement-knowledge') ? 'Only query/resolve_citation declared;resultLimit3 allowed but omitted by generic binding return. No limit enforcement claim.'
      : row.path.includes('example-seven-build') ? 'All seven slots explicit;build contexts resolve to existing fixture directory;exporter rewrites managed hostnames. Parser alone does not activate factories.'
      : row.path.includes('example-seven-managed') ? 'Image references .invalid are placeholders;exporter supplies managed service addresses;no pulls or activation.'
      : 'Declared native/disabled/external choices and defaults retained as shown;HTTP(S)/TCP shape parsing does not prove reachability,method implementation or credentials.',
    evidence: { receipt, assertion: run.passing[0], focused_types: types },
    remaining: 'No service/model call,wire peer,export/build/deploy,full application config or frontend acceptance. Semantic differences kept for relevant product/config owner;whole parent remains open.',
    whole_clause_pass: false };
});
const discrepancies = details.filter(d => d.configured_but_not_returned?.length).map(d => ({ path: d.path, fields: d.configured_but_not_returned })); assert.equal(discrepancies.length, 3);
let patch = '*** Begin Patch\n';
function replace(file, a, b) { assert.ok(read(file).includes(a)); patch += '*** Update File: ' + file + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
assert.equal(rows(join(base, 'runs.jsonl')).length, 650);
append(join(base, 'runs.jsonl'), [{ ...run, receipt, review_report: 'reviews/support-semantics-3850.md', independent_disposition: 'AUTHOR_BOUNDED_MODULES_PARSE_NOT_PRODUCT_ACCEPTANCE' }]);
add(join(base, 'reviews/support-semantics-3850.jsonl'), details.map(JSON.stringify).join('\n'));
add(join(base, 'reviews/support-semantics-3850.md'), `# W5 Support Source Semantics3850

Reuses exact W4 support-product-applicability0403 subset:28 active configurations plus2 loaded Markdown inputs,one concrete row per original mapping ID. This does not redo162/53/109 accounting or rewrite original classifications. Each row includes consumer,source anchors,actual conclusion and remaining environment/owner obligations. Execution N/A never implies config/source acceptance.

3840 actual native modules parsing across18 profiles1/1,zero fatal,one warning:modules.sop.management unknown in native-five-staffdeck. Strict sole-root types0/${types.sources};captured original profiles unchanged. Parsed identities/contracts/transports/deployment paths,18 individual diagnostics and precise path relations retained. This does not test top-level model/router/adapter/webui settings,resolve credentials or activate factories. Managed image placeholders and external services remain unrun. v4 uses pilotdeck host/healthz and intentionally empty legacy definitions;local Python/data paths are placeholders,not prepared environment proof.

Concrete source/config differences:formal-host.defaultBaseId and replacement-knowledge.resultLimit are accepted keys but absent from returned generic binding;native-five-staffdeck.management warns and is omitted. They are not claimed effective. Product/config owners must decide whether examples should remove stale fields or runtime consumer needs supported semantics;no production repair or unconditional new finding here. Native-five-independent defaults pilotdeck SOPv3 definitions to explicit-import.json;SOPv2/v3 relative profile paths resolve from pilotHome natively versus profile directory in exporter,as3800 proves.

Example compliance3790 remains original red0/1/ENOTDIR/zero commands,types0/1335. Markdown file configured where loader scans directory;plugin/product owner fix pending. Hook wildcard object normalizes to undefined and still matches all;not a matcher failure in this example. Shell expects TOOL_NAME,but inspected ToolRuntime->LifecycleRuntime->HookRuntime->CommandHookExecutor passes toolName in JSON stdin and forwards caller env. No per-call TOOL_NAME synthesis occurs in that chain;caller env may be absent/stale. Shell/date/redirection unexecuted;global /tmp audit target is not per-session history. No audit side effect performed.

Theme explicitly awaits future brand contribution;memory overlay matches current parser. Compose references external StaffDeck context,requires API key,mounts SOP definitions read-only and selects matching operator_approval;health command only read. Dockerfile node22/CMD plus sibling server/export path mapping inspected,no image build. Replacement skill manifest/profile/runtime/Markdown identities and read-only marker align statically,no service launch. Operator bundle contains two IDs plus duplicated top/content graph and version representations;native loader does not decide backend graph/version authority. Those business semantics stay with SOP backend owner.

Detailed rows:reviews/support-semantics-3850.jsonl. Windows USER_EXCLUDED_NOT_TESTED;no channel/provider/model send,build,deploy or production edit.651 unique W5 runs,selected names345,531 clauses/177 parents retained. Goal ACTIVE;requirement-by-requirement reconciliation continues and no local-exhaustion claim.
`);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: 'W5-3850-SUPPORT-CONSUMER-DIFFERENCES', status: 'SOURCE_SEMANTICS_RECONCILED_WITH_SPECIFIC_OWNER_ACTIONS',
  report: 'reviews/support-semantics-3850.md', structured: 'reviews/support-semantics-3850.jsonl', discrepancies,
  owner: 'Plugin loading/product example;native module config/product profiles;SOP backend graph/version authority',
  request: 'Reconcile3790 configured Markdown path,TOOL_NAME input contract,discarded management/defaultBaseId/resultLimit fields and SOP graph/version semantics. No W5 production repair authorized.',
  cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: 'W5-3850-SUPPORT-SEMANTICS', production: [], runs: [run.run_id], semantic_rows: 30,
  w5_runs: 651, selected_w5_green_names: 345, bounded_w6_repair_groups: 63, provider_sends: 10, whole_clause_pass: false }]);
const update = 'Checkpoint3850:original W4 named support subset30 files now has concrete consumer/source semantics,not E04/E05 accounting redo.18 modules profiles actual parse1/1/types0/1335,zero fatal/one management warning;defaultBaseId/resultLimit dropped fields retained as config-owner action.3790 command red and hook env/SOP graph/path limits explicit.651 unique W5 runs/531 clauses,selected345/W6 repair groups63/provider10;no parent closure,goal ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const file = join(base, name), h = read(file).split('\n')[0]; replace(file, h, h + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ runs: 651, semantic_rows: details.length, profiles: parsed.length, discrepancies, queue_rows: rows(join(base, 'coordination-requests.jsonl')).length }));
