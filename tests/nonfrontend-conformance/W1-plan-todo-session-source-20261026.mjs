import { archiveFs as fs } from '../../docs/plan/nonfrontend-conformance/W1/remediation/archive-inputs-20261026.mjs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const sourceRoot = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const artifactRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W1/plan-todo-session-source-20261026';
if (fs.existsSync(artifactRoot)) throw new Error(`Artifact already exists: ${artifactRoot}`);

const originalRoot = path.join(artifactRoot, 'original');
const successorRoot = path.join(artifactRoot, 'successor');
const originalSource = path.join(originalRoot, 'src/session/events/SessionEntitySource.ts');
const successorSource = path.join(successorRoot, 'src/session/events/SessionEntitySource.ts');
const focusedTest = 'tests/nonfrontend-conformance/W1-plan-todo-session-source.spec.ts';
const originalTest = 'tests/nonfrontend-conformance/W5-plan-todo-native-cold-wire-20261026.spec.ts';
const frozenRed = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/plan-todo-native-cold-wire-20261026';
const executable = process.execPath;

function copy(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}
function copyTree(from, to) {
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) copyTree(source, target);
    else if (entry.isFile()) copy(source, target);
  }
}
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx' });
}

fs.mkdirSync(artifactRoot, { recursive: true });
copy(path.join(sourceRoot, 'package.json'), path.join(successorRoot, 'package.json'));
copy(path.join(sourceRoot, 'tsconfig.json'), path.join(successorRoot, 'tsconfig.json'));
copyTree(path.join(sourceRoot, 'src'), path.join(successorRoot, 'src'));
copy(path.join(sourceRoot, focusedTest), path.join(successorRoot, focusedTest));
copy(path.join(sourceRoot, 'src/session/events/SessionEntitySource.ts'), successorSource);
copy('/tmp/session-source-head.ts', originalSource);
copy(path.join(frozenRed, 'PilotDeck/tests/nonfrontend-conformance/W5-plan-todo-native-cold-wire-20261026.spec.ts'),
  path.join(originalRoot, originalTest));
fs.symlinkSync(path.join(sourceRoot, 'node_modules'), path.join(successorRoot, 'node_modules'));

const originalReceipt = JSON.parse(fs.readFileSync(path.join(frozenRed, 'receipt.json'), 'utf8'));
writeJson(path.join(originalRoot, 'red-provenance.json'), {
  status: 'preserved_original_red', frozenArtifact: frozenRed,
  receipt: path.join(frozenRed, 'receipt.json'), originalTest,
  tests: originalReceipt.counts, exit_code: originalReceipt.exit_code,
  note: 'The W5 native cold-wire red remains authoritative and is not relabeled or rerun here.'
});

const env = { ...process.env, NODE_ENV: 'test', TZ: 'UTC', TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_DISABLED: '1' };
const behavior = spawnSync(executable, ['--import', 'tsx', '--test', '--test-concurrency=1', focusedTest], {
  cwd: successorRoot, env, encoding: 'utf8', maxBuffer: 8 * 1024 ** 2,
});
fs.writeFileSync(path.join(artifactRoot, 'behavior.stdout.log'), behavior.stdout ?? '', { flag: 'wx' });
fs.writeFileSync(path.join(artifactRoot, 'behavior.stderr.log'), behavior.stderr ?? '', { flag: 'wx' });
const behaviorResult = {
  command: [executable, '--import', 'tsx', '--test', '--test-concurrency=1', focusedTest],
  exit_code: behavior.status, signal: behavior.signal, error: behavior.error?.message ?? null,
};
writeJson(path.join(artifactRoot, 'behavior-receipt.json'), behaviorResult);

const requireFromCandidate = createRequire(path.join(successorRoot, 'package.json'));
const ts = requireFromCandidate('typescript');
const config = ts.readConfigFile(path.join(successorRoot, 'tsconfig.json'), ts.sys.readFile);
if (config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'));
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, successorRoot);
const roots = [focusedTest, 'src/session/events/SessionEntitySource.ts'].map(file => path.join(successorRoot, file));
const program = ts.createProgram(roots, { ...parsed.options, noEmit: true, incremental: false, declaration: false });
const diagnostics = ts.getPreEmitDiagnostics(program);
const formatting = { getCanonicalFileName: file => file, getCurrentDirectory: () => successorRoot, getNewLine: () => '\n' };
const typeLog = ts.formatDiagnostics(diagnostics, formatting);
fs.writeFileSync(path.join(artifactRoot, 'types.log'), typeLog, { flag: 'wx' });
const typeReceipt = {
  command: 'typescript API createProgram with repository tsconfig, noEmit=true', roots,
  source_files: program.getSourceFiles().length, diagnostics: diagnostics.length,
  exit_code: diagnostics.length ? 2 : 0,
};
writeJson(path.join(artifactRoot, 'types-receipt.json'), typeReceipt);

const report = {
  status: behavior.status === 0 && !behavior.error && !behavior.signal && diagnostics.length === 0 ? 'successor_bounded_pass' : 'successor_failed',
  original: { artifact: frozenRed, red_receipt: path.join(frozenRed, 'receipt.json'), preserved: true },
  successor: { root: successorRoot, production_changes: ['src/session/events/SessionEntitySource.ts'], focused_test: focusedTest },
  behavior: behaviorResult, types: typeReceipt,
  limits: ['W6 resolver selection is not changed here.', 'The unchanged W5 native writer->drain->fresh Gateway/SDK requirement remains for W6 final integration.', 'No parent, full graph, or whole-clause acceptance is claimed.'],
};
writeJson(path.join(artifactRoot, 'report.json'), report);
console.log(JSON.stringify(report));
process.exitCode = report.status === 'successor_bounded_pass' ? 0 : 1;
