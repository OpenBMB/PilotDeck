import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const nativeEntry = pathToFileURL(join(process.env.W6_ARTIFACT_ROOT, 'node22-native11/better-sqlite3/lib/index.js')).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'better-sqlite3') return { url: nativeEntry, shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
