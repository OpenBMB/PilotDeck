import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {
  configuredModelIds, findModelReferences, planModelRemoval, rewriteModelReferences,
} from '../../ui/server/services/modelReferences.js';

const configSource = readFileSync('ui/server/routes/config.js', 'utf8');
const start = configSource.indexOf('function normalizeRenameEntries(');
const end = configSource.indexOf('function findDeletedModelReferences(', start);
assert.ok(start >= 0 && end > start);
const applyRenameMetadata = vm.runInNewContext(
  configSource.slice(start, end) + '\napplyRenameMetadata',
  { isRecord: value => value && typeof value === 'object' && !Array.isArray(value), rewriteModelReferences },
);
const plain = value => JSON.parse(JSON.stringify(value));
const original = () => ({
  model: { providers: { old: { models: { 'x.v1': {}, keep: {} } }, spare: { models: { good: {} } } } },
  agent: { model: 'old/x.v1', subagents: { default: 'old/x.v1' } },
  memory: { model: 'old/x.v1', enabled: true },
  router: {
    scenarios: { default: { id: 'old/x.v1', provider: 'old', model: 'x.v1', extra: 7 } },
    fallback: { default: ['old/x.v1', 'spare/good', 'old/keep'], maxFallbacks: 2 },
    tokenSaver: { judge: 'old/x.v1', tiers: { fast: { model: 'old/x.v1' } } },
    stats: { modelPricing: { 'old/x.v1': { input: 1 }, 'spare/good': { input: 9 } }, baselineModel: { providerId: 'old', modelId: 'x.v1' } },
  },
});
const renamed = () => {
  const config = original();
  config.model.providers.new = config.model.providers.old;
  delete config.model.providers.old;
  config.model.providers.new.models['y.v2'] = {};
  delete config.model.providers.new.models['x.v1'];
  return config;
};

test('Model removal blocks invalid replacement without mutating original configuration', () => {
  for (const replacement of ['', 'old/x.v1', 'absent/model']) {
    const config = original(); const before = structuredClone(config);
    const plan = planModelRemoval(config, { providerId: 'old', modelId: 'x.v1' }, { replacement });
    assert.equal(plan.config, null);
    assert.equal(plan.blocked.code, replacement ? 'REPLACEMENT_INVALID' : 'REPLACEMENT_REQUIRED');
    assert.deepEqual(config, before);
  }
});

test('Model removal preserves object shape, dotted metadata and unrelated fallback order', () => {
  const config = original(); const before = structuredClone(config);
  const plan = planModelRemoval(config, { providerId: 'old', modelId: 'x.v1' }, { replacement: 'spare/good' });
  assert.equal(plan.blocked, null); assert.deepEqual(config, before);
  assert.deepEqual(plan.config.router.scenarios.default, { id: 'spare/good', provider: 'spare', model: 'good', extra: 7 });
  assert.deepEqual(plan.config.router.fallback, { default: ['spare/good', 'old/keep'], maxFallbacks: 2 });
  assert.deepEqual(plan.config.router.stats.modelPricing, { 'spare/good': { input: 9 } });
  assert.equal(plan.config.agent.subagents.default, 'inherit');
  assert.equal(Object.hasOwn(plan.config.memory, 'model'), false);
  assert.deepEqual(findModelReferences(plan.config, { providerId: 'old', modelId: 'x.v1' }), []);
});

test('Model reference helpers bound absent and malformed optional containers', () => {
  for (const config of [null, {}, { model: { providers: [] }, agent: [], memory: false, router: { scenarios: [], fallback: 'invalid', tokenSaver: { tiers: [] }, stats: { modelPricing: [] } } }]) {
    assert.deepEqual(findModelReferences(config), []);
    assert.equal(configuredModelIds(config).size, 0);
    assert.equal(planModelRemoval(config, { providerId: 'missing' }).blocked.code, 'NOT_FOUND');
  }
});

