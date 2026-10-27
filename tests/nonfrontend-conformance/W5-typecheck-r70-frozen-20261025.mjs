import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r70-successor-frozen-20261025-1715-c';
const manifest = JSON.parse(readFileSync(join(out, 'candidate.json')));
const ts = createRequire(join(manifest.candidate, 'package.json'))('typescript');
const roots = [...manifest.originalTests, manifest.extraTest, 'src/extension/plugins/runtime/PluginRuntime.ts',
  'src/extension/plugins/runtime/PluginRegistry.ts', 'src/cli/PluginContributionAuthority.ts',
  'src/cli/NativePluginDeletionCoverage.ts', 'src/cli/PluginDeletionParticipant.ts', 'src/cli/PluginDeletionBarrier.ts',
  'src/cli/ProjectRuntimeRegistry.ts', 'src/cli/createLocalGateway.ts', 'src/gateway/protocol/types.ts',
  'src/gateway/protocol/frames.ts', 'src/gateway/client/InProcessGateway.ts', 'src/gateway/client/RemoteGateway.ts',
  'src/gateway/server/GatewayWsConnection.ts'];
const started_at = new Date().toISOString();
const config = ts.readConfigFile(join(manifest.candidate, 'tsconfig.json'), ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, manifest.candidate);
const program = ts.createProgram(roots.map(path => join(manifest.candidate, path)),
  { ...parsed.options, noEmit: true, incremental: false, declaration: false });
const diagnostics = ts.getPreEmitDiagnostics(program);
const formatting = { getCanonicalFileName: path => path, getCurrentDirectory: () => manifest.candidate, getNewLine: () => '\n' };
const raw = ts.formatDiagnostics(diagnostics, formatting);
const selected = diagnostics.filter(item => !item.file || roots.some(path => item.file.fileName.endsWith('/' + path)));
const receipt = { roots, started_at, finished_at: new Date().toISOString(), noEmit: true, sources: program.getSourceFiles().length,
  selectedDiagnostics: selected.length, otherDependencyDiagnostics: diagnostics.length - selected.length,
  diagnostics: diagnostics.map(item => ({ file: item.file?.fileName, code: item.code,
    message: ts.flattenDiagnosticMessageText(item.messageText, '\n') })), exit_code: diagnostics.length ? 2 : 0 };
writeFileSync(join(out, 'types-raw.log'), raw + JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
writeFileSync(join(out, 'types-receipt.json'), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
process.stdout.write(raw); console.log(JSON.stringify(receipt)); process.exitCode = receipt.exit_code;
