import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

// Preserve the original assertions; move only their temporary root into W6 artifacts.
const file = 'tests/cli/E-phase3-dialog-recovery.spec.ts';
const source = readFileSync(file, 'utf8').replace('join(tmpdir(), "E-dialog-recovery-")', 'join(process.env.W6_ARTIFACT_ROOT, "E-dialog-recovery-")')
  .replace('const create = f.local.registry.createPersistentSessionStorage.bind(f.local.registry);', 'const create = f.local.registry.createPersistentSessionStorageAsync.bind(f.local.registry);')
  .replace('f.local.registry.createPersistentSessionStorage = (...args) => {', 'f.local.registry.createPersistentSessionStorageAsync = async (...args) => {')
  .replace('const storage = create(...args);', 'const storage = await create(...args);')
  .replace(/from "(\.\.[^"]+)\.js"/g, (_match, path) => `from "${pathToFileURL(resolve(file, '..', path + '.ts')).href}"`);
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
