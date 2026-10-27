import ts from 'typescript';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, statfsSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const [id] = process.argv.slice(2);
assert.match(id ?? '', /^automation-types[0-9]+$/);
assert.ok(!existsSync(join(artifacts, id + '.json')));
const disk = statfsSync(artifacts);
assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const startedAt = new Date().toISOString();
const config = ts.readConfigFile(join(workspace, 'tsconfig.json'), ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, workspace);
const options = { ...parsed.options, noEmit: true, incremental: false, baseUrl: workspace,
  paths: { '@pilotdeck/sdk': ['packages/sdk/src/index.ts'], '@pilotdeck/sdk/*': ['packages/sdk/src/*.ts'] } };
const roots = ['src/cli/ProjectAutomationBundle.ts', 'tests/nonfrontend-conformance/W6-remediation-standalone-drain.spec.ts',
  'tests/nonfrontend-conformance/W5-standalone-apply-drain-3320.spec.ts'];
const program = ts.createProgram(roots.map(file => join(workspace, file)), options);
const diagnostics = [...parsed.errors, ...ts.getPreEmitDiagnostics(program)];
const lines = diagnostics.map(d => (d.file ? d.file.fileName + ':' + (d.file.getLineAndCharacterOfPosition(d.start ?? 0).line + 1) + ' ' : '')
  + 'TS' + d.code + ' ' + ts.flattenDiagnosticMessageText(d.messageText, '\n'));
const summary = { diagnostics: diagnostics.length, sourceFiles: program.getSourceFiles().length, noEmit: true,
  method: 'Current workspace focused roots and source SDK paths; no shared dist generation' };
const receipt = { id, snapshotId: 'current-standalone-types', cwd: workspace, roots,
  command: ['node', 'tests/nonfrontend-conformance/W6-remediation-standalone-typecheck.mjs', id],
  startedAt, finishedAt: new Date().toISOString(), exit: diagnostics.length ? 1 : 0,
  profile: `${process.platform}/${process.arch} ${process.version}`, log: join(artifacts, id + '.log'),
  checker: join(artifacts, id + '.mjs'), noEmit: true, summary };
writeFileSync(receipt.checker, readFileSync(new URL(import.meta.url)));
writeFileSync(receipt.log, [...lines, JSON.stringify(summary)].join('\n') + '\n');
writeFileSync(join(artifacts, id + '.json'), JSON.stringify(receipt, null, 2));
appendFileSync(join(workspace, 'docs/plan/nonfrontend-conformance/W6/remediation/runs.jsonl'), JSON.stringify(receipt) + '\n');
console.log(JSON.stringify(receipt)); console.log(lines.join('\n')); process.exitCode = receipt.exit;
