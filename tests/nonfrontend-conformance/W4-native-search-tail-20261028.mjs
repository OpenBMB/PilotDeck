import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, readdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {createProjectSessionDataPlane} from '../../src/session/storage/ProjectSessionDataPlane.ts';
import {getPilotProjectChatDir} from '../../src/pilot/paths.ts';

test('W4 native search limit reports truncation and cannot hide corrupt tail behind first matching record', async t => {
  const root = await mkdtemp(join(process.env.TMPDIR, 'w4-search-tail-'));
  const input = {projectRoot: join(root, 'project'), pilotHome: join(root, 'pilot-home'),
    sessionId: 'original-session', query: 'needle', limit: 1};
  const directory = getPilotProjectChatDir(input.projectRoot, input.pilotHome);
  await mkdir(directory, {recursive: true});
  const source = join(directory, `${input.sessionId}.jsonl`);
  const records = [1, 2].map(sequence => ({type: 'accepted_input', sessionId: input.sessionId,
    turnId: `original-turn-${sequence}`, sequence, createdAt: '2026-10-28T00:00:00Z',
    messages: [{role: 'user', content: [{type: 'text', text: `needle original ${sequence}`}]}]}));
  const valid = `${records.map(record => JSON.stringify(record)).join('\n')}\n`;
  const corrupt = `${valid}{broken-tail}\n`;
  await writeFile(join(root, 'valid-input.jsonl'), valid);
  await writeFile(join(root, 'corrupt-input.jsonl'), corrupt);
  await writeFile(source, valid);
  const dataPlane = createProjectSessionDataPlane();
  const limited = await dataPlane.search.search(input);
  assert.deepEqual({query: limited.query, truncated: limited.truncated, sessionsScanned: limited.sessionsScanned,
    matches: limited.matches.map(match => ({sessionId: match.sessionId, lineNumber: match.lineNumber,
      text: match.text, role: match.role, projectKey: match.projectKey}))},
  {query: 'needle', truncated: true, sessionsScanned: 1,
    matches: [{sessionId: input.sessionId, lineNumber: 1, text: 'needle original 1', role: 'user', projectKey: input.projectRoot}]});
  const complete = await dataPlane.search.search({...input, limit: 3});
  assert.equal(complete.truncated, false);
  assert.deepEqual(complete.matches.map(match => [match.lineNumber, match.text]), [[1, 'needle original 1'], [2, 'needle original 2']]);
  await writeFile(source, corrupt);
  const names = await readdir(directory);
  await assert.rejects(dataPlane.search.search(input), SyntaxError);
  assert.equal(await readFile(source, 'utf8'), corrupt);
  assert.deepEqual(await readdir(directory), names);
  t.diagnostic(JSON.stringify({source, validSnapshot: join(root, 'valid-input.jsonl'),
    corruptSnapshot: join(root, 'corrupt-input.jsonl'), input, limited, complete,
    corruptTailRejectedAtLimitOne: true, wholeRequirementPassed: false}));
});
