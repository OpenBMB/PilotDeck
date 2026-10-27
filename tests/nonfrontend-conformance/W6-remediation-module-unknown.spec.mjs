import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
const file = 'ui/server/routes/modules.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
let handler;
const visit = node => {
  if (ts.isCallExpression(node) && node.expression.getText(ast) === 'route.post'
    && node.arguments[0]?.text === '/knowledge/call') handler = node.arguments[1].getText(ast);
  ts.forEachChild(node, visit);
};
visit(ast); assert.ok(handler);
const outcomeFile = 'ui/server/knowledge-request-outcome.js';
const outcomeAst = ts.createSourceFile(outcomeFile, readFileSync(outcomeFile, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const helpers = outcomeAst.statements.filter(ts.isFunctionDeclaration).filter(node => ['knowledgeRequestOutcome', 'sendKnowledgeRequestError'].includes(node.name?.text))
  .map(node => node.getText(outcomeAst).replace(/^export /, '')).join('\n');
function fixture({ operation = 'delete_document', failure, response, verificationFailure, aborted = false } = {}) {
  let sent = 0;
  const request = { body: { operation, input: { documentId: 'controlled-document' } }, user: { id: 'controlled' },
    moduleRequestSignal: { throwIfAborted() { if (aborted) throw new Error('cancelled before dispatch'); } } };
  const api = vm.runInNewContext(helpers + '\n' + handler, {
    Error, Object, Set, String, randomUUID: () => 'controlled-correlation', logUiServerCatch() {},
    configFor: () => ({ modules: { knowledge: { enabled: true, endpoint: 'http://controlled.invalid',
      methods: ['query', 'delete_document'] } } }),
    KNOWLEDGE_OPERATIONS: new Set(['query', 'delete_document']), KNOWLEDGE_READ_OPERATIONS: new Set(['query']),
    process: { env: {} }, hasKnowledgeIdentity: () => true, withKnowledgeDefaults: (binding, input) => input,
    verifyStaffDeckKnowledgeBinding: async () => { if (verificationFailure) throw verificationFailure; },
    async callKnowledgeModule() { sent++; if (failure) throw failure; return response; },
  });
  return { get sent() { return sent; }, async run() {
    const res = { statusCode: 200, status(code) { this.statusCode = code; return this; },
      json(value) { this.body = JSON.parse(JSON.stringify(value)); return this; } };
    await api(request, res); return res;
  } };
}
test('Module admitted legacy write lost response is result_unknown without replay', async () => {
  const f = fixture({ failure: new Error('lost after dispatch') }), response = await f.run();
  assert.equal(response.statusCode, 503); assert.equal(response.body.outcome, 'result_unknown');
  assert.equal(response.body.error.code, 'RESULT_UNKNOWN');
  assert.equal(response.body.error.details.resources.documentId, 'controlled-document');
  assert.equal(response.body.error.details.recovery.automaticReplay, false); assert.equal(f.sent, 1);
});
test('Module admitted legacy write missing or uncorrelated response cannot be reported as confirmed failure', async () => {
  for (const body of [undefined, { kind: 'response', inReplyTo: 'wrong', ok: true }]) {
    const f = fixture({ response: { response: { ok: true, status: 200 }, body, messageId: 'selected' } });
    assert.equal((await f.run()).body.outcome, 'result_unknown'); assert.equal(f.sent, 1);
  }
});
test('Module read failure and write preflight refusal remain ordinary failures before dispatch', async () => {
  const read = fixture({ operation: 'query', failure: new Error('read failed') });
  assert.equal((await read.run()).body.error.code, 'MODULE_CALL_UNAVAILABLE');
  const preflight = fixture({ verificationFailure: Object.assign(new Error('identity refused'), { code: 'REFUSED', status: 403 }) });
  assert.equal((await preflight.run()).body.error.code, 'REFUSED'); assert.equal(preflight.sent, 0);
});
test('Module correlated owner rejection remains confirmed while success retains original result', async () => {
  const rejected = fixture({ response: { response: { ok: true, status: 200 }, messageId: 'selected',
    body: { kind: 'response', inReplyTo: 'selected', ok: false, code: 'OWNER_REFUSED' } } });
  assert.equal((await rejected.run()).body.error.code, 'OWNER_REFUSED');
  const accepted = fixture({ response: { response: { ok: true, status: 200 }, messageId: 'selected',
    body: { kind: 'response', inReplyTo: 'selected', ok: true, payload: { result: 'saved' } } } });
  assert.equal((await accepted.run()).body.result, 'saved'); assert.equal(accepted.sent, 1);
});

test('Module write cancellation before dispatch never claims an admitted mutation', async () => {
  const f = fixture({ aborted: true }), response = await f.run();
  assert.equal(f.sent, 0); assert.equal(response.body.outcome, undefined);
  assert.equal(response.body.error.code, 'MODULE_CALL_UNAVAILABLE');
});

test('Module write nonboolean terminal and uncorrelated HTTP failure retain uncertainty', async () => {
  for (const [status, body] of [[200, { kind: 'response', inReplyTo: 'selected', ok: 'true' }], [503, undefined]]) {
    const f = fixture({ response: { response: { ok: status === 200, status }, body, messageId: 'selected' } });
    assert.equal((await f.run()).body.outcome, 'result_unknown'); assert.equal(f.sent, 1);
  }
});
