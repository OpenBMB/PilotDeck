import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync, statSync, writeFileSync, mkdirSync, cpSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import ts from 'typescript';

const workspace = process.cwd();
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r70-successor-frozen-20261025-1715-b';
assert.ok(!existsSync(out)); mkdirSync(out);
const candidate = join(out, 'candidate'); mkdirSync(candidate);
const w6 = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/plugin-native-coverage-20261025';
const r70 = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W4/remediation/R70-plugin-deletion-owner-1525';
const originalTests = ['tests/nonfrontend-conformance/W5-plugin-deletion-owner-20261025.spec.ts',
  'docs/plan/nonfrontend-conformance/W4/remediation/plugin-deletion-owner-controls-1525.spec.ts'];
const w6Tests = ['tests/nonfrontend-conformance/W6-plugin-native-coverage.spec.mjs',
  'tests/nonfrontend-conformance/W6-plugin-contribution-authority.spec.mjs',
  'tests/nonfrontend-conformance/W6-plugin-deletion-assembly.spec.mjs',
  'tests/nonfrontend-conformance/W6-plugin-deletion-barrier.spec.mjs',
  'tests/nonfrontend-conformance/W4-plugin-deletion-owner-controls-repaired-20261025.spec.ts',
  'tests/cli/extension-command-admission.spec.ts'];
const extraTest = 'tests/nonfrontend-conformance/W5-plugin-r70-successor-controls-20261025.spec.ts';
const selected = execFileSync('tar', ['-tf', join(w6, 'selected-inputs.tar')], { encoding: 'utf8' }).trim().split('\n');
execFileSync('tar', ['-xf', join(w6, 'selected-inputs.tar'), '-C', candidate]);
const sources = new Map();
function record(file, source, origin) {
  const copy = join(candidate, file); const info = statSync(source);
  sources.set(file, { file, source, copy, bytes: info.size, source_mtime_ms: info.mtimeMs, origin });
}
for (const file of selected) record(file, join(candidate, file), 'W6_SELECTED_TAR_EXTRACTED_MTIME');
function capture(file, source = join(workspace, file), origin = 'CURRENT_DEPENDENCY_CAPTURE') {
  if (sources.has(file)) return;
  const copy = join(candidate, file); mkdirSync(dirname(copy), { recursive: true });
  cpSync(source, copy, { preserveTimestamps: true }); record(file, source, origin);
}
for (const file of originalTests) capture(file, join(r70, 'candidate', file), 'EXACT_FROZEN_R70_ORIGINAL');
for (const file of ['package.json', 'tsconfig.json', 'pnpm-lock.yaml', extraTest]) capture(file);
const config = ts.readConfigFile(join(workspace, 'tsconfig.json'), ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, workspace);
const roots = [...originalTests, ...w6Tests.filter(p => p.endsWith('.ts')), extraTest,
  'src/cli/NativePluginDeletionCoverage.ts', 'src/cli/PluginDeletionParticipant.ts',
  'src/cli/PluginContributionAuthority.ts', 'src/cli/PluginDeletionBarrier.ts',
  'src/cli/ProjectRuntimeRegistry.ts', 'src/cli/createLocalGateway.ts'];
