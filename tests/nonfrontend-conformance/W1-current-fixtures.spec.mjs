import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, readFile, rm, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.env.W1_RUNTIME_ROOT;
assert.ok(root);
const load = file => import(pathToFileURL(join(root, 'dist/src', file)));
const { JsonlSessionEventStore } = await load('session/events/JsonlSessionEventStore.js');
const { listProjectSessions } = await load('session/storage/SessionList.js');
const { getPilotProjectChatDir } = await load('pilot/paths.js');

test('current raw wire carries version marker and materialized read preserves exact original entry', async t => {
  const home = await mkdtemp(join(tmpdir(), 'W1-format-positive-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const path = join(home, 'session.jsonl');
  const store = new JsonlSessionEventStore({ path });
  try {
    const entry = await store.append('session', 'turn', { type: 'session_metadata', metadata: { title: 'saved' } });
    await store.flush();
    assert.deepEqual(JSON.parse((await readFile(path, 'utf8')).trim()), { ...entry, transcriptFormatVersion: 1 });
    const before = await readFile(path);
    assert.deepEqual((await store.read()).entries, [entry]);
    assert.deepEqual(await readFile(path), before);
  } finally { await store.close(); }
});

test('current catalog returns oversized valid metadata then rejects corrupt history without source repair', async t => {
  const home = await mkdtemp(join(tmpdir(), 'W1-catalog-positive-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const projectRoot = join(home, 'project');
  await mkdir(projectRoot);
  const pilotHome = join(home, 'pilot');
  const directory = getPilotProjectChatDir(projectRoot, pilotHome);
  await mkdir(directory, { recursive: true });
  const path = join(directory, 'valid.jsonl');
  const entry = (type, sequence, extra) => ({ type, sequence, sessionId: 'valid', turnId: 'turn',
    createdAt: '2026-10-22T00:00:00.000Z', ...extra });
  await writeFile(path, [entry('accepted_input', 1, { messages: [{ role: 'user', content: [
    { type: 'text', text: 'question' }, { type: 'image', source: 'base64', data: 'x'.repeat(200000) } ] }] }),
  entry('session_metadata', 2, { metadata: { title: 'Current title', firstPrompt: 'p'.repeat(140000) } }),
  entry('session_metadata', 3, { metadata: { modelSelection: { mode: 'auto' } } })].map(JSON.stringify).join('\n') + '\n');
  const before = await readFile(path);
  const options = { projectRoot, pilotHome };
  const sessions = await listProjectSessions(options);
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].summary, 'Current title');
  assert.deepEqual(await listProjectSessions(options), sessions);
  const bad = join(directory, 'broken.jsonl');
  const corrupt = '{"type":"session_metadata","metadata":{"title":\n';
  await writeFile(bad, corrupt);
  await assert.rejects(listProjectSessions(options), /history is invalid or unavailable/);
  assert.deepEqual(await readFile(path), before);
  assert.equal(await readFile(bad, 'utf8'), corrupt);
});

test('current AgentLoop core imports remain independent while moved host runtime factory stays a host boundary', async () => {
  const files = [join(root, 'src/agent/loop/AgentLoop.ts'), join(root, 'src/agent/loop/AgentTurnCapabilities.ts')];
  const visit = async directory => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const file = join(directory, entry.name);
      if (entry.isDirectory()) await visit(file);
      else if (entry.isFile() && entry.name.endsWith('.ts')) files.push(file);
    }
  };
  await visit(join(root, 'src/agent/modules'));
  const violations = [];
  for (const file of files) if (/(?:[\\/]composition[\\/]|staffdeck|StaffDeck|KnowledgeModule|SkillManager)/u.test(await readFile(file, 'utf8'))) violations.push(file);
  assert.deepEqual(violations, []);
  const barrel = await readFile(join(root, 'src/agent/index.ts'), 'utf8');
  assert.match(barrel, /from "\.\/runtime\/AgentLoopRuntimeFactory\.js"/);
  assert.ok((await readFile(join(root, 'src/agent/runtime/AgentLoopRuntimeFactory.ts'), 'utf8')).length > 0);
});

test('current W1 public barrels preserve original runtime and selected storage exports', async () => {
  const session = await load('session/index.js');
  const composition = await load('composition/index.js');
  assert.equal(session.JsonlSessionEventStore, JsonlSessionEventStore);
  for (const [name, file] of [
    ['SessionRuntime', 'session/events/SessionRuntime.js'],
    ['JsonlTranscriptWriter', 'session/transcript/JsonlTranscriptWriter.js'],
    ['SessionProjectionDriver', 'session/projection/SessionProjectionDriver.js'],
  ]) assert.equal(session[name], (await load(file))[name]);
  assert.equal(composition.validateModuleAssembly, (await load('composition/moduleAssembly.js')).validateModuleAssembly);
  const barrel = await readFile(join(root, 'src/agent/index.ts'), 'utf8');
  assert.match(barrel, /from "\.\/runtime\/AgentLoopRuntimeFactory\.js"/);
  assert.doesNotMatch(barrel, /from "\.\/loop\/AgentLoopRuntimeFactory\.js"/);
});
