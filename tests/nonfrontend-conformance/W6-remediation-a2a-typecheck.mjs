import ts from 'typescript';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, statfsSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const [id, supplement] = process.argv.slice(2);
assert.match(id ?? '', /^a2a-types[0-9]+$/);
assert.match(supplement ?? '', /^a2a-[a-z0-9-]+$/);
assert.ok(!existsSync(join(artifacts, id + '.json')), 'Immutable receipt exists');
const disk = statfsSync(artifacts), availableBytesBefore = disk.bavail * disk.bsize;
assert.ok(availableBytesBefore >= 10 * 1024 ** 3, 'Below10GiB gate');
const baseline = join(artifacts, 'automation-waiters-693');
const fixture = 'tests/nonfrontend-conformance/W6-remediation-a2a-http-ack.spec.ts';
const supplementRoot = join(artifacts, supplement);
const fixtureSource = readFileSync(join(supplementRoot, fixture), 'utf8');
const manifest = JSON.parse(readFileSync(join(supplementRoot, 'candidate.json'), 'utf8'));
const mismatches = manifest.files.filter(file => file.startsWith('src/')
  && (!existsSync(join(baseline, file)) || !readFileSync(join(baseline, file)).equals(readFileSync(join(supplementRoot, file)))));
assert.deepEqual(mismatches, [], 'Supplement runtime sources differ from type baseline');
const startedAt = new Date().toISOString();
const config = ts.readConfigFile(join(baseline, 'tsconfig.json'), ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, baseline);
const options = { ...parsed.options, noEmit: true, incremental: false, baseUrl: baseline,
  paths: { '@pilotdeck/sdk': ['packages/sdk/src/index.ts'], '@pilotdeck/sdk/*': ['packages/sdk/src/*.ts'] } };
const rootFile = join(baseline, fixture);
const host = ts.createCompilerHost(options);
const read = host.readFile.bind(host), exists = host.fileExists.bind(host);
host.readFile = file => file === rootFile ? fixtureSource : read(file);
host.fileExists = file => file === rootFile || exists(file);
host.getSourceFile = (file, languageVersion, onError) => {
  const source = host.readFile(file);
  if (source === undefined) { onError?.('Cannot read ' + file); return undefined; }
  return ts.createSourceFile(file, source, languageVersion);
};
const program = ts.createProgram([rootFile], options, host);
const diagnostics = [...parsed.errors, ...ts.getPreEmitDiagnostics(program)];
const lines = diagnostics.map(d => (d.file ? d.file.fileName + ':' + (d.file.getLineAndCharacterOfPosition(d.start ?? 0).line + 1) + ' ' : '')
  + 'TS' + d.code + ' ' + ts.flattenDiagnosticMessageText(d.messageText, '\n'));
const summary = { diagnostics: diagnostics.length, fixtureDiagnostics: diagnostics.filter(d => d.file?.fileName === rootFile).length,
  sourceFiles: program.getSourceFiles().length, noEmit: true, supplementRuntimeEqual: true,
  method: 'Readonly full frozen693 type baseline, in-memory699 fixture overlay; no runtime reexecution or emitted build' };
const receipt = { id, snapshotId: supplement, candidateFiles: join(supplementRoot, 'candidate.json'), baseline,
  command: ['node', 'tests/nonfrontend-conformance/W6-remediation-a2a-typecheck.mjs', id, supplement], cwd: baseline,
  startedAt, finishedAt: new Date().toISOString(), exit: diagnostics.length ? 1 : 0, availableBytesBefore,
  profile: `${process.platform}/${process.arch} ${process.version}`, log: join(artifacts, id + '.log'),
  checker: join(artifacts, id + '.mjs'), noEmit: true, summary };
writeFileSync(receipt.checker, readFileSync(new URL(import.meta.url)));
writeFileSync(receipt.log, [...lines, JSON.stringify(summary)].join('\n') + '\n');
writeFileSync(join(artifacts, id + '.json'), JSON.stringify(receipt, null, 2));
appendFileSync(join(workspace, 'docs/plan/nonfrontend-conformance/W6/remediation/runs.jsonl'), JSON.stringify(receipt) + '\n');
console.log(JSON.stringify(receipt)); console.log(lines.slice(0, 16).join('\n')); process.exitCode = receipt.exit;