const host = ts.createCompilerHost(parsed.options); const read = host.readFile.bind(host);
host.readFile = p => {
  const file = relative(workspace, p), frozen = join(candidate, file);
  return !file.startsWith('..') && existsSync(frozen) ? readFileSync(frozen, 'utf8') : read(p);
};
const program = ts.createProgram(roots.map(p => join(workspace, p)), { ...parsed.options, noEmit: true }, host);
for (const source of program.getSourceFiles()) {
  const file = relative(workspace, source.fileName);
  if (!file.startsWith('..') && !file.startsWith('node_modules/')) capture(file);
}
const queue = [...sources.keys()], walked = new Set();
while (queue.length) {
  const file = queue.shift(); if (walked.has(file) || !/\.[cm]?[jt]sx?$/.test(file)) continue;
  walked.add(file); const source = readFileSync(join(candidate, file), 'utf8');
  const code = /\.[cm]?tsx?$/.test(file) && !/\.d\.[cm]?ts$/.test(file) ? ts.transpileModule(source, { fileName: file,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText : source;
  const names = [...ts.preProcessFile(code, true, true).importedFiles.map(x => x.fileName),
    ...[...code.matchAll(/(?:require\(|import\()\s*['"]([^'"]+)['"]/g)].map(x => x[1])];
  for (const name of names) {
    if (!name.startsWith('.')) continue;
    const path = resolve(dirname(join(workspace, file)), name), ext = extname(path), stem = ext ? path.slice(0, -ext.length) : path;
    const found = [path, stem + '.ts', stem + '.tsx', stem + '.mts', stem + '.mjs', stem + '.cjs', stem + '.json', join(path, 'index.ts')]
      .find(p => existsSync(p) && statSync(p).isFile());
    assert.ok(found, file + ':' + name); const local = relative(workspace, found);
    assert.ok(!local.startsWith('..')); capture(local); queue.push(local);
  }
}
for (const dir of ['src/extension/plugins/builtin', 'packages/sdk/dist', 'packages/sdk/generated']) {
  if (existsSync(join(workspace, dir))) cpSync(join(workspace, dir), join(candidate, dir), { recursive: true, preserveTimestamps: true, force: false });
}
execFileSync('cp', ['-cR', join(workspace, 'node_modules'), join(candidate, 'node_modules')]);
for (const name of ['package.json']) capture('packages/sdk/' + name);
const preserved = [];
for (const [source, name] of [[join(r70, 'receipt.json'), 'r70-receipt.json'], [join(r70, 'test.log'), 'r70-test.log'],
  [join(r70, 'candidate.json'), 'r70-candidate.json'],
  ['/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/plugin-deletion-owner-repaired-20261025/types.log', 'author-historical-types-summary.log'],
  ['/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/plugin-deletion-owner-repaired-20261025/receipt.json', 'author-historical-receipt.json'],
  ['/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/plugin-deletion-assembly-20261025/types-final.log', 'w6-historical-three-dependencies.log'],
  [join(w6, 'types-verified.log'), 'w6-types-verified.log'], [join(w6, 'test-verified.log'), 'w6-test-verified.log'],
  [join(w6, 'selected-inputs.tar'), 'w6-selected-inputs.tar']]) {
  const copy = join(out, 'historical', name); mkdirSync(dirname(copy), { recursive: true }); cpSync(source, copy, { preserveTimestamps: true });
  const info = statSync(source); preserved.push({ source, copy, bytes: info.size, source_mtime_ms: info.mtimeMs });
}
const controls = originalTests.map(file => ({ file, original: join(r70, 'candidate', file), copy: join(candidate, file),
  bytes_equal: readFileSync(join(r70, 'candidate', file)).equals(readFileSync(join(candidate, file))),
  original_source_mtime_ms: JSON.parse(readFileSync(join(r70, 'candidate.json'))).sources.find(x => x.file === file).source_mtime_ms }));
assert.ok(controls.every(x => x.bytes_equal));
writeFileSync(join(out, 'candidate.json'), JSON.stringify({ candidate, captured_at: new Date().toISOString(), selected_tar: join(w6, 'selected-inputs.tar'),
  selected, originalTests, w6Tests, extraTest, sources: [...sources.values()], controls,
  external_dependencies: 'Private clone of node_modules; workspace SDK dist/generated copied. No live workspace dependency link.',
  historical_author_input_binding: false }, null, 2) + '\n');
writeFileSync(join(out, 'preservation.json'), JSON.stringify(preserved, null, 2) + '\n');
console.log(JSON.stringify({ out, candidate, captured_inputs: sources.size, controls }));
