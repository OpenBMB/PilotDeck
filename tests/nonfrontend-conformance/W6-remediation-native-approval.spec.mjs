import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

// Keep the original refusal evidence and execute its previously unreachable assertions.
let source = readFileSync('tests/composition/native-approval-session-resolver.spec.ts', 'utf8');
const old = "const corrupt = await local.registry.createSession({ sessionKey: 'broken', projectKey: root, channelKey: 'test' });\n    await corrupt.dispose?.();";
assert.equal(source.split(old).length, 2);
source = source.replace(old, "await assert.rejects(local.registry.createSession({ sessionKey: 'broken', projectKey: root, channelKey: 'test' }));");
source = source.replace(/from '(\.\.[^']+)\.js'/g, (_match, relative) =>
  `from '${pathToFileURL(resolve('tests/composition', relative + '.ts')).href}'`);
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
