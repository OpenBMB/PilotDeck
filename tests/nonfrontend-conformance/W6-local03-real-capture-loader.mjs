const wrappers = {
  port: new URL('./W6-local03-port-wrapper.mjs', import.meta.url).href,
  module: new URL('./W6-local03-module-wrapper.mjs', import.meta.url).href,
};

function targetKind(specifier) {
  if (specifier.endsWith('/portAssembly.js') || specifier.endsWith('/portAssembly.ts')) return 'port';
  if (specifier.endsWith('/moduleAssembly.js') || specifier.endsWith('/moduleAssembly.ts')) return 'module';
  return undefined;
}

export async function resolve(specifier, context, nextResolve) {
  const kind = targetKind(specifier);
  if (kind && context.parentURL?.includes('/src/')) return { url: wrappers[kind], shortCircuit: true };
  return nextResolve(specifier, context, nextResolve);
}
