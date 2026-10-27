import assert from 'node:assert/strict';
import ts from 'typescript';
import { readFileSync, writeFileSync, existsSync, statfsSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const [id, candidateId] = process.argv.slice(2);
assert.match(id ?? '', /^(?:gateway|a2a)-types[0-9]+$/);
assert.match(candidateId ?? '', /^(?:gateway-(?:close|projection)|a2a-server-append|a2a-cancel|a2a-wait(?:-red)?)-[0-9]+$|^a2a-wait-red[0-9]+$/);
assert.ok(!existsSync(join(artifacts, id + '.json')));
const disk = statfsSync(artifacts), availableBytesBefore = disk.bavail * disk.bsize;
assert.ok(availableBytesBefore >= 10 * 1024 ** 3);
const candidate = join(artifacts, candidateId);
const manifest = JSON.parse(readFileSync(join(candidate, 'candidate.json'), 'utf8'));
for (const file of manifest.files) assert.ok(readFileSync(join(candidate, file))
  .equals(readFileSync(join(workspace, file))), 'Frozen runtime drift: ' + file);
const roots = [candidateId.startsWith('a2a-wait')
  ? 'tests/nonfrontend-conformance/W6-remediation-a2a-wait-cancel.spec.ts'
  : candidateId.startsWith('a2a-cancel-')
  ? 'tests/nonfrontend-conformance/W6-remediation-a2a-cancel-repeat.spec.ts'
  : candidateId.startsWith('a2a-server-append-')
  ? 'tests/nonfrontend-conformance/W6-remediation-a2a-server-append.spec.ts'
  : candidateId.startsWith('gateway-projection-')
  ? 'tests/nonfrontend-conformance/W6-remediation-gateway-terminal-projection.spec.ts'
  : 'tests/nonfrontend-conformance/W6-remediation-gateway-close-identity.spec.ts'];
if (candidateId.startsWith('a2a-wait-')) roots.push(
  'tests/nonfrontend-conformance/W6-remediation-a2a-wait-cancel-success.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-a2a-cancel-repeat.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-a2a-server-append.spec.ts');
assert.ok(manifest.files.includes(roots[0]));
const startedAt = new Date().toISOString();
const config = ts.readConfigFile(join(workspace, 'tsconfig.json'), ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, workspace);
const program = ts.createProgram(roots.map(file => join(workspace, file)), {
  ...parsed.options, noEmit: true, incremental: false, baseUrl: workspace,
  paths: { '@pilotdeck/sdk': ['packages/sdk/src/index.ts'], '@pilotdeck/sdk/*': ['packages/sdk/src/*.ts'] },
});
const diagnostics = [...parsed.errors, ...ts.getPreEmitDiagnostics(program)];
const lines = diagnostics.map(d => (d.file ? d.file.fileName + ':' + (d.file.getLineAndCharacterOfPosition(d.start ?? 0).line + 1) + ' ' : '')
  + 'TS' + d.code + ' ' + ts.flattenDiagnosticMessageText(d.messageText, '\n'));
const summary = { diagnostics: diagnostics.length, sourceFiles: program.getSourceFiles().length, noEmit: true,
  frozen_runtime_files_equal: manifest.files.length, roots };
const receipt = { id, snapshotId: candidateId, candidateFiles: join(candidate, 'candidate.json'), cwd: workspace,
  command: ['node', 'tests/nonfrontend-conformance/W6-remediation-gateway-typecheck.mjs', id, candidateId],
  startedAt, finishedAt: new Date().toISOString(), exit: diagnostics.length ? 1 : 0, availableBytesBefore,
  profile: `${process.platform}/${process.arch} ${process.version}`, log: join(artifacts, id + '.log'),
  checker: join(artifacts, id + '.mjs'), noEmit: true, summary };
writeFileSync(receipt.checker, readFileSync(new URL(import.meta.url)));
writeFileSync(receipt.log, [...lines, JSON.stringify(summary)].join('\n') + '\n');
writeFileSync(join(artifacts, id + '.json'), JSON.stringify(receipt, null, 2));
appendFileSync(join(workspace, 'docs/plan/nonfrontend-conformance/W6/remediation/runs.jsonl'), JSON.stringify(receipt) + '\n');
console.log(JSON.stringify(receipt)); console.log(lines.slice(0, 12).join('\n')); process.exitCode = receipt.exit;
