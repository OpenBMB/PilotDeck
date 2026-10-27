import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const load = file => import(pathToFileURL(path.join(process.env.W1_REVIEW_CANDIDATE, file)));
const { applyTrustedPlanModeResults } = await load('src/agent/loop/plugins/builtin/hostAdapters.ts');
const { createEnterPlanModeTool } = await load('src/tool/builtin/planMode.ts');
const { applyTrustedPlanModeResult } = await load('src/agent/modules/permission/hostPermissionModeState.ts');
const result = (data, type = 'success') => ({ type, data, toolCallId: 'call', toolName: 'enter_plan_mode', content: [], startedAt: 'now', completedAt: 'now' });
const config = () => ({ permissionMode: 'default', permissionContext: { mode: 'default' } });

test('W1 independent helper refuses clones and failed original without consuming its authority', async () => {
  const entered = await createEnterPlanModeTool().execute({}, { permissionMode: 'default' });
  const state = config();
  assert.deepEqual(applyTrustedPlanModeResults(state, [result(structuredClone(entered.data)), result({ ...entered.data }), result(entered.data, 'error')]), []);
  assert.deepEqual(state, config());
  assert.deepEqual(applyTrustedPlanModeResults(state, [result(entered.data), result(entered.data)]), ['plan']);
  assert.equal(state.permissionMode, 'plan'); assert.equal(state.permissionContext.mode, 'plan');
  assert.equal(applyTrustedPlanModeResult(config(), entered.data), undefined, 'Common owner token was consumed exactly once by successful helper forwarding');
});

test('W1 independent common owner consumption prevents native helper reuse on another config', async () => {
  const entered = await createEnterPlanModeTool().execute({}, { permissionMode: 'default' });
  const ownerState = config(), other = config();
  assert.equal(applyTrustedPlanModeResult(ownerState, entered.data), 'plan');
  assert.deepEqual(applyTrustedPlanModeResults(other, [result(entered.data), result(structuredClone(entered.data))]), []);
  assert.deepEqual(other, config());
  assert.equal(ownerState.permissionMode, 'plan');
});
