import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, readdir, rmdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {createProjectSessionReadSideBundle} from '../../src/session/history/ProjectSessionReadSideBundle.ts';
import {nodeProjectSessionStorageProvider} from '../../src/session/storage/ProjectSessionStorageProvider.ts';

const entry = {type: 'accepted_input', sessionId: 'original-session', turnId: 'original-turn', sequence: 1,
  createdAt: '2026-10-28T00:00:00Z', messages: [{role: 'user', content: [{type: 'text', text: 'Original native prompt'}]}]};

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return {promise, resolve};
}

test('W4 correction bundle retains original provider across held directory refusal and successful reopen', async t => {
  const home = await mkdtemp(join(process.env.TMPDIR, 'w4-bundle-reopen-'));
  const source = join(home, 'selected-source');
  await mkdir(source);
  const entered = deferred(), release = deferred();
  const inputs = [], failures = [];
  let loads = 0, closes = 0, replacementCreates = 0;
  const catalogResult = Object.freeze([{sessionId: entry.sessionId, summary: 'Original catalog', lastModified: 1}]);
  const catalog = {async list() { return catalogResult; }};
  const provider = {catalog, create(input) {
    inputs.push(input);
    return {projectionCheckpointStore: {}, persistence: {
      async load() {
        loads++;
        if (loads === 1) { entered.resolve(); await release.promise; }
        try { return {entries: [JSON.parse(await readFile(source, 'utf8'))], diagnostics: []}; }
        catch (error) { failures.push(error); throw error; }
      },
      async close() { closes++; },
      async append() { assert.fail('Read-only reopen must not append'); },
      async flush() { assert.fail('Read-only reopen must not flush'); },
    }};
  }};
  const options = {storageProvider: provider};
  const bundle = createProjectSessionReadSideBundle(options);
  const input = {projectRoot: join(home, 'project'), pilotHome: join(home, 'pilot-home'), sessionId: entry.sessionId};
  assert.equal(inputs.length, 0);
  const accepted = bundle.transcriptReader.read(input);
  await entered.promise;
  options.storageProvider = {create() { replacementCreates++; assert.fail('Bundle must retain original provider'); }};
  assert.equal(bundle.catalog, catalog);
  assert.equal(await bundle.catalog.list(input), catalogResult);
  release.resolve();
  await assert.rejects(accepted, error => error === failures[0] && error.code === 'EISDIR');
  await rmdir(source);
  const bytes = Buffer.from(JSON.stringify(entry));
  await writeFile(join(home, 'reopen-input.json'), bytes);
  await writeFile(source, bytes);
  assert.deepEqual((await bundle.transcriptReader.read(input)).entries, [entry]);
  assert.deepEqual(await bundle.transcriptReader.readUserPromptDigest({...input, maxPrompts: 2, maxPromptLength: 100}),
    {prompts: ['Original native prompt']});
  assert.ok((await readFile(source)).equals(bytes));
  assert.equal(replacementCreates, 0);
  assert.equal(inputs.length, 3);
  assert.ok(inputs.every(value => value.sessionId === entry.sessionId && value.kind === 'agent'
    && value.transcriptPath === inputs[0].transcriptPath));
  assert.equal(closes, 3);
  t.diagnostic(JSON.stringify({source, selectedBackend: 'controlled readFile-backed provider', originalRefusal: failures[0].code,
    creates: inputs.length, replacementCreates, successfulReopens: 2, inputSelection: inputs[0], wholeRequirementPassed: false}));
});

test('W4 correction actual bundle native format reopens preserve legacy current future corrupt and foreign bytes', async t => {
  const home = await mkdtemp(join(process.env.TMPDIR, 'w4-bundle-native-'));
  const created = [];
  const provider = {create(input) { created.push(input); return nodeProjectSessionStorageProvider.create(input); }};
  const bundle = createProjectSessionReadSideBundle({storageProvider: provider});
  const input = {projectRoot: join(home, 'project'), pilotHome: join(home, 'pilot-home'), sessionId: entry.sessionId};
  await bundle.transcriptReader.read(input);
  const source = created[0].transcriptPath;
  await mkdir(join(source, '..'), {recursive: true});
  const observations = [];
  const snapshots = join(home, 'input-snapshots');
  await mkdir(snapshots);
  for (const version of [undefined, 0, 1, 999, 'corrupt', 'foreign']) {
    const value = {...entry};
    if (typeof version === 'number') value.transcriptFormatVersion = version;
    if (version === 'foreign') value.sessionId = 'foreign-session';
    const bytes = Buffer.from(version === 'corrupt' ? `${JSON.stringify(value)}\n{broken-json\n` : `${JSON.stringify(value)}\n`);
    const inputSnapshot = join(snapshots, `${version ?? 'unmarked-legacy'}.jsonl`);
    await writeFile(inputSnapshot, bytes);
    await writeFile(source, bytes);
    const beforeNames = await readdir(join(source, '..'));
    const valid = version === undefined || version === 0 || version === 1;
    if (valid) {
      assert.deepEqual((await bundle.transcriptReader.read(input)).entries, [entry]);
      assert.deepEqual((await bundle.transcriptReader.readUserPromptDigest({...input, maxPrompts: 2, maxPromptLength: 100})).prompts,
        ['Original native prompt']);
    } else {
      const expected = version === 'foreign' ? /identity conflict/ : /error diagnostics/;
      await assert.rejects(bundle.transcriptReader.read(input), expected);
      await assert.rejects(bundle.transcriptReader.readUserPromptDigest({...input, maxPrompts: 2, maxPromptLength: 100}), expected);
    }
    assert.ok((await readFile(source)).equals(bytes));
    assert.deepEqual(await readdir(join(source, '..')), beforeNames);
    observations.push({format: version ?? 'unmarked-legacy', valid, inputSnapshot, bytes: bytes.length, preserved: true});
  }
  assert.ok(created.every(value => value.transcriptPath === source && value.sessionId === entry.sessionId));
  t.diagnostic(JSON.stringify({source, selectedBackend: 'nodeProjectSessionStorageProvider delegated create', observations,
    replacementRecovery: 'not invoked by read-only helper', writerLockOrCheckpointCreated: false, wholeRequirementPassed: false}));
});
