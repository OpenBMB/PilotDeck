import * as actual from '../../src/composition/portAssembly.ts';

const captures = globalThis.__LOCAL03_REAL_VALIDATOR_CAPTURES__ ??= [];
const snapshot = (value) => JSON.parse(JSON.stringify(value, (_key, item) => {
  if (typeof item === 'function') return '[Function]';
  if (typeof item === 'bigint') return `${item}n`;
  if (typeof item === 'symbol') return item.toString();
  return item;
}));

export function validatePortAssembly(...args) {
  const result = actual.validatePortAssembly(...args);
  captures.push({ kind: 'port', input: snapshot(args[0]), result: snapshot(result) });
  return result;
}

export const readSelectedPortAssembly = actual.readSelectedPortAssembly;
export const retainSelectedPortAssembly = actual.retainSelectedPortAssembly;
