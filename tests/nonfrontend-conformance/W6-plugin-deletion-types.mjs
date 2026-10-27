import ts from 'typescript';
const roots = [
  'src/cli/PluginContributionAuthority.ts',
  'src/cli/NativePluginDeletionCoverage.ts', 'src/cli/PluginDeletionParticipant.ts',
  'src/cli/PluginDeletionBarrier.ts', 'src/cli/ProjectRuntimeRegistry.ts', 'src/cli/createLocalGateway.ts',
  'src/gateway/protocol/types.ts', 'src/gateway/protocol/frames.ts',
  'src/gateway/client/InProcessGateway.ts', 'src/gateway/client/RemoteGateway.ts',
  'src/gateway/server/GatewayWsConnection.ts',
];
const config = ts.readConfigFile('tsconfig.json', ts.sys.readFile);
if (config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'));
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, process.cwd());
const program = ts.createProgram(roots, { ...parsed.options, noEmit: true, incremental: false, declaration: false });
const diagnostics = ts.getPreEmitDiagnostics(program);
const selected = diagnostics.filter(item => !item.file || roots.some(path => item.file.fileName.endsWith('/' + path)));
process.stdout.write(ts.formatDiagnosticsWithColorAndContext(selected, {
  getCanonicalFileName: path => path, getCurrentDirectory: () => process.cwd(), getNewLine: () => '\n',
}));
for (const item of diagnostics.filter(item => !selected.includes(item))) {
  console.log(JSON.stringify({ dependency: item.file?.fileName, code: item.code,
    message: ts.flattenDiagnosticMessageText(item.messageText, '\n') }));
}
console.log(JSON.stringify({ selectedDiagnostics: selected.length, otherDependencyDiagnostics: diagnostics.length - selected.length,
  roots, noEmit: true }));
process.exitCode = selected.length ? 1 : 0;
