import assert from 'node:assert/strict';
import test from 'node:test';
import { ProjectSessionRuntimeBundle } from '../../dist/src/cli/ProjectSessionRuntimeBundle.js';

test('W6 ordinary session preparation preserves both construction and rollback failures', async () => {
  const primary = new Error('W6-plugin-refresh-rejected');
  const cleanup = new Error('W6-runtime-release-rejected');
  const released = [];
  const bundle = new ProjectSessionRuntimeBundle({
    context: { sessionKey: 'W6-ordinary-rollback', projectKey: '/W6-local-fixture', channelKey: 'test' },
    runtime: { pluginRuntime: {
      async refresh() { throw primary; },
      acquireSessionContributions() { assert.fail('refresh failed before contribution acquisition'); },
    } },
    acquireRuntimeLease: () => async () => { released.push('project'); throw cleanup; },
    acquirePermissionRuleSet: () => ({ rules: { allow: [] }, release: () => { released.push('permission'); } }),
  });
  let failure;
  try { await bundle.compose(); } catch (error) { failure = error; }
  assert.deepEqual(released, ['permission', 'project']);
  assert.ok(failure instanceof AggregateError, 'caller receives only the construction error after rollback fails');
  assert.equal(failure.code, 'result_unknown');
  assert.equal(failure.cause, primary);
  assert.ok(failure.errors.includes(primary));
  assert.ok(failure.errors.some(error => error === cleanup || error.cause === cleanup || (error instanceof AggregateError && error.errors.some(nested => nested === cleanup || nested.cause === cleanup))));
});