test('Configuration rename gate rewrites original provider and model identity once in all slots', () => {
  const previous = original(); const before = structuredClone(previous); const next = renamed();
  const result = applyRenameMetadata(next, previous, [{ from: 'old', to: 'new' }], [{ providerId: 'new', from: 'x.v1', to: 'y.v2' }]);
  assert.equal(result.config, next); assert.deepEqual(previous, before);
  assert.equal(next.agent.model, 'new/y.v2');
  assert.equal(next.memory.model, 'new/y.v2');
  assert.equal(next.agent.subagents.default, 'new/y.v2');
  assert.deepEqual(next.router.scenarios.default, { id: 'new/y.v2', provider: 'new', model: 'y.v2', extra: 7 });
  assert.deepEqual(next.router.fallback.default, ['new/y.v2', 'spare/good', 'new/keep']);
  assert.equal(next.router.tokenSaver.judge, 'new/y.v2');
  assert.equal(next.router.tokenSaver.tiers.fast.model, 'new/y.v2');
  assert.deepEqual(next.router.stats.baselineModel, { providerId: 'new', modelId: 'y.v2' });
  assert.deepEqual(next.router.stats.modelPricing, { 'new/y.v2': { input: 1 }, 'spare/good': { input: 9 } });
});

test('Configuration rename gate refuses provider collisions and duplicate targets before rewrite', () => {
  for (const entries of [[{ from: 'old', to: 'spare' }], [{ from: 'old', to: 'new' }, { from: 'spare', to: 'new' }], [{ from: 'old', to: 'new' }, { from: 'old', to: 'other' }]]) {
    const previous = original(); const next = renamed(); const before = structuredClone(next);
    const result = applyRenameMetadata(next, previous, entries, []);
    assert.equal(result.code, 'RENAME_INVALID'); assert.deepEqual(next, before);
  }
});

test('Configuration rename gate refuses model collisions and duplicate identity before rewrite', () => {
  for (const entries of [[{ providerId: 'old', from: 'x.v1', to: 'keep' }], [{ providerId: 'new', from: 'x.v1', to: 'y.v2' }, { providerId: 'new', from: 'keep', to: 'y.v2' }]]) {
    const previous = original(); const next = renamed(); const before = structuredClone(next);
    const result = applyRenameMetadata(next, previous, [{ from: 'old', to: 'new' }], entries);
    assert.equal(result.code, 'RENAME_INVALID'); assert.deepEqual(next, before);
  }
});

test('Configuration rename gate refuses malformed maps and metadata without changing references', () => {
  for (const [providers, models] of [[{}, []], [null, []], [[], 'bad'], [[], [null]], [Array(101).fill({}), []]]) {
    const next = renamed(); const before = structuredClone(next);
    const result = applyRenameMetadata(next, original(), providers, models);
    assert.equal(result.code, 'RENAME_INVALID'); assert.deepEqual(next, before);
  }
  const next = { model: { providers: [] } };
  assert.equal(applyRenameMetadata(next, original(), [], []).code, 'RENAME_INVALID');
});

test('Configuration rename gate accepts explicit empty metadata without rewriting identity', () => {
  const next = original(); const before = structuredClone(next);
  assert.equal(applyRenameMetadata(next, original(), [], []).config, next);
  assert.deepEqual(next, before);
});

test('Model rewrite uses original identities for simultaneous maps without cascading', () => {
  const config = { agent: { model: 'a/x' }, memory: { model: { providerId: 'b', modelId: 'x', label: 'kept' } } };
  assert.equal(rewriteModelReferences(config, { providerRenames: new Map([['a', 'b'], ['b', 'c']]), modelRenames: new Map([['a/x', { modelId: 'y' }]]) }), config);
  assert.deepEqual(plain(config), { agent: { model: 'b/y' }, memory: { model: { providerId: 'c', modelId: 'x', label: 'kept' } } });
});
