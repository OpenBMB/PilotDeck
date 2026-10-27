import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
registerHooks({ resolve(specifier, context, next) {
  if (specifier === 'edgeclaw-memory-core') return { url: pathToFileURL(resolve('src/context/memory/edgeclaw-memory-core/lib/index.js')).href, shortCircuit: true };
  return next(specifier, context);
} });
