import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, cpSync, symlinkSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join, extname, resolve } from 'node:path';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';
import { parseDocument } from 'yaml';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const artifactRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/remediation';
const report = join(source, 'docs/plan/nonfrontend-conformance/W5/remediation');
const parse = path => readFileSync(path, 'utf8').trim().split('\n').map(JSON.parse);
const json = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const jsonl = (path, rows) => writeFileSync(path, rows.map(row => JSON.stringify(row)).join('\n') + '\n');
const startedAt = new Date().toISOString();
const id = 'W5-W6-gw03-cli01-owned-candidate-20261023';
const candidate = join(artifactRoot, id);
assert.ok(!existsSync(candidate), 'Refuse to overwrite an existing candidate');
mkdirSync(candidate, { recursive: true });
const tests = ['W6-remediation-websocket-fragments.spec.mjs', 'W6-remediation-ordinary-rollback.spec.mjs'];
const roots = ['src/gateway/server/GatewayServer.ts', 'src/gateway/protocol/version.ts', 'src/cli/ProjectSessionRuntimeBundle.ts'];
const files = new Set();
const ts = (await import('typescript')).default;
const visit = file => {
  if (files.has(file)) return;
  files.add(file);
  const text = readFileSync(join(source, file), 'utf8');
  const imports = ts.preProcessFile(text, true, true).importedFiles;
  for (const entry of imports) {
    if (!entry.fileName.startsWith('.')) continue;
    const requested = resolve(dirname(join(source, file)), entry.fileName);
    const possible = [requested.replace(/\.js$/, '.ts'), requested.replace(/\.js$/, '.tsx'), requested];
    const selected = possible.find(path => existsSync(path) && statSync(path).isFile());
    if (selected?.startsWith(source + '/')) visit(selected.slice(source.length + 1));
  }
};
roots.forEach(visit);
for (const file of files) {
  const input = join(source, file);
  const output = join(candidate, 'dist', file.replace(/\.tsx?$/, '.js'));
  mkdirSync(dirname(output), { recursive: true });
  if (/\.tsx?$/.test(file)) {
    const compiled = ts.transpileModule(readFileSync(input, 'utf8'), { fileName: input,
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX } });
    writeFileSync(output, compiled.outputText);
  } else cpSync(input, output);
  const saved = join(candidate, 'source', file);
  mkdirSync(dirname(saved), { recursive: true });
  cpSync(input, saved);
}
writeFileSync(join(candidate, 'package.json'), '{"type":"module","private":true}\n');
symlinkSync(join(source, 'node_modules'), join(candidate, 'node_modules'));
for (const file of tests) {
  const output = join(candidate, 'tests/nonfrontend-conformance', file);
  mkdirSync(dirname(output), { recursive: true });
  cpSync(join(source, 'tests/nonfrontend-conformance', file), output);
}
for (const dir of ['tmp', 'home', 'output']) mkdirSync(join(candidate, dir));
const command = ['--test', '--test-concurrency=1', '--test-timeout=15000', ...tests.map(file => 'tests/nonfrontend-conformance/' + file)];
const env = { TMPDIR: join(candidate, 'tmp'), PILOT_HOME: join(candidate, 'home'), PILOT_OUTPUT_DIR: join(candidate, 'output'), W6_ARTIFACT_ROOT: candidate, PILOTDECK_TELEMETRY_ENABLED: '0' };
const result = spawnSync(process.execPath, command, { cwd: candidate, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 30000 });
const log = join(candidate, 'test.log');
writeFileSync(log, result.stdout + result.stderr);
const drift = [...files].filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(candidate, 'source', file))));
json(join(candidate, 'candidate.json'), { author: 'W5', source, roots, files: [...files].sort(), drift,
  profile: 'Fresh W5-owned source dependency closure; transpilation only, not a TypeScript typecheck. Borrowed workspace dependencies.',
  originalFirstRed: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/transport-rollback-boundaries.log' });
const receipt = { run_id: id, author: 'W5', started_at: startedAt, finished_at: new Date().toISOString(), cwd: candidate,
  command: [process.execPath, ...command], env_overrides: env, exit_code: result.status, signal: result.signal,
  artifact: log, candidate: join(candidate, 'candidate.json'), changed_during_run: drift,
  classification: 'INDEPENDENT_BOUNDED_REVIEW', independent_disposition: result.status === 0 && !drift.length ? 'ACCEPTED_BOUNDED_EVIDENCE' : 'REQUIRES_FOLLOWUP',
  assertion_scope: ['W6-GW-03 fragmented hello', 'W6-CLI-01 ordinary preparation aggregate causes'], author_approval_required: false };
json(join(candidate, 'receipt.json'), receipt);
console.log(JSON.stringify(receipt));
assert.equal(result.status, 0, result.stdout + result.stderr);
assert.equal(drift.length, 0);
const runsPath = join(report, 'runs.jsonl');
const runs = parse(runsPath);
assert.ok(!runs.some(row => row.run_id === id));
runs.push(receipt);
jsonl(runsPath, runs);

const mapPath = join(report, 'reviews/W6/support-product-executable-map.jsonl');
const mapping = parse(mapPath);
const coverage = parse(join(source, 'docs/plan/nonfrontend-conformance/W5/coverage.jsonl'));
for (const row of mapping.filter(row => row.classification === 'N/A_NON_EXECUTABLE')) {
  const text = readFileSync(join(source, row.path), 'utf8');
  const lines = text.split('\n');
  const extension = extname(row.path);
  let language = extension.slice(1) || 'text';
  let syntax = 'NOT_A_PROGRAM';
  let structure;
  let diagnostics = [];
  if (extension === '.json') {
    try { const value = JSON.parse(text); syntax = 'PARSED'; structure = Array.isArray(value) ? `array length ${value.length}` : Object.keys(value ?? {}).join(', '); }
    catch (error) { syntax = 'PARSE_ERROR'; diagnostics.push(error.message); }
  } else if (['.yaml', '.yml'].includes(extension)) {
    const doc = parseDocument(text);
    syntax = doc.errors.length ? 'PARSE_ERROR' : 'PARSED';
    diagnostics = doc.errors.map(error => error.message);
    structure = doc.contents?.items?.map(item => String(item.key)).join(', ');
  } else if (extension === '.jsonl') {
    const entries = text.trim().split('\n');
    try { entries.forEach(line => JSON.parse(line)); syntax = 'PARSED'; structure = `${entries.length} JSON records`; }
    catch (error) { syntax = 'PARSE_ERROR'; diagnostics.push(error.message); }
  }
  const isConfig = /(?:profiles\/|\/config\/|profile\.yaml$|theme\.json$|plugin\.json$|hooks\.json$|manifest\.json$|\/sops\/|\.env\.example$|Dockerfile$)/.test(row.path);
  const isHistory = /\/(?:evidence|artifacts)\//.test(row.path);
  const applicableRules = isConfig
    ? ['Parse and field structure for this file format.', 'Profile/binding/schema and referenced path semantics require their actual configuration consumer.', 'Language-specific conventions apply; Google TypeScript style applies to embedded TS/JS only, not YAML/JSON prose.']
    : isHistory ? ['Historical producer, profile, date, and mock/real provenance remain applicable.', 'Data schema and result claims must not be promoted to current runtime acceptance.']
      : ['Document and prompt accuracy against current contracts remains applicable.', 'Embedded commands/code use their own language conventions; execution remains excluded.'];
  row.applicability_status = 'STATIC_APPLICABILITY_REVIEWED_SEMANTIC_GAPS_OPEN';
  row.applicability_basis = 'Execution exemption only; concrete format, source anchors, and remaining semantic obligations are recorded below.';
  row.applicability_review = { language, line_count: lines.length, syntax, structure, diagnostics, applicable_rules: applicableRules,
    source_anchors: lines.map((line, index) => ({ line: index + 1, text: line.trim().slice(0, 160) })).filter(item => /^(#|[\w.-]+\s*[:=]|FROM |WORKDIR |COPY |ENV |EXPOSE |CMD )/.test(item.text)).slice(0, 8),
    existing_source_disposition: coverage.find(item => item.path === row.path)?.disposition,
    remaining: isConfig ? ['Selected consumer schema/version and binding compatibility are not established by parse success.', 'No deployment or full language/style acceptance is inferred.'] : ['Current semantic accuracy and embedded-language conformance remain unaccepted where not backed by an exact source note.'], owner: 'W5; W4 independent review' };
}
jsonl(mapPath, mapping);
const summaryPath = join(report, 'reviews/W6/support-product-executable-map.summary.json');
const summary = JSON.parse(readFileSync(summaryPath, 'utf8'));
summary.applicability_field = 'applicability_status=STATIC_APPLICABILITY_REVIEWED_SEMANTIC_GAPS_OPEN';
summary.non_executable_static_syntax_errors = mapping.filter(row => row.applicability_review?.syntax === 'PARSE_ERROR').map(row => row.path);
json(summaryPath, summary);
json(join(candidate, 'mapping-validation.json'), { rows: mapping.length, static_applicability_rows: mapping.filter(row => row.applicability_review).length,
  syntax_errors: summary.non_executable_static_syntax_errors, semantic_acceptance: false });
console.log(JSON.stringify({ support_rows: mapping.length, static_applicability: 109, syntax_errors: summary.non_executable_static_syntax_errors }));
