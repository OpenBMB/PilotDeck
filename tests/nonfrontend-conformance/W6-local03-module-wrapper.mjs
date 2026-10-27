import * as actual from '../../src/composition/moduleAssembly.ts';

const captures = globalThis.__LOCAL03_REAL_VALIDATOR_CAPTURES__ ??= [];
const snapshot = (value) => JSON.parse(JSON.stringify(value, (_key, item) => {
  if (typeof item === 'function') return '[Function]';
  if (typeof item === 'bigint') return `${item}n`;
  if (typeof item === 'symbol') return item.toString();
  return item;
}));

export function validateModuleAssembly(...args) {
  const result = actual.validateModuleAssembly(...args);
  captures.push({ kind: 'module', input: snapshot(args[0]), result: snapshot(result) });
  return result;
}

export const assembleModules = actual.assembleModules;
