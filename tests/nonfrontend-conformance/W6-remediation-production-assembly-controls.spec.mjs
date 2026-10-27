import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

// Relocate only temporary fixtures; preserve the original production assertions.
for (const file of [
  'tests/cli/project-lsp-composition.spec.ts',
  'tests/cli/D-feature-acp-load-resources.spec.ts',
  'tests/cli/model-provider-runtime-lifecycle.spec.ts',
  'tests/cli/session-tool-composition-bundle.spec.ts',
  'tests/cli/session-interaction-bundle.spec.ts',
]) {
  const original = readFileSync(file, 'utf8');
  const source = original.replaceAll('tmpdir()', 'process.env.W6_ARTIFACT_ROOT')
    .replace(/from "(\.\.[^"]+)\.js"/g, (_match, path) => `from "${pathToFileURL(resolve(file, '..', path + '.ts')).href}"`);
  assert.ok(!source.includes('tmpdir()'));
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
}
