import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const fixture = 'products/pilotdeck-staffdeck-sop/fixtures/replacement-skills-v1/';
const document = fixture + 'README.md', skillFile = fixture + 'skills/replacement-guide/SKILL.md';
const runtime = fixture + 'runtime.mjs', checks = fixture + 'checks.mjs';
const domain = 'src/composition/domainPorts.ts', http = 'src/composition/HttpModuleClient.ts';
const read = file => readFileSync(join(workspace, file), 'utf8');
const anchor = (file, needle) => {
  const lines = read(file).split('\n'), index = lines.findIndex(line => line.includes(needle));
  assert.ok(index >= 0, file + ':' + needle);
  return { file, line: index + 1, text: lines[index].trim() };
};
const require = createRequire(import.meta.url);
const { parse } = require('yaml');
const profile = parse(read(fixture + 'profile.yaml'));
const manifest = JSON.parse(read(fixture + 'manifest.json'));
assert.deepEqual(profile.modules.skills.methods, ['list', 'read']);
assert.deepEqual(manifest.methods, ['list', 'read']);
for (const key of ['implementationId', 'contract', 'transport']) assert.equal(profile.modules.skills[key], manifest[key]);
assert.equal(profile.modules.skills.frontendModule, manifest.frontend.module);
assert.equal(profile.modules.sop.enabled, false); assert.equal(profile.modules.knowledge.enabled, false);
assert.equal(profile.modules.skills.endpoint, 'http://127.0.0.1:19643');
assert.equal(manifest.frontend.buildMarker, 'pilotdeck.skills.ui/v1');
const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(read(skillFile));
assert.ok(frontmatter);
assert.deepEqual(parse(frontmatter[1]), { name: 'Replacement guide', description: 'Read-only Skills replacement acceptance fixture.', version: '1.0.0' });
assert.ok(read(skillFile).includes('REPLACEMENT-SKILLS-V1-4826'));
const mappings = [
  { claim: 'Versioned read-only Skills fixture uses existing public Ports',
    anchors: [anchor(document, 'existing `pilotdeck.skills/v1` Port'), anchor(runtime, 'const manifest = JSON.parse'),
      anchor(runtime, "scope: 'builtin', readonly: true"), anchor(checks, 'const management = createSkillManagementPort(binding)'),
      anchor(checks, 'const runtime = createSkillModulePort(binding)')],
    assessment: 'Parsed profile and manifest agree on identity/contract/transport/methods/frontendModule;SOP and Knowledge disabled. Skill YAML frontmatter parses and marker exists. Native Port source projects the management list item slug into runtime name and accepts content from the read result. Static correspondence only;no child process or HTTP request executed.' },
  { claim: 'Focused check covers actual manifest/correlation and negative boundaries',
    anchors: [anchor(document, 'actual runtime manifest/correlation'), anchor(runtime, 'inReplyTo: call.messageId'),
      anchor(http, 'response.inReplyTo !== messageId'), anchor(checks, "error => error.code === 'SKILL_NOT_FOUND'"),
      anchor(checks, "error => error.code === 'MODULE_PROTOCOL_INCOMPATIBLE'"), anchor(checks, "assert.equal(call.error.code, 'MODULE_CAPABILITY_UNAVAILABLE')")],
    assessment: 'Fixture echoes messageId/requestId and current HttpModuleClient validates response correlation. checks.mjs exercises ordinary correlated calls and wrong manifest identity,not a tampered-correlation negative case. Port create rejects undeclared method before dispatch;direct client create reaches fixture409. These are source assertions,not a fresh PASS or a transport-wide conformance matrix.' },
  { claim: 'Runtime and management list/read preserve expected marker and machine error',
    anchors: [anchor(checks, "assert.match(read.content, /REPLACEMENT-SKILLS-V1-4826/)"),
      anchor(checks, "assert.equal((await runtime.list({}))[0].name, 'replacement-guide')"),
      anchor(domain, 'const name = typeof value.slug === "string" ? value.slug : value.name'),
      anchor(domain, 'code: response.code'), anchor(runtime, "return fail(404, 'SKILL_NOT_FOUND'")],
    assessment: 'Runtime name uses slug rather than display name. Missing management read checks SKILL_NOT_FOUND. Generic HttpModuleClient semantic validation requires matching top-level/error codes;fixture supplies both. Broader error/status/retry/pagination/scope combinations are not asserted here.' },
  { claim: 'Read-only fixture does not mutate skill content',
    anchors: [anchor(document, 'No file/state mutation.'), anchor(runtime, "const content = await readFile(join(root, 'skills/replacement-guide/SKILL.md')"),
      anchor(runtime, 'REPLACEMENT_SKILLS_EVIDENCE_PATH'), anchor(runtime, 'if (!manifest.methods.includes(operation))')],
    assessment: 'Skill content and manifest are loaded once at startup and never rewritten. Optional evidence JSONL is appended before undeclared-operation rejection,so read-only/no-state-mutation must refer to business skill state;configured evidence logging can write even for a refused create. No new defect is asserted from this intended instrumentation. Content changes require a process restart to become visible.' },
  { claim: 'Frontend selected/absent imports and runtime projection',
    anchors: [anchor(checks, 'const generated = renderGeneratedEntrypoint(profile)'),
      anchor(checks, 'absent.modules.skills.enabled = false'), anchor(checks, 'assert.deepEqual(actual,'),
      anchor(document, 'Build marker is `pilotdeck.skills.ui/v1`')],
    assessment: 'Check source names generator presence/absence,Knowledge import absence,endpoint absence and an exact sanitized router projection. Manifest contains buildMarker but checks.mjs has no buildMarker assertion. Imported generator/router/UI modules were not loaded or run by this W5 review. Browser rendering,actual generated build and frontend marker require their original separate evidence.' },
  { claim: 'Independent normal UI workflow has explicit prerequisites',
    anchors: [anchor(document, 'PILOTDECK_BUNDLED_SKILLS_DIR'), anchor(document, 'profile has no configured model'),
      anchor(document, 'If19643 is occupied'), anchor(document, 'The default fixture is trusted local loopback')],
    assessment: 'Three shell fences are syntax-only checked. Fixed node/PATH,ports,isolated home/auth DB,frontend build,host startup and normal browser instructions remain operator prerequisites. No model credentials are configured by profile;native modelProvider enabled is not model acceptance. Existing UI path-classifier configuration is a documented prerequisite,not newly verified here.' },
  { claim: 'Skill guide is fixture data rather than execution authorization',
    anchors: [anchor(skillFile, 'Read-only Skills replacement acceptance fixture.'), anchor(skillFile, 'REPLACEMENT-SKILLS-V1-4826')],
    assessment: 'Entire guide/frontmatter read as fixture content. Its independent-process sentence describes the service design;reading it does not demonstrate process execution. No instruction in fixture content authorizes build/UI/external work beyond this W5 scope.' },
];
const syntax = [];
const fences = [...read(document).matchAll(/^```sh\n([\s\S]*?)^```/gm)];
assert.equal(fences.length, 3);
for (const [index, match] of fences.entries()) {
  const result = spawnSync('bash', ['-n'], { input: match[1], encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  syntax.push({ fence: index + 1, check: 'bash -n stdin', exit_code: result.status, commands_executed: false });
}
for (const file of [runtime, checks]) {
  const result = spawnSync(process.execPath, ['--check', join(workspace, file)], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  syntax.push({ file, check: 'node --check', exit_code: result.status, modules_loaded: false });
}
const files = [...new Set([document, skillFile, runtime, checks, fixture + 'manifest.json', fixture + 'profile.yaml', domain, http])];
const inputs = files.map(file => { const stat = statSync(join(workspace, file)); return { file, size: stat.size, mtime_ms: stat.mtimeMs }; });
const report = 'reviews/support-skills-fixture-applicability-20261025.md';
const evidence = { status: 'READ_ONLY_SKILLS_FIXTURE_SOURCE_APPLICABILITY_NO_RUNTIME_EXECUTION', documents: [document, skillFile], mappings, syntax, inputs,
  parsed_data: { manifest, skills_binding: profile.modules.skills, skill_frontmatter: parse(frontmatter[1]) },
  remaining: 'Normal browser/build/runtime-route/host deployment and independent original receipt remain separate owner work. No historical PASS promoted. Support whitelist completion/local exhaustion not claimed. Current HttpModuleClient correspondence does not repeat or broaden the separately registered latest HTTP delta review.',
  behavior_runs_added: 0, production_edits: [], cross_chat_message_sent: false, windows: 'USER_EXCLUDED_NOT_TESTED',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(readFileSync(file, 'utf8').includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entry) => { const file = join(base, name), last = readFileSync(file, 'utf8').trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(entry)); };
assert.equal(readFileSync(join(base, 'runs.jsonl'), 'utf8').trimEnd().split('\n').length, 1108);
assert.equal(readFileSync(join(base, 'coordination-requests.jsonl'), 'utf8').trimEnd().split('\n').length, 548);
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Skills Replacement Fixture Applicability\n\n' + mappings.map(row => row.claim + '\n\n' + row.assessment).join('\n\n')
  + '\n\nThree shell fences/two JS files pass syntax-only checks;manifest/profile/frontmatter parsed. No fixture,HTTP,UI,build,model or child runtime execution.\n\n' + evidence.remaining
  + '\n\n1108 runs/549 coordination/73 raw defects/531 subrequirements;zero behavior runs added;goal ACTIVE;whole_clause_pass=false;parent acceptance0.\n');
append('coordination-requests.jsonl', { request_id: 'W5-SUPPORT-SKILLS-FIXTURE-APPLICABILITY-20261025', report, status: evidence.status, behavior_runs_added: 0, whole_clause_pass: false, cross_chat_message_sent: false });
append('changes.jsonl', { id: 'W5-SUPPORT-SKILLS-FIXTURE-APPLICABILITY-20261025', report, production: [], behavior_runs_added: 0, runs: 1108, coordination: 549, whole_clause_pass: false });
let linked = 0;
for (const before of readFileSync(join(base, 'clauses.jsonl'), 'utf8').trimEnd().split('\n')) {
  const row = JSON.parse(before); if (row.clause_id !== 'support-product/CODE') continue;
  row.support_skills_fixture_applicability_20261025 = { report, behavior_runs_added: 0, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = readFileSync(file, 'utf8').split('\n')[0];
  replace(file, first, '2026-10-25 Skills replacement fixture full README/guide source applicability:identity/profile/marker parsed,3 sh/2 JS syntax-only,correlation/buildMarker and optional logging boundaries explicit.1108 runs/549 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1108, coordination: 549, mappings: mappings.length, syntax: syntax.length, inputs: inputs.length, linked }));
