import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import { createProjectId, sanitizeSessionIdForPath } from '../../ui/server/utils/pilotPaths.js';

const root = process.env.W8_CACHE_ARTIFACT;
assert.ok(root && process.env.HOME.startsWith(root) && process.env.PILOT_HOME.startsWith(root));
const source = fs.readFileSync(new URL('../../ui/server/pilotdeck-bridge.js', import.meta.url), 'utf8');
const ast = ts.createSourceFile('pilotdeck-bridge.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const receipts = [];
function fixture(name) {
  const home = path.join(process.env.PILOT_HOME, name); fs.mkdirSync(home, { recursive: true });
  const names = ['_userQueriesCache', '_toolSequenceCache', '_subagentPromptCache', 'extractUserQueries',
    '_extractToolSequence', '_extractSubagentPrompts', '_readUserQueriesFromTranscript',
    '_readToolSequenceFromTranscript', '_readSubagentPromptsFromTranscript',
    source.includes('function _getTranscriptRevision(') ? '_getTranscriptRevision' : '_getTranscriptMtime'];
  const declarations = names.map(name => {
    const node = ast.statements.find(statement => statement.name?.text === name
      || (ts.isVariableStatement(statement) && statement.declarationList.declarations.some(entry => entry.name.getText(ast) === name)));
    assert.ok(node, `original declaration ${name}`); return node.getText(ast);
  });
  const api = vm.runInNewContext(`${declarations.join('\n')}\n({ extractUserQueries, _extractToolSequence, _extractSubagentPrompts });`,
    { fs, path, GENERAL_HOME: home, createProjectId, sanitizeSessionIdForPath, logUiServerCatch() {} });
  const file = (session, project) => path.join(home, 'projects', createProjectId(project), 'chats', `${sanitizeSessionIdForPath(session)}.jsonl`);
  function write(session, project, label) {
    const target = file(session, project); fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, label === null ? '' : rows(label)); return target;
  }
  return { home, api, file, write };
}
function rows(label) {
  return [
    { type: 'accepted_input', messages: [{ content: [{ type: 'text', text: `query-${label}` }] }] },
    { type: 'assistant_message', message: { content: [{ type: 'tool_call', name: `tool-${label}` }] } },
    { type: 'subagent_started', turnId: 'original-turn', promptPreview: `prompt-${label}` },
  ].map(JSON.stringify).join('\n') + '\n';
}
const projections = [
  ['queries', (api, sid, project) => api.extractUserQueries(sid, project)[0], label => `query-${label}`],
  ['tools', (api, sid, project) => api._extractToolSequence(sid, project)[0]?.tools[0]?.[0], label => `tool-${label}`],
  ['subprompts', (api, sid, project) => api._extractSubagentPrompts(sid, project).get('original-turn')?.[0], label => `prompt-${label}`],
];

for (const [name, read, expected] of projections) for (const scenario of ['replacement', 'fallback', 'tuple']) test(`original ${name} projection preserves ${scenario} source identity`, () => {
  const f = fixture(`${name}-${scenario}`), sid = 'web:s_cache', project = path.join(root, name, 'project');
  if (scenario === 'replacement') {
  const target = f.write(sid, project, 'old');
  const fixed = new Date('2026-10-01T00:00:00Z'); fs.utimesSync(target, fixed, fixed);
  assert.equal(read(f.api, sid, project), expected('old'));
  const before = fs.statSync(target);
  const replacement = `${target}.replacement`;
  fs.writeFileSync(replacement, rows('new')); fs.utimesSync(replacement, before.atime, before.mtime);
  fs.renameSync(replacement, target);
  assert.equal(fs.statSync(target).mtimeMs, before.mtimeMs, 'fixture preserves original mtime');
  assert.equal(read(f.api, sid, project), expected('new'), 'replacement source must invalidate display cache');
  } else if (scenario === 'fallback') {
  const fallbackSid = 'web:s_fallback';
  f.write(fallbackSid, project, null);
  const fallback = f.write(fallbackSid, f.home, 'fallback-old');
  assert.equal(read(f.api, fallbackSid, project), expected('fallback-old'));
  fs.writeFileSync(fallback, rows('fallback-new'));
  assert.equal(read(f.api, fallbackSid, project), expected('fallback-new'), 'selected empty file cannot mask changed fallback source');
  } else {
  const first = { sid: 'web:s_tuple::part', project: path.join(root, 'tuple') };
  const second = { sid: 'web:s_tuple', project: `part::${first.project}` };
  const one = f.write(first.sid, first.project, 'tuple-one'), two = f.write(second.sid, second.project, 'tuple-two');
  const fixed = new Date('2026-10-01T00:00:00Z'); fs.utimesSync(one, fixed, fixed); fs.utimesSync(two, fixed, fixed);
  assert.equal(read(f.api, first.sid, first.project), expected('tuple-one'));
  assert.equal(read(f.api, second.sid, second.project), expected('tuple-two'), 'distinct source tuples cannot share a cache entry');
  }
  receipts.push({ name, scenario, actualFilesystem: true });
});

test('query projection retains requested limit identity', () => {
  const f = fixture('limit'), sid = 'web:s_limit', project = path.join(root, 'limit-project');
  const file = f.write(sid, project, 'one'); fs.appendFileSync(file, rows('two'));
  assert.equal(f.api.extractUserQueries(sid, project, 1).length, 1);
  assert.equal(f.api.extractUserQueries(sid, project, 2).length, 2);
  receipts.push({ requestedLimitIdentity: true });
});
test.after(() => fs.writeFileSync(path.join(root, 'cache-receipt.json'), JSON.stringify({ receipts,
  originalASTClosure: true, actualFilesystem: true, bridgeBootstrap: false, sessionsCreated: 0,
  modelRequests: 0, wholeFacetPass: false }, null, 2)));
