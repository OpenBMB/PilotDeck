import './W6-native-admission-loader.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import ts from 'typescript';

registerHooks({ load(url, context, nextLoad) {
  if (!url.endsWith('/tests/adapters/a2a/C-remediation-continuation.spec.ts')) return nextLoad(url, context);
  const source = readFileSync(new URL(url), 'utf8');
  const marker = '        await writeFile(join(output, "acceptance.json"), JSON.stringify({ kind, cold, sdk: installedRoot ?? "workspace public source",';
  assert.equal(source.split(marker).length, 2);
  const added = '        await server.dispose(); await local.dispose();\n'
    + '        const { inspectA2ACheckpoint } = await import("../../nonfrontend-conformance/W6-remediation-a2a-checkpoint-inspect.ts");\n'
    + '        await inspectA2ACheckpoint({ projectRoot, pilotHome: fixture.pilotHome, sessionId: taskId, entries: native.entries, output, cold });\n';
  const adapted = source.replace(marker, added + marker);
  return { format: 'module', shortCircuit: true, source: ts.transpileModule(adapted,
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText };
} });
