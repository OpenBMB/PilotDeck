import assert from 'node:assert/strict';
import ts from 'typescript';
import { readFileSync, writeFileSync, existsSync, statfsSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const [id, candidateId, selectedRoot = 'tests/nonfrontend-conformance/W6-remediation-registry-retry.spec.ts'] = process.argv.slice(2);
assert.match(id ?? '', /^cli-types[0-9]+$/);
assert.match(candidateId ?? '', /^cli-(?:registry|native-turn-delivery|native-tool-barriers|telemetry|assembly|extension|query|recovery|recovery-native)-[0-9]+$|^gateway-(?:history-epoch|socket-wait|native-question|question-cancel|assembly|registry-version)-[0-9]+$/);
assert.ok(!existsSync(join(artifacts, id + '.json')));
const disk = statfsSync(artifacts), availableBytesBefore = disk.bavail * disk.bsize;
assert.ok(availableBytesBefore >= 10 * 1024 ** 3);
const candidate = join(artifacts, candidateId);
const manifest = JSON.parse(readFileSync(join(candidate, 'candidate.json'), 'utf8'));
for (const file of manifest.files) assert.ok(readFileSync(join(candidate, file))
  .equals(readFileSync(join(workspace, file))), 'Frozen runtime drift: ' + file);
const roots = [selectedRoot];
assert.ok(manifest.files.includes(roots[0]));
const startedAt = new Date().toISOString();
const config = ts.readConfigFile(join(workspace, 'tsconfig.json'), ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, workspace);
const options = {
  ...parsed.options, noEmit: true, incremental: false, baseUrl: workspace,
};
const host = ts.createCompilerHost(options);
const generatedPrefix = join(workspace, 'packages/sdk/generated/tool-protocol') + '/';
const candidateGenerated = candidateId.startsWith('cli-query-');
const mapped = path => candidateGenerated && path.startsWith(generatedPrefix)
  ? join(candidate, 'packages/sdk/generated/tool-protocol', path.slice(generatedPrefix.length)) : path;
const originalRead = host.readFile, originalExists = host.fileExists, originalSource = host.getSourceFile;
host.readFile = path => originalRead(mapped(path));
host.fileExists = path => originalExists(mapped(path));
const originalDirectory = host.directoryExists;
host.directoryExists = path => originalDirectory(mapped(path + '/').replace(/\/$/, ''));
host.getSourceFile = (path, languageVersion, onError, shouldCreateNewSourceFile) => {
  if (mapped(path) === path) return originalSource(path, languageVersion, onError, shouldCreateNewSourceFile);
  const source = host.readFile(path);
  return source === undefined ? undefined : ts.createSourceFile(path, source, languageVersion);
};
const program = ts.createProgram(roots.map(file => join(workspace, file)), options, host);
const diagnostics = [...parsed.errors, ...ts.getPreEmitDiagnostics(program)];
const lines = diagnostics.map(d => (d.file ? d.file.fileName + ':' + (d.file.getLineAndCharacterOfPosition(d.start ?? 0).line + 1) + ' ' : '')
  + 'TS' + d.code + ' ' + ts.flattenDiagnosticMessageText(d.messageText, '\n'));
const summary = { diagnostics: diagnostics.length, sourceFiles: program.getSourceFiles().length, noEmit: true,
  frozen_runtime_files_equal: manifest.files.length, roots,
  generated_protocol_input: candidateGenerated ? join(candidate, 'packages/sdk/generated/tool-protocol') : null };
const receipt = { id, snapshotId: candidateId, candidateFiles: join(candidate, 'candidate.json'), cwd: workspace,
  command: ['node', 'tests/nonfrontend-conformance/W6-remediation-cli-typecheck.mjs', id, candidateId, selectedRoot],
  startedAt, finishedAt: new Date().toISOString(), exit: diagnostics.length ? 1 : 0, availableBytesBefore,
  profile: `${process.platform}/${process.arch} ${process.version}`, log: join(artifacts, id + '.log'),
  checker: join(artifacts, id + '.mjs'), noEmit: true, summary };
writeFileSync(receipt.checker, readFileSync(new URL(import.meta.url)));
writeFileSync(receipt.log, [...lines, JSON.stringify(summary)].join('\n') + '\n');
writeFileSync(join(artifacts, id + '.json'), JSON.stringify(receipt, null, 2));
appendFileSync(join(workspace, 'docs/plan/nonfrontend-conformance/W6/remediation/runs.jsonl'), JSON.stringify(receipt) + '\n');
console.log(JSON.stringify(receipt)); console.log(lines.slice(0, 12).join('\n')); process.exitCode = receipt.exit;
