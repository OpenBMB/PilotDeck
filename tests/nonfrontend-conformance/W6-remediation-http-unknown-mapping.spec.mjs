import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

test('W6 HTTP admitted unknown host failure retains explicit unknown sidecar response', () => {
  const file = 'src/agent/modules/transport/agentLoopSidecarClient.ts';
  const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const names = ['moduleResponse', 'errorCode', 'canonicalModelError', 'errorBoolean', 'errorNumber'];
  const nodes = ast.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
  assert.equal(nodes.length, names.length);
  const source = ts.transpileModule(nodes.map(node => node.getText(ast)).join('\n'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const response = vm.runInNewContext(source + '\nmoduleResponse(call, () => "original", false, undefined, failure)', {
    Error, String, Object, Array,
    call: { messageId: 'original-call', requestId: 'original-request' },
    failure: Object.assign(new Error('original admitted mutation outcome unknown'), {
      code: 'RESULT_UNKNOWN', outcome: 'result_unknown',
    }),
  });
  assert.equal(response.inReplyTo, 'original-call');
  assert.equal(response.requestId, 'original-request');
  assert.equal(response.code, 'RESULT_UNKNOWN');
  assert.equal(response.ok, false);
  assert.equal(response.outcome, 'result_unknown');
});
