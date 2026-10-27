import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function functions(file, names) {
  const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const nodes = ast.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
  assert.equal(nodes.length, names.length);
  return ts.transpileModule(nodes.map(node => node.getText(ast)).join('\n'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}
const mapper = functions('src/agent/modules/transport/agentLoopSidecarClient.ts',
  ['moduleResponse', 'errorCode', 'canonicalModelError', 'errorBoolean', 'errorNumber']);
const normalize = functions('src/agent/modules/capability/hostToolPort.ts', ['unknownCapabilityError']);
const receiver = functions('src/agent/modules/transport/agentLoopSidecarServer.ts', ['isExplicitResultUnknownResponse']);
const source = `${normalize}\n${mapper}\n${receiver}`;
function evaluate(expression, values) {
  return vm.runInNewContext(source + '\n' + expression, { Error, String, Object, Array, Number, JSON, ...values });
}
const call = { messageId: 'held-call', requestId: 'held-request' };

test('W3 R51 original host normalization and wire serialization retain explicit unknown receiver classification', () => {
  const original = Object.assign(new Error('held admitted mutation'), { outcome: 'result_unknown' });
  const normalized = evaluate('unknownCapabilityError(original)', { original });
  assert.equal(normalized.code, 'RESULT_UNKNOWN');
  assert.equal(normalized.outcome, undefined);
  assert.equal(normalized.cause, original);
  const wire = evaluate('JSON.parse(JSON.stringify(moduleResponse(call, () => "held", false, undefined, failure)))', { call, failure: normalized });
  assert.equal(wire.code, 'RESULT_UNKNOWN');
  assert.equal(wire.outcome, 'result_unknown');
  assert.equal(wire.inReplyTo, call.messageId);
  assert.equal(wire.requestId, call.requestId);
  assert.equal(wire.error.message, original.message);
  assert.equal(evaluate('isExplicitResultUnknownResponse(wire)', { wire }), true);
});

test('W3 R51 outcome alone, noncanonical codes and ordinary preadmission errors never become explicit unknown', () => {
  for (const code of [undefined, 'MODULE_ABORTED', 'AGENT_LOOP_RESULT_UNKNOWN', 'result_unknown', 'HOST_MODULE_FAILED']) {
    const failure = Object.assign(new Error('ordinary boundary'), { outcome: 'result_unknown', ...(code ? { code } : {}) });
    const wire = evaluate('JSON.parse(JSON.stringify(moduleResponse(call, () => "held", false, undefined, failure)))', { call, failure });
    assert.equal(wire.code, code ?? 'HOST_MODULE_FAILED');
    assert.equal(wire.outcome, undefined);
    assert.equal(evaluate('isExplicitResultUnknownResponse(wire)', { wire }), false);
  }
});
