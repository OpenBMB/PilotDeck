import ts from 'typescript';
import { readFileSync, writeFileSync, existsSync, statfsSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const [id, snapshotId] = process.argv.slice(2);
if (!/^automation-types[0-9]+$/.test(id ?? '') || !/^automation-[a-z0-9-]+$/.test(snapshotId ?? '')) throw new Error('Explicit check and candidate IDs required');
const disk = statfsSync(artifacts), availableBytes = disk.bavail * disk.bsize;
if (availableBytes < 10 * 1024 ** 3) throw new Error('Data free space below 10 GiB; check not started');
if (existsSync(join(artifacts, id + '.json'))) throw new Error('Immutable receipt already exists');
const cwd = join(artifacts, snapshotId), startedAt = new Date().toISOString();
const manifest = JSON.parse(readFileSync(join(cwd, 'overlay-manifest.json'), 'utf8'));
const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd);
const options = { ...parsed.options, noEmit: true, incremental: false, baseUrl: cwd,
  paths: { '@pilotdeck/sdk': ['packages/sdk/src/index.ts'], '@pilotdeck/sdk/*': ['packages/sdk/src/*.ts'] } };
const program = ts.createProgram([join(cwd, 'src/cli/ProjectAutomationBundle.ts')], options);
const diagnostics = [...parsed.errors, ...ts.getPreEmitDiagnostics(program)];
const output = diagnostics.map(d => (d.file ? d.file.fileName + ':' + (d.file.getLineAndCharacterOfPosition(d.start ?? 0).line + 1) + ' ' : '') + ts.flattenDiagnosticMessageText(d.messageText, '\n'));
output.push(JSON.stringify({ diagnostics: diagnostics.length, sourceFiles: program.getSourceFiles().length, noEmit: true,
  sdkResolution: 'Frozen candidate SDK sources through explicit TypeScript paths; no generated dist required' }));
const receipt = { id, snapshotId, candidateFiles: join(cwd, 'overlay-manifest.json'), baseline: manifest.baseline,
  command: ['node', 'tests/nonfrontend-conformance/W6-remediation-automation-typecheck.mjs', id, snapshotId], cwd,
  startedAt, finishedAt: new Date().toISOString(), exit: diagnostics.length ? 1 : 0, availableBytesBefore: availableBytes,
  profile: `${process.platform}/${process.arch} ${process.version}`, log: join(artifacts, id + '.log'),
  checker: join(artifacts, id + '.mjs'), noEmit: true };
writeFileSync(receipt.checker, readFileSync(new URL(import.meta.url)));
writeFileSync(receipt.log, output.join('\n') + '\n');
writeFileSync(join(artifacts, id + '.json'), JSON.stringify(receipt, null, 2));
appendFileSync(join(workspace, 'docs/plan/nonfrontend-conformance/W6/remediation/runs.jsonl'), JSON.stringify(receipt) + '\n');
console.log(JSON.stringify(receipt)); console.log(output.join('\n')); process.exitCode = receipt.exit;
